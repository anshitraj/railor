import { describe, expect, it } from "vitest";
import type { PriceCheckResult } from "@railor/core";
import { nextPriceExpiry } from "./price-view";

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
