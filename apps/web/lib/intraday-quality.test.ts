import { readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { pricingWindows } from "@railor/database";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { GET } from "../app/api/prices/intraday/quality/route";
import { HOUR, schedule, ticketId } from "./collection-plan";
import { qualityPeriod, readQuality } from "./intraday-quality";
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
afterAll(async () => { await pg.close(); });

describe("scheduled quote quality", () => {
  it("includes untouched routes and only complete UTC days", async () => {
    expect(period).toEqual({ days: 7, start: "2026-01-25T00:00:00.000Z", end: "2026-02-01T00:00:00.000Z" });
    const report = await readQuality(qualityPeriod(28, after));
    expect(report.routes).toHaveLength(schedule.length);
    expect(report.routes.reduce((sum,r) => sum + r.expected, 0)).toBe(28 * 696);
    expect(report.routes.every(r => !r.captured && !r.matched && !r.pair && !r.lastObserved)).toBe(true);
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
    const report = await readQuality(period);
    const route = report.routes.find(r => r.key === key);
    expect(route).toMatchObject({
      expected:168, captured:11, matched:matched.filter(w => matchedGroups(w.payload.rows).length).length,
      lastObserved:"2026-01-31T22:01:00.000Z",
      providers:[{slug:"a", observed:10, matched:7},{slug:"b", observed:10, matched:7}],
      pair:{left:"A",right:"B",payIn:"Bank",payOut:"Bank",offer:"unmarked",matched:3},
    });
    expect(JSON.stringify(report)).not.toMatch(/example.invalid|feeCurrency|costBps/);
    const slow = schedule.find(s => s.every===6 && s.offset===0)!;
    await db.insert(pricingWindows).values([6,7].map(hour => ({
      ...windowAt(hour,[a,b], {ticket:slow.ticket}), routeKey:ticketId(slow.ticket),
    })));
    expect((await readQuality(period)).routes.find(r => r.key===ticketId(slow.ticket)))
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
      left && right ? {left,right} : undefined)).routes.find(r => r.key===routeKey)!;
    const full = await find();
    expect(full.pair).toMatchObject({leftSlug:"a", rightSlug:"b", matched:3});
    const named = await find("c","b");
    expect(named.pair).toEqual({
      left:"B", right:"C", leftSlug:"b", rightSlug:"c", leftProduct:"standard", rightProduct:"welcome",
      payIn:"Bank", payOut:"Bank", origin:"US",destination:"DE",benchmark:"synthetic",offer:"intro",matched:2,
    });
    expect(named).toEqual({...full,pair:named.pair});
    expect(await find("b","c")).toEqual(named);
    expect(await find("a","c")).toEqual({...full,pair:null});
    expect(named).not.toHaveProperty("pairs");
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
    expect((await request("30")).status).toBe(400);
    for (const suffix of ["left=a","right=a","left=a&right=a","left=b&right=a&right=b","left=x%27&right=a"]) {
      expect((await request("7&"+suffix)).status).toBe(400);
    }
    expect(mocks.db).not.toHaveBeenCalled();
    expect((await request("7&left=a&right=b")).status).toBe(200);
    const response = await request("28");
    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("private, no-store");
    expect((await response.json()).days).toBe(28);
    mocks.db.mockRejectedValueOnce(new Error("simulated outage"));
    const failed = await request();
    expect(failed.status).toBe(503);
    expect(await failed.json()).toEqual({error:"temporarily_unavailable"});
  });
});
