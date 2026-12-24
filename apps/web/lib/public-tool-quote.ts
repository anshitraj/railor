import "server-only";
import { headers } from "next/headers";
import type { PriceCheckResult } from "@railor/core";
import { priceParams, validRoute, type Route } from "./fx-insights";
import { compactQuotes, matchesConverter } from "./fx-quotes";
import { parsePriceQuery, runPriceCheck } from "./pricing";
import { consumeLimit, requestIdentityFromHeaders } from "./rate-limit";

/** The initial HTML and the hydrated preview share one anonymous public check.
 * Keep account prices, directory data and promotional rows out of the preview. */
export async function publicToolQuote(route: Route) {
  if (!validRoute(route)) return;
  const query = priceParams(route, "business");
  query.set("market", "1");
  const input = parsePriceQuery(query);
  if (!input) return;
  try {
    const identity = requestIdentityFromHeaders(await headers());
    if (!await consumeLimit("prices", identity, 30, 60_000) ||
        !await consumeLimit("prices-day", identity, 1_200, 86_400_000)) return;
    const result = await runPriceCheck(null, input, { compact: true });
    if (!matchesConverter(result, route, "business")) return;
    const now = Date.now();
    const { rows, references } = compactQuotes({
      ...result, rows: result.rows.filter(row => row.basis === "live_public" || row.basis === "published"),
    }, now, 6);
    const data: PriceCheckResult = {
      input: result.input, generatedAt: result.generatedAt, reference: result.reference,
      rows: [...rows, ...references], unavailable: [],
    };
    return { data, now };
  } catch {
    // Leave the normal rate-limited refresh path available on transient failures.
    return;
  }
}
