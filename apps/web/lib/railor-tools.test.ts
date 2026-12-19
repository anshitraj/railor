import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  loadReferenceData: vi.fn(),
  loadProviderInputs: vi.fn(),
  runPriceCheck: vi.fn(),
  providerPrice: vi.fn(),
  indiaQuotes: vi.fn(),
  cashOutQuote: vi.fn(),
  swapQuote: vi.fn(),
  eurcSwapQuote: vi.fn(),
  liveAlerts: vi.fn(async () => []),
}));

vi.mock("server-only", () => ({}));
vi.mock("@railor/core", async (original) => ({
  ...(await original<typeof import("@railor/core")>()),
  loadReferenceData: mocks.loadReferenceData,
  loadProviderInputs: mocks.loadProviderInputs,
}));
vi.mock("./pricing", () => ({ runPriceCheck: mocks.runPriceCheck }));
vi.mock("./provider-price", () => ({ providerPrice: mocks.providerPrice }));
vi.mock("./india-exchange-quotes", () => ({ indiaExchangeQuotes: mocks.indiaQuotes }));
vi.mock("./stablecoin-cash-out-quotes", () => ({ stablecoinCashOutQuote: mocks.cashOutQuote }));
vi.mock("./stablecoin-swap-quotes", () => ({
  liveStablecoinSwapQuote: mocks.swapQuote,
  liveEurcSwapQuote: mocks.eurcSwapQuote,
}));
vi.mock("./agent/knowledge", () => ({ safeLoadLiveAlerts: mocks.liveAlerts }));

const { callRailorTool, RAILOR_TOOLS } = await import("./railor-tools");
const ctx = { organizationId: "org-test", paidWork: false };

beforeEach(() => {
  vi.clearAllMocks();
  mocks.liveAlerts.mockResolvedValue([]);
  mocks.eurcSwapQuote.mockResolvedValue(null);
});

afterEach(() => {
  vi.clearAllMocks();
});

describe("MCP tool enrichments", () => {
  it("exposes default_currency and verified named_rails in get_supported_countries", async () => {
    mocks.loadReferenceData.mockResolvedValue({
      countries: [
        { code: "IN", name: "India", region: "South Asia" },
        { code: "MW", name: "Malawi", region: "Africa" },
      ],
      namedRails: [
        { code: "UPI", name: "UPI", countryCode: "IN", category: "bank_transfer_local" },
        { code: "MITASS_MW", name: "MITASS", countryCode: "MW", category: "bank_transfer_local" },
      ],
    });
    mocks.loadProviderInputs.mockResolvedValue([
      { slug: "wise", isDemo: false, facets: [{ destinationCountry: "IN", availability: "supported" }] },
      { slug: "nbm-malawi", isDemo: false, facets: [{ destinationCountry: "MW", availability: "supported" }] },
      { slug: "demo-co", isDemo: true, facets: [{ destinationCountry: "IN", availability: "supported" }] },
    ]);

    const res = (await callRailorTool("get_supported_countries", {}, { organizationId: null })) as {
      countries: Array<{ code: string; default_currency: string | null; providers: string[]; named_rails: Array<{ code: string; name: string; category: string }> }>;
    };

    expect(res.countries).toEqual([
      expect.objectContaining({
        code: "IN",
        default_currency: "INR",
        providers: ["wise"],
        named_rails: [{ code: "UPI", name: "UPI", category: "bank_transfer_local" }],
      }),
      expect.objectContaining({
        code: "MW",
        default_currency: "MWK",
        providers: ["nbm-malawi"],
        named_rails: [{ code: "MITASS_MW", name: "MITASS", category: "bank_transfer_local" }],
      }),
    ]);
  });

  it("advertises and forwards fresh: true on compare_prices and check_provider_price", async () => {
    const compareSchema = RAILOR_TOOLS.find((t) => t.name === "compare_prices")!.inputSchema.properties;
    const singleSchema = RAILOR_TOOLS.find((t) => t.name === "check_provider_price")!.inputSchema.properties;
    expect(compareSchema).toHaveProperty("fresh");
    expect(singleSchema).toHaveProperty("fresh");

    mocks.runPriceCheck.mockResolvedValue({
      input: { sourceCurrency: "USD", destinationCurrency: "INR", amount: 1000, destinationCountry: "IN" },
      reference: { rate: 86, source: "mid", observedAt: "2026-12-19T00:00:00Z" },
      rows: [],
      unavailable: [],
      generatedAt: "2026-12-19T00:00:00Z",
    });
    await callRailorTool("compare_prices", { source_currency: "USD", destination_currency: "INR", amount: 1000, fresh: true }, { organizationId: "org-1" });
    expect(mocks.runPriceCheck).toHaveBeenCalledWith(
      "org-1",
      expect.objectContaining({ sourceCurrency: "USD", destinationCurrency: "INR", amount: 1000 }),
      expect.objectContaining({ fresh: true }),
    );

    mocks.providerPrice.mockResolvedValue({ provider: "wise", price: null });
    await callRailorTool("check_provider_price", { provider: "wise", source_currency: "USD", destination_currency: "INR", amount: 1000, fresh: true }, { organizationId: "org-1" });
    expect(mocks.providerPrice).toHaveBeenCalledWith(
      "org-1",
      "wise",
      expect.objectContaining({ sourceCurrency: "USD", destinationCurrency: "INR", amount: 1000 }),
      { fresh: true },
    );
  });
});

