/**
 * Shared client-safe TypeScript contract for Railor's Provider Directory
 * (`/app/directory` and `/app/directory/[slug]`).
 *
 * Every field holds strictly recorded data from Railor's core registries,
 * published fee schedules, KYC/compliance rules, discovery JSONs, World Bank
 * RPW benchmarks, or Postgres capability graph — never fabricated estimates.
 */

export type DirectoryPricingTier =
  | "live_quote"
  | "complete_schedule"
  | "partial_schedule"
  | "survey_only"
  | "directory_only";

export interface DirectoryQuickCorridor {
  from: string;
  to: string;
  label: string;
  mode?: "fiat" | "stablecoin";
  asset?: "USDC" | "USDT";
  network?: string;
}

export interface DirectoryConverterDefaults {
  mode: "fiat" | "stablecoin";
  from: string;
  to: string;
  amount: number;
  profile: "personal" | "freelancer" | "business";
  direction: "send" | "receive";
  /** Populated for stablecoin-native rails & crypto exchanges. */
  asset?: "USDC" | "USDT";
  network?: string;
  dest?: string;
  /** Up to 4 real supported corridors from this provider's recorded dataset. */
  quickCorridors: DirectoryQuickCorridor[];
  /** Honest short fee note if recorded (never a fabricated live rate). */
  recordedFeeHint: string | null;
}

/** Lean serializable summary sent to `/app/directory` for all recorded providers. */
export interface DirectoryIndexItem {
  slug: string;
  name: string;
  aliases: string[];
  primaryCategory: string;
  categories: string[];
  /** Concise factual description drawn strictly from recorded data. */
  summary: string;
  websiteUrl: string | null;
  domain: string | null;
  /** True when the provider has a bundled local icon or wordmark in /public/brand/. */
  hasLocalLogo: boolean;
  hasWordmark: boolean;
  useCases: string[];
  dataCoverage: string[];
  pricingTier: DirectoryPricingTier;
  hasLiveQuote: boolean;
  hasCompleteSchedule: boolean;
  hasPublishedSchedule: boolean;
  hasKycGuide: boolean;
  hasComplianceRecord: boolean;
  hasWorldBankData: boolean;
  hasDbProfile: boolean;
  hasConnectedAdapter: boolean;
  hasActiveAlert: boolean;
  hasApi: boolean;
  hasSandbox: boolean;
  hasWebhooks: boolean;
  blockchains: string[];
  paymentRails: string[];
  rampSupport: string[];
  assets: string[];
  audiences: string[];
  regions: string[];
  /** ISO-2 country codes supported or observed. */
  countries: string[];
  countryCount: number;
  currencies: string[];
  currencyCount: number;
  /** Used for global/on-chain protocols where a finite country list does not apply. */
  scopeLabel: string | null;
  headquartersCountry: string | null;
  headquartersCity: string | null;
  /** Latest ISO date across all recorded sources for this provider. */
  lastVerifiedAt: string | null;
  /** Deterministic count of distinct verified data dimensions (for "Richest data" sort). */
  richnessScore: number;
  /** Number of recorded first-party source URLs / references. */
  sourceCount: number;
  /** Pre-computed primary corridor preview label (e.g. "USD → INR"). */
  primaryCorridorLabel: string | null;
}

export interface DirectoryFacetOption {
  value: string;
  label: string;
  count: number;
}

export interface DirectoryFacets {
  categories: DirectoryFacetOption[];
  useCases: DirectoryFacetOption[];
  dataCoverage: DirectoryFacetOption[];
  blockchains: DirectoryFacetOption[];
  paymentRails: DirectoryFacetOption[];
  rampSupport: DirectoryFacetOption[];
  audiences: DirectoryFacetOption[];
  regions: DirectoryFacetOption[];
  countries: DirectoryFacetOption[];
  currencies: DirectoryFacetOption[];
}

export interface DirectoryStats {
  totalProviders: number;
  liveQuoteCount: number;
  publishedScheduleCount: number;
  completeScheduleCount: number;
  kycVerifiedCount: number;
  complianceCount: number;
  worldBankCount: number;
  apiProviderCount: number;
  countryCount: number;
  currencyCount: number;
  blockchainCount: number;
  activeAlertCount: number;
  worldBankPeriod: string | null;
  lastReviewedAt: string | null;
}

export interface DirectoryPublishedSchedule {
  product: string;
  sourceUrl: string;
  observedAt: string;
  partial: boolean;
  missing: string[];
  payMethods: string[];
  taxIncluded: boolean | null;
  taxNote: string | null;
  receipt: string | null;
  side: string | null;
  notes: string[];
}

export interface DirectoryReceivingProduct {
  name: string;
  url: string;
  currencies: string[];
  fee: string;
  delivery: string | null;
  receipt: string | null;
  feeTax: string | null;
  exportTax: string | null;
}

export interface DirectoryCryptoVenue {
  kind: "global_cashout" | "india_exchange" | "partner_ramp";
  displayName: string;
  currencies: string[];
  assets: string[];
  networks: string[];
  feeSummary: string;
  withdrawalNote: string | null;
  personalOnly: boolean;
  sourceUrl: string | null;
}

