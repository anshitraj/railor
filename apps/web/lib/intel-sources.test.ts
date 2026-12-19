import {afterAll, beforeAll, expect, it, vi} from "vitest";
import {PGlite} from "@electric-sql/pglite";
import {drizzle} from "drizzle-orm/pglite";
import {readFileSync} from "node:fs";
import {describeSource,extractReading,scanList,scanSources,sourceReport} from "./intel-sources";
import {POST} from "../app/api/internal/pricing-sources/route";

const mocks=vi.hoisted(()=>({db:vi.fn(),fetch:vi.fn(),guard:vi.fn()}));
vi.mock("server-only",()=>({}));
vi.mock("@railor/database",async original=>({...await original<typeof import("@railor/database")>(),ensureMigrated:vi.fn(),getDb:mocks.db}));
vi.mock("./intel-exa",()=>({fetchSources:mocks.fetch}));
vi.mock("./cron",()=>({cronGuard:mocks.guard}));
vi.mock("./fee-pages",()=>({feePages:()=>[{slug:"sample",title:"Example fee page",url:"https://sample.invalid/prices"}]}));
vi.mock("./corridor-discovery",()=>({DISCOVERED_PROVIDERS:[]}));
const pg=new PGlite();
const db=drizzle(pg);
const page={slug:"sample",name:"Example",url:"https://sample.invalid/prices"};
const reading=(text:string)=>({id:"synthetic",checkedAt:"2026-01-01T00:00:00Z",...extractReading({text,publishedAt:null})});
beforeAll(async()=>{
  const migration=readFileSync(new URL("../../../packages/database/drizzle/0053_pricing_sources.sql",import.meta.url),"utf8");
  await pg.exec("CREATE TABLE existing(value INTEGER); INSERT INTO existing VALUES (1);");
  await pg.exec("BEGIN;"+migration+"ROLLBACK;");
  expect((await pg.query("select * from existing")).rows).toEqual([{value:1}]);
  await pg.exec(migration);
  mocks.db.mockResolvedValue(db);
},30000);
afterAll(async()=>{vi.unstubAllEnvs();await pg.close();});

it("ignores formatting, FX and page order, keeping only normalized evidence",()=>{
  const a=reading("Fee $3.00\nTransfer fee 1%\n1 USD = 1.1294 EUR");
  const b=reading("Transfer fee 1%\nFee $3\n1 USD = 1.2838 EUR");
  expect(a.digest).not.toBe(b.digest);
  expect(describeSource(page,[b,a],[]).status).toBe("stable");
  const change=describeSource(page,[reading("Fee $4\nTransfer fee 1%"),reading("Unavailable"),a],[]);
  expect(change).toMatchObject({status:"changed",added:["$4"],removed:["$3"]});
  expect(JSON.stringify(change)).not.toContain("Transfer fee");
  expect(describeSource(page,[reading("Unavailable"),a],[])).toMatchObject({status:"unpriced",removed:[]});
  expect(describeSource(page,[],[]).status).toBe("pending");
});
it("opts in exact catalog providers and rotates the oldest pages within a ten-page budget",()=>{
  const pages=Array.from({length:18},(_,i)=>({...page,url:page.url+i}));
  expect(scanList(pages,undefined,new Map())).toEqual([]);
  expect(scanList(pages,"sample",new Map([[pages[0]!.url,1000]]))).toEqual(pages.slice(1,11));
});
it("claims the slot once, stores evidence without page text and never fetches on a dashboard read",async()=>{
  vi.stubEnv("RAILOR_INTELLIGENCE_EXA_PROVIDERS","");
  expect(await scanSources()).toEqual({state:"disabled"});
  mocks.guard.mockReturnValueOnce(new Response(null,{status:401}));
  expect((await POST(new Request("https://example.invalid/"))).status).toBe(401);
  vi.stubEnv("RAILOR_INTELLIGENCE_EXA_PROVIDERS","sample");
  vi.stubEnv("EXA_API_KEY","synthetic");
  mocks.fetch.mockResolvedValue([{...page,text:"Transfer fee $3.00",publishedAt:null}]);
  const now=new Date();
  expect(await scanSources(now)).toMatchObject({state:"checked",priced:1,requested:1});
  expect(await scanSources(now)).toMatchObject({state:"already_checked"});
  expect((await sourceReport()).items.find(p=>p.slug==="sample")).toMatchObject({status:"baseline",last:{figures:["$3"]}});
  expect(mocks.fetch).toHaveBeenCalledTimes(1);
  expect(mocks.fetch).toHaveBeenCalledWith([page.url]);
  mocks.fetch.mockResolvedValue([]);
  expect(await scanSources(new Date(now.getTime()+86400000))).toMatchObject({state:"unavailable"});
  expect((await sourceReport()).items.find(p=>p.slug==="sample")).toMatchObject({status:"missing",removed:[]});
  expect(JSON.stringify((await pg.query("select reading from pricing_source_reads")).rows)).not.toContain("Transfer fee");
});
