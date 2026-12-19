import { dueTickets, HOUR, ticketId } from "./collection-plan";

export type Check = { slot: Date; key: string; observed: boolean; matched: boolean };
export type Hour = { slot: string; planned: number; saved: number; observed: number; matched: number };
export type AlertCoverage = {
  hours: Hour[];
  planned: number;
  saved: number;
  observed: number;
  matched: number;
  lastObserved: string | null;
};

// Allow the :05 job, its full four-minute budget and a retry before marking an hour missed.
export function lastDueHour(now:number) {
  return Math.floor((now-15*60_000)/HOUR)*HOUR;
}

/** A saved empty result is not a quote. Count distinct scheduled transactions only.
 * Same-slot comparison coverage is separate from consecutive observations used for alerts. */
export function alertCoverage(rows:Check[], now:number):AlertCoverage {
  const last=lastDueHour(now);
  const index=new Map<number,Map<string,Check>>();
  for (const row of rows) {
    const stamp=row.slot.getTime();
    if (!index.has(stamp)) index.set(stamp,new Map());
    index.get(stamp)!.set(row.key,row);
  }
  const totals:AlertCoverage={hours:[],planned:0,saved:0,observed:0,matched:0,lastObserved:null};
  for(let i=23;i>=0;i--){
    const slot=new Date(last-i*HOUR);
    const due=dueTickets(slot.getUTCHours());
    const checks=index.get(slot.getTime());
    const hour:Hour={slot:slot.toISOString(),planned:due.length,saved:0,observed:0,matched:0};
    for(const ticket of due) {
      const row=checks?.get(ticketId(ticket));
      if(!row)continue;
      hour.saved++;
      if(!row.observed)continue;
      hour.observed++;
      if(row.matched)hour.matched++;
    }
    totals.hours.push(hour);
    totals.planned+=hour.planned;
    totals.saved+=hour.saved;
    totals.observed+=hour.observed;
    totals.matched+=hour.matched;
    if(hour.observed)totals.lastObserved=hour.slot;
  }
  return totals;
}
