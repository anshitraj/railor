import "server-only";
import { z } from "zod";
import type { PriceCheckDeps } from "@railor/core";

// The Comparison API is a source of dated consumer observations. This
// credential is a server opt-in, never a customer's account connection.
const endpoint = "https://api.wise.com/2026Q4/comparisons";
const country = z.string().regex(/^[A-Z]{2}$/).nullish();
const observation = z.object({
  rate: z.number().positive(), fee: z.number().nonnegative(), receivedAmount: z.number().positive(),
  sendAmount: z.number().positive().nullish(), dateCollected: z.iso.datetime({ offset: true }),
  deliveryEstimation: z.object({
    providerGivesEstimate: z.boolean(),
    duration: z.object({ min: z.string().max(48), max: z.string().max(48) }),
  }).nullish().catch(undefined),
  sourceCountry: country, targetCountry: country,
});
const competitor = z.object({
  alias: z.string().regex(/^[a-zA-Z0-9_.-]{1,80}$/),
  name: z.string().trim().min(1).max(150).optional(),
  quotes: z.array(z.unknown()).max(200),
});
const comparison = z.object({
  amount: z.number().positive(), amountType: z.literal("SEND").optional(),
  sourceCurrency: z.string(), targetCurrency: z.string(),
  sourceCountry: country, targetCountry: country, providers: z.array(z.unknown()).max(500),
});

/** Enable only with permission to display, cache and archive the observations.
 * The fixed HTTPS host never delegates a credential to a public transport. */
export function partnerComparisonFeed(): PriceCheckDeps["comparisonFeed"] {
  const token = process.env.RAILOR_WISE_COMPARISON_TOKEN?.trim();
  if (!token) return undefined;
  return async input => {
    const context = input.context;
    if (!input.includeMarket || context?.profile !== "personal" || context.purpose !== "personal" ||
      context.direction !== "send" || !input.destinationCountry || !/^[A-Z]{2}$/.test(context.country) ||
      !/^[A-Z]{2}$/.test(input.destinationCountry)) return null;
    const params = new URLSearchParams({
      sourceCurrency: input.sourceCurrency, targetCurrency: input.destinationCurrency,
      sourceCountry: context.country, targetCountry: input.destinationCountry,
      sendAmount: String(input.amount), includeWise: "false",
    });
    try {
      const response = await fetch(endpoint + "?" + params, {
        redirect: "error", cache: "no-store", signal: AbortSignal.timeout(4_000),
        headers: { Accept: "application/json", Authorization: "Bearer " + token },
      });
      if (!response.ok || Number(response.headers.get("content-length")) > 2_000_000) return null;
      const parsed = comparison.safeParse(await response.json());
      if (!parsed.success) return null;
      const feed = parsed.data;
      if (feed.amount !== input.amount || feed.sourceCurrency !== input.sourceCurrency ||
        feed.targetCurrency !== input.destinationCurrency ||
        (feed.sourceCountry && feed.sourceCountry !== context.country) ||
        (feed.targetCountry && feed.targetCountry !== input.destinationCountry)) return null;
      const now = Date.now();
      const providers = feed.providers.flatMap(candidate => {
        const provider = competitor.safeParse(candidate);
        if (!provider.success || provider.data.alias.toLowerCase() === "wise") return [];
        const quotes = provider.data.quotes.flatMap(value => {
          const entry = observation.safeParse(value);
          if (!entry.success) return [];
          const quote = entry.data;
          const sourceCountry = quote.sourceCountry ?? feed.sourceCountry;
          const targetCountry = quote.targetCountry ?? feed.targetCountry;
          const age = now - Date.parse(quote.dateCollected);
          if (sourceCountry !== context.country || targetCountry !== input.destinationCountry ||
            (quote.sendAmount != null && quote.sendAmount !== input.amount) || quote.fee >= input.amount ||
            !(age >= 0 && age < 86_400_000)) return [];
          return [{ ...quote, sourceCountry, targetCountry }];
        });
        return quotes.length ? [{ ...provider.data, quotes }] : [];
      });
      return { amount: feed.amount, sourceCurrency: feed.sourceCurrency, targetCurrency: feed.targetCurrency, providers };
    } catch {
      // Never echo the provider response, request headers or errors to clients.
      return null;
    }
  };
}