describe("stablecoin_offramps non-India routing and compliance", () => {
  it("routes EURC -> EUR without forcing destination to USDC, exposing Circle Mint plus live 2-hop DEX+SEPA", async () => {
    mocks.swapQuote.mockResolvedValue({
      dex: "KyberSwap",
      network: "base",
      fromAsset: "EURC",
      toAsset: "USDC",
      inAmount: 1000,
      outAmount: 1082.5,
      effectiveRate: 1.0825,
      priceImpactPct: 0.04,
      routeLabels: ["Aerodrome"],
      observedAt: "2026-12-16T08:00:00Z",
      sourceUrl: "https://kyberswap.com/",
    });
    mocks.cashOutQuote.mockResolvedValue({
      locked: false,
      side: "sell",
      quote: { gross: 997.5, tradingFee: 2, withdrawalFee: 1, payout: 994.5, averagePrice: 0.9215, observedAt: "2026-12-16T08:00:00Z" },
      venues: [
        {
          slug: "kraken",
          name: "Kraken Pro",
          quote: { gross: 997.5, tradingFee: 2, withdrawalFee: 1, payout: 994.5, averagePrice: 0.9215, observedAt: "2026-12-16T08:00:00Z" },
        },
      ],
    });

    const out = (await callRailorTool("stablecoin_offramps", {
      asset: "EURC",
      network: "base",
      amount: 1000,
      destination: "EUR",
    }, ctx)) as Record<string, unknown>;

    expect(out.destination).toBe("EUR");
    expect(out.issuer_redemption).toMatchObject({ provider: "Circle", id: "circle-mint-eurc" });
    expect(mocks.swapQuote).toHaveBeenCalledWith("EURC", "USDC", "base", 1000);
    expect(mocks.cashOutQuote).toHaveBeenCalledWith("USDC", "base", "EUR", 1082.5);
    expect(out.bridge_dex_swap).toMatchObject({ outAmount: 1082.5, toAsset: "USDC" });
    expect(out.cash_out).toMatchObject({ quote: { payout: 994.5, totalFee: 3 } });
  });

  it("keeps EURC -> USDC as a direct DEX swap", async () => {
    mocks.swapQuote.mockResolvedValue({
      dex: "KyberSwap",
      network: "base",
      fromAsset: "EURC",
      toAsset: "USDC",
      inAmount: 500,
      outAmount: 541.2,
      effectiveRate: 1.0824,
      priceImpactPct: 0.02,
      routeLabels: ["Aerodrome"],
      observedAt: "2026-12-16T08:00:00Z",
      sourceUrl: "https://kyberswap.com/",
    });

    const out = (await callRailorTool("stablecoin_offramps", {
      asset: "EURC",
      network: "base",
      amount: 500,
      destination: "USDC",
    }, ctx)) as Record<string, unknown>;

    expect(out.destination).toBe("USDC");
    expect(out.dex_swap).toMatchObject({ outAmount: 541.2 });
    expect(mocks.cashOutQuote).not.toHaveBeenCalled();
  });

  it("attaches complianceFor alerts on non-INR cash-out venues and excludes alerted venues from best-rank selection", async () => {
    mocks.cashOutQuote.mockResolvedValue({
      locked: false,
      side: "sell",
      quote: { gross: 1_610_000, tradingFee: 1610, withdrawalFee: 100, payout: 1_608_290, averagePrice: 1610, observedAt: "2026-12-16T08:00:00Z" },
      venues: [
        {
          slug: "binance",
          name: "Binance",
          quote: { gross: 1_610_000, tradingFee: 1610, withdrawalFee: 100, payout: 1_608_290, averagePrice: 1610, observedAt: "2026-12-16T08:00:00Z" },
        },
        {
          slug: "quidax",
          name: "Quidax",
          quote: { gross: 1_580_000, tradingFee: 1580, withdrawalFee: 100, payout: 1_578_320, averagePrice: 1580, observedAt: "2026-12-16T08:00:00Z" },
        },
        {
          slug: "luno",
          name: "Luno",
          quote: { gross: 1_560_000, tradingFee: 1560, withdrawalFee: 100, payout: 1_558_340, averagePrice: 1560, observedAt: "2026-12-16T08:00:00Z" },
        },
      ],
    });

    const out = (await callRailorTool("stablecoin_offramps", {
      asset: "USDT",
      network: "tron",
      amount: 1000,
      destination: "NGN",
    }, ctx)) as {
      destination: string;
      cash_out: {
        quote: { payout: number; totalFee: number } | null;
        venues: Array<{
          slug: string;
          compliance: { status: string; label: string; detail?: string } | null;
          ahead_of_runner_up_fiat: number | null;
          shortfall_vs_best_fiat: number | null;
        }>;
      };
    };

    expect(out.destination).toBe("NGN");
    const binance = out.cash_out.venues.find((v) => v.slug === "binance")!;
    const quidax = out.cash_out.venues.find((v) => v.slug === "quidax")!;
    const luno = out.cash_out.venues.find((v) => v.slug === "luno")!;

    expect(binance.compliance).toMatchObject({
      status: "alert",
      label: "CBN / SEC alert",
      detail: expect.stringContaining("discontinued Nigerian Naira"),
    });
    expect(binance.ahead_of_runner_up_fiat).toBeNull();

    // Unalerted best quote must be Quidax (1,578,320), NOT Binance (1,608,290).
    expect(out.cash_out.quote).toMatchObject({ payout: 1_578_320, totalFee: 1680 });
    expect(quidax.ahead_of_runner_up_fiat).toBe(19_980);
    expect(quidax.shortfall_vs_best_fiat).toBe(0);
    expect(luno.shortfall_vs_best_fiat).toBe(19_980);
  });
});
