import "server-only";
import { and, desc, eq, gte, inArray, lt, sql } from "drizzle-orm";
import { getDb, pricingWindows as windows, type RailorDb } from "@railor/database";
import { summarizeTicket, type Brief } from "./pricing-brief";
import { cadence, HOUR, legacyPlan, planned, schedule as planRows, ticketId, type Ticket } from "./collection-plan";
import { detectSignals, matchedGroups, type Capture, type Signal, type WindowRecord } from "./intraday";
import { alertCoverage, lastDueHour } from "./alert-coverage";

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
  const [launch]=await db.select({slot:windows.slot}).from(windows).orderBy(windows.slot).limit(1);
  const rows=await db.select({
    slot:windows.slot,key:windows.routeKey,
    scheduled:sql<boolean>`${windows.payload}->'schedule' is not null`,
    observed:sql<boolean>`jsonb_array_length(${windows.payload}->'rows')>0`,
    matched:sql<boolean>`coalesce(${windows.payload}->>'comparable','false')='true'`,
  }).from(windows).where(and(gte(windows.slot,new Date(last-23*HOUR)),lt(windows.slot,new Date(last+HOUR))));
  return alertCoverage(rows,now,launch?.slot.getTime()??Infinity);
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
  const start=hourSlot(now-(hours-1)*HOUR);
  const end=hourSlot(now+HOUR);
  const data=await db.select().from(windows).where(and(eq(windows.routeKey,ticketId(ticket)),
    gte(windows.slot,start),lt(windows.slot,end))).orderBy(desc(windows.slot)).limit(hours);
  return data.map(row=>({id:row.id,slot:row.slot.toISOString(),payload:row.payload as Capture,signals:row.signals as Signal[]}));
}

/** One day of server-generated alerts across scheduled routes, including while a browser was closed. */
export async function recentAlerts(now=Date.now()) {
  const db=await getDb();
  const data=await db.select({id:windows.id,captured:windows.capturedAt,signals:windows.signals,
    ticket:sql<Ticket>`${windows.payload}->'ticket'`}).from(windows)
    .where(and(gte(windows.capturedAt,new Date(now-24*HOUR)),sql`jsonb_array_length(${windows.signals}) > 0`))
    .orderBy(desc(windows.capturedAt),desc(windows.id));
  return data.flatMap(row=>(row.signals as Signal[]).map((signal,index)=>({
    id:row.id+"-"+index, captureId:row.id, captured:row.captured.toISOString(),ticket:row.ticket,signal,
  })));
}

/** Comparable checks per exact scheduled ticket, excluding the in-progress UTC hour. */
export async function observedCoverage(now=Date.now()) {
  const end=hourSlot(now);
  const db=await getDb();
  return db.select({
    key:windows.routeKey,
    checks:sql<number>`count(*)::int`,
    matched:sql<number>`count(*) filter (where ${windows.payload}->>'comparable' = 'true')::int`,
    last:sql<string|null>`max(${windows.payload}->>'capturedAt') filter (where ${windows.payload}->>'comparable' = 'true')`,
  }).from(windows).where(and(gte(windows.slot,new Date(end.getTime()-24*HOUR)),lt(windows.slot,end)))
    .groupBy(windows.routeKey);
}
