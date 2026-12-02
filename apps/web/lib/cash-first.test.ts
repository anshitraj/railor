import { describe, expect, it } from "vitest";
import type { PriceRow } from "@railor/core";
import { cashNeededInfo, demoteCashFirst, isCashFirstProvider } from "./price-display";
import { sortPriceEntries } from "./price-sort";

const entry = (providerSlug: string, recipientAmount: number | null) => ({
  providerSlug, providerName: providerSlug, quote: { recipientAmount, feeAmount: 1, delivery: null, basis: "live_public", partial: false } as unknown as PriceRow,
});

describe("cash-first providers", () => {
  it("tags Ria as needing manual cash and nobody else", () => {
    expect(isCashFirstProvider("ria")).toBe(true);
    expect(cashNeededInfo("ria")).toMatchObject({ badge: "Cash", title: expect.stringContaining("manual cash") });
    expect(cashNeededInfo("wise")).toBeNull();
  });

  it("moves Ria from the top to fourth place, keeping the order of the rest", () => {
    const rows = ["ria", "a", "b", "c", "d", "e"].map((slug) => ({ providerSlug: slug }));
    expect(demoteCashFirst(rows).map((row) => row.providerSlug)).toEqual(["a", "b", "c", "ria", "d", "e"]);
  });

  it("leaves Ria where it is when it is already fourth or lower, and clamps on short lists", () => {
    const low = ["a", "b", "c", "d", "ria"].map((slug) => ({ providerSlug: slug }));
    expect(demoteCashFirst(low).map((row) => row.providerSlug)).toEqual(["a", "b", "c", "d", "ria"]);
    const short = ["ria", "a"].map((slug) => ({ providerSlug: slug }));
    expect(demoteCashFirst(short).map((row) => row.providerSlug)).toEqual(["a", "ria"]);
  });

  it("keeps unpriced rows last when demoting", () => {
    const rows = [entry("ria", 100), entry("a", 90), entry("none", null)];
    expect(demoteCashFirst(rows, (row) => row.quote.recipientAmount != null).map((row) => row.providerSlug)).toEqual(["a", "ria", "none"]);
  });

  it("never puts Ria first in the cheapest list, even when it pays out the most", () => {
    const sorted = sortPriceEntries([entry("ria", 100), entry("a", 99), entry("b", 98), entry("c", 97), entry("d", 96)], { sort: "cheapest", amount: 1000 });
    expect(sorted.map((row) => row.providerSlug)).toEqual(["a", "b", "c", "ria", "d"]);
  });
});
