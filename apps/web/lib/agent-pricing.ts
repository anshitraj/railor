/**
 * What one answer costs the person, in US cents, taken from the wallet.
 *
 * Priced at about twice what an answer costs to run. Measured on 11 Dec 2026:
 * Metabolic Fast about 4¢, Metabolic Deep about 44¢, Sunday Brief about 26¢ in
 * model tokens alone (web search comes on top). Sunday Deep and Ultron had no
 * measured answers, so their prices are estimates: check them against
 * `agent_answers.cost_usd` once there are some.
 */
export type AgentPriceKey = "metabolic" | "metabolic_deep" | "ultron_plus" | "ultron_pro" | "sunday" | "sunday_deep";

export const AGENT_PRICE_CENTS: Record<AgentPriceKey, number> = {
  metabolic: 10,
  metabolic_deep: 89,
  ultron_plus: 179,
  ultron_pro: 299,
  sunday: 59,
  sunday_deep: 119,
};

export const AGENT_PRICE_LABEL: Record<AgentPriceKey, string> = {
  metabolic: "Metabolic Fast",
  metabolic_deep: "Metabolic Deep",
  ultron_plus: "Ultron Plus",
  ultron_pro: "Ultron Pro",
  sunday: "Sunday Brief",
  sunday_deep: "Sunday Deep",
};

export function agentPriceKey(input: { product: "metabolic" | "sunday"; deep: boolean; ultronEffort?: "plus" | "pro" }): AgentPriceKey {
  if (input.product === "sunday") return input.deep ? "sunday_deep" : "sunday";
  if (input.ultronEffort) return input.ultronEffort === "pro" ? "ultron_pro" : "ultron_plus";
  return input.deep ? "metabolic_deep" : "metabolic";
}

/** "$0.59" */
export const agentPrice = (key: AgentPriceKey) => `$${(AGENT_PRICE_CENTS[key] / 100).toFixed(2)}`;
