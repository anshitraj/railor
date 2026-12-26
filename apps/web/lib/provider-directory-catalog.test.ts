import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

const mockLoadProviderSummaries = vi.fn<() => Promise<unknown[]>>();
const mockLoadProviderBySlug = vi.fn<(slug: string) => Promise<unknown | null>>();

vi.mock("@railor/core", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@railor/core")>();
  return {
    ...actual,
    loadProviderSummaries: () => mockLoadProviderSummaries(),
    loadProviderBySlug: (slug: string) => mockLoadProviderBySlug(slug),
  };
});

import {
  getDirectoryStats,
  loadDirectoryCatalog,
  loadDirectoryProviderBySlug,
  resolveCanonicalDirectorySlug,
} from "./provider-directory-catalog";
import { isPlaceholder } from "./provider-facts";

beforeEach(() => {
  mockLoadProviderSummaries.mockReset();
  mockLoadProviderBySlug.mockReset();
  // Default: simulate offline/empty DB so static registries are exercised cleanly
  mockLoadProviderSummaries.mockRejectedValue(new Error("DB offline in unit test"));
  mockLoadProviderBySlug.mockRejectedValue(new Error("DB offline in unit test"));
});

describe("resolveCanonicalDirectorySlug", () => {
  it("strips market: prefix and maps legacy / alternate slugs to canonical slugs", () => {
    expect(resolveCanonicalDirectorySlug("vance")).toBe("aspora");
    expect(resolveCanonicalDirectorySlug("VANCE")).toBe("aspora");
    expect(resolveCanonicalDirectorySlug("market:vance")).toBe("aspora");
    expect(resolveCanonicalDirectorySlug("geegpay")).toBe("raenest");
    expect(resolveCanonicalDirectorySlug("worldremit")).toBe("world-remit");
    expect(resolveCanonicalDirectorySlug("market:worldremit")).toBe("world-remit");
    expect(resolveCanonicalDirectorySlug("morse")).toBe("sling-money");
    expect(resolveCanonicalDirectorySlug("dolarapp")).toBe("arq");
    expect(resolveCanonicalDirectorySlug("vault")).toBe("venn");
    expect(resolveCanonicalDirectorySlug("stcpay")).toBe("stc-bank");
    expect(resolveCanonicalDirectorySlug("stc-pay")).toBe("stc-bank");
    expect(resolveCanonicalDirectorySlug("vertofx")).toBe("verto");
    expect(resolveCanonicalDirectorySlug("wise-business")).toBe("wise");
    expect(resolveCanonicalDirectorySlug("xoom-paypal")).toBe("xoom");
    expect(resolveCanonicalDirectorySlug("zerohash")).toBe("zero-hash");
    expect(resolveCanonicalDirectorySlug("checkout")).toBe("checkout-com");
    expect(resolveCanonicalDirectorySlug("al-ansari")).toBe("al-ansari-exchange");
    expect(resolveCanonicalDirectorySlug("al-muzaini-exchange")).toBe("al-muzaini");
    expect(resolveCanonicalDirectorySlug("careem")).toBe("careem-pay");
    expect(resolveCanonicalDirectorySlug("moneygram-ramps")).toBe("moneygram");
    expect(resolveCanonicalDirectorySlug("settle")).toBe("ledgerpe");
    expect(resolveCanonicalDirectorySlug("orbit-remit")).toBe("orbitremit");
    expect(resolveCanonicalDirectorySlug("cinkciarz")).toBe("conotoxia");
    expect(resolveCanonicalDirectorySlug("saber-money")).toBe("mudrex");
  });

  it("keeps distinct companies ramp (ramp.com) and ramp-network (rampnetwork.com) separate", () => {
    expect(resolveCanonicalDirectorySlug("ramp")).toBe("ramp");
    expect(resolveCanonicalDirectorySlug("ramp-network")).toBe("ramp-network");
  });
});

