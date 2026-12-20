import { describe, expect, it } from "vitest";
import type { PriceCheckResult, PriceRow } from "@railor/core";
import { deliveryMinutes } from "./price-sort";
import { comparisonView, nextPriceExpiry } from "./price-view";

describe("price expiry scheduling", () => {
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
});


it("uses complete payouts for the calculator and excludes empty reference schedules", () => {
  const row = { providerSlug: "world-remit", basis: "live_public", rate: 92, feeAmount: 0, recipientAmount: 92000 } as PriceRow;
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

it("never awards an introductory price, a contradicted quote or a rate-only feed", () => {
  const row = { providerSlug: "sample", basis: "published", feeAmount: 1, recipientAmount: 900 } as PriceRow;
  const result = { rows: [row, { ...row, recipientAmount: 980, publicOffer: { displayUntil: "2030-01-01" } },
    { ...row, recipientAmount: 970, webChecks: [{ state: "contradicted" }] },
    { ...row, recipientAmount: 960, basis: "live_public", rate: null }] } as PriceCheckResult;
  expect(comparisonView(result, Date.parse("2026-01-01")).best).toBe(row);
});

it("orders minute estimates before hours and days without promising a precise time", () => {
  expect(deliveryMinutes("Minutes")).toBeLessThan(deliveryMinutes("1 hour"));
  expect(deliveryMinutes("Hours")).toBeLessThan(deliveryMinutes("4–5 days"));
});
