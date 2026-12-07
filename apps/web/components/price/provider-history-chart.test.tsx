import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import type { ProviderHistory } from "../../lib/provider-history";
import { formatAxisTick, formatRate, ProviderHistoryPlot } from "./provider-history-chart";

describe("ProviderHistoryPlot", () => {
  it("formats small FX rates with adaptive precision instead of collapsing to 4 decimals", () => {
    expect(formatRate(0.00475333)).toBe("0.004753");
    expect(formatRate(0.00479100)).toBe("0.004791");
    expect(formatRate(0.02286)).toBe("0.02286");
    expect(formatRate(86.4251)).toBe("86.4251");
  });

  it("formats Y-axis ticks with decimals for low-unit payouts like JPY → GBP", () => {
    expect(formatAxisTick(4.75, 0.16, 4.84)).toBe("4.75");
    expect(formatAxisTick(4.775, 0.05, 4.80)).toBe("4.775");
    expect(formatAxisTick(91420, 4200, 93200)).toBe("91,420");
  });

  it("renders decimal Y-axis ticks, 6-decimal JPY→GBP rates, and keeps end labels inside [6%, 94%]", () => {
    const data: ProviderHistory = {
      from: "JPY",
      to: "GBP",
      amount: 1000,
      requested: 1000,
      profile: "business",
      amounts: [1000],
      recordedDays: 1,
      reference: { source: "Frankfurter daily reference rates", sourceUrl: "https://frankfurter.dev/" },
      days: [
        { date: "2026-12-04", midMarket: 4.78, midMarketRate: 0.004781, quotes: [] },
        { date: "2026-12-05", midMarket: 4.79, midMarketRate: 0.004791, quotes: [] },
        {
          date: "2026-12-06",
          midMarket: 4.79,
          midMarketRate: 0.004791,
          quotes: [
            {
              providerSlug: "airwallex",
              providerName: "Airwallex",
              category: "transfer",
              basis: "live_public",
              rate: 0.00475333,
              fee: 5,
              feeCurrency: "JPY",
              recipientAmount: 4.75,
              midMarketRate: 0.004791,
              sourceUrl: "https://www.airwallex.com",
            },
            {
              providerSlug: "hsbc",
              providerName: "HSBC Bank",
              category: "bank",
              basis: "market_estimate",
              rate: 0.00459,
              fee: 0,
              feeCurrency: "JPY",
              recipientAmount: 4.59,
              midMarketRate: 0.004791,
              sourceUrl: null,
            },
          ],
        },
      ],
    };

    const html = renderToStaticMarkup(<ProviderHistoryPlot data={data} />);

    // Small JPY → GBP rates remain distinguishable (not both collapsed to 0.0048)
    expect(html).toContain("0.004791");
    expect(html).toContain("0.004753");

    // Y-axis ticks are formatted with 2 decimals, not repeated integer "5"
    expect(html).toMatch(/4\.\d{2}/);

    // Every end label stays clamped within [6%, 94%] so "With a bank" never clips below the X-axis
    const labelMatches = [...html.matchAll(/<li[^>]*data-series="(?:best|mid|bank)"[^>]*style="top:([0-9.]+)%"/g)];
    expect(labelMatches.length).toBe(3);
    for (const match of labelMatches) {
      const top = Number(match[1]);
      expect(top).toBeGreaterThanOrEqual(6);
      expect(top).toBeLessThanOrEqual(94);
    }
  });
});
