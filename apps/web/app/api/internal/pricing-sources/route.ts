import { ensureMigrated } from "@railor/database";
import { cronGuard } from "../../../../lib/cron";
import { scanSources } from "../../../../lib/intel-sources";

export const runtime="nodejs";
export const dynamic="force-dynamic";
export const maxDuration=90;

export async function POST(request:Request) {
  const denied=cronGuard(request);
  if(denied)return denied;
  try {
    if(!process.env.RAILOR_INTELLIGENCE_EXA_PROVIDERS?.trim())return Response.json({state:"disabled"});
    await ensureMigrated();
    const result=await scanSources();
    return Response.json(result,{status:["unavailable","unconfigured"].includes(result.state)?503:200});
  } catch {console.warn("pricing_source_scan_failed");return Response.json({state:"failed"},{status:503});}
}
export const GET=POST;
