import { describe, expect, it } from "vitest";
import { existsSync } from "node:fs";
import { currencyFlagCode } from "@railor/ui";
import { comparisonInput, comparisonRoutes, defaultRoute, publicComparisonRoute, routeForSource } from "./comparison-routes";
import { CURRENCY_HOME_COUNTRY } from "./price-destination";
import { priceQuery } from "./provider-quote";

describe("workspace comparison routes", () => {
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

  it("keeps a supported destination and uses a fixed 1,000 even for popular routes", () => {
    const routes = comparisonRoutes([]);
    expect(routeForSource(routes, "USD", "GBP")?.to).toBe("GBP");
    expect(routeForSource(routes, "PKR", "GBP")).toBeUndefined();
    for (const route of routes) {
      const params = new URLSearchParams(priceQuery(comparisonInput(route))!);
      expect(params.get("amount")).toBe("1000");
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
