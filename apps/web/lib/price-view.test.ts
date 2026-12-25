import { describe, expect, it } from "vitest";
import type { PriceCheckResult, PriceRow } from "@railor/core";
import { deliveryMinutes } from "./price-sort";
import { comparisonView, currentReference, nextPriceExpiry } from "./price-view";

describe("price expiry scheduling", () => {
  it("expires benchmarks even when no provider returned a quote", () => {
    const reference = { source: "Example", rate: 2, observedAt: new Date(10).toISOString() };
    const result = { rows: [], reference } as unknown as PriceCheckResult;
    expect(nextPriceExpiry(result, 12)).toBe(7_200_010);
    expect(currentReference(reference, 9)).toBeNull();
    expect(currentReference(reference, 12)).toEqual(reference);
    expect(currentReference(reference, 7_200_010)).toBeNull();
    expect(currentReference({ ...reference, rate: NaN }, 12)).toBeNull();
    expect(currentReference({ ...reference, source: "Daily reference from Test" }, 86_400_010)).toBeNull();
  });
  it("wakes for each upcoming offer, quote and comparison boundary", () => {
    const at = (ms: number) => new Date(ms).toISOString();
    const result = { rows: [
      { expiresAt: at(200), publicOffer: { displayUntil: at(100) } },
      { publicComparison: { freshUntil: at(300) } },
      { expiresAt: "invalid" },
    ] } as PriceCheckResult;
    expect(nextPriceExpiry(result, 50)).toBe(100);
    expect(nextPriceExpiry(result, 100)).toBe(200);
    expect(nextPriceExpiry(result, 200)).toBe(300);
    expect(nextPriceExpiry(result, 300)).toBe(Infinity);
    expect(nextPriceExpiry(null, 0)).toBe(Infinity);
  });
  it("wakes at public quote and FX deadlines even with no explicit provider expiry", () => {
    const observedAt = new Date(0).toISOString();
    const result = { rows: [{ basis: "live_public", observedAt }, { basis: "published", observedAt, rateSource: { observedAt } }] } as PriceCheckResult;
    expect(nextPriceExpiry(result, 0)).toBe(7_200_000);
    expect(nextPriceExpiry(result, 7_200_000)).toBe(86_400_000);
    expect(nextPriceExpiry(result, 86_400_000)).toBe(Infinity);
  });
});


it("uses complete payouts for the calculator and excludes empty reference schedules", () => {
  const row = { providerSlug: "world-remit", basis: "live_public", rate: 92, feeAmount: 0, recipientAmount: 92000, observedAt: new Date().toISOString() } as PriceRow;
  const partial = { ...row, partial: true, missing: ["Transfer fee"], recipientAmount: 92600 };
  const placeholder = { ...partial, basis: "published", recipientAmount: 92720 } as PriceRow;
  const earlierReference = { ...placeholder, rate: 92.4132, recipientAmount: 92413.2 };
  const result = { input: { amount: 1000 }, reference: { rate: 92.72 },
    rows: [placeholder, earlierReference, partial, { ...row, recipientAmount: 91000 }, row] } as PriceCheckResult;
  const { best, quotes } = comparisonView(result, Date.now());
  expect(best).toBe(row);
  expect(quotes).toContain(partial);
  expect(quotes).not.toContain(placeholder);
  expect(quotes).not.toContain(earlierReference);
  expect(comparisonView({ ...result, rows: [partial] }, Date.now()).best).toBeNull();
});

it("compares a complete public price without implying the sender is approved", () => {
  const now = Date.parse("2026-10-01T14:00:00Z");
  const quote = {
    providerSlug: "wise", providerName: "Sample", basis: "live_public", observedAt: new Date(now).toISOString(),
    recipientAmount: 940, rate: 0.94, feeAmount: 0, partial: false, costComplete: true, shortfall: null,
    profileAssessment: { status: "unconfirmed", priceApplicable: true },
  } as PriceRow;
  const unavailable = { ...quote, recipientAmount: 990, profileAssessment: { status: "not_supported" } } as PriceRow;
  const otherProfile = { ...quote, recipientAmount: 988, profileAssessment: { status: "unconfirmed", priceApplicable: false } } as PriceRow;
  const wrongSender = { ...quote, recipientAmount: 985, senderCountry: "GB" };
  const conflict = { ...quote, recipientAmount: 982, webChecks: [{ state: "contradicted" }] } as PriceRow;
  const expired = { ...quote, recipientAmount: 979, expiresAt: new Date(now).toISOString() };
  const old = { ...quote, recipientAmount: 977, observedAt: new Date(now - 7_200_000).toISOString() };
  const future = { ...quote, recipientAmount: 975, observedAt: new Date(now + 120_000).toISOString() };
  const result = { input: { amount: 1000, context: { direction: "send", country: "US" } },
    rows: [unavailable, wrongSender, otherProfile, conflict, expired, old, future, quote] } as PriceCheckResult;
  const view = comparisonView(result, now);
  expect(view.ranked).toEqual([quote]);
  expect(view.quotes).toEqual([otherProfile, quote]);
  expect(view.best?.shortfall).toBeNull();
  expect(view.best?.profileAssessment?.status).toBe("unconfirmed");
  expect(view.excluded).toEqual([unavailable]);
  expect(view.conflicted).toEqual([conflict]);
  expect(view.mismatched).toEqual([wrongSender]);
  expect(view.stale).toEqual([expired, old, future]);
  expect(comparisonView(result, now + 7_200_000).quotes).not.toContain(quote);
});

