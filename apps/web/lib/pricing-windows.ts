import "server-only";
import { and, eq, gte, inArray, lt, sql } from "drizzle-orm";
import { getDb, pricingWindows as windows, type RailorDb } from "@railor/database";
import { summarizeTicket, type Brief } from "./pricing-brief";
import { cadence, HOUR, legacyPlan, planned, schedule as planRows, ticketId, type Ticket } from "./collection-plan";
import { detectSignals, knownRails, matchedGroups, type Capture, type Signal, type WindowRecord } from "./intraday";
import { alertCoverage, lastDueHour } from "./alert-coverage";
import { captureEpochs, checkedCaptures, checkTotals, supportedSignals, validCaptures } from "./intraday-query";
import { sourcePage } from "./quote-evidence";

// Immutable public captures only. Refresh the ID list to notice gaps, late checks
// and deleted rows. Never cache a workspace's prices, permissions or decisions.
const priorityChecks = new Map<string,WindowRecord>();
const priorityTickets=planRows.filter(r=>r.every===1).map(r=>r.ticket);
const priorityCapacity=24*priorityTickets.length;

export async function readBrief(now=Date.now()):Promise<Brief> {
  const db=await getDb();
  const tickets=priorityTickets;
  const data=await db.select({key:windows.routeKey,id:windows.id})
    .from(windows).where(and(inArray(windows.routeKey,tickets.map(ticketId)),
      gte(windows.slot,hourSlot(now-23*HOUR)),lt(windows.capturedAt,new Date(now+1))));
  const local=new Map(priorityChecks);
  const missing=data.filter(w=>!local.has(w.id));
  if(missing.length) {
    const rows=await db.select({id:windows.id,slot:windows.slot,payload:windows.payload})
      .from(windows).where(inArray(windows.id,missing.map(w=>w.id))).orderBy(windows.slot);
    for(const row of rows) {
      const capture={id:row.id,slot:row.slot.toISOString(),payload:row.payload as Capture,signals:[]};
      local.set(row.id,capture);
      priorityChecks.set(row.id,capture);
      if(priorityChecks.size>priorityCapacity)priorityChecks.delete(priorityChecks.keys().next().value!);
    }
  }
  const groups=new Map<string,WindowRecord[]>();
  for(const w of data) {
    const stored=local.get(w.id);
    if(!stored)continue;
    const items=groups.get(w.key)??[];
    items.push(stored);
    groups.set(w.key,items);
  }
  return {asOf:now,routes:tickets.map(t=>summarizeTicket(t,groups.get(ticketId(t))??[],now))};
}

export async function readAlertCoverage(now=Date.now()) {
  const db=await getDb();
  const last=lastDueHour(now);
  const start=new Date(last-23*HOUR).toISOString();
  const end=new Date(last+HOUR).toISOString();
  const result=await db.execute(sql`
    with ${validCaptures(sql`w.slot < ${end}::timestamptz and w.captured_at <= ${new Date(now).toISOString()}::timestamptz`)},
      ${captureEpochs}, ${checkedCaptures(start)}, ${checkTotals}
    select launch, upgrade, key, slot, scheduled, observed, matched
    from epochs left join by_slot on true`);
  const rows=result.rows as {launch:string|null;upgrade:string|null;slot:string|null;key:string;scheduled:boolean;observed:boolean;matched:boolean}[];
  const {launch,upgrade}=rows[0]!;
  return alertCoverage(rows.flatMap(r=>r.slot?[{...r,slot:new Date(r.slot)}]:[]),now,
    launch ? new Date(launch).getTime() : Infinity, upgrade ? new Date(upgrade).getTime() : Infinity);
}

export const hourSlot=(time:number)=>new Date(Math.floor(time/HOUR)*HOUR);

/** A historical file needs the plan in effect that day, including during a
 * frequency change. Never use the first licensed quote as the activation date. */
export async function dailySchedule(ticket:Ticket,start:number) {
  const current=planned(ticket);
  if(!current) throw Error("Unscheduled pricing request");
  const legacy=legacyPlan(ticket);
  if(legacy && legacy.every===current.every && legacy.offset===current.offset)
    return {cadenceHours:current.every,scheduledChecks:24/current.every};
  const db=await getDb();
  const [activation]=await db.select({slot:windows.slot}).from(windows)
    .where(sql`${windows.payload} ? 'schedule'`).orderBy(windows.slot).limit(1);
  const change=activation?.slot.getTime()??Infinity;
  let scheduledChecks=0;
  for(let hour=0;hour<24;hour++) {
    const plan=start+hour*HOUR<change?legacy:current;
    if(plan && hour%plan.every===plan.offset) scheduledChecks++;
  }
  const cadenceHours=change>=start+24*HOUR && legacy ? legacy.every : current.every;
  return {cadenceHours,scheduledChecks,
    ...(change>start && change<start+24*HOUR ? {scheduleChangedAt:new Date(change).toISOString()} : {})};
}

export async function existing(db:RailorDb,slot:Date) {
  const saved=await db.select({key:windows.routeKey}).from(windows).where(eq(windows.slot,slot));
  return new Set(saved.map(w=>w.key));
}

export async function checkHealth(db:RailorDb,slot:Date) {
  const [row]=await db.select({
    observed:sql<number>`count(*) filter (where jsonb_array_length(${windows.payload}->'rows') > 0)::int`,
    comparable:sql<number>`count(*) filter (where ${windows.payload}->>'comparable' = 'true')::int`,
  }).from(windows).where(eq(windows.slot,slot));
  return {observed:row?.observed??0,comparable:row?.comparable??0};
}

