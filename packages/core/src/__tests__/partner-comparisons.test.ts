import { describe, expect, it, vi } from "vitest";
import { comparePrices, type PriceCheckInput } from "../pricing.js";

const dateCollected = "2026-05-30T09:00:00.000Z";
const now = new Date("2026-05-30T09:01:00.000Z");
const input: PriceCheckInput = {
  sourceCurrency: "GBP", destinationCurrency: "EUR", amount: 500, destinationCountry: "DE", includeMarket: true,
  context: { profile: "personal", country: "GB", direction: "send", purpose: "personal" },
};
const quote = { sourceCountry: "GB", targetCountry: "DE", dateCollected, fee: 5, rate: 1.2, receivedAmount: 594 };
const feed = { amount: 500, sourceCurrency: "GBP", targetCurrency: "EUR", providers: [
  { alias: "sample", name: "Sample Bank", quotes: [
    { ...quote, fee: 0 }, { ...quote, dateCollected: "2026-05-30T08:00:00.000Z", fee: 0, receivedAmount: 600 }, quote,
  ] },
  { alias: "incomplete", name: "Sample Partial", quotes: [{ ...quote, fee: undefined }] },
] };

describe("site comparison source", () => {
  it("selects the latest verified observation once per provider and keeps it out of rankings", async () => {
    const comparisonFeed = vi.fn(async () => feed);
    const fetcher = vi.fn(async (_url: Parameters<typeof fetch>[0]) => new Response("{}", { status: 503 }));
    const data = await comparePrices(input, { fetcher, comparisonFeed, now });
    expect(comparisonFeed).toHaveBeenCalledTimes(1);
    expect(fetcher.mock.calls.some(([url]) => String(url).includes("/comparisons"))).toBe(false);
    expect(data.rows.filter(row => row.basis === "market_estimate")).toMatchObject([{
      providerSlug: "market:sample", observedAt: dateCollected, recipientAmount: 594, shortfall: null,
      publicComparison: { sourceCountry: "GB", destinationCountry: "DE" },
    }]);
  });

  it("does not retry a declined partner request anonymously or use market data when it is disabled", async () => {
    const comparisonFeed = vi.fn(async () => null);
    const fetcher = vi.fn(async (_url: Parameters<typeof fetch>[0]) => new Response("{}", { status: 503 }));
    for (const includeMarket of [true, false]) {
      const data = await comparePrices({ ...input, includeMarket }, { fetcher, comparisonFeed, now });
      expect(data.rows.some(row => row.basis === "market_estimate")).toBe(false);
    }
    expect(comparisonFeed).toHaveBeenCalledTimes(1);
    expect(fetcher.mock.calls.some(([url]) => String(url).includes("/comparisons"))).toBe(false);
  });
});
