import { describe, expect, it, vi } from "vitest";
import type { CapabilityFacet, ProviderInput } from "../eligibility.js";

function facet(id: string, entityCountry: string, destinationCountry: string): CapabilityFacet {
  return {
    id,
    product: "payout",
    entityCountry,
    customerCountry: null,
    customerType: "business",
    sourceCountry: null,
    sourceEndpointType: null,
    sourceNamedRail: null,
    sourceAsset: null,
    sourceNetwork: null,
    sourceCurrency: null,
    destinationCountry,
    destinationCurrency: null,
    paymentMethod: null,
    availability: "supported",
    note: null,
    lastVerifiedAt: new Date("2026-12-04T00:00:00Z"),
    evidenceConfidence: 0.9,
    evidenceSourceType: null,
    evidenceVerificationType: null,
    evidenceId: null,
    evidenceUrl: null,
    evidenceTitle: null,
    evidenceRetrievedAt: null,
    evidenceRawHash: null,
    evidenceExcerpt: null,
  };
}

vi.mock("../repository.js", () => ({
  loadProviderInputs: vi.fn(async (): Promise<ProviderInput[]> => [
    {
      id: "prov-1",
      slug: "wise",
      name: "Wise",
      category: "Money transfer",
      isDemo: false,
      products: ["payout"],
      facets: [facet("f1", "US", "US"), facet("f2", "US", "GB")],
      advertisedSettlement: "Instant",
      onboardingDays: 1,
      hasApi: true,
      hasSandbox: true,
      lastVerifiedAt: new Date("2026-12-04T00:00:00Z"),
      feeSummary: "0.20% unrelated wallet fee",
      feeCostBps: 20,
      requirementKeys: [],
      requirementLabels: {},
      healthOkRatio: 1,
      destinationCountryCount: 2,
    },
  ]),
}));

const { buildGlobalRouteMap, COUNTRY_CURRENCY } = await import("../route-map.js");

describe("buildGlobalRouteMap", () => {
  it("excludes domestic self-loops, prevents unrelated global 0.2% fee bleed, and includes live-verified published schedules", async () => {
    const map = await buildGlobalRouteMap({ preset: "balanced", now: new Date("2026-12-04T00:00:00Z") });

    // No domestic self-loops like US -> US or GB -> GB.
    expect(map.routes.some((r) => r.entityCountry === r.destinationCountry)).toBe(false);

    // Rich cross-border provider universe (published schedules + corridor-discovery + DB).
    expect(map.providersChecked).toBeGreaterThanOrEqual(200);
    expect(map.routes.length).toBeGreaterThan(200);

    // US -> IN reflects real complete published schedules (DashX 0.35% / 35 bps, Infinity 0.50%, Zendt 0.59%, etc.)
    const usIn = map.routes.find((r) => r.entityCountry === "US" && r.destinationCountry === "IN");
    expect(usIn).toBeDefined();
    expect(usIn!.sourceCurrency).toBe("USD");
    expect(usIn!.destinationCurrency).toBe("INR");
    expect(usIn!.supported).toBeGreaterThanOrEqual(20);
    expect(usIn!.cheapest).toMatchObject({ provider: { slug: "dashx" }, feeBps: 35 });

    // US -> GB must NOT inherit an unrelated global 20 bps (0.2%) fee.
    const usGb = map.routes.find((r) => r.entityCountry === "US" && r.destinationCountry === "GB");
    expect(usGb).toBeDefined();
    expect(usGb!.cheapest?.feeBps).not.toBe(20);

    // Partial schedules (like Sling Money or Higlobe 0.30% BRL) never claim complete cheapest status.
    const usBr = map.routes.find((r) => r.entityCountry === "US" && r.destinationCountry === "BR");
    expect(usBr).toBeDefined();
    expect(usBr!.cheapest).toBeNull();
    expect(usBr!.indicativeFee).not.toBeNull();
    expect(usBr!.providers.find((p) => p.slug === "higlobe")).toMatchObject({ indicativeFeeBps: 30, feePartial: true });
    expect(COUNTRY_CURRENCY.US).toBe("USD");
  });
});
