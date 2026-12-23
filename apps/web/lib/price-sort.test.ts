import { describe, expect, it } from "vitest";
import type { PriceRow } from "@railor/core";
import { wireQuotes } from "./bank-tt";
import { deliveryMinutes, filterProviderPrices, effectiveCostPct, sortPriceEntries } from "./price-sort";

const make = (slug: string, name: string, quote?: Partial<PriceRow>) => ({
  providerSlug: slug,
  providerName: name,
  quote: quote ? ({ providerSlug: slug, providerName: name, basis: "live_public", partial: true, recipientAmount: null, feeAmount: null, feeCurrency: "USD", rate: null, totalCostPct: null, delivery: null, observedAt: "", source: { label: "test" }, notes: [], ...quote } as PriceRow) : undefined,
});

describe("deliveryMinutes", () => {
  it("parses instant, minutes, hours, and business days into comparable minutes", () => {
    expect(deliveryMinutes("Instant")).toBe(0);
    expect(deliveryMinutes("Within seconds")).toBe(1);
    expect(deliveryMinutes("in 24 minutes")).toBe(24);
    expect(deliveryMinutes("Minutes - 24 hours")).toBe(1440);
    expect(deliveryMinutes("1–2 hours")).toBe(120);
    expect(deliveryMinutes("Same day")).toBe(1440);
    expect(deliveryMinutes("Same day to 2 business days")).toBe(2880);
    expect(deliveryMinutes("12–48 working hours")).toBe(2880);
    expect(deliveryMinutes("Within 6 hours (< ₹5L)")).toBe(360);
    expect(deliveryMinutes("Next working day")).toBe(1440);
    expect(deliveryMinutes("T+0 settlement")).toBe(1440);
    expect(deliveryMinutes("1–2 business days")).toBe(2880);
    expect(deliveryMinutes("2-3 days")).toBe(4320);
    expect(deliveryMinutes(null)).toBe(Number.POSITIVE_INFINITY);
  });
});

