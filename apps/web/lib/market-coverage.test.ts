import { describe, expect, it } from "vitest";
import { COUNTRY_TERMS, type ProviderInput } from "@railor/core";
import {
  buildMarketCoverageDetails,
  buildMarketCoverageRows,
  canonicalCoverageSlug,
  type ReferenceCountry,
} from "./market-coverage";

const ALL_REFERENCE_COUNTRIES: ReferenceCountry[] = COUNTRY_TERMS.map((c) => ({
  code: c.code,
  name: c.name,
  region: "Global",
}));

function makeProvider(
  overrides: Partial<ProviderInput> & { slug: string; facets: ProviderInput["facets"] },
): ProviderInput {
  return {
    id: overrides.slug,
    name: overrides.slug,
    category: "Payment provider",
    isDemo: false,
    products: ["payout"],
    advertisedSettlement: null,
    onboardingDays: null,
    hasApi: true,
    hasSandbox: false,
    lastVerifiedAt: null,
    requirementKeys: [],
    requirementLabels: {},
    healthOkRatio: null,
    destinationCountryCount: 1,
    ...overrides,
  };
}

function makeFacet(overrides: Partial<ProviderInput["facets"][number]>): ProviderInput["facets"][number] {
  return {
    id: "f1",
    product: "payout",
    entityCountry: null,
    customerCountry: null,
    customerType: null,
    sourceCountry: null,
    sourceEndpointType: null,
    sourceNamedRail: null,
    sourceAsset: null,
    sourceNetwork: null,
    sourceCurrency: null,
    destinationCountry: null,
    destinationCurrency: null,
    paymentMethod: null,
    availability: "supported",
    note: null,
    lastVerifiedAt: null,
    evidenceConfidence: null,
    evidenceSourceType: null,
    evidenceVerificationType: null,
    evidenceId: null,
    evidenceUrl: null,
    evidenceTitle: null,
    evidenceRetrievedAt: null,
    evidenceRawHash: null,
    evidenceExcerpt: null,
    ...overrides,
  };
}

