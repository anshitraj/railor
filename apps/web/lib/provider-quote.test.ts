import { describe, expect, it } from "vitest";
import type { PriceRow } from "@railor/core";
import { transferAmount } from "./transfer-amount";
import { comparisonGap, priceQuery, type QuoteInput } from "./provider-quote";

const request: QuoteInput = { from: "USD", to: "INR", amount: "1000", profile: "business", method: "local_bank" };
const row: PriceRow = {
  providerName: "Example", providerSlug: "example", recipientAmount: 91919.75, basis: "published",
  feeCurrency: "USD", feeAmount: 3.50, rate: 92.2426, totalCostPct: 0.35, delivery: null, partial: false,
  source: { label: "Schedule" }, notes: [], observedAt: "2026-12-12T12:00:00Z",
};

describe("Provider comparison inputs", () => {
  it("uses the receiver's local bank details for a business getting paid in India", () => {
    expect(Object.fromEntries(new URLSearchParams(priceQuery(request)!))).toMatchObject({
      country: "IN", destinationCountry: "IN", direction: "receive", profile: "business",
      from: "USD", to: "INR", purpose: "services", paymentMethod: "local_bank", amount: "1000",
    });
  });
  it("drops the receiving method after swapping currencies", () => {
    const params = new URLSearchParams(priceQuery({ ...request, from:"INR", to:"USD", profile:"personal" })!);
    expect(params.has("paymentMethod")).toBe(false);
    expect(Object.fromEntries(params)).toMatchObject({direction:"send", country:"IN", destinationCountry:"US", purpose:"personal"});
  });
  it("accepts grouped amounts without silently scaling comma decimals by 10 or 100", () => {
    expect(transferAmount("1,234.56")).toEqual("1234.56");
    expect(transferAmount("1,23,456")).toEqual("123456");
    expect(transferAmount("12,50")).toEqual("12.50");
    expect(priceQuery({ ...request, amount: transferAmount("12,50,6") })).toBeNull();
  });
  it.each(["", "0", "-5", "0.001", "NaN", "100000000001"])("rejects invalid amount %s", amount => {
    expect(priceQuery({ ...request, amount })).toBeNull();
  });
});

describe("Provider payout difference", () => {
  it("compares the two displayed amounts and supports either order", () => {
    const other = { ...row, recipientAmount: 91781.39 };
    expect(comparisonGap([row, other], "INR")).toEqual({winner:0, amount:"₹138.36"});
    expect(comparisonGap([other, row], "INR")?.winner).toBe(1);
    expect(comparisonGap([row, row], "INR")?.winner).toBeNull();
  });
  it("never advertises savings for conflicting payment or delivery methods", () => {
    const via = (payIn: string, payOut: string) => ({ ...row, observedMethods: { payIn, payOut } });
    const bank = via("ACH", "Bank account");
    expect(comparisonGap([bank, via("Bank transfer", "BANK_DEPOSIT")], "INR")).not.toBeNull();
    expect(comparisonGap([bank, via("Card", "Bank account")], "INR")).toBeNull();
    expect(comparisonGap([bank, via("ACH", "Cash pickup")], "INR")).toBeNull();
  });
  it.each([
    ["ACH", "Zengin"], ["Faster Payments", "BEFTN"], ["Aani", "local bank transfer"],
    ["SEPA", "Zengin"], ["ACH", "SPEI"], ["ACH", "BI-FAST"], ["ACH", "PesaLink"],
  ])("compares domestic bank rails %s and %s only with compatible bank payments", (payIn, payOut) => {
    const quote = { ...row, observedMethods: { payIn, payOut } };
    const via = (funding: string, payout: string) => ({ ...row, observedMethods: { payIn: funding, payOut: payout } });
    expect(comparisonGap([quote, via("BANK_TRANSFER", "BANK_DEPOSIT")], "EUR")).not.toBeNull();
    expect(comparisonGap([quote, via("Balance", "Bank deposit")], "EUR")).toBeNull();
    expect(comparisonGap([quote, via("Bank", "Cash pickup")], "EUR")).toBeNull();
  });
  it("compares a calculated bank deposit only with compatible observed methods", () => {
    const assumed = { ...row, publishedMethods: { payIn: "Bank transfer", payOut: "Bank deposit" } };
    const observed = (payIn: string, payOut: string) => ({ ...row, providerSlug: "wise", basis: "live_public" as const, observedMethods: { payIn, payOut } });
    expect(comparisonGap([assumed, observed("ACH", "SPEI")], "MXN")).not.toBeNull();
    expect(comparisonGap([observed("Balance", "Bank deposit"), assumed], "MXN")).toBeNull();
    expect(comparisonGap([assumed, observed("ACH", "Cash pickup")], "MXN")).toBeNull();
  });
  it("does not present incomplete or incomparable figures as savings", () => {
    expect(comparisonGap([row], "INR")).toBeNull();
    for (const change of [{partial:true}, {feeAmount:null}, {costComplete:false}, {basis:"market_estimate" as const}, {missing:["FX spread"]}]) {
      expect(comparisonGap([row, {...row, ...change}], "INR")).toBeNull();
    }
  });
});
