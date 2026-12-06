import { describe, expect, it } from "vitest";
import { analyzeWhyThisRoute, type CorridorResultItem, type RouteCountryContext } from "./route-why-analysis";

function makeRail(over: Partial<CorridorResultItem> & { slug: string; name: string }): CorridorResultItem {
  return {
    provider: { slug: over.slug, name: over.name, category: "cross_border_psp" },
    eligibility: "supported",
    confidence: 0.88,
    lastVerifiedAt: "2026-12-01T00:00:00Z",
    reasons: [{ code: "CORRIDOR_SUPPORTED", message: `${over.name} publishes support for every dimension of this query.`, alsoTrue: [], wouldChange: [] }],
    outstandingRequirements: [],
    facts: { feeSummary: "0.5% + FX", settlementSummary: "Same day" },
    evidence: [],
    receivingMode: null,
    routeConfirmation: "confirmed",
    confirmedDimensions: ["entity_country", "destination_country", "customer_type"],
    unconfirmedDimensions: [],
    rankingConfidence: 0.9,
    score: 76,
    rankingInputsUsed: ["fees", "speed"],
    rankingInputsMissing: [],
    ...over,
  };
}

const uaeContext: RouteCountryContext = {
  iso2: "AE",
  countryName: "United Arab Emirates",
  cryptoStatus: "Regulated under VARA / ADGM",
  stablecoinStatus: "AED-backed and approved USD stablecoins regulated",
  instantPaymentSystem: "AANI",
  localPaymentRails: ["UAEFTS", "AANI"],
  kycRequirements: ["Emirates ID or passport"],
  kybRequirements: ["Trade license", "UBO declaration"],
  amlRequirements: ["Source of funds verification"],
  crossBorderRestrictions: ["Central Bank reporting on large commercial transfers"],
  lastResearchedAt: "2026-12-01T00:00:00Z",
};

describe("analyzeWhyThisRoute", () => {
  it("produces a viable verdict, groups blockers, and surfaces unlock levers from real wouldChange entries", () => {
    const results: CorridorResultItem[] = [
      makeRail({ slug: "tazapay", name: "Tazapay", score: 69 }),
      makeRail({
        slug: "wise",
        name: "Wise",
        eligibility: "unavailable",
        score: 0,
        reasons: [
          {
            code: "DEST_UNSUPPORTED",
            message: "Wise does not support business payouts into UAE from Singapore.",
            alsoTrue: [],
            wouldChange: ["Switch destination currency to USD SWIFT wire"],
          },
        ],
      }),
      makeRail({
        slug: "revolut",
        name: "Revolut",
        eligibility: "unavailable",
        score: 0,
        reasons: [
          {
            code: "DEST_UNSUPPORTED",
            message: "Revolut does not support business payouts into UAE from Singapore.",
            alsoTrue: [],
            wouldChange: ["Switch destination currency to USD SWIFT wire"],
          },
        ],
      }),
      makeRail({
        slug: "airwallex",
        name: "Airwallex",
        eligibility: "unknown",
        score: 0,
        reasons: [],
      }),
    ];

    const analysis = analyzeWhyThisRoute({
      results,
      counts: { supported: 1, additional_requirements: 0, unavailable: 2, unknown: 1 },
      providersChecked: 4,
      countryContext: uaeContext,
    });

    expect(analysis.verdictTone).toBe("feasible");
    expect(analysis.verdictLabel).toBe("Viable route · 1 verified rail");
    expect(analysis.primaryRail?.provider.slug).toBe("tazapay");

    // Blockers grouped cleanly across Wise + Revolut
    expect(analysis.blockers).toHaveLength(1);
    expect(analysis.blockers[0]?.count).toBe(2);
    expect(analysis.blockers[0]?.headline).toBe("Does not support business payouts into UAE from Singapore");

    // Unlock lever aggregated with affectedCount = 2
    expect(analysis.unlockLevers).toHaveLength(1);
    expect(analysis.unlockLevers[0]?.action).toBe("Switch destination currency to USD SWIFT wire");
    expect(analysis.unlockLevers[0]?.affectedCount).toBe(2);

    // Dynamic company readiness items include instant rail + compliance count
    expect(analysis.readiness.some((r) => r.title.includes("Tazapay"))).toBe(true);
    expect(analysis.readiness.some((r) => r.title.includes("AANI"))).toBe(true);
    expect(analysis.readiness.some((r) => r.title.includes("4 KYB & cross-border"))).toBe(true);
  });

  it("never fabricates a winner when all catalog providers are blocked", () => {
    const blocked = makeRail({
      slug: "stripe",
      name: "Stripe",
      eligibility: "unavailable",
      score: 0,
      reasons: [{ code: "ENTITY_UNSUPPORTED", message: "Stripe does not onboard this entity country.", alsoTrue: [], wouldChange: ["Incorporate in US or SG"] }],
    });

    const analysis = analyzeWhyThisRoute({
      results: [blocked],
      counts: { supported: 0, additional_requirements: 0, unavailable: 1, unknown: 0 },
      providersChecked: 1,
      countryContext: null,
      discoveryCount: 2,
    });

    expect(analysis.verdictTone).toBe("blocked");
    expect(analysis.primaryRail).toBeNull();
    expect(analysis.verdictSummary).toContain("2 fresh market leads");
    expect(analysis.readiness[0]?.status).toBe("fail");
  });
});
