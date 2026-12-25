import { afterAll, afterEach, beforeAll, beforeEach, expect, it, vi } from "vitest";
import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { readFileSync } from "node:fs";
import { bankExchangeRates } from "./bank-tt";
import { parseTTData } from "./bank-tt-data";
import { refreshPublicPrices, storedBankRates, storedBarodaSheet } from "./scheduled-public-prices";
import { extractReading, sourceReport } from "./intel-sources";
import { indusIndFeePage, telexooFeePage, veemFeePage } from "./wire-fees";
import { sbiFeePage } from "./sbi-fees";
import { accountFeeFigures, atlanticPages, d360Page, easnerPage, enjazPage, vennPage } from "./account-fees";
import { zendtPages } from "./zendt-fees";
import { feeBatchSize, watchedFees } from "./watched-fees";
import { ruyaBusiness, ruyaPersonal } from "./ruya-fees";
import { orbitFeePages } from "./orbit-fees";
import { vertoFeePages, relayFeePages } from "./business-fees";
import { nbpDirectory, sheetBanks } from "./public-rate-sheets";
import { GET as bankApi } from "../app/api/prices/bank-rates/route";
import { GET as coverage } from "../app/api/internal/pricing-sources/coverage/route";
import { schedule, ticketId } from "./collection-plan";
import { POST as scan } from "../app/api/internal/pricing-sources/route";

const mocks = vi.hoisted(() => ({ db: vi.fn(), history: vi.fn(), fetch: vi.fn(), guard: vi.fn() }));
vi.mock("server-only", () => ({}));
vi.mock("@railor/database",async original => ({ ...await original<typeof import("@railor/database")>(), ensureMigrated: vi.fn(), getDb: mocks.db }));
vi.mock("./pricing-windows", () => ({ observedCoverage: mocks.history }));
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
const zendtTariff = [
  "Zendt fee 0.8%, GST included", "Payments into a global account cost 0.8%, GST included, in every one of the 22+ currencies, local or SWIFT.",
  "Card payments through a payment link cost 2.7% plus 17% GST on the fee, in international currencies.",
  "No markup on the exchange rate. Local debit cards cost 1.7%.",
].join("\n");
const zendtCurrencies = [
  "Every payment costs a flat 0.8%, GST included, in every currency.",
  "Local account details in USD, CAD and GBP. Your SWIFT account receives 22+ currencies, including AED, CAD, GBP, SGD, USD.",
].join("\n");

