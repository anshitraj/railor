import "server-only";
import { and, desc, eq, gte, lt, sql } from "drizzle-orm";
import { getDb, pricingWindows as windows, type RailorDb } from "@railor/database";
import { cadence, HOUR, ticketId, type Ticket } from "./collection-plan";
import { detectSignals, matchedGroups, type Capture, type Signal, type WindowRecord } from "./intraday";
import { alertCoverage, lastDueHour } from "./alert-coverage";

export async function readAlertCoverage(now=Date.now()) {
  const db=await getDb();
  const last=lastDueHour(now);
  const rows=await db.select({
    slot:windows.slot,key:windows.routeKey,
    observed:sql<boolean>`jsonb_array_length(${windows.payload}->'rows')>0`,
    matched:sql<boolean>`coalesce(${windows.payload}->>'comparable','false')='true'`,
  }).from(windows).where(and(gte(windows.slot,new Date(last-23*HOUR)),lt(windows.slot,new Date(last+HOUR))));
  return alertCoverage(rows,now);
}

export const hourSlot=(time:number)=>new Date(Math.floor(time/HOUR)*HOUR);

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
  const created=await db.insert(windows).values({
    routeKey,slot,capturedAt:new Date(payload.capturedAt),
    payload:{...payload,comparable:matchedGroups(payload.rows).length>0},signals,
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
