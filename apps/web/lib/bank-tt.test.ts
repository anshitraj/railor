import { describe, expect, it } from "vitest";
import type { PriceRow } from "@railor/core";
import { mergeWirePrices, ttAmount, ttComparison, wireKey, wireQuotes } from "./bank-tt";
import { parseTTData } from "./bank-tt-data";

const today = "2026-12-11";
const bank = "Axis Bank";
const rates = { USD: {
  [bank]: [{ date: today, ttbuy: 91.1234, publishedAt: "09:15 AM" }],
  "HDFC Bank": [{ date: "2026-12-10", ttbuy: 93 }],
  "ICICI Bank": [{ date: today, ttbuy: 94 }],
} };
const schedule = { bank, checked_at: today, source_url: "https://www.axis.bank.in/fees", fee_inr: 295 };
const data = parseTTData(rates, { [bank]: schedule }, today);

describe("TT buying rates", () => {
  it("ranks only the latest sheet with applicable known fees", () => {
    const rows = ttComparison(data.USD, 1000, { "hdfc-bank": "0" });
    expect(rows.filter(r => r.ranked)).toMatchObject([{ name: bank, gross: 91123.4, net: 90828.4 }]);
    expect(rows.find(r => r.name === "ICICI Bank")).toMatchObject({ gross: 94000, net: null });
    expect(data.EUR).toEqual([]);
  });

  it("reranks on a fee override, including an explicit zero", () => {
    expect(ttComparison(data.USD, 100, { "icici-bank": "0" })[0]).toMatchObject({ name: "ICICI Bank", net: 9400, ranked: true });
    expect(ttComparison(data.USD, 100, { "axis-bank": "-30" }).some(r => r.ranked)).toBe(false);
    expect(ttComparison(data.USD, 1, {}).some(r => r.ranked)).toBe(false);
  });

  it("keeps only dated, positive observations and rejects unrelated fee links", () => {
    const result = parseTTData({ GBP: { [bank]: [
      { date: today, ttbuy: 110 }, { date: "2026-02-30", ttbuy: 113 },
      { date: "2027-01-01", ttbuy: 112 }, { date: today, ttbuy: -100 },
    ] } }, { [bank]: { ...schedule, source_url: "https://example.org" } }, today);
    expect(result.GBP).toMatchObject([{ history: [{ rate: 110, time: null }], fee: null, feeSource: null }]);
    expect(parseTTData(null, null, today).USD).toEqual([]);
  });

  it("rejects malformed input without an implicit default", () => {
    expect(["", "-1", "0", "2e3", "1.999", "100000001"].map(ttAmount)).toEqual(Array(6).fill(null));
    expect(ttAmount("1.25")).toBe(1.25);
  });
});

describe("direct bank prices", () => {
  const providers = [91000, 90000].map(recipientAmount => ({ recipientAmount } as PriceRow));
  it("interleaves current credits, keeping old and unpriced wires after providers", () => {
    const wires = wireQuotes(data.USD, 1000, { "hdfc-bank": "0" }, today);
    expect(mergeWirePrices(providers, wires, true).map(r => r.recipientAmount))
      .toEqual([91000, 90828.4, 90000, 94000, 93000]);
    expect(mergeWirePrices(providers, wires, false)).toEqual([...providers, ...wires]);
    expect(wireKey(wires[0]!)).toBe("swift-axis-bank");
    expect(wires[1]!.bank.net).toBeNull();
    expect(wires[2]!.older).toBe(true);
  });

  it("keeps stale rates out of the ranking and recalculates edited fees", () => {
    const wires = wireQuotes(data.USD, 1000, { "axis-bank": "0" }, "2026-12-18");
    expect(wires.every(w => w.older)).toBe(true);
    expect(wires[0]!.recipientAmount).toBe(91123.4);
    expect(mergeWirePrices(providers, wires, true)).toEqual([...providers, ...wires]);
    expect(wireQuotes(data.USD, 0, {}, today)).toEqual([]);
    expect(wireQuotes([], 100, {}, today)).toEqual([]);
  });
});
