import { describe, expect, it } from "vitest";
import { comparePrices, type PriceCheckInput } from "../pricing.js";
import { indusIndServiceWire, INDUSIND_TRADE } from "../public-pricing/business-fees.js";
import { kycFor } from "../public-pricing/provider-kyc.js";

const business = { country: "IN", direction: "send", profile: "business", purpose: "services" } as const;
const base: PriceCheckInput = {
  amount: 54_321, sourceCurrency: "INR", destinationCurrency: "USD", destinationCountry: "US", context: business,
};
const retail = ["extravelmoney", "hopremit", "hiwipay", "orient-exchange", "thomas-cook-india", "unimoni-india",
  "state-bank-of-india", "icici-bank", "hdfc-bank", "idfc-first-bank", "axis-bank", "indusind-bank", "canara-bank"];
const now = new Date("2026-12-26T01:09:00Z");
const fetcher: typeof fetch = async url => {
  const request = new URL(String(url));
  if (request.hostname !== "api.frankfurter.dev") return new Response(null, { status: 503 });
  return Response.json([{ base: request.searchParams.get("base"), quote: request.searchParams.get("quotes"),
    date: "2026-12-26", rate: 0.02 }]);
};

describe("Indian outward transfers by customer and purpose", () => {
  it.each([["US", "USD"], ["GB", "GBP"]])("separates personal products and service wires for %s", async (destinationCountry, destinationCurrency) => {
    const input = { ...base, destinationCountry, destinationCurrency };
    const send = await comparePrices(input, { now, fetcher, fallbackFetcher: fetcher });
    expect(send.reference?.rate).toBe(0.02);
    const candidates = send.rows.filter(row => row.basis === "published" && retail.includes(row.providerSlug));
    expect(candidates).toHaveLength(1);
    expect(candidates[0]).toMatchObject({
      providerSlug: "indusind-bank", product: { id: "indusind-bank:business-a2-wire" },
      side: "payer", source: { url: INDUSIND_TRADE }, paymentMethods: ["wire"],
      feeAmount: 1500, feeCurrency: "INR", feeItems: [{ amount: 1000 }, { amount: 500 }],
      partial: true, costComplete: false, publishedFeeOnly: true, taxIncluded: false,
      rate: null, recipientAmount: null, delivery: null,
    });
    expect(candidates[0]?.feeBreakdown).toContain("Form A2");
    expect(candidates[0]?.rateSource).toBeUndefined();
    const personal = await comparePrices({ ...input, context: { ...business, profile: "personal", purpose: "personal" } },
      { now, fetcher, fallbackFetcher: fetcher });
    const available = personal.rows.filter(row => row.basis === "published");
    expect(available.map(row => row.providerSlug)).toEqual(expect.arrayContaining(retail));
    expect(available.find(row => row.providerSlug === "indusind-bank")?.product?.label).toContain("IndusFastRemit");
  });

  it("keeps the business tariff and paperwork off personal and unrelated payments", async () => {
    expect(kycFor("indusind-bank", business)?.documents.join(" ")).toContain("Service invoice");
    expect(kycFor("indusind-bank", business)?.reviewedAt).toBe("2026-12-25");
    expect(kycFor("indusind-bank", { ...business, profile: "personal" })?.scope).toContain("IndusFastRemit");
    expect(indusIndServiceWire({ ...base, context: { ...business, paymentMethod: "wire" } })?.amount).toBe(1500);
    for (const context of [{ profile: "personal" }, { profile: "freelancer" }, { purpose: "goods" },
      { direction: "receive" }, { country: "US" }, { paymentMethod: "local_bank" }, { paymentMethod: "card" }] as const) {
      expect(indusIndServiceWire({ ...base, context: { ...business, ...context } })).toBeNull();
    }
    for (const change of [{ sourceCurrency: "EUR" }, { destinationCountry: "GB" }, { destinationCurrency: "EUR" },
      { destinationCountry: undefined }, { context: undefined }, ...[NaN, 1000, 1500, 1500.001, Infinity].map(amount => ({ amount }))]) {
      expect(indusIndServiceWire({ ...base, ...change })).toBeNull();
    }
    const goods = await comparePrices({ ...base, context: { ...business, purpose: "goods" } }, { now, fetcher });
    expect(goods.rows.some(row => row.basis === "published" && retail.includes(row.providerSlug))).toBe(false);
  });
});