describe("sortPriceEntries", () => {
  const wise = make("wise", "Wise", { partial: false, recipientAmount: 91862.71, feeAmount: 11.27, totalCostPct: 1.13, delivery: "in 24 minutes" });
  const ria = make("ria", "Ria Money Transfer", { partial: true, recipientAmount: 93586.93, feeAmount: 0.99, totalCostPct: null, delivery: "Minutes - 24 hours" });
  const sendwave = make("sendwave", "Sendwave", { partial: true, recipientAmount: 92400.0, feeAmount: 0, totalCostPct: null, delivery: "Instant" });
  const unpriced = make("xe", "Xe");

  it("keeps Ria's live bank-to-bank quote at its earned rank instead of demoting it as manual cash", () => {
    const riaBank = make("ria", "Ria Money Transfer", {
      basis: "live_public",
      partial: false,
      recipientAmount: 93586.93,
      feeAmount: 0.99,
      product: { id: "ria:us-bank", label: "Ria · bank transfer to bank deposit" },
      paymentMethods: ["local_bank", "transfer_service"],
    });
    const out = sortPriceEntries([wise, riaBank, sendwave, unpriced], { sort: "cheapest", amount: 1000, referenceRate: 92.91 });
    expect(out.map((e) => e.providerSlug)).toEqual(["ria", "sendwave", "wise", "xe"]);
  });

  it("ranks the genuine highest-payout provider first under cheapest (never pinning Wise), with cash-paid Ria demoted", () => {
    const out = sortPriceEntries([wise, ria, sendwave, unpriced], { sort: "cheapest", amount: 1000, referenceRate: 92.91 });
    expect(out.map((e) => e.providerSlug)).toEqual(["sendwave", "wise", "ria", "xe"]);
  });

  it("ranks fastest arrival first under fastest, breaking ties by payout", () => {
    const out = sortPriceEntries([wise, ria, sendwave, unpriced], { sort: "fastest", amount: 1000, referenceRate: 92.91 });
    expect(out.map((e) => e.providerSlug)).toEqual(["sendwave", "wise", "ria", "xe"]);
  });

  it("ranks lowest upfront fee first under lowest_fee, breaking ties by payout", () => {
    const out = sortPriceEntries([wise, ria, sendwave, unpriced], { sort: "lowest_fee", amount: 1000, referenceRate: 92.91 });
    expect(out.map((e) => e.providerSlug)).toEqual(["sendwave", "ria", "wise", "xe"]);
  });

  it("compares stated fees in the sending currency and never treats missing spreads as zero", () => {
    const receiverFee = make("fee-in-inr", "Receiver fee", { recipientAmount: 89900, feeAmount: 90, feeCurrency: "INR" });
    const spread = make("unpriced", "Unpriced FX", { recipientAmount: 91000, feeAmount: 0, basis: "published" });
    const missing = make("missing", "Missing", { recipientAmount: 90500 });
    const out = sortPriceEntries([spread, wise, sendwave, receiverFee, missing], {
      sort: "lowest_fee", amount: 1000, from: "USD", to: "INR", referenceRate: 90,
    });
    expect(out.map(e => e.providerSlug)).toEqual(["sendwave", "fee-in-inr", "wise", "missing", "unpriced"]);
  });

  it("ranks by the longest published time, with vague ETAs last", () => {
    const quotes = ["by Monday", "Minutes to 3 business days", "1–2 hours", "Seconds to minutes"];
    const entries = quotes.map((delivery, i) => make(String(i), String(i), { delivery, recipientAmount: 900 }));
    const out = sortPriceEntries(entries, { sort: "fastest", amount: 1000 });
    expect(out.map(e => e.providerSlug)).toEqual(["3", "2", "1", "0"]);
  });

  it("computes effectiveCostPct even for partial live_public quotes with null totalCostPct", () => {
    expect(effectiveCostPct(ria.quote, 1000, 92.91)).toBeLessThan(0);
    expect(effectiveCostPct(wise.quote, 1000, 92.91)).toBeCloseTo(1.13, 2);
  });

  it("never lets a partial published reference schedule at mid-market outrank live quotes", () => {
    const partialRef = make("currencies-direct", "Currencies Direct", {
      basis: "published",
      partial: true,
      recipientAmount: 92910.0,
      feeAmount: 0,
      delivery: "Seconds to 3 working days",
    });
    const out = sortPriceEntries([partialRef, wise, sendwave], { sort: "cheapest", amount: 1000, referenceRate: 92.91 });
    expect(out.map((e) => e.providerSlug)).toEqual(["sendwave", "wise", "currencies-direct"]);
    const fast = sortPriceEntries([partialRef, wise, sendwave], { sort: "fastest", amount: 1000, referenceRate: 92.91 });
    expect(fast.map((e) => e.providerSlug)).toEqual(["sendwave", "wise", "currencies-direct"]);
  });

  it("ranks fee-included live quotes ahead of rate-only quotes with null feeAmount under cheapest", () => {
    const rateOnly = make("taptap-send", "Taptap Send", {
      basis: "live_public",
      partial: true,
      recipientAmount: 916.0,
      feeAmount: null,
      delivery: null,
    });
    const feeIncluded = make("wise", "Wise", {
      basis: "live_public",
      partial: false,
      recipientAmount: 915.1,
      feeAmount: 5.21,
      delivery: "in 24 minutes",
    });
    const partialRef = make("currencies-direct", "Currencies Direct", {
      basis: "published",
      partial: true,
      recipientAmount: 923.57,
      feeAmount: 0,
      delivery: "Seconds to 3 working days",
    });
    const out = sortPriceEntries([partialRef, rateOnly, feeIncluded], { sort: "cheapest", amount: 1000, referenceRate: 0.9236 });
    expect(out.map((e) => e.providerSlug)).toEqual(["wise", "taptap-send", "currencies-direct"]);
  });

  it("ranks complete transfer quotes ahead of FX-converter-only Revolut references under cheapest", () => {
    const revolutFx = make("revolut", "Revolut · Japan Standard", {
      basis: "live_public",
      partial: true,
      recipientAmount: 22.54,
      feeAmount: 10,
      feeCurrency: "JPY",
    });
    const wiseTransfer = make("wise", "Wise", {
      basis: "live_public",
      partial: false,
      recipientAmount: 22.10,
      feeAmount: 35,
      feeCurrency: "JPY",
    });
    const out = sortPriceEntries([revolutFx, wiseTransfer], { sort: "cheapest", amount: 1000, referenceRate: 0.02286 });
    expect(out.map((e) => e.providerSlug)).toEqual(["wise", "revolut"]);
  });

  it("breaks the tie between a two-day and a 48-hour upper bound by payout", () => {
    const sc = make("standard-chartered", "Standard Chartered", {
      basis: "published",
      partial: true,
      recipientAmount: 228.52,
      feeAmount: 0,
      feeCurrency: "INR",
      delivery: "Same day to 2 business days",
    });
    const etm = make("extravelmoney", "ExTravelMoney", {
      basis: "published",
      partial: true,
      recipientAmount: 93.69,
      feeAmount: 590,
      feeCurrency: "INR",
      delivery: "12–48 working hours",
    });
    const out = sortPriceEntries([etm, sc], { sort: "fastest", amount: 1000, referenceRate: 0.228518 });
    expect(out.map((e) => e.providerSlug)).toEqual(["standard-chartered", "extravelmoney"]);
  });

  it("keeps a partial schedule out of first place on payout but respects its stated delivery speed", () => {
    const partial = make("atlantic-money", "Atlantic Money", {
      basis: "published",
      partial: true,
      recipientAmount: 950.0,
      feeAmount: 3,
      delivery: "Instant",
    });
    const live = make("wise", "Wise", {
      basis: "live_public",
      partial: false,
      recipientAmount: 912.0,
      feeAmount: 5,
      delivery: "2 hours",
    });
    expect(sortPriceEntries([partial, live], { sort: "cheapest", amount: 1000, referenceRate: 0.92 }).map((e) => e.providerSlug)).toEqual(["wise", "atlantic-money"]);
    expect(sortPriceEntries([partial, live], { sort: "fastest", amount: 1000, referenceRate: 0.92 }).map((e) => e.providerSlug)).toEqual(["atlantic-money", "wise"]);
  });
});

