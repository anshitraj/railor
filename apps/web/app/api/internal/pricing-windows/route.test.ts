import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import { fileURLToPath } from "node:url";
import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { sql } from "drizzle-orm";
import { type RailorDb, schema } from "@railor/database";
import { HOUR, dueTickets } from "../../../../lib/collection-plan";
import { readWindows, recentAlerts, storeWindow, hourSlot, observedCoverage } from "../../../../lib/pricing-windows";
import { GET as web } from "../../prices/intraday/route";
import { GET as api } from "../../../v1/prices/intraday/route";
import { POST } from "./route";
import { loadReviews, updateReview } from "../../../app/intelligence/reviews";
import { groupKey } from "../../../../lib/intraday";

const mocks=vi.hoisted(()=>({guard:vi.fn(),prices:vi.fn(),session:vi.fn(),auth:vi.fn(),db:vi.fn()}));
vi.mock("server-only",()=>({}));
vi.mock("../../../../lib/cron",()=>({cronGuard:mocks.guard}));
vi.mock("../../../../lib/pricing",()=>({runPriceCheck:mocks.prices}));
vi.mock("../../../../lib/auth",async original=>({...await original<typeof import("../../../../lib/auth")>(),getSession:mocks.session}));
vi.mock("../../../../lib/cache",()=>({cached:(_key:string,_ttl:number,fn:()=>unknown)=>fn()}));
vi.mock("next/headers",()=>({headers:async()=>new Headers()}));
vi.mock("../../../../lib/rate-limit",()=>({requestIdentity:()=>"fixture",requestIdentityFromHeaders:()=>"fixture",consumeLimit:()=>true}));
vi.mock("../../../../lib/api-auth",async original=>({
  ...await original<typeof import("../../../../lib/api-auth")>(),authenticate:mocks.auth,recordUsage:vi.fn(),rateLimitHeaders:()=>({}),
}));
vi.mock("@railor/database",async original=>({
  ...await original<typeof import("@railor/database")>(),getDb:mocks.db,ensureMigrated:vi.fn(),
}));

const pg=new PGlite();
const db=drizzle(pg,{schema}) as unknown as RailorDb;
const date=Date.parse("2026-01-12T14:05:00Z");
const ticket={from:"USD",to:"EUR",amount:1000,profile:"personal" as const};
const request=()=>new Request("https://example.invalid/?from=USD&to=EUR&amount=1000&profile=personal");
const path=fileURLToPath(new URL("../../../../../../packages/database/drizzle/",import.meta.url));
beforeAll(async()=>{
  mocks.db.mockResolvedValue(db);
  await migrate(db as never,{migrationsFolder:path});
},45000);
afterAll(async()=>{vi.restoreAllMocks();vi.unstubAllEnvs();await pg.close();});

