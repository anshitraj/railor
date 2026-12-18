import { NextResponse, after } from "next/server";
import { recordPriceCheck } from "../../../lib/activity";
import { getSession } from "../../../lib/auth";
import { parsePriceQuery, runPriceCheck } from "../../../lib/pricing";
import { consumeLimit, requestIdentity } from "../../../lib/rate-limit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 180;

/**
 * GET /api/prices?from=USD&to=INR&amount=1000[&market=1] — the live quote
 * widget's poll. Guests receive public prices. A workspace can also see
 * exact quotes from its own connected accounts.
 */
export async function GET(request: Request) {
  const query = new URL(request.url).searchParams;
  const compact = query.get("view") === "quick";
  const input = parsePriceQuery(query);
  if (!input) return NextResponse.json({ error: "Pick two different currencies and an amount above zero." }, { status: 400 });
  const session = await getSession();
  const org = session?.organization?.id ?? null;
  const allowed = await consumeLimit("prices", org ? `org:${org}` : requestIdentity(request), org ? 120 : 30, 60_000);
  if (!allowed) return NextResponse.json({ error: "Too many price checks — try again in a minute." }, { status: 429 });
  // A visitor who isn't signed in gets a day's worth, not an unbounded stream: walking every pair and amount is how a catalogue gets copied.
  if (!org && !await consumeLimit("prices-day", requestIdentity(request), 1_200, 86_400_000)) return NextResponse.json({ error: "You've reached today's limit for visitors. Sign in to keep comparing." }, { status: 429 });
  try {
    const result = await runPriceCheck(org, input, { compact });
    // Only members have workspace history. Anonymous comparison metrics use /api/visit.
    // Loading a dashboard preview or refreshing it is not a user price check.
    const intent = query.get("intent");
    if (org && intent !== "poll" && (!compact || intent === "compare")) after(() => recordPriceCheck(org, session?.user.id ?? null, result).catch(() => undefined));
    return NextResponse.json(result);
  } catch (error) {
    // Logged so a 502 here has a cause in the server logs; the visitor still gets the plain message.
    console.error(`[prices] ${input.sourceCurrency}->${input.destinationCurrency} check failed:`, error);
    return NextResponse.json({ error: "Price comparison is temporarily unavailable. Please try again shortly." }, { status: 502 });
  }
}
