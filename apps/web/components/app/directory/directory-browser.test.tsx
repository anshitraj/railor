import { describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import type {
  DirectoryCatalogPayload,
  DirectoryConverterDefaults,
  DirectoryIndexItem,
} from "../../../lib/provider-directory-types";

interface MockSwapProps {
  variant: "strip" | "detail";
  defaults: DirectoryConverterDefaults;
  heading?: string;
  subtitle?: string;
  converterPath?: string;
}

const capturedSwapProps: MockSwapProps[] = [];

vi.mock("./railor-swap-card", () => ({
  RailorSwapCard: (props: MockSwapProps) => {
    capturedSwapProps.push(props);
    return (
      <div
        data-testid="railor-swap-card"
        data-variant={props.variant}
        data-pair={`${props.defaults.from}-${props.defaults.to}`}
        data-path={props.converterPath ?? ""}
      >
        {props.heading ?? "Compare the price yourself"}
      </div>
    );
  },
}));

const { DirectoryBrowser, filterAndSortDirectoryProviders } = await import("./directory-browser");
type DirectoryFilterState = import("./directory-browser").DirectoryFilterState;

const stripHtml = (markup: string) =>
  markup
    .replace(/<[^>]+>/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#x27;/g, "'")
    .replace(/\s+/g, " ")
    .trim();

const EMPTY_STATE: DirectoryFilterState = {
  q: "",
  categories: [],
  useCases: [],
  dataCoverage: [],
  blockchains: [],
  paymentRails: [],
  rampSupport: [],
  audiences: [],
  regions: [],
  countries: [],
  currencies: [],
  apiOnly: false,
  alertOnly: false,
  sort: "richness",
};

function makeProvider(overrides: Partial<DirectoryIndexItem> & { slug: string; name: string }): DirectoryIndexItem {
  return {
    aliases: [],
    primaryCategory: "Transfer app",
    categories: ["Transfer app"],
    summary: "Recorded cross-border money movement provider.",
    websiteUrl: `https://${overrides.slug}.example`,
    domain: `${overrides.slug}.example`,
    hasLocalLogo: false,
    hasWordmark: false,
    useCases: ["Remittance"],
    dataCoverage: [],
    pricingTier: "directory_only",
    hasLiveQuote: false,
    hasCompleteSchedule: false,
    hasPublishedSchedule: false,
    hasKycGuide: false,
    hasComplianceRecord: false,
    hasWorldBankData: false,
    hasDbProfile: false,
    hasConnectedAdapter: false,
    hasActiveAlert: false,
    hasApi: false,
    hasSandbox: false,
    hasWebhooks: false,
    blockchains: [],
    paymentRails: [],
    rampSupport: [],
    assets: [],
    audiences: ["Personal"],
    regions: ["Global"],
    countries: ["US"],
    countryCount: 1,
    currencies: ["USD"],
    currencyCount: 1,
    scopeLabel: null,
    headquartersCountry: "US",
    headquartersCity: null,
    lastVerifiedAt: "2026-11-28",
    richnessScore: 10,
    sourceCount: 1,
    primaryCorridorLabel: null,
    ...overrides,
  };
}

const SAMPLE_PROVIDERS: DirectoryIndexItem[] = [
  makeProvider({
    slug: "wise",
    name: "Wise",
    aliases: ["TransferWise"],
    primaryCategory: "Transfer app",
    categories: ["Transfer app", "Multi-currency account"],
    summary: "Live public FX quotes and mid-market cross-border transfers across 40+ currencies.",
    hasLocalLogo: true,
    hasWordmark: true,
    useCases: ["Remittance", "Business payouts"],
    dataCoverage: ["live_quote", "kyc_guide"],
    pricingTier: "live_quote",
    hasLiveQuote: true,
    hasKycGuide: true,
    hasApi: true,
    paymentRails: ["ACH", "SEPA", "FPS", "IMPS"],
    audiences: ["Personal", "Business", "Freelancer"],
    regions: ["Europe", "North America", "Asia-Pacific"],
    countries: ["GB", "US", "IN", "DE"],
    countryCount: 80,
    currencies: ["USD", "GBP", "EUR", "INR"],
    currencyCount: 44,
    headquartersCountry: "GB",
    richnessScore: 95,
    sourceCount: 14,
    primaryCorridorLabel: "USD → INR",
  }),
  makeProvider({
    slug: "aspora",
    name: "Aspora",
    aliases: ["Vance"],
    primaryCategory: "Transfer app",
    categories: ["Transfer app"],
    summary: "NRI-focused remittance rail supporting GBP, USD, and AED transfers into India.",
    hasLocalLogo: true,
    useCases: ["Remittance"],
    dataCoverage: ["complete_schedule"],
    pricingTier: "complete_schedule",
    hasCompleteSchedule: true,
    hasPublishedSchedule: true,
    paymentRails: ["FPS", "IMPS", "UPI"],
    audiences: ["Personal"],
    regions: ["Europe", "Asia-Pacific"],
    countries: ["GB", "US", "IN"],
    countryCount: 6,
    currencies: ["GBP", "USD", "INR"],
    currencyCount: 5,
    headquartersCountry: "GB",
    richnessScore: 62,
    sourceCount: 5,
  }),
  makeProvider({
    slug: "hdfc-bank",
    name: "HDFC Bank",
    primaryCategory: "Bank",
    categories: ["Bank"],
    summary: "Commercial bank wire and inward remittance desk in India.",
    useCases: ["Wire transfer", "Export receiving"],
    dataCoverage: ["partial_schedule", "world_bank"],
    pricingTier: "partial_schedule",
    hasPublishedSchedule: true,
    hasWorldBankData: true,
    paymentRails: ["SWIFT", "NEFT"],
    audiences: ["Personal", "Business"],
    regions: ["Asia-Pacific"],
    countries: ["IN"],
    countryCount: 1,
    currencies: ["INR", "USD", "EUR"],
    currencyCount: 18,
    headquartersCountry: "IN",
    richnessScore: 44,
    sourceCount: 4,
  }),
  makeProvider({
    slug: "revolut",
    name: "Revolut",
    primaryCategory: "Bank",
    categories: ["Bank", "Transfer app"],
    summary: "European digital bank with multi-currency accounts and active corridor notice.",
    hasLocalLogo: true,
    hasActiveAlert: true,
    hasApi: true,
    useCases: ["Business payouts", "Multi-currency"],
    dataCoverage: ["live_quote"],
    pricingTier: "live_quote",
    hasLiveQuote: true,
    paymentRails: ["SEPA", "FPS", "SWIFT"],
    audiences: ["Personal", "Business"],
    regions: ["Europe"],
    countries: ["GB", "LT", "DE", "FR"],
    countryCount: 38,
    currencies: ["EUR", "GBP", "USD"],
    currencyCount: 30,
    headquartersCountry: "GB",
    richnessScore: 78,
    sourceCount: 9,
  }),
  makeProvider({
    slug: "circle",
    name: "Circle",
    primaryCategory: "Stablecoin rail",
    categories: ["Stablecoin rail"],
    summary: "Issuer of USDC and EURC with Cross-Chain Transfer Protocol across major chains.",
    hasApi: true,
    useCases: ["Stablecoin settlement", "Treasury"],
    dataCoverage: ["api"],
    pricingTier: "directory_only",
    blockchains: ["ethereum", "base", "solana", "polygon"],
    paymentRails: ["Fedwire", "SEPA"],
    rampSupport: ["On-ramp", "Off-ramp"],
    assets: ["USDC", "EURC"],
    audiences: ["Business"],
    regions: ["Global", "North America", "Europe"],
    countries: [],
    countryCount: 0,
    currencies: ["USD", "EUR"],
    currencyCount: 2,
    scopeLabel: "Global on-chain protocol",
    headquartersCountry: "US",
    richnessScore: 70,
    sourceCount: 8,
  }),
  makeProvider({
    slug: "corridor-only",
    name: "Atlas Remit",
    primaryCategory: "Remittance desk",
    categories: ["Remittance desk"],
    summary: "Survey-benchmarked corridor payout operator.",
    pricingTier: "survey_only",
    hasWorldBankData: true,
    countries: [],
    countryCount: 0,
    currencies: [],
    currencyCount: 0,
    scopeLabel: null,
    headquartersCountry: null,
    richnessScore: 15,
    sourceCount: 1,
    primaryCorridorLabel: "USD → MXN",
  }),
];

function makeCatalog(providers: DirectoryIndexItem[] = SAMPLE_PROVIDERS): DirectoryCatalogPayload {
  return {
    providers,
    facets: {
      categories: [
        { value: "Transfer app", label: "Transfer app", count: 3 },
        { value: "Bank", label: "Bank", count: 2 },
        { value: "Stablecoin rail", label: "Stablecoin rail", count: 1 },
        { value: "Remittance desk", label: "Remittance desk", count: 1 },
      ],
      useCases: [
        { value: "Remittance", label: "Remittance", count: 2 },
        { value: "Business payouts", label: "Business payouts", count: 2 },
        { value: "Stablecoin settlement", label: "Stablecoin settlement", count: 1 },
      ],
      dataCoverage: [
        { value: "live_quote", label: "Live quotes", count: 2 },
        { value: "complete_schedule", label: "Complete fee schedule", count: 1 },
        { value: "partial_schedule", label: "Partial fee schedule", count: 1 },
        { value: "world_bank", label: "World Bank benchmark", count: 2 },
      ],
      blockchains: [
        { value: "base", label: "Base", count: 1 },
        { value: "ethereum", label: "Ethereum", count: 1 },
        { value: "solana", label: "Solana", count: 1 },
      ],
      paymentRails: [
        { value: "SEPA", label: "SEPA", count: 3 },
        { value: "IMPS", label: "IMPS", count: 2 },
        { value: "SWIFT", label: "SWIFT", count: 2 },
      ],
      rampSupport: [
        { value: "On-ramp", label: "On-ramp", count: 1 },
        { value: "Off-ramp", label: "Off-ramp", count: 1 },
      ],
      audiences: [
        { value: "Personal", label: "Personal", count: 4 },
        { value: "Business", label: "Business", count: 4 },
        { value: "Freelancer", label: "Freelancer", count: 1 },
      ],
      regions: [
        { value: "Europe", label: "Europe", count: 4 },
        { value: "Asia-Pacific", label: "Asia-Pacific", count: 3 },
        { value: "North America", label: "North America", count: 2 },
      ],
      countries: [
        { value: "US", label: "United States", count: 2 },
        { value: "GB", label: "United Kingdom", count: 3 },
        { value: "IN", label: "India", count: 3 },
      ],
      currencies: [
        { value: "USD", label: "USD", count: 5 },
        { value: "INR", label: "INR", count: 3 },
        { value: "EUR", label: "EUR", count: 4 },
      ],
    },
    stats: {
      totalProviders: 684,
      liveQuoteCount: 28,
      publishedScheduleCount: 47,
      completeScheduleCount: 19,
      kycVerifiedCount: 59,
      complianceCount: 34,
      worldBankCount: 312,
      apiProviderCount: 64,
      countryCount: 142,
      currencyCount: 98,
      blockchainCount: 15,
      activeAlertCount: 3,
      worldBankPeriod: "2026 Q2",
      lastReviewedAt: "2026-11-30",
    },
  };
}

describe("filterAndSortDirectoryProviders", () => {
  it("matches by provider name, alias ('Vance' -> aspora), rail, currency, and ISO country name", () => {
    const byAlias = filterAndSortDirectoryProviders(SAMPLE_PROVIDERS, {
      ...EMPTY_STATE,
      q: "Vance",
    });
    expect(byAlias.map((p) => p.slug)).toEqual(["aspora"]);

    const byName = filterAndSortDirectoryProviders(SAMPLE_PROVIDERS, {
      ...EMPTY_STATE,
      q: "transferwise",
    });
    expect(byName.map((p) => p.slug)).toEqual(["wise"]);

    const byMultiToken = filterAndSortDirectoryProviders(SAMPLE_PROVIDERS, {
      ...EMPTY_STATE,
      q: "sepa circle",
    });
    expect(byMultiToken.map((p) => p.slug)).toEqual(["circle"]);

    const byCountryName = filterAndSortDirectoryProviders(SAMPLE_PROVIDERS, {
      ...EMPTY_STATE,
      q: "Lithuania",
    });
    expect(byCountryName.map((p) => p.slug)).toEqual(["revolut"]);
  });

  it("applies OR logic within a multi-select facet", () => {
    const result = filterAndSortDirectoryProviders(SAMPLE_PROVIDERS, {
      ...EMPTY_STATE,
      categories: ["Bank", "Transfer app"],
    });
    expect(result.map((p) => p.slug)).toEqual(["wise", "revolut", "aspora", "hdfc-bank"]);

    const chains = filterAndSortDirectoryProviders(SAMPLE_PROVIDERS, {
      ...EMPTY_STATE,
      blockchains: ["solana", "arbitrum"],
    });
    expect(chains.map((p) => p.slug)).toEqual(["circle"]);
  });

  it("applies AND logic across facets, apiOnly, and alertOnly", () => {
    const bankInEuropeWithApi = filterAndSortDirectoryProviders(SAMPLE_PROVIDERS, {
      ...EMPTY_STATE,
      categories: ["Bank"],
      regions: ["Europe"],
      apiOnly: true,
    });
    expect(bankInEuropeWithApi.map((p) => p.slug)).toEqual(["revolut"]);

    const bankInEuropeWithAlert = filterAndSortDirectoryProviders(SAMPLE_PROVIDERS, {
      ...EMPTY_STATE,
      categories: ["Bank", "Transfer app"],
      regions: ["Europe"],
      apiOnly: true,
      alertOnly: true,
    });
    expect(bankInEuropeWithAlert.map((p) => p.slug)).toEqual(["revolut"]);

    const impossible = filterAndSortDirectoryProviders(SAMPLE_PROVIDERS, {
      ...EMPTY_STATE,
      categories: ["Bank"],
      regions: ["Asia-Pacific"],
      apiOnly: true,
    });
    expect(impossible).toEqual([]);
  });

  it("sorts accurately across all 6 sort orders without mutating input", () => {
    const snapshot = SAMPLE_PROVIDERS.map((p) => p.slug);

    const byRichness = filterAndSortDirectoryProviders(SAMPLE_PROVIDERS, {
      ...EMPTY_STATE,
      sort: "richness",
    });
    expect(byRichness.map((p) => p.slug)).toEqual([
      "wise",
      "revolut",
      "circle",
      "aspora",
      "hdfc-bank",
      "corridor-only",
    ]);

    const byNameAsc = filterAndSortDirectoryProviders(SAMPLE_PROVIDERS, {
      ...EMPTY_STATE,
      sort: "name_asc",
    });
    expect(byNameAsc.map((p) => p.slug)).toEqual([
      "aspora",
      "corridor-only",
      "circle",
      "hdfc-bank",
      "revolut",
      "wise",
    ]);

    const byNameDesc = filterAndSortDirectoryProviders(SAMPLE_PROVIDERS, {
      ...EMPTY_STATE,
      sort: "name_desc",
    });
    expect(byNameDesc.map((p) => p.slug)).toEqual([
      "wise",
      "revolut",
      "hdfc-bank",
      "circle",
      "corridor-only",
      "aspora",
    ]);

    // live_first guarantees live > complete > partial > survey > directory_only
    const byLiveFirst = filterAndSortDirectoryProviders(SAMPLE_PROVIDERS, {
      ...EMPTY_STATE,
      sort: "live_first",
    });
    expect(byLiveFirst.map((p) => p.slug)).toEqual([
      "wise",
      "revolut",
      "aspora",
      "hdfc-bank",
      "corridor-only",
      "circle",
    ]);

    const byCountries = filterAndSortDirectoryProviders(SAMPLE_PROVIDERS, {
      ...EMPTY_STATE,
      sort: "countries_desc",
    });
    expect(byCountries.map((p) => p.slug)).toEqual([
      "wise",
      "revolut",
      "aspora",
      "hdfc-bank",
      "circle",
      "corridor-only",
    ]);

    const byCurrencies = filterAndSortDirectoryProviders(SAMPLE_PROVIDERS, {
      ...EMPTY_STATE,
      sort: "currencies_desc",
    });
    expect(byCurrencies.map((p) => p.slug)).toEqual([
      "wise",
      "revolut",
      "hdfc-bank",
      "aspora",
      "circle",
      "corridor-only",
    ]);

    expect(SAMPLE_PROVIDERS.map((p) => p.slug)).toEqual(snapshot);
  });
});

describe("DirectoryBrowser SSR rendering", () => {
  it("renders editorial hero, live stats, swap strip, all 10 filter facets, provider cards, and zero emojis", () => {
    capturedSwapProps.length = 0;
    const markup = renderToStaticMarkup(<DirectoryBrowser catalog={makeCatalog()} />);
    const text = stripHtml(markup);

    expect(text).toContain("Railor Provider Directory");
    expect(text).toContain("Find Providers");
    expect(text).toContain("684 recorded providers");
    expect(text).toContain("142 countries");
    expect(text).toContain("47 fee schedules");
    expect(text).toContain("59 KYC guides");
    expect(text).toContain("312 World Bank benchmarks");

    // Verify embedded RailorSwapCard defaults contract
    expect(capturedSwapProps).toHaveLength(1);
    const swapCall = capturedSwapProps[0];
    expect(swapCall).toBeDefined();
    if (!swapCall) throw new Error("Expected RailorSwapCard to be rendered once");
    expect(swapCall.variant).toBe("strip");
    expect(swapCall.converterPath).toBe("/app/prices");
    expect(swapCall.defaults).toMatchObject({
      mode: "fiat",
      from: "USD",
      to: "INR",
      amount: 1000,
      profile: "personal",
      direction: "send",
    });
    expect(swapCall.defaults.quickCorridors.map((c) => `${c.from}->${c.to}`)).toEqual([
      "USD->INR",
      "USD->EUR",
      "GBP->INR",
      "USDC->INR",
    ]);
    expect(swapCall.defaults.quickCorridors[3]?.mode).toBe("stablecoin");

    // All 10 left sidebar facets + quick toggles
    for (const heading of [
      "CATEGORY",
      "USE CASES",
      "DATA & PRICING",
      "BLOCKCHAINS SUPPORTED",
      "PAYMENT RAILS",
      "ON / OFF-RAMPS",
      "AUDIENCE",
      "REGION",
      "COUNTRY",
      "CURRENCY",
      "Developer API available",
      "Has regulatory alert",
    ]) {
      expect(text).toContain(heading);
    }

    // Provider profile links and badges
    for (const provider of SAMPLE_PROVIDERS) {
      expect(markup).toContain(`href="/app/directory/${provider.slug}"`);
      expect(text).toContain(provider.name);
    }
    expect(text).toContain("Alert");
    expect(text).toContain("Live");
    expect(text).toContain("Verified fee");
    expect(text).toContain("API");
    expect(text).toContain("Global on-chain protocol");
    expect(text).toContain("80 countries · 44 currencies");
    expect(text).toContain("USD → MXN");
    expect(text).toContain("Showing 1–6 of 6 providers");

    // Default floating CTA when canUseAsk is false
    expect(markup).toContain('href="/app/prices"');
    expect(text).toContain("Compare live prices");

    // Strictly zero Unicode emojis in markup or copy
    expect(/\p{Extended_Pictographic}/u.test(text)).toBe(false);
  });

  it("switches floating CTA to Metabolic Ask when canUseAsk is true", () => {
    const markup = renderToStaticMarkup(<DirectoryBrowser catalog={makeCatalog()} canUseAsk />);
    const text = stripHtml(markup);
    expect(markup).toContain('href="/app/ask"');
    expect(text).toContain("Find with Metabolic");
  });

  it("hydrates initialFilters into active chips and renders empty state when zero providers match", () => {
    const filteredMarkup = renderToStaticMarkup(
      <DirectoryBrowser
        catalog={makeCatalog()}
        initialFilters={{ category: "Bank", region: "Europe", api: true }}
      />,
    );
    const filteredText = stripHtml(filteredMarkup);
    expect(filteredText).toContain("Category: Bank");
    expect(filteredText).toContain("Region: Europe");
    expect(filteredText).toContain("Capability: Developer API");
    expect(filteredText).toContain("Showing 1–1 of 1 provider");
    expect(filteredMarkup).toContain('href="/app/directory/revolut"');
    expect(filteredMarkup).not.toContain('href="/app/directory/wise"');

    const emptyMarkup = renderToStaticMarkup(
      <DirectoryBrowser catalog={makeCatalog()} initialFilters={{ q: "nonexistent-rail-xyz" }} />,
    );
    const emptyText = stripHtml(emptyMarkup);
    expect(emptyText).toContain("No providers match those filters");
    expect(emptyText).toContain("Reset all filters");
  });

  it("paginates at 24 providers initially and shows batch load-more controls", () => {
    const manyProviders = Array.from({ length: 110 }, (_, idx) =>
      makeProvider({
        slug: `provider-${idx + 1}`,
        name: `Provider ${String(idx + 1).padStart(3, "0")}`,
        richnessScore: 200 - idx,
      }),
    );
    const markup = renderToStaticMarkup(
      <DirectoryBrowser catalog={makeCatalog(manyProviders)} />,
    );
    const text = stripHtml(markup);
    expect(text).toContain("Showing 1–24 of 110 providers");
    expect(text).toContain("Show 24 more");
    expect(text).toContain("86 remaining");
    expect(text).toContain("Show 72 more");
    expect(markup).toContain('href="/app/directory/provider-24"');
    expect(markup).not.toContain('href="/app/directory/provider-25"');
  });
});
