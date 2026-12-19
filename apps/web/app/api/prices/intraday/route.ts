import { getSession } from "../../../../lib/auth";
import { hasApprovedBusinessAccess } from "../../../../lib/workspace-profile";
import { cached } from "../../../../lib/cache";
import { observedCoverage, readWindows, recentAlerts } from "../../../../lib/pricing-windows";
import { permittedWindows, windowQuery } from "../../../../lib/window-access";
import { ticketId } from "../../../../lib/collection-plan";
import { sourceReport } from "../../../../lib/intel-sources";
import { consumeLimit, requestIdentity } from "../../../../lib/rate-limit";

export const runtime="nodejs";
export const dynamic="force-dynamic";

export async function GET(request:Request) {
  const session=await getSession();
  if(!session?.organization) return Response.json({error:"sign_in"},{status:401});
  if(!hasApprovedBusinessAccess(session.organization)) return Response.json({error:"approval_required"},{status:403});
  if(!await consumeLimit("intraday",requestIdentity(request),60,60_000)) return Response.json({error:"slow_down"},{status:429});
  const params=new URL(request.url).searchParams;
  const init={headers:{"Cache-Control":"private, no-store"}};
  try {
    if(params.get("view")==="sources") return Response.json(
      await cached("pricing-intelligence-sources:v1",120_000,()=>sourceReport()),init);
    if(params.get("view")==="coverage") return Response.json(
      await cached("price-window-coverage:v1",60_000,()=>observedCoverage()),init);
    if(params.get("view")==="alerts") return Response.json(
      await cached("price-window-alerts:v1",30_000,()=>recentAlerts()),init);
    const parsed=windowQuery.safeParse(Object.fromEntries(params));
    if(!parsed.success) return Response.json({error:"unscheduled"},{status:400});
    const {hours,...ticket}=parsed.data;
    const key=["price-windows:v1",ticketId(ticket),hours].join(":");
    const captures=await cached(key,30_000,()=>readWindows(ticket,Number(hours)));
    // Never share cached permissions between buyers. Only send a per-check summary.
    const delivery=permittedWindows(captures,session.organization.id,Date.now(),process.env.RAILOR_INTRADAY_API_GRANTS)
      .map(c=>({id:c.id,quotes:c.quotes.length,references:c.quotes.filter(q=>q.reference).length}));
    return Response.json({captures,delivery},init);
  } catch {return Response.json({error:"temporarily_unavailable"},{status:503});}
}
