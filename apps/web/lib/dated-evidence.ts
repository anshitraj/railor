import "server-only";
import { fetchBdtHistory, fetchProfecoComparison } from "@railor/core/guest-calculators";
import { cached } from "./cache";
import { consumeLimit } from "./rate-limit";
import { HOUR, type Ticket } from "./collection-plan";

// This evidence has no comparable budget. Keep it out of the quote and alert pipeline.
// Fetch at most one file per UTC date and currency across amounts and workers.
export async function datedEvidence(ticket:Ticket,now:number) {
  if (ticket.profile!=="personal") return null;
  const bdt=ticket.to==="BDT" && ["USD","GBP","AUD"].includes(ticket.from);
  const mexico=ticket.from==="USD" && ticket.to==="MXN" && process.env.RAILOR_PROFECO_DISPLAY==="1";
  if (!bdt && !mexico) return null;
  // Allow a full hour across the UTC quota reset even on different workers.
  if (bdt && new Date(now).getUTCHours()===0) return null;
  const id=bdt?"bdt-"+ticket.from:"profeco-chicago";
  const date=new Date(now).toISOString().slice(0,10);
  try {
    return await cached("dated-evidence:"+id+":"+date,24*HOUR,async()=>{
      if (!await consumeLimit("dated-source",id,1,24*HOUR)) return null;
      if (bdt) {
        const rates=await fetchBdtHistory(ticket.from,new Date(now));
        return rates.length ? {kind:"rates" as const,rates} : null;
      }
      const rows=await fetchProfecoComparison();
      return rows.length ? {kind:"weekly" as const,rows} : null;
    });
  } catch { return null; }
}