/** The only write is an atomic insert. Scheduler retries cannot overwrite a successful capture. */
export async function storeWindow(db:RailorDb, slot:Date, payload:Capture) {
  const routeKey=ticketId(payload.ticket);
  const priorSlot=new Date(slot.getTime()-cadence(payload.ticket)*HOUR);
  const [previous]=await db.select({payload:windows.payload}).from(windows)
    .where(and(eq(windows.routeKey,routeKey),eq(windows.slot,priorSlot)));
  const signals=detectSignals(previous?.payload as Capture|undefined,payload);
  const plan=planned(payload.ticket);
  const schedule=plan ? {every:plan.every,offset:plan.offset} : undefined;
  const created=await db.insert(windows).values({
    routeKey,slot,capturedAt:new Date(payload.capturedAt),
    payload:{...payload,schedule,comparable:matchedGroups(payload.rows).length>0},signals,
  }).onConflictDoNothing().returning({id:windows.id});
  return created.length ? {signals:signals.length} : null;
}

export async function readWindows(ticket:Ticket,hours:number,now=Date.now()):Promise<WindowRecord[]> {
  const db=await getDb();
  const start=hourSlot(now-(hours-1)*HOUR).toISOString();
  const end=hourSlot(now+HOUR).toISOString();
  const key=ticketId(ticket);
  const result=await db.execute(sql`
    with ${validCaptures(sql`w.route_key = ${key} and w.slot >= ${start}::timestamptz
      and w.slot < ${end}::timestamptz and w.captured_at <= ${new Date(now).toISOString()}::timestamptz`,key)},
      ${supportedSignals(start)}, alerts as (
        select id, jsonb_agg(signal order by idx) as signals from supported group by id
      )
    select id, v.slot, v.payload, a.signals from valid v left join alerts a using (id)
    order by slot desc limit ${hours}`);
  return (result.rows as WindowRecord[]).map(row=>({...row,slot:new Date(row.slot).toISOString(),payload:checkedPayload(row.payload),
    signals:Array.isArray(row.signals)?row.signals.filter(validSignal):[]}));
}

// matchedGroups checks the quote itself. Only the surrounding capture can
// establish its fee currency and reference-relative cost. Keep rejected rows
// available for inspection, with their original values and exclusion reasons.
function checkedPayload(payload:Capture):Capture {
  const {reference,ticket}=payload;
  const rows=payload.rows.map(q=>{
    if(q.reason!==null)return q;
    const reason=!reference || typeof reference.source!=="string" || !reference.source.trim() ||
      !Number.isFinite(reference.rate) || reference.rate<=0 ? "Reference missing" :
      q.feeCurrency!==ticket.from && q.feeCurrency!==ticket.to ? "Fee in another currency" :
      q.costBps!==Math.round(10_000*(1-q.payout/(ticket.amount*reference.rate))) ? "Cost mismatch" : null;
    return reason ? {...q,reason} : q;
  });
  return {...payload,rows};
}

const methods=new Set<string>(knownRails);
function validSignal(s:Signal) {
  if(!s || !methods.has(s.payIn) || !methods.has(s.payOut) || !sourcePage(s.url) ||
     !Number.isFinite(s.payout) || !(s.payout>0) || !Number.isFinite(s.previousPayout) || !(s.previousPayout>0) ||
     !(Date.parse(s.previousAt)<Date.parse(s.observedAt)))return false;
  if(s.kind==="cost")return s.changeBps!==null && Number.isSafeInteger(s.changeBps) && Math.abs(s.changeBps)>=5 &&
    (!s.components || (Number.isSafeInteger(s.components.feeBps) && Number.isSafeInteger(s.components.fxBps) &&
     s.components.feeBps+s.components.fxBps===s.changeBps));
  return s.changeBps===null && (s.kind==="promotion_seen" && (s.offer==="intro" || s.offer==="discount") ||
    s.kind==="promotion_absent" && s.offer==="unmarked");
}

/** Keep the original array index for stable links when a sibling is omitted. */
export async function recentAlerts(now=Date.now()) {
  const db=await getDb();
  const start=now-24*HOUR;
  const result=await db.execute(sql`
    with ${validCaptures(sql`w.captured_at >= ${new Date(start).toISOString()}::timestamptz
        and w.captured_at <= ${new Date(now).toISOString()}::timestamptz`)},
      ${supportedSignals(hourSlot(start).toISOString())}
    select * from supported order by captured desc, id desc, idx`);
  const rows=result.rows as {id:string;captured:string;ticket:Ticket;signal:Signal;idx:number}[];
  return rows.filter(row=>validSignal(row.signal)).map(row=>({
    id:row.id+"-"+row.idx, captureId:row.id, captured:new Date(row.captured).toISOString(),ticket:row.ticket,signal:row.signal,
  }));
}

/** Comparable checks per exact scheduled ticket, excluding the in-progress UTC hour. */
export async function observedCoverage(now=Date.now()) {
  const end=hourSlot(now).toISOString();
  const start=hourSlot(now-24*HOUR).toISOString();
  const db=await getDb();
  const result=await db.execute(sql`
    with ${validCaptures(sql`w.slot >= ${start}::timestamptz and w.slot < ${end}::timestamptz`)},
      ${checkedCaptures(start)}, ${checkTotals}
    select key, count(*)::int as checks, count(*) filter(where matched)::int as matched,
      max(captured_at) filter(where matched) as last
    from by_slot group by key`);
  return (result.rows as {key:string;checks:number;matched:number;last:string|null}[])
    .map(row=>({...row,last:row.last ? new Date(row.last).toISOString() : null}));
}
