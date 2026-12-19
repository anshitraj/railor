import "server-only";
import { z } from "zod";
import { CustomerContext, isActionableCompleteQuote, type PriceCheckInput } from "@railor/core";
import { priceStatus, providerIdentity } from "./price-display";
import { priceView } from "./price-view";
import { runPriceCheck } from "./pricing";

/** The body /v1/prices and /v1/prices/provider both take. */
export const PriceBody = z.object({
  sourceCurrency: z.string().trim().toUpperCase().regex(/^[A-Z]{3}$/),
  destinationCurrency: z.string().trim().toUpperCase().regex(/^[A-Z]{3}$/),
  destinationCountry: z.string().trim().toUpperCase().regex(/^[A-Z]{2}$/).optional(),
  amount: z.coerce.number().positive().max(10_000_000),
  includeMarket: z.boolean().optional(),
  context: CustomerContext.optional(),
});

/**
 * The free check: one named provider's price for one transfer. It returns no
 * ranking and no other provider, and never starts paid work (web checks,
 * calculator runs).
 */
export async function providerPrice(
  organizationId: string | null,
  provider: string,
  input: PriceCheckInput,
  options: { fresh?: boolean } = {},
) {
  const result = await runPriceCheck(
    organizationId,
    { ...input, includeMarket: true },
    options.fresh ? { paidWork: false, fresh: true } : { paidWork: false },
  );
  const slug = providerIdentity(provider);
  const mine = (row: { providerSlug: string }) => providerIdentity(row.providerSlug) === slug;
  const { quotes, excluded } = priceView(result, Date.now());
  const priced = quotes.filter((row) => mine(row) && row.recipientAmount !== null);
  const row = priced.find((candidate) => candidate.basis !== "market_estimate") ?? priced[0] ?? null;

  const costComplete = row ? isActionableCompleteQuote(row) : false;
  const status = row ? priceStatus(row) : null;
  const midMarketValue = result.reference ? result.input.amount * result.reference.rate : null;
  const totalCostPct =
    row && row.totalCostPct !== null
      ? row.totalCostPct
      : row && costComplete && midMarketValue && midMarketValue > 0 && row.recipientAmount !== null
        ? Math.round((1 - row.recipientAmount / midMarketValue) * 10_000) / 100
        : null;

  return {
    provider: slug,
    source_currency: result.input.sourceCurrency,
    destination_currency: result.input.destinationCurrency,
    amount: result.input.amount,
    destination_country: result.input.destinationCountry ?? null,
    price: row ? {
      provider_name: row.providerName,
      basis: row.basis,
      recipient_amount: row.recipientAmount,
      fee_amount: row.feeAmount,
      fee_currency: row.feeCurrency,
      rate: row.rate,
      total_cost_pct: totalCostPct,
      cost_complete: costComplete,
      needs_confirmation: status?.kind === "confirm",
      price_status: status,
      delivery: row.delivery,
      observed_at: row.observedAt,
      expires_at: row.expiresAt ?? null,
      source: row.source,
      notes: row.notes,
    } : null,
    reason: row ? null
      : excluded.find(mine)?.profileAssessment?.reasons[0]
        ?? result.unavailable.find(mine)?.reason
        ?? "Railor has no public total from this provider for this transfer. Check the provider slug and the route.",
    generated_at: result.generatedAt,
  };
}
