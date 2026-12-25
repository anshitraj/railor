import { describe, expect, it } from "vitest";
import { comparePrices, type PriceCheckInput, type PriceRow } from "../pricing.js";
import { wiseQuoteToUnified } from "../payments/adapters/wise.js";
import type { UnifiedQuote } from "../unified.js";
import { isActionableCompleteQuote, isCompleteLivePublicQuote } from "../public-pricing/live-completeness.js";

const now = new Date("2026-10-11T09:00:00.000Z");
const input: PriceCheckInput = {
  sourceCurrency: "USD", destinationCurrency: "INR", destinationCountry: "IN", amount: 1000,
  context: { country: "US", profile: "personal", purpose: "personal", direction: "send" },
};
const offline: typeof fetch = async () => new Response(null, { status: 503 });

function calculator(to: string, option = {}, quote = {}): typeof fetch {
  const rate = to === "INR" ? 90 : 0.92;
  const scope = { sourceCurrency: "USD", targetCurrency: to, sourceAmount: input.amount };
  return async url => {
    if (String(url).endsWith("/v3/quotes")) return Response.json({
      ...scope, rate, paymentOptions: [{
        ...scope, targetAmount: (input.amount - 5) * rate, payIn: "BANK_TRANSFER", payOut: "BANK_TRANSFER",
        allowedProfileTypes: ["PERSONAL"], disabled: false, fee: { total: 5 }, ...option,
      }], ...quote,
    });
    if (String(url).includes("api.taptapsend.com/api/fxRates")) return Response.json({
      availableCountries: [{ isoCountryCode: "US", currency: "USD", corridors: [{
        isoCountryCode: to === "INR" ? "IN" : "DE", currency: to, fxRate: String(rate),
        feeSchedule: { type: "standard", flatFee: "2" },
      }] }],
    });
    return offline(url);
  };
}

function testQuote(changes: Partial<PriceRow> = {}): PriceRow {
  return {
    providerSlug: "xoom", providerName: "Xoom", basis: "live_public", partial: true,
    rate: 90, feeAmount: 1, feeCurrency: "USD", recipientAmount: 89910, totalCostPct: null,
    product: { id: "xoom:usd-inr-bank", label: "US bank transfer" },
    paymentMethods: ["local_bank", "transfer_service"], side: "payer", senderCountry: "US",
    observedMethods: { payIn: "Bank account", payOut: "Bank deposit" }, delivery: null,
    observedAt: now.toISOString(), source: { label: "Test calculator", url: "https://example.com" },
    notes: [], ...changes,
  };
}

