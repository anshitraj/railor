import { z } from "zod";
import { ApiError, snake, type PublicApiContext } from "./api-auth";
import { validRoute, type Insights } from "./fx-insights";
import { historyMethodology, readPricingIntelligence, requirePricingIntelligence } from "./pricing-intelligence";
import { extractTransferLimits } from "./format-provider-facts";
import { providerFacts } from "./provider-facts";
import { HISTORY_CHART_URI, historyChart } from "./mcp-history-chart";
import { ToolError } from "./railor-tools";

const query = z.strictObject({
  source_currency: z.string().trim().length(3).toUpperCase(),
  destination_currency: z.string().trim().length(3).toUpperCase(),
  amount: z.number().min(1).max(10_000_000).meta({ multipleOf: 0.01 }).describe("Exact send amount in source currency, up to two decimal places."),
  profile: z.enum(["business", "personal", "freelancer"]).default("business"),
  days: z.literal([7, 30, 90]).optional().describe("UTC days to read. 30 and 90 need a Business or Enterprise workspace. When omitted, 30 for those workspaces and 7 for everyone else."),
  basis: z.enum(["live_public", "published", "both"]).default("both"),
  provider: z.string().trim().min(1).max(128).toLowerCase().optional().describe("Provider slug from a summary. Returns daily observations for this provider."),
  offset: z.int().min(0).default(0).describe("Use next_offset from the previous page with the same inputs."),
});

const title = "Get historical transfer prices";
export const priceHistoryTool = {
  name: "get_price_history",
  title,
  annotations: { title, readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: true },
  description: "Compare recorded provider payouts and gaps to mid-market over 7, 30 or 90 UTC days for an exact send amount. Include a provider slug for dated payouts, fees, rates and available sources. The last 7 days are open to everyone. 30 and 90 days require Business or Enterprise access.",
  inputSchema: z.toJSONSchema(query, { target: "draft-7", io: "input" }),
  _meta: { ui: { resourceUri: HISTORY_CHART_URI } },
} as const;

/** The window anyone may read, signed in or not. */
const OPEN_DAYS = 7;
const hasFullHistory = (tier: PublicApiContext["tier"]) => tier === "business" || tier === "enterprise";

/** True when a caller with no workspace asks for a longer window, so the server can invite them to sign in. */
export function historyNeedsSignIn(args: Record<string, unknown>, tier: PublicApiContext["tier"]): boolean {
  return (tier === "anonymous" || tier === "agent") && (args.days === 30 || args.days === 90);
}

function summary(p: Insights["stats"][number], route: { from: string; to: string; amount: number }) {
  const first = p.observations[0]!;
  const facts = providerFacts(p.latest.slug, { from: route.from, to: route.to });
  const lim = facts?.limits?.lines.length
    ? extractTransferLimits(facts.limits.lines, route)
    : null;
  return {
    slug: p.latest.slug, name: p.latest.name, daysSeen: p.observations.length,
    daysHighest: p.leads, daysCompared: p.contested, meanGapBps: p.mean,
    delivery: facts?.delivery?.label ?? null,
    transferLimits: lim && (lim.min || lim.max)
      ? {
          min: lim.min?.formatted ?? null,
          max: lim.max ? `${lim.max.formatted}${lim.max.qualifier ? ` ${lim.max.qualifier}` : ""}` : null,
          status: lim.status,
        }
      : null,
    firstDate: first.date, firstPayout: first.payout, firstUrl: first.url,
    latestDate: p.latest.date, latestPayout: p.latest.payout, latestUrl: p.latest.url,
    latestBasis: p.latest.basis,
  };
}

/** The answer for the model, and the points for the chart shown beside it. */
export async function getPriceHistory(args: unknown, context: PublicApiContext) {
  try {
    const parsed = query.safeParse(args);
    if (!parsed.success) {
      throw new ToolError("Provide source_currency, destination_currency and a numeric amount. Use 7, 30 or 90 days and the listed optional filters.");
    }
    const { source_currency: from, destination_currency: to, amount, profile, basis, provider, offset } = parsed.data;
    const days = parsed.data.days ?? (hasFullHistory(context.tier) ? 30 : OPEN_DAYS);
    if (days > OPEN_DAYS) requirePricingIntelligence(context);
    if (!validRoute({ from, to, amount })) {
      throw new ToolError("Choose distinct supported currencies and an amount from 1 to 10,000,000 with up to two decimals.");
    }
    const { history, report, benchmarks } = await readPricingIntelligence({ from, to, amount, days, profile, basis });
    const common = {
      object: "price_history", sourceCurrency: from, destinationCurrency: to, amount, profile, days, basis,
      periodStart: history.days[0]?.date, periodEnd: history.days.at(-1)?.date,
      coveredDays: report.covered, providerCount: report.stats.length, reference: history.reference, benchmarks,
      methodology: historyMethodology + " Only observed days are included. A positive gap in basis points means a lower payout.",
      offset,
    };
    if (!provider) {
      const page = report.stats.slice(offset, offset + 10);
      const answer = snake({ ...common, providers: page.map((item) => summary(item, { from, to, amount })),
        nextOffset: offset + page.length < report.stats.length ? offset + page.length : null });
      return { answer, chart: historyChart({ from, to, amount }, report, page) };
    }

    // Select after ranking to keep comparisons against the entire market, including other pages.
    const selected = report.stats.find(p => p.latest.slug.toLowerCase() === provider);
    if (!selected) throw new ToolError("No observations for this provider and filters. Omit provider to list recorded providers.");
    const page = selected.observations.slice(offset, offset + 30);
    const references = new Map(report.days.map(day => [day.date, day.reference]));
    const answer = snake({ ...common, provider: summary(selected, { from, to, amount }),
      observations: page.map(({ date, payout, fee, feeCurrency, rate, basis, bps, url }) => ({
        date, payout, fee, feeCurrency, rate, basis, referencePayout: references.get(date), gapBps: bps, url,
      })),
      nextOffset: offset + page.length < selected.observations.length ? offset + page.length : null });
    return { answer, chart: historyChart({ from, to, amount }, report, [selected]) };
  } catch (error) {
    if (error instanceof ApiError && error.code === "business_required") {
      throw new ToolError("Price history over 30 or 90 days requires a Business or Enterprise workspace. Set days to 7, or connect that workspace with OAuth or a Railor API key.");
    }
    if (error instanceof ApiError && error.code === "no_exact_amount") throw new ToolError(error.message);
    throw error;
  }
}