describe("intraday delivery on disposable Postgres",()=>{
  it("preserves legacy rows when adding, rolling back and reapplying the independent table",async()=>{
    const isolated=new PGlite();
    try {
      const migration=readFileSync(path+"0052_pricing_windows.sql","utf8");
      await isolated.exec("create table quote_snapshots (value integer); insert into quote_snapshots values (123);");
      await isolated.exec("BEGIN;"+migration+"ROLLBACK;");
      expect((await isolated.query("select * from quote_snapshots")).rows).toEqual([{value:123}]);
      await isolated.exec(migration);
      expect((await isolated.query("select * from quote_snapshots")).rows).toEqual([{value:123}]);
    } finally {await isolated.close();}
  },30000);
  it("denies unauthorized collection, retries only failed slots and stores signals atomically",async()=>{
    mocks.guard.mockReturnValueOnce(new Response(null,{status:401}));
    expect((await POST(request())).status).toBe(401);
    expect(mocks.prices).not.toHaveBeenCalled();
    const clock=vi.spyOn(Date,"now").mockReturnValue(date);
    const warn=vi.spyOn(console,"warn").mockImplementation(()=>{});
    try {
      mocks.prices.mockRejectedValueOnce(Error("synthetic outage")).mockImplementation(async(org,input,options)=>{
        if(org!==null || options.paidWork!==false || !options.intraday || input.includeMarket!==false ||
           typeof options.publicTransport!=="function") throw Error("invalid collection mode");
        const stamp=new Date(Date.now()).toISOString();
        return {input,reference:{rate:1,source:"synthetic",observedAt:stamp},
          rows:["one","two"].map(name=>({providerSlug:name,providerName:name,basis:"live_public",observedAt:stamp,
            source:{url:"https://example.invalid/price"},product:{id:"retail",label:"Synthetic transfer"},rate:1,
            feeAmount:input.amount*(Date.now()===date ? .01 : .012),feeCurrency:input.sourceCurrency,
            profileAssessment:{status:"documented",priceApplicable:true},
            costComplete:true,partial:false,recipientAmount:input.amount*(Date.now()===date ? .99 : .988),
            observedMethods:{payIn:"BANK",payOut:"Bank deposit"}}))};
      });
      expect((await POST(request())).status).toBe(503);
      expect(warn).toHaveBeenCalledWith(expect.stringContaining("intraday_coverage_issue"));
      expect(await (await POST(request())).json()).toMatchObject({ok:true,recorded:1});
      expect(await (await POST(request())).json()).toMatchObject({ok:true,recorded:0});
      expect(mocks.prices).toHaveBeenCalledTimes(dueTickets(14).length+1);
      const uae=mocks.prices.mock.calls.map(call=>call[1]).filter(input=>input.sourceCurrency==="AED");
      expect(uae.some(input=>input.context.profile==="business")).toBe(true);
      for(const {context} of uae) expect(context.paymentMethod).toBe(context.profile==="business"?undefined:"local_bank");
      clock.mockReturnValue(date+HOUR);
      expect((await POST(request())).status).toBe(200);
      const records=await readWindows(ticket,24);
      expect(records).toHaveLength(2);
      expect(records[0]!.payload).toMatchObject({schedule:{every:1,offset:0}});
      expect((await observedCoverage()).find(w=>w.key==="USD:EUR:personal:1000")).toMatchObject({checks:1,matched:1});
      expect(records[0]!.signals).toHaveLength(2);
      expect(records[0]!.signals[0]).toMatchObject({kind:"cost",changeBps:20});
      const [org]=await db.insert(schema.organizations).values({name:"Sample",slug:"sample"}).returning();
      const author=crypto.randomUUID(),second=crypto.randomUUID(),otherOrg=crypto.randomUUID();
      const login=(id:string,role:string,workspace=org!.id,status="approved")=>{
        mocks.session.mockResolvedValue({user:{id},role,organization:{id:workspace,businessStatus:status}});
        return workspace+"."+id;
      };
      const submission={id:crypto.randomUUID(),kind:"submit" as const,capture:records[0]!.id,slug:"one",
        group:groupKey(records[0]!.payload.rows[0]!),inputs:{payout:"986",funding:"1",volume:"100",contribution:"6",floor:"3"},
        action:"Propose match" as const,reason:"Synthetic scenario"};
      const responseToProposal={id:submission.id,kind:"review" as const,outcome:"Approved" as const,comment:"Example"};
      expect(await loadReviews(login(author,"viewer"),false,0)).toBeNull();
      expect((await updateReview(login(author,"owner",org!.id,"pending"),submission)).ok).toBe(false);
      const scope=login(author,"owner");
      expect((await updateReview(scope,{...submission,inputs:{...submission.inputs,floor:"5"}})).ok).toBe(false);
      expect((await updateReview(scope,{...submission,capture:records[1]!.id})).message).toMatch(/latest/);
      expect((await updateReview(scope,submission)).ok).toBe(true);
      expect(await updateReview(scope,submission)).toMatchObject({ok:false,duplicate:true});
      expect((await updateReview(scope,responseToProposal)).ok).toBe(false);
      expect((await updateReview(login(second,"member"),responseToProposal)).ok).toBe(false);
      expect(await loadReviews(scope,false,0)).toBeNull();
      const elsewhere=login(second,"admin",otherOrg);
      expect((await loadReviews(elsewhere,false,0))?.items).toEqual([]);
      expect((await updateReview(elsewhere,responseToProposal)).ok).toBe(false);
      const reviewer=login(second,"admin");
      expect((await loadReviews(reviewer,false,0))?.items[0]?.summary).toMatchObject({
        target:988,evidence:{id:records[0]!.id,fee:12,feeCurrency:"USD",rate:1,reference:{source:"synthetic",rate:1},
          reviewBefore:"2026-01-12T16:00:00.000Z"},
      });
      clock.mockReturnValue(date+2*HOUR);
      expect((await updateReview(reviewer,responseToProposal)).ok).toBe(false);
      clock.mockReturnValue(date+HOUR);
      const simultaneous=await Promise.all([updateReview(reviewer,responseToProposal),updateReview(reviewer,responseToProposal)]);
      expect(simultaneous.filter(r=>r.ok)).toHaveLength(1);
      expect((await loadReviews(reviewer,true,0))?.items[0]).toMatchObject({outcome:"Approved",reviewer:second,author});
      expect((await loadReviews(reviewer,false,0))?.items).toEqual([]);
      expect((await recentAlerts()).some(n=>n.ticket.from==="USD"&&n.signal.slug==="one")).toBe(true);
      expect(await storeWindow(db,hourSlot(Date.now()),{...records[0]!.payload,rows:[]})).toBeNull();
      expect((await readWindows(ticket,24))[0]!.payload.rows).toHaveLength(2);
      expect((await db.execute(sql`select * from quote_snapshots`)).rows).toHaveLength(0);
      mocks.session.mockResolvedValue(null);
      expect((await web(request())).status).toBe(401);
      mocks.session.mockResolvedValue({organization:{businessStatus:"pending"}});
      expect((await web(request())).status).toBe(403);
      mocks.session.mockResolvedValue({organization:{businessStatus:"approved"}});
      expect((await web(request())).status).toBe(200);
      const status=await web(new Request("https://example.invalid/?view=health"));
      expect(status.headers.get("Cache-Control")).toContain("private");
      const health=await status.json();
      expect(health).toMatchObject({planned:dueTickets(14).length,observed:dueTickets(14).length,matched:dueTickets(14).length});
      expect(health.hours).toHaveLength(1);
      expect(health.hours.at(-1).slot).toBe(hourSlot(date).toISOString());
      mocks.auth.mockResolvedValue({tier:"free"});
      const ctx={params:Promise.resolve({})};
      expect((await api(request(),ctx)).status).toBe(403);
      mocks.auth.mockResolvedValue({tier:"business",organizationId:"team"});
      vi.stubEnv("RAILOR_INTRADAY_API_GRANTS","");
      expect((await api(request(),ctx)).status).toBe(404);
      vi.stubEnv("RAILOR_INTRADAY_API_GRANTS",JSON.stringify([{organization:"team",provider:"one",host:"example.invalid",profile:"personal",
        from:"USD",to:"EUR",product:"retail",startsAt:"2025-01-01T00:00:00Z",expiresAt:"2027-01-01T00:00:00Z"}]));
      const response=await api(request(),ctx);
      expect(response.status).toBe(200);
      mocks.session.mockResolvedValue({organization:{id:"team",businessStatus:"approved"}});
      expect((await (await web(request())).json()).delivery[0]).toMatchObject({quotes:1,references:0});
      mocks.session.mockResolvedValue({organization:{id:"another",businessStatus:"approved"}});
      expect((await (await web(request())).json()).delivery).toEqual([]);
      const body=await response.json();
      expect(body.captures[0].quotes).toMatchObject([{slug:"one",pay_in:"Bank",cost_bps:null}]);
      expect(body.captures_sha256).toBe(createHash("sha256").update(JSON.stringify(body.captures)).digest("hex"));
      const archive=()=>api(new Request(request().url+"&day=2026-01-12"),ctx);
      expect((await archive()).status).toBe(400);
      clock.mockReturnValue(date+24*HOUR);
      expect((await api(new Request(request().url+"&day=2026-01-12&hours=72"),ctx)).status).toBe(400);
      const file=await archive();
      expect(file.headers.get("Content-Disposition")).toContain("2026-01-12.json");
      expect(await file.json()).toMatchObject({scheduled_checks:24,delivered_checks:2,captures_sha256:body.captures_sha256});
      clock.mockReturnValue(date+2*HOUR);
      mocks.prices.mockImplementation(async(_org,input)=>({input,rows:[],reference:null}));
      expect((await POST(request())).status).toBe(503);
      expect((await POST(request())).status).toBe(503);
    } finally {clock.mockRestore();warn.mockRestore();}
  },30000);
});
