import { netCheck } from "./quote-evidence";

type Price = Parameters<typeof netCheck>[1];

/** Express both parts in basis points of the full mid-market payout.
 * The fee is valued at the provider rate, so a fee deducted before FX
 * is never also counted as a margin on the part that wasn't converted.
 */
export function priceComposition(
  ticket: Parameters<typeof netCheck>[0],
  price: Price,
  referencePayout: number | null,
  totalBps: number | null,
) {
  if (referencePayout === null || !Number.isFinite(referencePayout) || referencePayout <= 0 ||
      totalBps === null || !Number.isSafeInteger(totalBps) ||
      !Number.isFinite(ticket.amount) || ticket.amount <= 0 ||
      Math.round((1 - price.payout / referencePayout) * 10_000) !== totalBps) return null;
  const check = netCheck(ticket, price);
  if (!check?.reconciles || check.deduction < 0) return null;
  const feeBps = Math.round(check.deduction / referencePayout * 10_000);
  const fxBps = totalBps - feeBps;
  return Number.isSafeInteger(feeBps) && Number.isSafeInteger(fxBps) ? { feeBps, fxBps } : null;
}
