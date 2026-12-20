import { readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { pricingWindows } from "@railor/database";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { GET } from "../app/api/prices/intraday/quality/route";
import { HOUR, schedule, ticketId } from "./collection-plan";
import { qualityPeriod, readQuality } from "./intraday-quality";
import { dailySchedule } from "./pricing-windows";
import { matchedGroups, type Observation } from "./intraday";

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
    reference: { source: "synthetic" }, capturedAt: capturedAt.toISOString(), ...scope,
  } };
}
beforeAll(async () => {
  await pg.exec(readFileSync(new URL("../../../packages/database/drizzle/0052_pricing_windows.sql", import.meta.url), "utf8"));
  mocks.db.mockResolvedValue(db);
}, 30000);
beforeEach(async () => { await pg.exec("truncate pricing_windows"); });
afterAll(async () => { await pg.close(); });

describe("scheduled quote quality", () => {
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
      ...windowAt(hoursAgo,quotes,{ticket:t,...(every ? {schedule:{every,offset}} : {})}),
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
      windowAt(7, [a,b], { reference: { source: "different" } }),
      windowAt(6, [a,b], { origin: "AU" }),
      windowAt(5, [{ ...a, payOut: "Wallet" },{ ...b, payOut: "Wallet" }]),
      windowAt(4, [a,{ ...b, ...promo }]), windowAt(3, [a,a,b]),
      windowAt(2, [a,{ ...b, reason: "Fee unknown" }]), windowAt(1, []),
    ];
    await db.insert(pricingWindows).values([
      ...matched, windowAt(0,[a,b]), windowAt(169,[a,b]), windowAt(11.5,[a,b]),
      windowAt(12,[a,b], { ticket:{...ticket, amount:200} }),
    ]);
    const report = await readQuality(period,undefined,"all");
    const route = report.routes.find(r => r.key === key);
    expect(route).toMatchObject({
      expected:168, activeExpected:168, captured:11, observed:10, matched:matched.filter(w => matchedGroups(w.payload.rows).length).length,
      lastObserved:"2026-01-31T22:01:00.000Z",
      providers:[{slug:"a", observed:10, matched:7},{slug:"b", observed:10, matched:7}],
      pair:{left:"A",right:"B",payIn:"Bank",payOut:"Bank",offer:"unmarked",matched:3,documented:0},
      gaps:{missed:157,empty:1,differentTerms:1,ambiguous:1,incomplete:1,otherPair:4},
    });
    expect(JSON.stringify(report)).not.toMatch(/example.invalid|feeCurrency|costBps/);
    const slow = schedule.find(s => s.every===6 && s.offset===0 && s.ticket.from==="USD")!;
    await db.insert(pricingWindows).values([6,7].map(hour => ({
      ...windowAt(hour,[a,b], {ticket:slow.ticket}), routeKey:ticketId(slow.ticket),
    })));
    expect((await readQuality(period,undefined,"all")).routes.find(r => r.key===ticketId(slow.ticket)))
      .toMatchObject({expected:28, captured:1, matched:1});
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