export interface DirectoryRouteRecord {
  source: "database" | "receiving_endpoint" | "corridor_discovery";
  fromCurrency: string | null;
  toCurrency: string | null;
  originCountry: string | null;
  destinationCountry: string | null;
  product: string | null;
  rail: string | null;
  network: string | null;
  asset: string | null;
  profiles: string[];
  settlement: string | null;
  limits: string | null;
  availability: string | null;
  note: string | null;
  sourceUrl: string | null;
}

export interface DirectoryWorldBankSample {
  corridor: string;
  fromCurrency: string;
  toCountry: string;
  toCountryName: string;
  product: string | null;
  feePct: number | null;
  totalCostPct: number | null;
  speed: string | null;
  channel: string | null;
}

export interface DirectoryWorldBankSummary {
  providerType: string;
  period: string;
  sampleCount: number;
  sourceCurrencies: string[];
  receivingCountries: string[];
  samples: DirectoryWorldBankSample[];
  sourceUrl: string;
  attribution: string;
}

export interface DirectoryKycRecord {
  forLabel: string;
  profiles: string[];
  countries: string[];
  scope: string;
  verifiedBy: string[];
  documents: string[];
  documentsNote: string | null;
  documentsUrl: string;
  approvalTime: string;
}

export interface DirectoryComplianceRecord {
  status: string;
  regime: string;
  title: string;
  summary: string;
  severity: "alert" | "compliant" | "info";
  countries: string[];
  currencies: string[];
  sourceUrl: string | null;
  reviewedAt: string | null;
}

export interface DirectoryFactEntry {
  label: string;
  value: string;
  sourceUrl: string | null;
}

export interface DirectoryDeliveryInfo {
  headline: string;
  detail: string | null;
  methods: string[];
  sourceUrl: string | null;
}

export interface DirectoryDbProduct {
  code: string;
  name: string;
  description: string | null;
  availability: string | null;
}

export interface DirectoryDbFee {
  product: string | null;
  destinationCurrency: string | null;
  percentBps: number | null;
  fixedAmount: string | null;
  fixedCurrency: string | null;
  fxSpreadBps: number | null;
  summary: string | null;
  lastVerifiedAt: string | null;
}

export interface DirectoryDbLimit {
  product: string | null;
  customerType: string | null;
  currency: string | null;
  minAmount: string | null;
  maxAmount: string | null;
  dailyMax: string | null;
  monthlyMax: string | null;
  summary: string | null;
}

export interface DirectoryDbRequirement {
  label: string;
  mandatory: boolean;
  entityCountry: string | null;
  customerType: string | null;
}

export interface DirectorySourceLink {
  label: string;
  url: string;
  kind: "website" | "pricing" | "docs" | "status" | "kyc" | "compliance" | "audit" | "survey" | "evidence";
  observedAt: string | null;
}

export interface DirectoryUseCaseCard {
  id: string;
  eyebrow: string;
  title: string;
  description: string;
  compareHref: string;
  compareLabel: string;
}

export interface DirectoryPricingReviewNote {
  status: string;
  method: string | null;
  summary: string;
  checkedAt: string | null;
  sourceUrl: string | null;
  routeNotes: Array<{
    corridor: string;
    label: string;
    reason: string;
    feeHighlight: string | null;
  }>;
}

/** Full recorded profile for `/app/directory/[slug]`. */
export interface DirectoryDetailRecord extends DirectoryIndexItem {
  headline: string;
  overviewParagraphs: string[];
  highlights: string[];
  /** Explicit list of dataset categories recorded vs not yet recorded. */
  recordedDimensions: Array<{ label: string; recorded: boolean; detail: string }>;
  docsUrl: string | null;
  statusPageUrl: string | null;
  pricingPageUrl: string | null;
  licensingSummary: string | null;
  advertisedSettlement: string | null;
  onboardingDays: number | null;
  sdkLanguages: string[];
  liveQuoteAdapters: string[];
  customerProfileNote: string | null;
  converterDefaults: DirectoryConverterDefaults;
  publishedSchedules: DirectoryPublishedSchedule[];
  receivingProduct: DirectoryReceivingProduct | null;
  cryptoVenue: DirectoryCryptoVenue | null;
  pricingReview: DirectoryPricingReviewNote | null;
  facts: DirectoryFactEntry[];
  delivery: DirectoryDeliveryInfo | null;
  payerReceiptNote: { receipt: string; taxIncluded: boolean; taxNote: string | null; sources: string[] } | null;
  routes: DirectoryRouteRecord[];
  worldBank: DirectoryWorldBankSummary | null;
  kycRecords: DirectoryKycRecord[];
  complianceRecords: DirectoryComplianceRecord[];
  alerts: DirectoryComplianceRecord[];
  dbProducts: DirectoryDbProduct[];
  dbFees: DirectoryDbFee[];
  dbLimits: DirectoryDbLimit[];
  dbRequirements: DirectoryDbRequirement[];
  sourceLinks: DirectorySourceLink[];
  /** Country names corresponding to `countries` ISO-2 codes. */
  countryNames: Array<{ code: string; name: string }>;
  useCaseCards: DirectoryUseCaseCard[];
  relatedProviders: DirectoryIndexItem[];
  /** Data source keys that contributed to this unified profile. */
  contributingRegistries: string[];
}

export interface DirectoryCatalogPayload {
  providers: DirectoryIndexItem[];
  facets: DirectoryFacets;
  stats: DirectoryStats;
}
