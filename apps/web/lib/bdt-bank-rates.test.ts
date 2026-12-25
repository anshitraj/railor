import { afterEach, describe, expect, it, vi } from "vitest";
import { GET } from "../app/api/prices/bank-rates/route";
import { parseBankAsia, parseEasternBank } from "./bdt-bank-rates";

const now = Date.parse("2026-06-02T06:00:00Z");
const tr = (...cells: string[]) => "<tr>" + cells.map(cell => "<td>" + cell + "</td>").join("") + "</tr>";
const eastern = "<table>" + tr("Currency", "T.T Clean Buying", "B.C Selling") + tr("USD", "51.25", "60") +
  tr("GBP", "60", "61") + tr("All Card Related Payment: USD 1 = 71") + tr("As on 02 June, 2026") + "</table>";
const asia = "Effective from: 02-Jun-2026 <div>Cash Transaction Rate</div><table>" +
  tr("Currency", "Buying from customer", "Selling to customer") + tr("USD", "38", "39") + "</table>" +
  "<h4>Commercial Rate</h4><table>" + tr("SL.", "Currency", "TT/OD Selling", "TT Clean") +
  tr("1", "USD", "53", "51") + tr("2", "EUR", "64", "61") + "</table>";
const get = (q: string) => GET(new Request("https://example.test/api/prices/bank-rates?" + q));

afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });

describe("Bangladeshi commercial wire rates", () => {
  it("reads TT clean only, ignoring the collection and card columns", () => {
    const sheet = parseEasternBank(eastern, now);
    expect(sheet.USD).toMatchObject({ rate: 51.25, date: "2026-06-02" });
    expect(sheet.USD?.sellingRate).toBeUndefined();
    expect(sheet.GBP?.rate).toBe(60);
    expect(parseEasternBank(eastern.replace("Clean Buying", "Cash Buying"), now)).toEqual({});
    expect(parseEasternBank(eastern.replace("GBP", "USD"), now)).toEqual({});
    expect(parseEasternBank(eastern.replace("51.25", "51*"), now)).toEqual({});
    expect(parseEasternBank(eastern + eastern, now)).toEqual({});
  });

  it("uses Bank Asia commercial columns in their declared order and rejects reversed or ambiguous values", () => {
    expect(parseBankAsia(asia, now).USD).toMatchObject({ date: "2026-06-02", sellingRate: 53, rate: 51 });
    expect(parseBankAsia(asia.replace("Commercial Rate", "Cash Rate"), now)).toEqual({});
    expect(parseBankAsia(asia.replace("53", "50"), now)).toEqual({});
    expect(parseBankAsia(asia.replace("TT/OD Selling", "Cash Selling"), now)).toEqual({});
    expect(parseBankAsia(asia.replace("EUR", "USD"), now)).toEqual({});
    expect(parseBankAsia("<script>" + asia + "</script>", now)).toEqual({});
  });

  it("validates dates using the Dhaka calendar", () => {
    expect(parseBankAsia(asia, Date.parse("2026-06-01T17:59:59Z"))).toEqual({});
    expect(parseBankAsia(asia, Date.parse("2026-06-01T18:00:00Z")).USD).toBeDefined();
    expect(parseEasternBank(eastern, Date.parse("2026-06-05T18:00:00Z"))).toEqual({});
    expect(parseEasternBank(eastern.replace("02 June", "31 April"), Date.parse("2026-05-01"))).toEqual({});
    expect(parseBankAsia(asia.replace("02-Jun", "31-Apr"), Date.parse("2026-05-01"))).toEqual({});
  });

  it("validates the base and never fills an outward quote from a buying rate", async () => {
    vi.useFakeTimers({ now });
    const request = vi.fn(async (url: string) => new Response(url.includes("ebl.com.bd") ? eastern : asia, {
      headers: { "Content-Type": "text/html" },
    }));
    vi.stubGlobal("fetch", request);
    for (const q of ["currency=USD&side=buy", "base=BDT&currency=BDT&side=buy", "base=XXX&currency=EUR&side=buy"]) {
      expect((await get(q)).status).toBe(400);
    }
    expect((await (await get("base=BDT&currency=JPY&side=buy")).json()).rates).toEqual([]);
    expect(request).not.toHaveBeenCalled();
    const buy = await (await get("base=bdt&currency=usd&side=buy")).json();
    expect(buy).toMatchObject({ base: "BDT", currency: "USD", indicative: true,
      rates: [{ slug: "eastern-bank", rate: 51.25 }, { slug: "bank-asia", rate: 51 }] });
    const sell = await (await get("base=BDT&currency=USD&side=sell")).json();
    expect(sell.rates).toMatchObject([{ slug: "bank-asia", rate: 53 }]);
    expect(request).toHaveBeenCalledTimes(2);
  });
});
