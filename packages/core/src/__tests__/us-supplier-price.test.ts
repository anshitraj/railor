import { describe, expect, it, vi } from "vitest";
import { usSupplierPrice, usSupplierEvidence } from "../public-pricing/us-supplier-price.js";
import type { PriceCheckInput } from "../pricing.js";

const input: PriceCheckInput = {
  sourceCurrency: "USD", destinationCurrency: "EUR", destinationCountry: "DE", amount: 1000,
  context: { country: "US", direction: "send", profile: "business", purpose: "services" },
};
const now = new Date("2026-11-15T09:00:00Z");
const price = { transferFee: 3, amountInfo: { amount: 1997, scale: 2 }, rateInfo: { rate: 2, scale: 4 } };
const response = (changes: object = {}) => Response.json({
  currencyFrom: "USD", currencyTo: "EUR", type: "SELL", amountInfo: { amount: 1000, scale: 2 },
  currencyFair: price, statusMessage: null, paymentMethods: null, smartRates: { isFTTSmartRate: false },
  ...changes,
}, { status: 201 });

describe("US business supplier transfers with domestic ACH funding", () => {
  it("uses the net bank payout once and reports the USD fee equivalent", async () => {
    const fetcher = vi.fn(async () => response());
    const row = await usSupplierPrice(input, fetcher, now);
    expect(fetcher).toHaveBeenCalledWith("https://api.currencyfair.com/comparisonQuotes", expect.objectContaining({
      method: "POST", body: JSON.stringify({ currencyFrom: "USD", currencyTo: "EUR", type: "SELL",
        amountInfo: { amount: "1000", scale: 2 } }),
    }));
    expect(row).toMatchObject({ feeAmount: 1.5, feeCurrency: "USD", recipientAmount: 1997, partial: true,
      fundingLabel: "US bank transfer (ACH)", expiresAt: "2026-11-15T09:03:00.000Z" });
    expect(usSupplierEvidence(input, row!)?.bankFunding?.url).toContain("ACH-and-wire");
    expect(row!.observedMethods?.payIn).toBe("");
    expect(usSupplierEvidence(input, { ...row!, paymentMethods: ["wire"] })).toBeNull();
    expect(usSupplierEvidence(input, { ...row!, observedMethods: { payIn: "ACH", payOut: "Bank deposit" } })).toBeNull();
    expect(usSupplierEvidence(input, { ...row!, recipientAmount: 2000 })).toBeNull();
    expect(usSupplierEvidence(input, { ...row!, reportedDiscount: true })).toBeNull();
  });
  it("does not generalize to different origins, wire funding or unmatched routes", async () => {
    const fetcher = vi.fn(async () => response());
    for (const change of [
      { destinationCountry: "GB" }, { amount: 10001 }, { context: { ...input.context, country: "CA" } },
      { context: { ...input.context, paymentMethod: "wire" } },
    ]) {
      expect(await usSupplierPrice({ ...input, ...change } as PriceCheckInput, fetcher, now)).toBeNull();
    }
    expect(fetcher).not.toHaveBeenCalled();
  });
  it.each([
    ["IDR", "ID"], ["INR", "IN"], ["PHP", "PH"], ["MXN", "MX"], ["VND", "VN"], ["KRW", "KR"],
  ])("skips suspended US payouts to %s even if the calculator returns a valid quote", async (destinationCurrency, destinationCountry) => {
    const fetcher = vi.fn(async () => response({ currencyTo: destinationCurrency }));
    expect(await usSupplierPrice({ ...input, destinationCurrency, destinationCountry }, fetcher, now)).toBeNull();
    expect(fetcher).not.toHaveBeenCalled();
  });
  it.each([
    { currencyTo: "GBP" }, { amountInfo: { amount: 10, scale: 2 } }, { type: "BUY" },
    { smartRates: { isFTTSmartRate: true } }, { statusMessage: "unavailable" }, { paymentMethods: ["card"] },
    { currencyFair: { ...price, transferFee: 4 } },
    { currencyFair: { ...price, amountInfo: { amount: 1997.01, scale: 2 } } },
  ])("rejects mismatched, unreconciled or promotional responses %#", async change => {
    expect(await usSupplierPrice(input, async () => response(change), now)).toBeNull();
  });
});