describe("provider list controls", () => {
  const provider = (slug: string, payout: number, fee: number, delivery: string, basis: PriceRow["basis"]) =>
    make(slug, slug, { recipientAmount: payout, feeAmount: fee, delivery, basis, partial: false }).quote!;
  const rows = [
    provider("red", 91000, 8, "Minutes to 3 days", "exact"),
    provider("sea-star", 90800, 6, "1–2 hours", "published"),
    provider("green", 90100, 3, "1 day", "live_public"),
    { ...provider("grey", 94000, 0, "by Monday", "published"), partial: true },
  ];
  const date = "2026-01-01";
  const banks = wireQuotes([["mint", 90, 90], ["gold", 91, 450]].map(([name, rate, fee]) => ({
    name: String(name), slug: String(name), fee: Number(fee), latest: { rate: Number(rate), date, time: null },
    history: [], checked: null, feeSource: null,
  })), 1000, {}, date);
  function list(sort: "cheapest" | "fastest" | "lowest_fee" | "recommended", basis = "all", query = "") {
    return filterProviderPrices(rows, banks, {
      best: rows[0]!, query, sort, basis, amount: 1000, from: "USD", to: "INR", referenceRate: 90,
      comparable: row => !row.partial, deliveryFor: row => row.delivery,
    }).map(row => row.providerSlug);
  }

  it("keeps bank rates separate from ranked transfer prices for every sort", () => {
    expect(list("cheapest")).toEqual(["red", "sea-star", "green", "grey", "gold", "mint"]);
    expect(list("lowest_fee")).toEqual(["green", "sea-star", "red", "grey", "gold", "mint"]);
    expect(list("fastest").slice(0, 3)).toEqual(["sea-star", "green", "red"]);
    expect(list("lowest_fee", "banks")).toEqual(["gold", "mint"]);
    expect(list("cheapest", "banks")).toEqual(["gold", "mint"]);
  });

  it("applies search and source together, even in Standard order", () => {
    expect(list("recommended", "published")).toEqual(["sea-star", "grey"]);
    expect(list("recommended", "banks")).toEqual(["gold", "mint"]);
    expect(list("fastest", "live")).toEqual(["green", "red"]);
    expect(list("cheapest", "references")).toEqual(["grey"]);
    expect(list("cheapest", "offers")).toEqual([]);
    expect(list("lowest_fee", "providers", " SEA star ")).toEqual(["sea-star"]);
    expect(list("cheapest", "published", "green")).toEqual([]);
    expect(list("recommended", "all", "mint")).toEqual(["mint"]);
  });

});
