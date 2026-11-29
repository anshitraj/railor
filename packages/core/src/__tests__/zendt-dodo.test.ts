import { describe, expect, it } from "vitest";
import { PUBLISHED_PRICING, type PriceCheckInput } from "../pricing.js";

/**
 * Read from the providers' own pricing pages on 2026-11-29:
 *   Zendt — 0.5% on every currency, local or SWIFT, plus 18% GST on the fee only.
 *   Dodo Payments — Standard plan 4% + USD 0.40 on US cards; INR payouts are
 *     discontinued, so the row stays partial (USD payout fee + bank FX missing).
 */
const base: PriceCheckInput = { sourceCurrency: "USD", destinationCurrency: "INR", destinationCountry: "IN", amount: 1000, context: { profile: "freelancer", country: "IN", direction: "receive", purpose: "services", paymentMethod: "local_bank" } };
const schedule = (slug: string) => PUBLISHED_PRICING.find((item) => item.slug === slug)!;

describe("Zendt and Dodo Payments schedules (checked 2026-11-29)", () => {
  it.each([
    [500, 2.95],
    [1700, 10.03],
    [4000, 23.6],
  ])("USD %d: Zendt charges 0.5% plus GST on the fee", (amount, fee) => {
    expect(schedule("zendt").fee({ ...base, amount }, amount)).toMatchObject({ amount: fee, currency: "USD" });
  });

  it("Zendt is not marked partial and includes no hidden FX margin", () => {
    const zendt = schedule("zendt");
    expect(zendt.partial).toBeFalsy();
    expect(zendt.taxIncluded).toBe(false);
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
