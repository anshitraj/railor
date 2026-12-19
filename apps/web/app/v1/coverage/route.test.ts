import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  auth: vi.fn(),
  usage: vi.fn(),
  loadReferenceData: vi.fn(),
  loadProviderInputs: vi.fn(),
  buildMarketCoverageRows: vi.fn(),
}));

vi.mock("server-only", () => ({}));
vi.mock("../../../lib/api-auth", async (original) => ({
  ...(await original<typeof import("../../../lib/api-auth")>()),
  authenticate: mocks.auth,
  recordUsage: mocks.usage,
}));
vi.mock("@railor/core", async (original) => ({
  ...(await original<typeof import("@railor/core")>()),
  loadReferenceData: mocks.loadReferenceData,
  loadProviderInputs: mocks.loadProviderInputs,
}));
vi.mock("../../../lib/market-coverage", () => ({
  buildMarketCoverageRows: mocks.buildMarketCoverageRows,
}));

const { GET } = await import("./route");

async function call(query = "") {
  const url = `https://railor.test/v1/coverage${query ? `?${query}` : ""}`;
  return GET(new Request(url, { method: "GET" }), { params: Promise.resolve({}) });
}

const SAMPLE_ROWS = [
  { code: "US", name: "United States", region: "North America", payoutProviders: 24, onboardingProviders: 18, currencies: ["USD"] },
  { code: "DE", name: "Germany", region: "Europe", payoutProviders: 19, onboardingProviders: 14, currencies: ["EUR"] },
  { code: "PL", name: "Poland", region: "Europe", payoutProviders: 12, onboardingProviders: 8, currencies: ["PLN"] },
  { code: "IS", name: "Iceland", region: "Europe", payoutProviders: 2, onboardingProviders: 1, currencies: ["ISK"] },
  { code: "AQ", name: "Test Island", region: "Oceania", payoutProviders: 0, onboardingProviders: 0, currencies: [] },
];

beforeEach(() => {
  vi.clearAllMocks();
  mocks.auth.mockResolvedValue({
    organizationId: null,
    keyId: null,
    mode: "live",
    requestId: "req-cov-test",
    tier: "anonymous",
    verifiedChecks: false,
    allowance: {
      tier: "anonymous",
      perMinute: 20,
      perDay: 200,
      remainingMinute: 19,
      remainingDay: 199,
      resetMinute: Date.now() + 30_000,
      resetDay: Date.now() + 3_600_000,
    },
  });
  mocks.loadReferenceData.mockResolvedValue({
    countries: SAMPLE_ROWS.map(({ code, name, region }) => ({ code, name, region })),
  });
  mocks.loadProviderInputs.mockResolvedValue([]);
  mocks.buildMarketCoverageRows.mockReturnValue(SAMPLE_ROWS);
});

describe("GET /v1/coverage", () => {
  it("returns verified market coverage counts and sorted markets with anonymous auth", async () => {
    const response = await call();
    expect(response.status).toBe(200);
    expect(mocks.auth).toHaveBeenCalledWith(expect.any(Request), { anonymous: true });
    expect(response.headers.get("RateLimit-Limit")).toBe("20");
    expect(mocks.loadReferenceData).toHaveBeenCalledTimes(1);
    expect(mocks.loadProviderInputs).toHaveBeenCalledTimes(1);
    expect(mocks.buildMarketCoverageRows).toHaveBeenCalledWith({
      countries: expect.any(Array),
      providerInputs: [],
    });

    const json = await response.json();
    expect(json).toMatchObject({
      object: "market_coverage",
      request_id: "req-cov-test",
      total_markets: 5,
      well_served: 3,
      thin: 1,
      none_mapped: 1,
      regions: ["Europe", "North America", "Oceania"],
      filters: { region: null, country: null },
    });
    expect(json.well_served + json.thin + json.none_mapped).toBe(json.total_markets);
    expect(json.markets[0]).toEqual({
      code: "US",
      name: "United States",
      region: "North America",
      depth: "well_served",
      payout_providers: 24,
      onboarding_providers: 18,
      currencies: ["USD"],
    });
    expect(json.markets[3]).toMatchObject({ code: "IS", depth: "thin" });
    expect(json.markets[4]).toMatchObject({ code: "AQ", depth: "none_mapped" });
  });

  it("filters by region case-insensitively and recalculates summary counts", async () => {
    const response = await call("region=europe");
    expect(response.status).toBe(200);
    const json = await response.json();
    expect(json).toMatchObject({
      total_markets: 3,
      well_served: 2,
      thin: 1,
      none_mapped: 0,
      filters: { region: "europe", country: null },
    });
    expect(json.markets.map((m: { code: string }) => m.code)).toEqual(["DE", "PL", "IS"]);
  });

  it("filters by country code case-insensitively and rejects malformed country codes", async () => {
    const ok = await call("country=de");
    expect(ok.status).toBe(200);
    const json = await ok.json();
    expect(json).toMatchObject({
      total_markets: 1,
      well_served: 1,
      thin: 0,
      none_mapped: 0,
      filters: { region: null, country: "DE" },
    });
    expect(json.markets[0].code).toBe("DE");

    expect((await call("country=USA")).status).toBe(400);
    expect((await call("country=12")).status).toBe(400);
  });
});