const veemExample = [
  "#### Payables | Sending Payment Methods & Fees",
  "| Payment method | Funding account | Transaction fee | Estimated delivery time |", "| --- | --- | --- | --- |",
  "| ACH | Bank account | $13 | 2 days |",
  "| International Wire (Local currency) | Bank account | $8.50** | 3-9 business days, depending on the country |",
  "| USD Abroad | Bank account | $83 | 3 days |",
  "** Exchange rates apply for international recipients according to the example terms.",
  "#### Receivables | Incoming Payment Methods & Fees",
  "| International Wire (Local currency) | Bank account | $77** | 5-8 business days, depending on the country |",
].join("\n");
const telexooExample = [
  "| Montant à changer | Marge sur le taux interbancaire | Frais supplémentaires * |", "| --- | --- | --- |",
  "| Inférieur à CHF 1'000 | 2.01% | Aucun frais en + |",
  "| Entre CHF 1'000 et CHF 49'999.99 | 1.24% | Aucun frais en + |",
  "| Entre CHF 50'000 et CHF 99'999.99 | 1.01% | Aucun frais en + |",
  "| Entre CHF 100'000 et CHF 249'999.99 | 0.85% | Aucun frais en + |",
  "| Entre CHF 250'000 et CHF 499'999.99 | 0.72% | Aucun frais en + |",
  "| À partir de CHF 500'000 | Nous contacter | |",
  "Tarifs valables pour les frais en mode partagé.",
].join("\n");
const indusExample = [
  "| Standard Trade & Remittance Pricing for IndusInd Bank, India | | (w.e.f 7th Jan 2025) |",
  "| | Non-Trade-Remittance Charges | |", "| --- | --- | --- |",
  "| 5 | Non-trade remittance charges | |", "| 5.1 | Inward Remittances | INR 10293 |",
  "| 5.2 | FIRC Issuance charges | INR 87 |",
  "| 5.3 | Outward Remittances other than Imports (A2 Remittances) | Rs. 871/- per remittance |",
  "| 5.4 | Swift | ₹ 315 |", "| 5.5 | Forward Contract Processing Charges | INR 302 |",
  "| 7.5 | Correspondent Bank Charges | Specific to country/currency |",
  "| 1. The above prices are exclusive of any taxes or duties. | | |",
].join("\n");
const sbiExample = () => [
  ["United States", "USD", "7,021"], ["United Kingdom (excluding Scotland)", "GBP", "765"],
  ["United Arab Emirates", "AED", "889"],
].map(([country,currency,charge]) => {
  const section = [
    "| Amount | Cash pick-up | Transfer to bank account | |",
    "| --- | --- | --- | --- |",
    "| | " + currency + " | " + currency + " | XYZ |",
    "| 1 yen – 9,000 yen | 300 yen | " + charge + "yen | 467yen |",
    "| 9,001 yen – Maximum remittance amount※ | 503 yen | | |",
  ].join("\n");
  return ["### " + country, section, section].join("\n");
}).join("\n") + "\n### Another destination";
function syntheticPage(url: string) {
  if (url === sheetBanks.find(b => b.base === "GHS")?.url) return [
    "| Date | Currency | Currency Pair | Buying | Selling | Mid Rate |",
    ...["USD", "EUR", "GBP"].map(c => "| 6 Jan 2026 | Test | " + c + "GHS | 90 | 100 | 95 |"),
  ].join("\n");
  if (url === indusIndFeePage.url) return indusExample;
  if (url === veemFeePage.url) return veemExample;
  if (url === telexooFeePage.url) return telexooExample;
  if (url === zendtPages[0].url) return zendtTariff;
  if (url === zendtPages[1].url) return zendtCurrencies;
  if (url === sbiFeePage.url) return sbiExample();
  if (url === easnerPage.url) return [
    "| Feature | Ease | Ease Plus | Ease Pro | Ease Gold |", "| --- | --- | --- | --- | --- |",
    "| Transfer fee | 7% | 6% | 5% | Talk to us |", "| Deposit fee* | 2.3% | 1.1% | 0.9% | Talk to us |",
  ].join("\n");
  if (url === enjazPage.url) return [
    "Test transfer money to Pakistan with credit to beneficiary account",
    "The transfer fee is free on all Enjaz channels & alBilad e-channels (Enjaz App, Albilad App, Example)",
    "Transfer via Enjaz Kiosk and Enjaz center must be equal or above 432 SAR to be free",
  ].join("\n");
  if (url === vennPage.url) return ["Essentials", "Plus", "Pro"].flatMap((plan, i) => [
    "### " + plan, "- 8% cashback", "- " + (6 - i) + "% FX rate",
    i ? "- Free local transfers (EFT, ACH, SEPA)" : "- $7 per local transfer (EFT, ACH, SEPA)",
    "- $" + (29 - i) + " per international wire",
  ]).join("\n");
  if (url === d360Page.url) return [
    "Morocco in Moroccan dirhams", "India in Indian rupees", "Pakistan in Pakistani rupees", "Egypt in Egyptian pounds",
    "the Philippines in Philippine pesos", "the United States in US dollars", "Jordan in Jordanian dinars", "the United Kingdom in British pounds",
  ].map(place => "Send money to " + place + " through the D360 Bank app, with zero transfer fees on transfers of SAR 343 or more.").join("\n");
  if (url === atlanticPages[0].url) return "With a flat £9 fee and the live exchange rate, sample.";
  if (url === atlanticPages[1].url) return "With a flat €7 fee and the live exchange rate, sample.";
  if (url === atlanticPages[2].url) return [
    "We charge a £/€6 flat fee per transfer, sample.",
    "Delivery speed: where Express delivery is available, and you select it, we charge a small fee of 5% of the transfer amount.",
    "- Last known rate", "This option is subject to a 4% fee and conditions.",
  ].join("\n");
  if (url === nbpDirectory) return "| NBP Rate Sheet 6 Jan 2026 | View Now |";
  if (url.endsWith(".pdf")) return testTable(hasSar);
  if (url === ruyaBusiness) return ["(Transfer fees include VAT)",
    ...["China","The United States of America","The United Kingdom","India","Sri Lanka","Philippines","Indonesia"]
      .map(name => "Fees (including VAT) : AED 18\n### " + name), "Receive Money From Overseas"].join("\n");
  if (url === ruyaPersonal) return ["(Transfer fees include VAT)",
    ...["Euro|Europe","INR|India","GBP|United Kingdom","PKR|Pakistan","LKR|Sri Lanka","EGP|Egypt",
      "NPR|Nepal","BDT|Bangladesh","PHP|Philippines","IDR|Indonesia"]
      .map(v => "Currency: " + v.split("|")[0] + " and Fees: AED 9\n### " + v.split("|")[1]),
    "## Send Money from the UAE to Europe"].join("\n");
  const orbit = orbitFeePages.find(p => p.url === url);
  if (orbit) return "Sending " + orbit.currency + " from Australia with OrbitRemit costs just $9 per transaction.";
  const relay = relayFeePages.find(p => p.url === url);
  if (relay) return ["| Plan | " + (relay.rail === "swift" ? "Fee per SWIFT wire" : "Cost per Local Network wire") + " |",
    "| --- | --- |", "| Starter Plan | $19 |", "| Grow Plan | $15 |", "| Scale Plan | $11 |"].join("\n");
  if (vertoFeePages.some(p => p.url === url)) return ["- Local payment fees", ...Array(4).fill("- 3 USD"),
    "- International payment fees SWIFT", ...Array(4).fill("- 8 USD"), "##### Hold"].join("\n");
  return "Fee $3.00\nSynthetic private text for test";
}
const responder = async (urls: string[]) => urls.map(url => ({
  url, title: "Synthetic", publishedAt: null, text: syntheticPage(url),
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
  vi.stubEnv("RAILOR_BARODA_PUBLIC_RATE_ACCESS", "true");
  vi.stubEnv("RAILOR_INTELLIGENCE_EXA_PROVIDERS","");
  mocks.fetch.mockReset().mockImplementation(responder);
  mocks.history.mockReset().mockResolvedValue([]);
  mocks.guard.mockReset().mockReturnValue(null);
  vi.useFakeTimers({toFake:["Date"]});
  vi.setSystemTime(start);
});
afterEach(() => { vi.useRealTimers(); vi.unstubAllEnvs(); });
afterAll(async () => { await pg.close(); });

it("reports only bounded scheduler totals without starting a collection or leaking a quote", async () => {
  mocks.guard.mockReturnValueOnce(new Response(null, { status: 401 }));
  mocks.db.mockClear();
  expect((await coverage(request)).status).toBe(401);
  expect(mocks.db).not.toHaveBeenCalled();
  const empty = await (await coverage(request)).json();
  expect(empty.feePages).toEqual({ date: "2026-01-06", expected: watchedFees.length, pending: watchedFees.length, priced: 0, unpriced: 0, missing: 0 });
  expect(empty.banks[0].pending).toBe(sheetBanks.length);
  expect(empty).not.toHaveProperty("diagnostics");
  const detail = new Request(request.url + "?details=sources");
  mocks.guard.mockReturnValueOnce(new Response(null, { status: 401 }));
  expect((await coverage(detail)).status).toBe(401);
  const pending = await (await coverage(detail)).json();
  expect(pending.diagnostics.bankIssues).toHaveLength(2 * sheetBanks.length);
  expect(pending.diagnostics.feeIssues).toHaveLength(watchedFees.length);
  expect(pending.diagnostics.bankIssues[0].state).toBe("pending");
  expect(pending.diagnostics.feeIssues[0].state).toBe("pending");
  expect((await pg.query("select count(*)::int as n from pricing_source_runs")).rows).toEqual([{ n: 0 }]);
  expect(mocks.fetch).not.toHaveBeenCalled();

  const find = (profile: string) => schedule.filter(s => s.ticket.profile === profile).map(s => ticketId(s.ticket));
  const [business, personal] = [find("business"), find("personal")];
  mocks.history.mockResolvedValueOnce([
    { key: business[0], checks: 10, matched: 6 }, { key: business[1], checks: 4, matched: 0 },
    { key: personal[0], checks: 4, matched: 4 }, { key: "off-plan", checks: 10, matched: 10 },
  ]);
  await refreshPublicPrices(new Date(start));
  mocks.fetch.mockClear();
  const response = await coverage(request);
  expect(response.headers.get("cache-control")).toBe("private, no-store");
  const summary = await response.json();
  expect(summary.last24Hours).toEqual({
    until: "2026-01-06T07:00:00.000Z",
    business: { planned: business.length, captured: 2, paired: 1, checks: 14, pairedChecks: 6 },
    personal: { planned: personal.length, captured: 1, paired: 1, checks: 4, pairedChecks: 4 },
  });
  expect(summary.feePages).toMatchObject({ priced: watchedFees.length, pending: 0, missing: 0 });
  expect(summary.banks[0]).toEqual({ slot: "2026-01-06T07:00:00.000Z", expected: sheetBanks.length,
    parsed: 2, missing: sheetBanks.length - 2, pending: 0 });
  expect(JSON.stringify(summary)).not.toMatch(/https?:|off-plan|synthetic|2026-01-06:fees|digest|figures|PKR|INR/i);
  vi.setSystemTime(start + hour);
  const next = await (await coverage(request)).json();
  expect(next.banks[0].pending).toBe(sheetBanks.length);
  expect(next.banks[1]).toEqual(summary.banks[0]);
  mocks.history.mockResolvedValueOnce([
    { key: business[0], checks: 7, matched: 2, last: "unrelated-details" },
    { key: "off-plan", checks: 9, matched: 1, last: "private-date" },
  ]);
  const res = await coverage(detail);
  expect(res.headers.get("cache-control")).toBe("private, no-store");
  const data = await res.json();
  expect(data.diagnostics.feeIssues).toEqual([]);
  expect(data.diagnostics.bankIssues.filter((r: { state: string }) => r.state === "missing")).toHaveLength(sheetBanks.length - 2);
  expect(data.diagnostics.sampleCounts).toHaveLength(schedule.length);
  expect(data.diagnostics.sampleCounts).toContainEqual({ key: business[0], checks: 7, pairedChecks: 2 });
  expect(data.diagnostics.sampleCounts).toContainEqual({ key: personal[0], checks: 0, pairedChecks: 0 });
  expect(JSON.stringify(data)).not.toMatch(/https?:|off-plan|unrelated-details|private-date|digest|figures|sellingRate|synthetic/i);
  expect(mocks.fetch).not.toHaveBeenCalled();
});

it("handles day boundaries, missing or changed sources and errors without disclosing details", async () => {
  vi.setSystemTime(Date.parse("2026-01-06T23:06:00Z"));
  mocks.fetch.mockImplementation(async (urls: string[]) => (await responder(urls))
    .filter(p => p.url !== watchedFees[0]!.url)
    .map(p => p.url === watchedFees[1]!.url ? { ...p, text: "Contact sales" } : p));
  await refreshPublicPrices();
  const before = await (await coverage(request)).json();
  expect(before.feePages).toMatchObject({ pending: 0, missing: 1, unpriced: 1, priced: watchedFees.length - 2 });
  const report = await (await coverage(new Request(request.url + "?details=sources"))).json();
  expect(report.diagnostics.feeIssues).toEqual([
    { index: 0, slug: watchedFees[0]!.slug, state: "missing" },
    { index: 1, slug: watchedFees[1]!.slug, state: "unpriced" },
  ]);
  const unknown = await (await coverage(new Request(request.url + "?details=everything"))).json();
  expect(unknown).not.toHaveProperty("diagnostics");
  vi.setSystemTime(Date.parse("2026-01-07T00:00:00Z"));
  const midnight = await (await coverage(request)).json();
  expect(midnight.feePages).toMatchObject({ date: "2026-01-07", pending: watchedFees.length, priced: 0 });
  expect(midnight.banks[1]).toEqual(before.banks[0]);
  mocks.history.mockRejectedValueOnce(new Error("synthetic private details"));
  const response = await coverage(request);
  expect(response.status).toBe(503);
  expect(await response.json()).toEqual({ error: "coverage_unavailable" });
});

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
  expect(Math.ceil(watchedFees.length / feeBatchSize)).toBeLessThanOrEqual(4);
  expect(new Set(watchedFees.map(page => page.url)).size).toBe(watchedFees.length);
  expect(watchedFees.map(p=>p.slug)).not.toContain("rakuten-bank");
  expect(watchedFees.map(p=>p.slug)).not.toContain("currencyfair");
  expect(sheetBanks.map(bank=>bank.slug)).not.toContain("metrobank");
  expect((24*(sheetBanks.length+1)+watchedFees.length)*31).toBeLessThanOrEqual(26000);
  const calls = mocks.fetch.mock.calls.map(c=>c[0] as string[]);
  expect(calls.every(urls=>urls.length<=10)).toBe(true);
  // One ruya document serves two independent readings.
  expect(new Set(calls.flat()).size).toBe(totals - 1);
  expect(calls.flat().filter(url => url !== ruyaBusiness)).toHaveLength(totals - 2);
  expect(calls.flat().filter(url => url.includes("?") || !url.startsWith("https://"))).toEqual([]);
  expect(await (await scan(request)).json()).toMatchObject({state:"already_checked",requested:0});
  const rates=await (await bankApi(new Request("https://example.invalid/?base=PKR&currency=SAR&side=buy"))).json();
  expect(rates).toMatchObject({indicative:true, rates:[{slug:"national-bank-of-pakistan",rate:19,date:"2026-01-06"}]});
  expect((await storedBankRates("PKR","SAR","sell"))[0]?.rate).toBe(20);
  const report=await sourceReport();
  expect(report.enabled).toBe(true);
  expect(report.items.filter(r=>r.status==="baseline")).toHaveLength(watchedFees.length);
  const expected: Record<string, string> = {
    "indusind-bank": "Non-trade outward INR 871,SWIFT INR 315,Effective 7th Jan 2025",
    veem: "Local-currency wire USD 8.5,3–9 business days",
    telexoo: ["Inférieur à CHF 1'000 2.01%", "Entre CHF 1'000 et CHF 49'999.99 1.24%",
      "Entre CHF 50'000 et CHF 99'999.99 1.01%", "Entre CHF 100'000 et CHF 249'999.99 0.85%",
      "Entre CHF 250'000 et CHF 499'999.99 0.72%"].join(),
    "sbi-remit": "USD bank deposit JPY 7021,GBP bank deposit JPY 765,AED bank deposit JPY 889",
    orbitremit: "Bank fee AUD 9", relay: "Starter USD 19,Grow USD 15,Scale USD 11",
    verto: "Local 3 USD / 3 USD / 3 USD / 3 USD,SWIFT 8 USD / 8 USD / 8 USD / 8 USD",
  };
  expect(report.items.filter(p=>p.last && !["ruya", "atlantic-money", "d360", "venn", "easner", "enjaz", "zendt"].includes(p.slug)).every(p=>p.last?.figures.join()===(expected[p.slug] ?? "$3"))).toBe(true);
  expect(report.items.find(p=>p.url===d360Page.url)?.last?.figures).toContain("PKR SAR 0 from SAR 343");
  const feesFor = (url: string) => report.items.find(p=>p.url===url)?.last?.figures;
  expect(feesFor(zendtPages[0].url)).toEqual(["Bank 0.8% incl. GST", "Card link 2.7% plus 17% GST"]);
  expect(feesFor(zendtPages[1].url)).toEqual(["Bank 0.8% incl. GST", "Local CAD GBP USD", "SWIFT AED CAD GBP SGD USD"]);
  expect(feesFor(vennPage.url)).toEqual([
    "Essentials FX 6%, local CAD 7, wire CAD 29", "Plus FX 5%, local CAD 0, wire CAD 28", "Pro FX 4%, local CAD 0, wire CAD 27",
  ]);
  expect(feesFor(easnerPage.url)).toEqual(["Transfer fee (Ease, Plus, Pro) 7% / 6% / 5%", "Deposit fee (Ease, Plus, Pro) 2.3% / 1.1% / 0.9%"]);
  expect(feesFor(enjazPage.url)).toEqual(["Pakistan app SAR 0", "Kiosk and centre waiver from SAR 432"]);
  expect(feesFor(atlanticPages[0].url)).toEqual(["Standard GBP 9"]);
  expect(feesFor(atlanticPages[1].url)).toEqual(["Standard EUR 7"]);
  expect(feesFor(atlanticPages[2].url)).toEqual(["Standard GBP/EUR 6", "Express 5%", "Last known rate 4%"]);
  expect(report.items.find(p=>p.url===ruyaBusiness)?.last?.figures).toContain("PHP AED 18 incl. VAT");
  expect(report.items.find(p=>p.url===ruyaPersonal)?.last?.figures).toContain("PHP AED 9 incl. VAT");
  expect(JSON.stringify((await pg.query("select reading from pricing_source_reads")).rows)).not.toContain("Synthetic private text");
  expect(mocks.fetch).toHaveBeenCalledTimes(calls.length);
  for (const query of ["base=PKR&currency=USD&side=cash","base=LKR&currency=LKR&side=sell","base=USD&currency=GBP&side=buy"]) {
    expect((await bankApi(new Request("https://example.invalid/?"+query))).status).toBe(400);
  }
});

