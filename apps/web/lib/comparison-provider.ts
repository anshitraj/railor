// Provider search accepts display names. Resolve spelling variants only where
// the product is unambiguous. Do not merge account tiers or related brands.
const spellings = new Map([
  ["worldremit", "world-remit"], ["westernunion", "western-union"],
  ["taptapsend", "taptap-send"], ["transfergo", "transfergo"],
  ["paypal", "paypal"], ["airwallex", "airwallex"], ["moneygram", "moneygram"],
  ["payoneer", "payoneer"], ["instarem", "instarem"], ["stcpay", "stc-bank"],
]);

export function comparisonProviderSlug(value: unknown) {
  if (typeof value !== "string" || value.length > 100) return undefined;
  const slug = value.trim().toLowerCase().replace(/^market:/, "").replace(/\s+/g, "-");
  if (!/^[a-z0-9][a-z0-9._-]{0,79}$/.test(slug)) return undefined;
  return spellings.get(slug.replace(/[-_]/g, "")) ?? slug;
}
