import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import type { ProviderHistory } from "../../lib/provider-history";
import { formatAxisTick, formatRate } from "./provider-history-chart";
import { HistoryView, historySeries } from "./price-history-tabs";

const primary = { providerSlug: "sample", providerName: "Sample" };
function quote(providerSlug: string, recipientAmount: number) {
  return { providerSlug, providerName: providerSlug, category: null, basis: "published",
    rate: recipientAmount / 1000, fee: 1, feeCurrency: "USD", recipientAmount, midMarketRate: 1, sourceUrl: null };
}
function fixture(): ProviderHistory {
  return {
    from: "USD", to: "EUR", amount: 1000, requested: 1000, profile: "business",
    amounts: [1000], recordedDays: 30, reference: { source: "test", sourceUrl: "https://example.com" },
    days: Array.from({length: 30}, (_, i) => ({
      date: "2026-04-" + String(i + 1).padStart(2,"0"), midMarket: 1000, midMarketRate: 1,
      quotes: ["a", "b", "c", "other", "sample"].map((slug, j) => quote(slug, 950 + i - j)),
    })),
  };
}

describe("Provider price history", () => {
  it("tracks only the selected provider, even outside the top four", () => {
    const data = fixture();
    const result = historySeries(data, primary.providerSlug, "Payout", 30);
    expect(result.stats).toEqual({Low: 946, Average: 960.5, High: 975});
    expect(result.dates).toHaveLength(30);
    expect(result.values[0]).toBe(946);
    const week = historySeries(data, primary.providerSlug, "Payout", 7);
    expect(week.dates).toHaveLength(7);
    expect(week.values[6]).toBe(975);
    expect(data.days[0]!.quotes).toHaveLength(5);
  });

  it("compares adjacent UTC dates without substituting older prices or filling gaps", () => {
    const data = fixture();
    data.days[28]!.quotes = [];
    data.days[29]!.quotes[4]!.rate = null;
    const day = historySeries(data, primary.providerSlug, "FX rate", 1);
    expect(day.dates).toEqual(["2026-04-29", "2026-04-30"]);
    expect(day.values).toEqual([null, null]);
    expect(day.stats).toBeNull();
    expect(historySeries(data, primary.providerSlug, "Payout", 1).values).toEqual([null, 975]);
  });

  it("prefers an exact slug and falls back to the same provider's market slug", () => {
    const data = fixture();
    data.days[28]!.quotes = [quote("market:sample", 900), quote("sample", 901)];
    data.days[29]!.quotes = [quote("market:sample", 902)];
    expect(historySeries(data, primary.providerSlug, "Payout", 1).values).toEqual([901, 902]);
  });

  it("discloses the recorded amount, excludes other providers and has a table alternative", () => {
    const data = fixture();
    data.requested = 1100;
    const html = renderToStaticMarkup(<HistoryView data={data} {...primary}/>);
    expect(html).toContain("Closest recorded amount");
    expect(html).not.toContain("<select");
    expect(html).not.toContain("other");
    expect(html).toContain("Average");
    expect(html).toContain("View daily prices");
    for (const range of ["1D", "7D", "30D"]) expect(html).toContain(range);
    const empty = renderToStaticMarkup(<HistoryView data={data} providerName="Missing" providerSlug="missing" />);
    expect(empty).toContain("No payouts recorded for Missing");
    expect(empty).not.toContain("<canvas");
  });

  it("formats small FX rates with adaptive precision", () => {
    expect(formatRate(0.00475333)).toBe("0.004753");
    expect(formatRate(0.00479100)).toBe("0.004791");
    expect(formatRate(0.02286)).toBe("0.02286");
    expect(formatRate(86.4251)).toBe("86.4251");
  });

  it("formats Y-axis ticks with decimals for low-unit payouts", () => {
    expect(formatAxisTick(4.75, 0.16, 4.84)).toBe("4.75");
    expect(formatAxisTick(4.775, 0.05, 4.80)).toBe("4.775");
    expect(formatAxisTick(91420, 4200, 93200)).toBe("91,420");
  });
});