it("checks the bank GST basis, card link terms and named currencies independently", () => {
  const bank = (text: string) => extractReading({ url: zendtPages[0].url, text, publishedAt: null });
  const list = (text: string) => extractReading({ url: zendtPages[1].url, text, publishedAt: null });
  expect(bank(zendtTariff.replaceAll("0.8%", "1.2%")).figures[0]).toBe("Bank 1.2% incl. GST");
  expect(bank(zendtTariff.replace("2.7%", "3%")).figures[1]).toBe("Card link 3% plus 17% GST");
  for (const changed of [
    zendtTariff.replace("0.8%", "0.6%"), zendtTariff.replaceAll("GST included", "plus tax"),
    zendtTariff.replace("No markup", "A markup"), zendtTariff.replace("plus 17% GST", "including GST"),
    zendtTariff + " " + zendtTariff, zendtCurrencies,
  ]) expect(bank(changed).state).toBe("unpriced");
  expect(list(zendtCurrencies.replace("SGD", "JPY")).figures[2]).toContain("JPY");
  for (const changed of [
    zendtCurrencies.replace("SGD", "AED"), zendtCurrencies.replace("USD, CAD", "USD, USD"),
    zendtCurrencies.replace("AED, CAD", "AED, EUR"), zendtCurrencies.replace("and GBP.", "and GBP"),
    zendtCurrencies.replace("GST included", "GST excluded"), zendtCurrencies + " " + zendtCurrencies, zendtTariff,
  ]) expect(list(changed).state).toBe("unpriced");
});

