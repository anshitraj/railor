import { describe, expect, it, vi } from "vitest";
import { officialHistory } from "../public-pricing/official-rates.js";
import { publicMidMarketRate } from "../public-pricing/mid-market.js";

const now = new Date("2026-01-12T12:30:00Z");
const start = "2026-01-06", end = "2026-01-12";
const xml = (date: string, body: string) => "<Cube time='" + date + "'>" + body + "</Cube>";
const rates = '<Cube currency="USD" rate="2"/><Cube currency="INR" rate="160"/>';
const reply = (host: string, body: unknown) => vi.fn(async (url: URL | RequestInfo) =>
  String(url).startsWith("https://" + host + "/") ? new Response(typeof body === "string" ? body : JSON.stringify(body))
    : new Response("", { status: 503 }));

describe("official daily reference tables", () => {
  it("requests the UTC day in Uzbekistan and uses its nominal units", async () => {
    const fetcher = reply("cbu.uz", [
      { Ccy: "PKR", Rate: "4800", Nominal: "100", Date: "12.01.2026" },
      { Ccy: "USD", Rate: "12000", Nominal: "1", Date: "12.01.2026" },
      { Ccy: "USD", Rate: "13000", Nominal: "1", Date: "13.01.2026" },
    ]);
    const result = await officialHistory("USD", "PKR", start, end, fetcher, true);
    expect(result?.source).toBe("Central Bank of Uzbekistan");
    expect([...(result?.rates ?? [])]).toEqual([[end, 250]]);
    expect(fetcher.mock.calls.some(([url]) => String(url).endsWith("/all/2026-01-12/"))).toBe(true);
  });

  it("recovers once on transient errors and respects a rate limit", async () => {
    const fetcher = vi.fn().mockRejectedValueOnce(new Error("timeout")).mockResolvedValueOnce(Response.json({
      latestRates: [{ isoCode: "KES", referenceDate: end, eurRate: "100" }],
    }));
    const result = await officialHistory("EUR", "KES", start, end, fetcher, true);
    expect(result?.rates.get(end)).toBe(100);
    expect(fetcher).toHaveBeenCalledTimes(2);
    const limited = vi.fn(async () => new Response("", { status: 429 }));
    expect(await officialHistory("EUR", "KES", start, end, limited, true)).toBeNull();
    expect(limited).toHaveBeenCalledTimes(1);
  });
  it("reads Italian euro rates, never combining observations from different dates", async () => {
    const fetcher = reply("tassidicambio.bancaditalia.it", { latestRates: [
      { referenceDate: end, isoCode: "USD", eurRate: "2" },
      { referenceDate: end, isoCode: "KES", eurRate: "260" },
      { referenceDate: start, isoCode: "LKR", eurRate: "320" },
    ] });
    const result = await officialHistory("USD", "KES", start, end, fetcher, true);
    expect(result?.source).toBe("Banca d’Italia");
    expect(result?.rates.get(end)).toBe(130);
    expect(await officialHistory("USD", "LKR", start, end, fetcher, true)).toBeNull();
  });

  it("requires the requested currency and EUR convention on both legs of an Italian time series", async () => {
    const fetcher = (async (url: RequestInfo | URL) => {
      const code = new URL(String(url)).searchParams.get("baseCurrencyIsoCode");
      return Response.json({ resultsInfo: { isoCode: code }, rates: [
        { referenceDate: start, exchangeConvention: "Foreign currency amount for 1 Euro.", avgRate: code === "GBP" ? "0.8" : "240" },
        { referenceDate: "2026-01-10", exchangeConvention: "Foreign currency amount for 1 Dollar", avgRate: "200" },
        { referenceDate: end, exchangeConvention: "Foreign currency amount for 1 Euro.", avgRate: code === "GBP" ? "-" : "250" },
      ] });
    }) as typeof fetch;
    const result = await officialHistory("GBP", "PKR", start, end, fetcher);
    expect([...(result?.rates ?? [])]).toEqual([[start, 300]]);
    const wrong = reply("tassidicambio.bancaditalia.it", { resultsInfo: { isoCode: "GBP" }, rates: [
      { referenceDate: end, exchangeConvention: "Foreign currency amount for 1 Euro.", avgRate: "1.1" },
    ] });
    expect(await officialHistory("EUR", "KES", start, end, wrong)).toBeNull();
  });
  it("normalizes Nepal's foreign currency lots before taking midpoint cross rates", async () => {
    const fetcher = reply("www.nrb.org.np", { status: { code: 200 }, data: { payload: [
      { date: end, rates: [
        { currency: { iso3: "INR", unit: 100 }, buy: "159", sell: "161" },
        { currency: { iso3: "AED", unit: 1 }, buy: "39", sell: "41" },
      ] },
      { date: start, rates: [
        { currency: { iso3: "INR", unit: 100 }, buy: "161", sell: "159" },
        { currency: { iso3: "AED", unit: 1 }, buy: "39", sell: "41" },
      ] },
    ] } });
    const result = await officialHistory("AED", "INR", start, end, fetcher);
    expect(result?.source).toContain("buy/sell midpoints");
    expect([...(result?.rates ?? [])]).toEqual([[end, 25]]);
    expect((await officialHistory("INR", "NPR", start, end, fetcher))?.rates.get(end)).toBe(1.6);
  });
  it("uses both euro legs on one publication date, including the base and reverse direction", async () => {
    const fetcher = reply("www.ecb.europa.eu", xml(end, rates) + xml("2026-01-11", "<Cube currency='INR' rate='120'/>"));
    const result = await officialHistory("USD", "INR", start, end, fetcher);
    expect(result?.source).toBe("European Central Bank");
    expect([...(result?.rates ?? [])]).toEqual([[end, 80]]);
    expect((await officialHistory("INR", "USD", start, end, fetcher))?.rates.get(end)).toBe(1/80);
    expect((await officialHistory("INR", "EUR", start, end, fetcher))?.rates.get(end)).toBe(1/160);
  });

  it("reads the inverse conventions of NBP and the Bank of Canada", async () => {
    const nbp = reply("api.nbp.pl", [{ table: "A", effectiveDate: end, rates: [{ code: "PHP", mid: .08 }, { code: "GBP", mid: 4 }] }]);
    const rates = await officialHistory("PHP", "GBP", start, end, nbp);
    expect(rates?.rates.get(end)).toBe(.02);
    expect((await officialHistory("PLN", "GBP", start, end, nbp))?.rates.get(end)).toBe(.25);
    const canada = reply("www.bankofcanada.ca", { observations: [
      { d: end, FXUSDCAD: { v: "1.2" }, FXINRCAD: { v: "0.015" } },
      { d: start, FXUSDCAD: { v: "1.1" }, FXINRCAD: { v: "N/A" } },
    ] });
    expect([...(await officialHistory("USD", "INR", start, end, canada))!.rates]).toEqual([[end, 80]]);
    expect((await officialHistory("USD", "CAD", start, end, canada))?.rates.get(end)).toBe(1.2);
  });

  it("excludes conflicting, malformed, missing and out-of-window publications", async () => {
    const fetcher = reply("www.ecb.europa.eu", xml("2026-01-11", rates + '<Cube currency="USD" rate="7"/>') +
      xml(start, rates) + xml(start, rates) + xml(end, rates.replace("160", "0")) +
      xml("2026-01-13", rates) + xml("2025-01-01", rates));
    expect(await officialHistory("USD", "INR", start, end, fetcher)).toBeNull();
    fetcher.mockClear();
    for (const pair of [["USD", "USD"], ["../", "INR"], ["USD", "AAA"]] as const) {
      expect(await officialHistory(pair[0], pair[1], start, end, fetcher)).toBeNull();
    }
    expect(await officialHistory("USD", "INR", "2024-02-30", end, fetcher)).toBeNull();
    expect(fetcher).not.toHaveBeenCalled();
  });

  it("does not ask for more than 93 calendar days in a single NBP request", async () => {
    const fetcher = reply("api.nbp.pl", []);
    await officialHistory("PHP", "UAH", "2025-01-13", end, fetcher);
    const nbp = fetcher.mock.calls.filter(([url]) => String(url).includes("api.nbp.pl"));
    expect(nbp).toHaveLength(4);
    for (const [url] of nbp) {
      const [from, to] = String(url).match(/\d{4}-\d\d-\d\d/g)!;
      expect((Date.parse(to!) - Date.parse(from!)) / 86400000).toBeLessThan(93);
    }
  });

  it("uses a dated official benchmark only when the normal feeds fail", async () => {
    const fetcher = reply("www.ecb.europa.eu", xml("2026-01-09", rates));
    expect(await publicMidMarketRate("USD", "INR", fetcher, now)).toMatchObject({
      source: "Daily reference calculated from European Central Bank, 9 Jan", sourceUrl: expect.stringContaining("ecb.europa.eu"), rate: 80, observedAt: now.toISOString(),
    });
    expect(fetcher.mock.calls.some(([url]) => String(url).endsWith("eurofxref-daily.xml"))).toBe(true);
  });

  it.each(["2026-01-13", "2025-12-31", "not-a-day"])("does not re-date an invalid benchmark (%s)", async date => {
    const fetcher = reply("api.frankfurter.dev", [{ date, base: "USD", quote: "INR", rate: 90 }]);
    expect(await publicMidMarketRate("USD", "INR", fetcher, now)).toBeNull();
  });

  it("rejects a response from ExchangeRate-API for a different base currency", async () => {
    const fetcher = reply("open.er-api.com", { result: "success", base_code: "GBP", time_last_update_utc: now.toUTCString(), rates: { INR: 80 } });
    expect(await publicMidMarketRate("USD", "INR", fetcher, now)).toBeNull();
  });
});
