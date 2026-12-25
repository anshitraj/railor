/** Accept grouped thousands, Indian groupings and a single decimal comma.
 * Preserve invalid input for validation. Never silently scale 12,50 to 1250. */
export function transferAmount(value: string) {
  const amount = value.trim();
  if (/^(?:\d{1,3}(?:,\d{3})+|\d{1,2}(?:,\d{2})+,\d{3})(?:\.\d{0,2})?$/.test(amount)) {
    return amount.replaceAll(",", "");
  }
  return /^\d*,\d{0,2}$/.test(amount) ? amount.replace(",", ".") : amount;
}
