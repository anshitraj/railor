import { cronGuard } from "../../../../../lib/cron";
import { publicPricingCoverage } from "../../../../../lib/pricing-coverage";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// Unlike the parent scheduler hook, this endpoint can only read counters.
export async function GET(request: Request) {
  const denied = cronGuard(request);
  if (denied) return denied;
  const headers = { "Cache-Control": "private, no-store" };
  try {
    const diagnostics = new URL(request.url).searchParams.get("details") === "sources";
    return Response.json(await publicPricingCoverage(Date.now(), diagnostics), { headers });
  } catch {
    return Response.json({ error: "coverage_unavailable" }, { status: 503, headers });
  }
}
