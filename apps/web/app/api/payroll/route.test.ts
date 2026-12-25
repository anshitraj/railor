vi.mock("../../../lib/entitlements", () => ({ reservePlanUse: async () => true, getEntitlement: async () => ({ plan: "business" }) }));
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { PriceCheckInput, PriceCheckResult, PriceRow, ProviderProfileAssessment } from "@railor/core";

const mocks = vi.hoisted(() => ({ session: vi.fn(), limit: vi.fn(), price: vi.fn(), target: vi.fn(), ticker: vi.fn(), publicRate: vi.fn() }));
vi.mock("server-only", () => ({}));
vi.mock("../../../lib/auth", () => ({ getSession: mocks.session }));
vi.mock("../../../lib/rate-limit", () => ({ consumeLimit: mocks.limit }));
vi.mock("../../../lib/pricing", () => ({ runPriceCheck: mocks.price }));
vi.mock("@railor/core", async (original) => ({ ...await original<typeof import("@railor/core")>(), wisePublicTargetQuote: mocks.target, fxTicker: mocks.ticker, publicMidMarketRate: mocks.publicRate }));
const { POST } = await import("./route");

const unconfirmed = { status: "unconfirmed", reasons: ["No verified rules for this account holder, country and payment product yet."], verification: [], fees: "", limits: "", corridors: "", settlement: [], documents: [], purpose: "", priceApplicable: false, sources: [], reviewedAt: null } as unknown as ProviderProfileAssessment;
/** A public quote priced at what each request sends, losing `cost` (in the payout currency). */
function row(slug: string, name: string, input: PriceCheckInput, rate: number, cost: number, extra: Partial<PriceRow> = {}): PriceRow {
  return {
    providerSlug: slug, providerName: name, basis: "live_public", recipientAmount: Math.round((input.amount * rate - cost) * 100) / 100, feeAmount: null, feeCurrency: null, rate,
    totalCostPct: null, partial: true, costComplete: true, delivery: null, observedAt: "2026-11-18T10:00:00Z", source: { label: "Public quote" }, notes: [], shortfall: null, profileAssessment: { ...unconfirmed }, ...extra,
  };
}
const result = (input: PriceCheckInput, rows: PriceRow[], rate: number): PriceCheckResult => ({ input, reference: { rate, source: "Wise", observedAt: "2026-11-18T10:00:00Z" }, rows, unavailable: [], generatedAt: "2026-11-18T10:00:00Z" });

