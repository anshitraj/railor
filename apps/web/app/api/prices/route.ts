import { packConverter } from "../../../lib/pack-converter";
import { withConverterDelivery } from "../../../lib/converter-delivery";
import { converterResult } from "../../../lib/converter-result";
import type { PriceCheckResult } from "@railor/core";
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
  const fresh = query.get("fresh") === "1";
  const input = parsePriceQuery(query);
  if (!input) return NextResponse.json({ error: "Pick two different currencies and an amount above zero." }, { status: 400 });
  const session = await getSession();
  const org = session?.organization?.id ?? null;
  try {
    const allowed = await consumeLimit("prices", org ? `org:${org}` : requestIdentity(request), org ? 120 : 30, 60_000);
    if (!allowed) return NextResponse.json({ error: "Too many price checks — try again in a minute." }, { status: 429 });
    // A visitor who isn't signed in gets a day's worth, not an unbounded stream: walking every pair and amount is how a catalogue gets copied.
    if (!org && !await consumeLimit("prices-day", requestIdentity(request), 1_200, 86_400_000)) return NextResponse.json({ error: "You've reached today's limit for visitors. Sign in to keep comparing." }, { status: 429 });
  } catch {
    // Fail closed without logging database query parameters or serving old prices.
    console.error("[prices] request counter unavailable");
    return NextResponse.json({ error: "Price checks are temporarily unavailable. Please retry shortly." },
      { status: 503, headers: { "Retry-After": "5", "Cache-Control": "private, no-store" } });
  }
  const check = async (onFirstPrices?: (prices: PriceCheckResult) => void) => {
    const result = await runPriceCheck(org, input, { compact, fresh, onFirstPrices });
    // Only members have workspace history. Anonymous comparison metrics use /api/visit.
    // Loading a dashboard preview or refreshing it is not a user price check.
    const intent = query.get("intent");
    if (org && intent !== "poll" && (!compact || intent === "compare")) after(() => recordPriceCheck(org, session?.user.id ?? null, result).catch(() => undefined));
    return result;
  };
  // One check, one rate-limit charge and one history entry. Other clients keep JSON.
  if (request.headers.get("accept") === "application/x-ndjson") {
    let closed = false;
    const encoder = new TextEncoder();
    const stream = new ReadableStream<Uint8Array>({
      async start(controller) {
        const send = (message: object) => {
          if (!closed) controller.enqueue(encoder.encode(JSON.stringify(message) + "\n"));
        };
        try {
          const converter = query.get("view") === "converter";
          const result = await check(first => send({ first: converter ? withConverterDelivery(first) : first }));
          // Keep the transport plain NDJSON through every proxy. Only compress
          // the optional directory when this browser opted in to that format.
          if (converter) {
            const prices = converterResult(withConverterDelivery(result));
            const { directoryGzip, ...quote } = query.get("directory") === "gzip" ? await packConverter(prices) : prices;
            send({ result: quote, directoryGzip });
          } else send({ result });
        } catch {
          send({ error: "Prices couldn’t load right now. Please refresh." });
        } finally {
          if (!closed) controller.close();
          closed = true;
        }
      },
      cancel() { closed = true; },
    });
    return new Response(stream, { headers: {
      "Content-Type": "application/x-ndjson",
      "Cache-Control": "private, no-store, no-transform",
      "X-Accel-Buffering": "no",
      Vary: "Accept",
    } });
  }
  try {
    return NextResponse.json(await check(), { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) {
    // Logged so a 502 here has a cause in the server logs; the visitor still gets the plain message.
    console.error(`[prices] ${input.sourceCurrency}->${input.destinationCurrency} check failed:`, error);
    return NextResponse.json({ error: "Price comparison is temporarily unavailable. Please try again shortly." }, { status: 502 });
  }
}