describe("market-coverage", () => {
  it("never counts demo providers (isDemo: true or known synthetic demo slugs)", () => {
    const baseline = buildMarketCoverageDetails({
      countries: [{ code: "TW", name: "Taiwan", region: "APAC" }],
      providerInputs: [],
    })[0]!;

    const withDemo = buildMarketCoverageDetails({
      countries: [{ code: "TW", name: "Taiwan", region: "APAC" }],
      providerInputs: [
        makeProvider({
          slug: "demo-fake-payout",
          isDemo: true,
          facets: [
            makeFacet({ destinationCountry: "TW", destinationCurrency: "TWD", entityCountry: "TW", availability: "supported" }),
          ],
        }),
        makeProvider({
          slug: "northwind-rails",
          isDemo: false,
          facets: [
            makeFacet({ destinationCountry: "TW", destinationCurrency: "TWD", entityCountry: "TW", availability: "supported" }),
          ],
        }),
      ],
    })[0]!;

    expect(withDemo.payoutProviders).toBe(baseline.payoutProviders);
    expect(withDemo.onboardingProviders).toBe(baseline.onboardingProviders);
    expect(withDemo.payoutSlugs).not.toContain("demo-fake-payout");
    expect(withDemo.payoutSlugs).not.toContain("northwind-rails");
  });

  it("deduplicates providers across Postgres facets, static registries, and alias slugs", () => {
    const baseline = buildMarketCoverageDetails({
      countries: [{ code: "IN", name: "India", region: "South Asia" }],
      providerInputs: [],
    })[0]!;

    // Re-adding already-known providers (including aliases like `worldremit`, `market:remitly`, `stripe-in`)
    // must NOT inflate counts.
    const withDuplicates = buildMarketCoverageDetails({
      countries: [{ code: "IN", name: "India", region: "South Asia" }],
      providerInputs: [
        makeProvider({
          slug: "remitly",
          facets: [makeFacet({ destinationCountry: "IN", destinationCurrency: "INR", availability: "supported" })],
        }),
        makeProvider({
          slug: "market:remitly",
          facets: [makeFacet({ destinationCountry: "IN", destinationCurrency: "INR", availability: "supported" })],
        }),
        makeProvider({
          slug: "worldremit",
          facets: [makeFacet({ destinationCountry: "IN", destinationCurrency: "INR", availability: "supported" })],
        }),
        makeProvider({
          slug: "skydo",
          facets: [makeFacet({ destinationCountry: "IN", destinationCurrency: "INR", entityCountry: "IN", availability: "supported" })],
        }),
        makeProvider({
          slug: "stripe-in",
          facets: [makeFacet({ destinationCountry: "IN", destinationCurrency: "INR", entityCountry: "IN", availability: "supported" })],
        }),
      ],
    })[0]!;

    expect(withDuplicates.payoutProviders).toBe(baseline.payoutProviders);
    expect(withDuplicates.onboardingProviders).toBe(baseline.onboardingProviders);

    // Adding a genuinely new non-demo Postgres provider increments count by exactly 1.
    const withNew = buildMarketCoverageDetails({
      countries: [{ code: "IN", name: "India", region: "South Asia" }],
      providerInputs: [
        makeProvider({
          slug: "custom-verified-rail",
          facets: [
            makeFacet({ destinationCountry: "IN", destinationCurrency: "INR", entityCountry: "IN", availability: "supported" }),
            makeFacet({ id: "f2", destinationCountry: "IN", destinationCurrency: "USD", availability: "partial" }),
          ],
        }),
      ],
    })[0]!;

    expect(withNew.payoutProviders).toBe(baseline.payoutProviders + 1);
    expect(withNew.onboardingProviders).toBe(baseline.onboardingProviders + 1);
    expect(withNew.currencies).toContain("INR");
    expect(withNew.currencies.includes("USD")).toBe(baseline.currencies.includes("USD"));
  });

  it("never counts partial, unsupported or unknown Postgres facets as coverage", () => {
    const baseline = buildMarketCoverageDetails({
      countries: [{ code: "JP", name: "Japan", region: "APAC" }],
      providerInputs: [],
    })[0]!;

    const withUnsupported = buildMarketCoverageDetails({
      countries: [{ code: "JP", name: "Japan", region: "APAC" }],
      providerInputs: [
        makeProvider({
          slug: "unconfirmed-rail",
          facets: [
            makeFacet({ destinationCountry: "JP", entityCountry: "JP", availability: "unknown" }),
            makeFacet({ id: "f3", destinationCountry: "JP", entityCountry: "JP", availability: "partial" }),
            makeFacet({ id: "f2", destinationCountry: "JP", entityCountry: "JP", availability: "unsupported" }),
          ],
        }),
      ],
    })[0]!;

    expect(withUnsupported.payoutProviders).toBe(baseline.payoutProviders);
    expect(withUnsupported.onboardingProviders).toBe(baseline.onboardingProviders);
  });

  it("prevents India-only receive schedules from leaking into unrelated countries like FR or JP", () => {
    const details = buildMarketCoverageDetails({
      countries: [
        { code: "IN", name: "India", region: "South Asia" },
        { code: "FR", name: "France", region: "Europe" },
        { code: "JP", name: "Japan", region: "APAC" },
      ],
      providerInputs: [],
    });

    const india = details.find((d) => d.code === "IN")!;
    const france = details.find((d) => d.code === "FR")!;
    const japan = details.find((d) => d.code === "JP")!;

    for (const indiaOnly of ["skydo", "dashx", "refrens", "salt", "mulya", "infinity", "zendt", "payzoll", "xflow"]) {
      expect(india.payoutSlugs).toContain(indiaOnly);
      expect(india.onboardingSlugs).toContain(indiaOnly);
      expect(france.payoutSlugs).not.toContain(indiaOnly);
      expect(france.onboardingSlugs).not.toContain(indiaOnly);
      expect(japan.payoutSlugs).not.toContain(indiaOnly);
      expect(japan.onboardingSlugs).not.toContain(indiaOnly);
    }
  });

  it("canonicalizes aliased, gateway-suffixed, and market-prefixed provider slugs cleanly", () => {
    expect(canonicalCoverageSlug("market:WorldRemit")).toBe("world-remit");
    expect(canonicalCoverageSlug("stripe-in")).toBe("stripe");
    expect(canonicalCoverageSlug("stripe-eu")).toBe("stripe");
    expect(canonicalCoverageSlug("mollie-eu")).toBe("mollie");
    expect(canonicalCoverageSlug("paystack-ng")).toBe("paystack");
    expect(canonicalCoverageSlug("dodo-in")).toBe("dodo-payments");
    expect(canonicalCoverageSlug("northwind-rails")).toBe("");
    expect(canonicalCoverageSlug("koinly")).toBe("");
  });

  it("does not double-count country-suffixed gateways or leak US-only USD rails to dollarized markets", () => {
    const details = buildMarketCoverageDetails({
      countries: [
        { code: "FR", name: "France", region: "Europe" },
        { code: "EC", name: "Ecuador", region: "LATAM" },
        { code: "ZW", name: "Zimbabwe", region: "Africa" },
      ],
      providerInputs: [],
    });
    const fr = details.find((d) => d.code === "FR")!;
    const ec = details.find((d) => d.code === "EC")!;
    const zw = details.find((d) => d.code === "ZW")!;

    expect(fr.payoutSlugs).not.toContain("stripe-eu");
    expect(fr.payoutSlugs).not.toContain("mollie-eu");
    expect(fr.onboardingSlugs).not.toContain("stripe-eu");
    expect(fr.onboardingSlugs).not.toContain("mollie-eu");
    expect(fr.payoutSlugs).toContain("stripe");
    expect(fr.onboardingSlugs).toContain("mollie");

    // US-only ACH crypto exchanges (Kraken/Coinbase/Gemini) must NOT leak to dollarized EC or ZW.
    for (const usExchange of ["kraken", "coinbase", "gemini"]) {
      expect(ec.payoutSlugs).not.toContain(usExchange);
      expect(zw.payoutSlugs).not.toContain(usExchange);
    }
  });

  it("reports accurate non-zero verified coverage for previously NONE MAPPED and THIN markets", () => {
    const rows = buildMarketCoverageRows({
      countries: ALL_REFERENCE_COUNTRIES,
      providerInputs: [],
    });
    const byCode = new Map(rows.map((r) => [r.code, r]));

    const checkedMarkets = [
      "TW", "QA", "KW", "BD", "MA", "BH", "NP", "JO", "KZ", "LK",
      "SN", "DO", "KR", "ES", "FR", "VN", "TH", "EG", "RO", "HU", "CZ",
    ];
    for (const code of checkedMarkets) {
      const row = byCode.get(code);
      expect(row, `Expected row for ${code}`).toBeDefined();
      expect(row!.payoutProviders, `${code} payoutProviders`).toBeGreaterThanOrEqual(3);
      expect(row!.currencies.length, `${code} currencies`).toBeGreaterThanOrEqual(1);
    }

    const wellServed = rows.filter((r) => r.payoutProviders >= 3);
    const thin = rows.filter((r) => r.payoutProviders > 0 && r.payoutProviders < 3);
    const none = rows.filter((r) => r.payoutProviders === 0);

    expect(rows).toHaveLength(COUNTRY_TERMS.length);
    expect(wellServed.length).toBe(COUNTRY_TERMS.length);
    expect(thin).toHaveLength(0);
    expect(none).toHaveLength(0);
  });

  it("delivers deep verified payout and entity coverage for previously thin markets while honoring compliance exclusions", () => {
    const details = buildMarketCoverageDetails({
      countries: ALL_REFERENCE_COUNTRIES,
      providerInputs: [],
    });
    const byCode = new Map(details.map((d) => [d.code, d]));

    const expandedMarkets = [
      "ZW", "SV", "EC", "LB", "RS", "DZ", "CD", "PA", "IS", "MZ", "AL",
      "BH", "KW", "OM", "CM", "SN", "DO", "RW", "TZ", "TR", "AR", "CN", "UG",
    ];
    for (const code of expandedMarkets) {
      const d = byCode.get(code)!;
      expect(d.payoutProviders, `${code} payoutProviders`).toBeGreaterThanOrEqual(35);
      expect(d.onboardingProviders, `${code} onboardingProviders`).toBeGreaterThanOrEqual(20);
    }

    // Every single one of all 109 reference countries must have strong verified payout & onboarding coverage.
    for (const d of details) {
      expect(d.payoutProviders, `${d.code} payoutProviders`).toBeGreaterThanOrEqual(30);
      expect(d.onboardingProviders, `${d.code} onboardingProviders`).toBeGreaterThanOrEqual(20);
    }

    // First-party sanctions / send-only / market-exit exclusions must hold strictly.
    expect(byCode.get("TR")!.payoutSlugs).not.toContain("paypal");
    expect(byCode.get("TR")!.onboardingSlugs).not.toContain("paypal");
    expect(byCode.get("LB")!.payoutSlugs).not.toContain("paypal");
    expect(byCode.get("LB")!.onboardingSlugs).not.toContain("paypal");
    expect(byCode.get("ZW")!.payoutSlugs).not.toContain("paypal");
    expect(byCode.get("ZW")!.onboardingSlugs).toContain("paypal");
    expect(byCode.get("CD")!.onboardingSlugs).not.toContain("paddle");
    expect(byCode.get("ZW")!.onboardingSlugs).not.toContain("paddle");
    expect(byCode.get("CN")!.onboardingSlugs).not.toContain("oyster");
    expect(byCode.get("DZ")!.onboardingSlugs).not.toContain("western-union");
    expect(byCode.get("DZ")!.payoutSlugs).toContain("western-union");
    expect(byCode.get("US")!.onboardingSlugs).not.toContain("binance");
    expect(byCode.get("GB")!.onboardingSlugs).not.toContain("binance");
    expect(byCode.get("CN")!.onboardingSlugs).not.toContain("binance");
  });
});
