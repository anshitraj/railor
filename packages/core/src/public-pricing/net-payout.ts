/**
 * Fair apples-to-apples payout normalization across payment providers.
 *
 * Some providers deduct their transfer fee from the amount sent (Wise, Aspora,
 * Atlantic Money, Walutomat, KoronaPay): spending $1,000 converts ($1,000 - fee).
 * Other remittance calculators add their fee ON TOP of the amount sent (Taptap Send,
 * Remitly, WorldRemit, Xoom, Ria, Western Union, OFX, Sendwave, LemFi, SingX):
 * sending $1,000 actually debits ($1,000 + fee) to deliver $1,000 * rate.
 *
 * Railor's benchmark cost, mid-market comparison, and "Cheapest" ranking all
 * compare what arrives for the SAME total out-of-pocket budget (`amount`).
 * These helpers convert fee-on-top quotes into the exact net payout delivered
 * for a total spend of `amount` without ever double-deducting providers whose
 * API already returned a fee-deducted amount.
 */

const round2 = (value: number) => Math.round(value * 100) / 100;

/** Net payout for total spend `amount` when `rate` applies after subtracting `fee` (in source currency). */
export function feeDeductedPayout(amount: number, fee: number | null, rate: number): number | null {
  if (!Number.isFinite(amount) || !(amount > 0) || !Number.isFinite(rate) || !(rate > 0)) return null;
  const f = fee !== null && Number.isFinite(fee) && fee > 0 ? fee : 0;
  if (f >= amount) return null;
  const net = (amount - f) * rate;
  const rounded = round2(net);
  return rounded > 0 ? rounded : null;
}

/**
 * Given a provider's reported `rawRecipient`, `amount`, `fee` (in source currency),
 * and `rate`:
 * - If the provider already deducted `fee` (`rawRecipient` is closer to `(amount - fee) * rate`),
 *   returns `rawRecipient` rounded to 2 decimals (no double deduction).
 * - If the provider added `fee` on top (`rawRecipient` is closer to `amount * rate`),
 *   deducts `fee * rate` so the payout reflects a total spend of `amount`.
 * - Returns `null` when `fee >= amount` (fee consumes the entire transfer budget).
 */
export function normalizeFeeOnTopPayout(
  rawRecipient: number,
  amount: number,
  fee: number | null,
  rate: number,
): number | null {
  if (!Number.isFinite(rawRecipient) || !(rawRecipient > 0) || !Number.isFinite(amount) || !(amount > 0) || !Number.isFinite(rate) || !(rate > 0)) {
    return null;
  }
  if (fee === null || !Number.isFinite(fee) || fee <= 0) return round2(rawRecipient);
  if (fee >= amount) return null;
  const feeOnTop = amount * rate;
  const feeInside = (amount - fee) * rate;
  if (Math.abs(rawRecipient - feeInside) <= Math.abs(rawRecipient - feeOnTop)) {
    return round2(rawRecipient);
  }
  const net = rawRecipient - fee * rate;
  const rounded = round2(net);
  return rounded > 0 ? rounded : null;
}