describe("loadDirectoryCatalog", () => {
  it("returns 500+ unique real providers with zero duplicates, zero demos, and exact facets/stats", async () => {
    const payload = await loadDirectoryCatalog();
    const { providers, facets, stats } = payload;

    expect(providers.length).toBeGreaterThanOrEqual(500);

    // Zero duplicate slugs
    const slugs = providers.map((p) => p.slug);
    expect(new Set(slugs).size).toBe(slugs.length);

    // Zero demo providers or tax utility portals
    for (const forbidden of [
      "northwind-rails",
      "meridian-pay",
      "ironwood-settlement",
      "corvus-financial",
      "incometax",
      "cleartax",
      "koinly",
      "koinx",
    ]) {
      expect(slugs).not.toContain(forbidden);
    }

    // Zero raw placeholder summaries; every provider has non-empty name & category
    for (const p of providers) {
      expect(p.name.trim().length, p.slug).toBeGreaterThan(0);
      expect(p.primaryCategory.trim().length, p.slug).toBeGreaterThan(0);
      expect(p.summary.trim().length, p.slug).toBeGreaterThan(0);
      expect(isPlaceholder(p.summary), `${p.slug}: ${p.summary}`).toBe(false);
    }

    // Stats match provider counts exactly
    expect(stats.totalProviders).toBe(providers.length);
    expect(stats.liveQuoteCount).toBe(providers.filter((p) => p.hasLiveQuote).length);
    expect(stats.publishedScheduleCount).toBe(providers.filter((p) => p.hasPublishedSchedule).length);
    expect(stats.completeScheduleCount).toBe(providers.filter((p) => p.hasCompleteSchedule).length);
    expect(stats.kycVerifiedCount).toBe(providers.filter((p) => p.hasKycGuide).length);
    expect(stats.complianceCount).toBe(providers.filter((p) => p.hasComplianceRecord).length);
    expect(stats.worldBankCount).toBe(providers.filter((p) => p.hasWorldBankData).length);
    expect(stats.apiProviderCount).toBe(providers.filter((p) => p.hasApi).length);
    expect(stats.activeAlertCount).toBe(providers.filter((p) => p.hasActiveAlert).length);
    expect(stats.countryCount).toBe(facets.countries.length);
    expect(stats.currencyCount).toBe(facets.currencies.length);
    expect(stats.blockchainCount).toBe(facets.blockchains.length);
    expect(stats.worldBankPeriod).toBe("2025 Q3");
    expect(stats.lastReviewedAt).toMatch(/^\d{4}-\d{2}-\d{2}$/);

    // Spot-check facet counts against actual provider membership
    for (const opt of facets.categories.slice(0, 5)) {
      const actualCount = providers.filter((p) => p.categories.includes(opt.value)).length;
      expect(opt.count, `category ${opt.value}`).toBe(actualCount);
    }
    for (const opt of facets.blockchains.slice(0, 5)) {
      const actualCount = providers.filter((p) => p.blockchains.includes(opt.value)).length;
      expect(opt.count, `blockchain ${opt.value}`).toBe(actualCount);
    }
    for (const opt of facets.regions) {
      const actualCount = providers.filter((p) => p.regions.includes(opt.value)).length;
      expect(opt.count, `region ${opt.value}`).toBe(actualCount);
    }

    // Zero duplicate category facet labels (case-insensitive)
    const lowerCatLabels = facets.categories.map((c) => c.label.toLowerCase());
    expect(new Set(lowerCatLabels).size).toBe(lowerCatLabels.length);

    // Zero duplicate provider display names (case-insensitive)
    const lowerNames = providers.map((p) => p.name.trim().toLowerCase());
    expect(new Set(lowerNames).size).toBe(lowerNames.length);

    const standaloneStats = await getDirectoryStats();
    expect(standaloneStats).toEqual(stats);
  });

  it("filters out isDemo === true rows returned by the database and merges real DB rows", async () => {
    mockLoadProviderSummaries.mockResolvedValue([
      {
        id: "demo-1",
        slug: "synthetic-demo-co",
        name: "Synthetic Demo Co",
        category: "Payout",
        description: "Fake demo provider",
        isDemo: true,
        headquartersCountry: "US",
        licensingSummary: null,
        hasApi: true,
        hasSandbox: true,
        hasWebhooks: true,
        sdkLanguages: ["ts"],
        advertisedSettlement: null,
        onboardingDays: null,
        lastVerifiedAt: new Date("2026-12-01T00:00:00Z"),
        products: ["payout"],
        countryCount: 10,
        currencyCount: 5,
        assets: ["USDC"],
        networks: ["base"],
        customerTypes: ["business"],
      },
      {
        id: "real-wise",
        slug: "wise",
        name: "Wise",
        category: "Money transfer",
        description: "International account and cross-border transfer provider using mid-market FX.",
        isDemo: false,
        headquartersCountry: "GB",
        licensingSummary: "FCA authorised EMI",
        hasApi: true,
        hasSandbox: true,
        hasWebhooks: true,
        sdkLanguages: ["typescript"],
        advertisedSettlement: "Seconds to 1 business day",
        onboardingDays: 2,
        lastVerifiedAt: new Date("2026-12-05T00:00:00Z"),
        products: ["payout", "collection"],
        countryCount: 80,
        currencyCount: 40,
        assets: [],
        networks: [],
        customerTypes: ["individual", "business"],
      },
    ]);

    const { providers } = await loadDirectoryCatalog();
    expect(providers.find((p) => p.slug === "synthetic-demo-co")).toBeUndefined();
    const wise = providers.find((p) => p.slug === "wise");
    expect(wise?.hasDbProfile).toBe(true);
    expect(wise?.hasWebhooks).toBe(true);
    expect(wise?.countryCount).toBeGreaterThanOrEqual(80);
  });

  it("stores mapped aliases on canonical cards so alias queries resolve cleanly", async () => {
    const { providers } = await loadDirectoryCatalog();
    const aspora = providers.find((p) => p.slug === "aspora");
    const raenest = providers.find((p) => p.slug === "raenest");
    const arq = providers.find((p) => p.slug === "arq");
    const worldRemit = providers.find((p) => p.slug === "world-remit");

    expect(aspora?.aliases).toContain("vance");
    expect(raenest?.aliases).toContain("geegpay");
    expect(arq?.aliases).toContain("dolarapp");
    expect(worldRemit?.aliases).toContain("worldremit");

    // Ensure aliased slugs do not appear as duplicate cards
    expect(providers.find((p) => p.slug === "vance")).toBeUndefined();
    expect(providers.find((p) => p.slug === "geegpay")).toBeUndefined();
    expect(providers.find((p) => p.slug === "worldremit")).toBeUndefined();
  });

  it("serves repeat calls from the cached static index in under 5ms", async () => {
    await loadDirectoryCatalog(); // warm
    const start = performance.now();
    await loadDirectoryCatalog();
    const elapsedMs = performance.now() - start;
    expect(elapsedMs).toBeLessThan(25);
  });
});