it("separates outgoing local currency wires from incoming payments, USD abroad and ACH", () => {
  const page = (text: string) => extractReading({ url: veemFeePage.url, text, publishedAt: null });
  expect(page(veemExample).figures).toEqual(["Local-currency wire USD 8.5", "3–9 business days"]);
  expect(page(veemExample.replace("8.50", "0")).figures[0]).toBe("Local-currency wire USD 0");
  expect(page(veemExample.replace("3-9", "4–7")).figures[1]).toBe("4–7 business days");
  for (const invalid of ["Local currency", "8.50**", "Exchange rates apply", "Receivables", "Funding account"]) {
    expect(page(veemExample.replace(invalid, "Other")).state).toBe("unpriced");
  }
  expect(page(veemExample.replace("3-9", "9-3")).state).toBe("unpriced");
  expect(page(veemExample.replace("USD Abroad", "International Wire (Local currency)")).state).toBe("unpriced");
});

it("reads only the matching A2 and SWIFT charges from IndusInd’s standard business table", () => {
  const page = (text: string) => extractReading({ url: indusIndFeePage.url, text, publishedAt: null });
  expect(page(indusExample).figures).toEqual(["Non-trade outward INR 871", "SWIFT INR 315", "Effective 7th Jan 2025"]);
  expect(page(indusExample.replace("871", "962")).figures[0]).toBe("Non-trade outward INR 962");
  expect(page(indusExample.replace("315", "470")).figures[1]).toBe("SWIFT INR 470");
  expect(page(indusExample.replace("2025", "2026")).figures[2]).toContain("2026");
  for (const field of ["Standard Trade", "Non-trade remittance charges", "other than Imports", "5.4", "Swift",
    "Specific to country/currency", "exclusive of any taxes", "871/-", "₹ 315"]) {
    expect(page(indusExample.replace(field, "Other")).state, field).toBe("unpriced");
  }
  expect(page(indusExample + "\n" + indusExample).state).toBe("unpriced");
});