it("checks the exact funding option without assigning the receiver’s profile to the payer", () => {
  const observedAt = "2026-10-01T14:00:00Z";
  const scope = { amount: 1000, from: "USD", to: "EUR", profile: "business" } as const;
  const quote = {
    providerSlug: "wise", providerName: "Sample", basis: "live_public", observedAt,
    rate: 0.94, feeAmount: 0, recipientAmount: 940, costComplete: true, partial: false,
    senderCountry: "US", requestedProfile: "business", optionScope: scope,
  } as PriceRow;
  const view = (profile: string, direction = "send", row = quote) => comparisonView({
    input: { amount: 1000, sourceCurrency: "USD", destinationCurrency: "EUR",
      context: { country: direction === "send" ? "US" : "FR", direction, profile } },
    rows: [row],
  } as PriceCheckResult, Date.parse(observedAt));
  expect(view("business").best).toBe(quote);
  expect(view("sole_proprietor").best).toBe(quote);
  expect(view("freelancer").mismatched).toEqual([quote]);
  expect(view("personal").best).toBeNull();
  expect(view("personal", "receive").best).toBe(quote);
  for (const patch of [{ amount: 900 }, { from: "GBP" }, { to: "USD" }]) {
    const wrong = { ...quote, optionScope: { ...scope, ...patch } };
    expect(view("business", "send", wrong).mismatched).toEqual([wrong]);
    expect(view("personal", "receive", wrong).mismatched).toEqual([wrong]);
  }
});

it("keeps legacy partial quotes and negative fee discounts out of the regular comparison", () => {
  const quote = { providerSlug: "xoom", basis: "live_public", observedAt: "2026-10-01T14:00:00Z",
    rate: 0.94, feeAmount: 0, recipientAmount: 940, costComplete: true, partial: false } as PriceRow;
  const result = { rows: [
    { ...quote, partial: true }, { ...quote, costComplete: false },
    { ...quote, feeItems: [{ amount: -1 }] }, { ...quote, missing: ["Transfer tax"] },
  ] } as PriceCheckResult;
  const { quotes, ranked, best } = comparisonView(result, Date.parse(quote.observedAt));
  expect(quotes).toHaveLength(4);
  expect(ranked).toEqual([]);
  expect(best).toBeNull();
});

it("checks the rate timestamp independently from the published fee schedule", () => {
  const now = Date.parse("2026-10-01T14:00:00Z");
  const row = { providerSlug: "sample", basis: "published", feeAmount: 4, recipientAmount: 920,
    observedAt: "2025-01-01", rateSource: { observedAt: new Date(now).toISOString() } } as PriceRow;
  const result = { rows: [row] } as PriceCheckResult;
  expect(comparisonView(result, now).best).toBe(row);
  expect(comparisonView(result, now + 86_400_000).best).toBeNull();
});

it("never awards an introductory price, a contradicted quote or a rate-only feed", () => {
  const row = { providerSlug: "sample", basis: "published", feeAmount: 1, recipientAmount: 900 } as PriceRow;
  const result = { rows: [row, { ...row, recipientAmount: 980, publicOffer: { displayUntil: "2030-01-01" } },
    { ...row, recipientAmount: 975, reportedDiscount: true },
    { ...row, recipientAmount: 970, webChecks: [{ state: "contradicted" }] },
    { ...row, recipientAmount: 960, basis: "live_public", rate: null }] } as PriceCheckResult;
  expect(comparisonView(result, Date.parse("2026-01-01")).best).toBe(row);
});

it("orders minute estimates before hours and days without promising a precise time", () => {
  expect(deliveryMinutes("Minutes")).toBeLessThan(deliveryMinutes("1 hour"));
  expect(deliveryMinutes("Hours")).toBeLessThan(deliveryMinutes("4–5 days"));
});
