/** The name and modes of Railor's research agent, used everywhere it appears in the app. */
export const AGENT_NAME = "Metabolic";
export const AGENT_TAGLINE = "Live corridor pricing, official docs, and real user reports — researched in parallel.";

export type UltronEffort = "plus" | "pro";
export type SelectableAgentMode = "basic" | "standard" | "deep" | "ultron_plus" | "ultron_pro";
/** Includes legacy `"ultron"` saved in older localStorage threads (normalized to `"ultron_plus"`). */
export type AgentMode = SelectableAgentMode | "ultron";

export function normalizeAgentMode(mode?: string | null): SelectableAgentMode {
  if (mode === "basic") return "basic";
  if (mode === "ultron_pro") return "ultron_pro";
  if (mode === "ultron_plus" || mode === "ultron") return "ultron_plus";
  if (mode === "deep") return "deep";
  return "standard";
}

export function isUltronMode(mode?: AgentMode | null): boolean {
  return mode === "ultron" || mode === "ultron_plus" || mode === "ultron_pro";
}

/**
 * The research products that share one engine and one chat. Metabolic helps a
 * company move its money; Sunday tells a fintech how it stands against its
 * competitors. Sunday never feeds Metabolic's rankings: it only reads.
 */
export type AgentProduct = "metabolic" | "sunday";
/** The whole-app backdrop a chat asks for: Metabolic is blue, Ultron is red, Sunday is purple. */
export type AgentTheme = "metabolic" | "ultron" | "sunday";

export interface AgentProductSpec {
  id: AgentProduct;
  name: string;
  tagline: string;
  path: string;
  /** Modes this product offers in its model menu. */
  modes: readonly SelectableAgentMode[];
  examples: readonly string[];
  labels: {
    recommendation: string;
    options: string;
    optionsCount: (n: number) => string;
    claims: string;
    warnings: string;
    placeholder: string;
    followUpPlaceholder: string;
    examplesTitle: string;
    historyEmpty: string;
  };
}

export const AGENT_PRODUCTS: Record<AgentProduct, AgentProductSpec> = {
  metabolic: {
    id: "metabolic",
    name: AGENT_NAME,
    tagline: AGENT_TAGLINE,
    path: "/app/ask",
    modes: ["basic", "standard", "deep", "ultron_plus", "ultron_pro"],
    examples: [
      "Which payment provider gives my family the most INR for 1,000 USD sent from the US?",
      "Can you check the currency conversion for 500 GBP to EUR after fees?",
      "What is Wise?",
    ],
    labels: {
      recommendation: "Best pick",
      options: "Fee & payout breakdown",
      optionsCount: (n) => `${n} provider${n === 1 ? "" : "s"} compared`,
      claims: "Key details",
      warnings: "Watch out for",
      placeholder: `Ask ${AGENT_NAME} anything about cross-border money...`,
      followUpPlaceholder: `Ask ${AGENT_NAME} a follow-up...`,
      examplesTitle: "Quick corridors & comparisons",
      historyEmpty: `Your ${AGENT_NAME} research history will appear here.`,
    },
  },
  sunday: {
    id: "sunday",
    name: "Sunday",
    tagline: "The analyst for fintechs — who to partner with, who could buy from you, what a launch needs, and where you stand on price.",
    path: "/app/sunday",
    modes: ["standard", "deep"],
    examples: [
      "We're launching a neobank in the UAE. What do we need, and who can provide it?",
      "We're a stablecoin off-ramp in Nigeria. Who would buy from us?",
      "Who can take UPI payments for our business in India, and what do they charge?",
      "Who can collect and pay out Congolese francs (CDF) by API?",
      "Who is the price leader on USD→INR at $1,000, and by how many bps?",
    ],
    labels: {
      recommendation: "Price leader",
      options: "Competitor pricing",
      optionsCount: (n) => `${n} competitor${n === 1 ? "" : "s"} tracked`,
      claims: "Market moves",
      warnings: "Threats & risks",
      placeholder: "Ask Sunday about partners, clients, a launch, or a competitor...",
      followUpPlaceholder: "Ask Sunday a follow-up...",
      examplesTitle: "Try asking",
      historyEmpty: "Your Sunday briefings will appear here.",
    },
  },
};

export function agentProduct(product?: string | null): AgentProductSpec {
  return product === "sunday" ? AGENT_PRODUCTS.sunday : AGENT_PRODUCTS.metabolic;
}

/** The backdrop a chat paints behind the whole app: blue for Metabolic, red once Ultron is switched on, violet for Sunday. */
export function agentThemeFor(product: AgentProduct, mode?: AgentMode | null): AgentTheme {
  if (product === "sunday") return "sunday";
  return isUltronMode(mode) ? "ultron" : "metabolic";
}
