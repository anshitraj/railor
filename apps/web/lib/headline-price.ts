import type { PriceRow } from "@railor/core";

/**
 * The rows a headline figure may be picked from.
 *
 * A first-transfer offer is a one-time price for a new customer, so it is left out
 * while there is any regular price, even a dated estimate or a partial reference.
 * With no regular price at all the offers stay in, and the screen must label them.
 * This only decides the headline: every list still shows the offers.
 */
export function headlineRows<Row extends Pick<PriceRow, "recipientAmount" | "publicOffer">>(quotes: Row[], estimates: Row[] = []): { quotes: Row[]; estimates: Row[] } {
  const hasRegular = [...quotes, ...estimates].some((row) => !row.publicOffer && row.recipientAmount !== null);
  const allowed = (row: Row) => !hasRegular || !row.publicOffer;
  return { quotes: quotes.filter(allowed), estimates: estimates.filter(allowed) };
}