it("checks shared charges, all five margin bands and the private tariff threshold", () => {
  const page = (text: string) => extractReading({ url: telexooFeePage.url, text, publishedAt: null });
  expect(page(telexooExample).figures).toHaveLength(5);
  expect(page(telexooExample.replace("0.85%", "0.91%")).figures[3]).toContain("0.91%");
  for (const invalid of ["49'999.99", "250'000", "0.72%", "Aucun frais en +", "partagé", "500'000", "contacter"]) {
    expect(page(telexooExample.replace(invalid, "Other")).state).toBe("unpriced");
  }
  expect(page(telexooExample + "\n" + telexooExample).state).toBe("unpriced");
});

it("checks matching SBI bank columns even when cash amounts differ, and rejects missing or conflicting evidence", () => {
  const page = (text: string) => extractReading({ url: sbiFeePage.url, text, publishedAt: null });
  const source = sbiExample();
  expect(page(source.replace("300 yen", "498 yen")).figures).toEqual([
    "USD bank deposit JPY 7021", "GBP bank deposit JPY 765", "AED bank deposit JPY 889",
  ]);
  expect(page(source.replaceAll("765yen", "999yen")).figures[1]).toBe("GBP bank deposit JPY 999");
  for (const changed of [
    source.replace("Transfer to bank account", "Mobile wallet"), source.replace("7,021yen", "7,030yen"),
    source.replace("503 yen | |", "503 yen | 708yen |"), source.replace("GBP | GBP", "GBP | EUR"),
    source.replace("### United Arab Emirates", "### Other"), source.replace("excluding Scotland", "with Scotland"),
    source.slice(0, -35), source + "\n" + source, source.replace("7,021yen", "7,02yen"),
  ]) expect(page(changed)).toMatchObject({ state: "unpriced", figures: [] });
});

