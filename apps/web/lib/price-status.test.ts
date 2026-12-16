import { describe, expect, it } from "vitest";
import type { PriceRow } from "@railor/core";
import { priceCollectedLabel, priceStatus } from "./price-display";
import { providerLink } from "./provider-sites";

const row = (over: Partial<PriceRow>): PriceRow => ({
  providerSlug: "wise", providerName: "Wise", basis: "live_public", recipientAmount: 92_000, feeAmount: 5, feeCurrency: "USD", rate: 92.5,
  totalCostPct: 0.5, partial: false, costComplete: true, delivery: null, observedAt: "2026-11-25T18:05:00Z", source: { label: "wise.com", url: "https://wise.com" }, notes: [], ...over,
});

describe("priceStatus", () => {
  it("calls a complete live price comparable", () => {
    expect(priceStatus(row({}))).toMatchObject({ kind: "comparable", label: "Comparable price" });
  });
  it("marks first-transfer offers", () => {
    expect(priceStatus(row({ publicOffer: { kind: "first_transfer", fundingMethod: "bank transfer", payoutMethod: "bank deposit", displayUntil: "2026-11-26T00:00:00Z" } }))).toMatchObject({ kind: "offer" });
  });
  it("asks to confirm estimates, partial prices and missing inputs, and says why", () => {
    expect(priceStatus(row({ basis: "market_estimate" }))).toMatchObject({ kind: "confirm", reason: expect.stringContaining("estimate") });
    expect(priceStatus(row({ partial: true, missing: ["Route availability"] }))).toMatchObject({ kind: "confirm", reason: "Route availability" });
    expect(priceStatus(row({ costComplete: false }))).toMatchObject({ kind: "confirm" });
  });
  it("says when the price was collected, or that the schedule is from a date", () => {
    expect(priceCollectedLabel(row({}))).toBe("Collected 25 Nov, 18:05 UTC");
    expect(priceCollectedLabel(row({ basis: "published", observedAt: "2026-11-03T00:00:00Z" }))).toBe("Fee schedule from 3 Nov");
    expect(priceCollectedLabel(row({ observedAt: "" }))).toBe("Time not given by source");
  });
});

describe("providerLink", () => {
  it("opens Wise with the pair and amount, Remitly and Xoom on the US-India route, others at home", () => {
    expect(providerLink("wise", { from: "USD", to: "INR", amount: 1000 })).toEqual({ href: "https://wise.com/gb/currency-converter/usd-to-inr-rate?amount=1000", carries: "amount" });
    expect(providerLink("market:remitly", { from: "USD", to: "INR", amount: 1000 })).toMatchObject({ carries: "corridor" });
    expect(providerLink("remitly", { from: "GBP", to: "INR", amount: 1000 })).toEqual({ href: "https://www.remitly.com", carries: "home" });
    expect(providerLink("unknown-provider", { from: "USD", to: "INR", amount: 1 })).toBeNull();
  });
});

describe("priceFreshness", () => {
  const at = Date.parse("2026-11-30T16:20:00Z");
  it("reads like a live feed for recent prices", async () => {
    const { priceFreshness } = await import("./price-display");
    expect(priceFreshness({ observedAt: "2026-11-30T16:16:00Z", basis: "live_public" }, at).text).toBe("Live · 4 min ago");
    expect(priceFreshness({ observedAt: "2026-11-30T13:20:00Z", basis: "live_public" }, at).text).toBe("Updated 3 h ago");
    expect(priceFreshness({ observedAt: "2026-11-28T10:00:00Z", basis: "live_public" }, at).text).toBe("Updated 28 Nov");
    expect(priceFreshness({ observedAt: "2026-11-28T10:00:00Z", basis: "published" }, at).text).toBe("Fee schedule · 28 Nov");
    expect(priceFreshness({ observedAt: "", basis: "live_public" }, at).tone).toBe("unknown");
  });
});

describe("approxDelivery", () => {
  it("drops 'business' and marks the time as approximate", async () => {
    const { approxDelivery } = await import("./price-display");
    expect(approxDelivery("Minutes to 1 business day")).toBe("≈ Minutes to 1 day");
    expect(approxDelivery("Minutes (card/cash) to 1–4 business days")).toBe("≈ Minutes (card/cash) to 1–4 days");
    expect(approxDelivery("Seconds to minutes")).toBe("≈ Seconds to minutes");
    expect(approxDelivery("Instant")).toBe("Instant");
    expect(approxDelivery("≈ 2 working days")).toBe("≈ 2 days");
  });
});

describe("shortApproxDelivery", () => {
  it("condenses delivery ranges into a crisp single-line approximate time", async () => {
    const { shortApproxDelivery } = await import("./price-display");
    expect(shortApproxDelivery("Minutes (Express) to 3–5 days")).toBe("~15 min (approx)");
    expect(shortApproxDelivery("Seconds to minutes")).toBe("~2 min (approx)");
    expect(shortApproxDelivery("Immediate to 2 days")).toBe("~2 hrs (approx)");
    expect(shortApproxDelivery("Instant")).toBe("~1 min (approx)");
    expect(shortApproxDelivery("1–3 business days")).toBe("~2 days (approx)");
    expect(shortApproxDelivery("Within 20 minutes")).toBe("~20 min (approx)");
    expect(shortApproxDelivery("by Monday")).toBe("by Monday (approx)");
  });
});

describe("priceStatus live public completeness", () => {
  it("treats complete live public calculators as comparable outside India while keeping FX-only and rate-only feeds as Confirm at provider", () => {
    expect(priceStatus(row({
      providerSlug: "western-union", providerName: "Western Union", basis: "live_public",
      recipientAmount: 19_620, feeAmount: 0, rate: 19.62, partial: true, costComplete: false,
      missing: ["Confirm your chosen funding method, taxes and delivery speed at checkout."],
    }))).toMatchObject({ kind: "comparable", label: "Comparable price" });
    expect(priceStatus(row({
      providerSlug: "wise", partial: true, costComplete: true, missing: [],
      profileAssessment: {
        status: "unconfirmed", reasons: ["No verified rules"], verification: [], fees: "", limits: "",
        corridors: "", settlement: [], documents: [], purpose: "", priceApplicable: false, sources: [], reviewedAt: null,
      },
    }))).toMatchObject({ kind: "comparable", label: "Comparable price" });
    expect(priceStatus(row({
      providerSlug: "revolut", providerName: "Revolut", basis: "live_public",
      recipientAmount: 19_800, feeAmount: 0, rate: 19.8, partial: true, costComplete: false,
      missing: ["Revolut outbound transfer fee, plan allowance and payout rail charges"],
    }))).toMatchObject({ kind: "confirm", label: "Confirm at provider" });
    expect(priceStatus(row({
      providerSlug: "pangea", providerName: "Pangea Money Transfer", basis: "live_public",
      recipientAmount: 19_620, feeAmount: null, rate: 19.62, partial: true, costComplete: false,
      missing: ["Pangea transfer fee"],
    }))).toMatchObject({ kind: "confirm", label: "Confirm at provider" });
  });
});
