import { ensureMigrated } from "@railor/database";
import { cronGuard } from "../../../../lib/cron";
import { refreshPublicPrices } from "../../../../lib/scheduled-public-prices";
import { publicWatchEnabled } from "../../../../lib/watched-fees";
import { scanSources } from "../../../../lib/intel-sources";

export const runtime="nodejs";
export const dynamic="force-dynamic";
export const maxDuration=90;

export async function POST(request:Request) {
  const denied=cronGuard(request);
  if(denied)return denied;
  try {
    const legacy = !!process.env.RAILOR_INTELLIGENCE_EXA_PROVIDERS?.trim();
    if (!legacy && !publicWatchEnabled()) return Response.json({state:"disabled"});
    await ensureMigrated();
    const [result, watch] = await Promise.all([scanSources(), refreshPublicPrices()]);
    const failed = ["unavailable","unconfigured"].includes(result.state) || ["degraded","unconfigured"].includes(watch.state);
    const summary = !publicWatchEnabled() ? result : legacy ? { ...result, watch } : watch;
    return Response.json(summary,{status:failed?503:200});
  } catch {console.warn("pricing_source_scan_failed");return Response.json({state:"failed"},{status:503});}
}
export const GET=POST;
