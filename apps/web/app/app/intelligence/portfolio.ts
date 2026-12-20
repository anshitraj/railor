"use server";

import { headers } from "next/headers";
import { and, desc, eq, gte, inArray, isNull, lte } from "drizzle-orm";
import { z } from "zod";
import { getDb, pricingPortfolios as books, pricingTrials as trials, pricingWindows as windows, type RailorDb } from "@railor/database";
import { getSession } from "../../../lib/auth";
import { DEMO_EMAIL } from "../../../lib/demo";
import { consumeLimit, requestIdentityFromHeaders } from "../../../lib/rate-limit";
import { canEditFxMonitor } from "../../../lib/workspace-profile";
import { ticketId, HOUR, schedule, type Ticket } from "../../../lib/collection-plan";
import type { Capture, WindowRecord } from "../../../lib/intraday";
import { evaluateEvidence } from "../../../lib/portfolio-evidence";
import { byPriority, measurements, methods, policies, policyKey, recommend, type Policy, type Recommendation, type Measurement } from "../../../lib/portfolio";

const period=720*HOUR;
const revision=z.number().int().min(0).max(2_147_483_646);
const mutation=z.discriminatedUnion("kind",[
  z.object({kind:z.literal("save"),revision,rows:policies.refine(rows=>rows.length>0)}).strict(),
  z.object({kind:z.literal("remove"),revision,key:z.string().max(120)}).strict(),
  z.object({kind:z.literal("track"),revision,key:z.string().max(120),capture:z.string().uuid(),payout:z.number().positive()}).strict(),
  z.object({kind:z.literal("measure"),id:z.string().uuid(),values:measurements}).strict(),
]);

type Baseline={
  p:Policy; proposed:number; target:string; product:string; name:string; costBps:number; benchmark:string;
  projected:number; base:number; rank:number; newRank:number;
};
type Movement={change:number;at:string;capture:string};
type Confirmed={price:Policy;asOf:number;needsUpdate?:boolean};
export type Trial={
  id:string; baseline:Baseline; capture:string; started:number; due:number;
  measured:number|null; outcome:{values:Measurement;movement:Movement|null}|null;
};
export type Portfolio={
  revision:number; checkedAt:number; manager:boolean; demo?:boolean; items:Recommendation[];
  trials:Trial[]; more:boolean;
};

async function access(scope:string) {
  const s=await getSession();
  const org=s?.organization;
  if(!s || !org || !canEditFxMonitor(org,s.role) || scope!==org.id+"."+s.user.id)return;
  if(!await consumeLimit("pricing-portfolio",requestIdentityFromHeaders(await headers()),40,60_000))return;
  const demo=s.user.email===DEMO_EMAIL;
  return {org:org.id,user:s.user.id,demo,manager:!demo && (s.role==="admin" || s.role==="owner")};
}

type Reader=Pick<RailorDb,"select">;
// Group by scheduled transaction. One bounded read, regardless of the number of policies.
async function observations(db:Reader, rows:Ticket[], now:number) {
  const index=new Map<string,WindowRecord[]>();
  if(!rows.length)return index;
  const data=await db.select({id:windows.id,key:windows.routeKey,slot:windows.slot,payload:windows.payload})
    .from(windows).where(and(inArray(windows.routeKey,[...new Set(rows.map(ticketId))]),
      gte(windows.slot,new Date(now-30*HOUR)),lte(windows.capturedAt,new Date(now))));
  for(const r of data){
    const list=index.get(r.key)??[];
    list.push({id:r.id,slot:r.slot.toISOString(),payload:r.payload as Capture,signals:[]});
    index.set(r.key,list);
  }
  return index;
}

// On-demand discovery is limited to the 14 hourly tickets. Never treat a
// historically strong pair as evidence that a quote is actionable right now.
export async function findComparableRoutes(scope:string) {
  try{
    if(!await access(scope))return null;
    const now=Date.now();
    const tickets=schedule.filter(row=>row.every===1).map(row=>row.ticket);
    const index=await observations(await getDb(),tickets,now);
    const matches=tickets.flatMap(ticket=>{
      const evidence=evaluateEvidence({...ticket,payIn:"Bank",payOut:"Bank",exclude:""},
        index.get(ticketId(ticket))??[],now);
      if(evidence.reason || !evidence.checkBy)return [];
      return [{ticket,providers:evidence.peers.length,repeats:evidence.repeats,until:evidence.checkBy}];
    }).sort((a,b)=>b.providers-a.providers || b.repeats-a.repeats);
    return {now,matches};
  }catch{return null;}
}

