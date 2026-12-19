import { beforeEach, describe, expect, it, vi } from "vitest";
const mocks = vi.hoisted(() => ({ auth: vi.fn(), usage: vi.fn(), prices: vi.fn(), release: vi.fn() }));
vi.mock("server-only", () => ({}));
vi.mock("../../../lib/api-auth", async original => ({ ...await original<typeof import("../../../lib/api-auth")>(), authenticate: mocks.auth, recordUsage: mocks.usage }));
vi.mock("../../../lib/pricing", () => ({ runPriceCheck: mocks.prices }));
const { GET, POST } = await import("./route");
const body = { source_currency: "usd", destination_currency: "inr", amount: 1000, include_market: true };
const context = { profile: "personal", country: "IN", direction: "receive", purpose: "personal" };
async function call(input: unknown) { return POST(new Request("https://railor.test/v1/prices", { method: "POST", body: JSON.stringify(input) }), { params: Promise.resolve({}) }); }
beforeEach(() => {
  vi.clearAllMocks(); mocks.auth.mockResolvedValue({ organizationId: "org-price-test", mode: "test", requestId: "req-price-test", tier: "free", verifiedChecks: false,
    allowance: { tier: "free", perMinute: 60, perDay: 2000, remainingMinute: 59, remainingDay: 1999, resetMinute: Date.now() + 30_000, resetDay: Date.now() + 3_600_000 } });
  mocks.prices.mockImplementation(async (_org, input) => ({ input, reference: null, rows: [], unavailable: [], generatedAt: "2026-10-31T00:00:00Z" }));
});
describe("profile-aware pricing API", () => {
  it("serves callers with no key, without paid checks, and sends the rate-limit headers", async () => {
    const response = await call(body);
    expect(response.status).toBe(200);
    expect(mocks.auth).toHaveBeenCalledWith(expect.any(Request), { anonymous: true });
    expect(mocks.prices).toHaveBeenCalledWith("org-price-test", expect.anything(), { paidWork: false });
    expect(response.headers.get("RateLimit-Limit")).toBe("60");
    expect(response.headers.get("RateLimit-Remaining")).toBe("59");
    expect(response.headers.get("X-RateLimit-Remaining-Day")).toBe("1999");
    expect(response.headers.get("X-Railor-Tier")).toBe("free");
  });
  it("names the best complete everyday price, links each provider, and leaves welcome offers out of the ranking", async () => {
    mocks.prices.mockImplementation(async (_org, input) => ({ input, reference: { rate: 91.8, source: "Mid-market", observedAt: "2026-10-31T00:00:00Z" }, generatedAt: "2026-10-31T00:00:00Z", unavailable: [], rows: [
      { providerSlug: "remitly", providerName: "Remitly", basis: "live_public", recipientAmount: 92_000, feeAmount: 0, feeCurrency: "USD", rate: 92, partial: false, notes: [], publicOffer: { kind: "first_transfer" } },
      { providerSlug: "wise", providerName: "Wise", basis: "live_public", recipientAmount: 91_000, feeAmount: 6, feeCurrency: "USD", feeBreakdown: "USD 6.00 ACH fee", rate: 91.55, totalCostPct: 0.87, partial: false, notes: [], observedAt: new Date(Date.now() - 60_000).toISOString() },
      { providerSlug: "western-union", providerName: "Western Union", basis: "published", recipientAmount: 89_500, feeAmount: 4, feeCurrency: "USD", rate: 89.86, partial: false, notes: [] },
      { providerSlug: "sample", providerName: "Sample", basis: "market_estimate", recipientAmount: 95_000, feeAmount: null, feeCurrency: null, rate: 95, partial: false, notes: [] },
    ] }));
    const json = await (await call(body)).json();
    expect(json.summary).toMatchObject({
      best: { provider: "wise", recipient_amount: 91_000 },
      lowest_fee: { provider: "western-union", fee_amount: 4, fee_currency: "USD" },
      spread: { amount: 1_500, vs_provider: "western-union" },
      ranked_count: 2,
      text: "Wise delivers 91,000.00 INR for 1,000.00 USD, 1,500.00 INR more than Western Union.",
    });
    expect(json.summary.best.link).toMatch(/\/go\/wise\?from=USD&to=INR&amount=1000&src=api$/);
    expect(json.data[1]).toMatchObject({
      provider: "wise",
      cost_complete: true,
      fee_breakdown: "USD 6.00 ACH fee",
      bps: 87.15,
      compliance: expect.objectContaining({ status: "compliant", regime: "IN · RBI PA-CB" }),
      age_seconds: expect.any(Number),
    });
    expect(json.attribution).toMatchObject({ text: "Prices by Railor", url: expect.stringContaining("/app/prices?from=USD&to=INR&amount=1000") });
  });
  it("treats live all-in global quotes as cost_complete & comparable on non-India corridors while excluding partial references", async () => {
    mocks.prices.mockImplementation(async (_org, input) => ({
      input,
      reference: { rate: 1.18, source: "Frankfurter", observedAt: "2026-12-19T00:00:00Z" },
      generatedAt: "2026-12-19T00:00:00Z",
      unavailable: [],
      rows: [
        {
          providerSlug: "atlantic-money",
          providerName: "Atlantic Money",
          basis: "live_public",
          recipientAmount: 1176.46,
          feeAmount: 3,
          feeCurrency: "GBP",
          feeBreakdown: "GBP 3.00 flat fee",
          rate: 1.18,
          totalCostPct: 0.3,
          partial: true,
          profileAssessment: { status: "unconfirmed", priceApplicable: true, reasons: ["Verify account eligibility"] },
          notes: [],
          observedAt: "2026-12-19T00:00:00Z",
        },
        {
          providerSlug: "transfergo",
          providerName: "TransferGo",
          basis: "live_public",
          recipientAmount: 1171.0,
          feeAmount: 0.99,
          feeCurrency: "GBP",
          feeBreakdown: "GBP 0.99 transfer fee",
          rate: 1.1722,
          totalCostPct: 0.76,
          partial: true,
          profileAssessment: { status: "unconfirmed", priceApplicable: true, reasons: ["Verify account eligibility"] },
          notes: [],
          observedAt: "2026-12-19T00:00:00Z",
        },
        {
          providerSlug: "hsbc",
          providerName: "HSBC",
          basis: "published",
          recipientAmount: 1180.0,
          feeAmount: 0,
          feeCurrency: "GBP",
          rate: 1.18,
          totalCostPct: 0,
          partial: true,
          missing: ["FX markup not published"],
          notes: [],
          observedAt: "2026-12-19T00:00:00Z",
        },
      ],
    }));

    const response = await GET(
      new Request("https://railor.test/v1/prices?from=GBP&to=EUR&amount=1000&profile=personal"),
      { params: Promise.resolve({}) },
    );
    expect(response.status).toBe(200);
    // Inferred sender country "GB" from GBP so live UK/EU adapters remain active.
    expect(mocks.prices).toHaveBeenCalledWith(
      "org-price-test",
      expect.objectContaining({
        sourceCurrency: "GBP",
        destinationCurrency: "EUR",
        amount: 1000,
        context: { profile: "personal", country: "GB", direction: "send", purpose: "personal" },
      }),
      { paidWork: false },
    );
    const json = await response.json();
    expect(json.summary).toMatchObject({
      best: { provider: "atlantic-money", recipient_amount: 1176.46 },
      ranked_count: 2,
    });
    expect(json.data[0]).toMatchObject({
      provider: "atlantic-money",
      cost_complete: true,
      comparable: true,
      bps: 30,
      fee_breakdown: "GBP 3.00 flat fee",
      shortfall_vs_best: 0,
      compliance: expect.objectContaining({ status: "compliant" }),
    });
    expect(json.data[1]).toMatchObject({
      provider: "transfergo",
      cost_complete: true,
      comparable: true,
      shortfall_vs_best: 5.46,
    });
    // Partial published bank reference must never get synthetic 0 bps or comparable=true.
    expect(json.data[2]).toMatchObject({
      provider: "hsbc",
      cost_complete: false,
      comparable: false,
      bps: null,
      total_cost_pct: null,
    });
  });
  it("infers context.country on receive when destination country is given without sender_country, and on POST when country is omitted", async () => {
    const getRes = await GET(
      new Request("https://railor.test/v1/prices?from=USD&to=PHP&amount=500&country=PH&profile=personal&direction=receive"),
      { params: Promise.resolve({}) },
    );
    expect(getRes.status).toBe(200);
    expect(mocks.prices).toHaveBeenLastCalledWith(
      "org-price-test",
      expect.objectContaining({
        sourceCurrency: "USD",
        destinationCurrency: "PHP",
        destinationCountry: "PH",
        context: { profile: "personal", country: "PH", direction: "receive", purpose: "personal" },
      }),
      { paidWork: false },
    );

    const postRes = await call({
      source_currency: "SGD",
      destination_currency: "PHP",
      amount: 500,
      context: { profile: "personal", direction: "send", purpose: "personal" },
    });
    expect(postRes.status).toBe(200);
    expect(mocks.prices).toHaveBeenLastCalledWith(
      "org-price-test",
      expect.objectContaining({
        sourceCurrency: "SGD",
        destinationCurrency: "PHP",
        context: { profile: "personal", country: "SG", direction: "send", purpose: "personal" },
      }),
      { paidWork: false },
    );
  });
  it("surfaces compliance alerts and marks alerted providers as non-comparable", async () => {
    mocks.prices.mockImplementation(async (_org, input) => ({
      input,
      reference: { rate: 4.3, source: "Frankfurter", observedAt: "2026-12-19T00:00:00Z" },
      generatedAt: "2026-12-19T00:00:00Z",
      unavailable: [],
      rows: [
        {
          providerSlug: "conotoxia",
          providerName: "Conotoxia",
          basis: "published",
          recipientAmount: 4290,
          feeAmount: 0,
          feeCurrency: "EUR",
          rate: 4.29,
          partial: false,
          notes: [],
          observedAt: "2026-12-19T00:00:00Z",
        },
      ],
    }));
    const res = await call({
      source_currency: "EUR",
      destination_currency: "PLN",
      destination_country: "PL",
      amount: 1000,
      context: { profile: "personal", country: "DE", direction: "send", purpose: "personal" },
    });
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.data[0]).toMatchObject({
      provider: "conotoxia",
      comparable: false,
      compliance: expect.objectContaining({ status: "alert", regime: "PL · KNF" }),
    });
  });
  it("answers GET with query parameters, for agents and browsers", async () => {
    const response = await GET(new Request("https://railor.test/v1/prices?from=usd&to=inr&amount=500&profile=personal&sender_country=in&direction=receive"), { params: Promise.resolve({}) });
    expect(response.status).toBe(200);
    expect(mocks.prices).toHaveBeenCalledWith("org-price-test", expect.objectContaining({ sourceCurrency: "USD", destinationCurrency: "INR", amount: 500, context: { profile: "personal", country: "IN", direction: "receive", purpose: "personal" } }), { paidWork: false });
    expect((await GET(new Request("https://railor.test/v1/prices?from=usd&amount=500"), { params: Promise.resolve({}) })).status).toBe(400);
  });
  it("passes the complete customer context to the same engine as the app", async () => {
    const response = await call({ ...body, context }); expect(response.status).toBe(200);
    expect(mocks.prices).toHaveBeenCalledWith("org-price-test", expect.objectContaining({ sourceCurrency: "USD", destinationCurrency: "INR", context }), { paidWork: false });
    expect(await response.json()).toMatchObject({ context, comparison_scope: "profile_specific" });
  });
  it("rejects a partial or unsupported profile before calling providers", async () => {
    for (const invalid of [{ profile: "personal" }, { ...context, profile: "individual" }, { ...context, direction: "payout" }]) expect((await call({ ...body, context: invalid })).status).toBe(400);
    expect(mocks.prices).not.toHaveBeenCalled();
  });
  it("returns validation errors for malformed currency and destination codes", async () => {
    for (const patch of [{ source_currency: "123" }, { destination_currency: "@@@" }, { destination_country: "12" }, { amount: 0 }]) expect((await call({ ...body, ...patch })).status).toBe(400);
    expect(mocks.prices).not.toHaveBeenCalled();
  });
  it("keeps legacy callers working but does not assign an unscoped best-price claim", async () => {
    mocks.prices.mockImplementation(async (_org, input) => ({ input, reference: null, rows: [{ providerSlug: "wise", basis: "live_public", partial: false, shortfall: 0, notes: [] }], unavailable: [], generatedAt: "2026-10-31T00:00:00Z" }));
    const response = await call(body); expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({ comparison_scope: "unscoped_reference", data: [{ comparable: false, shortfall_vs_best: null }], warnings: expect.arrayContaining([expect.any(String)]) });
  });
  it("preserves eligibility and conditional-source metadata for API and agent clients", async () => {
    mocks.prices.mockImplementation(async (_org, input) => ({ input, reference: null, rows: [{ providerSlug: "sample", basis: "market_estimate", partial: false, notes: [], publicComparison: { freshUntil: "2026-11-01T00:00:00Z", sourceCountry: "US" }, profileAssessment: { status: "unconfirmed", priceApplicable: true } }], unavailable: [], generatedAt: "2026-10-31T00:00:00Z" }));
    const response = await call({ ...body, context });
    expect(await response.json()).toMatchObject({ data: [{ comparable: false, profile_assessment: { status: "unconfirmed", price_applicable: true }, public_comparison: { fresh_until: "2026-11-01T00:00:00Z", source_country: "US" } }] });
  });
});
