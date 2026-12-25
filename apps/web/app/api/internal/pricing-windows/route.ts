import { ensureMigrated, getDb, type RailorDb } from "@railor/database";
import { comparePrices, type PriceCheckInput } from "@railor/core";
import { bufferCapture, down } from "../../../../lib/pricing-buffer";
import { refreshPublicPrices } from "../../../../lib/scheduled-public-prices";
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
    const bucket=process.env.RAILOR_INTRADAY_FALLBACK_BUCKET?.trim();
    let primary:RailorDb|undefined;
    let done=new Set<string>();
    try {
      // The migration journal treats any read error as a new database. Read
      // the slot first when buffering, so a wrapped quota error is preserved.
      // No writes are permitted until ensureMigrated succeeds.
      if(!bucket)await ensureMigrated();
      const db=await getDb();
      done=await existing(db,slot);
      if(bucket)await ensureMigrated();
      primary=db;
    } catch(error) {
      if(!bucket || !down(error))throw error;
    }
    let buffered=0;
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
          const input:PriceCheckInput={
            sourceCurrency:from,destinationCurrency:to,destinationCountry:CURRENCY_HOME_COUNTRY[to],amount,
            context:{profile,country:CURRENCY_HOME_COUNTRY[from]!,direction:"send",
              // UAE suppliers can be paid from an existing AED balance too.
              // capture() groups by the observed funding and payout methods.
              paymentMethod:from==="AED" && profile==="business" ? undefined : "local_bank",
              purpose:profile==="personal"?"personal":"services"},
            // No third-party comparison feed. Only direct public quotes can enter a window.
            includeMarket:false,
          };
          // During an outage, omit every database-backed enrichment dependency.
          const result=primary
            ?await runPriceCheck(null,input,{intraday:true,paidWork:false,compact:true,publicTransport})
            :await comparePrices(input,{fresh:true,publicTransport});
          const observation=capture(ticket,result,Date.now());
          if(hourSlot(Date.now()).getTime()!==slot.getTime()) { skipped++; continue; }
          async function saveForRecovery() {
            if(!bucket)throw Error("Storage unavailable");
            await bufferCapture(bucket,slot,observation);
            buffered++;
          }
          if(!primary){await saveForRecovery();continue;}
          let saved;
          try {
            saved=await storeWindow(primary,slot,observation);
          } catch(error) {
            if(!bucket || !down(error))throw error;
            primary=undefined;
            await saveForRecovery();
            continue;
          }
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
    if(!primary) {
      const summary={ok:false,reason:"primary_unavailable",scheduled:scheduled.length,recorded,buffered,failed,skipped};
      console.warn(JSON.stringify({event:"intraday_coverage_issue",...summary}));
      return Response.json(summary,{status:503});
    }
    const health=await checkHealth(primary,slot);
    const ok=!failed && !skipped && health.observed>0;
    // Give provider calculators and immutable capture priority. Credit-backed
    // reads have their own reservations and must never turn a saved slot into a retry.
    const sourceCheck = ok && Date.now() - start < 215_000
      ? await refreshPublicPrices(new Date(start)).catch(() => ({ state: "failed" }))
      : { state: "skipped" };
    if (["failed","degraded","unconfigured"].includes(sourceCheck.state)) {
      console.warn("public_pricing_sources_unavailable", sourceCheck.state);
    }
    const summary={ok,sourceCheck,scheduled:scheduled.length,alreadySaved:scheduled.length-tasks.length,recorded,conflicted,empty,matched,failed,skipped,signals,health,transport};
    if(!ok || !health.comparable) console.warn(JSON.stringify({event:"intraday_coverage_issue",...summary}));
    return Response.json(summary,{status:ok?200:503});
  } catch { console.warn("intraday_capture_unavailable"); return Response.json({ok:false,reason:"capture_unavailable"},{status:503}); }
}

export const GET=POST;