// Show coverage before requesting any company economics. Return counts only.
export async function previewCoverage(scope:string,key:string,input:string,output:string) {
  try {
    if(!await access(scope))return null;
    const ticket=schedule.find(s=>ticketId(s.ticket)===key)?.ticket;
    const payIn=methods.find(x=>x===input),payOut=methods.find(x=>x===output);
    if(!ticket || !payIn || !payOut)return null;
    const db=await getDb();
    const now=Date.now();
    const index=await observations(db,[ticket],now);
    const data=(index.get(key)??[]).sort((a,b)=>Date.parse(b.slot)-Date.parse(a.slot));
    const {reason,repeats,peers,excluded}=evaluateEvidence({...ticket,payIn,payOut,exclude:""},data,now);
    const other=reason?methods.flatMap(f=>methods.flatMap(t=>{
      if(f===payIn && t===payOut || !data[0]?.payload.rows.some(q=>q.payIn===f && q.payOut===t))return [];
      const e=evaluateEvidence({...ticket,payIn:f,payOut:t,exclude:""},data,now);
      return e.reason?[]:[{payIn:f,payOut:t,count:e.peers.length}];
    })).sort((a,b)=>b.count-a.count)[0]:undefined;
    return {reason,repeats,count:peers.length,excluded,other};
  }catch{return null;}
}

export async function loadPortfolio(scope:string,page=0):Promise<Portfolio|null>{
  try{
    const actor=await access(scope);
    if(!actor || !Number.isSafeInteger(page) || page<0 || page>10000)return null;
    if(actor.demo)return {demo:true,manager:false,revision:0,checkedAt:Date.now(),items:[],trials:[],more:false};
    const db=await getDb();
    const [book]=await db.select().from(books).where(eq(books.organizationId,actor.org));
    const confirmed=(book?.policies??[]) as Confirmed[];
    const rows=policies.parse(confirmed.map(r=>r.price));
    const now=Date.now();
    const [index,history]=await Promise.all([
      observations(db,rows,now),
      db.select().from(trials).where(eq(trials.organizationId,actor.org))
        .orderBy(desc(trials.startedAt),desc(trials.id)).limit(21).offset(page*20),
    ]);
    return {revision:book?.revision??0,manager:actor.manager,checkedAt:now,
      items:rows.map((p,i)=>{
        const evidence=evaluateEvidence(p,index.get(ticketId(p))??[],now);
        if(confirmed[i]!.needsUpdate)evidence.reason="Change recorded. Update your customer rate to resume comparisons.";
        return recommend(p,evidence,confirmed[i]!.asOf,now);
      }).sort(byPriority),
      trials:history.slice(0,20).map(t=>({id:t.id,baseline:t.baseline as Baseline,capture:t.captureId,
        started:t.startedAt.getTime(),due:t.startedAt.getTime()+period,
        measured:t.measuredAt?.getTime()??null,outcome:t.measurement as Trial["outcome"]})),
      more:history.length>20};
  }catch{return null;}
}

// Compare the same competitor product at the end of the observation period.
// A later submission must not silently change the measurement window.
async function movement(db:Reader,b:Baseline,end:number):Promise<Movement|null> {
  const index=await observations(db,[b.p],end);
  const check=evaluateEvidence(b.p,index.get(ticketId(b.p))??[],end);
  const peer=check.peers.find(q=>q.slug===b.target && q.product===b.product);
  if(check.reason || !peer || peer.costBps==null || check.receipt?.ref?.source!==b.benchmark)return null;
  return {change:peer.costBps-b.costBps,at:peer.observedAt,capture:check.receipt.id};
}

