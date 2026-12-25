import { describe, expect, it } from "vitest";
import { indiaReceivingAssessment } from "../public-pricing/receiving-products.js";
import { PUBLISHED_PRICING, type PriceCheckInput } from "../pricing.js";

/**
 *   Zendt (2026-12-25) includes GST in the 0.5% global account fee.
 *   Dodo Payments (2026-11-29) — Standard plan 4% + USD 0.40 on US cards; INR payouts are
 *     discontinued, so the row stays partial (USD payout fee + bank FX missing).
 */
const base: PriceCheckInput = { sourceCurrency: "USD", destinationCurrency: "INR", destinationCountry: "IN", amount: 1000, context: { profile: "freelancer", country: "IN", direction: "receive", purpose: "services", paymentMethod: "local_bank" } };
const schedule = (slug: string) => PUBLISHED_PRICING.find((item) => item.slug === slug)!;

describe("Zendt and Dodo Payments schedules", () => {
  it.each([
    [500, 2.50, .38],
    [1000, 5, .76],
    [1700, 8.50, 1.30],
    [4000, 20, 3.05],
    [10000, 50, 7.63],
  ])("USD %d: Zendt includes GST once in the global account fee", (amount, fee, gst) => {
    const charge = schedule("zendt").fee({ ...base, amount }, amount)!;
    expect(charge).toMatchObject({ amount: fee, currency: "USD", feeItems: [
      { label: "Provider fee", amount: Math.round((fee - gst) * 100) / 100 },
      { label: "Included GST (18%)", amount: gst, tax: true },
    ] });
    expect(charge.feeItems?.reduce((sum, item) => sum + item.amount, 0)).toBeCloseTo(fee);
  });

  it("Zendt is not marked partial and includes no hidden FX margin", () => {
    const zendt = schedule("zendt");
    expect(zendt.partial).toBeFalsy();
    expect(zendt.taxIncluded).toBe(true);
    expect(zendt.taxNote).toMatch(/includes GST/);
  });

  it.each([
    ["USD", "local_bank", true], ["GBP", "local_bank", true], ["EUR", "wire", true], ["CAD", "wire", true],
    ["AUD", "local_bank", true], ["AED", "local_bank", false], ["AED", "wire", true], ["JPY", "wire", true],
    ["PHP", "wire", false], ["USD", "card", false], ["GBP", "transfer_service", false],
  ] as const)("Zendt supports %s via %s only when both sources agree", (currency, paymentMethod, allowed) => {
    const context = { ...base.context!, paymentMethod };
    const input = { ...base, sourceCurrency: currency, context };
    const zendt = schedule("zendt");
    const assessment = indiaReceivingAssessment("zendt", context, input);
    expect(zendt.appliesTo(input) === null).toBe(allowed);
    expect(assessment?.priceApplicable).toBe(allowed);
    if (allowed) {
      expect(zendt.fee(input, input.amount)?.payMethods).toContain(paymentMethod);
      expect(assessment?.fees).toContain("includes GST");
    }
  });

  it("keeps SWIFT-only amounts out of local accounts and personal or sender rankings", () => {
    const zendt = schedule("zendt");
    const input = { ...base, sourceCurrency: "SGD", context: { ...base.context!, paymentMethod: undefined } };
    expect(zendt.appliesTo(input)).toBeNull();
    expect(zendt.fee(input, 830)?.payMethods).toEqual(["wire"]);
    expect(zendt.appliesTo({ ...base, context: { ...base.context!, profile: "personal" } })).not.toBeNull();
    expect(zendt.appliesTo({ ...base, context: { ...base.context!, direction: "send" } })).not.toBeNull();
  });

  it.each([
    [500, 20.4],
    [1700, 68.4],
    [4000, 160.4],
  ])("USD %d: Dodo charges 4% + USD 0.40", (amount, fee) => {
    expect(schedule("dodo-payments").fee({ ...base, amount }, amount)).toMatchObject({ amount: fee, currency: "USD" });
  });

  it("Dodo stays partial and names the missing payout input", () => {
    const dodo = schedule("dodo-payments");
    expect(dodo.partial).toBe(true);
    expect(dodo.missing?.join(" ")).toMatch(/payout/i);
  });
});
