import "server-only";
import { z } from "zod";
import { planned } from "./collection-plan";
import type { WindowRecord } from "./intraday";

export const windowQuery=z.object({
  from:z.string().toUpperCase(), to:z.string().toUpperCase(),
  amount:z.coerce.number().positive(), profile:z.enum(["personal","business"]),
  hours:z.enum(["24","72","168"]).default("24"),
}).refine(t=>!!planned(t),"This transaction is outside the collection schedule.");

// A paid API plan alone does not authorize downstream delivery of a supplier's data.
// Scope grants to the customer, source, product and collection period in private configuration.
const grant=z.object({
  organization:z.string().min(1), provider:z.string().min(1), host:z.string().min(1),
  from:z.string().regex(/^[A-Z]{3}$/),to:z.string().regex(/^[A-Z]{3}$/),profile:z.enum(["business","personal"]),
  startsAt:z.string().datetime(),expiresAt:z.string().datetime(),
  product:z.string(), referenceSource:z.string().min(1).optional(),
  amount:z.number().positive().optional(),
  origin:z.string().length(2).optional(), destination:z.string().length(2).optional(),
  payIn:z.string().min(1).optional(), payOut:z.string().min(1).optional(),
  offer:z.enum(["intro","discount","unmarked"]).optional(),
}).strict();
export function permittedWindows(windows:WindowRecord[],organization:string,now:number,config:string|undefined) {
  let input:unknown;
  try {input=JSON.parse(config??"[]");} catch {return [];}
  const parsed=grant.array().safeParse(input);
  if(!parsed.success) return [];
  return windows.flatMap(({id,slot,payload})=>{
    const {ticket,reference,capturedAt}=payload;
    const quotes=payload.rows.flatMap(q=>{
      const match=parsed.data.find(g=>g.organization===organization && g.provider===q.slug &&
        g.host===new URL(q.url).hostname && g.product===q.product && g.profile===ticket.profile &&
        (g.amount===undefined || g.amount===ticket.amount) && (!g.origin || g.origin===payload.origin) &&
        (!g.destination || g.destination===payload.destination) && (!g.payIn || g.payIn===q.payIn) &&
        (!g.payOut || g.payOut===q.payOut) && (!g.offer || g.offer===q.offer) &&
        g.from===ticket.from && g.to===ticket.to && Date.parse(g.startsAt)<=Date.parse(q.observedAt) &&
        Date.parse(g.startsAt)<=now && Date.parse(g.expiresAt)>now &&
        Date.parse(g.startsAt)<=Date.parse(capturedAt) && Date.parse(g.expiresAt)>Date.parse(capturedAt) &&
        Date.parse(g.expiresAt)>Date.parse(q.observedAt));
      if(!match) return [];
      const includeRef=reference && match.referenceSource===reference.source &&
        Date.parse(reference.observedAt)>=Date.parse(match.startsAt) && Date.parse(reference.observedAt)<Date.parse(match.expiresAt);
      return [{...q,costBps:includeRef?q.costBps:null,reference:includeRef?reference:null}];
    });
    return quotes.length ? [{id,slot,capturedAt,origin:payload.origin,destination:payload.destination,direction:payload.direction,quotes}] : [];
  });
}