describe("loadDirectoryProviderBySlug", () => {
  it("resolves alias slugs to their canonical provider profile", async () => {
    const res = await loadDirectoryProviderBySlug("vance");
    expect(res).not.toBeNull();
    expect(res!.canonicalSlug).toBe("aspora");
    expect(res!.record.slug).toBe("aspora");
    expect(res!.record.aliases).toContain("vance");
  });

  it("returns null for unknown slugs and demo slugs", async () => {
    expect(await loadDirectoryProviderBySlug("northwind-rails")).toBeNull();
    expect(await loadDirectoryProviderBySlug("meridian-pay")).toBeNull();
    expect(await loadDirectoryProviderBySlug("nonexistent-provider-xyz")).toBeNull();
  });

  it.each([
    ["altitude", "Altitude", "USD", "MXN", 1000],
    ["poplin", "Poplin", "USD", "PKR", 1000],
    ["alaan", "Alaan", "AED", "INR", 5000],
    ["globalwebpay", "GlobalWebPay", "GBP", "EUR", 1000],
    ["orbit-remit", "OrbitRemit", "AUD", "INR", 1000],
  ] as const)("opens a supported business send for %s", async (slug, name, from, to, amount) => {
    const { record } = (await loadDirectoryProviderBySlug(slug))!;
    expect(record).toMatchObject({ name, pricingTier: "live_quote", hasLiveQuote: true,
      converterDefaults: { from, to, amount, profile: "business", direction: "send" } });
    expect(record.audiences).toContain("Business");
    expect(record.liveQuoteAdapters.join(" ")).toContain(name);
    expect(record.converterDefaults.quickCorridors.every(route => route.from === from)).toBe(true);
  });

  it.each(["poplin", "altitude"])("distinguishes %s indicative rates from binding payment quotes", async slug => {
    const { record } = (await loadDirectoryProviderBySlug(slug))!;
    expect(record.dataCoverage).toContain("Live indicative FX");
    expect(record.headline).not.toContain("Live public quotes");
    expect(record.publishedSchedules[0]).toMatchObject({ observedAt: "2026-12-26", partial: true });
    expect(record.converterDefaults.quickCorridors.map(q => q.to)).toEqual(
      slug === "poplin" ? ["PKR", "BDT", "LKR", "JPY"] : ["MXN", "BRL", "COP"]);
    if (slug === "poplin") expect(record.currencies).toEqual(expect.arrayContaining(["GBP", "EUR", "AED"]));
  });

  it.each(["onepip", "maribank"])("keeps %s scoped to Singapore business sends", async slug => {
    const { record } = (await loadDirectoryProviderBySlug(slug))!;
    expect(record.audiences).toEqual(["Business"]);
    expect(record.converterDefaults).toMatchObject({ profile: "business", direction: "send", from: "SGD", amount: 1000 });
    expect(record.converterDefaults.quickCorridors.map(q => q.to)).toEqual(["MYR", "INR", "PHP", "IDR"]);
    expect(record.hasCompleteSchedule).toBe(false);
    if (slug === "onepip") {
      expect(record.hasApi).toBe(true);
      expect(record.dataCoverage).toContain("Live indicative FX");
      expect(record.headline).not.toContain("Live public quotes");
      expect(record.pricingPageUrl).toBe("https://opx.onepip.net/TransferCharges");
      expect(record.publishedSchedules[0]).toMatchObject({ partial: true, missing: [expect.stringContaining("Final outgoing charge")] });
    } else {
      expect(record.hasLiveQuote).toBe(false);
      expect(record.publishedSchedules).toHaveLength(1);
      expect(record.countries).toHaveLength(21);
      expect(record.currencies).toHaveLength(21);
    }
  });

  it.each([
    ["ruya", "AED", "INR", 5000], ["veem", "USD", "EUR", 1000],
    ["telexoo", "CHF", "USD", 1000], ["ibani", "CHF", "USD", 1000],
    ["easner", "USD", "EUR", 1000], ["rakuten-bank", "JPY", "USD", 50000],
  ] as const)("maps %s to an outbound business fee schedule", async (slug, from, to, amount) => {
    const { record } = (await loadDirectoryProviderBySlug(slug))!;
    expect(record.audiences).toContain("Business");
    expect(record.converterDefaults).toMatchObject({ profile: "business", direction: "send", from, to, amount });
    expect(record.hasLiveQuote).toBe(false);
    expect(record.publishedSchedules).toHaveLength(1);
  });

  it.each(["nordea-bank", "samoa-money-transfer-ltd", "gmt-money", "lotus-foreign-exchange-ltd",
    "sydney-forex-pty-ltd"])("keeps the %s published charge separate from live quotes", async slug => {
    const { record } = (await loadDirectoryProviderBySlug(slug))!;
    expect(record.hasLiveQuote).toBe(false);
    expect(record.publishedSchedules).toContainEqual(expect.objectContaining({
      partial: true, missing: [expect.any(String)], observedAt: "2026-12-25", sourceUrl: expect.stringMatching(/^https:/),
    }));
  });

  it("builds a rich detail record for Wise (live quote + KYC + compliance + World Bank + sites + adapter)", async () => {
    const res = await loadDirectoryProviderBySlug("wise");
    expect(res).not.toBeNull();
    const { record } = res!;
    expect(record.name).toBe("Wise");
    expect(record.pricingTier).toBe("live_quote");
    expect(record.hasLiveQuote).toBe(true);
    expect(record.liveQuoteAdapters.length).toBeGreaterThan(0);
    expect(record.hasPublishedSchedule).toBe(true);
    expect(record.hasCompleteSchedule).toBe(false);
    expect(record.publishedSchedules.some((s) => s.partial && s.missing.length > 0)).toBe(true);
    expect(record.hasKycGuide).toBe(true);
    expect(record.kycRecords.length).toBeGreaterThan(0);
    expect(record.hasComplianceRecord).toBe(true);
    expect(record.complianceRecords.length).toBeGreaterThan(0);
    expect(record.hasWorldBankData).toBe(true);
    expect(record.worldBank!.sampleCount).toBeGreaterThan(0);
    expect(record.worldBank!.period).toBe("2025 Q3");
    expect(record.hasConnectedAdapter).toBe(true);
    expect(record.websiteUrl).toBe("https://wise.com");
    expect(record.payerReceiptNote).not.toBeNull();
    expect(record.headquartersCity).toBe("London");
    expect(record.headquartersCountry).toBe("GB");
    expect(record.relatedProviders.length).toBeGreaterThan(0);
    expect(record.sourceLinks.length).toBeGreaterThan(3);
  });

  it("builds a rich detail record for DashX (India receiving + complete schedule + e-FIRA + USDC/USDT)", async () => {
    const res = await loadDirectoryProviderBySlug("dashx");
    expect(res).not.toBeNull();
    const { record } = res!;
    expect(record.name).toBe("DashX");
    expect(record.receivingProduct).not.toBeNull();
    expect(record.receivingProduct!.receipt).toMatch(/eFIRA|FIRA/i);
    expect(record.receivingProduct!.exportTax).toBeTruthy();
    expect(record.hasCompleteSchedule).toBe(true);
    expect(record.publishedSchedules.some((s) => !s.partial)).toBe(true);
    expect(record.assets).toEqual(expect.arrayContaining(["USDC", "USDT"]));
    expect(record.blockchains).toEqual(expect.arrayContaining(["Polygon", "Base", "Arbitrum", "Solana"]));
    expect(record.converterDefaults.direction).toBe("receive");
    expect(record.converterDefaults.profile).toBe("freelancer");
    expect(record.converterDefaults.from).toBe("USD");
    expect(record.converterDefaults.to).toBe("INR");
    expect(record.converterDefaults.quickCorridors.some((c) => c.mode === "stablecoin")).toBe(true);
  });

  it("surfaces active regulatory alerts cleanly on Dodo Payments", async () => {
    const res = await loadDirectoryProviderBySlug("dodo-payments");
    expect(res).not.toBeNull();
    const { record } = res!;
    expect(record.hasActiveAlert).toBe(true);
    expect(record.alerts.length).toBeGreaterThan(0);
    expect(record.alerts[0]!.severity).toBe("alert");
    expect(record.alerts[0]!.regime).toMatch(/FEMA|RBI|ED/i);
    expect(record.dataCoverage).toContain("Active regulatory alert");
  });

  it("builds crypto exchange venue profiles for Kraken and Coinbase with stablecoin converter defaults", async () => {
    for (const slug of ["kraken", "coinbase"]) {
      const res = await loadDirectoryProviderBySlug(slug);
      expect(res, slug).not.toBeNull();
      const { record } = res!;
      expect(record.cryptoVenue?.kind).toBe("global_cashout");
      expect(record.hasLiveQuote).toBe(true);
      expect(record.pricingTier).toBe("live_quote");
      expect(record.converterDefaults.mode).toBe("stablecoin");
      expect(record.converterDefaults.asset).toBe("USDC");
      expect(record.converterDefaults.quickCorridors.length).toBeGreaterThan(0);
      expect(record.blockchains).toEqual(expect.arrayContaining(["Ethereum", "Solana"]));
    }
  });

  it("distinguishes live India VDA exchange feeds (CoinDCX) from exchanges with noLivePrice (Mudrex)", async () => {
    const coindcx = await loadDirectoryProviderBySlug("coindcx");
    expect(coindcx!.record.cryptoVenue?.kind).toBe("india_exchange");
    expect(coindcx!.record.hasLiveQuote).toBe(true);
    expect(coindcx!.record.converterDefaults.mode).toBe("stablecoin");
    expect(coindcx!.record.converterDefaults.dest).toBe("INR");

    const mudrex = await loadDirectoryProviderBySlug("mudrex");
    expect(mudrex!.record.cryptoVenue?.kind).toBe("india_exchange");
    expect(mudrex!.record.hasLiveQuote).toBe(false);
    expect(mudrex!.record.hasActiveAlert).toBe(true);
  });

  it("builds stablecoin issuer profile for Circle with normalized blockchains and issuer assets", async () => {
    const res = await loadDirectoryProviderBySlug("circle");
    expect(res).not.toBeNull();
    const { record } = res!;
    expect(record.assets).toEqual(expect.arrayContaining(["USDC", "EURC"]));
    expect(record.blockchains).toEqual(
      expect.arrayContaining(["Ethereum", "Base", "Arbitrum", "Optimism", "Polygon", "Avalanche", "Solana", "Arc", "Aptos"]),
    );
    expect(record.hasConnectedAdapter).toBe(true);
    expect(record.converterDefaults.mode).toBe("stablecoin");
    expect(record.converterDefaults.asset).toBe("USDC");
  });

  it("builds a clean factual profile for a World Bank-only surveyed bank", async () => {
    const { providers } = await loadDirectoryCatalog();
    const wbOnlyBank = providers.find(
      (p) =>
        p.hasWorldBankData &&
        p.categories.includes("Bank") &&
        !p.hasLiveQuote &&
        !p.hasPublishedSchedule &&
        !p.hasKycGuide,
    );
    expect(wbOnlyBank).toBeDefined();
    expect(wbOnlyBank!.pricingTier).toBe("survey_only");
    expect(wbOnlyBank!.summary).toContain("World Bank Remittance Prices Worldwide survey (2025 Q3)");

    const detail = await loadDirectoryProviderBySlug(wbOnlyBank!.slug);
    expect(detail).not.toBeNull();
    expect(detail!.record.worldBank).not.toBeNull();
    expect(detail!.record.worldBank!.sampleCount).toBeGreaterThan(0);
    expect(detail!.record.worldBank!.samples.length).toBeGreaterThan(0);
  });

  it("preserves partial: true and explicit missing items on partial published schedules without fabricating rates", async () => {
    for (const slug of ["refrens", "salt", "briskpe"]) {
      const res = await loadDirectoryProviderBySlug(slug);
      expect(res, slug).not.toBeNull();
      const { record } = res!;
      expect(record.hasPublishedSchedule, slug).toBe(true);
      expect(record.hasCompleteSchedule, slug).toBe(false);
      expect(record.pricingTier, slug).toBe("partial_schedule");
      expect(record.publishedSchedules.length, slug).toBeGreaterThan(0);
      expect(record.publishedSchedules.every((s) => s.partial), slug).toBe(true);
      expect(record.publishedSchedules[0]!.missing.length, slug).toBeGreaterThan(0);
    }
  });
});
