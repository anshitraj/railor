import { afterAll, afterEach, beforeAll, beforeEach, expect, it, vi } from "vitest";
import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { readFileSync } from "node:fs";
import { refreshPublicPrices, storedBankRates } from "./scheduled-public-prices";
import { sourceReport } from "./intel-sources";
import { watchedFees } from "./watched-fees";
import { nbpDirectory, sheetBanks } from "./public-rate-sheets";
import { GET as bankApi } from "../app/api/prices/bank-rates/route";
import { POST as scan } from "../app/api/internal/pricing-sources/route";

const mocks = vi.hoisted(() => ({ db: vi.fn(), fetch: vi.fn(), guard: vi.fn() }));
vi.mock("server-only", () => ({}));
vi.mock("@railor/database",async original => ({ ...await original<typeof import("@railor/database")>(), ensureMigrated: vi.fn(), getDb: mocks.db }));
vi.mock("./intel-exa", () => ({ fetchSources: mocks.fetch }));
vi.mock("./cron", () => ({ cronGuard: mocks.guard }));
vi.mock("./fee-pages", () => ({ feePages: () => [] }));
vi.mock("./corridor-discovery", () => ({ DISCOVERED_PROVIDERS: [] }));
const pg = new PGlite();
const db = drizzle(pg);
const request = new Request("https://example.invalid/job");
const start = Date.parse("2026-01-06T07:05:00Z");
const hour = 3600000;
const testTable = (withRiyal: boolean) => [
  "FX RATES SHEET", "Tuesday, 6 January 2026", "not valid for transactions above USD 5,000 or equivalent amount",
  "| Currency | Symbol | TT Selling | TT Buying | Currency |",
  ...["GBP","USD","EUR",...(withRiyal ? ["SAR"] : [])].map(c => "| Example | "+c+" | 20 | 19 | USD |"),
].join("\n");
let hasSar = true;
const responder = async (urls: string[]) => urls.map(url => ({
  url, title: "Synthetic", publishedAt: null,
  text: url === nbpDirectory ? "| NBP Rate Sheet 6 Jan 2026 | View Now |"
    : url.endsWith(".pdf") ? testTable(hasSar) : "Fee $3.00\nSynthetic private text for test",
}));
beforeAll(async () => {
  await pg.exec(readFileSync(new URL("../../../packages/database/drizzle/0053_pricing_sources.sql", import.meta.url),"utf8"));
  mocks.db.mockResolvedValue(db);
},30000);
beforeEach(async () => {
  // All tables are isolated in-memory synthetic fixtures.
  await pg.exec("TRUNCATE pricing_source_reads, pricing_source_runs");
  hasSar = true;
  vi.stubEnv("EXA_API_KEY","synthetic");
  vi.stubEnv("RAILOR_EXA_PUBLIC_PRICES","true");
  vi.stubEnv("RAILOR_INTELLIGENCE_EXA_PROVIDERS","");
  mocks.fetch.mockReset().mockImplementation(responder);
  mocks.guard.mockReset().mockReturnValue(null);
  vi.useFakeTimers({toFake:["Date"]});
  vi.setSystemTime(start);
});
afterEach(() => { vi.useRealTimers(); vi.unstubAllEnvs(); });
afterAll(async () => { await pg.close(); });

it("requires explicit opt-in, a key and the authenticated scheduler", async () => {
  mocks.guard.mockReturnValueOnce(new Response(null,{status:401}));
  expect((await scan(request)).status).toBe(401);
  vi.stubEnv("EXA_API_KEY","");
  expect((await scan(request)).status).toBe(503);
  vi.stubEnv("RAILOR_EXA_PUBLIC_PRICES","false");
  expect(await (await scan(request)).json()).toEqual({state:"disabled"});
  expect(await storedBankRates("PKR","EUR","sell")).toEqual([]);
  expect(mocks.fetch).not.toHaveBeenCalled();
});

it("charges each fixed page once under overlap, keeps rate evidence private and reads without contacting Exa", async () => {
  const [a,b] = await Promise.all([refreshPublicPrices(),refreshPublicPrices()]);
  const totals = [a,b].reduce((sum,r)=>sum+("requested" in r?r.requested:0),0);
  expect(totals).toBe(watchedFees.length+sheetBanks.length+1);
  expect(watchedFees.length).toBeLessThanOrEqual(20);
  expect((24*(sheetBanks.length+1)+watchedFees.length)*31).toBeLessThanOrEqual(26000);
  const calls = mocks.fetch.mock.calls.map(c=>c[0] as string[]);
  expect(calls.every(urls=>urls.length<=10)).toBe(true);
  expect(new Set(calls.flat()).size).toBe(totals);
  expect(calls.flat().filter(url => url.includes("?") || !url.startsWith("https://"))).toEqual([]);
  expect(await (await scan(request)).json()).toMatchObject({state:"already_checked",requested:0});
  const rates=await (await bankApi(new Request("https://example.invalid/?base=PKR&currency=SAR&side=buy"))).json();
  expect(rates).toMatchObject({indicative:true, rates:[{slug:"national-bank-of-pakistan",rate:19,date:"2026-01-06"}]});
  expect((await storedBankRates("PKR","SAR","sell"))[0]?.rate).toBe(20);
  const report=await sourceReport();
  expect(report.enabled).toBe(true);
  expect(report.items.filter(r=>r.status==="baseline")).toHaveLength(watchedFees.length);
  expect(report.items.filter(p=>p.last).every(p=>p.last?.figures.join()==="$3")).toBe(true);
  expect(JSON.stringify((await pg.query("select reading from pricing_source_reads")).rows)).not.toContain("Synthetic private text");
  expect(mocks.fetch).toHaveBeenCalledTimes(calls.length);
  for (const query of ["base=PKR&currency=USD&side=cash","base=LKR&currency=LKR&side=sell","base=USD&currency=GBP&side=buy"]) {
    expect((await bankApi(new Request("https://example.invalid/?"+query))).status).toBe(400);
  }
});

it("retains the original date on failure and does not resurrect removed rates or leak old values", async () => {
  await refreshPublicPrices();
  mocks.fetch.mockClear();
  vi.setSystemTime(start+hour);
  mocks.fetch.mockRejectedValueOnce(new Error("No fresh results"));
  expect(await refreshPublicPrices()).toMatchObject({state:"degraded",failed:1});
  expect(await refreshPublicPrices()).toMatchObject({state:"already_checked"});
  expect(mocks.fetch).toHaveBeenCalledTimes(1);
  expect((await storedBankRates("PKR","SAR","buy"))[0]?.date).toBe("2026-01-06");
  vi.setSystemTime(start+2*hour);
  hasSar=false;
  expect(await refreshPublicPrices()).toMatchObject({state:"checked",feePages:0,bankSheets:1});
  expect(await storedBankRates("PKR","SAR","buy")).toEqual([]);
  expect((await storedBankRates("PKR","USD","buy")).length).toBe(1);
  vi.setSystemTime(start+27*hour);
  expect(await storedBankRates("PKR","USD","buy")).toEqual([]);
  mocks.fetch.mockResolvedValue([]);
  expect(await refreshPublicPrices()).toMatchObject({state:"degraded",bankSheets:0,feePages:0});
  const report=await sourceReport();
  expect(report.items.filter(p=>p.status==="missing")).toHaveLength(watchedFees.length);
  expect(report.items.flatMap(p=>p.removed)).toEqual([]);
});
