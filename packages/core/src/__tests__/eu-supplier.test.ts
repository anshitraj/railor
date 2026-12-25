import { describe, expect, it, vi } from "vitest";
import { clearSharedCache } from "../public-pricing/shared-cache.js";
import { usSupplierPrice } from "../public-pricing/us-supplier-price.js";
import { euSupplierEvidence, euSupplierPrice } from "../public-pricing/eu-supplier.js";

const now = new Date("2026-12-25T12:00:00Z");
const input = {
  sourceCurrency: "CHF", destinationCurrency: "USD", destinationCountry: "US", amount: 1000,
  context: { profile: "business", direction: "send", purpose: "services", country: "CH" },
} as const;
const synthetic = {
  currencyFrom: "CHF", currencyTo: "USD", type: "SELL", amountInfo: { amount: 1000, scale: 2 },
  paymentMethods: null, statusMessage: null, smartRates: { isFTTSmartRate: false },
  currencyFair: { transferFee: 5, amountInfo: { amount: 1245, scale: 2 }, rateInfo: { rate: 1.25, scale: 4 } },
};
function mock(changes = {}) {
  return vi.fn<typeof fetch>(async () => Response.json({ ...synthetic, ...changes }, { status: 201 }));
}

describe("CurrencyFair Swiss business balance", () => {
  it("uses the net payout after the USD transfer fee, without claiming local CHF funding", async () => {
    const f = mock();
    const row = await euSupplierPrice(input, f, now);
    expect(JSON.parse(String(f.mock.calls[0]?.[1]?.body))).toEqual({ currencyFrom: "CHF", currencyTo: "USD",
      type: "SELL", amountInfo: { amount: "1000", scale: 2 } });
    expect(row).toMatchObject({ feeAmount: 4, feeCurrency: "CHF", recipientAmount: 1245, partial: true,
      paymentMethods: ["transfer_service"], observedMethods: { payIn: "Balance", payOut: "Bank deposit" } });
    const evidence = euSupplierEvidence(input, row!);
    expect(evidence).toBeTruthy();
    expect(evidence?.bankFunding).toBeUndefined();
    expect(euSupplierEvidence(input, { ...row!, feeAmount: 5 })).toBeNull();
    expect(euSupplierEvidence(input, { ...row!, observedMethods: { payIn: "Bank transfer", payOut: "Bank deposit" } })).toBeNull();
    expect(euSupplierEvidence(input, { ...row!, paymentMethods: ["transfer_service", "local_bank"] })).toBeNull();
  });

  it("never substitutes the balance price for bank deposits, wires, or a different business market", async () => {
    const f = mock();
    for (const context of [{ paymentMethod: "local_bank" }, { paymentMethod: "wire" }, { country: "DE" },
      { profile: "personal" }, { purpose: "salary" }] as const)
      expect(await euSupplierPrice({ ...input, context: { ...input.context, ...context } }, f, now)).toBeNull();
    expect(f).not.toHaveBeenCalled();
  });

  it("respects a calculator pause across both business markets", async () => {
    const limited = vi.fn<typeof fetch>(async () => new Response(null, { status: 429 }));
    try {
      await euSupplierPrice(input, limited, now);
      const usd = { ...input, sourceCurrency: "USD", destinationCurrency: "EUR", destinationCountry: "DE",
        context: { ...input.context, country: "US" } };
      expect(await usSupplierPrice(usd, limited, now)).toBeNull();
      expect(limited).toHaveBeenCalledTimes(1);
    } finally { clearSharedCache(); }
  });

  it.each([{ currencyFrom: "USD" }, { currencyTo: "EUR" }, { statusMessage: "Paused" }, { smartRates: { isFTTSmartRate: true } },
    { amountInfo: { amount: 999, scale: 2 } }, { currencyFair: { ...synthetic.currencyFair, transferFee: 6 } }])(
    "rejects a conflicting quote %j", async changes => {
      expect(await euSupplierPrice(input, mock(changes), now)).toBeNull();
    });
});
