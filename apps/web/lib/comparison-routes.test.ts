import { describe, expect, it } from "vitest";
import { existsSync } from "node:fs";
import { currencyFlagCode } from "@railor/ui";
import { comparisonInput, comparisonMenuRoutes, comparisonRoutes, defaultRoute, linkedComparison, publicComparisonRoute, routeForSource } from "./comparison-routes";
import { CURRENCY_HOME_COUNTRY, defaultAmountForCurrency } from "./price-destination";
import { priceQuery } from "./provider-quote";

describe("workspace comparison routes", () => {
  it("checks an explicitly requested pair without advertising unsupported combinations", () => {
    const routes = [defaultRoute];
    for (const to of ["GBP", "ZAR"]) {
      const input = linkedComparison(routes, { from: "php", to, profile: "business", amount: "1000" });
      expect(input).toMatchObject({ from: "PHP", to, profile: "business", amount: "1000", direction: "send" });
    }
    expect(routes).toEqual([defaultRoute]);
    expect(linkedComparison(routes, { from: "ABC", to: "GBP" })).toEqual(comparisonInput(defaultRoute));
    expect(linkedComparison(routes, { profile: "personal" }).profile).toBe("personal");
    expect(linkedComparison(routes, { from: "USD", to: "INR", profile: "business", direction: "send", amount: "0" }))
      .toMatchObject({ amount: "1000", direction: "send", method: "any" });
  });
  it.each(["business", "freelancer", "sole_proprietor"])("preserves the INR account and payer method for %s", profile => {
    for (const paymentMethod of ["local_bank", "wire", "card", "transfer_service"]) {
      const input = linkedComparison([{ from: "AED", to: "INR", profile: "personal" }], { from: "AED", to: "INR", profile, direction: "receive", amount: "5000", paymentMethod });
      expect(input).toMatchObject({ profile, method: paymentMethod, direction: "receive" });
      expect(Object.fromEntries(new URLSearchParams(priceQuery(input)!))).toMatchObject({
        from: "AED", to: "INR", country: "IN", profile, direction: "receive", purpose: "services", paymentMethod, amount: "5000",
      });
    }
  });
  it("does not switch senders to collection pricing or accept arbitrary method parameters", () => {
    const link = { from: "USD", to: "INR", profile: "business" };
    for (const paymentMethod of ["constructor", "exchange", ["local_bank", "wire"]]) {
      expect(linkedComparison([], { ...link, paymentMethod }).method).toBe("local_bank");
    }
    for (const params of [{ ...link, direction: "send" }, { ...link, profile: "personal" }, { ...link, to: "EUR" }]) {
      const input = linkedComparison([], { ...params, paymentMethod: "wire" });
      expect(input.method).toBe("any");
      const query = new URLSearchParams(priceQuery(input)!);
      expect(query.get("direction")).toBe("send");
      expect(query.has("paymentMethod")).toBe(false);
    }
  });

  it("includes the two verified peso send directions even without a recent collection", () => {
    const routes = [defaultRoute];
    const menu = comparisonMenuRoutes(routes);
    expect(menu.filter(r => r.from === "PHP").map(r => r.to)).toEqual(["GBP", "ZAR"]);
    expect(menu.filter(r => r.from === "GBP").map(r => r.to)).toEqual(["CAD", "NZD", "SGD"]);
    expect(menu.some(r => r.from === "NZD")).toBe(false);
    expect(comparisonMenuRoutes(menu)).toEqual(menu);
    expect(routes).toEqual([defaultRoute]);
    expect(linkedComparison(menu, { from: "PHP", to: "ZAR", amount: "1,250.50" }).amount).toBe("1250.50");
    expect(linkedComparison(menu, { from: "PHP", to: "GBP", amount: "12,50" }).amount).toBe("12.50");
  });

  it("opens supported public links using currency or country codes", () => {
    const gbp = { from: "GBP", to: "PKR", profile: "personal" } as const;
    const routes = comparisonRoutes([gbp]);
    expect(publicComparisonRoute(routes, { from: "gb", to: "PK" })).toEqual(gbp);
    expect(publicComparisonRoute(routes, { from: "GBP", to: "pkr" })).toEqual(gbp);
    expect(publicComparisonRoute(routes, { from: "PK", to: "GB" })).toEqual(defaultRoute);
    expect(publicComparisonRoute(routes, { from: ["GB", "US"] })).toEqual(defaultRoute);
  });

  it("keeps evidence directional and rejects unsupported combinations", () => {
    const routes = comparisonRoutes([
      { from: "GBP", to: "PKR", profile: "personal" },
      { from: "USD", to: "INR", profile: "personal" },
      { from: "ABC", to: "INR", profile: "personal" },
      { from: "EUR", to: "EUR", profile: "personal" },
      { from: "CAD", to: "GBP", profile: "unrecognized" },
    ]);
    expect(routes).toHaveLength(2);
    expect(routeForSource(routes, "PKR", "GBP")).toBeUndefined();
    expect(routeForSource(routes, "GBP", "INR")?.to).toBe("PKR");
    expect(routeForSource(routes, "USD", "INR")).toEqual(defaultRoute);
  });

  it("keeps a supported destination and matches the daily collector's ticket", () => {
    const routes = comparisonRoutes([]);
    expect(routeForSource(routes, "USD", "GBP")?.to).toBe("GBP");
    expect(routeForSource(routes, "PKR", "GBP")).toBeUndefined();
    for (const route of routes) {
      const params = new URLSearchParams(priceQuery(comparisonInput(route))!);
      expect(params.get("amount")).toBe(String(defaultAmountForCurrency(route.from)));
      expect(params.get("from")).toBe(route.from);
      expect(params.get("to")).toBe(route.to);
    }
  });

  it("has an image for every supported currency including the euro", () => {
    expect(currencyFlagCode("EUR")).toBe("EU");
    for (const [code, home] of Object.entries(CURRENCY_HOME_COUNTRY)) {
      expect(existsSync("public/flags/" + (currencyFlagCode(code) ?? home) + ".svg"), code).toBe(true);
    }
  });
});
