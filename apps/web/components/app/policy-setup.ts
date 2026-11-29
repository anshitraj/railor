import { PolicyRules } from "@railor/types";

export type DraftRules = Record<string, unknown>;

export function listRule(rules: DraftRules, key: string): string[] {
  return Array.isArray(rules[key]) ? (rules[key] as unknown[]).filter((v): v is string => typeof v === "string") : [];
}
export function numberRule(rules: DraftRules, key: string): number | undefined {
  return typeof rules[key] === "number" ? rules[key] as number : undefined;
}

/** The yes-or-no rules, in the words a finance person would use. */
export const SWITCH_RULES = [
  { key: "requireExactRouteEvidence", group: "safety", title: "Only use routes Railor has verified", hint: "The exact route must be confirmed, not just the country or currency.", sentence: "Only routes Railor has verified" },
  { key: "requireConfirmedEntityEligibility", group: "safety", title: "Only use providers that accept your company", hint: "The provider must be confirmed to onboard a company like yours. Unknown counts as no.", sentence: "Only providers confirmed to accept your company" },
  { key: "denyDuringActiveIncident", group: "safety", title: "Pause a provider while it has an incident", hint: "The provider is skipped until the incident clears.", sentence: "Providers are paused while they have an incident" },
  { key: "requireCustomerConnectedProvider", group: "providers", title: "Only use providers you've connected", hint: "A connected provider is one where you've linked your own account. Everything else is blocked.", sentence: "Only providers you've connected" },
  { key: "requireLiveQuote", group: "providers", title: "Require a live price", hint: "A route passes only with a fresh price from a connected provider account.", sentence: "A live price is required" },
] as const;

export const NUMBER_RULES = ["humanApprovalAboveAmount", "maximumEvidenceAgeHours", "maximumKnownCostBps", "maximumEtaMinutes"] as const;
export const LIST_RULES = ["providerAllowlist", "providerDenylist", "allowedAssets", "allowedNetworks"] as const;

export type RuleTemplateId = "starter" | "approver" | "strict";
export const RULE_TEMPLATES: Array<{ id: RuleTemplateId; name: string; tag?: string; summary: string; points: string[]; rules: DraftRules }> = [
  {
    id: "starter", name: "Start simple", tag: "Recommended",
    summary: "Safe routes only. Nobody has to approve anything.",
    points: ["Verified routes only", "Providers that accept your company", "Skip providers with an incident"],
    rules: { requireExactRouteEvidence: true, requireConfirmedEntityEligibility: true, denyDuringActiveIncident: true, requireCustomerConnectedProvider: false, requireLiveQuote: false, maximumEvidenceAgeHours: 168 },
  },
  {
    id: "approver", name: "Add a second approver",
    summary: "Everything in Start simple, plus a teammate signs off on big payments.",
    points: ["Everything in Start simple", "Approval above 10,000"],
    rules: { requireExactRouteEvidence: true, requireConfirmedEntityEligibility: true, denyDuringActiveIncident: true, requireCustomerConnectedProvider: false, requireLiveQuote: false, maximumEvidenceAgeHours: 168, humanApprovalAboveAmount: 10000 },
  },
  {
    id: "strict", name: "Tight control",
    summary: "Connected providers, live prices and a low approval amount.",
    points: ["Connected providers with a live price", "Fees capped at 1%", "Approval above 1,000"],
    rules: { requireExactRouteEvidence: true, requireConfirmedEntityEligibility: true, denyDuringActiveIncident: true, requireCustomerConnectedProvider: true, requireLiveQuote: true, maximumEvidenceAgeHours: 72, humanApprovalAboveAmount: 1000, maximumKnownCostBps: 100 },
  },
];

const TEMPLATE_KEYS = [...SWITCH_RULES.map(({ key }) => key), ...NUMBER_RULES];

/** A template sets the switches and amounts; provider, asset and network lists and advanced rules survive. */
export function applyRuleTemplate(rules: DraftRules, id: RuleTemplateId): DraftRules {
  const next = { ...rules };
  TEMPLATE_KEYS.forEach((key) => delete next[key]);
  return { ...next, ...RULE_TEMPLATES.find((template) => template.id === id)!.rules };
}

export function matchingTemplate(rules: DraftRules): RuleTemplateId | null {
  return RULE_TEMPLATES.find((template) => TEMPLATE_KEYS.every((key) => {
    const expected = template.rules[key];
    return typeof expected === "boolean" ? Boolean(rules[key]) === expected : rules[key] === expected;
  }))?.id ?? null;
}