function post(body: unknown) {
  return new Request("http://localhost/api/payroll", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
}

beforeEach(() => {
  vi.clearAllMocks();
  // The quotes below were observed at 10:00.
  vi.useFakeTimers({ toFake: ["Date"], now: new Date("2026-11-18T10:01:00Z") });
  mocks.session.mockResolvedValue({ user: { id: "USER", email: "fixture@test.invalid" }, organization: { id: "ORG", building: "company", entityCountry: "IN" }, role: "owner" });
  mocks.limit.mockResolvedValue(true);
  mocks.ticker.mockResolvedValue([]);
  mocks.publicRate.mockResolvedValue(null);
  mocks.target.mockRejectedValue(new Error("no target quote"));
});

afterEach(() => { vi.useRealTimers(); });

describe("payroll pricing of net pay", () => {
  it("estimates the send amount at mid-market, prices it, and uses Wise's own quote for the exact net pay", async () => {
    mocks.target.mockResolvedValue({ sourceCurrency: "USD", targetCurrency: "INR", sourceAmount: 1533.1, targetAmount: 142_000, rate: 93.4445, feeAmount: 13.48, feeCurrency: "USD", payInLabel: "by bank transfer into Wise", observedAt: "2026-11-18T10:00:00Z" });
    mocks.price.mockImplementation(async (_org: string, input: PriceCheckInput) => result(input, [row("wise", "Wise", input, 93.4445, 1260)], 93.4445));
    const response = await POST(post({ sourceCurrency: "USD", amountSide: "receive", payouts: [{ id: "r1", amount: 142_000, currency: "INR", country: "IN", name: "Asha" }] }));
    expect(response.status).toBe(200);
    const body = await response.json();
    // 142,000 ÷ 93.4445 = 1,519.62 is what was priced.
    expect(mocks.price).toHaveBeenCalledWith("ORG", expect.objectContaining({ sourceCurrency: "USD", destinationCurrency: "INR", destinationCountry: "IN", amount: 1519.62 }));
    expect(body.quotes[0]).toMatchObject({
      id: "r1", status: "estimate", best: { provider: "Wise", feeIncluded: true },
      netPay: { target: 142_000, sent: 1519.62, midRate: 93.4445, gap: { kind: "short", amount: -1259.87 }, land: { amount: 1533.1, basis: "provider_quote", provider: "Wise" } },
    });
    // Names never reach pricing.
    expect(JSON.stringify(mocks.price.mock.calls)).not.toContain("Asha");
    expect(JSON.stringify(mocks.target.mock.calls)).not.toContain("Asha");
  });

  it("scales the best option's own price when it isn't Wise, and says it's an estimate", async () => {
    mocks.ticker.mockResolvedValue([{ from: "USD", to: "INR", rate: 93.75, observedAt: "2026-11-18T10:00:00Z" }]);
    mocks.price.mockImplementation(async (_org: string, input: PriceCheckInput) => result(input, [row("xflow", "Xflow", input, 93.75, 1000, { basis: "published", partial: false, feeAmount: 10.67, feeCurrency: "USD", shortfall: 0, profileAssessment: { ...unconfirmed, status: "documented", priceApplicable: true } })], 93.75));
    const body = await (await POST(post({ sourceCurrency: "USD", amountSide: "receive", payouts: [{ id: "r1", amount: 150_000, currency: "INR", country: "IN" }] }))).json();
    expect(body.quotes[0]).toMatchObject({ status: "priced", netPay: { sent: 1600, gap: { kind: "short", amount: -1000, bps: 67 }, land: { amount: 1610.74, basis: "estimate", provider: "Xflow" } } });
  });

  it("gives no gap or send-to-land figure when the best figure leaves the fee out", async () => {
    mocks.ticker.mockResolvedValue([{ from: "GBP", to: "INR", rate: 118, observedAt: "2026-11-18T10:00:00Z" }]);
    mocks.session.mockResolvedValue({ user: { id: "USER", email: "fixture@test.invalid" }, organization: { id: "ORG", building: "company", entityCountry: "GB" }, role: "owner" });
    mocks.price.mockImplementation(async (_org: string, input: PriceCheckInput) => result(input, [row("revolut", "Revolut · UK Standard", input, 117.5, 0, { costComplete: false })], 118));
    const body = await (await POST(post({ sourceCurrency: "GBP", amountSide: "receive", payouts: [{ id: "r1", amount: 118_000, currency: "INR" }] }))).json();
    expect(body.quotes[0]).toMatchObject({ status: "estimate", reason: expect.stringMatching(/transfer fee isn’t included/), best: { feeIncluded: false }, netPay: { sent: 1000, gap: null, land: null } });
  });

  it("falls back to publicMidMarketRate when Wise's fxTicker has no quote for the pair", async () => {
    mocks.ticker.mockResolvedValue([]);
    mocks.publicRate.mockResolvedValue({ from: "SAR", to: "PKR", rate: 74.5, source: "ECB / Frankfurter", observedAt: "2026-11-18T10:00:00Z" });
    mocks.price.mockImplementation(async (_org: string, input: PriceCheckInput) => result(input, [row("remitly", "Remitly", input, 74.0, 500)], 74.5));
    const response = await POST(post({ sourceCurrency: "SAR", amountSide: "receive", payouts: [{ id: "r1", amount: 74_500, currency: "PKR", country: "PK" }] }));
    expect(response.status).toBe(200);
    const body = await response.json();
    expect(mocks.publicRate).toHaveBeenCalledWith("SAR", "PKR");
    expect(mocks.price).toHaveBeenCalledWith("ORG", expect.objectContaining({ sourceCurrency: "SAR", destinationCurrency: "PKR", amount: 1000 }));
    expect(body.quotes[0].netPay).toMatchObject({ target: 74_500, sent: 1000, midRate: 74.5, rateSource: "ECB / Frankfurter" });
    await POST(post({ sourceCurrency: "SAR", amountSide: "receive", payouts: [{ id: "r2", amount: 149_000, currency: "PKR", country: "PK" }] }));
    expect(mocks.publicRate).toHaveBeenCalledTimes(1);
  });

  it("never prices a net pay without a mid-market rate, and never treats a stablecoin as a dollar", async () => {
    // DAI: Wise quotes no stablecoin, so there's no rate, and USD → DAI is never assumed 1:1.
    const body = await (await POST(post({ sourceCurrency: "USD", amountSide: "receive", payouts: [{ id: "r1", amount: 500, currency: "DAI" }] }))).json();
    expect(body.quotes[0]).toMatchObject({ status: "no_price", reason: expect.stringMatching(/No mid-market rate for USD to DAI/) });
    expect(mocks.price).not.toHaveBeenCalled();
  });

  it("keeps the send-side cap, while net pay in a high-unit currency can run to millions", async () => {
    expect((await POST(post({ sourceCurrency: "USD", payouts: [{ id: "r1", amount: 50_000_000, currency: "IDR" }] }))).status).toBe(400);
    mocks.ticker.mockResolvedValue([{ from: "USD", to: "IDR", rate: 16_500, observedAt: "2026-11-18T10:00:00Z" }]);
    mocks.price.mockImplementation(async (_org: string, input: PriceCheckInput) => result(input, [row("wise", "Wise", input, 16_500, 160_000)], 16_500));
    const response = await POST(post({ sourceCurrency: "USD", amountSide: "receive", payouts: [{ id: "r1", amount: 50_000_000, currency: "IDR", country: "ID" }] }));
    expect(response.status).toBe(200);
    expect((await response.json()).quotes[0].netPay).toMatchObject({ sent: 3030.3, gap: { kind: "short" }, land: { basis: "estimate" } });
  });

  it("prices send-side sheets as before, at the amount in the sheet", async () => {
    mocks.price.mockImplementation(async (_org: string, input: PriceCheckInput) => result(input, [row("wise", "Wise", input, 93.75, 1000)], 93.75));
    const body = await (await POST(post({ sourceCurrency: "USD", payouts: [{ id: "r1", amount: 1700, currency: "INR", country: "IN" }] }))).json();
    expect(mocks.price).toHaveBeenCalledWith("ORG", expect.objectContaining({ amount: 1700 }));
    expect(body.quotes[0].netPay).toBeUndefined();
    expect(mocks.target).not.toHaveBeenCalled();
  });

  it("ranks a quote that arrives while the request runs, and drops an old one", async () => {
    const confirmed = { partial: false, feeAmount: 8, feeCurrency: "USD", profileAssessment: { ...unconfirmed, priceApplicable: true } };
    const body = { sourceCurrency: "USD", companyCountry: "US", payouts: [{ id: "r1", amount: 1000, currency: "INR", country: "IN" }] };
    mocks.price.mockImplementation(async (_org: string, input: PriceCheckInput) => {
      vi.setSystemTime(new Date("2026-11-18T10:01:03Z"));
      const observedAt = "2026-11-18T10:01:02Z";
      return result(input, [
        row("transfergo", "TransferGo", input, 93.75, 1500, { ...confirmed, observedAt }),
        row("wise", "Wise", input, 93.75, 1000, { ...confirmed, observedAt }),
      ], 93.75);
    });
    expect((await (await POST(post(body))).json()).quotes[0]).toMatchObject({ status: "priced", options: 2, spread: 500, best: { provider: "Wise" } });
    mocks.price.mockImplementation(async (_org: string, input: PriceCheckInput) => result(input, [row("wise", "Wise", input, 93.75, 1000, { ...confirmed, observedAt: "2026-11-17T10:00:00Z" })], 93.75));
    expect((await (await POST(post(body))).json()).quotes[0]).toMatchObject({ status: "no_price" });
  });

  it("prices as a company in the country it names, and never assumes one", async () => {
    const payouts = [{ id: "r1", amount: 1000, currency: "INR", country: "IN" }];
    mocks.price.mockImplementation(async (_org: string, input: PriceCheckInput) => result(input, [row("wise", "Wise", input, 118, 100)], 118));
    // A company approved through its work email has no country on file.
    mocks.session.mockResolvedValue({ user: { id: "USER", email: "fixture@test.invalid" }, organization: { id: "ORG", building: "payments", businessStatus: "approved", entityCountry: null }, role: "owner" });
    const missing = await POST(post({ sourceCurrency: "GBP", payouts }));
    expect(missing.status).toBe(400);
    expect((await missing.json()).error).toMatch(/country your company is in/);
    expect(mocks.limit).not.toHaveBeenCalled();
    expect(mocks.price).not.toHaveBeenCalled();
    expect((await POST(post({ sourceCurrency: "GBP", companyCountry: "GB", payouts }))).status).toBe(200);
    expect(mocks.price).toHaveBeenCalledWith("ORG", expect.objectContaining({ context: { profile: "business", country: "GB", direction: "send", purpose: "salary" } }));
  });

  it("blocks Personal workspaces from calling payroll pricing directly", async () => {
    mocks.session.mockResolvedValueOnce({
      user: { id: "USER", email: "bob@gmail.com", isAdmin: false },
      organization: { id: "ORG", building: "personal", businessStatus: "none", entityCountry: "IN" },
      role: "owner",
    });
    const response = await POST(post({ sourceCurrency: "USD", payouts: [{ id: "r1", amount: 1000, currency: "INR", country: "IN" }] }));
    expect(response.status).toBe(403);
    expect(mocks.price).not.toHaveBeenCalled();
  });
});
