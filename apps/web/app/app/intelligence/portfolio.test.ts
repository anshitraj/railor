import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { readFileSync } from "node:fs";
import { afterAll, beforeAll, beforeEach, expect, it, vi } from "vitest";
import { pricingWindows, schema } from "@railor/database";
import { HOUR,ticketId } from "../../../lib/collection-plan";
import { policyKey, type Policy } from "../../../lib/portfolio";
import { readBrief } from "../../../lib/pricing-windows";
import { findComparableRoutes, loadPortfolio, previewCoverage, updatePortfolio } from "./portfolio";

const mocks=vi.hoisted(()=>({session:vi.fn(),db:vi.fn()}));
vi.mock("server-only",()=>({}));
vi.mock("@railor/database",async original=>({...await original<typeof import("@railor/database")>(),getDb:mocks.db}));
vi.mock("../../../lib/auth",()=>({getSession:mocks.session}));
vi.mock("../../../lib/demo",()=>({DEMO_EMAIL:"shared@example.invalid"}));
vi.mock("../../../lib/rate-limit",()=>({consumeLimit:()=>true,requestIdentityFromHeaders:()=>"synthetic"}));
vi.mock("next/headers",()=>({headers:async()=>new Headers()}));
const pg=new PGlite();
const db=drizzle(pg,{schema});
const actor=crypto.randomUUID(),org=crypto.randomUUID(),other=crypto.randomUUID();
const scope=org+"."+actor;
const user=(id=org,role="owner",businessStatus="approved")=>
  mocks.session.mockResolvedValue({user:{id:actor},organization:{id,businessStatus},role});
const p:Policy={from:"USD",to:"EUR",profile:"personal",amount:1000,payIn:"Bank",payOut:"Bank",exclude:"",
  fee:0,rate:0.995,target:1,funding:1,floor:1,settlement:1,volume:200};
const init={kind:"save" as const,revision:0,rows:[p]};
const script=(name:string)=>readFileSync(new URL("../../../../../packages/database/drizzle/"+name+".sql",import.meta.url),"utf8");

async function snapshots(at:number,delta=0){
  const slot=Math.floor(at/HOUR)*HOUR;
  for (const i of [0,1,2]) {
    const stamp=new Date(slot-i*HOUR);
    const observedAt=stamp.toISOString();
    const rows=["alpha","bravo"].map((slug,index)=>({
      slug,name:slug,url:"https://example.invalid/quote",product:"bank",offer:"unmarked",reason:null,
      observedAt,eligibility:"documented",rate:1,payIn:p.payIn,payOut:p.payOut,expiresAt:null,
      payout:990-index-delta,fee:10+index+delta,feeCurrency:p.from,costBps:(10+index+delta)*10,
    }));
    await db.insert(pricingWindows).values({routeKey:ticketId(p),capturedAt:stamp,slot:stamp,signals:[],
      payload:{version:1,origin:"US",destination:"DE",ticket:{from:p.from,to:p.to,amount:p.amount,profile:p.profile},
        direction:"send",capturedAt:observedAt,rows,reference:{source:"sample",rate:1,observedAt}}});
  }
}
beforeAll(async()=>{
  await pg.exec("create table organizations (id uuid primary key)");
  await pg.query("insert into organizations (id) values ($1),($2)",[org,other]);
  await pg.exec(script("0052_pricing_windows"));
  await snapshots(Date.now());
  await snapshots(Date.now()+720*HOUR,2);
  // Rehearse the additive migration and a transaction rollback around existing data.
  await pg.exec("begin");
  await pg.exec(script("0056_pricing_portfolio"));
  await pg.exec("rollback");
  expect(await db.select().from(pricingWindows)).toHaveLength(6);
  await pg.exec(script("0056_pricing_portfolio"));
  mocks.db.mockResolvedValue(db);
},45000);
afterAll(async()=>{vi.restoreAllMocks();await pg.close();});
beforeEach(async()=>{
  await pg.exec("truncate pricing_trials, pricing_portfolios");
});

