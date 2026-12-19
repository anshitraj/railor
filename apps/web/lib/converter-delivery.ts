import type { PriceCheckInput, PriceCheckResult, PriceRow } from "@railor/core";
import type { ConverterRow } from "./converter-result";
import { providerFacts } from "./provider-facts";

// Look up the same published delivery fallback on the server. The full fee,
// limits and evidence catalogue is loaded only when reading the details.
export function converterRow(row: PriceRow, input: PriceCheckInput): ConverterRow {
  if (!row.providerSlug || !input?.sourceCurrency || !input.destinationCurrency) return row;
  const delivery = providerFacts(row.providerSlug, {
    from: input.sourceCurrency, to: input.destinationCurrency,
  })?.delivery;
  if (!delivery) return row;
  const { label, detail } = delivery;
  return { ...row, publishedDelivery: { label, detail } };
}

export function withConverterDelivery<T extends PriceCheckResult>(prices: T): T {
  return { ...prices, rows: prices.rows.map(row => converterRow(row, prices.input)) };
}
