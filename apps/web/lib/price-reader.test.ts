import { beforeEach, describe, expect, it, vi } from "vitest";
import { GET } from "../app/markdown/[...path]/route";
import { personalIndia, wiseBusinessGermany } from "./public-price-examples";
import { priceReaderRequest } from "./price-reader";
import { publicToolQuote } from "./public-tool-quote";

vi.mock("./public-tool-quote", () => ({ publicToolQuote: vi.fn() }));
const german = new URL(wiseBusinessGermany.href, "https://example.test").search;
const read = (suffix: string) => GET(new Request("https://example.test/markdown/prices.md" + suffix),
  { params: Promise.resolve({ path: ["prices.md"] }) });

describe("current price text alternatives", () => {
  beforeEach(() => vi.clearAllMocks());
  it("retains the exact profile, countries, provider and amount", () => {
    expect(priceReaderRequest(new URLSearchParams(german))).toMatchObject({
      route: { amount: 1000, from: "USD", to: "EUR" }, profile: "business", provider: "wise",
    });
    const query = new URL(personalIndia.href, "https://example.test").searchParams;
    expect(priceReaderRequest(query)).toMatchObject({ profile: "personal", provider: null });
  });

  it("rejects changed scope, ambiguous inputs and unexpected parameters before any work", async () => {
    for (const query of [german + "&amount=2000", german + "&paymentMethod=card", german + "&session=example",
      german.replace("send", "receive"), german.replace("=DE", "=FR"), german.replace("1000", "Infinity")]) {
      expect((await read(query)).status).toBe(400);
    }
    expect(publicToolQuote).not.toHaveBeenCalled();
  });

  it("does not cache failures or substitute a different provider", async () => {
    expect((await read(german)).status).toBe(503);
    const now = Date.now(), observedAt = new Date(now).toISOString();
    const row = {
      providerSlug: "wise", providerName: "Test Provider", basis: "live_public" as const, observedAt,
      source: { label: "Example calculator" }, feeAmount: 5, feeCurrency: "USD", recipientAmount: 796,
      rate: .8, totalCostPct: null, delivery: null, partial: false, notes: [],
    };
    const query = new URL(personalIndia.href, "https://example.test").search;
    vi.mocked(publicToolQuote).mockResolvedValue({ data: {
      input: { sourceCurrency: "USD", destinationCurrency: "INR", destinationCountry: "IN", amount: 1000, includeMarket: true },
      rows: [row], unavailable: [], reference: null, generatedAt: observedAt,
    }, now });
    const result = await read(query);
    expect(result.headers.get("cache-control")).toContain("no-store");
    const text = await result.text();
    for (const value of ["Test Provider", "796 INR", "5 USD", observedAt, "Example calculator"]) expect(text).toContain(value);
    expect(await (await read(query + "&provider=different")).text()).not.toContain("Test Provider");
  });
});
