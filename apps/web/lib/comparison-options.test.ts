import { describe, expect, it } from "vitest";
import type { PriceCheckResult, PriceRow } from "@railor/core";
import { fxCostLabel, isFxMarginOnly, businessRateReferences, comparisonFeeSchedules, comparisonOptions, chooseProviders, chooseComparison, selectableFees } from "./comparison-options";
import { comparisonGap, type QuoteInput } from "./provider-quote";

const now = Date.parse("2026-06-04T14:00:00Z");
const input: QuoteInput = { from: "USD", to: "EUR", amount: "1000", profile: "business", direction: "send", method: "any" };
const response = (rows: PriceRow[]): PriceCheckResult => ({
  input: { sourceCurrency: "USD", destinationCurrency: "EUR", amount: 1000, destinationCountry: "DE", includeMarket: true,
    context: { direction: "send", country: "US", purpose: "services", profile: "business" } },
  reference: null, generatedAt: new Date(now).toISOString(), unavailable: [], rows,
});
const price = (name: string, payout: number, patch: Partial<PriceRow> = {}) => ({
  providerName: name, providerSlug: name.toLowerCase(), basis: "published", rate: .9, feeAmount: 5, feeCurrency: "USD",
  partial: false, costComplete: true, recipientAmount: payout, delivery: "2 business days", senderCountry: "US",
  observedAt: new Date(now).toISOString(), source: { label: "Test calculator", url: "https://example.test" }, notes: [],
  profileAssessment: { status: "documented", priceApplicable: true }, ...patch,
} as PriceRow);
const unconfirmed = { status: "unconfirmed", priceApplicable: false } as PriceRow["profileAssessment"];
const corporate = price("OFX", 891, {
  basis: "live_public", costComplete: false, partial: true, profileAssessment: unconfirmed,
  product: { id: "ofx:us-eur-corporate", label: "Business" },
});
const bank = price("Wise", 900, {
  basis: "live_public", partial: true, profileAssessment: unconfirmed, requestedProfile: "business",
  optionScope: { from: "USD", to: "EUR", amount: 1000, profile: "business" },
  observedMethods: { payIn: "BANK_TRANSFER", payOut: "BANK_TRANSFER" },
});

