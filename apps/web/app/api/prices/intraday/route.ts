import { getSession } from "../../../../lib/auth";
import { hasApprovedBusinessAccess } from "../../../../lib/workspace-profile";
import { cached } from "../../../../lib/cache";
import { summarizeTicket } from "../../../../lib/pricing-brief";
import { readBrief, observedCoverage, readWindows, recentAlerts, readAlertCoverage } from "../../../../lib/pricing-windows";
import { getDb, snapshotHistory } from "@railor/database";
import { historyStart, pricingWeek, weekDates } from "../../../../lib/pricing-week";
import { isSaneHistoricalQuote } from "../../../../lib/provider-history";
import { dailyComparison } from "../../../../lib/comparison-feed";
import { datedEvidence } from "../../../../lib/dated-evidence";
import { lastDueHour } from "../../../../lib/alert-coverage";
import { permittedWindows, windowQuery } from "../../../../lib/window-access";
import { ticketId } from "../../../../lib/collection-plan";
import { sourceReport } from "../../../../lib/intel-sources";
import { consumeLimit, requestIdentity } from "../../../../lib/rate-limit";

export const runtime="nodejs";
export const dynamic="force-dynamic";

export async function GET(request:Request) {
  try {
    const session=await getSession();
    if(!session?.organization) return Response.json({error:"sign_in"},{status:401});
    if(!hasApprovedBusinessAccess(session.organization)) return Response.json({error:"approval_required"},{status:403});
    if(!await consumeLimit("intraday",requestIdentity(request),60,60_000)) return Response.json({error:"slow_down"},{status:429});
    const params=new URL(request.url).searchParams;
    const init={headers:{"Cache-Control":"private, no-store"}};
    if(params.get("view")==="brief") {
      const now=Date.now();
      const result=await cached("pricing-brief:v1:"+Math.floor(now/30000),30_000,()=>readBrief(now));
      return Response.json({...result,servedAt:Date.now()},init);
    }
    if(params.get("view")==="health") {
      const now=Date.now();
      return Response.json(await cached("price-window-health:v1:"+lastDueHour(now),60_000,()=>readAlertCoverage(now)),init);
    }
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
    if (params.get("view")==="week") {
      const now=Date.now();
      const dates=weekDates(now);
      const key=["price-week:v1",ticketId(ticket),dates[6]].join(":");
      const week=await cached(key,120_000,async()=>{
        const [windows,daily,comparison,evidence]=await Promise.all([
          cached(["price-windows:v1",ticketId(ticket),168].join(":"),30_000,()=>readWindows(ticket,168,now)),
          getDb().then(db=>snapshotHistory(db,{...ticket,since:historyStart(now)})).catch(()=>null),
          dailyComparison(ticket,now),
          datedEvidence(ticket,now),
        ]);
        const valid=(daily??[]).map(d=>({date:d.date,quotes:d.quotes.filter(q=>
          isSaneHistoricalQuote(q,ticket.amount,ticket.from,q.midMarketRate))}));
        return {...pricingWeek(ticket,windows,valid,now),dailyAvailable:daily!==null,comparison,evidence};
      });
      return Response.json(week,init);
    }
    if(params.get("view")==="summary") {
      const asOf=Date.now();
      return Response.json({asOf,servedAt:asOf,routes:[summarizeTicket(ticket,captures,asOf)]},init);
    }
    // Never share cached permissions between buyers. Only send a per-check summary.
    const delivery=permittedWindows(captures,session.organization.id,Date.now(),process.env.RAILOR_INTRADAY_API_GRANTS)
      .map(c=>({id:c.id,quotes:c.quotes.length,references:c.quotes.filter(q=>q.reference).length}));
    return Response.json({captures,delivery},init);
  } catch {return Response.json({error:"temporarily_unavailable"},{status:503});}
}
