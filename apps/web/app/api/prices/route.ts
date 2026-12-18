import { Duplex } from "node:stream";
import { constants, createGzip } from "node:zlib";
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
  const input = parsePriceQuery(query);
  if (!input) return NextResponse.json({ error: "Pick two different currencies and an amount above zero." }, { status: 400 });
  const session = await getSession();
  const org = session?.organization?.id ?? null;
  const allowed = await consumeLimit("prices", org ? `org:${org}` : requestIdentity(request), org ? 120 : 30, 60_000);
  if (!allowed) return NextResponse.json({ error: "Too many price checks — try again in a minute." }, { status: 429 });
  // A visitor who isn't signed in gets a day's worth, not an unbounded stream: walking every pair and amount is how a catalogue gets copied.
  if (!org && !await consumeLimit("prices-day", requestIdentity(request), 1_200, 86_400_000)) return NextResponse.json({ error: "You've reached today's limit for visitors. Sign in to keep comparing." }, { status: 429 });
  const check = async (onFirstPrices?: (prices: PriceCheckResult) => void) => {
    const result = await runPriceCheck(org, input, { compact, onFirstPrices });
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
          const result = await check(first => send({ first }));
          send({ result: query.get("view") === "converter" ? converterResult(result) : result });
        } catch {
          send({ error: "Prices couldn’t load right now. Please refresh." });
        } finally {
          if (!closed) controller.close();
          closed = true;
        }
      },
      cancel() { closed = true; },
    });
    // Flush each frame independently. Buffering until the gzip trailer would
    // make the first validated payout wait for the slowest provider.
    const gzip = request.headers.get("accept-encoding")?.split(",").some(part =>
      /^gzip(?:\s*;\s*q=(?:1(?:\.0*)?|0?\.\d*[1-9]\d*))?$/i.test(part.trim()));
    const body = gzip ? stream.pipeThrough(Duplex.toWeb(createGzip({
      level: 3, flush: constants.Z_SYNC_FLUSH,
    })) as ReadableWritablePair<Uint8Array, Uint8Array>) : stream;
    return new Response(body, { headers: {
      ...(gzip ? { "Content-Encoding": "gzip" } : {}),
      "Content-Type": "application/x-ndjson",
      "Cache-Control": "private, no-store, no-transform",
      "X-Accel-Buffering": "no",
      Vary: "Accept, Accept-Encoding",
    } });
  }
  try {
    return NextResponse.json(await check());
  } catch (error) {
    // Logged so a 502 here has a cause in the server logs; the visitor still gets the plain message.
    console.error(`[prices] ${input.sourceCurrency}->${input.destinationCurrency} check failed:`, error);
    return NextResponse.json({ error: "Price comparison is temporarily unavailable. Please try again shortly." }, { status: 502 });
  }
}