describe("provider choices", () => {
  it("only identifies the full cost embedded in FX when all items reconcile", () => {
    const margin = price("Sample", 0, { publishedFeeOnly: true, partial: true, costComplete: false,
      recipientAmount: null, rate: null, feeAmount: 7, feeBreakdown: "Margin",
      feeItems: [{ label: "Margin", amount: 7, includedInRate: true }] });
    expect(isFxMarginOnly(margin)).toBe(true);
    expect(fxCostLabel(margin)).toBe("FX margin");
    const conversion = { ...margin, feeItems: [], publishedFeeKind: "conversion" as const };
    expect(fxCostLabel(conversion)).toBe("FX fee");
    expect(fxCostLabel({ ...conversion, publishedFeeOnly: undefined })).toBeNull();
    expect(fxCostLabel({ ...conversion, publishedFeeKind: undefined })).toBeNull();
    expect(comparisonFeeSchedules(response([conversion]), input, now, [])[0]?.fxLabel).toBe("FX fee");
    expect(isFxMarginOnly({ ...margin, feeAmount: 9 })).toBe(false);
    expect(isFxMarginOnly({ ...margin, feeItems: [] })).toBe(false);
    expect(isFxMarginOnly({ ...margin, feeItems: [{ label: "Transfer fee", amount: 7 }] })).toBe(false);
    expect(isFxMarginOnly({ ...margin, recipientAmount: 999 })).toBe(false);
    expect(comparisonFeeSchedules(response([margin]), input, now, [])[0]?.margin).toBe(true);
  });

  it("keeps bank fee choices outside payout ranking and respects an explicit provider selection", () => {
    const fee = price("Bank", 0, { publishedFeeOnly: true, partial: true, costComplete: false, recipientAmount: null,
      rate: null, feeBreakdown: "Standard wire charge", paymentMethods: ["wire"], profileAssessment: unconfirmed });
    const local = { ...fee, providerSlug: "local", providerName: "Local", feeAmount: 0, feeBreakdown: "Local payment charge, FX extra" };
    const result = response([bank, corporate, fee, local, { ...fee, providerSlug: "bad", feeAmount: -1 },
      { ...fee, providerSlug: "other", senderCountry: "GB" },
      { ...fee, providerSlug: "expired", expiresAt: new Date(now - 1).toISOString() },
      { ...fee, providerSlug: "illustration", rate: 2, recipientAmount: 999 },
      { ...fee, providerSlug: "unsourced", feeBreakdown: "" },
      { ...fee, providerSlug: "unsupported", profileAssessment: { ...unconfirmed!, status: "not_supported" } },
      { ...fee, providerSlug: "mismatch", optionScope: { from: "USD", to: "EUR", amount: 3, profile: "business" } }]);
    const prices = comparisonOptions(result, input, now);
    const fees = selectableFees(result, input, now, prices);
    expect(prices).toEqual([corporate, bank]);
    expect(fees).toEqual([fee, local]);
    expect(selectableFees(result, { ...input, amount: "901" }, now, prices)).toEqual([]);
    expect(chooseComparison(prices, fees, ["", ""])).toMatchObject({ rows: [corporate, bank], comparingFees: false });
    const selected = chooseComparison(prices, fees, ["bank", "local"]);
    expect(selected).toMatchObject({ rows: [fee, local], substituted: false, comparingFees: true });
    expect(comparisonGap(selected.rows, "EUR")).toBeNull();
    expect(chooseComparison([bank], fees, ["wise", "bank"]).rows).toEqual([bank, fee]);
    expect(chooseComparison([], fees, ["", ""]).rows).toEqual([fee, local]);
    expect(comparisonFeeSchedules(result, input, now, [...prices, ...selected.rows]).some(r => r.slug === "local")).toBe(false);
  });

  it("shares only unranked business references with the FX monitor", () => {
    const route = { from: "USD", to: "EUR", amount: 1000 };
    const result = response([bank, corporate, price("Published", 800), price("Private", 750, { basis: "exact" })]);
    expect(businessRateReferences(result, route, now)).toEqual([corporate, bank]);
    expect(businessRateReferences(result, { ...route, amount: 999 }, now)).toEqual([]);
    expect(businessRateReferences(result, route, now + 8_000_000)).toEqual([]);
  });
  it("isolates published charges from payouts, even if the provider rate is missing", () => {
    const fee = price("Example", 900, { partial: true, rate: null, notes: ["Fee: From USD 5."],
      profileAssessment: unconfirmed, missing: ["FX spread"] });
    const data = response([fee, fee, price("Free", 0, { partial: true, feeAmount: 0 }),
      price("Stale", 0, { partial: true, expiresAt: new Date(now).toISOString() }),
      price("Unsupported", 0, { partial: true, profileAssessment: { ...unconfirmed!, status: "not_supported" } }),
      price("Conflict", 0, { partial: true, webChecks: [{ state: "contradicted" }] as PriceRow["webChecks"] }),
      price("Wrong", 0, { partial: true, senderCountry: "CA" })]);
    const choices = comparisonOptions(data, input, now);
    expect(choices).toEqual([]);
    const fees = comparisonFeeSchedules(data, input, now, choices);
    expect(fees).toMatchObject([{ slug: "example", amount: 5, terms: "From USD 5.", currency: "USD", missing: "FX spread" }]);
    expect(fees[0]).not.toHaveProperty("recipientAmount");
    expect(fees[0]).not.toHaveProperty("rate");
    expect(comparisonFeeSchedules(data, { ...input, amount: "501" }, now, [])).toEqual([]);
    expect(comparisonFeeSchedules(data, input, now, [fee])).toEqual([]);
  });

  it("shows one eligible answer when the second provider has no amount", () => {
    const row = price("Alpha", 850);
    const choices = comparisonOptions(response([row, price("Unavailable", 0)]), input, now);
    expect(choices).toEqual([row]);
    expect(chooseProviders(choices, ["missing", ""])).toEqual({ rows: [row], substituted: true });
    expect(comparisonGap(choices, "EUR")).toBeNull();
  });

  it("sorts complete payouts first and keeps calculator references out of savings", () => {
    const higher = price("Beta", 880), lower = price("Alpha", 870);
    const choices = comparisonOptions(response([bank, lower, corporate, higher]), input, now);
    expect(choices).toEqual([higher, lower, corporate, bank]);
    expect(comparisonGap(choices.slice(0, 2), "EUR")?.winner).toBe(0);
    expect(comparisonGap(choices.slice(2), "EUR")).toBeNull();
    expect(comparisonGap([bank, higher], "EUR")).toBeNull();
    expect(chooseProviders(choices, ["wise", "missing"])).toEqual({ rows: [bank, higher], substituted: true });
    expect(chooseProviders(choices, ["ofx", "ofx"]).rows).toEqual([corporate, higher]);
    expect(chooseProviders(choices, ["", "beta"]).rows).toEqual([lower, higher]);
  });

  it("prefers an eligible price to another product from the same provider", () => {
    const valid = price("Wise", 880);
    expect(comparisonOptions(response([bank, valid, price("WISE", 850)]), input, now)).toEqual([valid]);
  });

  it("keeps an exact-scope TransferGo business reference outside savings and hides mismatches", () => {
    const row = price("TransferGo", 870, { ...bank, providerName: "TransferGo Business", providerSlug: "transfergo",
      observedMethods: { payIn: "Bank transfer", payOut: "Mobile wallet" },
      product: { id: "transfergo:us-de-business", label: "TransferGo Business" } });
    expect(comparisonOptions(response([row]), input, now)).toEqual([row]);
    expect(comparisonGap([row, bank], "EUR")).toBeNull();
    for (const patch of [{ optionScope: undefined }, { reportedDiscount: true }, { observedMethods: undefined },
      { product: { id: "transfergo:us-de", label: "Consumer" } }]) {
      expect(comparisonOptions(response([{ ...row, ...patch }]), input, now)).toEqual([]);
    }
  });

  it("shows an exact-country business wire before fees without claiming savings", () => {
    const row = price("Airwallex", 910, { senderCountry: "GB", basis: "live_public", product: {
      id: "airwallex:gb-swift-fx", label: "Business wire" }, paymentMethods: ["wire"], feeAmount: null, feeCurrency: null,
      profileAssessment: unconfirmed, partial: true, costComplete: false });
    const check = (r: PriceRow) => {
      const data = response([r]);
      data.input = { ...data.input, sourceCurrency: "GBP", destinationCurrency: "GHS", destinationCountry: "GH",
        context: { ...data.input.context!, country: "GB" } };
      return comparisonOptions(data, { ...input, from: "GBP", to: "GHS" }, now);
    };
    expect(check(row)).toEqual([row]);
    expect(comparisonGap([row, bank], "GHS")).toBeNull();
    expect(check({ ...row, senderCountry: "US" })).toEqual([]);
    expect(check({ ...row, product: { id: "airwallex:us-swift-fx", label: "US" } })).toEqual([]);
    expect(check({ ...row, paymentMethods: ["wire", "local_bank"] })).toEqual([]);
    expect(check({ ...row, feeAmount: 0 })).toEqual([]);
  });

  it("rejects contradictory, expired, promoted, unpriced and mismatched responses", () => {
    const changed = (patch: Record<string, unknown>) => ({ ...bank, ...patch }) as PriceRow;
    for (const row of [
      changed({ observedAt: new Date(now + 1).toISOString() }), changed({ observedAt: new Date(now - 7_200_000).toISOString() }),
      changed({ expiresAt: new Date(now).toISOString() }), changed({ feeItems: [{ amount: -1 }] }),
      changed({ source: { label: "No public URL" } }), changed({ profileAssessment: { status: "not_supported" } }),
      changed({ requestedProfile: "personal" }), changed({ optionScope: { ...bank.optionScope, amount: 2 } }),
      changed({ observedMethods: { payIn: "CASH", payOut: "BANK_TRANSFER" } }),
      changed({ webChecks: [{ state: "contradicted" }] }), changed({ publicOffer: { displayUntil: new Date(now+1000).toISOString() } }),
      changed({ rate: Infinity }), changed({ recipientAmount: NaN }), changed({ feeAmount: -1 }),
      { ...corporate, product: { id: "ofx:us-eur", label: "Personal" } },
      { ...corporate, senderCountry: "GB" },
    ]) expect(comparisonOptions(response([row]), input, now)).toHaveLength(0);
    for (const patch of [{ amount: "500" }, { from: "CAD" }, { to: "GBP" }, { profile: "personal" }]) {
      expect(comparisonOptions(response([bank, corporate]), { ...input, ...patch } as QuoteInput, now)).toEqual([]);
    }
  });
});