type Reply={ok:boolean;message:string};
const fail=(message:string):Reply=>({ok:false,message});
const conflict=()=>fail("The portfolio changed. Refresh and check the latest prices.");
export async function updatePortfolio(scope:string,request:z.infer<typeof mutation>):Promise<Reply> {
  try{
    const actor=await access(scope);
    if(!actor?.manager)return fail("Only a workspace owner or admin can save changes.");
    const parsed=mutation.safeParse(request);
    if(!parsed.success)return fail("Check all values and remove duplicate routes.");
    const d=parsed.data;
    const db=await getDb();
    if(d.kind==="save" || d.kind==="remove"){
      const [book]=await db.select().from(books).where(eq(books.organizationId,actor.org));
      if((book?.revision??0)!==d.revision)return conflict();
      const stamp=new Date();
      const current=(book?.policies??[]) as Confirmed[];
      const keys=new Set(d.kind==="remove"?[d.key]:d.rows.map(policyKey));
      const updated=current.filter(r=>!keys.has(policyKey(r.price)));
      if(d.kind==="save")updated.push(...d.rows.map(price=>({price,asOf:stamp.getTime()})));
      else if(updated.length===current.length)return conflict();
      if(updated.length>150)return fail("Keep the portfolio within 150 prices.");
      const next={editorId:actor.user,revision:d.revision+1,policies:updated,confirmedAt:stamp};
      const saved=d.revision===0
        ? await db.insert(books).values({...next,organizationId:actor.org}).onConflictDoNothing().returning({id:books.revision})
        : await db.update(books).set(next).where(and(eq(books.organizationId,actor.org),eq(books.revision,d.revision))).returning({id:books.revision});
      return saved.length?{ok:true,message:"Workspace prices saved."}:conflict();
    }
    if(d.kind==="measure"){
      const condition=and(eq(trials.organizationId,actor.org),eq(trials.id,d.id),isNull(trials.measuredAt),
        lte(trials.startedAt,new Date(Date.now()-period)));
      const [t]=await db.select().from(trials).where(condition);
      if(!t)return fail("Check the 30-day window and whether results are already saved.");
      const response=await movement(db,t.baseline as Baseline,t.startedAt.getTime()+period);
      const saved=await db.update(trials).set({measurement:{values:d.values,movement:response},measuredAt:new Date(),measuredBy:actor.user})
        .where(condition).returning({id:trials.id});
      return saved.length?{ok:true,message:"30-day results recorded."}:conflict();
    }
    return await db.transaction(async tx=>{
      const [book]=await tx.select().from(books).where(eq(books.organizationId,actor.org)).for("update");
      if(!book || book.revision!==d.revision)return conflict();
      const entry=(book.policies as Confirmed[]).find(r=>policyKey(r.price)===d.key);
      if(!entry || entry.needsUpdate)return conflict();
      const p=entry.price;
      const now=Date.now();
      const index=await observations(tx,[p],now);
      const proof=evaluateEvidence(p,index.get(ticketId(p))??[],now);
      const {scenario,rank,action}=recommend(p,proof,entry.asOf,now);
      const peer=proof.peers[p.target-1];
      if(!scenario?.safe || scenario.proposed!==d.payout || !rank || action==="On target" || peer?.costBps==null ||
        proof.receipt?.id!==d.capture || !proof.receipt.ref)return fail("This price is no longer supported. Refresh the portfolio.");
      const [overlap]=await tx.select({id:trials.id}).from(trials).where(and(eq(trials.organizationId,actor.org),
        eq(trials.policyKey,d.key),gte(trials.startedAt,new Date(now-period))));
      if(overlap)return fail("This route already has a 30-day measurement in progress.");
      const baseline:Baseline={p,proposed:d.payout,target:peer.slug,product:peer.product,name:peer.name,costBps:peer.costBps,
        benchmark:proof.receipt.ref.source,projected:scenario.projected,base:scenario.base,rank,newRank:scenario.rank};
      const created=await tx.insert(trials).values({organizationId:actor.org,authorId:actor.user,captureId:d.capture,
        policyKey:d.key,baseline}).onConflictDoNothing().returning({id:trials.id});
      if(!created.length)return conflict();
      // The actual applied FX/fee split is unknown. Never keep recommending
      // the same change against a price the company just told us it replaced.
      entry.needsUpdate=true;
      await tx.update(books).set({revision:book.revision+1,policies:book.policies,editorId:actor.user})
        .where(eq(books.organizationId,actor.org));
      return {ok:true,message:"Measurement started. Update the route’s rate before comparing again."};
    });
  }catch{return fail("Couldn’t confirm the change. Refresh before retrying.");}
}
