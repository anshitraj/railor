import { z } from "zod";
import { snake } from "../../../../lib/api-auth";
import { v1Route } from "../../../../lib/v1";
import { validRoute } from "../../../../lib/fx-insights";
import { historyMethodology, readPricingIntelligence, requirePricingIntelligence } from "../../../../lib/pricing-intelligence";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const query = z.object({
  from: z.string().toUpperCase(), to: z.string().toUpperCase(), amount: z.coerce.number(),
  profile: z.enum(["business","personal","freelancer"]).default("business"),
  days: z.enum(["7","30","90"]).default("30"),
  basis: z.enum(["live_public","published","both"]).default("both"),
}).refine(validRoute, "Choose distinct supported currencies and an amount from 1 to 10,000,000 with up to two decimals.");

export const GET = v1Route("/v1/prices/intelligence", "GET", async (context, request) => {
  requirePricingIntelligence(context);
  const { from,to,amount,profile,days,basis } = query.parse(Object.fromEntries(new URL(request.url).searchParams));
  const range = days === "7" ? 7 : days === "30" ? 30 : 90;
  const { history, report, benchmarks } = await readPricingIntelligence({ from, to, amount, profile, days: range, basis });
  return { body: snake({
    object:"pricing_intelligence", from,to,amount,profile,basis, days:range, coveredDays:report.covered,
    periodStart:history.days[0]?.date, periodEnd:history.days.at(-1)?.date,
    reference: history.reference, benchmarks, methodology: historyMethodology,
    providers: report.stats.map(p => ({ slug:p.latest.slug, name:p.latest.name, meanGapBps:p.mean, daysSeen:p.observations.length,
      daysHighest:p.leads, daysCompared:p.contested, observations:p.observations })),
  }) };
});