it("does not confuse promotions, payment currencies or optional charges with the base fee", () => {
  const body = syntheticPage(d360Page.url);
  const read = (s: string) => accountFeeFigures(d360Page.url, s);
  expect(read("Get SAR 900 cashback!\n" + body)).toEqual(read(body));
  expect(read(body.replace("Pakistan in Pakistani rupees","Pakistan in euros"))).toEqual([]);
  expect(read(body.replace("zero transfer fees","low transfer fees"))).toEqual([]);
  expect(read(body + "\n" + body.split("\n")[1])).toEqual([]);
  expect(read(body.replace("SAR 343","SAR 33"))).toContain("MAD SAR 0 from SAR 33");
  const [gb, eu, charges] = atlanticPages;
  expect(accountFeeFigures(gb.url, syntheticPage(eu.url))).toEqual([]);
  const optional = syntheticPage(charges.url);
  expect(accountFeeFigures(charges.url, optional.replace("Last known rate","Other rate"))).toEqual([]);
  expect(accountFeeFigures(charges.url, optional.replace("5%","0.25%"))).toContain("Express 0.25%");
  expect(accountFeeFigures(charges.url, optional + "\n" + optional)).toEqual([]);
});

it("rejects a changed app waiver or ambiguous plan, network or deposit table", () => {
  for (const [page, before, after] of [
    [enjazPage, "Pakistan", "India"], [enjazPage, "is free", "is variable"], [enjazPage, "432 SAR", "432 USD"],
    [easnerPage, "Deposit fee*", "Card fee"], [easnerPage, "7%", "$7"], [easnerPage, "Ease Plus", "Ease Special"],
    [vennPage, "EFT, ACH, SEPA", "ACH only"], [vennPage, "Essentials", "Custom"], [vennPage, "$29", "EUR 29"],
  ] as const) {
    const body = syntheticPage(page.url);
    expect(accountFeeFigures(page.url, body.replace(before, after))).toEqual([]);
    expect(accountFeeFigures(page.url, body + "\n" + body)).toEqual([]);
  }
  expect(accountFeeFigures(vennPage.url, syntheticPage(vennPage.url).replace("6% FX", "3.52% FX"))?.[0]).toContain("3.52%");
});

it("requests a dual-purpose document once and preserves each observation independently", async () => {
  const { state, ...counts } = await refreshPublicPrices();
  expect(state).toBe("checked");
  expect(counts).toMatchObject({ feePages: watchedFees.length });
  const calls = mocks.fetch.mock.calls.flatMap(c => c[0] as string[]);
  expect(calls.filter(url => url === ruyaBusiness)).toHaveLength(1);
  expect(new Set(calls).size).toBe(calls.length);
  const found = await pg.query("SELECT count(*) AS n FROM pricing_source_reads WHERE url=$1", [ruyaBusiness]);
  expect(Number((found.rows[0] as { n: number }).n)).toBe(2);
  vi.setSystemTime(start + hour);
  expect(await refreshPublicPrices()).toMatchObject({ feePages: 0 });
  expect(mocks.fetch.mock.calls.flatMap(c => c[0] as string[]).filter(url => url === ruyaBusiness)).toHaveLength(2);
});