describe("personal send price evidence", () => {
  it.each([["INR", "IN"], ["EUR", "DE"]] as const)("shows complete USD to %s public prices while eligibility remains unconfirmed", async (to, destinationCountry) => {
    const result = await comparePrices({ ...input, destinationCurrency: to, destinationCountry }, { fetcher: calculator(to), now });
    for (const providerSlug of ["wise", "taptap-send"]) {
      const row = result.rows.find(r => r.providerSlug === providerSlug && r.basis === "live_public");
      expect(row, providerSlug).toMatchObject({
        costComplete: true, partial: false, shortfall: null,
        profileAssessment: { status: "unconfirmed", priceApplicable: true },
      });
      expect(row!.totalCostPct).toBe(providerSlug === "wise" ? 0.5 : 0.2);
      expect(row!.missing?.length ?? 0).toBe(0);
      if (providerSlug === "taptap-send") expect(row!.notes).toContain("Confirm the delivery method in Taptap Send.");
      expect(isCompleteLivePublicQuote(row!)).toBe(true);
    }
  });

  it.each([
    { senderCountry: "GB" }, { feeCurrency: "GBP" }, { feeAmount: null }, { rate: null },
    { costComplete: false }, { missing: ["Transfer fee"] }, { side: "recipient" as const },
    { paymentMethods: ["card" as const] }, { recipientAmount: 85000 },
    { observedMethods: { payIn: "Debit card", payOut: "Bank deposit" } }, { observedMethods: undefined },
    { expiresAt: now.toISOString() }, { observedAt: "2026-10-11T04:00:00Z" },
    { observedAt: "2026-10-12T09:00:00Z" },
  ])("leaves a mismatched or incomplete price out of the comparison %j", async changes => {
    const result = await comparePrices({ ...input, context: { ...input.context!, paymentMethod: "local_bank" } },
      { now, fetcher: offline, guestCalculators: async () => [testQuote(changes)] });
    const row = result.rows.find(r => r.providerSlug === "xoom")!;
    expect(row).toMatchObject({ partial: true, shortfall: null, profileAssessment: { priceApplicable: false } });
    if ("senderCountry" in changes) expect(row.profileAssessment?.status).toBe("not_supported");
  });

  it.each([
    { reportedDiscount: true }, { feeItems: [{ label: "Discount", amount: -1 }] },
    { publicOffer: { kind: "first_transfer" as const, fundingMethod: "Bank", payoutMethod: "Bank", displayUntil: "2026-10-11T09:10:00Z" } },
  ])("keeps promotional observations out of ordinary rankings %j", async offer => {
    const result = await comparePrices(input, { fetcher: offline, now, guestCalculators: async () => [testQuote(offer)] });
    const row = result.rows.find(r => r.providerSlug === "xoom")!;
    expect(row).toMatchObject({ ...offer, partial: true, shortfall: null });
    expect(isActionableCompleteQuote(row)).toBe(true);
  });

  it.each([
    [{ sourceAmount: 900 }, {}], [{ targetCurrency: "EUR" }, {}], [{}, { sourceCurrency: "GBP" }],
    [{}, { targetCurrency: "EUR" }], [{}, { sourceAmount: 900 }], [{ allowedProfileTypes: ["BUSINESS"] }, {}],
  ])("rejects Wise echoes for a different amount or currency %j %j", async (option, quote) => {
    const result = await comparePrices(input, { fetcher: calculator("INR", option, quote), now });
    expect(result.rows.some(row => row.providerSlug === "wise" && row.basis === "live_public")).toBe(false);
    expect(result.reference).toBeNull();
  });

  it.each([
    { allowedProfileTypes: undefined }, { disabled: true, payIn: "BALANCE" },
    { fee: { total: 5, discount: 1 } }, { targetAmount: 88000 }, { fee: {} },
  ])("does not promote restricted or conditional Wise options %j", async option => {
    const result = await comparePrices(input, { fetcher: calculator("INR", option), now });
    const row = result.rows.find(row => row.providerSlug === "wise" && row.basis === "live_public");
    expect(row).toMatchObject({ partial: true, shortfall: null, profileAssessment: { status: "unconfirmed", priceApplicable: false } });
    if (option.fee?.discount) expect(row?.reportedDiscount).toBe(true);
  });

  it("keeps an unverified bank product separate from a priced account", async () => {
    const result = await comparePrices({ ...input, destinationCountry: "GB" }, { fetcher: calculator("INR"), now });
    expect(result.rows.find(row => row.providerSlug === "wise")).toMatchObject({
      partial: true, costComplete: true, shortfall: null,
      profileAssessment: { status: "unconfirmed", priceApplicable: false },
    });
  });

  it("keeps prior Xoom product evidence out of actionable public prices", () => {
    const legacy = testQuote({ costComplete: false, partial: true });
    expect(isCompleteLivePublicQuote(legacy)).toBe(true);
    expect(isActionableCompleteQuote(legacy)).toBe(false);
  });
});

