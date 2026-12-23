import { createHash } from "node:crypto";
import { ApiError, snake } from "../../../../lib/api-auth";
import { v1Route } from "../../../../lib/v1";
import { requirePricingIntelligence } from "../../../../lib/pricing-intelligence";
import { dailySchedule, readWindows } from "../../../../lib/pricing-windows";
import { windowQuery, permittedWindows } from "../../../../lib/window-access";
import { cadence, HOUR } from "../../../../lib/collection-plan";

export const runtime="nodejs";
export const dynamic="force-dynamic";

export const GET=v1Route("/v1/prices/intraday","GET",async(context,request)=>{
  requirePricingIntelligence(context);
  const params=new URL(request.url).searchParams;
  const {hours,...ticket}=windowQuery.parse(Object.fromEntries(params));
  const day=params.get("day");
  const now=Date.now();
  const start=day===null?null:Date.parse(day+"T00:00:00Z");
  if(start!==null && (params.has("hours") || params.getAll("day").length!==1 ||
    !Number.isFinite(start) || new Date(start).toISOString().slice(0,10)!==day || start+24*HOUR>now))
    throw new ApiError(400,"invalid_day","Use one completed UTC day in YYYY-MM-DD format without hours.");
  const captures=permittedWindows(await readWindows(ticket,Number(hours),start===null?now:start+24*HOUR-1),
    context.organizationId,Date.now(),process.env.RAILOR_INTRADAY_API_GRANTS);
  if(!captures.length) throw new ApiError(404,"no_deliverable_observations","No permitted observations for this request.");
  const body=snake({
    object:"intraday_prices",version:1,...ticket,hours:Number(hours),captures,
    ...(start!==null ? {day,...await dailySchedule(ticket,start),deliveredChecks:captures.length} : {cadenceHours:cadence(ticket)}),
    methodology:"Scheduled public calculators. Each id is one immutable check. Compare identical methods and offer status within a check. Unmarked means no promotion detected. Missing or unlicensed observations are omitted.",
  });
  const captures_sha256=createHash("sha256").update(JSON.stringify(body.captures)).digest("hex");
  const headers:Record<string,string>={"Cache-Control":"private, no-store"};
  if(day) headers["Content-Disposition"]='attachment; filename="railor-'+ticket.from+'-'+ticket.to+'-'+ticket.profile+'-'+ticket.amount+'-'+day+'.json"';
  return {body:{...body,captures_sha256},headers};
});
