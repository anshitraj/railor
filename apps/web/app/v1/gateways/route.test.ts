import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  auth: vi.fn(),
  usage: vi.fn(),
  fxTicker: vi.fn(),
  publicMidMarketRate: vi.fn(),
}));

vi.mock("server-only", () => ({}));
vi.mock("../../../lib/api-auth", async (original) => ({
  ...(await original<typeof import("../../../lib/api-auth")>()),
  authenticate: mocks.auth,
  recordUsage: mocks.usage,
}));
vi.mock("@railor/core", async (original) => ({
  ...(await original<typeof import("@railor/core")>()),
  fxTicker: mocks.fxTicker,
  publicMidMarketRate: mocks.publicMidMarketRate,
}));

const { GET } = await import("./route");

async function call(query = "") {
  const url = `https://railor.test/v1/gateways${query ? `?${query}` : ""}`;
  return GET(new Request(url, { method: "GET" }), { params: Promise.resolve({}) });
}

beforeEach(() => {
  vi.clearAllMocks();
  mocks.auth.mockResolvedValue({
    organizationId: null,
    keyId: null,
    mode: "live",
    requestId: "req-gw-test",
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
  mocks.fxTicker.mockResolvedValue([]);
  mocks.publicMidMarketRate.mockResolvedValue(null);
});

describe("GET /v1/gateways", () => {
  it("defaults to US/USD/200/card with anonymous auth, rate-limit headers, and all 16 markets", async () => {
    const response = await call();
    expect(response.status).toBe(200);
    expect(mocks.auth).toHaveBeenCalledWith(expect.any(Request), { anonymous: true });
    expect(response.headers.get("RateLimit-Limit")).toBe("20");
    expect(response.headers.get("X-Railor-Tier")).toBe("anonymous");
    // US/USD needs zero external FX calls.
    expect(mocks.fxTicker).not.toHaveBeenCalled();
    expect(mocks.publicMidMarketRate).not.toHaveBeenCalled();

    const json = await response.json();
    expect(json).toMatchObject({
      object: "gateway_comparison",
      request_id: "req-gw-test",
      market: "US",
      currency: "USD",
      paid: "USD",
      amount: 200,
      method: "card",
      warnings: [],
    });
    expect(json.markets).toHaveLength(16);
    expect(json.gateways.length).toBeGreaterThanOrEqual(3);

    const stripeUs = json.gateways.find((g: { id: string }) => g.id === "stripe-us");
    expect(stripeUs).toMatchObject({
      id: "stripe-us",
      name: "Stripe",
      kind: "gateway",
      fee: 6.1, // 2.9% of 200 + 0.30
      tax: 0,
      net: 193.9,
      complete: true,
      settlement: "2 business days",
      sources: expect.arrayContaining(["https://stripe.com/pricing"]),
    });
    expect(stripeUs.limits.length).toBeGreaterThan(0);
    expect(stripeUs.tags.length).toBeGreaterThan(0);
    expect(stripeUs.kyc).toMatchObject({
      chips: expect.arrayContaining(["EIN or SSN"]),
      url: "https://docs.stripe.com/get-started/account/set-up",
    });
  });

  it("uses live mid-market FX for cross-currency markets and includes both gateways and MoRs", async () => {
    mocks.fxTicker.mockResolvedValue([
      { from: "USD", to: "GBP", rate: 0.78, observedAt: "2026-12-19T10:00:00Z" },
    ]);

    const response = await call("market=GB&paid=USD&amount=200");
    expect(response.status).toBe(200);
    expect(mocks.fxTicker).toHaveBeenCalledWith([["USD", "GBP"]]);

    const json = await response.json();
    expect(json).toMatchObject({
      market: "GB",
      currency: "GBP",
      paid: "USD",
      amount: 200,
      method: "international_card",
      fx_rates: {
        paid_to_currency: { pair: "USD/GBP", rate: 0.78 },
        usd_to_currency: { pair: "USD/GBP", rate: 0.78 },
      },
      warnings: [],
    });
    const kinds = new Set(json.gateways.map((g: { kind: string }) => g.kind));
    expect(kinds.has("gateway")).toBe(true);
    expect(kinds.has("merchant_of_record")).toBe(true);

    const stripeGb = json.gateways.find((g: { id: string }) => g.id === "stripe-gb");
    expect(stripeGb).toMatchObject({
      complete: true,
      gross: 156,
    });
    expect(stripeGb.net).toBeGreaterThan(140);
    expect(stripeGb.net).toBeLessThan(156);
  });

  it("falls back to publicMidMarketRate when fxTicker returns no rate", async () => {
    mocks.fxTicker.mockResolvedValue([]);
    mocks.publicMidMarketRate.mockImplementation(async (from: string, to: string) => {
      if (from === "EUR" && to === "INR") return { rate: 92.5, source: "Daily mid-market rate from Frankfurter, 19 Dec", observedAt: "2026-12-19T10:00:00Z" };
      if (from === "USD" && to === "INR") return { rate: 84.5, source: "Daily mid-market rate from Frankfurter, 19 Dec", observedAt: "2026-12-19T10:00:00Z" };
      return null;
    });

    const response = await call("market=IN&paid=EUR&amount=100");
    expect(response.status).toBe(200);
    const json = await response.json();
    expect(json.fx_rates).toMatchObject({
      paid_to_currency: { pair: "EUR/INR", rate: 92.5 },
      usd_to_currency: { pair: "USD/INR", rate: 84.5 },
    });
    expect(json.gateways.some((g: { net: number | null }) => g.net !== null && g.net > 8000)).toBe(true);
  });

  it("never fabricates a 1:1 FX rate when live FX sources fail", async () => {
    mocks.fxTicker.mockResolvedValue([]);
    mocks.publicMidMarketRate.mockResolvedValue(null);

    const response = await call("market=IN&paid=USD&amount=200");
    expect(response.status).toBe(200);
    const json = await response.json();
    expect(json.fx_rates.paid_to_currency).toBeNull();
    expect(json.warnings.length).toBeGreaterThan(0);
    for (const gw of json.gateways) {
      expect(gw.net).toBeNull();
      expect(gw.fee).toBeNull();
      expect(gw.complete).toBe(false);
    }
  });

  it("validates market, paid currency, amount, and method with 400 errors", async () => {
    expect((await call("market=ZZ")).status).toBe(400);
    expect((await call("market=US&paid=12")).status).toBe(400);
    expect((await call("market=US&amount=0")).status).toBe(400);
    expect((await call("market=US&amount=-50")).status).toBe(400);
    expect((await call("market=US&method=upi")).status).toBe(400);
  });
});
