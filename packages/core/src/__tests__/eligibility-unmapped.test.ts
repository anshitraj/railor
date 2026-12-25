import { describe, expect, it } from "vitest";
import { CorridorQuery } from "@railor/types";
import { evaluateProvider } from "../eligibility.js";

type Provider = Parameters<typeof evaluateProvider>[0];
const provider = (fields: Partial<Provider>) => ({
  id: "p1", slug: "sample", name: "Sample", products: [], facets: [], requirementKeys: [], lastVerifiedAt: new Date(), ...fields,
}) as unknown as Provider;
const query = CorridorQuery.parse({ destinationCountry: "PH", destinationCurrency: "PHP" });

describe("providers with incomplete catalog entries", () => {
  it("does not claim a product is missing when none have been mapped", () => {
    const result = evaluateProvider(provider({}), query);
    expect(result).toMatchObject({ verdict: "unknown", confidence: 0, band: "needs_review" });
    expect(result.reasons[0]).toMatchObject({ code: "no_data" });
    expect(result.reasons[0]!.message).not.toContain("does not publish");
  });

  it("still rules a product out when the provider's mapped products leave it out", () => {
    const result = evaluateProvider(provider({ products: ["onramp"] as Provider["products"] }), query);
    expect(result).toMatchObject({ verdict: "unavailable", reasons: [{ code: "product_unavailable" }] });
  });

  it("leaves unknown currencies out of the alternatives it lists", () => {
    const facet = { product: "payout", destinationCountry: "PH", destinationCurrency: null, paymentMethod: null, availability: "supported" };
    const result = evaluateProvider(provider({ products: ["payout"] as Provider["products"], facets: [facet] as unknown as Provider["facets"] }), query);
    expect(result.verdict).toBe("unknown");
    expect(JSON.stringify(result.reasons)).not.toMatch(/null|Settles in \.|Settle in "/);
  });
});
