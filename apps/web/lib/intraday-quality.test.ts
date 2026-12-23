import { readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { pricingWindows } from "@railor/database";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { GET } from "../app/api/prices/intraday/quality/route";
import { destinationFor, HOUR, originFor, schedule, ticketId } from "./collection-plan";
import { qualityPeriod, readQuality } from "./intraday-quality";
import { dailySchedule, observedCoverage, readAlertCoverage, readWindows, recentAlerts } from "./pricing-windows";
import { matchedGroups, type Observation, type Signal } from "./intraday";

const mocks = vi.hoisted(() => ({ db: vi.fn(), session: vi.fn(), limit: vi.fn() }));
vi.mock("server-only", () => ({}));
vi.mock("@railor/database", async original => ({
  ...await original<typeof import("@railor/database")>(), getDb: mocks.db,
}));
vi.mock("./auth", () => ({ getSession: mocks.session }));
vi.mock("./rate-limit", () => ({ consumeLimit: mocks.limit, requestIdentity: () => "synthetic" }));
vi.mock("./cache", () => ({ cached: (_key: string, _ttl: number, load: () => unknown) => load() }));

const pg = new PGlite();
const db = drizzle(pg);
const after = Date.parse("2026-02-01T00:00:00Z");
const period = qualityPeriod(7, after + 10*HOUR);
const ticket = { from: "USD", to: "INR", amount: 1000, profile: "personal" } as const;
const key = ticketId(ticket);
const quote = (slug: string, changes: Partial<Observation> = {}): Observation => ({
  slug, name: slug.toUpperCase(), product: "same", payIn: "Bank", payOut: "Bank", offer: "unmarked",
  fee: 1, feeCurrency: "USD", rate: 1, payout: 999, costBps: 10, observedAt: "", expiresAt: null,
  delivery: null, url: "https://example.invalid/quote", reason: null,
  standardRate: null, standardFee: null, checkoutCredit: null, ...changes,
});
function windowAt(hoursAgo: number, quotes: Observation[], scope = {}) {
  const slot = new Date(after - hoursAgo * HOUR);
  const capturedAt = new Date(slot.getTime() + 60_000);
  const rows = quotes.map(q => ({ ...q, observedAt: capturedAt.toISOString() }));
  return { slot, capturedAt, routeKey: key, signals: [], payload: {
    version: 1, direction: "send", origin: "US", destination: "IN", ticket, rows,
    reference: { source: "synthetic", rate: 1, observedAt: capturedAt.toISOString() }, capturedAt: capturedAt.toISOString(), ...scope,
  } };
}
beforeAll(async () => {
  await pg.exec(readFileSync(new URL("../../../packages/database/drizzle/0052_pricing_windows.sql", import.meta.url), "utf8"));
  mocks.db.mockResolvedValue(db);
}, 30000);
beforeEach(async () => { await pg.exec("truncate pricing_windows"); });
afterAll(async () => { await pg.close(); });

describe("scheduled quote quality", () => {
  it("keeps depth available when a reference time, observation or expiry is malformed",async()=>{
    const rows=["a","b","c"].map(slug=>quote(slug,{eligibility:"documented"}));
    const valid=windowAt(1,rows);
    const offset=windowAt(2,rows);
    offset.payload.rows[0]!.observedAt="2026-02-01T03:31:00+05:30";
    const observation=windowAt(3,rows);
    observation.payload.rows[0]!.observedAt="bad timestamp";
    const expiry=windowAt(4,rows);
    expiry.payload.rows[1]!.expiresAt="2026-02-30T00:01:00Z";
    const ref=windowAt(5,rows);
    ref.payload.reference.observedAt="invalid reference";
    const unbounded=windowAt(6,rows);
    unbounded.payload.rows[2]!.expiresAt="infinity";
    await db.insert(pricingWindows).values([valid,offset,observation,expiry,ref,unbounded]);
    const route=(await readQuality(period)).routes.find(r=>r.key===key)!;
    expect(route).toMatchObject({captured:6,observed:6,depth:{slots:2,days:1}});
    expect(route.lastObserved).toBe(valid.capturedAt.toISOString());
  });

  it("rejects blank products and ambiguous provider aliases in both live and historical cohorts",async()=>{
    const [a,b,c]=["a","b","c"].map(slug=>quote(slug,{eligibility:"documented"})) as [Observation,Observation,Observation];
    const rows=[
      [a,b,c], [a,{...a,slug:" A ",product:"second"},b],
      [a,{...a,slug:"A"}], [a,{...b,product:""}], [a,{...b,product:"  \t"}],
      [a,{...b,slug:" MARKET:b "}], [a,{...a,slug:"\tA\n"},b,c],
    ];
    await db.insert(pricingWindows).values(rows.map((quotes,i)=>windowAt(i+1,quotes)));
    const route=(await readQuality(period)).routes.find(r=>r.key===key)!;
    expect(route).toMatchObject({captured:7,matched:2,documented:2,depth:{slots:1},pair:{leftSlug:"b",rightSlug:"c",matched:2}});
    expect((await observedCoverage(after))[0]).toMatchObject({checks:7,matched:2});
    expect((await readAlertCoverage(after)).matched).toBe(2);
    expect(rows.map(r=>matchedGroups(r).flat().map(q=>q.slug))).toEqual([["a","b","c"],[],[],[],[],[],["b","c"]]);
  });

  it("uses the same valid slots and cohorts for 24h health, coverage and history even when saved flags disagree", async () => {
    const a=quote("a"), b=quote("b");
    const scope={comparable:true,schedule:{every:1,offset:0}};
    const latest=windowAt(2,[a,b],{...scope,comparable:false});
    await db.insert(pricingWindows).values([
      windowAt(16,[a,b],{...scope,rows:[null]}),windowAt(15,[a,b],{...scope,capturedAt:"invalid"}),
      windowAt(14,[a,b],{...scope,direction:"receive"}),windowAt(13,[a,b],{...scope,version:"1"}),
      windowAt(12,[a,b],{...scope,origin:"AU"}),windowAt(11,[a,b],{...scope,schedule:{every:6,offset:0}}),
      windowAt(10,[a,b],{...scope,ticket:{...ticket,amount:200}}),
      windowAt(9,[a,b],{...scope,comparable:false}),windowAt(8,[],scope),
      windowAt(7,[a,{...a,product:"second"},b],scope),windowAt(6,[a,{...b,payIn:"Unknown"}],scope),
      windowAt(5,[a,{...b,fee:-1}],scope),windowAt(4,[a,{...b,payOut:"Cash"}],scope),
      windowAt(3,[a,{...b,costBps:11}],scope),latest,windowAt(1,[a,b],{...scope,destination:"DE"}),
    ]);
    expect(await observedCoverage(after)).toEqual([{key,checks:8,matched:2,last:latest.capturedAt.toISOString()}]);
    const health=await readAlertCoverage(after);
    expect(health.hours).toHaveLength(9);
    expect(health).toMatchObject({saved:8,observed:7,matched:2,lastObserved:latest.slot.toISOString()});
    const windows=await readWindows(ticket,24,after);
    expect(windows.map(r=>r.slot)).toEqual(
      Array.from({length:8},(_,i)=>new Date(after-(i+2)*HOUR).toISOString()));
    expect(windows.filter(r=>matchedGroups(r.payload.rows).length)).toHaveLength(2);
    expect(windows[1]?.payload.rows[1]).toMatchObject({costBps:11,reason:"Cost mismatch"});
    expect((await readQuality(period,undefined,"all")).routes.find(r=>r.key===key))
      .toMatchObject({captured:8,observed:7,matched:2});
  });

  it("retains the full current schedule through a missed day even when the only valid launch was earlier",async()=>{
    await db.insert(pricingWindows).values(windowAt(33,[],{schedule:{every:1,offset:0}}));
    expect(await readAlertCoverage(after)).toMatchObject({planned:840,saved:0,observed:0,matched:0});
    expect(await observedCoverage(after)).toEqual([]);
  });

  it("requires an exact eligible product for a stored signal, retaining original signal indexes",async()=>{
    const a=quote("a");
    const record=(hours:number,rows=[a],scope={})=>{
      const capture=windowAt(hours,rows,scope);
      const signal:Signal={slug:a.slug,name:a.name,payIn:a.payIn,payOut:a.payOut,offer:a.offer,product:a.product,
        url:a.url,previousAt:new Date(capture.capturedAt.getTime()-HOUR).toISOString(),observedAt:capture.capturedAt.toISOString(),
        kind:"cost",changeBps:10,previousPayout:1000,payout:a.payout,previousFee:0,fee:a.fee,feeCurrency:a.feeCurrency};
      return {...capture,signals:[{...signal,payout:998},{...signal,components:{feeBps:20,fxBps:30}},signal]};
    };
    const latest=record(1);
    await db.insert(pricingWindows).values([record(0),latest,record(2,[a,a]),record(3,[{...a,costBps:99}]),
      record(4,[{...a,reason:"Method unknown"}]),record(5,[a],{destination:"AU"}),record(6,[{...a,product:"another"}])]);
    const alerts=await recentAlerts(after);
    expect(alerts).toHaveLength(1);
    expect(alerts[0]).toMatchObject({id:alerts[0]!.captureId+"-2",ticket,signal:latest.signals[2],captured:latest.capturedAt.toISOString()});
    const windows=await readWindows(ticket,24,after);
    expect(windows[0]?.id).toBe(alerts[0]?.captureId);
    expect(windows.flatMap(row=>row.signals)).toEqual([latest.signals[2]]);
    expect((await readWindows(ticket,24,after-1))[0]?.id).toBe(alerts[0]?.captureId);
  });

  it("includes untouched routes and only complete UTC days", async () => {
    expect(period).toEqual({ days: 7, start: "2026-01-25T00:00:00.000Z", end: "2026-02-01T00:00:00.000Z" });
    const report = await readQuality(qualityPeriod(28, after));
    expect(report.routes).toHaveLength(schedule.length);
    expect(report.routes.reduce((sum,r) => sum + r.expected, 0)).toBe(28 * 840);
    expect(report.routes.every(r => !r.captured && !r.matched && !r.pair && !r.lastObserved && !r.activeExpected && !r.trackingSince)).toBe(true);
  });

  it("excludes time before launch but keeps missed, empty, incomplete and unmatched active slots separate", async () => {
    const a = quote("a",{eligibility:"documented"});
    const b = quote("b",{eligibility:"documented"});
    await db.insert(pricingWindows).values([
      windowAt(15,[a,b],{direction:"receive"}), windowAt(11.5,[a,b]),
      windowAt(7,[]), windowAt(6,[a,b],{reference:null}),
      windowAt(5,[a,{...b,payIn:"Unknown",reason:"Method unknown"}]),
      windowAt(4,[a]), windowAt(3,[a,b]), windowAt(1,[a,{...b,eligibility:"unconfirmed"}]),
    ]);
    const {routes} = await readQuality(period,undefined,"all");
    expect(routes.find(r=>r.key===key)).toMatchObject({
      expected:168, activeExpected:7, trackingSince:"2026-01-31T17:00:00.000Z",
      captured:6, observed:5, matched:2, pair:{matched:2,documented:1},
      gaps:{missed:1,empty:1,missingReference:1,unknownMethod:1,noPeer:1},
    });
    // No saved checks for a ticket does not let that ticket hide an outage.
    expect(routes.find(r=>r.key===ticketId({...ticket,profile:"business"})))
      .toMatchObject({activeExpected:7,captured:0,gaps:{missed:7}});
    for (const route of routes) {
      const gaps = Object.values(route.gaps).reduce((n,v)=>n+v,0);
      expect(gaps+(route.pair?.matched??0)).toBe(route.activeExpected);
    }
  });

  it("requires profile evidence by default and recomputes the best pair without reviving ambiguous products", async()=>{
    const a=quote("a",{eligibility:"documented"}),b=quote("b",{eligibility:"unconfirmed"});
    const c=quote("c",{eligibility:"documented"}),d=quote("d",{eligibility:"documented"});
    await db.insert(pricingWindows).values([
      windowAt(6,[a,b]),windowAt(5,[a,b]),windowAt(4,[a,b,c]),windowAt(3,[c,d]),
      windowAt(2,[c,d]),windowAt(1,[a,{...a,eligibility:"unconfirmed"},c]),
    ]);
    const standard=await readQuality(period);
    expect(standard.eligibility).toBe("documented");
    expect(standard.routes.find(r=>r.key===key)).toMatchObject({
      captured:6,matched:3,pair:{leftSlug:"c",rightSlug:"d",matched:2,documented:2},
      gaps:{unconfirmed:2,ambiguous:1,otherPair:1},
    });
    expect((await readQuality(period,{left:"b",right:"a"})).routes.find(r=>r.key===key)?.pair).toBeNull();
    expect((await readQuality(period,undefined,"all")).routes.find(r=>r.key===key)).toMatchObject({
      matched:5,pair:{leftSlug:"a",rightSlug:"b",matched:3,documented:0},
    });
  });

  it("retains a full period of misses after a prior launch, even when the first slot has no quote", async () => {
    await db.insert(pricingWindows).values([windowAt(200,[]),windowAt(0,[quote("a"),quote("b")])]);
    expect((await readQuality(period)).routes.find(r=>r.key===key))
      .toMatchObject({expected:168,activeExpected:168,captured:0,gaps:{missed:168},pair:null});
  });

  it("uses each frequency only while active and starts new tickets with the tagged plan", async () => {
    const eur = {...ticket,from:"EUR"};
    const small = {...eur,amount:200};
    const quotes = [quote("a"),quote("b")];
    const record = (t:typeof eur | typeof small,hoursAgo:number,every?:number,offset=0) => ({
      ...windowAt(hoursAgo,quotes,{ticket:t,origin:originFor(t),...(every ? {schedule:{every,offset}} : {})}),
      routeKey:ticketId(t),
    });
    await db.insert(pricingWindows).values([
      windowAt(24,[]), record(eur,22), record(eur,16), record(eur,12),
      record(eur,11,2), record(small,10), // wrong cadence and a ticket absent from the old plan
      windowAt(9,[],{schedule:{every:1,offset:0}}), // hourly rollout at 15:00 UTC
      record(eur,8,1), record(small,4,6,2),
    ]);
    const {routes} = await readQuality(period);
    expect(routes.find(r=>r.key===ticketId(eur))).toMatchObject({
      expected:36, activeExpected:12, captured:3, gaps:{missed:9},
    });
    expect(routes.find(r=>r.key===ticketId(small))).toMatchObject({
      expected:28, activeExpected:1, captured:1, trackingSince:"2026-01-31T15:00:00.000Z",
    });
  });

  it("measures matched checks once per slot and tracks identical products, terms and benchmarks", async () => {
    const a = quote("a"), b = quote("b");
    const promo = { offer: "intro" as const };
    const matched = [
      windowAt(168, [a,b]), windowAt(10, [b,a]),
      windowAt(9, [a,b,{ ...a, ...promo },{ ...b, ...promo }]),
      windowAt(8, [a,{ ...b, product: "other" }]),
      windowAt(7, [a,b], { reference: { source: "different", rate: 1 } }),
      windowAt(5, [{ ...a, payOut: "Wallet" },{ ...b, payOut: "Wallet" }]),
      windowAt(4, [a,{ ...b, ...promo }]), windowAt(3, [a,a,b]),
      windowAt(2, [a,{ ...b, reason: "Fee unknown" }]), windowAt(1, []),
    ];
    await db.insert(pricingWindows).values([
      ...matched, windowAt(0,[a,b]), windowAt(169,[a,b]), windowAt(11.5,[a,b]),
      windowAt(6, [a,b], { origin: "AU" }), windowAt(11, [a,b], { destination: "DE" }),
      windowAt(12,[a,b], { ticket:{...ticket, amount:200} }),
    ]);
    const report = await readQuality(period,undefined,"all");
    const route = report.routes.find(r => r.key === key);
    expect(route).toMatchObject({
      expected:168, activeExpected:168, captured:10, observed:9, matched:matched.filter(w => matchedGroups(w.payload.rows).length).length,
      lastObserved:"2026-01-31T22:01:00.000Z",
      providers:[{slug:"a", observed:9, matched:6},{slug:"b", observed:9, matched:6}],
      pair:{left:"A",right:"B",payIn:"Bank",payOut:"Bank",offer:"unmarked",matched:3,documented:0},
      gaps:{missed:158,empty:1,differentTerms:1,ambiguous:1,incomplete:1,otherPair:3},
    });
    expect(JSON.stringify(report)).not.toMatch(/example.invalid|feeCurrency|costBps/);
    const slow = schedule.find(s => s.every===6 && s.offset===0 && s.ticket.from==="USD")!;
    const { amount } = slow.ticket;
    const priced = [a,b].map(q => ({...q,payout:amount-1,costBps:Math.round(10_000/amount)}));
    await db.insert(pricingWindows).values([6,7].map(hour => ({
      ...windowAt(hour,priced, {ticket:slow.ticket,destination:destinationFor(slow.ticket)}), routeKey:ticketId(slow.ticket),
    })));
    expect((await readQuality(period,undefined,"all")).routes.find(r => r.key===ticketId(slow.ticket)))
      .toMatchObject({expected:28, captured:1, matched:1});
  });

  it("discards malformed historical prices without losing valid checks or counting false matches",async()=>{
    const a=quote("a",{eligibility:"documented"}), b=quote("b",{eligibility:"documented"});
    const invalid:Partial<Observation>[]=[
      {rate:null},{rate:0},{payout:0},{fee:null},{fee:-1},{feeCurrency:"GBP"},{costBps:null},
      {costBps:11},{costBps:10.1},{costBps:"invalid" as unknown as number},{slug:"market:copy"},
      {checkoutCredit:"bad" as unknown as number},
    ];
    const total=invalid.length;
    const unknown={payIn:"Bank or card" as Observation["payIn"]};
    await db.insert(pricingWindows).values([
      ...invalid.map((patch,i)=>windowAt(i+1,[a,{...b,...patch}])),
      windowAt(total+1,[{...a,...unknown},{...b,...unknown}]),
      windowAt(total+2,[a,b],{reference:{source:"synthetic",rate:"bad"}}),
      windowAt(total+3,[a,b],{reference:{source:" ",rate:1}}),
      windowAt(total+4,[a,b]),windowAt(total+5,[a,b],{origin:"AU"}),
    ]);
    for(const access of ["all","documented"] as const) {
      const result=(await readQuality(period,undefined,access)).routes.find(r=>r.key===key)!;
      expect(result).toMatchObject({activeExpected:total+4,captured:total+4,observed:total+4,matched:1,documented:1,
        pair:{matched:1},gaps:{missingReference:2,unknownMethod:1,incomplete:invalid.length}});
      expect(Object.values(result.gaps).reduce((n,v)=>n+v,0)+result.pair!.matched).toBe(result.activeExpected);
    }
  });

  it("selects a named pair in either order without changing availability counts or merging terms", async () => {
    const route = { ...ticket, to:"EUR" };
    const routeKey = ticketId(route);
    const ab = [quote("a"), quote("b")];
    const intro = { offer: "intro" as const };
    const bc = [quote("b", {...intro, product:"standard"}),quote("c", {...intro, product:"welcome"})];
    const samples = [ab,ab,ab,bc,bc,[quote("b"),quote("c")],[bc[0]!,quote("c", {...intro, product:"other"})]];
    await db.insert(pricingWindows).values(samples.map((rows,i) => ({
      ...windowAt(i+1,rows,{ticket:route,destination:"DE"}), routeKey,
    })));
    const find = async (left?:string,right?:string) => (await readQuality(period,
      left && right ? {left,right} : undefined,"all")).routes.find(r => r.key===routeKey)!;
    const full = await find();
    expect(full.pair).toMatchObject({leftSlug:"a", rightSlug:"b", matched:3});
    const named = await find("c","b");
    expect(named.pair).toEqual({
      left:"B", right:"C", leftSlug:"b", rightSlug:"c", leftProduct:"standard", rightProduct:"welcome",
      payIn:"Bank", payOut:"Bank", origin:"US",destination:"DE",benchmark:"synthetic",offer:"intro",matched:2,documented:0,
    });
    expect(named).toEqual({...full,pair:named.pair,gaps:{...full.gaps,otherPair:5}});
    expect(await find("b","c")).toEqual(named);
    expect(await find("a","c")).toEqual({...full,pair:null,gaps:{...full.gaps,otherPair:7}});
    expect(named).not.toHaveProperty("pairs");
  });

  it("measures documented depth in one method and benchmark even when the pair filter is relaxed", async () => {
    const [a,b,c,d] = ["a","b","c","d"].map(slug=>quote(slug,{eligibility:"documented"})) as [Observation,Observation,Observation,Observation];
    const slot = (hours:number,rows:Observation[],source="synthetic",age=0)=>{
      const observedAt = new Date(after - hours*HOUR + 60000 - age).toISOString();
      return windowAt(hours, rows, {reference:{source,rate:1,observedAt}});
    };
    await db.insert(pricingWindows).values([
      slot(1,[a,b,c,d]), slot(2,[a,b,d]),                                  // two slots on the same terms
      slot(3,[a,b,c],"other"), slot(4,[a,b,c].map(q=>({...q,payIn:"Card"}))),
      slot(5,[a,b,c,c]), slot(6,[a,b,{...c,eligibility:"unconfirmed"}]), // duplicate or unknown profile
      slot(7,[a,b,c].map(q=>({...q,offer:"intro"}))), slot(8,[a,b,{...c,checkoutCredit:2}]),
      slot(9,[a,b,{...c,payout:998}]), slot(10,[a,b,{...c,payOut:"Cash"}]),
      slot(11,[a,b,c],"synthetic",16*60000), slot(12,[a,b,{...c,expiresAt:"2026-01-01T00:00:00Z"}]),
      slot(13,[a,{...b,eligibility:"unconfirmed"}]), slot(14,[]),
    ]);
    const route=async (eligibility:"all"|"documented")=>
      (await readQuality(qualityPeriod(30,after),{left:"a",right:"b"},eligibility)).routes.find(r=>r.key===key)!;
    const approved=await route("documented");
    expect(approved).toMatchObject({comparable:13,documented:12,readiness:"partial",activeExpected:14,
      depth:{slots:2,days:1,payIn:"Bank",payOut:"Bank",benchmark:"synthetic"}});
    const relaxed=await route("all");
    expect(relaxed.depth).toEqual(approved.depth);
    expect(relaxed.matched).toBe(13);
    expect(relaxed.documented).toBe(12);
  });

  it("requires the full 30-day schedule and at least 95% depth, counting missed checks",async()=>{
    // Six-hour ticket with 120 scheduled slots. The fastest possible pass is 114.
    const small={...ticket,amount:200};
    const entries=Array.from({length:114},(_,i)=>{
      const hours=(120-i)*6;
      const observedAt=new Date(after-hours*HOUR+60000).toISOString();
      const rows=["a","b","c"].map(slug=>quote(slug,{eligibility:"documented",payout:199,costBps:50}));
      return {...windowAt(hours,rows,{ticket:small,reference:{source:"synthetic",rate:1,observedAt}}),routeKey:ticketId(small)};
    });
    const monthly=qualityPeriod(30,after);
    const read=async (p=monthly)=>(await readQuality(p)).routes.find(r=>r.key===ticketId(small))!;
    expect((await read()).readiness).toBe("no_history");
    await db.insert(pricingWindows).values(entries.slice(0,113));
    expect(await read()).toMatchObject({expected:120,activeExpected:120,readiness:"below_target",depth:{slots:113},gaps:{missed:7}});
    await db.insert(pricingWindows).values(entries[113]!);
    expect(await read()).toMatchObject({readiness:"ready",depth:{slots:114},gaps:{missed:6}});
    expect((await read(period)).readiness).toBe("short_period");
  });

  it("requires approval, limits access, validates periods and never forwards database errors", async () => {
    const request = (days = "7") => GET(new Request("https://example.invalid/?days=" + days));
    mocks.db.mockClear();
    mocks.session.mockResolvedValueOnce(null).mockResolvedValueOnce({organization:{businessStatus:"pending"}})
      .mockResolvedValue({organization:{businessStatus:"approved"}});
    mocks.limit.mockResolvedValueOnce(false).mockResolvedValue(true);
    expect((await request()).status).toBe(401);
    expect((await request()).status).toBe(403);
    expect((await request()).status).toBe(429);
    expect((await request("31")).status).toBe(400);
    expect((await request("7&days=30")).status).toBe(400);
    expect((await request("7&eligibility=guess")).status).toBe(400);
    expect((await request("7&eligibility=all&eligibility=documented")).status).toBe(400);
    for (const suffix of ["left=a","right=a","left=a&right=a","left=b&right=a&right=b","left=x%27&right=a"]) {
      expect((await request("7&"+suffix)).status).toBe(400);
    }
    expect(mocks.db).not.toHaveBeenCalled();
    expect((await request("7&left=a&right=b")).status).toBe(200);
    expect((await (await request("7&eligibility=all")).json()).eligibility).toBe("all");
    const response = await request("28");
    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("private, no-store");
    expect((await response.json()).days).toBe(28);
    const monthly=await request("30");
    expect(monthly.status).toBe(200);
    const report=await monthly.json();
    expect(report.days).toBe(30);
    expect(report.eligibility).toBe("documented");
    expect(Date.parse(report.end)-Date.parse(report.start)).toBe(720*HOUR);
    mocks.db.mockRejectedValueOnce(new Error("simulated outage"));
    const failed = await request();
    expect(failed.status).toBe(503);
    expect(await failed.json()).toEqual({error:"temporarily_unavailable"});
  });
});

it("exports the active daily schedule without inflating earlier six-hour series", async () => {
  const change = windowAt(10, [], {schedule:{every:1,offset:0}});
  await db.insert(pricingWindows).values(change);
  const upgraded = {...ticket,from:"EUR"};
  expect(await dailySchedule(upgraded,after-48*HOUR)).toEqual({cadenceHours:6,scheduledChecks:4});
  expect(await dailySchedule(upgraded,after-24*HOUR)).toEqual({
    cadenceHours:1,scheduledChecks:12,scheduleChangedAt:change.slot.toISOString(),
  });
  expect(await dailySchedule({...upgraded,amount:200},after-24*HOUR)).toMatchObject({scheduledChecks:2});
  expect(await dailySchedule(upgraded,after)).toEqual({cadenceHours:1,scheduledChecks:24});
});