const plural = (value: number, unit: string) => `${Number(value.toFixed(2)).toLocaleString("en")} ${unit}${value === 1 ? "" : "s"}`;
export function formatHours(hours: number) { return hours % 24 === 0 ? plural(hours / 24, "day") : plural(hours, "hour"); }
export function formatMinutes(minutes: number) {
  return minutes % 1440 === 0 ? plural(minutes / 1440, "day") : minutes % 60 === 0 ? plural(minutes / 60, "hour") : plural(minutes, "minute");
}
export function formatBps(bps: number) { return `${Number((bps / 100).toFixed(4))}%`; }

/** A rule set in plain sentences, most important first. `nameOf` turns a provider slug into its name. */
export function ruleSentences(rules: DraftRules, nameOf: (slug: string) => string = (slug) => slug): string[] {
  const out: string[] = [];
  const approval = numberRule(rules, "humanApprovalAboveAmount");
  const age = numberRule(rules, "maximumEvidenceAgeHours");
  const cost = numberRule(rules, "maximumKnownCostBps");
  const eta = numberRule(rules, "maximumEtaMinutes");
  const reliability = numberRule(rules, "minimumObservedReliability");
  const names = (key: string, label: (value: string) => string = (value) => value) => listRule(rules, key).map(label).join(", ");
  if (approval !== undefined) out.push(`Payments above ${approval.toLocaleString("en")} need a teammate's approval`);
  SWITCH_RULES.filter(({ group }) => group === "safety").forEach(({ key, sentence }) => { if (rules[key] === true) out.push(sentence); });
  if (age !== undefined) out.push(`Route information must be newer than ${formatHours(age)}`);
  if (cost !== undefined) out.push(`Fees can't be more than ${formatBps(cost)}`);
  if (eta !== undefined) out.push(`Delivery can't take longer than ${formatMinutes(eta)}`);
  SWITCH_RULES.filter(({ group }) => group === "providers").forEach(({ key, sentence }) => { if (rules[key] === true) out.push(sentence); });
  if (listRule(rules, "providerAllowlist").length) out.push(`Only these providers: ${names("providerAllowlist", nameOf)}`);
  if (listRule(rules, "providerDenylist").length) out.push(`Never these providers: ${names("providerDenylist", nameOf)}`);
  if (listRule(rules, "allowedAssets").length) out.push(`Only these digital assets: ${names("allowedAssets")}`);
  if (listRule(rules, "deniedAssets").length) out.push(`Never these digital assets: ${names("deniedAssets")}`);
  if (listRule(rules, "allowedNetworks").length) out.push(`Only these networks: ${names("allowedNetworks")}`);
  if (listRule(rules, "deniedNetworks").length) out.push(`Never these networks: ${names("deniedNetworks")}`);
  if (typeof rules.minimumRouteCertainty === "string") out.push(`Route certainty must be at least "${rules.minimumRouteCertainty.replaceAll("_", " ")}"`);
  if (reliability !== undefined) out.push(`Providers need at least ${Math.round(reliability * 100)}% observed reliability`);
  if (rules.allowAggregators === false) out.push("Aggregators are not allowed");
  if (rules.preferDirectProvider === true) out.push("Direct providers are preferred");
  return out;
}

/** What each rule is called when a check lists its results. */
export const RULE_NAMES: Record<string, string> = {
  requireExactRouteEvidence: "Route is verified",
  requireConfirmedEntityEligibility: "Provider accepts your company",
  requireCustomerConnectedProvider: "Provider is connected",
  requireLiveQuote: "Live price",
  denyDuringActiveIncident: "No active incident",
  maximumEvidenceAgeHours: "Recent route information",
  maximumKnownCostBps: "Fee limit",
  maximumEtaMinutes: "Delivery time limit",
  humanApprovalAboveAmount: "Approval amount",
  providerAllowlist: "Allowed providers",
  providerDenylist: "Blocked providers",
  allowedAssets: "Allowed digital assets",
  deniedAssets: "Blocked digital assets",
  allowedNetworks: "Allowed networks",
  deniedNetworks: "Blocked networks",
  minimumRouteCertainty: "Route certainty",
  minimumObservedReliability: "Reliability",
  allowAggregators: "Aggregators",
  preferDirectProvider: "Direct providers preferred",
  allowPrefunding: "Prefunding",
};

export function parsePolicyRules(text: string): { rules: DraftRules; error?: never } | { error: string; rules?: never } {
  let value: unknown;
  try { value = JSON.parse(text); } catch { return { error: "Enter valid JSON before applying these rules." }; }
  const parsed = PolicyRules.strict().safeParse(value);
  if (!parsed.success) return { error: `Check ${parsed.error.issues[0]?.path.join(" ") || "the rules"}: ${parsed.error.issues[0]?.message ?? "invalid value"}.` };
  return { rules: parsed.data };
}
