import { describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import type { SavedPair } from "../../lib/saved-pairs";

vi.mock("../../app/app/prices/channel-actions", () => ({ loadAlertChannels: vi.fn(), removeAlertChannel: vi.fn() }));
vi.mock("../../app/app/prices/actions", () => ({
  savePricePair: vi.fn(),
  removePricePair: vi.fn(),
  setPriceAlert: vi.fn(),
  removePriceAlert: vi.fn(),
}));

const { SavedRoutesWorkspace } = await import("./saved-routes-workspace");

const text = (markup: string) => markup.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();

const SUGGESTED = [
  { from: "USD", to: "INR", amount: 1000, label: "US to India" },
  { from: "GBP", to: "INR", amount: 1000, label: "UK to India" },
  { from: "USD", to: "EUR", amount: 1000, label: "US to Europe" },
];

describe("SavedRoutesWorkspace", () => {
  it("renders YC-style quotas, watchlist showcase, and quick-add corridors with live mid-market rates when empty", () => {
    const markup = renderToStaticMarkup(
      <SavedRoutesWorkspace
        initialPairs={[]}
        plan="free"
        limits={{ savedPairs: 12, rateAlerts: 1 }}
        email="founder@railor.xyz"
        liveRates={{ "USD:INR": 93.01, "GBP:INR": 120.45 }}
        suggestedCorridors={SUGGESTED}
      />,
    );
    const shown = text(markup);
    expect(shown).toContain("Saved routes");
    expect(shown).toContain("0 / 12");
    expect(shown).toContain("0 / 1");
    expect(shown).not.toContain("Alert delivery");
    expect(shown).not.toContain("Unlock 10 alerts");
    expect(shown).toContain("Start your FX watchlist");
    expect(shown).toContain("Popular corridors");
    expect(shown).not.toMatch(/Track key FX corridors|Pin a route in one click|1-click live re-quotes/);
    expect(shown).toContain("USD → INR");
    expect(shown).toContain("₹93.01");
    expect(shown).toContain("Compare a pair");
    // Round country flags lock explicit 1:1 width/height so img { height: auto } never squishes them into ovals.
    expect(markup).toContain("width:24px;height:24px");
    expect(markup).toContain("width:26px;height:26px");
  });

  it("renders saved pairs with formatted amounts, provider badges, live rates, alerts, and compare links", () => {
    const pairs: SavedPair[] = [
      {
        id: "11111111-1111-4111-8111-111111111111",
        from: "USD",
        to: "INR",
        amount: 1000,
        createdAt: new Date().toISOString(),
        provider: { slug: "wise", name: "Wise" },
        context: { profile: "personal", country: "US", direction: "send", purpose: "personal" },
        alert: {
          frequency: "weekly",
          digest: true,
          targetRate: 93.5,
          baselineAmount: null,
          currency: "INR",
          lastBestAmount: null,
          lastBestProvider: null,
          lastCheckedAt: null,
        },
      },
    ];
    const markup = renderToStaticMarkup(
      <SavedRoutesWorkspace
        initialPairs={pairs}
        plan="plus"
        limits={{ savedPairs: 25, rateAlerts: 10 }}
        email="founder@railor.xyz"
        liveRates={{ "USD:INR": 93.01 }}
        suggestedCorridors={SUGGESTED}
      />,
    );
    const shown = text(markup);
    expect(shown).toContain("1 / 25");
    expect(shown).toContain("1 / 10");
    expect(shown).toContain("USD");
    expect(shown).toContain("INR");
    expect(shown).toContain("Wise");
    expect(shown).toContain("$1,000");
    expect(shown).toContain("1 USD = ₹93.01 mid");
    expect(shown).toContain("Weekly");
    expect(markup).toContain("provider=wise");
  });
});
