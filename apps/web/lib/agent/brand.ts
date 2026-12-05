/** The name and modes of Railor's research agent, used everywhere it appears in the app. */
export const AGENT_NAME = "Metabolic";
export const AGENT_TAGLINE = "Live corridor pricing, official docs, and real user reports — researched in parallel.";

export type UltronEffort = "plus" | "pro";
export type SelectableAgentMode = "standard" | "deep" | "ultron_plus" | "ultron_pro";
/** Includes legacy `"ultron"` saved in older localStorage threads (normalized to `"ultron_plus"`). */
export type AgentMode = SelectableAgentMode | "ultron";

export function normalizeAgentMode(mode?: string | null): SelectableAgentMode {
  if (mode === "ultron_pro") return "ultron_pro";
  if (mode === "ultron_plus" || mode === "ultron") return "ultron_plus";
  if (mode === "deep") return "deep";
  return "standard";
}

export function isUltronMode(mode?: AgentMode | null): boolean {
  return mode === "ultron" || mode === "ultron_plus" || mode === "ultron_pro";
}
