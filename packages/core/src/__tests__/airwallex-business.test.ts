import { describe, expect, it } from "vitest";
import type { PriceCheckInput } from "../pricing.js";
import { airwallexPublicReference, computeAirwallexFees } from "../public-pricing/airwallex.js";
import { swiftEstimates } from "../public-pricing/business-estimates.js";
import { isActionableCompleteQuote } from "../public-pricing/live-completeness.js";

const now = new Date("2026-12-25T12:00:00Z");
const send = (destinationCurrency: string, destinationCountry: string, sourceCurrency = "USD", country = "US"): PriceCheckInput =>
  ({ sourceCurrency, destinationCurrency, destinationCountry, amount: 1000,
    context: { country, profile: "business", purpose: "services", direction: "send" } });

function reference(input: PriceCheckInput, rate = 9.9) {
  return airwallexPublicReference(input, async () => Response.json({
    ccyPair: input.sourceCurrency + input.destinationCurrency, sellAmount: input.amount, buyAmount: input.amount * rate,
    clientRate: rate, awxRate: rate / (input.sourceCurrency === "SGD" ? 0.994 : 0.99), createdAt: now.getTime(),
  }), now);
}

describe("Airwallex SWIFT cost scenarios", () => {
  it.each([
    ["BAM", "BA"], ["BBD", "BB"], ["BSD", "BS"], ["BZD", "BZ"], ["DZD", "DZ"], ["FJD", "FJ"],
    ["GYD", "GY"], ["KGS", "KG"], ["NIO", "NI"], ["SCR", "SC"], ["TTD", "TT"],
  ])("prices %s as two unranked estimates for a matching bank destination", async (currency, country) => {
    const input = send(currency, country);
    const row = (await reference(input))!;
    expect(row).toMatchObject({ partial: true, costComplete: false, feeAmount: null, paymentMethods: ["wire", "transfer_service"] });
    expect(isActionableCompleteQuote(row)).toBe(false);
    expect(computeAirwallexFees("US", "USD", currency, input.amount)).toBeNull();
    expect(swiftEstimates(input, row)).toMatchObject([
      { charge: 15, principal: 985, value: 9751.5, routeUrl: row.source.url },
      { charge: 25, principal: 975, value: 9652.5, routeUrl: row.source.url },
    ]);
    expect(swiftEstimates(input, { ...row, source: { label: "Wrong destination", url: "https://example.org" } })).toEqual([]);
    expect(swiftEstimates(input, { ...row, recipientAmount: 999 })).toEqual([]);
    expect(await reference({ ...input, destinationCountry: "US" })).toBeNull();
    expect(await reference({ ...input, sourceCurrency: "GBP" })).toBeNull();
    expect(await reference({ ...input, context: { ...input.context!, paymentMethod: "local_bank" } })).toBeNull();
  });

  it.each([
    ["USD", "US", 15, 25], ["GBP", "GB", 10, 20], ["EUR", "DE", 10, 20],
    ["SGD", "SG", 20, 35], ["NZD", "NZ", 15, 35], ["AUD", "AU", 10, 30], ["CAD", "CA", 20, 35],
  ] as const)("requires the %s billing currency, regional schedule and matching sender", async (currency, country, sha, our) => {
    const input = send("GHS", "GH", currency, country);
    const row = (await reference(input))!;
    expect(swiftEstimates(input, row).map(s => s.charge)).toEqual([sha, our]);
    expect(swiftEstimates(input, { ...row, rateSource: undefined })).toEqual([]);
    expect(swiftEstimates({ ...input, sourceCurrency: "HKD" }, row)).toEqual([]);
    expect(swiftEstimates({ ...input, amount: input.amount + 5 }, row)).toEqual([]);
  });

  it("respects payout precision and avoids local and nonpositive estimates", async () => {
    const isk = send("ISK", "IS");
    const kwd = send("KWD", "KW");
    const low = { ...send("BZD", "BZ"), amount: 15 };
    const local = send("INR", "IN");
    expect(swiftEstimates(isk, (await reference(isk, 1.23))!)[0]?.value).toBe(1212);
    expect(swiftEstimates(kwd, (await reference(kwd, 0.123))!)[0]?.value).toBe(121.155);
    expect(swiftEstimates(low, (await reference(low))!)).toEqual([]);
    expect(swiftEstimates(local, (await reference(local))!)).toEqual([]);
  });
});
