import { ensureMigrated, getDb } from "@railor/database";
import { cronGuard } from "../../../../lib/cron";
import { dueTickets, ticketId } from "../../../../lib/collection-plan";
import { CURRENCY_HOME_COUNTRY } from "../../../../lib/price-destination";
import { checkHealth, existing, hourSlot, storeWindow } from "../../../../lib/pricing-windows";
import { capture, matchedGroups } from "../../../../lib/intraday";
import { runPriceCheck } from "../../../../lib/pricing";
import { scheduledTransport } from "../../../../lib/scheduled-transport";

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
    const transport={retried:0,recovered:0};
    const deadline=Math.min(start+240_000,slot.getTime()+3_600_000);
    const publicTransport=scheduledTransport(fetch,transport,deadline);
    let conflicted=0, recorded=0, empty=0, matched=0, failed=0, skipped=0, signals=0;
    let next=0;
    // A slow provider should occupy only its own worker. Keep the original
    // cap of three concurrent transactions and stop starting work at cutoff.
    async function worker() {
      while(next<tasks.length && Date.now()<deadline) {
        const ticket=tasks[next++]!;
        const {from,to,amount,profile}=ticket;
        try {
          const result=await runPriceCheck(null,{
            sourceCurrency:from,destinationCurrency:to,destinationCountry:CURRENCY_HOME_COUNTRY[to],amount,
            context:{profile,country:CURRENCY_HOME_COUNTRY[from]!,direction:"send",
              paymentMethod:"local_bank",purpose:profile==="personal"?"personal":"services"},
            // No third-party comparison feed. Only direct public quotes can enter a window.
            includeMarket:false,
          },{intraday:true,paidWork:false,compact:true,publicTransport});
          const observation=capture(ticket,result,Date.now());
          if(hourSlot(Date.now()).getTime()!==slot.getTime()) { skipped++; continue; }
          const saved=await storeWindow(db,slot,observation);
          if(!saved) { conflicted++; continue; }
          recorded++;
          signals+=saved.signals;
          if(!observation.rows.length) empty++;
          if(matchedGroups(observation.rows).length) matched++;
        } catch { failed++; }
      }
    }
    await Promise.all([worker(),worker(),worker()]);
    skipped+=tasks.length-next;
    const health=await checkHealth(db,slot);
    const ok=!failed && !skipped && health.observed>0;
    const summary={ok,scheduled:scheduled.length,alreadySaved:scheduled.length-tasks.length,recorded,conflicted,empty,matched,failed,skipped,signals,health,transport};
    if(!ok || !health.comparable) console.warn(JSON.stringify({event:"intraday_coverage_issue",...summary}));
    return Response.json(summary,{status:ok?200:503});
  } catch { console.warn("intraday_capture_unavailable"); return Response.json({ok:false,reason:"capture_unavailable"},{status:503}); }
}

export const GET=POST;