describe("business send calculator evidence", () => {
  const check = (option = {}, quote = {}) => comparePrices({
    ...input, context: { country: "US", profile: "business", purpose: "services", direction: "send" },
  }, { fetcher: calculator("INR", { allowedProfileTypes: ["BUSINESS"], ...option }, quote), now })
    .then(result => result.rows.find(row => row.providerSlug === "wise" && row.basis === "live_public"));

  it("uses the scoped business price without assuming that the sender has been approved", async () => {
    expect(await check()).toMatchObject({
      requestedProfile: "business", observedMethods: { payIn: "BANK_TRANSFER", payOut: "BANK_TRANSFER" },
      optionScope: { from: "USD", to: "INR", amount: 1000, profile: "business" },
      partial: false, costComplete: true, shortfall: null, profileAssessment: { status: "unconfirmed", priceApplicable: true,
        verification: [expect.stringMatching(/remaining transfer limits/)] },
    });
    expect(await check({ targetAmount: 1_500_001 }, { rate: 1_500_001 / 995 })).toMatchObject({
      partial: true, shortfall: null, profileAssessment: { status: "unconfirmed", priceApplicable: false },
    });
  });

  it.each([
    { allowedProfileTypes: undefined }, { disabled: true }, { payIn: "BALANCE" },
    { payIn: "DEBIT" }, { sourceAmount: undefined }, { allowedProfileTypes: ["PERSONAL"] },
  ])("requires an enabled, explicitly matched bank option %j", async option => {
    const result = await check(option);
    expect(result?.optionScope).toBeUndefined();
    expect(result?.profileAssessment?.priceApplicable).not.toBe(true);
  });
  it("requires matching terms on both the option and parent quote", async () => {
    expect((await check({}, { targetCurrency: undefined }))?.optionScope).toBeUndefined();
  });
});

describe("connected quote request matching", () => {
  const account: UnifiedQuote = {
    providerSlug: "wise", sourceAsset: "USD", destinationCurrency: "INR", destinationCountry: "IN",
    amount: 1000, recipientAmount: 89100, exchangeRate: "90", feeAmount: 10, feeCurrency: "USD",
    accountContext: "customer_connected", quoteType: "live", costPartial: false, verificationType: "provider_reported",
    observedAt: now.toISOString(), quotedAt: now.toISOString(),
  };
  const check = (over: Partial<UnifiedQuote>) => comparePrices(input, {
    now, fetcher: calculator("INR"), connectedQuotes: async () => [{
      providerSlug: "wise", providerName: "Wise", quote: { ...account, ...over },
    }],
  });

  it("exposes a valid account quote once and keeps it distinct from the public calculator", async () => {
    const result = await check({});
    expect(result.rows.filter(r => r.providerSlug === "wise")).toMatchObject([{ basis: "exact", recipientAmount: 89100 }]);
  });

  it.each([
    { amount: 995 }, { sourceAsset: "EUR" }, { destinationCurrency: "CAD" }, { destinationCountry: "GB" },
    { providerSlug: "other" }, { quoteType: "historical" as const }, { accountContext: "public_published" as const },
  ])("rejects a mismatched account result and identifies any fallback as public %j", async changes => {
    const result = await check(changes);
    expect(result.rows.some(r => r.basis === "exact")).toBe(false);
    expect(result.unavailable.find(r => r.providerSlug === "wise")?.reason).toContain("matching live quote");
    expect(result.rows.find(r => r.providerSlug === "wise")).toMatchObject({ basis: "live_public", recipientAmount: 89550 });
  });

  it("rejects a wrong amount before a provider response can be relabeled with the requested amount", () => {
    const request = { sourceAsset: "USD", destinationCurrency: "INR", amount: 1000 };
    const body = {
      sourceCurrency: "USD", targetCurrency: "INR", sourceAmount: 1000, rate: 90,
      paymentOptions: [{ payIn: "BANK_TRANSFER", payOut: "BANK_TRANSFER", disabled: false,
        sourceAmount: 900, targetAmount: 81000, fee: { total: 0 } }],
    };
    expect(() => wiseQuoteToUnified(body, request, "customer_connected", now)).toThrow("different transfer");
  });
});
