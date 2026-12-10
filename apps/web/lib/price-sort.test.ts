import { describe, expect, it } from "vitest";
import type { PriceRow } from "@railor/core";
import { deliveryMinutes, effectiveCostPct, sortPriceEntries } from "./price-sort";

const make = (slug: string, name: string, quote?: Partial<PriceRow>) => ({
  providerSlug: slug,
  providerName: name,
  quote: quote ? ({ providerSlug: slug, providerName: name, basis: "live_public", partial: true, recipientAmount: null, feeAmount: null, feeCurrency: "USD", rate: null, totalCostPct: null, delivery: null, observedAt: "", source: { label: "test" }, notes: [], ...quote } as PriceRow) : undefined,
});

describe("deliveryMinutes", () => {
  it("parses instant, minutes, hours, and business days into comparable minutes", () => {
    expect(deliveryMinutes("Instant")).toBe(1);
    expect(deliveryMinutes("Within seconds")).toBe(1);
    expect(deliveryMinutes("in 24 minutes")).toBe(24);
    expect(deliveryMinutes("Minutes - 24 hours")).toBe(10);
    expect(deliveryMinutes("1–2 hours")).toBe(60);
    expect(deliveryMinutes("Same day")).toBe(360);
    expect(deliveryMinutes("Same day to 2 business days")).toBe(360);
    expect(deliveryMinutes("12–48 working hours")).toBe(720);
    expect(deliveryMinutes("Within 6 hours (< ₹5L)")).toBe(360);
    expect(deliveryMinutes("Next working day")).toBe(1440);
    expect(deliveryMinutes("T+0 settlement")).toBe(360);
    expect(deliveryMinutes("1–2 business days")).toBe(1440);
    expect(deliveryMinutes("2-3 days")).toBe(2880);
    expect(deliveryMinutes(null)).toBe(Number.POSITIVE_INFINITY);
  });
});

describe("sortPriceEntries", () => {
  const wise = make("wise", "Wise", { partial: false, recipientAmount: 91862.71, feeAmount: 11.27, totalCostPct: 1.13, delivery: "in 24 minutes" });
  const ria = make("ria", "Ria Money Transfer", { partial: true, recipientAmount: 93586.93, feeAmount: 0.99, totalCostPct: null, delivery: "Minutes - 24 hours" });
  const sendwave = make("sendwave", "Sendwave", { partial: true, recipientAmount: 92400.0, feeAmount: 0, totalCostPct: null, delivery: "Instant" });
  const unpriced = make("xe", "Xe");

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
    expect(out.map((e) => e.providerSlug)).toEqual(["sendwave", "wise", "ria", "xe"]);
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

  it("ranks Standard Chartered (Same day to 2 business days) faster than ExTravelMoney (12–48 working hours)", () => {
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

  it("never lets a partial published schedule outrank a live quote under cheapest or fastest", () => {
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
    expect(sortPriceEntries([partial, live], { sort: "fastest", amount: 1000, referenceRate: 0.92 }).map((e) => e.providerSlug)).toEqual(["wise", "atlantic-money"]);
  });
});
