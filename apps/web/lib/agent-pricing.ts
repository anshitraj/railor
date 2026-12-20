/** Credits per delivered research answer. One credit is one US cent. */
export type AgentPriceKey = "metabolic" | "metabolic_deep" | "ultron_plus" | "ultron_pro" | "sunday" | "sunday_deep";

export const AGENT_PRICE_CENTS: Record<AgentPriceKey, number> = {
  metabolic: 29,
  metabolic_deep: 199,
  ultron_plus: 499,
  ultron_pro: 899,
  sunday: 129,
  sunday_deep: 299,
};

export const AGENT_PRICE_LABEL: Record<AgentPriceKey, string> = {
  metabolic: "Metabolic Fast",
  metabolic_deep: "Metabolic Deep",
  ultron_plus: "Research Plus",
  ultron_pro: "Research Pro",
  sunday: "Sunday Brief",
  sunday_deep: "Sunday Deep",
};

export function agentPriceKey(input: { product: "metabolic" | "sunday"; deep: boolean; ultronEffort?: "plus" | "pro" }): AgentPriceKey {
  if (input.product === "sunday") return input.deep ? "sunday_deep" : "sunday";
  if (input.ultronEffort) return input.ultronEffort === "pro" ? "ultron_pro" : "ultron_plus";
  return input.deep ? "metabolic_deep" : "metabolic";
}

/** Matches the units on pricing and wallet screens. */
export const agentPrice = (key: AgentPriceKey) => `${AGENT_PRICE_CENTS[key]} credits`;