it("refreshes priority checks from immutable ids and never promotes stale or future quotes",async()=>{
  const now=Date.now();
  const result=await readBrief(now);
  const ready=result.routes.filter(r=>r.ready);
  expect(ready).toHaveLength(1);
  expect(ready[0]).toMatchObject({ticket:{profile:"personal",from:"USD",to:"EUR"},peers:2,repeats:3});
  expect(JSON.stringify(result)).not.toContain("alpha");
  expect(await readBrief(now)).toEqual(result);
  expect((await readBrief(now+HOUR)).routes.filter(r=>r.ready)).toHaveLength(0);
});
it("restricts private costs to the current approved workspace and prevents stale or malformed imports",async()=>{
  mocks.session.mockResolvedValue({user:{id:actor,email:"shared@example.invalid"},organization:{id:org,businessStatus:"approved"},role:"owner"});
  expect(await loadPortfolio(scope)).toMatchObject({demo:true,manager:false,items:[],trials:[]});
  expect((await updatePortfolio(scope,init)).ok).toBe(false);
  user(org,"owner","pending");
  expect(await loadPortfolio(scope)).toBeNull();
  expect(await findComparableRoutes(scope)).toBeNull();
  expect(await previewCoverage(scope,ticketId(p),"Bank","Bank")).toBeNull();
  expect((await updatePortfolio(scope,init)).ok).toBe(false);
  user(org,"viewer");
  expect(await loadPortfolio(scope)).toBeNull();
  user(org,"member");
  expect((await updatePortfolio(scope,init)).ok).toBe(false);
  user();
  const routes=await findComparableRoutes(scope);
  expect(routes?.matches).toHaveLength(1);
  expect(routes?.matches[0]).toMatchObject({ticket:{profile:"personal",from:p.from,to:p.to},providers:2,repeats:3});
  expect(await previewCoverage(scope,ticketId(p),"Bank","Bank")).toMatchObject({count:2,repeats:3,reason:""});
  expect(await previewCoverage(scope,ticketId(p),"Bank","Wallet")).toMatchObject({count:0,other:{payIn:"Bank",payOut:"Bank",count:2}});
  expect((await updatePortfolio(scope,{...init,rows:[p,p]})).ok).toBe(false);
  expect((await updatePortfolio(scope,init)).ok).toBe(true);
  expect((await updatePortfolio(scope,init)).ok).toBe(false);
  user(other);
  expect(await loadPortfolio(scope)).toBeNull();
  expect((await loadPortfolio(other+"."+actor))?.items).toEqual([]);
  user(org,"member");
  expect(await loadPortfolio(scope)).toMatchObject({manager:false,revision:1,items:[{action:"Recover margin",scenario:{delta:1000}}]});
});

it("rechecks the saved quote, rejects forged or duplicate requests and records an isolated 30-day outcome",async()=>{
  user();
  expect((await updatePortfolio(scope,init)).ok).toBe(true);
  const first=(await loadPortfolio(scope))!.items[0]!;
  const track={kind:"track" as const,revision:1,key:policyKey(p),capture:first.evidence.receipt!.id,payout:990};
  expect((await updatePortfolio(scope,{...track,payout:999})).ok).toBe(false);
  expect((await updatePortfolio(scope,{...track,capture:crypto.randomUUID()})).ok).toBe(false);
  expect((await updatePortfolio(scope,track)).ok).toBe(true);
  expect((await updatePortfolio(scope,track)).ok).toBe(false);
  const next=await loadPortfolio(scope);
  expect(next?.items[0]?.reason).toContain("Change recorded");
  expect(next?.trials).toHaveLength(1);
  const measure={kind:"measure" as const,id:next!.trials[0]!.id,values:{volume:170,contribution:1400,
    revenue:2000,priorRevenue:1900,retention:80,priorRetention:90}};
  expect((await updatePortfolio(scope,measure)).ok).toBe(false);
  const end=next!.trials[0]!.due;
  const clock=vi.spyOn(Date,"now").mockReturnValue(end+36*HOUR);
  user(other);
  expect((await updatePortfolio(other+"."+actor,measure)).ok).toBe(false);
  user();
  expect((await updatePortfolio(scope,{kind:"remove",key:policyKey(p),revision:2})).ok).toBe(true);
  clock.mockRestore();
  vi.useFakeTimers({toFake:["Date"]});
  vi.setSystemTime(end+36*HOUR);
  expect((await updatePortfolio(scope,measure)).ok).toBe(true);
  expect((await updatePortfolio(scope,measure)).ok).toBe(false);
  const result=await loadPortfolio(scope);
  vi.useRealTimers();
  expect(result?.items).toEqual([]);
  expect(result?.trials[0]?.outcome?.values).toEqual(measure.values);
  expect(result?.trials[0]?.baseline).toMatchObject({projected:1800,base:800});
  expect(result?.trials[0]?.outcome?.movement).toMatchObject({change:20});
  expect(await db.select().from(pricingWindows)).toHaveLength(6);
});
