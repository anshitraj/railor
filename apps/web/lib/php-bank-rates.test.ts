import { afterEach, describe, expect, it, vi } from "vitest";
import { GET } from "../app/api/prices/bank-rates/route";
import { parseBpiSheet, parseMaybankSheet } from "./php-bank-rates";

const now = Date.parse("2026-06-02T04:12:00Z");
const row = (...cells: string[]) => "<tr>" + cells.map(s => "<td>" + s + "</td>").join("") + "</tr>";
const pound = row("(GBP) British Pound", "51", "54");
const bpi = "As of 12:12 PM, June 2, 2026<table>" +
  row("Currency", "Bank&#39;s Buying Rate (in PHP)", "Bank's Selling Rate (in PHP)") +
  pound + row("(CNY) Yuan*", "1", "1.1") + row("(JPY) Yen", "0.20", "0.21") + "</table>";
const maybank = "Forex Rates as of 06/02/2026 Indicative rates only USD Exchange Rate<table>" +
  row("Currency", "Buying", "Selling") + row("USD", "37", "38") + "</table>" +
  "Third Currencies Exchange Rate<table>" +
  row("Currency", "Buying (PHP)", "Buying (USD)", "Selling (PHP)", "Selling (USD)") +
  row("GBP (POUND)", "50", "1.4", "53", "1.6") + row("SAR (RIYAL)***", "1", "1", "2", "2") +
  row("CNY/RMB (YUAN)", "5", "0.1", "5.1", "0.2") + "</table>";
const api = (query: string) => GET(new Request("https://example.test/api/prices/bank-rates?base=PHP&" + query));

afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });

describe("Philippine bank rates", () => {
  it("honors the Philippine publication time and local date, including midnight", () => {
    expect(parseBpiSheet(bpi, now)).toMatchObject({
      GBP: { date: "2026-06-02", time: "12:12 PM", rate: 51, sellingRate: 54 },
      JPY: { rate: 0.2, sellingRate: 0.21 },
    });
    expect(parseBpiSheet(bpi, now).CNY).toBeUndefined();
    expect(parseBpiSheet(bpi, now - 1)).toEqual({});
    expect(parseBpiSheet(bpi.replace("PM", "AM"), now - 12 * 3600_000).GBP?.time).toBe("12:12 AM");
    expect(parseBpiSheet(bpi.replace("June 2", "April 31"), now)).toEqual({});
    expect(parseMaybankSheet(maybank, Date.parse("2026-06-05T16:00:00Z"))).toEqual({});
    expect(parseMaybankSheet(maybank, Date.parse("2026-06-01T15:59:00Z"))).toEqual({});
  });

  it("uses the PHP columns and omits starred, crossed or malformed rates", () => {
    expect(parseMaybankSheet(maybank, now)).toMatchObject({
      USD: { rate: 37, sellingRate: 38 }, GBP: { rate: 50, sellingRate: 53, time: null },
      CNY: { rate: 5, sellingRate: 5.1 },
    });
    expect(parseMaybankSheet(maybank, now).SAR).toBeUndefined();
    expect(parseMaybankSheet(maybank.replace("Selling (PHP)", "Selling (USD)"), now).GBP).toBeUndefined();
    expect(parseMaybankSheet(maybank.replace("GBP (POUND)", "GBP (POUND)***"), now).GBP).toBeUndefined();
    expect(parseBpiSheet(bpi.replace("54", "48"), now).GBP).toBeUndefined();
    expect(parseBpiSheet(bpi.replace("51", "51%"), now).GBP).toBeUndefined();
    expect(parseBpiSheet(bpi + "x".repeat(1_500_000), now)).toEqual({});
    expect(parseBpiSheet(bpi.replace(pound, pound + pound), now)).toEqual({});
  });

  it("only requests relevant sources and never presents the bid as the ask", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(now);
    const fetcher = vi.fn(async (url: string) => new Response(url.includes("bpi.com") ? bpi : maybank,
      { headers: { "content-type": "text/html" } }));
    vi.stubGlobal("fetch", fetcher);
    expect((await api("currency=usd&side=wrong")).status).toBe(400);
    expect((await api("currency=PHP&side=sell")).status).toBe(400);
    expect(await (await api("currency=ZAR&side=sell")).json()).toMatchObject({ rates: [] });
    expect(fetcher).not.toHaveBeenCalled();
    const [buy, sell] = await Promise.all(["buy", "sell"].map(async side =>
      (await api("currency=gbp&side=" + side)).json()));
    expect(buy).toMatchObject({ base: "PHP", currency: "GBP", indicative: true, side: "buy",
      rates: [{ slug: "bpi", rate: 51 }, { slug: "maybank-ph", rate: 50 }] });
    expect(sell).toMatchObject({ side: "sell", rates: [{ slug: "maybank-ph", rate: 53 }, { slug: "bpi", rate: 54 }] });
    expect(fetcher).toHaveBeenCalledTimes(2);
  });
});
