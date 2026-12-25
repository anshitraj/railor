import { describe, expect, it } from "vitest";
import { defaultPriceCountry, priceDestination } from "./price-destination";

describe("price comparison destination", () => {
  const currencies = { IN: "INR", MX: "MXN", DE: "EUR", FR: "EUR", US: "USD", EC: "USD" };
  const input = { sourceCurrency: "USD", destinationCurrency: "MXN", amount: 1000 };
  it("automatically exposes country-specific fees for unique payout currencies", () => {
    expect(priceDestination(input, currencies)).toBe("MX");
    expect(priceDestination({ ...input, destinationCurrency: "INR" }, currencies)).toBe("IN");
  });
  it("does not guess a country for shared currencies or unknown currencies", () => {
    expect(priceDestination({ ...input, destinationCurrency: "EUR" }, currencies)).toBeUndefined();
    expect(priceDestination({ ...input, destinationCurrency: "USD" }, currencies)).toBeUndefined();
    expect(priceDestination({ ...input, destinationCurrency: "ZZZ" }, currencies)).toBeUndefined();
  });
  it.each([
    ["BAM", "BA"], ["BBD", "BB"], ["BSD", "BS"], ["BZD", "BZ"], ["DZD", "DZ"], ["FJD", "FJ"],
    ["GYD", "GY"], ["KGS", "KG"], ["NIO", "NI"], ["SCR", "SC"], ["TTD", "TT"],
    ["SGD", "SG"], ["NZD", "NZ"], ["CAD", "CA"],
  ])("keeps the %s payout on a UK send when the directory has no matching currency", (to, country) => {
    const context = { country: "GB", profile: "business", direction: "send", purpose: "services" } as const;
    const route = { sourceCurrency: "GBP", destinationCurrency: to, context, amount: 1000 };
    expect(priceDestination(route, {})).toBe(country);
    expect(priceDestination(route, { [country]: to })).toBe(country);
    expect(priceDestination(route, { [country]: to, XX: to })).toBeUndefined();
    expect(priceDestination({ ...route, destinationCountry: "XX" }, {})).toBe("XX");
    expect(priceDestination({ ...route, context: { ...context, direction: "receive" } }, {})).toBeUndefined();
  });

  it("respects the chosen country and a matching receiving profile", () => {
    expect(priceDestination({ ...input, destinationCountry: "mx" }, currencies)).toBe("MX");
    const context = { country: "FR", profile: "business" as const, direction: "receive" as const, purpose: "services" as const };
    expect(priceDestination({ ...input, destinationCurrency: "EUR", context }, currencies)).toBe("FR");
    expect(priceDestination({ ...input, destinationCurrency: "EUR", context: { ...context, direction: "send" } }, currencies)).toBeUndefined();
  });
  it("defaults anonymous sending to the currency's primary market and retains explicit account countries", () => {
    expect(defaultPriceCountry(null, "USD", "send")).toBe("US");
    expect(defaultPriceCountry(null, "GBP", "send")).toBe("GB");
    expect(defaultPriceCountry(null, "EUR", "send")).toBe("DE");
    expect(defaultPriceCountry(null, "AED", "send")).toBe("AE");
    expect(defaultPriceCountry(null, "CAD", "send")).toBe("CA");
    expect(defaultPriceCountry(null, "AUD", "send")).toBe("AU");
    expect(defaultPriceCountry(null, "SGD", "send")).toBe("SG");
    expect(defaultPriceCountry(null, "INR", "send")).toBe("IN");
    expect(defaultPriceCountry(null, "USD", "receive")).toBe("IN");
    expect(defaultPriceCountry("CA", "USD", "send")).toBe("CA");
  });
});
