import type { AgentAnswer, AnswerOption } from "../../../lib/agent/engine";
import { resolveProviderSlug } from "./source-visuals";

export function providerKey(option: Pick<AnswerOption, "name" | "slug">) {
  const slug = resolveProviderSlug(option.name, option.slug)?.slug ?? option.slug ?? option.name;
  return slug.toLowerCase().replace(/[^a-z0-9]/g, "");
}

export function providerSummary(answer: AgentAnswer) {
  const shown = new Set(answer.options.map(providerKey)).size;
  const compared = answer.comparison?.providerCount;
  if (!compared || compared === 1 || compared < shown) return `${shown} provider${shown === 1 ? "" : "s"} shown`;
  return `${compared} providers compared${compared > shown ? ` · ${shown} shown` : ""}`;
}

// Older saved answers have no structured comparison. Only repeat an explicit
// payout/amount pair in a checked, single-provider headline. Never infer a
// payout from fees, rates, other providers or arbitrary numbers in the summary.
export function savedHeadlinePayout(answer: AgentAnswer) {
  if (answer.comparison || answer.options.length !== 1 || answer.summaryStatus !== "verified") return null;
  const option = answer.options[0]!;
  if (option.status !== "verified" || !option.evidence.some(id => answer.evidence.some(e => e.id === id))
    || !answer.headline.toLowerCase().startsWith(option.name.toLowerCase() + " ")) return null;
  const match = answer.headline.match(/\b([A-Z]{3})\s*(?:to|→|->)\s*([A-Z]{3})\s*\(([₹€£$])([\d,]+(?:\.\d{1,2})?) on ([₹€£$])([\d,]+(?:\.\d{1,2})?)(?=[,)])/);
  if (!match || /\b(?:fee|saved|savings|less|more|versus|vs|compared)\b/i.test(answer.headline.slice(0, match.index))) return null;
  const [, from, to, payoutSymbol, payout, sendSymbol, amount] = match;
  const symbols: Record<string, string> = { USD: "$", INR: "₹", GBP: "£", EUR: "€" };
  if (from === to || symbols[from!] !== sendSymbol || symbols[to!] !== payoutSymbol ||
    answer.headline.split(payoutSymbol!).length !== 2) return null;
  return { receives: payout + " " + to, sent: amount + " " + from };
}
