import { cadence, HOUR, ticketId, type Ticket } from "./collection-plan";
import type { WindowRecord } from "./intraday";
import { evaluateEvidence } from "./portfolio-evidence";
import { quoteBlocker } from "./quote-evidence";

// Summarize the exact bank ticket with the same gates the pricing engine uses.
// Numbers here are counts, never a second feed of quotes or company prices.
export function summarizeTicket(ticket:Ticket, records:WindowRecord[], now:number) {
  const evidence=evaluateEvidence({...ticket,payIn:"Bank",payOut:"Bank",exclude:""},records,now);
  const latest=records.find(w=>w.id===evidence.receipt?.id);
  const rows=latest?.payload.rows??[];
  const blocked=new Map<string,number>();
  if(latest)for(const q of rows) {
    const reason=q.payIn==="Unknown"||q.payOut==="Unknown"?"Payment method missing":
      q.payIn!=="Bank"||q.payOut!=="Bank"?"Different payment method":
      quoteBlocker(latest,q,now);
    if(reason)blocked.set(reason,(blocked.get(reason)??0)+1);
  }
  const top=[...blocked.entries()].sort((a,b)=>b[1]-a[1])[0];
  let reason=evidence.reason;
  if(latest && reason && evidence.peers.length<2 && now>=Date.parse(latest.payload.capturedAt) &&
      now<Date.parse(latest.slot)+cadence(ticket)*HOUR) {
    reason=rows.length ? top?.[0]??evidence.excluded[0]??reason : "No public quotes returned";
  }
  return {
    ticket,seen:new Set(rows.map(q=>q.slug)).size,peers:evidence.peers.length,
    checked:evidence.receipt?.at??null, until:evidence.checkBy,
    ready:!evidence.reason, reason, repeats:evidence.repeats,
    checks:records.filter(r=>Date.parse(r.slot)>now-24*HOUR && Date.parse(r.slot)<=now &&
      ticketId(r.payload.ticket)===ticketId(ticket)).length,
  };
}
export type TicketSummary=ReturnType<typeof summarizeTicket>;
export type Brief={asOf:number;routes:TicketSummary[]};
