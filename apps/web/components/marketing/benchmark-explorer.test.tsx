import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { providerBenchmarks } from "../../lib/provider-benchmarks";
import type { ProviderHistory, ProviderHistoryDay } from "../../lib/provider-history";
import { BenchmarkResults } from "./benchmark-explorer";
import { MarketingFooter } from "./footer";

const quote = {
  providerSlug: "sample", providerName: "Sample", category: "transfer", basis: "live_public",
  rate: 2, fee: 0, feeCurrency: "USD", recipientAmount: 198, midMarketRate: 2, sourceUrl: "https://example.org/rate",
};
const day = (date: string, quotes: ProviderHistoryDay["quotes"], midMarket: number | null = 200) => ({
  date, midMarket, quotes, midMarketRate: midMarket === null ? null : midMarket / 100,
});
const history: ProviderHistory = {
  from: "USD", to: "EUR", amount: 100, requested: 100, profile: "personal", amounts: [100], recordedDays: 2,
  reference: { source: "Reference", sourceUrl: "https://example.org" },
  days: [
    day("2025-01-01", [quote, { ...quote, providerSlug: "market:sample" }, { ...quote, basis: "published", recipientAmount: 160 }]),
    day("2025-01-02", []),
    day("2025-01-03", [{ ...quote, recipientAmount: 97 }], 100),
  ],
};

describe("provider benchmarks", () => {
  it("uses each day's reference, retains zero fees and leaves gaps unfilled", () => {
    const report = providerBenchmarks(history, "live_public");
    expect(report.daysObserved).toBe(2);
    expect(report.rows).toHaveLength(1);
    expect(report.rows[0]?.medianGap).toBeCloseTo(2);
    expect(report.rows[0]?.latest.date).toBe("2025-01-03");
    const html = renderToStaticMarkup(<BenchmarkResults history={history} basis="live_public" />);
    expect(html).toContain("2.00%");
    expect(html).toContain("2 of 3 days");
    expect(html).toContain('href="https://example.org/rate"');
  });
  it("keeps published estimates separate and withholds single-day medians", () => {
    const report = providerBenchmarks(history, "published");
    expect(report.rows[0]?.medianGap).toBeNull();
    expect(report.rows[0]?.latest.payout).toBe(160);
    expect(report.daysObserved).toBe(1);
  });
  it("rejects unconfirmed fees, unsafe sources, estimates from feeds, invalid values and days without a reference", () => {
    const skipped = [{ fee: null }, { fee: NaN }, { sourceUrl: "javascript:alert(1)" }, { sourceUrl: null },
      { sourceUrl: "https://user:pw@example.org" }, { basis: "market_estimate" }, { providerSlug: "market:sample" },
      { recipientAmount: 0 }, { recipientAmount: Infinity }];
    for (const patch of skipped) {
      const days = [day("2025-01-01", [{ ...quote, ...patch }]), day("2025-01-02", [quote], null)];
      expect(providerBenchmarks({ ...history, days }, "live_public").rows).toEqual([]);
    }
  });
  it("never substitutes the nearest recorded ticket", () => {
    const other = { ...history, requested: 101 };
    expect(providerBenchmarks(other, "live_public").rows).toEqual([]);
    expect(renderToStaticMarkup(<BenchmarkResults history={other} basis="live_public" />)).toContain("No history for this exact amount");
  });
});

it("links the public footer to benchmarks and four assistants using only the fixed question about Railor", () => {
  const html = renderToStaticMarkup(<MarketingFooter />);
  expect(html).toContain('href="/benchmarks"');
  const links = Array.from(html.matchAll(/href="(https:[^"]+\?q=[^"]+)"/g), m => new URL(m[1]!));
  expect(links.map(url => url.hostname)).toEqual(["claude.ai", "chatgpt.com", "gemini.google.com", "www.perplexity.ai"]);
  for (const url of links) {
    expect([...url.searchParams.keys()]).toEqual(["q"]);
    expect(url.searchParams.get("q")).toContain("https://www.railor.xyz/llms.txt");
  }
  expect(html).toContain("Ask an assistant about Railor<");
  expect(html).not.toContain("Railor Pay");
});
