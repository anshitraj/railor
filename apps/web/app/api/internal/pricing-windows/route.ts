import { ensureMigrated, getDb } from "@railor/database";
import { cronGuard } from "../../../../lib/cron";
import { dueTickets, ticketId } from "../../../../lib/collection-plan";
import { CURRENCY_HOME_COUNTRY } from "../../../../lib/price-destination";
import { checkHealth, existing, hourSlot, storeWindow } from "../../../../lib/pricing-windows";
import { capture, matchedGroups } from "../../../../lib/intraday";
import { runPriceCheck } from "../../../../lib/pricing";

export const runtime="nodejs";
export const dynamic="force-dynamic";
export const maxDuration=300;

export async function POST(request:Request) {
  const denied=cronGuard(request);
  if(denied) return denied;
  const start=Date.now();
  const slot=hourSlot(start);
  const scheduled=dueTickets(slot.getUTCHours());
  try {
    await ensureMigrated();
    const db=await getDb();
    const done=await existing(db,slot);
    const tasks=scheduled.filter(t=>!done.has(ticketId(t)));
    let conflicted=0, recorded=0, empty=0, matched=0, failed=0, skipped=0, signals=0;
    for(let i=0;i<tasks.length;i+=3) {
      if(Date.now()-start>240_000) { skipped+=tasks.length-i; break; }
      await Promise.all(tasks.slice(i,i+3).map(async ticket=>{
        const {from,to,amount,profile}=ticket;
        try {
          const result=await runPriceCheck(null,{
            sourceCurrency:from,destinationCurrency:to,destinationCountry:CURRENCY_HOME_COUNTRY[to],amount,
            context:{profile,country:CURRENCY_HOME_COUNTRY[from]!,direction:"send",
              paymentMethod:"local_bank",purpose:profile==="personal"?"personal":"services"},
            includeMarket:true,
          },{intraday:true,paidWork:false,compact:true});
          const observation=capture(ticket,result,Date.now());
          if(hourSlot(Date.now()).getTime()!==slot.getTime()) { skipped++; return; }
          const saved=await storeWindow(db,slot,observation);
          if(!saved) { conflicted++; return; }
          recorded++;
          signals+=saved.signals;
          if(!observation.rows.length) empty++;
          if(matchedGroups(observation.rows).length) matched++;
        } catch { failed++; }
      }));
    }
    const health=await checkHealth(db,slot);
    const ok=!failed && !skipped && health.observed>0;
    const summary={ok,scheduled:scheduled.length,alreadySaved:scheduled.length-tasks.length,recorded,conflicted,empty,matched,failed,skipped,signals,health};
    if(!ok || !health.comparable) console.warn(JSON.stringify({event:"intraday_coverage_issue",...summary}));
    return Response.json(summary,{status:ok?200:503});
  } catch { console.warn("intraday_capture_unavailable"); return Response.json({ok:false,reason:"capture_unavailable"},{status:503}); }
}

export const GET=POST;
