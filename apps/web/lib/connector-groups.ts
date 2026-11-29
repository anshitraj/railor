export type ConnectorGroupId = "stablecoin" | "business" | "transfer" | "bank" | "other";

export const CONNECTOR_GROUPS: ReadonlyArray<{ id: ConnectorGroupId; label: string; blurb: string }> = [
  { id: "stablecoin", label: "Stablecoins & Crypto", blurb: "Stablecoin payments and on/off-ramps" },
  { id: "business", label: "Business Payments", blurb: "Cross-border payouts and business accounts" },
  { id: "transfer", label: "Money Transfer", blurb: "International money transfers and remittances" },
  { id: "bank", label: "Banks", blurb: "Bank transfers and international payments" },
  { id: "other", label: "More Providers", blurb: "Cross-border payment provider" },
];

const GENERIC = /^(payment provider|payments?)$/i;
// Provenance notes about where Railor's prices come from, not a description of the provider.
const PRICING_NOTE = /\b(dated consumer prices|not an authenticated|anonymous uk|supplied by|price reference|fx reference|are not established)\b/i;

export function connectorGroup(provider: { name: string; category: string; description: string }): ConnectorGroupId {
  const category = provider.category.trim();
  const text = `${category} ${provider.description}`.toLowerCase();
  if (/stablecoin|crypto|on\/off|digital asset|blockchain|usdc|usdt/.test(text)) return "stablecoin";
  if (/^bank$/i.test(category) || /\bbank\b/i.test(provider.name) || /^bank_transfer/i.test(category)) return "bank";
  if (/remittance|money transfer|moneytransfer|send money/.test(text)) return "transfer";
  if (/cross-border|payout|collection|virtual account|treasury|settlement|infrastructure|banking-as-a-service|card issuing|processing|payments$/.test(text)) return "business";
  return "other";
}

/** One short sentence; provenance notes and empty descriptions fall back to the group's blurb. */
export function connectorBlurb(provider: { name: string; category: string; description: string }, group = connectorGroup(provider)): string {
  const description = provider.description.trim();
  if (description && !PRICING_NOTE.test(description)) {
    const first = description.match(/^.*?[.!?](?=\s|$)/)?.[0] ?? description;
    const sentence = first.replace(/[.\s]+$/, "");
    if (sentence.length <= 88) return sentence;
    const cut = sentence.slice(0, 85).replace(/[\s,;:]+\S*$/, "");
    return `${cut}…`;
  }
  const category = provider.category.trim();
  if (category && !GENERIC.test(category) && !/^bank$/i.test(category) && !/_/.test(category)) return category;
  return CONNECTOR_GROUPS.find((item) => item.id === group)!.blurb;
}
