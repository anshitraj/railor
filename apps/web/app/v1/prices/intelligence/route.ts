import { z } from "zod";
import { ApiError, snake } from "../../../../lib/api-auth";
import { v1Route } from "../../../../lib/v1";
import { loadProviderHistory } from "../../../../lib/provider-history";
import { summarize, validRoute } from "../../../../lib/fx-insights";
import { cached } from "../../../../lib/cache";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const query = z.object({
  from: z.string().toUpperCase(), to: z.string().toUpperCase(), amount: z.coerce.number(),
  profile: z.enum(["business","personal","freelancer"]).default("business"),
  days: z.enum(["7","30","90"]).default("30"),
  basis: z.enum(["live_public","published","both"]).default("both"),
}).refine(validRoute, "Choose distinct supported currencies and an amount from 1 to 10,000,000 with up to two decimals.");

export const GET = v1Route("/v1/prices/intelligence", "GET", async (context, request) => {
  if (context.tier !== "business" && context.tier !== "enterprise") {
    throw new ApiError(403,"business_required","Pricing intelligence requires a Business or Enterprise API key.");
  }
  const { from,to,amount,profile,days,basis } = query.parse(Object.fromEntries(new URL(request.url).searchParams));
  const range = days === "7" ? 7 : days === "30" ? 30 : 90;
  const today = new Date().toISOString().slice(0,10);
  const history = await cached(`provider-history:${today}:${from}:${to}:${amount}:${profile}:${days}`,120_000,
    () => loadProviderHistory({ from,to,amount,profile,days:range }));
  // Unlike the interactive chart, the API must never silently substitute a nearby amount.
  if (history.amount !== amount) throw new ApiError(404,"no_exact_amount","No observations for this amount. Recorded amounts: " + history.amounts.join(", "));
  const report = summarize(history,basis);
  return { body: snake({
    object:"pricing_intelligence", from,to,amount,profile,basis, days:range, coveredDays:report.covered,
    periodStart:history.days[0]?.date, periodEnd:history.days.at(-1)?.date,
    methodology:"Daily public quote snapshots in UTC. Gaps are relative to mid-market. Offers, payment methods and eligibility may vary. No settlement data.",
    providers: report.stats.map(p => ({ slug:p.latest.slug, name:p.latest.name, meanGapBps:p.mean, daysSeen:p.observations.length,
      daysHighest:p.leads, daysCompared:p.contested, observations:p.observations })),
  }) };
});
