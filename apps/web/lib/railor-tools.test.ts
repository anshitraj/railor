import { afterEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  loadReferenceData: vi.fn(),
  loadProviderInputs: vi.fn(),
  runPriceCheck: vi.fn(),
  providerPrice: vi.fn(),
  safeLoadLiveAlerts: vi.fn(async () => []),
}));

vi.mock("server-only", () => ({}));
vi.mock("@railor/core", async (original) => ({
  ...(await original<typeof import("@railor/core")>()),
  loadReferenceData: mocks.loadReferenceData,
  loadProviderInputs: mocks.loadProviderInputs,
}));
vi.mock("./pricing", () => ({ runPriceCheck: mocks.runPriceCheck }));
vi.mock("./provider-price", () => ({ providerPrice: mocks.providerPrice }));
vi.mock("./agent/knowledge", () => ({ safeLoadLiveAlerts: mocks.safeLoadLiveAlerts }));

const { callRailorTool, RAILOR_TOOLS } = await import("./railor-tools");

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
