import { afterEach, describe, expect, it, vi } from "vitest";
import { bankExchangeRates, wireQuotes } from "./bank-tt";
import { parseTTData } from "./bank-tt-data";
import { iobSource, loadIobSheet, parseIobSheet } from "./iob-rates";

const day = "2026-12-11";
const now = Date.parse(day + "T05:22:00Z");
const row = (...cells: string[]) => "<tr>" + cells.map(cell => "<td>" + cell + "</td>").join("") + "</tr>";
const dollar = row("1", "USD", "60", "62", "45", "66");
const html = "INDIAN OVERSEAS BANK, TREASURY, CENTRAL OFFICE CARD RATES - 11.12.2026 updated at 10.52 AM<table>" +
  row("Unit", "Currency", "TT&nbsp;Buy", "TT Sell", "Bill Buy", "Bill Sell") +
  dollar + row("100", "JPY", "40", "44", "36", "50") + row("100", "LKR", "20", "21", "18", "22") + "</table>";
const sheet = parseIobSheet(html, now);
const bank = iobSource.label;

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe("Indian Overseas Bank treasury card", () => {
  it("uses TT columns, normalizes 100 yen and leaves out information-only rates", () => {
    expect(sheet).toEqual({
      USD: { date: day, time: "10:52 AM", rate: 60, sellingRate: 62, source: iobSource },
      JPY: { date: day, time: "10:52 AM", rate: 0.4, sellingRate: 0.44, source: iobSource },
    });
  });

  it("requires a real publication timestamp in India, no older than 72 hours", () => {
    expect(parseIobSheet(html, now - 1)).toEqual({});
    expect(parseIobSheet(html, now + 72 * 3600000 + 1)).toEqual({});
    for (const change of ["31.11.2026", "11.12.2027", "undated"])
      expect(parseIobSheet(html.replace("11.12.2026", change), now)).toEqual({});
    expect(parseIobSheet(html.replace("10.52 AM", "12:01 PM"), now)).toEqual({});
    expect(parseIobSheet(html.replace("10.52 AM", "12:01 AM"), now).USD?.time).toBe("12:01 AM");
  });

  it("rejects altered columns, ignored markup, duplicates, crossed rates and incorrect units", () => {
    expect(parseIobSheet(html.replace("TT Sell", "TT Buy"), now)).toEqual({});
    expect(parseIobSheet("<script>" + html + "</script>", now)).toEqual({});
    expect(parseIobSheet(html.replace(dollar, dollar + dollar), now)).toEqual({});
    expect(parseIobSheet(html.replace(">62<", ">59<"), now).USD).toBeUndefined();
    expect(parseIobSheet(html.replace(">100<", ">1<"), now).JPY).toBeUndefined();
  });

  it("keeps history and uses the most recent time for each bank before comparing dates", () => {
    const prior = { date: "2026-12-10", ttbuy: 56 };
    const latest = { date: day, ttbuy: 58, publishedAt: "10:00 AM" };
    const merged = parseTTData({ USD: { [bank]: [prior, latest], "Axis Bank": [prior], "HDFC Bank": [latest] } }, null, day, sheet);
    expect(merged.USD.find(item => item.name === bank)?.history).toMatchObject([{ rate: 56 }, { rate: 60 }]);
    expect(bankExchangeRates(merged.USD, day, "buy").map(item => item.rate)).toEqual([60, 58]);
    expect(bankExchangeRates(merged.USD, day, "sell")).toMatchObject([{ name: bank, rate: 62, source: iobSource }]);
    expect(bankExchangeRates(merged.USD, "2026-12-15", "sell")).toEqual([]);
    expect(bankExchangeRates(merged.USD, "2026-12-09", "buy")).toEqual([]);
    const later = { ...latest, ttbuy: 61, publishedAt: "01:00 PM" };
    const updated = parseTTData({ USD: { [bank]: [later, latest] } }, null, day, sheet);
    expect(updated.USD[0]?.latest.rate).toBe(61);
    expect(bankExchangeRates(updated.USD, day, "sell")).toEqual([]);
  });

  it("never fills missing fees or promises a payout from the bank card", () => {
    const data = parseTTData(null, null, day, sheet);
    expect(wireQuotes(data.JPY, 100, {}, day)).toMatchObject([{
      source: iobSource, feeAmount: null, recipientAmount: null, costComplete: false, bank: { gross: 40, net: null },
    }]);
  });

  it("coalesces fetches and retries briefly after failure without exposing an expired card", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(now);
    const fetcher = vi.fn()
      .mockRejectedValueOnce(new Error("unavailable"))
      .mockImplementation(() => Promise.resolve(new Response(html, { headers: { "content-type": "text/html" } })));
    vi.stubGlobal("fetch", fetcher);
    expect(await Promise.all([loadIobSheet(), loadIobSheet()])).toEqual([{}, {}]);
    expect(fetcher).toHaveBeenCalledTimes(1);
    vi.setSystemTime(now + 60001);
    expect(await loadIobSheet()).toEqual(sheet);
    expect(await loadIobSheet()).toEqual(sheet);
    expect(fetcher).toHaveBeenCalledTimes(2);
    vi.setSystemTime(now + 73 * 3600000);
    expect(await loadIobSheet()).toEqual({});
  });
});
