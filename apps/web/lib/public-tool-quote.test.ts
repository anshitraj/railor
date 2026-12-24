import { beforeEach, describe, expect, it, vi } from "vitest";
import { publicToolQuote } from "./public-tool-quote";

const { allow, check } = vi.hoisted(() => ({ allow: vi.fn(), check: vi.fn() }));
vi.mock("server-only", () => ({}));
vi.mock("next/headers", () => ({ headers: async () => new Headers() }));
vi.mock("./rate-limit", () => ({ requestIdentityFromHeaders: () => "example", consumeLimit: allow }));
vi.mock("./pricing", () => ({
  parsePriceQuery: (query: URLSearchParams) => Object.fromEntries(query),
  runPriceCheck: check,
}));

const route = { from: "USD", to: "EUR", amount: 500 };
const input = {
  amount: 500, sourceCurrency: "USD", destinationCurrency: "EUR", destinationCountry: "DE",
  includeMarket: true, context: { country: "US", profile: "business", direction: "send", purpose: "services" },
};

describe("server-rendered public prices", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    allow.mockResolvedValue(true);
  });

  it("performs one guest check, omitting account, promotion and directory material", async () => {
    const observedAt = new Date().toISOString();
    const row = {
      providerSlug: "wise", providerName: "Test provider", basis: "live_public", observedAt,
      feeAmount: 5, feeCurrency: "USD", rate: .8, recipientAmount: 396, costComplete: true,
    };
    check.mockResolvedValueOnce({
      input, generatedAt: observedAt, reference: null, rows: [
        { ...row, basis: "exact", providerSlug: "private" },
        { ...row, providerSlug: "xoom", reportedDiscount: true },
        row,
      ], platformQuotes: [{}], marketCoverage: {}, unavailable: [{ providerSlug: "private" }],
    });
    const snapshot = await publicToolQuote(route);
    expect(check).toHaveBeenCalledTimes(1);
    expect(check).toHaveBeenCalledWith(null, expect.objectContaining({
      from: "USD", to: "EUR", amount: "500", profile: "business", market: "1", destinationCountry: "DE",
    }), { compact: true });
    expect(snapshot?.data).toEqual({ input, generatedAt: observedAt, reference: null, rows: [row], unavailable: [] });
  });

  it("obeys the minute and daily limits and rejects mismatched responses", async () => {
    allow.mockResolvedValueOnce(false).mockResolvedValueOnce(true).mockResolvedValueOnce(false);
    expect(await publicToolQuote(route)).toBeUndefined();
    expect(await publicToolQuote(route)).toBeUndefined();
    expect(check).not.toHaveBeenCalled();
    check.mockResolvedValueOnce({ input: { ...input, amount: 1 }, rows: [] });
    expect(await publicToolQuote(route)).toBeUndefined();
  });

  it("does no paid work for text readers and omits published estimates", async () => {
    const observedAt = new Date().toISOString();
    const context = { ...input.context, profile: "personal", purpose: "personal" };
    check.mockResolvedValueOnce({
      input: { ...input, context }, generatedAt: observedAt, reference: null,
      rows: [{ providerSlug: "test", basis: "published", recipientAmount: 500, observedAt }],
    });
    const snapshot = await publicToolQuote(route, "personal");
    expect(check).toHaveBeenCalledWith(null, expect.objectContaining({ profile: "personal" }), { compact: true, paidWork: false });
    expect(snapshot?.data.rows).toEqual([]);
  });
});
