import "server-only";
import { headers } from "next/headers";
import type { PriceCheckResult } from "@railor/core";
import { priceParams, validRoute, type Route } from "./fx-insights";
import { compactQuotes, matchesConverter } from "./fx-quotes";
import { businessRateReferences } from "./comparison-options";
import { parsePriceQuery, runPriceCheck } from "./pricing";
import { consumeLimit, requestIdentityFromHeaders } from "./rate-limit";

/** The initial HTML and the hydrated preview share one anonymous public check.
 * Keep account prices, directory data and promotional rows out of the preview. */
export async function publicToolQuote(route: Route, readerProfile?: "business" | "personal") {
  if (!validRoute(route)) return;
  const profile = readerProfile ?? "business";
  const query = priceParams(route, profile);
  query.set("market", "1");
  const input = parsePriceQuery(query);
  if (!input) return;
  try {
    const identity = requestIdentityFromHeaders(await headers());
    if (!await consumeLimit("prices", identity, 30, 60_000) ||
        !await consumeLimit("prices-day", identity, 1_200, 86_400_000)) return;
    const result = await runPriceCheck(null, input, readerProfile ? { compact: true, paidWork: false } : { compact: true });
    if (!matchesConverter(result, route, profile)) return;
    const now = Date.now();
    const publicResult = {
      ...result, rows: result.rows.filter(row => row.basis === "live_public" || (!readerProfile && row.basis === "published")),
    };
    const selected = compactQuotes(publicResult, now, readerProfile ? result.rows.length : 6);
    const references = readerProfile ? selected.references : businessRateReferences(publicResult, route, now, 6);
    const data: PriceCheckResult = {
      input: result.input, generatedAt: result.generatedAt, reference: result.reference,
      rows: [...selected.rows, ...references], unavailable: [],
    };
    return { data, now };
  } catch {
    // Leave the normal rate-limited refresh path available on transient failures.
    return;
  }
}
