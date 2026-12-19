import type { PriceRow } from "@railor/core";

const cents = (n: number) => Math.round(n * 100);

// This is a preview for the same budget. Never promote it to a ranked or saved provider quote.
export function repeatTransfer(row: PriceRow, amount: number, from: string): PriceRow | null {
  const rate = row.publicOffer?.standardRate;
  const fee = row.publicOffer?.standardFee;
  if (row.feeCurrency !== from || rate == null || fee == null || !Number.isFinite(rate) ||
      !Number.isFinite(fee) || rate <= 0 || fee < 0 || fee >= amount) return null;
  const recipientAmount = cents((amount - fee) * rate) / 100;
  if (!Number.isFinite(recipientAmount) || recipientAmount <= 0) return null;
  const feeItems = row.feeItems?.filter(item => item.amount >= 0);
  return {
    ...row, rate, feeAmount: fee, recipientAmount, publicOffer: undefined,
    feeItems, feeBreakdown: undefined, notes: [], shortfall: null, totalCostPct: null,
    partial: true, costComplete: false,
  };
}

export function transferMath(row: PriceRow, amount: number, from: string, to: string) {
  const { rate, feeAmount: fee, recipientAmount: payout, publicOffer: offer } = row;
  const currency = row.feeCurrency ?? from;
  const items = row.feeItems ?? [];
  const itemized = items.length > 0 && fee != null && items.every(item => Number.isFinite(item.amount)) &&
    items.reduce((sum, item) => sum + cents(item.amount), 0) === cents(fee);
  // A margin built into the customer FX rate is a cost, but never a second cash deduction.
  const embedded = itemized ? items.filter(item => item.includedInRate)
    .reduce((sum, item) => sum + cents(item.amount), 0) / 100 : 0;
  const cashFee = fee == null ? null : (cents(fee) - cents(embedded)) / 100;
  const matches = (n: number) => payout != null && Number.isFinite(n) && cents(n) === cents(payout);
  const net = currency === from && cashFee != null && rate != null && rate > 0 && cashFee <= amount &&
    matches((amount - cashFee) * rate) ? amount - cashFee : null;
  const gross = currency === to && currency !== from && fee != null && fee > 0 && rate != null && rate > 0 &&
    matches(amount * rate - fee) ? cents(amount * rate) / 100 : null;
  const fullFee = offer?.standardFee;
  const savings = fullFee != null && fee != null && fullFee < amount ? cents(fullFee) - cents(fee) : 0;
  const itemCredits = items.reduce((sum, item) => item.amount < 0 ? sum - cents(item.amount) : sum, 0);
  // Move a verified waiver out of the fee details and add it back once on its own line.
  const discount = net != null && savings > 0 && (!itemized || savings === itemCredits) ? savings / 100 : 0;
  // Compare at the same net principal. Any fee waiver has already increased that principal.
  const baseRate = offer?.standardRate;
  const base = net != null && baseRate && baseRate > 0 ? cents(net * baseRate) : null;
  const bonus = base != null && payout != null && cents(payout) > base ? (cents(payout) - base) / 100 : 0;
  return { itemized, items, embedded, cashFee, net, gross, discount, bonus, base };
}
