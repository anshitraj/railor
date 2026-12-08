import { describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import type { DirectoryConverterDefaults, DirectoryDetailRecord } from "../../../lib/provider-directory-types";

vi.mock("next/navigation", () => ({
  useRouter: () => ({
    push: vi.fn(),
    replace: vi.fn(),
    prefetch: vi.fn(),
  }),
}));

import { RailorSwapCard, buildConverterHref } from "./railor-swap-card";
import { DirectoryDetailView } from "./directory-detail";

const EMOJI_PATTERN = /\p{Extended_Pictographic}/u;

const stripHtml = (markup: string) =>
  markup
    .replace(/<[^>]+>/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&#x27;|&apos;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/\s+/g, " ")
    .trim();

const fiatDefaults: DirectoryConverterDefaults = {
  mode: "fiat",
  from: "USD",
  to: "INR",
  amount: 5000,
  profile: "freelancer",
  direction: "receive",
  quickCorridors: [
    { from: "USD", to: "INR", label: "USD -> INR" },
    { from: "EUR", to: "INR", label: "EUR -> INR" },
    { from: "GBP", to: "INR", label: "GBP -> INR" },
    { from: "AED", to: "INR", label: "AED -> INR" },
  ],
  recordedFeeHint: "Published schedule: 0.35% flat collection fee",
};

const stablecoinDefaults: DirectoryConverterDefaults = {
  mode: "stablecoin",
  from: "USDC",
  to: "EUR",
  amount: 1000,
  profile: "business",
  direction: "send",
  asset: "USDC",
  network: "base",
  dest: "EUR",
  quickCorridors: [
    { from: "USDC", to: "EUR", label: "USDC Base -> EUR", mode: "stablecoin", asset: "USDC", network: "base" },
  ],
  recordedFeeHint: null,
};

describe("buildConverterHref", () => {
  it("builds exact fiat converter URL with providerSlug, freelancer profile, and receive direction", () => {
    const href = buildConverterHref({
      mode: "fiat",
      from: "usd",
      to: "inr",
      amount: 5000,
      profile: "freelancer",
      direction: "receive",
      providerSlug: "wise",
    });

    expect(href).toBe(
      "/app/prices?from=USD&to=INR&amount=5000&market=1&profile=freelancer&direction=receive&purpose=services&provider=wise",
    );
  });

  it("uses purpose=personal for personal fiat transfers and omits provider when unset", () => {
    const href = buildConverterHref({
      mode: "fiat",
      from: "GBP",
      to: "EUR",
      amount: 750,
      profile: "personal",
      direction: "send",
    });

    expect(href).toBe(
      "/app/prices?from=GBP&to=EUR&amount=750&market=1&profile=personal&direction=send&purpose=personal",
    );
  });

  it("builds exact stablecoin converter URL for USDC on base to EUR", () => {
    const href = buildConverterHref({
      mode: "stablecoin",
      from: "USDC",
      to: "EUR",
      amount: 1000,
      profile: "business",
      direction: "send",
      asset: "USDC",
      network: "base",
      dest: "EUR",
    });

    expect(href).toBe(
      "/app/prices?mode=stablecoin&asset=USDC&network=base&dest=EUR&amount=1000&profile=business",
    );
  });

  it("normalizes bnb-chain to bnb in stablecoin converter links", () => {
    const href = buildConverterHref({
      mode: "stablecoin",
      from: "USDT",
      to: "INR",
      amount: 2500,
      profile: "personal",
      direction: "send",
      asset: "USDT",
      network: "bnb-chain",
      dest: "INR",
    });

    expect(href).toBe(
      "/app/prices?mode=stablecoin&asset=USDT&network=bnb&dest=INR&amount=2500&profile=personal",
    );
  });

  it("falls back to 1000 for invalid, zero, negative, or non-finite amounts", () => {
    for (const badAmount of [0, -100, Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY]) {
      const fiatHref = buildConverterHref({
        mode: "fiat",
        from: "USD",
        to: "INR",
        amount: badAmount,
        profile: "personal",
        direction: "send",
      });
      expect(fiatHref).toContain("amount=1000");

      const stableHref = buildConverterHref({
        mode: "stablecoin",
        from: "USDC",
        to: "EUR",
        amount: badAmount,
        profile: "business",
        direction: "send",
        asset: "USDC",
        network: "base",
        dest: "EUR",
      });
      expect(stableHref).toContain("amount=1000");
    }
  });
});

describe("RailorSwapCard SSR rendering", () => {
  it("renders variant='strip' with CTA, exact /app/prices href, no-mock disclaimer, and zero emojis", () => {
    const markup = renderToStaticMarkup(
      <RailorSwapCard
        variant="strip"
        defaults={{ ...fiatDefaults, amount: 1000, direction: "send", profile: "personal" }}
      />,
    );
    const plain = stripHtml(markup);
    const expectedHref =
      "/app/prices?from=USD&amp;to=INR&amp;amount=1000&amp;market=1&amp;profile=personal&amp;direction=send&amp;purpose=personal";

    expect(markup).toContain('data-variant="strip"');
    expect(markup).toContain(`href="${expectedHref}"`);
    expect(markup).toContain("/brand/railor-r.png");
    expect(plain).toContain("Compare the price yourself");
    expect(plain).toContain("Live rates & exact fees load on Railor's converter — never mocked.");
    expect(plain).toContain("Published schedule: 0.35% flat collection fee");
    expect(EMOJI_PATTERN.test(plain)).toBe(false);
  });

  it("renders variant='detail' with provider pre-selection, live quote placeholder, disclaimer, and zero emojis", () => {
    const markup = renderToStaticMarkup(
      <RailorSwapCard
        variant="detail"
        defaults={fiatDefaults}
        providerSlug="wise"
        providerName="Wise"
      />,
    );
    const plain = stripHtml(markup);
    const expectedHref =
      "/app/prices?from=USD&amp;to=INR&amp;amount=5000&amp;market=1&amp;profile=freelancer&amp;direction=receive&amp;purpose=services&amp;provider=wise";

    expect(markup).toContain('data-variant="detail"');
    expect(markup).toContain(`href="${expectedHref}"`);
    expect(plain).toContain("Compare the price yourself");
    expect(plain).toContain("Live quote on converter");
    expect(plain).toContain("Live rates & exact fees load on Railor's converter — never mocked.");
    expect(plain).toContain("Pre-selects Wise on supported corridors");
    expect(EMOJI_PATTERN.test(plain)).toBe(false);
  });

  it("renders stablecoin defaults cleanly in variant='detail' with exact stablecoin query params", () => {
    const markup = renderToStaticMarkup(
      <RailorSwapCard variant="detail" defaults={stablecoinDefaults} />,
    );
    const plain = stripHtml(markup);
    const expectedHref =
      "/app/prices?mode=stablecoin&amp;asset=USDC&amp;network=base&amp;dest=EUR&amp;amount=1000&amp;profile=business";

    expect(markup).toContain(`href="${expectedHref}"`);
    expect(plain).toContain("Compare the price yourself");
    expect(plain).toContain("Settlement network");
    expect(plain).toContain("Base");
    expect(EMOJI_PATTERN.test(plain)).toBe(false);
  });
});

describe("DirectoryDetailView SSR smoke check", () => {
  it("renders partial reference missing items, World Bank survey badge, alerts, and zero emojis", () => {
    const sampleRecord: DirectoryDetailRecord = {
      slug: "acme-pay",
      name: "Acme Pay",
      aliases: ["AcmeFX"],
      primaryCategory: "Cross-border payments",
      categories: ["Cross-border payments", "Business accounts"],
      summary: "Multi-currency cross-border payment provider.",
      websiteUrl: "https://acmepay.example",
      domain: "acmepay.example",
      hasLocalLogo: false,
      hasWordmark: false,
      useCases: ["Supplier payouts", "Invoice collection"],
      dataCoverage: ["Published schedule", "KYC guide", "World Bank RPW"],
      pricingTier: "partial_schedule",
      hasLiveQuote: false,
      hasCompleteSchedule: false,
      hasPublishedSchedule: true,
      hasKycGuide: true,
      hasComplianceRecord: true,
      hasWorldBankData: true,
      hasDbProfile: true,
      hasConnectedAdapter: false,
      hasActiveAlert: true,
      hasApi: true,
      hasSandbox: true,
      hasWebhooks: true,
      blockchains: ["Ethereum", "Base", "Polygon", "Arbitrum", "Optimism", "Solana"],
      paymentRails: ["ACH", "SEPA", "FPS", "IMPS", "NEFT", "SWIFT"],
      rampSupport: [],
      assets: ["USDC", "USDT"],
      audiences: ["Freelancer", "Business"],
      regions: ["North America", "Europe", "South Asia"],
      countries: ["US", "GB", "IN"],
      countryCount: 3,
      currencies: ["USD", "EUR", "GBP", "INR"],
      currencyCount: 4,
      scopeLabel: null,
      headquartersCountry: "United Kingdom",
      headquartersCity: "London",
      lastVerifiedAt: "2026-12-01",
      richnessScore: 7,
      sourceCount: 2,
      primaryCorridorLabel: "USD -> INR",
      headline: "Multi-currency payouts and virtual receiving accounts.",
      overviewParagraphs: ["Acme Pay provides cross-border transfers and business receiving accounts."],
      highlights: ["Published fee schedule observed on 2026-12-01"],
      recordedDimensions: [
        { label: "Live quote", recorded: false, detail: "No public live quote adapter." },
        { label: "KYC guide", recorded: true, detail: "First-party document checklist recorded." },
      ],
      docsUrl: "https://docs.acmepay.example",
      statusPageUrl: "https://status.acmepay.example",
      pricingPageUrl: "https://acmepay.example/pricing",
      licensingSummary: "Authorized payment institution in recorded jurisdictions.",
      advertisedSettlement: "1-2 business days",
      onboardingDays: 2,
      sdkLanguages: ["TypeScript"],
      liveQuoteAdapters: [],
      customerProfileNote: "Business accounts require company verification.",
      converterDefaults: fiatDefaults,
      publishedSchedules: [
        {
          product: "Business international wire",
          sourceUrl: "https://acmepay.example/pricing",
          observedAt: "2026-12-01",
          partial: true,
          missing: ["Live FX spread is quoted inside account after sign-in."],
          payMethods: ["Bank transfer"],
          taxIncluded: false,
          taxNote: "Local taxes billed separately.",
          receipt: "Downloadable PDF transfer confirmation",
          side: "payer",
          notes: ["Fixed wire fee published per tier."],
        },
      ],
      receivingProduct: null,
      cryptoVenue: null,
      pricingReview: null,
      facts: [{ label: "Settlement cutoff", value: "16:00 UTC", sourceUrl: "https://acmepay.example/docs" }],
      delivery: null,
      payerReceiptNote: null,
      routes: [
        {
          source: "database",
          fromCurrency: "USD",
          toCurrency: "INR",
          originCountry: "US",
          destinationCountry: "IN",
          product: "Local payout",
          rail: "IMPS",
          network: null,
          asset: null,
          profiles: ["business"],
          settlement: "Same business day",
          limits: "Up to $50,000",
          availability: "Active",
          note: null,
          sourceUrl: null,
        },
      ],
      worldBank: {
        providerType: "Money transfer operator",
        period: "Q2 2026",
        sampleCount: 1,
        sourceCurrencies: ["USD"],
        receivingCountries: ["IN"],
        samples: [
          {
            corridor: "US -> IN",
            fromCurrency: "USD",
            toCountry: "IN",
            toCountryName: "India",
            product: "Account transfer",
            feePct: 0.9,
            totalCostPct: 2.15,
            speed: "1-2 days",
            channel: "Online",
          },
        ],
        sourceUrl: "https://remittanceprices.worldbank.org",
        attribution: "World Bank Remittance Prices Worldwide (CC BY 4.0).",
      },
      kycRecords: [
        {
          forLabel: "Business",
          profiles: ["business"],
          countries: ["IN"],
          scope: "Indian private limited companies.",
          verifiedBy: ["Persona"],
          documents: ["Certificate of incorporation", "Company PAN"],
          documentsNote: "Director selfie completed in app.",
          documentsUrl: "https://acmepay.example/kyc",
          approvalTime: "1-2 business days",
        },
      ],
      complianceRecords: [
        {
          status: "Advisory",
          regime: "UK FCA",
          title: "Scheduled onboarding review",
          summary: "Additional documentation requested for high-risk industries.",
          severity: "alert",
          countries: ["GB"],
          currencies: ["GBP"],
          sourceUrl: "https://acmepay.example/notice",
          reviewedAt: "2026-11-28",
        },
      ],
      alerts: [
        {
          status: "Advisory",
          regime: "UK FCA",
          title: "Scheduled onboarding review",
          summary: "Additional documentation requested for high-risk industries.",
          severity: "alert",
          countries: ["GB"],
          currencies: ["GBP"],
          sourceUrl: "https://acmepay.example/notice",
          reviewedAt: "2026-11-28",
        },
      ],
      dbProducts: [],
      dbFees: [],
      dbLimits: [],
      dbRequirements: [],
      sourceLinks: [
        {
          label: "Acme Pay pricing page",
          url: "https://acmepay.example/pricing",
          kind: "pricing",
          observedAt: "2026-12-01",
        },
        {
          label: "Acme Pay KYC guide",
          url: "https://acmepay.example/kyc",
          kind: "kyc",
          observedAt: "2026-12-01",
        },
      ],
      countryNames: [
        { code: "US", name: "United States" },
        { code: "GB", name: "United Kingdom" },
        { code: "IN", name: "India" },
      ],
      useCaseCards: [
        {
          id: "uc-1",
          eyebrow: "PAYOUTS",
          title: "Supplier settlements",
          description: "Send multi-currency bank payouts to overseas contractors.",
          compareHref: "/app/prices?from=USD&to=INR&provider=acme-pay",
          compareLabel: "Compare payout rates",
        },
      ],
      relatedProviders: [],
      contributingRegistries: ["published_pricing", "provider_kyc"],
    };

    const markup = renderToStaticMarkup(<DirectoryDetailView record={sampleRecord} canUseAsk />);
    const plain = stripHtml(markup);

    expect(plain).toContain("Acme Pay");
    expect(plain).toContain("Partial reference");
    expect(plain).toContain("Live FX spread is quoted inside account after sign-in.");
    expect(plain).toContain("Historical survey (Q2 2026) — not today's live quote");
    expect(plain).toContain("Not recorded");
    expect(plain).toContain("Scheduled onboarding review");
    expect(plain).toContain("Compare the price yourself");
    expect(plain).toContain("Ask Metabolic");
    expect(plain).toContain("Show more (+1)");
    expect(EMOJI_PATTERN.test(plain)).toBe(false);
  });
});