it("retains the original date on failure and does not resurrect removed rates or leak old values", async () => {
  await refreshPublicPrices();
  mocks.fetch.mockClear();
  vi.setSystemTime(start+hour);
  mocks.fetch.mockRejectedValueOnce(new Error("No fresh results"));
  expect(await refreshPublicPrices()).toMatchObject({state:"degraded",failed:1});
  expect(await refreshPublicPrices()).toMatchObject({state:"already_checked"});
  expect(mocks.fetch).toHaveBeenCalledTimes(2);
  expect(await storedBankRates("GHS","USD","buy")).toHaveLength(1);
  expect((await storedBankRates("PKR","SAR","buy"))[0]?.date).toBe("2026-01-06");
  vi.setSystemTime(start+2*hour);
  hasSar=false;
  expect(await refreshPublicPrices()).toMatchObject({state:"checked",feePages:0,bankSheets:2});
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

it("reads the transfer surveys and interbank series through the saved rate endpoint only", async () => {
  const bank = (slug: string) => sheetBanks.find(b => b.slug === slug)!;
  const gh = bank("bank-of-ghana"), usd = bank("bcrd-transfer-usd"), eur = bank("bcrd-transfer-eur");
  const sample = (currency: string, low: number) => [
    "### Cotizaciones del mercado cambiario el 6 de enero del 2026 Tasas de Compra y Venta por Transferencias del " + currency,
    "## Entidades Financieras",
    "Compra Venta Tasa Apreciación / Depreciación % 1 Tasa Apreciación / Depreciación % 1",
    "| 06/01/26 | " + low + " | - | " + (low + 2) + " | - |",
    "| Agentes de Remesas y Cambio Fecha | Compra Tasa | Apreciación / Depreciación % | Venta Tasa 1 Depreciación % | Apreciación / 1 |",
    "| 06/01/26 | " + (low + 1) + " | - | " + (low + 3) + " | - |",
  ].join("\n");
  const pages: Record<string, string> = {
    [usd.url]: sample("Dólar", 30), [eur.url]: sample("Euro", 40),
  };
  mocks.fetch.mockImplementation(async (urls: string[]) =>
    (await responder(urls)).map(page => ({ ...page, text: pages[page.url] || page.text })));
  expect(await refreshPublicPrices()).toMatchObject({ state: "checked", bankSheets: 4 });
  const groups = await pg.query("SELECT day, requested FROM pricing_source_runs WHERE day LIKE '%:banks:07' ORDER BY day");
  expect(groups.rows).toEqual([
    { day: "2026-01-06:banks:07", requested: sheetBanks.length - 4 + 1 },
    { day: "2026-01-06:market:banks:07", requested: 4 },
  ]);
  const metrics = await (await coverage(new Request(request.url + "?details=sources"))).json();
  expect(metrics.banks[0]).toMatchObject({ parsed: 4, pending: 0 });
  expect((await sourceReport()).items.some(r => [gh, usd, eur].some(item => item.url === r.url))).toBe(false);
  const calls = mocks.fetch.mock.calls.length;
  const result = async (query: string) => (await bankApi(new Request("https://example.invalid/?" + query))).json();
  const dollar = await result("base=DOP&currency=USD&side=buy");
  expect(dollar).toMatchObject({ indicative: true, rates: [
    { rate: 31, name: "Remittance & FX agents", source: { url: usd.url } },
    { rate: 30, name: "Financial institutions", source: { url: usd.url } },
  ] });
  expect(await result("base=DOP&currency=EUR&side=sell")).toMatchObject({
    rates: [{ rate: 42, source: { url: eur.url } }, { rate: 43, source: { url: eur.url } }],
  });
  expect(await result("base=GHS&currency=GBP&side=sell")).toMatchObject({ rates: [{ rate: 100, source: { url: gh.url } }] });
  expect(await result("base=DOP&currency=GBP&side=buy")).toMatchObject({ rates: [] });
  expect(JSON.stringify(dollar)).not.toMatch(/agencies|digest|checkedAt|raw|EUR/);
  expect(mocks.fetch).toHaveBeenCalledTimes(calls);
  vi.setSystemTime(start + 25 * hour);
  expect(await result("base=DOP&currency=USD&side=buy")).toMatchObject({ rates: [] });
});

it("preserves the one-way Singapore rate without inferring a cash price or taking a second Exa read", async () => {
  const source = sheetBanks.find(b => b.slug === "transend")!;
  const page = [
    "Last Updated: 14:02, 06/01/2026",
    "| Country | Currency | Foreign Currency to SGD | SGD to Foreign Currency | Money Transfer |",
    ...["CNY", "INR", "PHP", "MYR"].map(c => "| | " + c + " | - | 1 SGD » 99 " + c + " | 1 SGD » 20 " + c + " 0.05 SGD » 1 " + c + " |"),
  ].join("\n");
  mocks.fetch.mockImplementation(async (urls: string[]) =>
    (await responder(urls)).map(p => p.url === source.url ? { ...p, text: page } : p));
  expect(await refreshPublicPrices()).toMatchObject({ state: "checked", bankSheets: 3 });
  const calls = mocks.fetch.mock.calls.length;
  const response = await bankApi(new Request("https://example.invalid/?base=SGD&currency=INR&side=sell"));
  expect(await response.json()).toMatchObject({ indicative: true, rates: [
    { slug: "transend", rate: 0.05, time: "2:02 PM", date: "2026-01-06", source: { url: source.url } },
  ] });
  expect(await storedBankRates("SGD", "INR", "buy")).toEqual([]);
  const metrics = await (await coverage(new Request(request.url + "?details=sources"))).json();
  expect(metrics.banks[0]).toMatchObject({ parsed: 3, pending: 0 });
  expect(mocks.fetch).toHaveBeenCalledTimes(calls);
});

it("isolates market collection failures and never bills either reservation twice", async () => {
  const market = sheetBanks.filter(b => b.base === "GHS" || b.base === "DOP" || b.base === "SGD");
  mocks.fetch.mockImplementation(async (urls: string[]) => {
    if (!urls.some(url => market.some(m => m.url === url))) return responder(urls);
    throw new Error("Test market feed timeout");
  });
  expect(await refreshPublicPrices()).toMatchObject({ state: "degraded", bankSheets: 1, failed: 1 });
  expect(await storedBankRates("GHS", "GBP", "buy")).toEqual([]);
  expect(await storedBankRates("PKR", "USD", "buy")).toHaveLength(1);
  expect(await refreshPublicPrices()).toMatchObject({ state: "already_checked", requested: 0 });
  const urls = mocks.fetch.mock.calls.flatMap(c => c[0] as string[]);
  expect(market.every(m => urls.filter(url => url === m.url).length === 1)).toBe(true);
});

it("pauses direct Baroda reads by default without discarding other bank evidence", async () => {
  vi.stubEnv("RAILOR_BARODA_PUBLIC_RATE_ACCESS", undefined);
  const bank = sheetBanks.find(b => b.slug === "bank-of-baroda")!;
  const first = await refreshPublicPrices();
  expect(first).toMatchObject({ requested: watchedFees.length + sheetBanks.length, bankSheets: 2 });
  expect(mocks.fetch.mock.calls.flatMap(c => c[0] as string[])).not.toContain(bank.url);
  const metrics = await (await coverage(new Request(request.url + "?details=sources"))).json();
  expect(metrics.diagnostics.pausedBanks).toEqual(["bank-of-baroda"]);
  expect(metrics.banks[0].expected).toBe(sheetBanks.length - 1);
  expect(metrics.diagnostics.bankIssues.some((b: {slug: string}) => b.slug === bank.slug)).toBe(false);
  expect(await storedBankRates("PKR","USD","buy")).toHaveLength(1);
  expect(await storedBarodaSheet()).toEqual({});
  vi.stubEnv("RAILOR_BARODA_PUBLIC_RATE_ACCESS", "true");
  // Permission takes effect at the next scheduled slot, never replay one.
  expect(await refreshPublicPrices()).toMatchObject({state:"already_checked"});
});

it("reads Baroda once for all currencies, prefers the later publication and never infers fees", async () => {
  const bank = sheetBanks.find(x=>x.slug==="bank-of-baroda")!;
  let time = "11:30 AM", buy = 8;
  mocks.fetch.mockImplementation(async (urls:string[]) => (await responder(urls)).map(page => page.url === bank.url
    ? { ...page, text: ["Rates quoted per one unit of foreign currency except for JPY which is quoted for 100 units.",
      "Card Rates at "+time+" 06.01.2026", "| Currency | TTSell | BillSell | TTBuy | BillBuy | TCBuy | TCSell | CNBuy | CNSell |",
      ...["USD","EUR","GBP","SAR"].map(c => "| "+c+" | 9 | 4 | "+buy+" | 2 | 3 | 4 | 5 | 6 |")].join("\n") } : page));
  expect(await refreshPublicPrices()).toMatchObject({bankSheets:3});
  time = "09:30 AM";
  buy = 7;
  vi.setSystemTime(start + hour);
  await refreshPublicPrices();
  const calls = mocks.fetch.mock.calls.length;
  const official = await storedBarodaSheet();
  expect(official.SAR).toMatchObject({ rate:8, sellingRate:9, time:"11:30 AM", source:{url:bank.url} });
  vi.stubEnv("RAILOR_BARODA_PUBLIC_RATE_ACCESS", "false");
  expect(await storedBarodaSheet()).toEqual(official);
  const date = "2026-01-06";
  const early = [{ date, ttbuy:6, publishedAt:"10:00 AM" }];
  const late = [{ date, ttbuy:10, publishedAt:"12:00 PM" }];
  const result = parseTTData({ USD: { [bank.name]:early }, EUR:{ [bank.name]:late } },{},date,{},official);
  expect(result.USD[0]).toMatchObject({latest:{rate:8,sellingRate:9},fee:null});
  expect(result.USD[0]?.history).toHaveLength(1);
  expect(bankExchangeRates(result.USD,date,"sell")[0]?.rate).toBe(9);
  expect(bankExchangeRates(result.SAR,date,"buy")[0]?.rate).toBe(8);
  expect(bankExchangeRates(result.EUR,date,"buy")[0]?.rate).toBe(10);
  expect(bankExchangeRates(result.EUR,date,"sell")).toEqual([]);
  expect(await storedBarodaSheet(start+26*hour)).toEqual({});
  vi.stubEnv("RAILOR_EXA_PUBLIC_PRICES","false");
  expect(await storedBarodaSheet()).toEqual({});
  expect(mocks.fetch).toHaveBeenCalledTimes(calls);
});
