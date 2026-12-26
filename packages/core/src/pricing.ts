import { quotedDuration } from "./public-pricing/arrival.js";
import { WiseAmountLimitError, wisePublicQuote } from "./payments/adapters/wise.js";
import { revolutPublicReference } from "./public-pricing/revolut.js";
import { airwallexBankDetails, airwallexPublicReference, computeAirwallexFees, hasAirwallexPublicReference } from "./public-pricing/airwallex.js";
import { alAnsariPublicReference, hasAlAnsariPublicReference } from "./public-pricing/al-ansari.js";
import type { UnifiedQuote } from "./unified.js";
import { remittanceSurvey, type RemittanceSurvey } from "./public-pricing/remittances.js";
import { xflowBusinessPrice, xflowFlatInvoice, xflowFlatRates } from "./public-pricing/xflow-business.js";
import { japanSupplierPrice } from "./public-pricing/japan-supplier.js";
import { tapBusinessPrice } from "./public-pricing/europe-business.js";
import { euSupplierPrice } from "./public-pricing/eu-supplier.js";
import { usSupplierPrice } from "./public-pricing/us-supplier-price.js";
import { wallexBusinessPrice } from "./public-pricing/asia-business-price.js";
import { onepipPublicPrice } from "./public-pricing/onepip.js";
import { decafSupplierEstimate, type SupplierEstimate } from "./public-pricing/decaf-supplier.js";
import { eversendInvoicePrice } from "./public-pricing/eversend-invoice.js";
import { poplinInvoicePrice } from "./public-pricing/poplin-south.js";
import { altitudeBusinessPrice } from "./public-pricing/altitude-latam.js";
import { airwallexBankPrice, airwallexBankEvidence, hasAirwallexBankPrice } from "./public-pricing/airwallex-east.js";
import { techFxInvoice } from "./public-pricing/techfx-invoice.js";
import { alaanPublicPrice } from "./public-pricing/alaan.js";
import { SBI_REMIT_FEES, sbiRemitBankFee } from "./public-pricing/sbi-remit.js";
import { globalWebPayPublicPrice } from "./public-pricing/globalwebpay.js";
import { asiaExtraQuotes } from "./public-pricing/asia-extra.js";
import { surveyEstimates, surveyProviderSlug, type SurveyEstimate } from "./public-pricing/survey-estimates.js";
import { registerCacheReset, shared } from "./public-pricing/shared-cache.js";
import { publicMidMarketRate } from "./public-pricing/mid-market.js";
import { skydoInvoicePrice } from "./public-pricing/skydo-invoice.js";
import { skydoPublicFx } from "./public-pricing/skydo.js";
import { mulyaPublicFx } from "./public-pricing/mulya.js";
import { comparisonRows, type ComparisonFeed } from "./public-pricing/comparisons.js";
import { asporaBankQuote, asporaQuoteCurrency, ofxPublicPrice, remitlyBusinessPrice, remitlyPublicPrice, usBankRemittanceCorridor, usBankRemittanceRows, worldRemitPublicPrice, xoomPublicPrice } from "./public-pricing/us-bank-remittances.js";
import { publicOfferRows } from "./public-pricing/offers.js";
import { ATLANTIC_DESTINATIONS, atlanticMoneyPublicPrice, bitsoPublicPrice, bookMyForexPublicPrice, careemPublicPrice, dcomPublicPrice, felixPagoPublicPrice, flutterwaveSendPublicPrice, instaremPublicPrice, internetowyKantorPublicPrice, kambistaPublicPrice, koronaPayPublicPrice, lemfiPublicPrice, moneyMatchPublicPrice, nalaPublicPrice, orbitRemitPublicPrice, pandaRemitPublicPrice, pangeaPublicPrice, paysendPublicPrice, profeePublicPrice, remitbeePublicPrice, rextiePublicPrice, riaPublicPrice, sendwavePublicPrice, singxPublicPrice, smilesRemitPublicPrice, taptapSendPublicPrice, transferGoPublicPrice, walutomatPublicPrice, westernUnionPublicPrice } from "./public-pricing/retail-calculators.js";
import { payerFacts, PAYER_FACTS_CHECKED } from "./public-pricing/payer-facts.js";
import { withKycFacts } from "./public-pricing/provider-kyc.js";
import { isCompleteLivePublicQuote } from "./public-pricing/live-completeness.js";
import {
  mariBankFee, MARI_BUSINESS, d360BankFee, D360_OUTWARD, rakutenBankFee, RAKUTEN_WIRE, relayBankFee, RELAY_LOCAL,
  indusIndServiceWire, INDUSIND_TRADE, mercuryWireFee, MERCURY_WIRE,
  maybankWireFee, MAYBANK_BIZ, wioWireFee, WIO_TARIFF, hubpayBusinessFee, HUBPAY_TIERS,
  ruyaBankFee, RUYA_BUSINESS, vertoBankFee, VERTO_WORLD,
  ibaniMargin, IBANI_RATES, telexooMargin, TELEXOO_MARGIN, veemWireFee, VEEM_WIRE,
  easnerFee, EASNER_FEES, enjazBankFee, ENJAZ_PK, stcBankFee, STC_WU, vennFee, VENN_PRICING,
} from "./public-pricing/business-fees.js";
import { zendtAccountSupports, zendtMethods } from "./public-pricing/receiving-products.js";
import { businessSendEvidence, businessSendRefusal, ofxBusinessRoute, GLOBALWEBPAY_FAQ, ORBIT_SOURCES, REMITLY_SEND_LIMITS } from "./public-pricing/business-send.js";
import { personalWiseBankEvidence, wiseBankRestriction } from "./public-pricing/wise-bank.js";
import { CustomerContext, assessCustomerProfile, senderCountryAssessment, unconfirmedAssessment, type PaymentMethod, type ProviderProfileAssessment } from "./customer-profiles.js";
import { confirmedScheduleDate, type FeePageCheck } from "./fee-watch/schedule-date.js";
import { applyWebChecks, priceCheckClaims, type RowWebCheck, type WebCheckClaim, type WebCheckResult, type WebCheckSummary } from "./web-check.js";

/**
 * Price check: "send X of A, how much B arrives, through whom?" Every number
 * carries where it came from, because they are not equally strong:
 *
 *   exact            a live quote from the customer's own connected account
 *   live_public      an anonymous provider quote or FX reference (fee completeness labelled)
 *   published        the provider's published price schedule, applied here
 *                    at a reference rate (read from the source URL on `observedAt`)
 *   market_estimate  prices Wise collects from other providers' public sites
 *                    (its comparison feed) — consumer pricing, dated
 *
 * Rows are ranked by what the recipient gets; a row whose cost is incomplete
 * (e.g. an FX quote without the transfer fee) is never ranked against
 * complete ones. With a web-check dependency, what each row implies is also
 * checked against Google Search (see web-check.ts) before ranking.
 */

export type PriceBasis = "exact" | "live_public" | "published" | "market_estimate";

export interface PriceCheckInput {
  sourceCurrency: string;
  destinationCurrency: string;
  destinationCountry?: string;
  amount: number;
  includeMarket?: boolean;
  context?: CustomerContext;
}

export interface PriceRow {
  providerSlug: string;
  providerName: string;
  /** Logo for providers Railor doesn't have a record of (market feed); otherwise resolved by slug. */
  logoUrl?: string;
  basis: PriceBasis;
  recipientAmount: number | null;
  feeAmount: number | null;
  feeCurrency: string | null;
  feeBreakdown?: string;
  /** Explicit standalone tariff. No payout or FX rate is implied. */
  publishedFeeOnly?: true;
  /** A standalone conversion charge, separate from a transfer fee or a spread. */
  publishedFeeKind?: "conversion";
  /** Components of feeAmount in feeCurrency. Discounts are negative, never deduct these again. */
  feeItems?: Array<{ label: string; amount: number; tax?: boolean; includedInRate?: boolean }>;
  rate: number | null;
  rateSource?: { label: string; url: string; observedAt: string };
  /** 1 − recipient ÷ (amount × reference rate): everything the route costs, fee and FX together. */
  totalCostPct: number | null;
  /** The quoted cost or the selected payment product still needs confirmation.
   * Customer approval is tracked separately on profileAssessment. */
  partial: boolean;
  delivery: string | null;
  /** Source timestamp; empty when a comparison feed supplies no collection time. */
  observedAt: string;
  expiresAt?: string;
  source: { label: string; url?: string };
  notes: string[];
  /**
   * Filled after ranking: how much less arrives than through the best complete
   * price a business can act on (exact, live public or published). Negative
   * for a market estimate that beats it.
   */
  shortfall?: number | null;
  profileAssessment?: ProviderProfileAssessment;
  /** The source's own cost coverage, before any profile rule: false for an FX-only figure. */
  costComplete?: boolean;
  /**
   * When receiving: "payer" rows price a service the sender uses (the
   * recipient only needs a bank account); "recipient" rows are an account the
   * recipient holds. Unset when sending.
   */
  side?: "payer" | "recipient";
  /** The specific product this price is for — "Client sends with Wise" is not Wise's receiving account. */
  product?: { id: string; label: string };
  /** Payment methods the price applies to, as published. */
  paymentMethods?: PaymentMethod[];
  /** The funding rail selected by a provider when it priced this quote. */
  fundingLabel?: string;
  /** Selected calculator rails only, never a list of supported methods. */
  observedMethods?: { payIn: string; payOut: string };
  /** Specific rails assumed in a published calculation, separate from an observed quote. */
  publishedMethods?: { payIn: string; payOut: string };
  /** Explicit profile sent to the public calculator. Omitted for unscoped requests. */
  requestedProfile?: "personal" | "business";
  /** Terms of the selected bank quote. A published band is applied locally, without sending a customer profile. */
  optionScope?: { from: string; to: string; amount: number; profile: "personal" | "business"; selection?: "published_band" };
  /** The calculator disclosed a discount, which may already be included in the net fee. */
  reportedDiscount?: boolean;
  /** Direct-bank catalog amounts before normalising to the same total sender spend. */
  payoutRounding?: { kind: "whole_up"; received: number; gross: number };
  /** Exact inputs the source leaves out; shown next to the amount. */
  missing?: string[];
  /** Whether the provider's fee includes tax: true, false, or null when the source doesn't say. */
  taxIncluded?: boolean | null;
  /** Tax wording when a plain yes/no would mislead (e.g. no GST charged, reverse charge may apply). */
  taxNote?: string;
  /** The remittance document the provider states it issues (e.g. FIRA), when the source says so. */
  receipt?: string | null;
  webChecks?: RowWebCheck[];
  /** Amount-checked public observation. Freshness never changes its source into an account quote. */
  publicComparison?: {
    amount: number; sourceCurrency: string; destinationCurrency: string;
    sourceCountry: string | null; destinationCountry: string | null; freshUntil: string;
  };
  /** Conditional calculator capture; the display deadline is not a provider rate guarantee. */
  publicOffer?: {
    kind: "first_transfer"; fundingMethod: string; payoutMethod: string; displayUntil: string;
    /** Same calculator response only. Both are required for a repeat-transfer estimate. */
    standardRate?: number | null;
    standardFee?: number | null;
    /** Source-currency credit against the sender's charge, separate from the payout. */
    checkoutCredit?: number;
  };
  /**
   * The sender country a public price is published for, when the source is
   * country-specific (Revolut's UK converter prices Revolut UK customers). A
   * sender registered elsewhere can't get it: see senderCountryAssessment.
   */
  senderCountry?: string;
}

export interface PriceUnavailable {
  /** Set only when the provider explicitly rejects the requested amount. */
  amountLimit?: "minimum" | "maximum";
  providerSlug: string;
  providerName: string;
  reason: string;
  /** The customer could get an exact price by connecting this provider. */
  connectable?: boolean;
  /** The specific product, when the provider has several (e.g. Wise Business · India receiving). */
  product?: string;
  /** First-party page the known facts come from. */
  sourceUrl?: string;
}

/** Operator-entered promotions shown beside prices; they never change an amount or the ranking. */
export interface PricePromotions {
  offers: Array<{ id: string; providerSlug: string; kind: "fee_free" | "better_rate" | "bonus" | "other"; headline: string; terms: string; sourceUrl: string; newCustomersOnly: boolean; endsAt: string | null }>;
}

export interface PriceCheckResult {
  input: PriceCheckInput;
  promotions?: PricePromotions;
  reference: { rate: number; source: string; sourceUrl?: string; publishedOn?: string; observedAt: string } | null;
  rows: PriceRow[];
  unavailable: PriceUnavailable[];
  generatedAt: string;
  /** Railor account observations are separate from customer prices and every price ranking. */
  platformQuotes?: PlatformQuoteCheck[];
  /**
   * The broader provider market tracked by Railor. These are coverage records,
   * not prices: a provider is never promoted into `rows` until there is enough
   * evidence to calculate or fetch a price for this request.
   */
  marketCoverage?: MarketCoverage;
  /** Surveyed fees at their original amounts and dates, never current quotes or ranked prices. */
  /** Historical assumptions priced at the reference FX, never part of quote ranking. */
  surveyEstimates?: SurveyEstimate[];
  /** A public calculator illustration. It never contributes to prices, winners, alerts or historical quotes. */
  supplierEstimate?: SupplierEstimate;
  historicalPricing?: RemittanceSurvey;
  /** Google-grounded checks of the rows; absent when no web-check dependency was given. */
  webCheck?: WebCheckSummary;
}

export interface MarketCoverageProvider {
  /** Explicit directional product evidence; never inferred from a bag of currencies. */
  routeMatch?: boolean;
  discoverySources?: Array<{ label: string; url: string }>;
  providerSlug: string;
  providerName: string;
  websiteUrl: string | null;
  category: string;
  currencyMatch: "both" | "destination" | "unverified";
  lastVerified: string | null;
  pricingStatus?: { label: string; reason: string };
  pricingReviewedAt?: string;
  feeHighlight?: string;
  feeEvidence?: Array<{ summary: string; product: string; sourceUrl: string | null; observedAt: string | null }>;
  profileAssessment?: ProviderProfileAssessment;
}

export interface MarketCoverage {
  /** Full maintained provider directory; some entries are infrastructure without a verified quote. */
  totalTracked: number;
  /** Providers whose catalogued currencies include the selected destination. */
  matched: number;
  providers: MarketCoverageProvider[];
  /** Full catalog for discovery/search, including providers whose route is not confirmed. */
  allProviders?: MarketCoverageProvider[];
}

export interface PlatformQuoteCheck {
  providerSlug: string;
  providerName: string;
  environment: "sandbox" | "production";
  status: "quoted" | "unavailable";
  quote: UnifiedQuote | null;
  error: string | null;
}

type ConnectableProvider = { slug: string; name: string; connected: boolean };

export interface PriceCheckDeps {
  /** Opt in only for interactive lookups of supplier payment estimates, including public quote tools. */
  supplierEstimates?: boolean;
  /** Optional site-wide comparison data. Authentication stays in the server
   * integration and never reaches customer or public fetch hooks. */
  comparisonFeed?: (input: PriceCheckInput) => Promise<ComparisonFeed | null>;
  /** Scheduled public checks can retry transient transport failures while still coalescing identical requests. */
  publicTransport?: typeof fetch;
  /** Additional public calculators. Interactive callers must supply request-only sources, never a browser. */
  guestCalculators?: (input: PriceCheckInput, now: Date) => Promise<PriceRow[]>;
  /** Interactive requests can keep a slow public calculator alive after responding. */
  deferPublicQuote?: (pending: Promise<void>) => void;
  /** Optional, unranked public prices from the same requests as the completed comparison. */
  firstPrices?: {
    deliver: (prices: PriceCheckResult) => void;
    webChecks?: PriceCheckDeps["webChecks"];
  };
  platformQuotes?: (input: PriceCheckInput) => Promise<PlatformQuoteCheck[]>;
  /** Live quotes from the organization's connected accounts (credentials stay in the web app). */
  connectedQuotes?: (input: PriceCheckInput) => Promise<Array<{ providerSlug: string; providerName: string; quote?: UnifiedQuote; error?: string }>>;
  /** Providers the customer could connect for an exact price, with whether they're connected already. */
  connectable?: ConnectableProvider[] | (() => Promise<ConnectableProvider[]>);
  /** Known web checks for these claims, and which are still running. Must not wait for new checks. */
  webChecks?: (claims: WebCheckClaim[]) => Promise<{ results: WebCheckResult[]; pending: ReadonlySet<string>; configured: boolean; paused?: boolean }>;
  fetcher?: typeof fetch;
  /**
   * The fee watch's state of each published fee page, keyed `${slug} ${url}` (see fee-watch/schedule-checks).
   * A clean check after the fee was typed in becomes the price's date. Omitted: the typed-in day.
   */
  feePageChecks?: () => Promise<Map<string, FeePageCheck>>;
  /** Where the independent mid-market fallback reads from. Defaults to the network, but never when a test injects `fetcher`, so existing call counts stay put. */
  fallbackFetcher?: typeof fetch;
  /** Explicit user refresh: bypasses stale public quote cache (with a 3s anti-burst coalesce window). */
  fresh?: boolean;
  now?: Date;
}

// Only for schedules that explicitly model 18% GST on the service fee.
function feeWithGst(base: number) {
  const amount = round(base * 1.18);
  const service = round(base);
  return {
    amount,
    feeItems: [
      { label: "Provider fee", amount: service },
      { label: "GST on fee (18%)", amount: round(amount - service), tax: true },
    ],
  };
}

interface PublishedSchedule {
  slug: string;
  name: string;
  sourceUrl: string;
  observedAt: string;
  /** Null when the schedule applies; otherwise why it doesn't. */
  appliesTo(input: PriceCheckInput): string | null;
  /** Only a fee is known. Do not manufacture a conversion or payout from a benchmark. */
  feeOnly?: true;
  feeKind?: PriceRow["publishedFeeKind"];
  /** Fee in the currency published by the provider. */
  fee(input: PriceCheckInput, amountUsd: number | null, referenceRate?: number | null): { amount: number; currency: string; parts: string[]; feeItems?: PriceRow["feeItems"]; plan?: { id: string; label: string };
    /** Some banks publish separate tariffs for each payment method or country. */
    sourceUrl?: string; payMethods?: PaymentMethod[]; delivery?: string;
  } | null;
  notes: string[];
  /** Some published pages explicitly exclude partner/banking charges. */
  partial?: boolean;
  /** User-facing product name, distinct from other products of the same provider. */
  product: string;
  /** How the payer may fund the payment for this published fee to apply. */
  payMethods: PaymentMethod[];
  /** Whether the published fee includes tax (true/false), or null when the source is unclear. */
  taxIncluded: boolean | null;
  /** The remittance document the source says is issued, or null when it doesn't say. */
  receipt: string | null;
  /** Tax wording when a plain yes/no would mislead. */
  taxNote?: string;
  /** For partial schedules: the exact input the source leaves out. */
  missing?: string[];
  /** Whether the published price describes the payer's send product or recipient's receiving account on receive checks. */
  side?: "payer" | "recipient" | ((input: PriceCheckInput) => "payer" | "recipient");
}

const intoIndia = (input: PriceCheckInput) =>
  input.destinationCurrency.toUpperCase() === "INR" && input.sourceCurrency.toUpperCase() !== "INR" && (!input.destinationCountry || input.destinationCountry === "IN")
    ? null
    : "Published pricing covers money arriving in India (INR) only.";

const commercialIntoIndia = (input: PriceCheckInput) => input.context?.country === "IN" && input.context.direction === "receive" && input.context.profile !== "personal" && input.context.purpose === "services" ? intoIndia(input) : "This published model requires an Indian commercial service-export recipient.";

/**
 * A receiving account the recipient in India opens, so it is no way to send
 * money: its flat fee made a small personal transfer look wildly expensive.
 */
const receivingIntoIndia = (input: PriceCheckInput) => input.context?.direction === "send" ? "This is a receiving account opened by a business in India." : intoIndia(input);

const senderCorridor = (
  input: PriceCheckInput,
  options: { countries?: readonly string[]; personalOnly?: boolean } = {},
): boolean => {
  const ctx = input.context;
  if (!ctx) return false;
  if (options.personalOnly && ctx.profile !== "personal") return false;
  if (ctx.direction === "send") {
    return !options.countries || options.countries.includes(ctx.country);
  }
  if (ctx.direction === "receive") {
    // On "Getting paid", the overseas sender's country is implied by sourceCurrency.
    // Keep commercial local_bank receiving tables clean by only activating sender-side
    // schedules on personal receives or when the user asks for transfer_service / wire.
    return ctx.profile === "personal" || ctx.paymentMethod === "transfer_service" || ctx.paymentMethod === "wire";
  }
  return false;
};

// These particular rupee schedules are for personal remittance products.
// An Indian company paying a supplier needs its own commercial bank tariff.
// https://www.rbi.org.in/scripts/FAQView.aspx?Id=115
const personalIndiaTransfer = (input: PriceCheckInput) =>
  input.context?.purpose === "personal" && senderCorridor(input, { countries: ["IN"], personalOnly: true });

/**
 * What Wise's pricing-page calculator for Indian businesses showed for USD to INR
 * paid by ACH on 2026-11-18: a 1.6% conversion fee taken from the amount that is
 * converted, a fixed USD 1.46, and 18% GST on both. Wise's help centre sets the
 * per-receipt limits (at least USD 5, at most INR 2,500,000).
 */
const WISE_INDIA = { variable: 0.016, fixedUsd: 1.46, gstPercent: 18, minUsd: 5, maxInr: 2_500_000 } as const;

/** Wise sets a different conversion fee for each currency; only USD has been read from the calculator. */
const wiseIndiaReceiving = (input: PriceCheckInput) => input.sourceCurrency === "USD" ? commercialIntoIndia(input) : "Wise's India receiving fee has only been read for USD collections.";

/** Read from each provider's own site on `observedAt`. Re-check before relying on them. */
export const PUBLISHED_PRICING: PublishedSchedule[] = [
  {
    slug: "refrens", product: "Refrens · receive by bank transfer", payMethods: ["local_bank", "wire"], taxIncluded: true, receipt: null, name: "Refrens · bank transfer", sourceUrl: "https://www.refrens.com/receive-international-payments-india", observedAt: "2026-12-04",
    appliesTo: input => input.sourceCurrency === "USD" ? commercialIntoIndia(input) : "This USD model uses the published USD 60 cap; other currency caps need confirmation.",
    fee: input => ({ amount: round(Math.min(input.amount * .015, 60)), currency: "USD", parts: ["1.5% standard bank/ACH/wire fee capped at USD 60; taxes included"] }),
    partial: true,
    missing: ["Refrens's FX conversion cost (described, but not published as an amount)."],
    notes: ["Published bank-transfer model only. Card payments have different fees. The provider describes additional FX conversion loss without an amount-specific rate; the displayed receipt is a reference before that unknown FX cost.", "Negotiated lower fees and current payment-product onboarding must be confirmed."],
  },
  {
    slug: "salt", product: "Salt · inward remittance account", payMethods: ["local_bank"], taxIncluded: true, receipt: null, name: "Salt · inward remittance", sourceUrl: "https://www.salt.pe/international-payments", observedAt: "2026-12-04", appliesTo: commercialIntoIndia,
    fee: input => ({ amount: round(input.amount * .0175), currency: input.sourceCurrency, parts: ["1.75% published fee including GST"] }),
    partial: true,
    missing: ["A usable Salt FX rate and confirmation the product is available."],
    notes: ["The public product page advertises no FX markup. Its calculator currently exposes no usable rate; current product availability and transaction terms have not been independently confirmed.", "Shown as a conditional published reference at the common FX rate, not a live quote or a complete-price recommendation."],
  },
  {
    slug: "dashx", product: "DashX · receiving account", payMethods: ["local_bank"], taxIncluded: true,
    receipt: "Free eFIRA for fiat receipts", name: "DashX", sourceUrl: "https://dashx.xyz/pricing",
    observedAt: "2026-12-04", appliesTo: commercialIntoIndia,
    fee: input => ({ amount: round(input.amount * .0035), currency: input.sourceCurrency, parts: ["0.35% flat fee on fiat collections"] }),
    taxNote: "DashX says it adds no GST to its platform fee.",
    notes: ["The current pricing page lists 0.35% for fiat collections. DashX describes standard conversion at mid-market. Railor uses its own reference rate for this estimate.", "Tax and documentation: https://dashx.xyz/compare/dashx-vs-infinity"],
  },
  {
    slug: "briskpe", product: "BRISKPE · export collections", payMethods: ["local_bank"], taxIncluded: null,
    receipt: "Free e-FIRA advertised", name: "BRISKPE", sourceUrl: "https://www.briskpe.com/",
    observedAt: "2026-12-04", appliesTo: input => commercialIntoIndia(input) ?? (input.sourceCurrency === "USD" ? null : "This fee estimate is scoped to USD export collections."),
    fee: input => input.amount <= 50_000 ? {
      amount: round(input.amount <= 2000 ? 16 : input.amount <= 10000 ? 25 : input.amount * .0025),
      currency: "USD", parts: ["Published export-collection fee before unquantified GST"],
    } : null,
    partial: true,
    taxNote: "BRISKPE says GST applies. The reviewed price schedule does not specify the tax amount.",
    missing: ["Applicable GST and the account's final payout."],
    notes: ["Published export-collection pricing and zero FX markup are advertised on the provider site. The figure uses Railor’s reference rate and subtracts the published provider fee only.", "BRISKPE directs enterprises and customers above USD 50,000 in monthly payments to contact sales."],
  },
  {
    slug: "mulya", product: "Mulya · receiving account", payMethods: ["local_bank"], taxIncluded: true, receipt: "Remittance documents (free, as stated)", name: "Mulya",
    sourceUrl: "https://www.mulya.co/", observedAt: "2026-12-04", appliesTo: commercialIntoIndia,
    fee: input => ({ amount: round(input.amount * .01), currency: input.sourceCurrency, parts: ["1% all-inclusive published fee; provider states no additional GST"] }),
    notes: ["The provider advertises zero FX markup and free remittance documents. Modeled at the common reference rate, not a locked account quote.", "Confirm the supported collection method, payer country, account eligibility and settlement amount before receiving funds."],
  },
  {
    slug: "infinity", product: "Infinity · receive by bank transfer", payMethods: ["local_bank"], taxIncluded: true, receipt: "FIRA (free, automatic)", name: "Infinity",
    sourceUrl: "https://www.infinityapp.in/faqs/articles/what-infinity-charges-for-bank-transfer-payments", observedAt: "2026-12-04",
    appliesTo: commercialIntoIndia,
    fee: (input, amountUsd) => amountUsd !== null && amountUsd <= 50_000 ? { amount: round(input.amount * .005), currency: input.sourceCurrency, parts: ["0.5% flat bank-transfer fee, GST included, zero FX markup"] } : null,
    notes: ["Published standard bank-transfer estimate at Railor's reference FX rate, not a locked Infinity quote.", "Card (QuickLinks) payments are priced differently. Sender-bank, platform or intermediary charges are separate from Infinity's fee.", "Above USD 50,000, request custom pricing. Account, payer and transaction eligibility still apply.", "GST included and free automatic FIRA: https://www.infinityapp.in/blog/international-payments-india-startup-founders (2026-09-10)."],
  },
  {
    slug: "zendt", product: "Zendt · global account (local bank details or SWIFT)", payMethods: ["local_bank", "wire"], taxIncluded: true, receipt: "FIRA (free, every payment)", name: "Zendt",
    sourceUrl: "https://www.zendtpayments.com/pricing", observedAt: "2026-12-25",
    appliesTo: input => commercialIntoIndia(input) ?? (zendtAccountSupports(input.sourceCurrency, input.context?.paymentMethod)
      ? null : "The Zendt global account does not list this currency and bank payment method together."),
    fee: input => {
      // The tax is part of the displayed total. Round once before allocating it.
      const amount = round(input.amount * .005);
      const tax = round(amount * 18 / 118);
      return {
        amount, currency: input.sourceCurrency,
        payMethods: zendtMethods(input.sourceCurrency),
        parts: ["0.5% including GST, with no exchange rate markup"],
        feeItems: [
          { label: "Provider fee", amount: round(amount - tax) },
          { label: "Included GST (18%)", amount: tax, tax: true },
        ],
      };
    },
    taxNote: "The 0.5% bank payment fee includes GST. Card payment links have separate pricing.",
    notes: ["Railor estimates the payout using its reference rate. Zendt applies the rate on the conversion date with no markup.", "Zendt charges 2.9% plus GST for international card payment links.", "Indian freelancers sign up with PAN and bank details and complete video verification. Local accounts support USD, GBP, EUR, CAD and AUD. The same fee applies to supported SWIFT deposits.", "INR reaches your own bank account the next working day. Sender-bank or intermediary charges are separate."],
  },
  {
    slug: "dodo-payments", product: "Dodo Payments · card checkout (merchant of record)", payMethods: ["card"], taxIncluded: null, receipt: null, name: "Dodo Payments",
    sourceUrl: "https://dodopayments.com/pricing", observedAt: "2026-12-04",
    appliesTo: input => input.sourceCurrency === "USD" ? commercialIntoIndia(input) : "Dodo's fee depends on the payer's card country; only US cards paid in USD have been modelled.",
    fee: input => ({ amount: round(input.amount * .04 + .4), currency: "USD", parts: ["4% + USD 0.40 on US cards and wallets (Dodo's Standard plan)", "Not included: +1.5% on cards from outside the US, +0.5% on subscriptions, refunds, disputes"] }),
    partial: true,
    missing: ["USD 25 per SWIFT payout to an Indian bank, and your bank's USD to INR conversion (Dodo has discontinued INR payouts)."],
    notes: [
      "Dodo is a merchant of record for software and digital products: it handles sales tax and VAT on your sales. It is a card checkout, not a bank-transfer receiving account.",
      "Revenue is paid out in USD, GBP or EUR, so the rupee amount depends on what your bank converts at. Payouts under USD 1,000 cost USD 5.",
      "Fee verified from Dodo's pricing page on 2026-12-04; the INR settlement terms are on its INR currency page.",
      "Regulatory alert (Nov 2026): India's Enforcement Directorate (ED) conducted FEMA searches on Dodo Payments, citing lack of FEMA authorization and RBI PA-CB approval.",
    ],
  },
  {
    slug: "payglocal", product: "PayGlocal · bank collections", payMethods: ["local_bank"], taxIncluded: false, receipt: null, name: "PayGlocal · bank collections",
    sourceUrl: "https://payglocal.in/compare/payglocal-vs-skydo", observedAt: "2026-12-04",
    appliesTo: commercialIntoIndia,
    fee: (_input, amountUsd) => amountUsd === null ? null : { ...feeWithGst(amountUsd <= 2000 ? 10 : amountUsd <= 7500 ? 18 : amountUsd * .0025), currency: "USD", parts: [amountUsd <= 2000 ? "USD 10 through USD 2,000" : amountUsd <= 7500 ? "USD 18 through USD 7,500" : "0.25% above USD 7,500", "18% GST on the fee"] },
    notes: ["Bank-transfer collection product, not card checkout. Published zero FX markup; illustrated at the common reference rate, not PayGlocal's executable quote.", "The headline 'from 0.25%' is not applied to small invoices: the published flat-fee slabs apply first."],
  },
  {
    slug: "razorpay", product: "Razorpay MoneySaver · bank transfer", payMethods: ["local_bank"], taxIncluded: false, receipt: null, name: "Razorpay · MoneySaver bank transfer",
    sourceUrl: "https://razorpay.com/accept-international-payments/money-saver/", observedAt: "2026-12-04",
    appliesTo: commercialIntoIndia,
    fee: (input, _amountUsd, referenceRate) => referenceRate ? { ...feeWithGst(input.amount * referenceRate < 100_000 ? 1000 : input.amount * referenceRate * .01), currency: "INR", parts: ["INR 1,000 flat below INR 100,000; otherwise 1%", "18% GST on the fee"] } : null,
    notes: ["MoneySaver's standard bank-transfer product, not Razorpay card processing or its 2% payment-link product.", "Minimum fee is in INR and is compared to the invoice's INR equivalent. Expired promotional fee waivers are excluded. Zero published FX markup is illustrated at Railor's reference rate."],
  },
  {
    slug: "winvesta", product: "Winvesta · global collections account", payMethods: ["local_bank"], taxIncluded: false, receipt: null, name: "Winvesta · standard collection plan",
    sourceUrl: "https://www.winvesta.in/faqs/global-collections-account/what-are-the-charges-for-the-global-collections-account", observedAt: "2026-12-04",
    appliesTo: input => input.sourceCurrency === "USD" ? commercialIntoIndia(input) : "This modeled standard plan currently covers USD collections only; other currency fixed fees differ.",
    fee: (_input, amountUsd) => amountUsd !== null && amountUsd <= 2000 ? { ...feeWithGst(3 + amountUsd * .0099), currency: "USD", parts: ["USD 3 + 0.99%", "Assumes non-JPMC account: 18% GST"] } : null,
    partial: true,
    missing: ["Your Winvesta account type and monthly volume (they set the pricing tier and GST)."],
    notes: ["Assumes standard pricing and total monthly USD receipts no higher than USD 2,000. Account type and monthly volume are unknown; higher tiers require custom pricing.", "JPMC accounts have different GST treatment. This is a conditional reference, not a complete account quote."],
  },
  {
    slug: "xflow", product: "Xflow · receiving account", payMethods: ["local_bank"], taxIncluded: null, receipt: "Bank confirmation letter on inward remittance", name: "Xflow",
    taxNote: "No GST charged by Xflow (US entity). You may owe GST under reverse charge on the flat fee — ask your tax adviser.",
    sourceUrl: "https://www.xflowpay.com/pricing", observedAt: "2026-12-04",
    appliesTo: input => input.sourceCurrency === "USD" && input.destinationCurrency === "INR"
      && (!input.destinationCountry || input.destinationCountry === "IN")
      && (!input.context || (input.context.country === "IN" && input.context.direction === "receive" && input.context.profile !== "personal"))
      ? null : "Starter pricing here covers USD collections for Indian business recipients only.",
    fee: input => {
      // Plans can be switched any time, so the cheaper published plan for this amount is the fair price.
      const starter = input.amount <= 2000 ? 12 : round(input.amount * .006);
      const growth = input.amount <= 5000 ? 20 : round(input.amount * .004);
      return growth < starter
        ? { amount: growth, currency: "USD", parts: [input.amount <= 5000 ? "Growth plan: USD 20 flat up to USD 5,000" : "Growth plan: 0.4% above USD 5,000", `cheaper than Starter (USD ${starter}) at this amount`], plan: { id: "xflow:growth", label: "Xflow · Growth plan account" } }
        : { amount: starter, currency: "USD", parts: [input.amount <= 2000 ? "Starter plan: USD 12 flat up to USD 2,000" : "Starter plan: 0.6% above USD 2,000"], plan: { id: "xflow:starter", label: "Xflow · Starter plan account" } };
    },
    partial: true,
    missing: ["Xflow's conversion rate at withdrawal — it's a live rate, not stated to be mid-market."],
    notes: ["Published Starter (USD 12 up to USD 2,000, then 0.6%) and Growth (USD 20 up to USD 5,000, then 0.4%) plans; the cheaper one for this amount is shown. Plans can be switched any time; Scale (USD 10,000+) is custom.", "The percentage part is charged as an FX markup; modelled here as a deduction at the reference rate. Not Xflow's locked withdrawal rate. Account eligibility and banking charges must be confirmed."],
  },
  {
    slug: "atlantic-money", product: "Atlantic Money · send from the UK", payMethods: ["local_bank"], side: "payer", taxIncluded: null, receipt: null, name: "Atlantic Money",
    sourceUrl: "https://atlantic.money/gb/en/business", observedAt: "2026-12-25",
    appliesTo: input => (!input.context?.paymentMethod || input.context.paymentMethod === "local_bank")
      && input.sourceCurrency === "GBP" && input.amount > 3 && input.amount <= 1_000_000
      && ["EUR", "USD", "AUD", "CAD", "INR", "NOK", "SEK", "DKK", "PLN"].includes(input.destinationCurrency)
      && input.context?.country === "GB" && input.context.direction === "send" && input.context.profile === "business"
      && (!input.destinationCountry || ATLANTIC_DESTINATIONS[input.destinationCurrency]?.includes(input.destinationCountry))
      && input.context.purpose === "services"
      ? null : "This schedule is for UK businesses sending GBP, up to GBP 1 million, in the listed payout currencies.",
    fee: () => ({
      amount: 3, currency: "GBP",
      parts: ["GBP 3 for Standard delivery. When markets close, wait for the next rate or pay an extra 0.1% for the last known rate. Express costs extra"],
    }),
    partial: true, feeOnly: true,
    missing: ["Atlantic Money’s current conversion rate and account limits."],
    notes: ["The standard fee excludes express delivery and optional rate protection during market closures."],
  },
  {
    slug: "payzoll", product: "PayZoll · receiving account", payMethods: ["local_bank"], taxIncluded: null, receipt: "FIRA/FIRC for eligible international receipts",
    name: "PayZoll",
    sourceUrl: "https://payzoll.finance/payzoll-vs-skydo",
    observedAt: "2026-12-04",
    appliesTo: input => input.sourceCurrency === "USD" ? receivingIntoIndia(input) : "The documented minimum applies to USD collections into INR.",
    fee: (input) => ({ amount: round(Math.max(10, input.amount * .01)), currency: "USD", parts: ["USD 10 below USD 1,000; 1% from USD 1,000"] }),
    partial: true,
    missing: ["Applicable tax and banking, partner or corridor charges."],
    notes: ["PayZoll's published USD fee matches its USD-to-INR dashboard calculator. The homepage advertises zero FX markup.", "Railor estimates the payout at its reference exchange rate. The final rate and amount are confirmed in PayZoll at withdrawal."],
  },
  {
    slug: "skydo", product: "Skydo · receive into a local collection account", payMethods: ["local_bank"], taxIncluded: false, receipt: "FIRA (instant, every payment)",
    name: "Skydo",
    sourceUrl: "https://www.skydo.com/send-money-to-india",
    observedAt: "2026-12-04",
    appliesTo: receivingIntoIndia,
    fee: (_input, amountUsd) => {
      if (amountUsd === null) return null;
      const base = amountUsd <= 2_000 ? 19 : amountUsd <= 10_000 ? 29 : round(amountUsd * 0.003);
      const slab = amountUsd <= 2_000 ? "$19 up to USD 2,000" : amountUsd <= 10_000 ? "$29 for USD 2,001–10,000" : "0.3% above USD 10,000";
      return { ...feeWithGst(base), currency: "USD", parts: [slab, "+18% GST on the fee"] };
    },
    notes: ["For Indian businesses receiving from abroad (exports). The recipient pays the flat fee plus 18% GST; Skydo charges the sender nothing, though the sender's bank may charge its usual domestic transfer fee.", "Publishes zero FX margin at the live rate. Senders outside Skydo's local-account countries pay by SWIFT wire, where intermediary deductions may apply."],
  },
  {
    slug: "wise", product: "Wise Business · India receiving account", payMethods: ["local_bank"], taxIncluded: false, receipt: "e-FIRC", name: "Wise Business",
    sourceUrl: "https://wise.com/in/pricing/business/receive", observedAt: "2026-11-18",
    appliesTo: wiseIndiaReceiving,
    fee: (input, amountUsd, referenceRate) => {
      const { variable, fixedUsd, gstPercent, minUsd, maxInr } = WISE_INDIA;
      if (amountUsd === null || amountUsd < minUsd || !referenceRate || input.amount * referenceRate > maxInr) return null;
      // The 1.6% comes off what is converted (the amount after every fee), so the fee solves X = 1.6% × (A − 1.18X) + fixed.
      const feeCents = Math.round(((variable * input.amount + fixedUsd) / (1 + (1 + gstPercent / 100) * variable)) * 100);
      const gstCents = Math.round(feeCents * gstPercent / 100);
      return {
        amount: (feeCents + gstCents) / 100, currency: "USD",
        feeItems: [
          { label: "Conversion fee", amount: feeCents / 100 },
          { label: "GST on fee (" + gstPercent + "%)", amount: gstCents / 100, tax: true },
        ],
        parts: [`${variable * 100}% conversion fee plus a fixed USD ${fixedUsd}, free to receive by ACH`, `${gstPercent}% GST on the fee`] };
    },
    partial: true,
    missing: ["Whether Wise also charges the USD 2 e-FIRC fee its help centre describes; its pricing page calls the e-FIRC free."],
    notes: [
      "Read from the calculator on Wise's pricing page for Indian businesses (USD to INR, paid by ACH). Wise converts at the mid-market rate, so Railor's common reference rate applies. The calculator itself moves by a cent with the FX rate.",
      "Wise's help centre and an August 2026 Wise blog post say an equivalent of USD 2 is also charged to issue the e-FIRC. The pricing page calls the e-FIRC free and its calculator has no such line, so it is not added here. Confirm it in your Wise Business account.",
      "Paying by Swift or wire costs more in the same calculator (USD 39.20 in fees at USD 1,700, against USD 33.19 by ACH) and is not modelled. Wise accepts at least USD 5 and at most INR 2,500,000 per receipt.",
    ],
  },
  {
    slug: "toucan-payments", product: "Toucan Payments · CrossStream export collections", payMethods: ["local_bank"], taxIncluded: null,
    receipt: "Automated e-FIRA", name: "Toucan Payments", sourceUrl: "https://toucanpay.in/",
    observedAt: "2026-12-04", appliesTo: input => commercialIntoIndia(input) ?? (input.sourceCurrency === "USD" ? null : "Published CrossStream flat slabs are stated in USD."),
    fee: input => ({
      amount: round(input.amount <= 3_000 ? 24 : input.amount <= 12_000 ? 25 : input.amount * 0.0025),
      currency: "USD",
      parts: [input.amount <= 3_000 ? "USD 24 flat up to USD 3,000" : input.amount <= 12_000 ? "USD 25 flat for USD 3,001–12,000" : "0.25% above USD 12,000"],
    }),
    partial: true,
    missing: ["Applicable GST and partner-bank settlement rate."],
    notes: ["RBI PA-CB authorised CrossStream export collections. Zero hidden FX markup is advertised; illustrated at Railor's reference rate. Confirm GST and AD-I bank rules before receiving funds."],
  },
  {
    slug: "atlantic-money", product: "Atlantic Money · send from Europe (EUR)", payMethods: ["local_bank"], side: "payer", taxIncluded: null, receipt: null, name: "Atlantic Money",
    sourceUrl: "https://atlantic.money/eu/en/business", observedAt: "2026-12-25",
    appliesTo: input => (!input.context?.paymentMethod || input.context.paymentMethod === "local_bank")
      && input.sourceCurrency === "EUR" && input.amount > 3 && input.amount <= 1_000_000
      && (["USD", "GBP", "AUD", "CAD", "NOK", "SEK", "DKK", "PLN"].includes(input.destinationCurrency)
        || (input.destinationCurrency === "INR" && input.context?.profile === "business"))
      && (!input.destinationCountry || ATLANTIC_DESTINATIONS[input.destinationCurrency]?.includes(input.destinationCountry))
      && input.context?.direction === "send" && ["AT", "BE", "DE", "DK", "ES", "FI", "FR", "IE", "IT", "NL", "NO", "PL", "PT", "SE"].includes(input.context.country)
      && (input.context.profile === "personal" ? input.context.purpose === "personal" : input.context.profile === "business" && input.context.purpose === "services")
      ? null : "This schedule is for European senders paying in EUR, up to EUR 1 million, in the listed currencies.",
    fee: input => ({
      amount: 3, currency: "EUR",
      ...(input.context?.profile === "personal"
        ? { sourceUrl: "https://support.atlantic.money/en/support/solutions/articles/101000360807-what-fees-do-you-charge-" } : {}),
      parts: ["EUR 3 for Standard delivery. When markets close, wait for the next rate or pay an extra 0.1% for the last known rate. Express costs extra"],
    }),
    partial: true, feeOnly: true,
    missing: ["Atlantic Money’s current conversion rate and account limits."],
    notes: ["The standard fee excludes express delivery and optional rate protection during market closures."],
  },
  {
    slug: "higlobe", product: "Higlobe · USD receiving account", payMethods: ["local_bank"], taxIncluded: null, receipt: null, name: "Higlobe",
    sourceUrl: "https://www.higlobe.com/pricing", observedAt: "2026-12-04",
    appliesTo: input => {
      if (input.sourceCurrency !== "USD" || !input.context || input.context.direction !== "receive" || input.context.profile === "personal") return "Higlobe receiving accounts are for freelancers and businesses receiving USD via ACH.";
      const pairs: Record<string, string> = { MXN: "MX", ARS: "AR", BRL: "BR", PHP: "PH" };
      const expected = pairs[input.destinationCurrency];
      return expected && input.context.country === expected && (!input.destinationCountry || input.destinationCountry === expected)
        ? null : "Published Higlobe receiving spreads here cover USD to MXN, ARS, BRL and PHP.";
    },
    fee: input => {
      const spreadPct = input.destinationCurrency === "BRL" ? 0.003 : input.destinationCurrency === "PHP" ? 0.006 : 0;
      const label = spreadPct === 0 ? "$0 ACH receive, 0.00% published FX spread" : `$0 ACH receive, ${(spreadPct * 100).toFixed(2)}% published FX spread`;
      return { amount: round(input.amount * spreadPct), currency: "USD", parts: [label] };
    },
    partial: true,
    missing: ["Higlobe's live local withdrawal rate and any receiving bank/IOF taxes."],
    notes: ["Higlobe publishes $0 incoming US ACH and $0 local bank withdrawal fees, with published FX spreads of 0% (MX/AR), 0.30% (BR) and 0.60% (PH). Incoming US wires cost USD 20. Per-withdrawal cap is USD 25,000 (USD 15,000 in PH)."],
  },
  {
    slug: "husky", product: "Husky · receive into Brazil (BRL)", payMethods: ["local_bank", "wire"], taxIncluded: null, receipt: null, name: "Husky",
    sourceUrl: "https://help.husky.io/hc/en-us/articles/360053702513-What-are-the-prices-at-Husky", observedAt: "2026-11-26",
    appliesTo: input => ["USD", "EUR", "GBP"].includes(input.sourceCurrency) && input.destinationCurrency === "BRL"
      && input.context?.country === "BR" && input.context.direction === "receive" && input.context.profile !== "personal"
      ? null : "Husky published pricing applies to Brazilian freelancers and PJ businesses receiving USD, EUR or GBP into BRL.",
    fee: (input, amountUsd) => amountUsd !== null
      ? { amount: round(amountUsd <= 1_000 ? 10 : input.amount * 0.01), currency: amountUsd <= 1_000 ? "USD" : input.sourceCurrency, parts: [amountUsd <= 1_000 ? "USD 10 flat fee up to USD 1,000" : "1% fee above USD 1,000 (commercial exchange rate)"] }
      : null,
    partial: true,
    missing: ["Applicable Brazilian IOF (0% for PJ service exports; varies for PF) and intermediary SWIFT fees."],
    notes: ["Husky by Nomad converts incoming international transfers at the commercial FX rate with a max 1% fee (or USD 10 flat up to USD 1,000). Eligible PJ service exports carry 0% IOF."],
  },
  {
    slug: "techfx", product: "TechFX · Brazil PJ export receiving", payMethods: ["local_bank", "wire"], taxIncluded: true, receipt: null, name: "TechFX",
    sourceUrl: "https://www.techfx.com.br/taxas-de-cambio-para-receber-do-exterior/", observedAt: "2026-11-26",
    appliesTo: input => ["USD", "EUR"].includes(input.sourceCurrency) && input.destinationCurrency === "BRL"
      && input.context?.country === "BR" && input.context.direction === "receive" && ["business", "sole_proprietor"].includes(input.context.profile) && input.context.purpose === "services"
      ? null : "TechFX serves Brazilian legal entities (CNPJ/PJ) receiving USD or EUR service-export payments into BRL.",
    fee: input => ({ amount: round(input.amount * 0.005), currency: input.sourceCurrency, parts: ["0.50% flat spread over commercial exchange rate; 0% IOF for PJ service exports"] }),
    partial: true,
    missing: ["TechFX's live commercial execution rate and any originating sender wire fees."],
    notes: ["Published 0.50% flat FX spread for Brazilian PJ service exporters with zero fixed wire reception fees and 0% IOF. Illustrated at Railor's reference rate."],
  },
  {
    slug: "priyo-pay", product: "Priyo Pay · Bangladesh USD receiving", payMethods: ["local_bank"], taxIncluded: null, receipt: null, name: "Priyo Pay",
    sourceUrl: "https://pay.priyo.com/", observedAt: "2026-11-26",
    appliesTo: input => input.sourceCurrency === "USD" && input.destinationCurrency === "BDT"
      && input.context?.country === "BD" && input.context.direction === "receive" && input.context.profile !== "personal"
      ? null : "Priyo Pay published pricing here covers Bangladeshi freelancers and businesses converting USD into BDT.",
    fee: input => ({ amount: round(Math.max(0.99, input.amount * 0.01)), currency: "USD", parts: ["Free incoming US ACH; 1.00% currency conversion fee (min USD 0.99)"] }),
    partial: true,
    missing: ["Priyo Pay's live USD-to-BDT conversion rate and any local bank charges."],
    notes: ["Incoming US ACH is free (domestic wires cost USD 15). Conversion to BDT carries a published 1.00% fee (minimum USD 0.99). Service-export withdrawals are not eligible for Bangladesh's 2.5% Wage Earner remittance cash incentive."],
  },
  {
    slug: "remitbee", product: "RemitBee · send from Canada", payMethods: ["local_bank", "transfer_service"], taxIncluded: null, receipt: null, name: "RemitBee",
    sourceUrl: "https://www.remitbee.com/our-fees", observedAt: "2026-12-04",
    appliesTo: input => input.sourceCurrency === "CAD" && input.destinationCurrency !== "CAD"
      && senderCorridor(input, { countries: ["CA"] })
      ? null : "RemitBee published transfer fees here cover senders in Canada sending CAD abroad.",
    fee: input => ({ amount: input.amount >= 500 ? 0 : 2.99, currency: "CAD", parts: [input.amount >= 500 ? "CAD 0 transfer fee on transfers of CAD 500 or more (EFT/Interac/Bill Pay)" : "CAD 2.99 transfer fee below CAD 500 (EFT/Interac/Bill Pay)"] }),
    partial: true,
    missing: ["RemitBee's live exchange rate spread (typically 0.30%–0.80%)."],
    notes: ["RemitBee charges CAD 0 on transfers ≥ CAD 500 funded via Balance, Interac e-Transfer, EFT or Bill Payment (CAD 2.99 under CAD 500; card funding costs more). Exchange-rate spread is additional and shown in RemitBee's live quote."],
  },
  {
    slug: "deemoney", product: "DeeMoney · send from Thailand", payMethods: ["local_bank", "transfer_service"], taxIncluded: true, receipt: null, name: "DeeMoney",
    sourceUrl: "https://www.deemoney.com/", observedAt: "2026-11-26",
    appliesTo: input => input.sourceCurrency === "THB" && input.destinationCurrency !== "THB"
      && senderCorridor(input, { countries: ["TH"], personalOnly: true })
      ? null : "DeeMoney published personal transfer fee covers Thailand outbound THB sends.",
    fee: () => ({ amount: 133.75, currency: "THB", parts: ["THB 125 flat fee + 7% VAT (THB 133.75 total; select corridors up to THB 150)"] }),
    partial: true,
    missing: ["DeeMoney's live exchange rate and destination-specific fee band."],
    notes: ["Bank of Thailand licensed outbound transfer specialist. Personal transfers publish THB 125 + 7% VAT (DeeBusiness is THB 449 + 7% VAT). Confirm the corridor fee and live FX rate in the DeeMoney app."],
  },
  {
    slug: "clearshift", product: "Clearshift · Israel zero-markup FX", payMethods: ["local_bank"], taxIncluded: true, receipt: null, name: "Clearshift",
    sourceUrl: "https://www.clearshiftinc.com/", observedAt: "2026-12-04",
    appliesTo: input => ["ILS", "USD", "EUR", "GBP", "CHF", "CAD", "AUD", "PLN"].includes(input.sourceCurrency)
      && ["ILS", "USD", "EUR", "GBP", "CHF", "CAD", "AUD", "PLN"].includes(input.destinationCurrency)
      && (input.sourceCurrency === "ILS" || input.destinationCurrency === "ILS")
      && input.sourceCurrency !== input.destinationCurrency
      && input.context?.country === "IL" && input.context.profile === "personal"
      ? null : "Clearshift's published individual tariff covers Israeli personal transfers involving ILS and its 7 supported foreign currencies.",
    fee: (input, _amountUsd, referenceRate) => {
      if (input.sourceCurrency === "ILS") {
        return { amount: round(Math.max(180, input.amount * 0.0059)), currency: "ILS", parts: ["0.59% or ILS 180 minimum, VAT included, 0% FX markup over BOI/ECB benchmark"] };
      }
      if (!referenceRate) return null;
      const inIls = input.amount * referenceRate;
      return { amount: round(Math.max(180, inIls * 0.0059)), currency: "ILS", parts: ["0.59% or ILS 180 minimum, VAT included, 0% FX markup over BOI/ECB benchmark"] };
    },
    partial: true,
    missing: ["Same-owner account eligibility and official Bank of Israel / ECB fixing rate at execution."],
    notes: ["Clearshift converts at the official Bank of Israel / ECB benchmark fixing rate with 0% FX markup and charges 0.59% (minimum ILS 180, VAT included) for individuals. Personal transfers are restricted to same-owner accounts abroad."],
  },
  {
    slug: "eximpe", product: "EximPe · export collections", payMethods: ["local_bank"], taxIncluded: null,
    receipt: "Automated e-FIRA", name: "EximPe", sourceUrl: "https://eximpe.com/",
    observedAt: "2026-11-26", appliesTo: input => commercialIntoIndia(input) ?? (input.sourceCurrency === "USD" ? null : "Published EximPe baseline fee here is stated in USD."),
    fee: input => ({ amount: round(input.amount * 0.0075 + 0.5), currency: "USD", parts: ["0.75% + USD 0.50 published baseline fee"] }),
    partial: true,
    missing: ["Applicable GST, volume tier discount and live settlement rate."],
    notes: ["RBI PA-CB authorised export collections. Published baseline is 0.75% + USD 0.50 with automated e-FIRA; illustrated at Railor's reference rate."],
  },
  {
    slug: "sunway-money", product: "Sunway Money · send from Malaysia", payMethods: ["local_bank", "transfer_service"], taxIncluded: null, receipt: null,
    name: "Sunway Money", sourceUrl: "https://sunwaymoney.com/", observedAt: "2026-11-26",
    appliesTo: input => input.sourceCurrency === "MYR" && input.destinationCurrency !== "MYR"
      && senderCorridor(input, { countries: ["MY"], personalOnly: true })
      ? null : "Sunway Money's published flat fee covers personal outbound MYR sends from Malaysia.",
    fee: () => ({ amount: 8, currency: "MYR", parts: ["MYR 8 flat standard remittance fee"] }),
    partial: true,
    missing: ["Sunway Money's live exchange rate spread for the selected corridor."],
    notes: ["Licensed Malaysia e-remittance provider publishing a flat MYR 8 transfer fee across 60+ countries (promotional MYR 1 bands may apply on JPY/THB). Illustrated at Railor's reference rate."],
  },
  {
    slug: "eand-money", product: "e& money · send from UAE", payMethods: ["local_bank", "transfer_service"], taxIncluded: true, receipt: null,
    name: "e& money", sourceUrl: "https://www.eandmoney.com/en/send-abroad.html", observedAt: "2026-11-26",
    appliesTo: input => input.sourceCurrency === "AED" && input.destinationCurrency !== "AED" && input.amount <= 25_000
      && senderCorridor(input, { countries: ["AE"], personalOnly: true })
      ? null : "e& money's published remittance fee covers personal UAE AED sends up to AED 25,000.",
    fee: () => ({ amount: 15.75, currency: "AED", parts: ["AED 15 transfer fee + 5% UAE VAT (AED 15.75 total)"] }),
    partial: true,
    missing: ["e& money's live exchange rate and any in-app promotional fee waiver."],
    notes: ["Standard published UAE international transfer fee is AED 15 + 5% VAT (AED 15.75), capped at AED 25,000 per transfer/day/month. Illustrated at Railor's reference rate."],
  },
  {
    slug: "stc-bank", product: "STC Bank · Western Union", payMethods: ["local_bank", "transfer_service"], side: "payer", taxIncluded: true, receipt: null,
    name: "STC Bank", sourceUrl: STC_WU, observedAt: "2026-12-25",
    appliesTo: input => stcBankFee(input) ? null : "The STC Bank tariff names specific Western Union destinations for Saudi personal transfers.",
    fee: stcBankFee, partial: true, feeOnly: true,
    missing: ["The exchange rate, final payout method and any recipient charges."],
    notes: ["The published transfer fees exclude VAT. The fee shown here includes 15% Saudi VAT where a fee applies."],
  },
  {
    slug: "walletii", product: "walletii · send from Oman", payMethods: ["local_bank", "transfer_service"], taxIncluded: false, receipt: null,
    name: "walletii", sourceUrl: "https://www.walletii.om/", observedAt: "2026-11-26",
    appliesTo: input => input.sourceCurrency === "OMR" && input.destinationCurrency !== "OMR" && input.amount <= 1_000
      && senderCorridor(input, { countries: ["OM"], personalOnly: true })
      ? null : "walletii's published tariff covers personal Oman OMR sends up to OMR 1,000 per transfer.",
    fee: input => {
      const dest = input.destinationCurrency;
      if (dest === "PKR" && input.amount >= 78) return { amount: 0, currency: "OMR", parts: ["OMR 0 fee to Pakistan at OMR 78+ via PRI Global"] };
      const base = ["AED", "SAR", "TRY", "EGP", "GBP"].includes(dest) ? 1 : 2;
      return { amount: round(base * 1.05), currency: "OMR", parts: [`OMR ${base.toFixed(3)} corridor fee`, "+5% Oman VAT"] };
    },
    partial: true,
    missing: ["walletii's live OMR exchange rate spread."],
    notes: ["Ooredoo Oman walletii published remittance schedule (capped at OMR 1,000/transfer & day, OMR 15,000/month). Illustrated at Railor's reference rate."],
  },
  {
    slug: "currencyfair", product: "CurrencyFair · transfer-out fee", payMethods: ["local_bank"], taxIncluded: null, receipt: null,
    name: "CurrencyFair", sourceUrl: "https://www.currencyfair.com/overseas-money-transfers", observedAt: "2026-12-25",
    appliesTo: input => ["EUR", "GBP", "USD", "AUD", "CAD", "CHF", "SGD", "HKD", "NZD", "PLN", "SEK", "NOK", "DKK", "ZAR", "AED", "CZK", "HUF"].includes(input.sourceCurrency)
      && ["EUR", "GBP", "USD", "AUD", "CAD", "CHF", "SGD", "HKD", "NZD", "PLN", "SEK", "NOK", "DKK", "ZAR", "AED", "INR", "PHP", "CZK", "HUF", "ILS", "VND", "IDR", "MXN", "THB", "KRW"].includes(input.destinationCurrency)
      && input.sourceCurrency !== input.destinationCurrency
      && input.context?.direction === "send"
      ? null : "CurrencyFair publishes a transfer-out fee for supported currencies.",
    // A fee charged after conversion cannot be treated as a deduction from the sender's budget.
    fee: () => ({ amount: 3, currency: "EUR", parts: ["EUR 3 or the equivalent in the payout currency, charged after exchange"] }),
    partial: true, feeOnly: true,
    missing: ["The exact fee in the payout currency, account exchange rate and any intermediary charges."],
    notes: ["The provider publishes a fee in euros or its equivalent. The exchange rate includes a variable margin."],
  },
  {
    slug: "alpian", product: "Alpian · Swiss weekday FX", payMethods: ["local_bank"], taxIncluded: null, receipt: null,
    name: "Alpian", sourceUrl: "https://www.alpian.com/", observedAt: "2026-11-26",
    appliesTo: input => ["CHF", "EUR", "USD", "GBP"].includes(input.sourceCurrency)
      && ["CHF", "EUR", "USD", "GBP"].includes(input.destinationCurrency)
      && input.sourceCurrency !== input.destinationCurrency
      && input.context?.country === "CH" && input.context.profile === "personal"
      ? null : "Alpian's published 0.20% weekday FX fee covers Swiss personal transfers among CHF, EUR, USD and GBP.",
    fee: input => ({ amount: round(input.amount * 0.002), currency: input.sourceCurrency, parts: ["0.20% weekday FX conversion fee (0.50% on weekends)"] }),
    partial: true,
    missing: ["Alpian's live interbank feed and any non-SEPA wire charges."],
    notes: ["FINMA-licensed Swiss digital bank publishing 0.20% weekday FX fee (0.50% weekend) across CHF, EUR, USD and GBP with free EUR SEPA transfers. Illustrated at Railor's reference rate."],
  },
  {
    slug: "b-sharpe", product: "b-sharpe · Swiss FX exchange", payMethods: ["local_bank"], taxIncluded: null, receipt: null,
    name: "b-sharpe", sourceUrl: "https://www.b-sharpe.com/en/compare-b-sharpe-fees/", observedAt: "2026-11-26",
    appliesTo: input => (input.sourceCurrency === "CHF" || input.destinationCurrency === "CHF")
      && ["CHF", "EUR", "USD", "GBP", "CAD", "AUD", "JPY", "SEK", "NOK", "DKK", "PLN"].includes(input.sourceCurrency)
      && ["CHF", "EUR", "USD", "GBP", "CAD", "AUD", "JPY", "SEK", "NOK", "DKK", "PLN"].includes(input.destinationCurrency)
      && input.sourceCurrency !== input.destinationCurrency
      && (input.context?.country === "CH" || input.context?.country === "FR")
      ? null : "b-sharpe's published starting spread covers Swiss/cross-border CHF currency exchanges.",
    fee: input => ({ amount: round(input.amount * 0.005), currency: input.sourceCurrency, parts: ["CHF 0 fixed transfer fee; ~0.50% standard CHF retail spread (from 0.12% at higher volumes)"] }),
    partial: true,
    missing: ["b-sharpe's exact volume-tiered FX spread at execution."],
    notes: ["Swiss FX specialist with CHF 0 monthly/transfer fee; spread starts from 0.12% for high volumes and ~0.50% standard retail. Illustrated at Railor's reference rate."],
  },
  {
    slug: "raenest", product: "Raenest · USD receiving account", payMethods: ["local_bank"], taxIncluded: null, receipt: null,
    name: "Raenest", sourceUrl: "https://help.raenest.com/", observedAt: "2026-11-26",
    appliesTo: input => input.sourceCurrency === "USD" && ["NGN", "KES", "GHS", "UGX", "RWF"].includes(input.destinationCurrency)
      && input.context?.direction === "receive" && ["NG", "KE", "GH", "UG", "RW"].includes(input.context.country)
      ? null : "Raenest's published USD ACH schedule here covers African freelancers and businesses receiving USD.",
    fee: input => {
      const deposit = input.amount < 500 ? 2 : 4;
      const conversion = round(Math.min(2.7, (input.amount - deposit) * 0.007));
      return { amount: round(deposit + Math.max(0, conversion)), currency: "USD", parts: [`USD ${deposit} ACH deposit fee`, "0.70% conversion fee capped at USD 2.70"] };
    },
    partial: true,
    missing: ["Raenest's live local withdrawal FX rate."],
    notes: ["Published Raenest fees: USD 2 ACH deposit below USD 500 (USD 4 at USD 500+; USD 12 wire), ~0.70% conversion capped at USD 2.70 and free local NGN payout. Illustrated at Railor's reference rate."],
  },
  {
    slug: "grey", product: "Grey · foreign receiving account", payMethods: ["local_bank"], taxIncluded: null, receipt: null,
    name: "Grey", sourceUrl: "https://support.grey.co/", observedAt: "2026-11-26",
    appliesTo: input => ["USD", "GBP", "EUR"].includes(input.sourceCurrency)
      && ["NGN", "KES", "GHS", "TZS", "UGX", "ZAR"].includes(input.destinationCurrency)
      && input.context?.direction === "receive" && ["NG", "KE", "GH", "TZ", "UG", "ZA"].includes(input.context.country)
      ? null : "Grey's published personal local-rail receiving fee covers USD, GBP and EUR receipts into supported African countries.",
    fee: input => {
      if (input.context?.profile === "business" && input.sourceCurrency === "USD") {
        return { amount: 2, currency: "USD", parts: ["Grey Business USD 2 flat ACH deposit fee"] };
      }
      const dep = round(Math.min(10, Math.max(2, input.amount * 0.008)));
      return { amount: dep, currency: input.sourceCurrency, parts: ["0.80% local-rail deposit fee (min 2, max 10 in source currency)"] };
    },
    partial: true,
    missing: ["Grey's live currency conversion spread and local withdrawal fee."],
    notes: ["Published Grey fees: 0.80% (min 2, max 10) for personal ACH/SEPA/FPS deposits (USD 20 wire; Grey Business USD 2 ACH / USD 15 wire). Illustrated at Railor's reference rate before Grey's FX spread."],
  },
  {
    slug: "cleva", product: "Cleva · USD receiving account", payMethods: ["local_bank"], taxIncluded: null, receipt: null,
    name: "Cleva", sourceUrl: "https://www.getcleva.com/pricing", observedAt: "2026-12-04",
    appliesTo: input => input.sourceCurrency === "USD" && input.destinationCurrency === "NGN"
      && input.context?.direction === "receive" && input.context.country === "NG" && input.amount <= 3_000
      ? null : "Cleva's published USD ACH schedule here covers Nigerian recipients up to USD 3,000 per transfer (Kenya is excluded).",
    fee: input => ({ amount: round(Math.min(5, Math.max(2, input.amount * 0.008))), currency: "USD", parts: ["0.80% USD ACH deposit fee (min USD 2, max USD 5; 0% published conversion markup)"] }),
    partial: true,
    missing: ["Cleva's live NGN conversion rate at withdrawal."],
    notes: ["Cleva publishes 0.80% (min USD 2, max USD 5) on USD ACH/FedNow deposits (USD 0 from Upwork, USD 10 wire) and 0% FX conversion markup. Kenya is explicitly excluded."],
  },
  {
    slug: "elevate-pay", product: "Elevate Pay · USD receiving account", payMethods: ["local_bank"], taxIncluded: null, receipt: null,
    name: "Elevate Pay", sourceUrl: "https://www.elevatepay.co/", observedAt: "2026-11-26",
    appliesTo: input => input.sourceCurrency === "USD" && ["PHP", "PKR", "BDT", "EGP"].includes(input.destinationCurrency)
      && input.context?.direction === "receive" && ["PH", "PK", "BD", "EG"].includes(input.context.country)
      ? null : "Elevate Pay's published USD receiving account covers remote workers in PH, PK, BD and EG.",
    fee: () => ({ amount: 1.5, currency: "USD", parts: ["USD 0 incoming US ACH; USD 1.50 standard outbound payout fee"] }),
    partial: true,
    missing: ["Elevate Pay's live spot FX rate for the withdrawal corridor."],
    notes: ["Elevate Pay offers free incoming US ACH from platforms/employers and ~USD 1.50 outbound withdrawal fee plus live spot FX. Illustrated at Railor's reference rate."],
  },
  {
    slug: "paysend", product: "Paysend · flat-fee transfer", payMethods: ["card", "local_bank", "transfer_service"], taxIncluded: null, receipt: null,
    name: "Paysend", sourceUrl: "https://paysend.com/", observedAt: "2026-11-29",
    appliesTo: input => ["USD", "GBP", "EUR", "CAD", "AUD", "CHF", "AED", "PLN", "SEK", "NOK", "DKK", "CZK", "HUF", "RON", "SAR", "QAR", "SGD", "JPY", "NZD"].includes(input.sourceCurrency) && input.sourceCurrency !== input.destinationCurrency
      && senderCorridor(input, { personalOnly: true })
      ? null : "Paysend's published flat transfer fee covers personal sends across its 50+ supported sending countries.",
    fee: input => {
      const flat: Record<string, number> = {
        USD: 1.99, GBP: 1, EUR: 1.5, CAD: 2, AUD: 2, NZD: 2, CHF: 2, AED: 9, SAR: 9, QAR: 9,
        PLN: 4.9, SEK: 19, NOK: 19, DKK: 15, CZK: 39, HUF: 499, RON: 7, SGD: 2, JPY: 250,
      };
      const f = flat[input.sourceCurrency] ?? 1.99;
      return { amount: f, currency: input.sourceCurrency, parts: [`${input.sourceCurrency} ${f.toFixed(2)} published flat transfer fee (FX spread additional)`] };
    },
    partial: true,
    missing: ["Paysend's live exchange rate spread for this corridor."],
    notes: ["Paysend publishes fixed flat fees across 50+ sending countries to 170+ receiving countries (some bank transfers are free) plus an exchange-rate spread. Illustrated at Railor's reference rate before that spread."],
  },
  {
    slug: "uption", product: "UPTION · Turkey international transfer", payMethods: ["local_bank", "transfer_service"], side: "recipient", taxIncluded: null, receipt: null,
    name: "UPTION", sourceUrl: "https://www.uption.com.tr/", observedAt: "2026-11-26",
    appliesTo: input => (input.sourceCurrency === "EUR" || input.sourceCurrency === "GBP") && input.destinationCurrency === "TRY"
      && input.context?.country === "TR" && input.context.direction === "receive"
      ? null : "UPTION's published EUR/GBP transfer tariff covers Turkish accounts receiving EUR SEPA or GBP UK transfers.",
    fee: input => ({ amount: 1, currency: input.sourceCurrency, parts: [`${input.sourceCurrency} 1.00 flat published SEPA/UK transfer fee`] }),
    partial: true,
    missing: ["UPTION's live conversion spread into TRY."],
    notes: ["UPTION publishes a EUR 1 SEPA transfer fee and GBP 1 UK transfer fee with free European IBAN opening. Illustrated at Railor's reference rate."],
  },
  {
    slug: "xe", product: "Xe · international money transfer", payMethods: ["local_bank", "transfer_service"], taxIncluded: null, receipt: null,
    name: "Xe", sourceUrl: "https://www.xe.com/send-money/", observedAt: "2026-11-29",
    appliesTo: input => ["USD", "GBP", "EUR", "CAD", "AUD", "NZD", "CHF", "AED"].includes(input.sourceCurrency) && input.sourceCurrency !== input.destinationCurrency
      && senderCorridor(input, { countries: ["US", "GB", "CA", "AU", "NZ", "CH", "AE", "DE", "FR", "ES", "IT", "NL", "IE", "BE", "PT", "AT", "FI", "SE", "NO", "DK"] })
      ? null : "Xe's published transfer schedule covers personal and business sends from US, UK, Canada, Australia, New Zealand, Switzerland, UAE and Europe.",
    fee: input => {
      const thresh = input.sourceCurrency === "AED" ? 2000 : 500;
      const small: Record<string, number> = { USD: 3, GBP: 2, EUR: 2, CAD: 3, AUD: 3, NZD: 3, CHF: 3, AED: 10 };
      const amt = input.amount >= thresh ? 0 : (small[input.sourceCurrency] ?? 3);
      return { amount: amt, currency: input.sourceCurrency, parts: [amt === 0 ? `${input.sourceCurrency} 0 online transfer fee at ${thresh}+ (FX margin additional)` : `${input.sourceCurrency} ${amt.toFixed(2)} transfer fee below ${thresh} (FX margin additional)`] };
    },
    partial: true,
    missing: ["Xe's live send-money exchange rate margin."],
    notes: ["Xe publishes $0/£0/€0 transfer fees on standard online bank transfers at or above its corridor threshold (small-transfer fee applies below that), with its revenue in the FX spread. Illustrated at Railor's reference rate before Xe's spread."],
  },
  {
    slug: "payoneer", product: "Payoneer · global cross-currency withdrawal", payMethods: ["local_bank"], taxIncluded: null, receipt: null,
    name: "Payoneer", sourceUrl: "https://www.payoneer.com/about/fees/", observedAt: "2026-11-29",
    appliesTo: input => ["USD", "GBP", "EUR", "CAD", "AUD", "SGD", "JPY", "AED", "MXN"].includes(input.sourceCurrency)
      && input.sourceCurrency !== input.destinationCurrency
      && input.context && input.context.profile !== "personal"
      ? null : "Payoneer's published cross-currency withdrawal fee covers businesses, freelancers and sole proprietors.",
    fee: input => ({ amount: round(input.amount * 0.02), currency: input.sourceCurrency, parts: ["Up to 2.00% published currency conversion fee above mid-market"] }),
    partial: true,
    missing: ["Any incoming receiving-account fee (0%–1% depending on rail/currency) and corridor-specific rate."],
    notes: ["Payoneer publishes up to a 2% currency conversion fee (up to 3% on select exotic pairs) when withdrawing or paying out in a different currency to local banks in 190+ countries. Illustrated at Railor's reference rate."],
  },
  {
    slug: "mercury", product: "Mercury · US business international wire", payMethods: ["wire"], side: "payer", taxIncluded: null, receipt: null,
    name: "Mercury", sourceUrl: MERCURY_WIRE, observedAt: "2026-12-25",
    appliesTo: input => mercuryWireFee(input) ? null : "Mercury lists a conversion fee for US business wires in selected local currencies.",
    fee: mercuryWireFee, partial: true, feeOnly: true, feeKind: "conversion",
    missing: ["Confirm the exchange rate, account limits, bank deductions and final deposit with Mercury."],
    notes: ["The standard charge applies to currency conversion. Mercury can use the previous business day’s rate on weekends and holidays. Allow up to five business days for receipt."],
  },
  {
    slug: "ruya", product: "ruya · International remittance", payMethods: ["local_bank"], side: "payer", taxIncluded: true, receipt: null,
    name: "ruya Bank", sourceUrl: RUYA_BUSINESS, observedAt: "2026-12-25",
    appliesTo: input => ruyaBankFee(input) ? null : "ruya publishes separate outgoing fees for UAE personal and business bank accounts.",
    fee: ruyaBankFee, partial: true, feeOnly: true,
    missing: ["The app’s exchange rate, beneficiary charges, limits and delivery time."],
    notes: ["The UAE bank’s app transfer fee includes VAT. Confirm the amount credited with ruya before sending."],
  },
  {
    slug: "veem", product: "Veem · Bank wire in local currency", payMethods: ["wire"], side: "payer", taxIncluded: null, receipt: null,
    name: "Veem", sourceUrl: VEEM_WIRE, observedAt: "2026-12-25",
    appliesTo: input => veemWireFee(input) ? null : "Veem’s local-currency wire fee requires an eligible US business bank transfer.",
    fee: veemWireFee, partial: true, feeOnly: true,
    missing: ["Veem’s exchange rate, recipient eligibility, bank charges and the final bank deposit."],
    notes: ["The bank delivery window depends on the country. Unverified accounts can take longer. Cards and USD payments abroad have separate charges."],
  },
  {
    slug: "telexoo", product: "Telexoo · Shared bank charges", payMethods: ["local_bank", "transfer_service"], side: "payer", taxIncluded: null, receipt: null,
    name: "Telexoo", sourceUrl: TELEXOO_MARGIN, observedAt: "2026-12-25",
    appliesTo: input => telexooMargin(input) ? null : "Telexoo’s CHF to USD exchange margin applies to eligible Swiss bank transfers with shared charges.",
    fee: telexooMargin, partial: true, feeOnly: true,
    missing: ["Telexoo’s rate at conversion, shared bank charges and timing of the deposit."],
    notes: ["The CHF amount represents the cost inside the exchange rate. A correspondent or receiving bank can deduct fees."],
  },
  {
    slug: "ibani", product: "ibani · Swiss bank transfer", payMethods: ["local_bank", "transfer_service"], side: "payer", taxIncluded: null, receipt: null,
    name: "ibani", sourceUrl: IBANI_RATES, observedAt: "2026-12-25",
    appliesTo: input => ibaniMargin(input) ? null : "ibani prices eligible CHF transfers from Swiss accounts by the amount received.",
    fee: ibaniMargin, partial: true, feeOnly: true,
    missing: ["The conversion rate at execution, any bank deductions and the time to bank credit."],
    notes: ["The amount shown is the cost of the exchange margin. ibani charges no separate transfer fee. A bank in the transfer chain can charge separately."],
  },
  {
    slug: "easner", product: "Easner Ease · US supplier payments", payMethods: ["transfer_service"], side: "payer", taxIncluded: false, receipt: null,
    name: "Easner", sourceUrl: EASNER_FEES, observedAt: "2026-12-25",
    appliesTo: input => easnerFee(input) ? null : "The Ease fee covers supplier payments from an existing US business balance.",
    fee: easnerFee, partial: true, feeOnly: true,
    missing: ["The provider’s exchange rate, tax and total account debit."],
    notes: ["The fee applies to the payment amount. Confirm the total before sending. Adding funds to the account costs extra."],
  },
  {
    slug: "relay", product: "Relay · US business transfers", payMethods: ["local_bank", "wire"], side: "payer", taxIncluded: null, receipt: null,
    name: "Relay", sourceUrl: RELAY_LOCAL, observedAt: "2026-12-25",
    appliesTo: input => relayBankFee(input) ? null : "Relay requires a US business account and a supported payout currency and network.",
    fee: relayBankFee, partial: true, feeOnly: true,
    missing: ["The account exchange rate, conversion fee, applicable limits and any bank deductions."],
    notes: ["Relay prices Local Network and SWIFT separately. Currency conversion is available Monday through Friday from 7 am to 6 pm Eastern time."],
  },
  {
    slug: "worldfirst", product: "WorldFirst · global business transfer", payMethods: ["local_bank"], taxIncluded: null, receipt: null,
    name: "WorldFirst", sourceUrl: "https://www.worldfirst.com/uk/pricing/", observedAt: "2026-11-29",
    appliesTo: input => ["USD", "GBP", "EUR", "AUD", "CAD", "SGD", "HKD", "JPY", "NZD", "CNY", "AED", "CHF"].includes(input.sourceCurrency)
      && input.sourceCurrency !== input.destinationCurrency
      && input.context && input.context.profile !== "personal"
      && (input.context.direction === "send" || (input.context.direction === "receive" && input.destinationCurrency !== "INR"))
      ? null : "WorldFirst business FX pricing covers commercial cross-border payments.",
    fee: input => ({ amount: round(input.amount * 0.005), currency: input.sourceCurrency, parts: ["0 local transfer fee; up to 0.50% standard FX margin (lower with volume)"] }),
    partial: true,
    missing: ["WorldFirst's volume-tiered live FX quote and any non-local SWIFT payout fee."],
    notes: ["WorldFirst publishes 0 local transfer fees and an FX margin capped at 0.50% for standard major-currency business transfers (as low as 0.15% at volume). Illustrated at Railor's reference rate."],
  },
  {
    slug: "transfermate", product: "TransferMate · global B2B local-rail payout", payMethods: ["local_bank"], taxIncluded: null, receipt: null,
    name: "TransferMate", sourceUrl: "https://www.transfermate.com/en/pricing.html", observedAt: "2026-11-29",
    appliesTo: input => ["USD", "GBP", "EUR", "CAD", "AUD", "NZD", "SGD", "HKD", "AED", "CHF"].includes(input.sourceCurrency)
      && input.sourceCurrency !== input.destinationCurrency
      && input.context && input.context.profile !== "personal" && input.context.direction === "send"
      ? null : "TransferMate covers global commercial cross-border payouts.",
    fee: (input, amountUsd) => {
      if (amountUsd !== null && amountUsd >= 5_000) return { amount: 0, currency: input.sourceCurrency, parts: ["0 transfer fee above USD 5,000 equivalent (FX margin additional)"] };
      const feeMap: Record<string, number> = { USD: 15, GBP: 10, EUR: 15, CAD: 15, AUD: 15, NZD: 15, SGD: 15, HKD: 100, AED: 55, CHF: 15 };
      const f = feeMap[input.sourceCurrency] ?? 15;
      return { amount: f, currency: input.sourceCurrency, parts: [`${input.sourceCurrency} ${f} standard transfer fee below USD 5,000 equivalent (FX margin additional)`] };
    },
    partial: true,
    missing: ["TransferMate's negotiated B2B FX exchange rate spread."],
    notes: ["TransferMate moves B2B payments over its licensed local bank rail network across 140+ countries, publishing zero wire fees above its minimum threshold plus a negotiated FX margin. Illustrated at Railor's reference rate."],
  },
  {
    slug: "verto", product: "Verto · business bank payments", payMethods: ["local_bank", "wire"], side: "payer", taxIncluded: null, receipt: null,
    name: "Verto", sourceUrl: VERTO_WORLD, observedAt: "2026-12-25",
    appliesTo: input => vertoBankFee(input) ? null : "Verto requires a supported business wallet and payout currency.",
    fee: vertoBankFee, partial: true, feeOnly: true,
    missing: ["Local bank availability, the account FX rate, and any custom or correspondent charges."],
    notes: ["Verto lists separate local and SWIFT payment fees. Payment methods and contracted pricing depend on the account and destination."],
  },
  {
    slug: "currencies-direct", product: "Currencies Direct · bank-to-bank FX", payMethods: ["local_bank"], taxIncluded: null, receipt: null,
    name: "Currencies Direct", sourceUrl: "https://www.currenciesdirect.com/en/personal/transfer-money-overseas", observedAt: "2026-11-29",
    appliesTo: input => ["GBP", "EUR", "USD", "AUD", "CAD", "ZAR", "CHF", "AED"].includes(input.sourceCurrency)
      && input.sourceCurrency !== input.destinationCurrency
      && input.context?.direction === "send"
      && ["GB", "US", "AU", "CA", "ZA", "CH", "AE", "DE", "FR", "ES", "IT", "NL", "IE", "PT", "BE", "AT", "SE", "NO", "DK"].includes(input.context.country)
      ? null : "Currencies Direct covers personal and business bank-to-bank transfers from UK, Europe, Switzerland, UAE, US, Australia, Canada and South Africa.",
    fee: input => ({ amount: 0, currency: input.sourceCurrency, parts: [`${input.sourceCurrency} 0 transfer fee (FX margin additional)`] }),
    partial: true,
    missing: ["Currencies Direct's live broker FX margin (varies by amount and currency)."],
    notes: ["Currencies Direct publishes zero transfer fees on international transfers across 120+ countries, earning its margin on the exchange rate. Illustrated at Railor's reference rate before that margin."],
  },
  {
    slug: "torfx", product: "TorFX · zero-fee bank FX transfer", payMethods: ["local_bank"], taxIncluded: null, receipt: null,
    name: "TorFX", sourceUrl: "https://www.torfx.com/personal-transfers", observedAt: "2026-11-29",
    appliesTo: input => ["GBP", "EUR", "USD", "AUD"].includes(input.sourceCurrency)
      && input.sourceCurrency !== input.destinationCurrency
      && input.context?.direction === "send"
      && ["GB", "AU", "US", "DE", "FR", "ES", "IT", "NL", "IE", "PT"].includes(input.context.country)
      ? null : "TorFX covers personal and business transfers from the UK, Australia, US and Europe.",
    fee: input => ({ amount: 0, currency: input.sourceCurrency, parts: [`${input.sourceCurrency} 0 transfer fee (FX margin additional)`] }),
    partial: true,
    missing: ["TorFX's live quoted FX rate margin."],
    notes: ["TorFX charges zero transfer fees on international bank transfers to 120+ countries; revenue is built into the exchange rate. Illustrated at Railor's reference rate before that margin."],
  },
  {
    slug: "moneycorp", product: "Moneycorp · online international transfer", payMethods: ["local_bank"], taxIncluded: null, receipt: null,
    name: "Moneycorp", sourceUrl: "https://www.moneycorp.com/en-gb/personal/transfer-money-abroad/", observedAt: "2026-11-29",
    appliesTo: input => ["GBP", "EUR", "USD", "AED"].includes(input.sourceCurrency)
      && input.sourceCurrency !== input.destinationCurrency
      && input.context?.direction === "send"
      && ["GB", "US", "AE", "DE", "FR", "ES", "IT", "NL", "IE", "PT"].includes(input.context.country)
      ? null : "Moneycorp covers personal and corporate FX transfers from the UK, US, Europe and UAE.",
    fee: input => ({ amount: 0, currency: input.sourceCurrency, parts: [`${input.sourceCurrency} 0 standard online transfer fee (FX margin additional)`] }),
    partial: true,
    missing: ["Moneycorp's live FX exchange margin and any phone-dealing fee."],
    notes: ["Moneycorp publishes £0/$0 standard online transfer fees across 120+ currencies, with its margin in the FX rate. Illustrated at Railor's reference rate before that margin."],
  },
  {
    slug: "equals-money", product: "Equals Money · UK/EU business FX", payMethods: ["local_bank"], taxIncluded: null, receipt: null,
    name: "Equals Money", sourceUrl: "https://www.equalsmoney.com/business", observedAt: "2026-11-29",
    appliesTo: input => ["GBP", "EUR", "USD"].includes(input.sourceCurrency)
      && input.sourceCurrency !== input.destinationCurrency
      && input.context && input.context.profile !== "personal" && input.context.direction === "send"
      && ["GB", "DE", "FR", "ES", "IT", "NL", "IE", "BE", "PT", "AT"].includes(input.context.country)
      ? null : "Equals Money covers UK and European business FX transfers.",
    fee: input => ({ amount: 0, currency: input.sourceCurrency, parts: ["0 standard local-rail fee (SWIFT wires £10; FX margin additional)"] }),
    partial: true,
    missing: ["Equals Money's live business FX spread and any SWIFT wire charge."],
    notes: ["Equals Money supports business payments to 140+ currencies with zero Faster Payments/SEPA fees and bespoke FX spreads. Illustrated at Railor's reference rate."],
  },
  {
    slug: "sokin", product: "Sokin · global business FX", payMethods: ["local_bank"], taxIncluded: null, receipt: null,
    name: "Sokin", sourceUrl: "https://sokin.com/pricing", observedAt: "2026-11-30",
    appliesTo: input => ["USD", "GBP", "EUR", "CAD", "AUD", "SGD", "AED"].includes(input.sourceCurrency)
      && input.sourceCurrency !== input.destinationCurrency
      && input.context && input.context.profile !== "personal"
      && (input.context.direction === "send" || (input.context.direction === "receive" && input.destinationCurrency !== "INR"))
      ? null : "Sokin covers global business multi-currency accounts and international transfers.",
    fee: input => {
      const majors = new Set(["USD", "GBP", "EUR", "CAD", "AUD", "SGD", "CHF", "JPY", "NZD"]);
      const fxPct = majors.has(input.sourceCurrency) && majors.has(input.destinationCurrency) ? 0.003 : 0.008;
      const railMap: Record<string, number> = { GBP: 1, EUR: 1, CAD: 2, AUD: 2, USD: 5, SGD: 5, AED: 20 };
      const rail = railMap[input.sourceCurrency] ?? 5;
      return {
        amount: round(input.amount * fxPct + rail),
        currency: input.sourceCurrency,
        parts: [`From ${(fxPct * 100).toFixed(1)}% FX markup + ${input.sourceCurrency} ${rail} local rail fee (0 monthly fee)`],
      };
    },
    partial: true,
    missing: ["Sokin's live quote for exotic/SWIFT corridors."],
    notes: ["Sokin publishes 0 monthly fee, local rail fees from GBP 1 / EUR 1 / USD 5 and tiered FX markups from 0.30% (major pairs) / 0.80% (minor pairs). Illustrated at Railor's reference rate."],
  },
  {
    slug: "currenxie", product: "Currenxie · global business FX", payMethods: ["local_bank"], taxIncluded: null, receipt: null,
    name: "Currenxie", sourceUrl: "https://www.currenxie.com/pricing/", observedAt: "2026-11-29",
    appliesTo: input => ["USD", "GBP", "EUR", "HKD", "SGD", "AUD", "CAD", "JPY"].includes(input.sourceCurrency)
      && input.sourceCurrency !== input.destinationCurrency
      && input.context && input.context.profile !== "personal"
      && (input.context.direction === "send" || (input.context.direction === "receive" && input.destinationCurrency !== "INR"))
      ? null : "Currenxie covers global business cross-border FX transfers.",
    fee: input => ({ amount: round(input.amount * 0.005), currency: input.sourceCurrency, parts: ["0 local payout fee; 0.50% standard published FX markup (lower with volume)"] }),
    partial: true,
    missing: ["Currenxie's live FX quote and any SWIFT wire charge for non-local rails."],
    notes: ["Currenxie publishes 0.50% standard FX markup (volume discounts available) and $0 local payouts across 30+ currencies. Illustrated at Railor's reference rate."],
  },
  {
    slug: "statrys", product: "Statrys · HK/SG business FX", payMethods: ["local_bank"], taxIncluded: null, receipt: null,
    name: "Statrys", sourceUrl: "https://statrys.com/pricing", observedAt: "2026-11-29",
    appliesTo: input => ["HKD", "SGD", "USD", "GBP", "EUR", "AUD", "CAD", "CNY", "JPY"].includes(input.sourceCurrency)
      && input.sourceCurrency !== input.destinationCurrency
      && input.context && input.context.profile !== "personal" && ["HK", "SG"].includes(input.context.country)
      && (input.context.direction === "send" || (input.context.direction === "receive" && input.destinationCurrency !== "INR"))
      ? null : "Statrys covers Hong Kong and Singapore business multi-currency FX transfers.",
    fee: input => ({ amount: round(input.amount * 0.003), currency: input.sourceCurrency, parts: ["Indicative 0.30% FX markup (0.10%–0.50% published range; rail fees separate)"] }),
    partial: true,
    missing: ["Statrys's live FX rate and local/SWIFT payment rail fee."],
    notes: ["Statrys publishes 0.10%–0.50% FX markups for Hong Kong and Singapore registered companies. Illustrated at Railor's reference rate."],
  },
  {
    slug: "aspire", product: "Aspire · APAC business transfer", payMethods: ["local_bank"], taxIncluded: null, receipt: null,
    name: "Aspire", sourceUrl: "https://aspireapp.com/pricing", observedAt: "2026-11-29",
    appliesTo: input => ["SGD", "USD", "EUR", "GBP", "HKD", "IDR"].includes(input.sourceCurrency)
      && input.sourceCurrency !== input.destinationCurrency
      && input.context && input.context.profile !== "personal" && ["SG", "HK", "ID"].includes(input.context.country)
      && (input.context.direction === "send" || (input.context.direction === "receive" && input.destinationCurrency !== "INR"))
      ? null : "Aspire covers Singapore, Hong Kong and Indonesian business transfers.",
    fee: input => ({ amount: round(input.amount * 0.005), currency: input.sourceCurrency, parts: ["Indicative 0.50% FX markup (0.35%–0.65% typical; local payout from SGD 0.99)"] }),
    partial: true,
    missing: ["Aspire's live FX quote and exact corridor payout fee."],
    notes: ["Aspire offers multi-currency business accounts across APAC with transparent FX markups and low local-rail payout fees. Illustrated at Railor's reference rate."],
  },
  {
    slug: "venn", product: "Venn · Canadian business account", payMethods: ["local_bank", "wire"], side: "payer", taxIncluded: null, receipt: null,
    name: "Venn", sourceUrl: VENN_PRICING, observedAt: "2026-12-25",
    appliesTo: input => vennFee(input) ? null : "Venn requires a Canadian business account and a supported transfer currency.",
    fee: vennFee, partial: true, feeOnly: true,
    missing: ["The final exchange rate, any separate payment charges and the amount received."],
    notes: ["Venn Essentials charges CAD 2 for EFT, ACH, Faster Payments and SEPA or CAD 10 for wires. The published FX charge is 0.45%. Confirm the available network with Venn."],
  },
  {
    slug: "loop", product: "Loop · Canada business FX", payMethods: ["local_bank"], taxIncluded: null, receipt: null,
    name: "Loop", sourceUrl: "https://www.bankonloop.com/pricing", observedAt: "2026-11-29",
    appliesTo: input => ["CAD", "USD", "GBP", "EUR"].includes(input.sourceCurrency)
      && input.sourceCurrency !== input.destinationCurrency
      && input.context && input.context.profile !== "personal" && input.context.country === "CA" && input.context.direction === "send"
      ? null : "Loop covers Canadian business cross-border FX transfers.",
    fee: input => ({ amount: round(input.amount * 0.005), currency: input.sourceCurrency, parts: ["0.50% Basic plan FX fee (0.25% Plus, 0.10% Power)"] }),
    partial: true,
    missing: ["Loop's live FX rate and any wire charge."],
    notes: ["Loop publishes 0.50% FX conversion fees on its free Basic plan for Canadian businesses (lower on paid tiers). Illustrated at Railor's reference rate."],
  },
  {
    slug: "qonto", product: "Qonto · EU business international transfer", payMethods: ["local_bank", "wire"], taxIncluded: null, receipt: null,
    name: "Qonto", sourceUrl: "https://qonto.com/en/pricing", observedAt: "2026-11-29",
    appliesTo: input => input.sourceCurrency === "EUR" && input.destinationCurrency !== "EUR"
      && input.context && input.context.profile !== "personal" && ["FR", "DE", "ES", "IT", "NL", "BE", "AT", "PT"].includes(input.context.country) && input.context.direction === "send"
      ? null : "Qonto covers European business international transfers in EUR.",
    fee: input => ({ amount: round(5 + input.amount * 0.01), currency: "EUR", parts: ["EUR 5 SWIFT fee + 1.00% standard FX fee (lower on Smart/Premium plans)"] }),
    partial: true,
    missing: ["Qonto's exact plan FX tier and any beneficiary bank wire charges."],
    notes: ["Qonto publishes EUR 5 + 1.00% FX on standard international SWIFT transfers for European SMEs (lower fees on higher plans). Illustrated at Railor's reference rate."],
  },
  {
    slug: "finom", product: "Finom · EU business international transfer", payMethods: ["local_bank"], taxIncluded: null, receipt: null,
    name: "Finom", sourceUrl: "https://finom.co/en-eu/pricing/", observedAt: "2026-11-29",
    appliesTo: input => input.sourceCurrency === "EUR" && input.destinationCurrency !== "EUR"
      && input.context && input.context.profile !== "personal" && ["DE", "FR", "IT", "ES", "NL", "BE", "AT", "PT", "IE", "PL"].includes(input.context.country) && input.context.direction === "send"
      ? null : "Finom covers European SME international EUR transfers.",
    fee: input => ({ amount: round(input.amount * 0.0075), currency: "EUR", parts: ["Indicative 0.75% FX fee (0.50%–1.00% depending on Finom plan)"] }),
    partial: true,
    missing: ["Finom's plan-specific SWIFT/FX fee and live exchange rate."],
    notes: ["Finom offers international payments to 150+ countries for European businesses. Confirm plan fee and live rate in Finom."],
  },
  {
    slug: "wio", product: "Wio Essential · International wire", payMethods: ["wire"], side: "payer", taxIncluded: true, receipt: null,
    name: "Wio Business", sourceUrl: WIO_TARIFF, observedAt: "2026-12-25",
    appliesTo: input => wioWireFee(input) ? null : "Wio Essential charges here cover an AED business account using SWIFT with sender-paid fees.",
    fee: wioWireFee, partial: true, feeOnly: true,
    missing: ["Wio’s exchange rate for the transfer."],
    notes: ["Grow, shared charges and local transfers through Wise use different pricing."],
  },
  {
    slug: "paypal", product: "PayPal · international transfer", payMethods: ["local_bank", "card", "transfer_service"], taxIncluded: null, receipt: null,
    name: "PayPal", sourceUrl: "https://www.paypal.com/us/digital-wallet/paypal-consumer-fees", observedAt: "2026-11-29",
    appliesTo: input => ["USD", "GBP", "EUR", "CAD", "AUD", "SGD", "HKD", "JPY", "CHF"].includes(input.sourceCurrency)
      && input.sourceCurrency !== input.destinationCurrency
      && senderCorridor(input)
      ? null : "PayPal's published international fee covers outbound sends in major PayPal currencies.",
    fee: input => {
      const cap: Record<string, number> = { USD: 4.99, GBP: 2.99, EUR: 3.99, CAD: 4.99, AUD: 5.99, SGD: 5.99, HKD: 39, JPY: 499, CHF: 4.99 };
      const transferFee = input.context?.profile === "personal" ? Math.min(cap[input.sourceCurrency] ?? 4.99, round(input.amount * 0.05)) : 0;
      const fxSpread = round(input.amount * 0.035);
      return { amount: round(transferFee + fxSpread), currency: input.sourceCurrency, parts: [transferFee > 0 ? `${input.sourceCurrency} ${transferFee.toFixed(2)} international transfer fee` : "Commercial transfer", "~3.50% published PayPal currency conversion spread (3%–4%)"] };
    },
    partial: true,
    missing: ["PayPal's exact live conversion rate and any card-funding or merchant receiving fee."],
    notes: ["PayPal publishes 5% (capped at USD 4.99 / GBP 2.99 / EUR 3.99) for personal bank/balance international transfers plus a 3%–4% FX spread above base rate. Commercial payments carry separate merchant fees. Illustrated at Railor's reference rate."],
  },
  {
    slug: "orbitremit", product: "OrbitRemit · send from Australia / NZ", payMethods: ["local_bank", "transfer_service"], taxIncluded: null, receipt: null,
    name: "OrbitRemit", sourceUrl: "https://www.orbitremit.com/fees", observedAt: "2026-11-29",
    appliesTo: input => ["AUD", "NZD"].includes(input.sourceCurrency)
      && ["INR", "PKR", "BDT", "LKR", "NPR", "PHP", "VND", "IDR", "MYR", "THB", "CNY", "GBP", "EUR", "USD", "CAD", "ZAR", "FJD", "KES", "NGN", "GHS"].includes(input.destinationCurrency)
      && senderCorridor(input, { countries: ["AU", "NZ"] })
      ? null : "OrbitRemit published fees cover transfers sent from Australia (AUD) and New Zealand (NZD).",
    fee: input => ({ amount: input.amount >= 10_000 ? 0 : 4, currency: input.sourceCurrency, parts: [input.amount >= 10_000 ? `${input.sourceCurrency} 0 fee on transfers of 10,000+ (FX spread additional)` : `${input.sourceCurrency} 4.00 flat standard transfer fee (FX spread additional)`] }),
    partial: true,
    missing: ["OrbitRemit's live exchange rate spread for this corridor."],
    notes: ["OrbitRemit publishes a flat AUD 4 / NZD 4 fee on standard transfers under 10,000 (AUD/NZD 0 at 10,000+), plus an FX margin. Illustrated at Railor's reference rate."],
  },
  {
    slug: "pandaremit", product: "PandaRemit · international transfer", payMethods: ["local_bank", "card", "transfer_service"], taxIncluded: null, receipt: null,
    name: "PandaRemit", sourceUrl: "https://www.pandaremit.com/", observedAt: "2026-11-29",
    appliesTo: input => ["USD", "GBP", "EUR", "AUD", "SGD", "HKD", "CAD", "JPY"].includes(input.sourceCurrency)
      && ["CNY", "INR", "PKR", "PHP", "BDT", "NPR", "LKR", "THB", "VND", "IDR", "MYR", "KRW", "JPY", "NGN", "KES", "GHS", "MXN", "BRL", "USD", "GBP", "EUR", "AUD", "CAD", "SGD"].includes(input.destinationCurrency)
      && input.sourceCurrency !== input.destinationCurrency
      && senderCorridor(input, { personalOnly: true })
      ? null : "PandaRemit published flat fees cover personal cross-border sends across its supported corridors.",
    fee: input => {
      const flat: Record<string, number> = { USD: 2.99, GBP: 1.99, EUR: 1.99, AUD: 3.99, SGD: 2.99, HKD: 20, CAD: 2.99, JPY: 500 };
      const f = flat[input.sourceCurrency] ?? 2.99;
      return { amount: f, currency: input.sourceCurrency, parts: [`${input.sourceCurrency} ${f} standard corridor transfer fee (FX spread additional; first transfer often free)`] };
    },
    partial: true,
    missing: ["PandaRemit's live exchange rate and corridor-specific promotional waiver."],
    notes: ["PandaRemit publishes low flat per-transfer fees across 40+ Asia-Pacific, Africa, Europe and Americas destinations. Illustrated at Railor's reference rate before PandaRemit's live FX spread."],
  },
  {
    slug: "afriex", product: "Afriex · Africa & global transfer", payMethods: ["local_bank", "transfer_service"], taxIncluded: null, receipt: null,
    name: "Afriex", sourceUrl: "https://www.afriex.com/", observedAt: "2026-11-30",
    appliesTo: input => ["USD", "GBP", "EUR", "CAD"].includes(input.sourceCurrency)
      && ["NGN", "KES", "GHS", "UGX", "XAF", "XOF", "ZAR", "EGP", "PKR", "INR", "BDT", "PHP", "MXN", "BRL"].includes(input.destinationCurrency)
      && senderCorridor(input, { personalOnly: true })
      ? null : "Afriex covers personal sends from the US, UK, Canada and Europe to Africa, South Asia and LatAm.",
    fee: input => {
      const flat = input.sourceCurrency === "GBP" || input.sourceCurrency === "EUR" ? 1 : 0;
      return {
        amount: flat,
        currency: input.sourceCurrency,
        parts: [flat > 0 ? `${input.sourceCurrency} 1.00 UK/EU flat transfer fee (FX spread additional)` : `${input.sourceCurrency} 0 bank transfer fee (FX spread additional)`],
      };
    },
    partial: true,
    missing: ["Afriex's live in-app exchange rate spread."],
    notes: ["Afriex publishes zero transfer fees on supported corridors to Nigeria, Kenya, Ghana, Pakistan, India, Philippines and more, with its margin in the exchange rate. Illustrated at Railor's reference rate."],
  },
  {
    slug: "nsave", product: "nsave · foreign currency receiving account", payMethods: ["local_bank"], taxIncluded: null, receipt: null,
    name: "nsave", sourceUrl: "https://www.nsave.com/pricing", observedAt: "2026-11-30",
    appliesTo: input => ["USD", "GBP", "EUR"].includes(input.sourceCurrency)
      && ["PKR", "NGN", "EGP", "TRY", "ARS", "BDT", "PHP", "KES", "GHS", "MAD", "INR", "BRL", "MXN", "COP"].includes(input.destinationCurrency)
      && input.context?.direction === "receive" && input.context.profile !== "personal"
      ? null : "nsave receiving accounts cover remote workers and freelancers in emerging markets receiving USD, GBP or EUR.",
    fee: input => ({ amount: round(input.amount * 0.01), currency: input.sourceCurrency, parts: ["1.00% Essential-plan conversion fee (0.50% on Pro; 0 incoming ACH/FPS/SEPA deposit fee)"] }),
    partial: true,
    missing: ["nsave's live local withdrawal rate and any outbound bank transfer fee."],
    notes: ["nsave provides USD, GBP and EUR accounts with free incoming local transfers for remote professionals in emerging markets. Confirm live conversion rate and withdrawal fee in the nsave app."],
  },
  {
    slug: "moneygram", product: "MoneyGram · online money transfer", payMethods: ["local_bank", "card", "transfer_service"], taxIncluded: null, receipt: null,
    name: "MoneyGram", sourceUrl: "https://www.moneygram.com/", observedAt: "2026-11-29",
    appliesTo: input => ["USD", "GBP", "EUR", "CAD", "AUD", "NZD", "AED", "SAR", "QAR", "KWD", "BHD", "OMR", "CHF", "SEK", "NOK", "DKK", "PLN", "CZK", "HUF", "RON", "SGD", "HKD", "JPY", "MYR", "ZAR", "TWD", "THB", "PHP", "TRY", "CNY", "VND", "EGP", "MAD", "KRW", "CLP", "NGN", "KES", "GHS"].includes(input.sourceCurrency)
      && input.sourceCurrency !== input.destinationCurrency
      && senderCorridor(input, { personalOnly: true })
      ? null : "MoneyGram baseline schedule covers personal online transfers across MoneyGram's major sending markets.",
    fee: input => {
      const flat: Record<string, number> = {
        USD: 1.99, GBP: 1.99, EUR: 1.99, CAD: 1.99, AUD: 2.99, NZD: 2.99, AED: 15, SAR: 15, QAR: 15,
        KWD: 1.5, BHD: 2, OMR: 2, CHF: 2.99, SEK: 29, NOK: 29, DKK: 19, PLN: 9.9, CZK: 49, HUF: 790,
        RON: 10, SGD: 3.99, HKD: 25, JPY: 500, MYR: 10, ZAR: 50,
        TWD: 150, THB: 150, PHP: 150, TRY: 100, CNY: 50, VND: 100000, EGP: 150, MAD: 50, KRW: 5000, CLP: 3000, NGN: 3000, KES: 300, GHS: 30,
      };
      const f = flat[input.sourceCurrency] ?? 1.99;
      return { amount: f, currency: input.sourceCurrency, parts: [`From ${input.sourceCurrency} ${f.toFixed(2)} online bank-funded transfer fee (FX spread additional)`] };
    },
    partial: true,
    missing: ["MoneyGram's live corridor exchange rate spread and exact payment-method fee."],
    notes: ["MoneyGram covers 200+ countries and territories. Online fees vary by funding rail and corridor plus an FX margin. Illustrated at Railor's reference rate."],
  },
  {
    slug: "lulu-exchange", product: "LuLu Money · GCC outbound transfer", payMethods: ["local_bank", "transfer_service"], taxIncluded: true, receipt: null,
    name: "LuLu Exchange", sourceUrl: "https://luluexchange.com/", observedAt: "2026-11-29",
    appliesTo: input => ["AED", "QAR", "KWD", "BHD", "OMR"].includes(input.sourceCurrency) && ["INR", "PKR", "PHP", "BDT", "NPR", "LKR", "EGP", "GBP", "EUR", "USD", "KES", "NGN"].includes(input.destinationCurrency)
      && senderCorridor(input, { countries: ["AE", "QA", "KW", "BH", "OM"], personalOnly: true })
      ? null : "LuLu Money covers personal GCC remittances sent from the UAE, Qatar, Kuwait, Bahrain and Oman.",
    fee: input => {
      const f: Record<string, number> = { AED: 15.75, QAR: 15, KWD: 1.25, BHD: 1.5, OMR: 1.5 };
      const amt = f[input.sourceCurrency] ?? 15;
      return { amount: amt, currency: input.sourceCurrency, parts: [`From ${input.sourceCurrency} ${amt.toFixed(2)} standard app bank transfer fee (FX spread additional)`] };
    },
    partial: true,
    missing: ["LuLu Money's live GCC exchange rate spread and any promotional zero-fee waiver."],
    notes: ["LuLu Exchange (LuLu Money app) is regulated across the UAE, Qatar, Kuwait, Bahrain and Oman and covers South Asia, Philippines, MENA and major global corridors. Illustrated at Railor's reference rate before LuLu's FX spread."],
  },
  {
    slug: "botim", product: "Botim Pay · UAE international transfer", payMethods: ["local_bank", "transfer_service"], taxIncluded: true, receipt: null,
    name: "Botim Pay", sourceUrl: "https://botim.me/", observedAt: "2026-11-29",
    appliesTo: input => input.sourceCurrency === "AED" && ["INR", "PKR", "PHP", "BDT", "EGP", "NPR", "LKR", "GBP", "EUR", "USD"].includes(input.destinationCurrency)
      && senderCorridor(input, { countries: ["AE"], personalOnly: true })
      ? null : "Botim Pay covers personal AED transfers sent from the UAE.",
    fee: () => ({ amount: 10.5, currency: "AED", parts: ["From AED 10 + 5% VAT standard bank transfer fee (select corridors zero-fee; FX spread additional)"] }),
    partial: true,
    missing: ["Botim Pay's live in-app AED exchange rate spread."],
    notes: ["Botim Pay (PayBy / Astra Tech, regulated by CBUAE) supports instant AED transfers to 150+ countries including India, Pakistan, Philippines and Egypt. Illustrated at Railor's reference rate."],
  },
  {
    slug: "global66", product: "Global66 · LatAm & global transfer", payMethods: ["local_bank", "transfer_service"], taxIncluded: null, receipt: null,
    name: "Global66", sourceUrl: "https://www.global66.com/", observedAt: "2026-11-29",
    appliesTo: input => ["USD", "EUR", "CLP", "COP", "MXN", "PEN", "BRL", "ARS"].includes(input.sourceCurrency)
      && input.sourceCurrency !== input.destinationCurrency
      && senderCorridor(input, { countries: ["CL", "CO", "MX", "PE", "BR", "AR", "EC", "US", "ES"] })
      ? null : "Global66 covers transfers from Chile, Colombia, Mexico, Peru, Brazil, Argentina, Ecuador, US and Spain.",
    fee: input => ({ amount: round(input.amount * 0.008), currency: input.sourceCurrency, parts: ["Indicative ~0.80% Global66 cross-border FX/transfer margin (varies by corridor)"] }),
    partial: true,
    missing: ["Global66's exact corridor quote, local taxes and receiving rail fee."],
    notes: ["Global66 supports personal and business transfers to 70+ countries from Latin America, the US and Spain. Confirm the exact quote in Global66."],
  },
  {
    slug: "remessa-online", product: "Remessa Online · Brazil cross-border FX", payMethods: ["local_bank"], taxIncluded: null, receipt: null,
    name: "Remessa Online", sourceUrl: "https://www.remessaonline.com.br/custos", observedAt: "2026-11-29",
    appliesTo: input => (input.sourceCurrency === "BRL" || input.destinationCurrency === "BRL")
      && ["USD", "EUR", "GBP", "CAD", "AUD", "CHF", "JPY", "BRL"].includes(input.sourceCurrency)
      && ["USD", "EUR", "GBP", "CAD", "AUD", "CHF", "JPY", "BRL"].includes(input.destinationCurrency)
      && input.sourceCurrency !== input.destinationCurrency
      && (input.context?.country === "BR" || input.destinationCountry === "BR")
      ? null : "Remessa Online covers Brazilian personal and PJ transfers involving BRL.",
    fee: input => ({ amount: round(input.amount * 0.011), currency: input.sourceCurrency, parts: ["Indicative 1.10% administrative FX spread (0.80%–1.30% tiered by volume)"] }),
    partial: true,
    missing: ["Applicable Brazilian IOF (0.38%–1.1% personal; 0% PJ service exports) and external bank wire fee below BRL 2,450."],
    notes: ["Remessa Online converts at the commercial exchange rate plus a volume-tiered 0.80%–1.30% administrative spread. Illustrated at Railor's reference rate."],
  },
  // --- Global B2B / Corporate FX & Modern Treasury ---
  {
    slug: "brex", product: "Brex · US business international wire", payMethods: ["local_bank", "wire"], side: "payer", taxIncluded: null, receipt: null,
    name: "Brex", sourceUrl: "https://www.brex.com/pricing", observedAt: "2026-11-29",
    appliesTo: input => input.sourceCurrency === "USD" && input.destinationCurrency !== "USD"
      && input.context?.profile !== "personal" && senderCorridor(input, { countries: ["US"] })
      ? null : "Brex international transfers cover US-registered businesses sending USD abroad.",
    fee: input => ({ amount: round(input.amount * 0.006), currency: "USD", parts: ["USD 0 international wire fee; indicative ~0.60% FX spread"] }),
    partial: true,
    missing: ["Brex's live quoted FX rate and any recipient intermediary SWIFT deductions."],
    notes: ["Brex Business Accounts publish $0 outgoing international wire fees across 60+ currencies with FX conversion spread disclosed at send. Illustrated at Railor's reference rate."],
  },
  {
    slug: "ramp", product: "Ramp · US business global bill pay", payMethods: ["local_bank", "wire"], side: "payer", taxIncluded: null, receipt: null,
    name: "Ramp", sourceUrl: "https://ramp.com/bill-pay", observedAt: "2026-11-29",
    appliesTo: input => input.sourceCurrency === "USD" && input.destinationCurrency !== "USD"
      && input.context?.profile !== "personal" && senderCorridor(input, { countries: ["US"] })
      ? null : "Ramp Bill Pay covers US businesses paying international vendors.",
    fee: input => ({ amount: round(input.amount * 0.005), currency: "USD", parts: ["USD 0 local-currency vendor wire fee; indicative ~0.50%–0.90% FX markup"] }),
    partial: true,
    missing: ["Ramp's live FX conversion quote and USD-denominated SWIFT fee (USD 20 where applicable)."],
    notes: ["Ramp Bill Pay supports local-currency vendor payments in 40+ currencies across 185+ countries with $0 wire fees on non-USD payouts. Illustrated at Railor's reference rate."],
  },
  {
    slug: "rho", product: "Rho · US business international FX wire", payMethods: ["local_bank", "wire"], side: "payer", taxIncluded: null, receipt: null,
    name: "Rho", sourceUrl: "https://www.rho.co/pricing", observedAt: "2026-11-29",
    appliesTo: input => input.sourceCurrency === "USD" && input.destinationCurrency !== "USD"
      && input.context?.profile !== "personal" && senderCorridor(input, { countries: ["US"] })
      ? null : "Rho international wires cover US-registered companies.",
    fee: input => ({ amount: round(input.amount * 0.01), currency: "USD", parts: ["USD 0 international wire fee; 1.00% published FX conversion fee"] }),
    partial: true,
    missing: ["Rho's live spot rate and any intermediary bank charges."],
    notes: ["Rho publishes $0 international wire fees and a 1.00% FX fee on non-USD wires for US businesses. Illustrated at Railor's reference rate."],
  },
  {
    slug: "corpay", product: "Corpay · global corporate FX", payMethods: ["local_bank", "wire"], taxIncluded: null, receipt: null,
    name: "Corpay", sourceUrl: "https://www.corpay.com/cross-border", observedAt: "2026-11-29",
    appliesTo: input => ["USD", "GBP", "EUR", "CAD", "AUD", "NZD", "SGD", "HKD", "CHF", "JPY", "SEK", "NOK", "DKK", "PLN", "AED", "SAR", "ZAR", "MXN", "BRL"].includes(input.sourceCurrency)
      && input.sourceCurrency !== input.destinationCurrency
      && input.context && input.context.profile !== "personal"
      && (input.context.direction === "send" || (input.context.direction === "receive" && input.destinationCurrency !== "INR"))
      ? null : "Corpay Cross-Border covers commercial FX payouts across 145+ currencies.",
    fee: input => ({ amount: 0, currency: input.sourceCurrency, parts: ["0 platform wire fee on standard corporate tiers (bespoke FX spread applies)"] }),
    partial: true,
    missing: ["Corpay's negotiated corporate FX spread and any non-local SWIFT fee."],
    notes: ["Corpay Cross-Border processes corporate FX across 145+ currencies and 200+ countries. Confirm your account's live FX quote and settlement rail in Corpay."],
  },
  {
    slug: "convera", product: "Convera · global B2B cross-border FX", payMethods: ["local_bank", "wire"], taxIncluded: null, receipt: null,
    name: "Convera", sourceUrl: "https://convera.com/", observedAt: "2026-11-29",
    appliesTo: input => ["USD", "GBP", "EUR", "CAD", "AUD", "NZD", "SGD", "HKD", "CHF", "JPY", "PLN", "CZK", "HUF", "SEK", "NOK", "DKK", "AED", "ZAR"].includes(input.sourceCurrency)
      && input.sourceCurrency !== input.destinationCurrency
      && input.context && input.context.profile !== "personal"
      && (input.context.direction === "send" || (input.context.direction === "receive" && input.destinationCurrency !== "INR"))
      ? null : "Convera covers global B2B cross-border payments across 140+ currencies.",
    fee: input => ({ amount: 0, currency: input.sourceCurrency, parts: ["0 online local-rail transfer fee on eligible B2B tiers (FX spread applies)"] }),
    partial: true,
    missing: ["Convera's live quoted corporate FX spread and any SWIFT wire fee."],
    notes: ["Convera (formerly Western Union Business Solutions) supports B2B payouts in 140+ currencies across 200+ countries and territories. Confirm your contracted FX spread in Convera."],
  },
  {
    slug: "ebury", product: "Ebury · international business FX", payMethods: ["local_bank", "wire"], taxIncluded: null, receipt: null,
    name: "Ebury", sourceUrl: "https://ebury.com/", observedAt: "2026-11-29",
    appliesTo: input => ["GBP", "EUR", "USD", "CAD", "AUD", "CHF", "PLN", "SEK", "NOK", "DKK", "CZK", "HUF", "RON", "AED", "HKD", "SGD", "BRL", "MXN", "CLP", "ZAR"].includes(input.sourceCurrency)
      && input.sourceCurrency !== input.destinationCurrency
      && input.context && input.context.profile !== "personal"
      && (input.context.direction === "send" || (input.context.direction === "receive" && input.destinationCurrency !== "INR"))
      ? null : "Ebury covers corporate FX and emerging-market business payouts across 130+ currencies.",
    fee: input => ({ amount: 0, currency: input.sourceCurrency, parts: ["0 standard online local payout fee (negotiated B2B FX spread applies)"] }),
    partial: true,
    missing: ["Ebury's live dealing-desk FX spread and any priority SWIFT wire fee."],
    notes: ["Ebury (backed by Banco Santander) specialises in B2B FX and emerging-market settlements across 130+ currencies. Confirm your live FX quote in Ebury."],
  },
  {
    slug: "ibanfirst", product: "iBanFirst · European B2B FX", payMethods: ["local_bank", "wire"], taxIncluded: null, receipt: null,
    name: "iBanFirst", sourceUrl: "https://www.ibanfirst.com/pricing", observedAt: "2026-11-29",
    appliesTo: input => ["EUR", "GBP", "USD", "CHF", "PLN", "RON", "HUF", "CZK", "SEK", "NOK", "DKK"].includes(input.sourceCurrency)
      && input.sourceCurrency !== input.destinationCurrency
      && input.context && input.context.profile !== "personal"
      && (input.context.direction === "send" || (input.context.direction === "receive" && input.destinationCurrency !== "INR"))
      && ["GB", "DE", "FR", "ES", "IT", "NL", "BE", "IE", "PT", "AT", "FI", "PL", "RO", "HU", "CZ", "BG", "CH", "SE", "NO", "DK"].includes(input.context.country)
      ? null : "iBanFirst covers European and UK businesses sending multi-currency FX payments.",
    fee: input => ({ amount: round(input.amount * 0.004), currency: input.sourceCurrency, parts: ["Indicative ~0.40% B2B FX spread (EUR 0 SEPA / EUR 10–15 non-SEPA wire)"] }),
    partial: true,
    missing: ["iBanFirst's live contracted FX spread and exact SWIFT wire charge."],
    notes: ["iBanFirst serves European SMEs with multi-currency IBANs and real-time FX tracking across 25+ currencies. Illustrated at Railor's reference rate."],
  },
  {
    slug: "sunrate", product: "Sunrate · APAC & global B2B FX", payMethods: ["local_bank"], taxIncluded: null, receipt: null,
    name: "Sunrate", sourceUrl: "https://www.sunrate.com/", observedAt: "2026-11-29",
    appliesTo: input => ["SGD", "HKD", "USD", "GBP", "EUR", "AUD", "JPY", "CNY", "MYR", "IDR", "THB", "AED"].includes(input.sourceCurrency)
      && input.sourceCurrency !== input.destinationCurrency
      && input.context && input.context.profile !== "personal"
      && (input.context.direction === "send" || (input.context.direction === "receive" && input.destinationCurrency !== "INR"))
      ? null : "Sunrate covers global B2B FX payouts across 130+ currencies and 190+ countries.",
    fee: input => ({ amount: round(input.amount * 0.004), currency: input.sourceCurrency, parts: ["Indicative ~0.40% B2B FX markup (local rail fees vary by corridor)"] }),
    partial: true,
    missing: ["Sunrate's live FX quote and exact local/SWIFT payout fee."],
    notes: ["Sunrate provides global business accounts and local-rail payouts in 130+ currencies across APAC, UK, Europe and MENA. Illustrated at Railor's reference rate."],
  },
  {
    slug: "wallex", product: "Wallex · APAC business FX", payMethods: ["local_bank"], taxIncluded: null, receipt: null,
    name: "Wallex", sourceUrl: "https://www.wallex.asia/pricing", observedAt: "2026-11-29",
    appliesTo: input => ["SGD", "HKD", "IDR", "USD", "GBP", "EUR", "AUD", "JPY", "MYR", "THB"].includes(input.sourceCurrency)
      && input.sourceCurrency !== input.destinationCurrency
      && input.context && input.context.profile !== "personal" && ["SG", "HK", "ID"].includes(input.context.country)
      && (input.context.direction === "send" || (input.context.direction === "receive" && input.destinationCurrency !== "INR"))
      ? null : "Wallex covers Singapore, Hong Kong and Indonesian businesses sending international FX.",
    fee: input => {
      const feeByCcy: Record<string, number> = {
        SGD: 10, HKD: 60, IDR: 150_000, USD: 10, GBP: 8, EUR: 10, AUD: 15, JPY: 1_500, MYR: 45, THB: 350,
      };
      const amount = feeByCcy[input.sourceCurrency] ?? 10;
      return { amount, currency: input.sourceCurrency, parts: [`${input.sourceCurrency} ${amount.toLocaleString("en-US")} standard local-rail fee (FX spread additional)`] };
    },
    partial: true,
    missing: ["Wallex's live FX rate spread and SWIFT wire fee where local rails do not apply."],
    notes: ["Wallex (MAS/MSO/BI licensed) supports B2B FX payouts across 46+ currencies from Singapore, Hong Kong and Indonesia. Illustrated at Railor's reference rate."],
  },
  {
    slug: "lianlian-global", product: "LianLian Global · cross-border business payout", payMethods: ["local_bank"], taxIncluded: null, receipt: null,
    name: "LianLian Global", sourceUrl: "https://www.lianlianglobal.com/", observedAt: "2026-11-29",
    appliesTo: input => ["USD", "GBP", "EUR", "SGD", "HKD", "AUD", "CAD", "JPY", "AED", "MXN", "PLN", "THB"].includes(input.sourceCurrency)
      && input.sourceCurrency !== input.destinationCurrency
      && input.context && input.context.profile !== "personal" && input.context.direction === "send"
      ? null : "LianLian Global covers cross-border e-commerce and B2B FX payouts.",
    fee: input => ({ amount: round(input.amount * 0.007), currency: input.sourceCurrency, parts: ["Up to 0.70% standard cross-border conversion/withdrawal fee (volume tiers lower)"] }),
    partial: true,
    missing: ["LianLian Global's live FX quote and corridor payout fee."],
    notes: ["LianLian Global holds 65+ payment licences globally and supports cross-border B2B/marketplace payouts across 100+ countries. Illustrated at Railor's reference rate."],
  },
  {
    slug: "starling", product: "Starling Bank · UK international transfer", payMethods: ["local_bank"], taxIncluded: null, receipt: null,
    name: "Starling Bank", sourceUrl: "https://www.starlingbank.com/send-money-abroad/", observedAt: "2026-11-29",
    appliesTo: input => input.sourceCurrency === "GBP" && input.destinationCurrency !== "GBP"
      && input.context?.country === "GB" && input.context.direction === "send"
      ? null : "Starling Bank international payments cover UK personal and business GBP accounts.",
    fee: input => ({ amount: round(0.3 + input.amount * 0.004), currency: "GBP", parts: ["0.40% published FX conversion fee + GBP 0.30 local delivery fee (GBP 5.50 SWIFT)"] }),
    partial: true,
    missing: ["Starling's live partner spot rate and whether the destination uses local rail (GBP 0.30) or SWIFT (GBP 5.50)."],
    notes: ["Starling Bank publishes a 0.40% conversion fee plus GBP 0.30 for local-network transfers (or GBP 5.50 for SWIFT) to 35+ countries. Illustrated at Railor's reference rate."],
  },
  {
    slug: "tide", product: "Tide · UK business international transfer", payMethods: ["local_bank"], taxIncluded: null, receipt: null,
    name: "Tide", sourceUrl: "https://www.tide.co/features/international-payments/", observedAt: "2026-11-29",
    appliesTo: input => input.sourceCurrency === "GBP" && input.destinationCurrency !== "GBP"
      && input.context && input.context.profile !== "personal" && input.context.country === "GB" && input.context.direction === "send"
      ? null : "Tide international payments cover UK small-business GBP accounts.",
    fee: input => ({ amount: round(input.amount * 0.006), currency: "GBP", parts: ["Indicative ~0.60% FX margin on UK business international transfers (plan fees vary)"] }),
    partial: true,
    missing: ["Tide's live FX quote and exact per-transfer plan fee."],
    notes: ["Tide supports international GBP payouts to 150+ countries for UK SMEs. Confirm live rate and Tide plan fee before sending."],
  },
  {
    slug: "paysera", product: "Paysera · European multi-currency transfer", payMethods: ["local_bank"], taxIncluded: null, receipt: null,
    name: "Paysera", sourceUrl: "https://www.paysera.com/v2/en-GB/fees/transfer-fees", observedAt: "2026-11-29",
    appliesTo: input => ["EUR", "GBP", "PLN", "RON", "BGN", "CZK", "HUF", "SEK", "NOK", "DKK", "CHF", "USD"].includes(input.sourceCurrency)
      && input.sourceCurrency !== input.destinationCurrency
      && input.context?.direction === "send"
      && ["LT", "LV", "EE", "DE", "FR", "ES", "IT", "NL", "BE", "IE", "PT", "AT", "FI", "PL", "RO", "BG", "CZ", "HU", "SK", "SI", "GR", "CY", "GB", "SE", "NO", "DK", "CH"].includes(input.context.country)
      ? null : "Paysera covers European and UK personal and business international transfers.",
    fee: input => {
      const feeByCcy: Record<string, number> = {
        EUR: 7, GBP: 6, PLN: 30, RON: 35, BGN: 14, CZK: 175, HUF: 2_800, SEK: 80, NOK: 80, DKK: 52, CHF: 7, USD: 7.5,
      };
      const amount = feeByCcy[input.sourceCurrency] ?? 7;
      return { amount, currency: input.sourceCurrency, parts: [`EUR 0 SEPA / from ${input.sourceCurrency} ${amount} (~EUR 7 eq.) standard international transfer (FX spread additional)`] };
    },
    partial: true,
    missing: ["Paysera's live FX conversion rate and exact target-country rail fee."],
    notes: ["Paysera supports 30+ currencies across Europe, Baltics and CEE with free/low-cost SEPA and competitive SWIFT/local payouts. Illustrated at Railor's reference rate."],
  },
  {
    slug: "profee", product: "Profee · European instant transfer", payMethods: ["card", "local_bank", "transfer_service"], taxIncluded: null, receipt: null,
    name: "Profee", sourceUrl: "https://www.profee.com/", observedAt: "2026-11-29",
    appliesTo: input => ["EUR", "GBP", "PLN", "CZK", "HUF", "RON", "SEK", "NOK", "DKK", "CHF", "BGN"].includes(input.sourceCurrency)
      && input.sourceCurrency !== input.destinationCurrency
      && senderCorridor(input, { countries: ["GB", "DE", "FR", "ES", "IT", "NL", "BE", "IE", "PT", "AT", "FI", "PL", "RO", "BG", "CZ", "HU", "SK", "SI", "LT", "LV", "EE", "GR", "CY", "SE", "NO", "DK", "CH"], personalOnly: true })
      ? null : "Profee covers personal instant transfers from EEA, UK and Switzerland to 65+ countries.",
    fee: input => ({
      amount: input.sourceCurrency === "EUR" || input.sourceCurrency === "GBP" ? 1 : 0,
      currency: input.sourceCurrency,
      parts: [input.sourceCurrency === "EUR" || input.sourceCurrency === "GBP"
        ? `From ${input.sourceCurrency} 1 published card/bank transfer fee (FX rate additional)`
        : `${input.sourceCurrency} 0 upfront published transfer fee (FX rate additional)`],
    }),
    partial: true,
    missing: ["Profee's live corridor exchange rate and promotional zero-fee eligibility."],
    notes: ["Profee is a CySEC/EMI-regulated European money transfer service sending from 30+ European countries to 65+ destinations across Asia, LatAm, Africa and CIS. Illustrated at Railor's reference rate."],
  },
  // --- GCC / MENA Specialists (Saudi Arabia, Qatar, Kuwait, Bahrain, Oman, UAE) ---
  {
    slug: "urpay", product: "urpay · Saudi international remittance", payMethods: ["local_bank", "transfer_service"], taxIncluded: true, receipt: null,
    name: "urpay", sourceUrl: "https://urpay.com.sa/", observedAt: "2026-11-29",
    appliesTo: input => input.sourceCurrency === "SAR" && ["INR", "PKR", "PHP", "EGP", "BDT", "NPR", "LKR", "IDR", "KES", "UGX", "NGN", "GBP", "EUR", "USD", "JOD", "MAD"].includes(input.destinationCurrency)
      && senderCorridor(input, { countries: ["SA"], personalOnly: true })
      ? null : "urpay covers personal SAR remittances from Saudi Arabia.",
    fee: () => ({ amount: 11.5, currency: "SAR", parts: ["From SAR 10 + 15% VAT standard MoneyGram/bank transfer fee (promotional zero-fee corridors vary)"] }),
    partial: true,
    missing: ["urpay's live SAR exchange rate spread."],
    notes: ["urpay (Al Rajhi Bank digital wallet, SAMA-regulated) provides instant international transfers from Saudi Arabia to South Asia, Egypt, Philippines, Africa and Europe. Illustrated at Railor's reference rate."],
  },
  {
    slug: "enjaz", product: "Enjaz Instant · Albilad app", payMethods: ["local_bank", "transfer_service"], side: "payer", taxIncluded: true, receipt: null,
    name: "Enjaz", sourceUrl: ENJAZ_PK, observedAt: "2026-12-25",
    appliesTo: input => enjazBankFee(input) ? null : "This published app waiver is for Enjaz Instant to Pakistan.",
    fee: enjazBankFee, partial: true, feeOnly: true,
    missing: ["The Albilad app’s exchange rate and any receiving bank charges."],
    notes: ["The fee waiver is specific to this product. The general Enjaz Easy tariff varies by country and method."],
  },
  {
    slug: "ooredoo-money", product: "Ooredoo Money · Qatar remittance", payMethods: ["local_bank", "transfer_service"], taxIncluded: null, receipt: null,
    name: "Ooredoo Money", sourceUrl: "https://www.ooredoo.qa/web/en/ooredoo-money/", observedAt: "2026-11-29",
    appliesTo: input => input.sourceCurrency === "QAR" && ["INR", "PKR", "PHP", "BDT", "NPR", "LKR", "EGP", "IDR", "KES", "NGN", "GBP", "EUR", "USD"].includes(input.destinationCurrency)
      && senderCorridor(input, { countries: ["QA"], personalOnly: true })
      ? null : "Ooredoo Money covers personal QAR remittances from Qatar.",
    fee: () => ({ amount: 15, currency: "QAR", parts: ["From QAR 15 standard international bank transfer fee (FX spread additional)"] }),
    partial: true,
    missing: ["Ooredoo Money's live QAR exchange rate spread."],
    notes: ["Ooredoo Money (Qatar Central Bank regulated) sends QAR to 200+ countries via direct bank deposit and MoneyGram. Illustrated at Railor's reference rate."],
  },
  {
    slug: "al-fardan-exchange", product: "Al Fardan Exchange · UAE / Qatar remittance", payMethods: ["local_bank", "transfer_service"], taxIncluded: true, receipt: null,
    name: "Al Fardan Exchange", sourceUrl: "https://alfardanexchange.com/", observedAt: "2026-11-29",
    appliesTo: input => ["AED", "QAR"].includes(input.sourceCurrency) && ["INR", "PKR", "PHP", "BDT", "NPR", "LKR", "EGP", "GBP", "EUR", "USD", "KES", "NGN", "JOD", "MAD"].includes(input.destinationCurrency)
      && senderCorridor(input, { countries: ["AE", "QA"] })
      ? null : "Al Fardan Exchange covers AED and QAR remittances sent from the UAE and Qatar.",
    fee: input => ({ amount: input.sourceCurrency === "AED" ? 15.75 : 15, currency: input.sourceCurrency, parts: [input.sourceCurrency === "AED" ? "AED 15 + 5% VAT AlfaPay app standard transfer fee (FX spread additional)" : "QAR 15 standard online transfer fee (FX spread additional)"] }),
    partial: true,
    missing: ["Al Fardan Exchange's live exchange rate spread."],
    notes: ["Al Fardan Exchange operates regulated remittance services in the UAE (CBUAE) and Qatar (QCB) across South Asia, MENA, Philippines and Europe. Illustrated at Railor's reference rate."],
  },
  {
    slug: "bfc-pay", product: "BFC Pay · Bahrain / Kuwait remittance", payMethods: ["local_bank", "transfer_service"], taxIncluded: null, receipt: null,
    name: "BFC Pay", sourceUrl: "https://www.bfc.com.bh/", observedAt: "2026-11-29",
    appliesTo: input => ["BHD", "KWD"].includes(input.sourceCurrency) && ["INR", "PKR", "PHP", "BDT", "NPR", "LKR", "EGP", "GBP", "EUR", "USD"].includes(input.destinationCurrency)
      && senderCorridor(input, { countries: ["BH", "KW"] })
      ? null : "BFC Payments covers BHD/KWD remittances from Bahrain and Kuwait.",
    fee: input => ({ amount: input.sourceCurrency === "BHD" ? 1.5 : 1.25, currency: input.sourceCurrency, parts: [`From ${input.sourceCurrency} ${input.sourceCurrency === "BHD" ? "1.50" : "1.25"} online bank transfer fee (FX spread additional)`] }),
    partial: true,
    missing: ["BFC's live Gulf corridor exchange rate spread."],
    notes: ["BFC Group (Bahrain Financing Company / BEC Kuwait) operates regulated remittances across South Asia, Philippines, Egypt and Europe. Illustrated at Railor's reference rate."],
  },
  // --- East Asia & SE Asia Specialists (Japan, South Korea, Malaysia, Singapore, HK) ---
  {
    slug: "sentbe", product: "SentBe · Korea / Singapore remittance", payMethods: ["local_bank", "transfer_service"], taxIncluded: null, receipt: null,
    name: "SentBe", sourceUrl: "https://www.sentbe.com/en", observedAt: "2026-11-29",
    appliesTo: input => ["KRW", "SGD"].includes(input.sourceCurrency) && input.sourceCurrency !== input.destinationCurrency
      && senderCorridor(input, { countries: ["KR", "SG"] })
      ? null : "SentBe covers personal and business transfers from South Korea (KRW) and Singapore (SGD) to 50+ countries.",
    fee: input => ({ amount: input.sourceCurrency === "KRW" ? 5_000 : 3, currency: input.sourceCurrency, parts: [input.sourceCurrency === "KRW" ? "KRW 5,000 standard transfer fee (KRW 2,500 economy; FX spread additional)" : "SGD 3.00 standard transfer fee (FX spread additional)"] }),
    partial: true,
    missing: ["SentBe's live KRW/SGD exchange rate spread."],
    notes: ["SentBe is licensed in South Korea (MOEF) and Singapore (MAS), supporting fast bank and wallet payouts to 50+ countries across APAC, Americas and Europe. Illustrated at Railor's reference rate."],
  },
  {
    slug: "gme-remit", product: "GME Remittance · South Korea transfer", payMethods: ["local_bank", "transfer_service"], taxIncluded: null, receipt: null,
    name: "GME Remittance", sourceUrl: "https://www.gmeremit.com/", observedAt: "2026-11-29",
    appliesTo: input => input.sourceCurrency === "KRW" && input.destinationCurrency !== "KRW"
      && senderCorridor(input, { countries: ["KR"], personalOnly: true })
      ? null : "GME Remittance covers personal KRW transfers from South Korea to 200+ countries.",
    fee: () => ({ amount: 5_000, currency: "KRW", parts: ["From KRW 5,000 standard bank transfer fee (FX spread additional)"] }),
    partial: true,
    missing: ["GME Remittance's live KRW exchange rate spread."],
    notes: ["Global Money Express (GME) is a MOEF-licensed Korean remittance specialist serving 200+ countries across South Asia, SE Asia, CIS, Africa and Americas. Illustrated at Railor's reference rate."],
  },
  {
    slug: "sbi-remit", product: "SBI Remit · Bank deposit", payMethods: ["local_bank", "transfer_service"],
    side: "payer", taxIncluded: null, receipt: null, name: "SBI Remit", sourceUrl: SBI_REMIT_FEES, observedAt: "2026-12-25",
    appliesTo: input => sbiRemitBankFee(input) ? null : "The bank fee requires a supported local-currency payout from a Japanese account.",
    fee: sbiRemitBankFee, partial: true, feeOnly: true,
    missing: ["Exchange rate for the selected bank deposit and any funding or receiving bank charges."],
    notes: ["The price covers SBI Remit’s online bank-deposit fee. Destination and account limits apply. A company must fund the transfer in its own name."],
  },
  {
    slug: "smiles-remit", product: "Smiles Mobile Remittance · Japan / Canada / SG", payMethods: ["local_bank", "transfer_service"], taxIncluded: null, receipt: null,
    name: "Smiles Remittance", sourceUrl: "https://www.smileswallet.com/", observedAt: "2026-11-29",
    appliesTo: input => ["JPY", "CAD", "SGD"].includes(input.sourceCurrency)
      && ["PHP", "VND", "IDR", "NPR", "INR", "PKR", "BDT", "LKR", "THB", "MYR", "CNY", "BRL", "PEN", "USD"].includes(input.destinationCurrency)
      && senderCorridor(input, { countries: ["JP", "CA", "SG"], personalOnly: true })
      ? null : "Smiles Mobile Remittance covers personal transfers from Japan, Canada and Singapore.",
    fee: input => ({ amount: input.sourceCurrency === "JPY" ? 800 : input.sourceCurrency === "CAD" ? 3.99 : 4, currency: input.sourceCurrency, parts: [`From ${input.sourceCurrency} ${input.sourceCurrency === "JPY" ? "800" : "3.99–4.00"} app transfer fee (FX spread additional)`] }),
    partial: true,
    missing: ["Smiles's live in-app exchange rate spread."],
    notes: ["Smiles Mobile Remittance (Digital Wallet Corp, licensed in Japan, Canada and Singapore) supports instant payouts to Philippines, Vietnam, Indonesia, Nepal, India, Pakistan and more. Illustrated at Railor's reference rate."],
  },
  {
    slug: "bigpay", product: "BigPay · Malaysia / Singapore transfer", payMethods: ["local_bank", "transfer_service"], taxIncluded: null, receipt: null,
    name: "BigPay", sourceUrl: "https://www.bigpayme.com/", observedAt: "2026-11-29",
    appliesTo: input => ["MYR", "SGD"].includes(input.sourceCurrency)
      && ["INR", "IDR", "PHP", "BDT", "NPR", "PKR", "VND", "THB", "CNY", "SGD", "MYR", "GBP", "EUR", "AUD", "USD"].includes(input.destinationCurrency)
      && input.sourceCurrency !== input.destinationCurrency
      && senderCorridor(input, { countries: ["MY", "SG"], personalOnly: true })
      ? null : "BigPay covers personal MYR and SGD international transfers from Malaysia and Singapore.",
    fee: input => ({ amount: input.sourceCurrency === "MYR" ? 5 : 3, currency: input.sourceCurrency, parts: [`From ${input.sourceCurrency} ${input.sourceCurrency === "MYR" ? "5.00" : "3.00"} corridor transfer fee (FX spread additional)`] }),
    partial: true,
    missing: ["BigPay's live in-app exchange rate spread."],
    notes: ["BigPay (Capital A / AirAsia fintech, licensed by BNM and MAS) sends from Malaysia and Singapore to 50+ countries. Illustrated at Railor's reference rate."],
  },
  {
    slug: "merchantrade", product: "Merchantrade Money · Malaysia remittance", payMethods: ["local_bank", "transfer_service"], taxIncluded: null, receipt: null,
    name: "Merchantrade", sourceUrl: "https://www.merchantrademoney.com/", observedAt: "2026-11-29",
    appliesTo: input => input.sourceCurrency === "MYR"
      && ["INR", "IDR", "PHP", "BDT", "NPR", "PKR", "LKR", "VND", "THB", "CNY", "SGD", "GBP", "EUR", "AUD", "USD"].includes(input.destinationCurrency)
      && senderCorridor(input, { countries: ["MY"] })
      ? null : "Merchantrade Money covers MYR outbound remittances from Malaysia.",
    fee: () => ({ amount: 8, currency: "MYR", parts: ["From MYR 8.00 standard eRemit bank transfer fee (FX spread additional)"] }),
    partial: true,
    missing: ["Merchantrade's live MYR exchange rate spread."],
    notes: ["Merchantrade Asia (licensed by Bank Negara Malaysia) operates eRemit and Merchantrade Money across Asia, UK, Europe and Australia. Illustrated at Railor's reference rate."],
  },
  {
    slug: "wirebarley", product: "WireBarley · APAC & global transfer", payMethods: ["local_bank", "transfer_service"], taxIncluded: null, receipt: null,
    name: "WireBarley", sourceUrl: "https://www.wirebarley.com/", observedAt: "2026-11-29",
    appliesTo: input => ["KRW", "AUD", "NZD", "USD", "CAD", "GBP", "HKD"].includes(input.sourceCurrency)
      && ["KRW", "INR", "PKR", "PHP", "VND", "IDR", "THB", "MYR", "CNY", "JPY", "SGD", "HKD", "AUD", "NZD", "USD", "CAD", "GBP", "EUR", "NPR", "BDT", "LKR"].includes(input.destinationCurrency)
      && input.sourceCurrency !== input.destinationCurrency
      && senderCorridor(input, { countries: ["KR", "AU", "NZ", "US", "CA", "GB", "HK"] })
      ? null : "WireBarley covers transfers from South Korea, Australia, New Zealand, US, Canada, UK and Hong Kong.",
    fee: input => {
      const f: Record<string, number> = { KRW: 5000, AUD: 3.99, NZD: 3.99, USD: 2.99, CAD: 2.99, GBP: 1.99, HKD: 25 };
      const amt = f[input.sourceCurrency] ?? 2.99;
      return { amount: amt, currency: input.sourceCurrency, parts: [`${input.sourceCurrency} ${amt} standard transfer fee (often waived above threshold; FX spread additional)`] };
    },
    partial: true,
    missing: ["WireBarley's live corridor exchange rate spread."],
    notes: ["WireBarley operates regulated online transfers across 45+ APAC, North American and European corridors. Illustrated at Railor's reference rate."],
  },
  // --- LatAm & Africa Specialists ---
  {
    slug: "arq", product: "DolarApp (ARQ) · LatAm USD account", payMethods: ["local_bank", "transfer_service"], side: input => (input.context?.direction === "receive" ? "recipient" : "payer"), taxIncluded: null, receipt: null,
    name: "DolarApp (ARQ)", sourceUrl: "https://www.dolarapp.com/", observedAt: "2026-11-29",
    appliesTo: input => (input.sourceCurrency === "USD" && ["MXN", "COP", "ARS", "BRL"].includes(input.destinationCurrency) && input.context?.direction === "receive" && ["MX", "CO", "AR", "BR"].includes(input.context.country))
      || (["MXN", "COP", "BRL"].includes(input.sourceCurrency) && input.destinationCurrency === "USD" && input.context?.direction === "send" && ["MX", "CO", "BR"].includes(input.context.country))
      ? null : "DolarApp (ARQ) covers USD receiving and cross-border USD transfers in Mexico, Colombia, Argentina and Brazil.",
    fee: input => ({ amount: input.sourceCurrency === "USD" ? 3 : round(input.amount * 0.005), currency: input.sourceCurrency, parts: [input.sourceCurrency === "USD" ? "USD 3 flat US ACH receive fee (0% published FX markup on USDc conversion)" : "Indicative ~0.50% conversion/send spread"] }),
    partial: true,
    missing: ["DolarApp's live local withdrawal rate and any local transfer taxes."],
    notes: ["DolarApp (ARQ) offers US routing numbers for Latin American residents with a flat USD 3 incoming ACH fee and near-mid-market FX. Illustrated at Railor's reference rate."],
  },
  {
    slug: "nomad", product: "Nomad · Brazil BRL/USD account", payMethods: ["local_bank"], taxIncluded: false, receipt: null,
    name: "Nomad", sourceUrl: "https://www.nomadglobal.com/", observedAt: "2026-11-29",
    appliesTo: input => ((input.sourceCurrency === "BRL" && input.destinationCurrency === "USD") || (input.sourceCurrency === "USD" && input.destinationCurrency === "BRL"))
      && input.context?.country === "BR"
      ? null : "Nomad covers Brazilian individuals converting between BRL and USD.",
    fee: input => ({ amount: round(input.amount * 0.02), currency: input.sourceCurrency, parts: ["Up to 2.00% operational FX spread (1.00%–2.00% by loyalty tier) + applicable IOF"] }),
    partial: true,
    missing: ["Applicable Brazilian IOF (1.1% remittance to own USD account / 0.38% return to BRL) and Nomad's live commercial dollar rate."],
    notes: ["Nomad Global converts BRL↔USD at the commercial dollar rate plus a 1%–2% spread depending on Nomad Pass tier, plus Brazilian IOF. Illustrated at Railor's reference rate."],
  },
  {
    slug: "mukuru", product: "Mukuru · Africa & UK/EU remittance", payMethods: ["local_bank", "transfer_service"], taxIncluded: null, receipt: null,
    name: "Mukuru", sourceUrl: "https://www.mukuru.com/", observedAt: "2026-11-29",
    appliesTo: input => ["ZAR", "GBP", "EUR", "USD"].includes(input.sourceCurrency)
      && ["ZMW", "MWK", "KES", "NGN", "GHS", "UGX", "TZS", "BWP", "MZN", "CDF", "ZAR", "INR", "PKR", "BDT", "PHP"].includes(input.destinationCurrency)
      && input.sourceCurrency !== input.destinationCurrency
      && senderCorridor(input, { personalOnly: true })
      ? null : "Mukuru covers personal remittances from South Africa, UK, Europe and US into Southern, East and West Africa and South Asia.",
    fee: input => ({ amount: input.sourceCurrency === "ZAR" ? round(input.amount * 0.05) : 3.99, currency: input.sourceCurrency, parts: [input.sourceCurrency === "ZAR" ? "Indicative ~5% South Africa outbound cash/wallet corridor fee (FX spread additional)" : `From ${input.sourceCurrency} 3.99 corridor transfer fee (FX spread additional)`] }),
    partial: true,
    missing: ["Mukuru's live corridor FX rate and payout method fee (bank, mobile wallet or cash pickup)."],
    notes: ["Mukuru is one of Africa's largest remittance networks covering 50+ countries across Southern, East and West Africa and South Asia. Illustrated at Railor's reference rate."],
  },
  {
    slug: "pesa", product: "Pesa · zero-fee Africa & Asia transfer", payMethods: ["local_bank", "transfer_service"], taxIncluded: null, receipt: null,
    name: "Pesa", sourceUrl: "https://www.pesa.co/", observedAt: "2026-11-29",
    appliesTo: input => ["CAD", "GBP", "USD", "EUR"].includes(input.sourceCurrency)
      && ["NGN", "GHS", "KES", "UGX", "TZS", "RWF", "ZAR", "INR", "PKR", "PHP", "BDT", "USD", "GBP", "EUR", "CAD"].includes(input.destinationCurrency)
      && input.sourceCurrency !== input.destinationCurrency
      && senderCorridor(input, { countries: ["CA", "GB", "US", "DE", "FR", "ES", "IT", "NL", "IE"], personalOnly: true })
      ? null : "Pesa covers personal zero-fee transfers from Canada, UK, US and Europe to Africa, South Asia and major currencies.",
    fee: input => ({ amount: 0, currency: input.sourceCurrency, parts: [`${input.sourceCurrency} 0 transfer fee (FX spread additional)`] }),
    partial: true,
    missing: ["Pesa's live in-app exchange rate spread."],
    notes: ["Pesa (formerly PesaPeer, FINTRAC/FCA regulated) offers zero-fee international transfers across Canada, UK, US, Europe, Africa and South Asia. Illustrated at Railor's reference rate."],
  },
  {
    slug: "eversend", product: "Eversend · pan-African multi-currency transfer", payMethods: ["local_bank", "transfer_service"], taxIncluded: null, receipt: null,
    name: "Eversend", sourceUrl: "https://eversend.co/", observedAt: "2026-11-29",
    appliesTo: input => ["USD", "GBP", "EUR", "NGN", "KES", "UGX", "GHS", "RWF", "ZAR"].includes(input.sourceCurrency)
      && ["NGN", "KES", "UGX", "GHS", "RWF", "TZS", "XOF", "XAF", "ZAR", "USD", "GBP", "EUR"].includes(input.destinationCurrency)
      && input.sourceCurrency !== input.destinationCurrency
      && senderCorridor(input, { personalOnly: true })
      ? null : "Eversend covers pan-African and diaspora multi-currency mobile money and bank transfers.",
    fee: input => ({ amount: round(input.amount * 0.01), currency: input.sourceCurrency, parts: ["Indicative ~1.00% FX/transfer fee (mobile-money/bank rails vary)"] }),
    partial: true,
    missing: ["Eversend's live in-app exchange rate and mobile-money payout charge."],
    notes: ["Eversend supports multi-currency wallets and instant mobile-money/bank payouts across Uganda, Kenya, Nigeria, Ghana, Rwanda, South Africa and diaspora markets. Illustrated at Railor's reference rate."],
  },
  {
    slug: "deel", product: "Deel · global contractor payout", payMethods: ["local_bank"], taxIncluded: null, receipt: null,
    name: "Deel", sourceUrl: "https://www.deel.com/pricing/", observedAt: "2026-12-19",
    appliesTo: input => ["USD", "GBP", "EUR", "CAD", "AUD", "SGD", "AED", "CHF", "JPY", "HKD", "NZD", "SEK", "NOK", "DKK", "PLN"].includes(input.sourceCurrency)
      && input.sourceCurrency !== input.destinationCurrency
      && input.context && input.context.profile !== "personal" && input.context.purpose === "salary"
      ? null : "Deel covers cross-border contractor and payroll payouts in 150+ countries.",
    fee: input => ({ amount: round(input.amount * 0.015), currency: input.sourceCurrency, parts: ["Indicative ~1.50% contractor withdrawal FX spread (local bank fee $0–$5; platform seat fee separate)"] }),
    partial: true,
    missing: ["Deel's live withdrawal exchange rate and monthly contractor seat fee."],
    notes: ["Deel enables global companies to pay contractors and EOR employees in 150+ countries via local bank rails, Wise, Revolut, Payoneer or Coinbase. Illustrated at Railor's reference rate."],
  },
  // --- Regional Specialists Already KYC-Documented (SA, QA, KR, ZA, NG/Africa) ---
  {
    slug: "mobily-pay", product: "Mobily Pay · Saudi international transfer", payMethods: ["local_bank", "transfer_service"], taxIncluded: true, receipt: null,
    name: "Mobily Pay", sourceUrl: "https://mobilypay.sa/", observedAt: "2026-11-29",
    appliesTo: input => input.sourceCurrency === "SAR" && input.destinationCurrency !== "SAR"
      && senderCorridor(input, { countries: ["SA"], personalOnly: true })
      ? null : "Mobily Pay covers personal SAR international transfers from Saudi Arabia.",
    fee: () => ({ amount: 11.5, currency: "SAR", parts: ["From SAR 10 + 15% VAT MoneyGram/bank transfer fee (FX spread additional)"] }),
    partial: true,
    missing: ["Mobily Pay's live SAR exchange rate spread."],
    notes: ["Mobily Pay (SAMA-regulated Saudi digital wallet) supports international bank deposit and cash pickup transfers via MoneyGram to 200+ countries. Illustrated at Railor's reference rate."],
  },
  {
    slug: "d360", product: "D360 Bank · Personal app transfer", payMethods: ["local_bank"], side: "payer", taxIncluded: true, receipt: null,
    name: "D360 Bank", sourceUrl: D360_OUTWARD, observedAt: "2026-12-25",
    appliesTo: input => d360BankFee(input) ? null : "The app lists fees for personal transfers of SAR 200 or more to selected destinations.",
    fee: d360BankFee, partial: true, feeOnly: true,
    missing: ["D360 Bank’s exchange rate and any receiving bank charges."],
    notes: ["The D360 app shows the exchange rate before confirmation. Promotional cashback is excluded."],
  },
  {
    slug: "maribank", product: "Mari Business · Standard overseas transfer", payMethods: ["local_bank", "wire"],
    side: "payer", taxIncluded: null, receipt: null, name: "MariBank", sourceUrl: MARI_BUSINESS, observedAt: "2026-12-25",
    appliesTo: input => mariBankFee(input) ? null : "Requires a supported outbound payment from a Singapore business account.",
    fee: mariBankFee, partial: true, feeOnly: true,
    missing: ["MariBank’s exchange rate, any fee waiver and receiving bank deductions."],
    notes: ["Standard service and agent bank fees only. Confirm promotional eligibility and final costs in the MariBank app."],
  },
  {
    slug: "rakuten-bank", product: "Rakuten Bank · Business wire", payMethods: ["wire"], side: "payer", taxIncluded: null, receipt: null,
    name: "Rakuten Bank", sourceUrl: RAKUTEN_WIRE, observedAt: "2026-12-25",
    appliesTo: input => rakutenBankFee(input) ? null : "The wire fee requires a Japanese corporate account paying a supported foreign currency.",
    fee: rakutenBankFee, partial: true, feeOnly: true,
    missing: ["Exchange rate at approval, any correspondent deductions and beneficiary bank fees."],
    notes: ["Account limits apply. The bank sets the exchange rate when the payment is approved. Night and holiday pricing can differ."],
  },
  {
    slug: "barq", product: "barq · Saudi instant remittance", payMethods: ["local_bank", "transfer_service"], taxIncluded: true, receipt: null,
    name: "barq", sourceUrl: "https://barq.com/", observedAt: "2026-11-29",
    appliesTo: input => input.sourceCurrency === "SAR" && input.destinationCurrency !== "SAR"
      && senderCorridor(input, { countries: ["SA"], personalOnly: true })
      ? null : "barq covers personal SAR international transfers from Saudi Arabia.",
    fee: () => ({ amount: 0, currency: "SAR", parts: ["SAR 0 promotional bank-transfer fee on major corridors (FX spread additional)"] }),
    partial: true,
    missing: ["barq's live in-app SAR exchange rate spread."],
    notes: ["barq (SAMA-regulated Saudi fintech wallet) offers low/zero-fee international bank and wallet transfers from Saudi Arabia. Illustrated at Railor's reference rate."],
  },
  {
    slug: "tiqmo", product: "tiqmo · Saudi digital remittance", payMethods: ["local_bank", "transfer_service"], taxIncluded: true, receipt: null,
    name: "tiqmo", sourceUrl: "https://tiqmo.com/", observedAt: "2026-11-29",
    appliesTo: input => input.sourceCurrency === "SAR" && input.destinationCurrency !== "SAR"
      && senderCorridor(input, { countries: ["SA"], personalOnly: true })
      ? null : "tiqmo covers personal SAR international remittances from Saudi Arabia.",
    fee: () => ({ amount: 11.5, currency: "SAR", parts: ["From SAR 10 + 15% VAT international transfer fee (FX spread additional)"] }),
    partial: true,
    missing: ["tiqmo's live SAR exchange rate spread."],
    notes: ["tiqmo (SAMA-licensed Saudi wallet) supports international transfers to 200+ countries across South Asia, Egypt, Philippines and Europe. Illustrated at Railor's reference rate."],
  },
  {
    slug: "hanpass", product: "Hanpass · South Korea remittance", payMethods: ["local_bank", "transfer_service"], taxIncluded: null, receipt: null,
    name: "Hanpass", sourceUrl: "https://www.hanpass.com/", observedAt: "2026-11-29",
    appliesTo: input => input.sourceCurrency === "KRW" && input.destinationCurrency !== "KRW"
      && senderCorridor(input, { countries: ["KR"], personalOnly: true })
      ? null : "Hanpass covers personal KRW international transfers from South Korea to 200+ countries.",
    fee: () => ({ amount: 5_000, currency: "KRW", parts: ["From KRW 5,000 standard bank/wallet transfer fee (FX spread additional)"] }),
    partial: true,
    missing: ["Hanpass's live KRW exchange rate spread."],
    notes: ["Hanpass (MOEF-licensed in South Korea) supports fast bank, cash and wallet payouts from South Korea across Asia, Americas and Europe. Illustrated at Railor's reference rate."],
  },
  {
    slug: "moin", product: "MOIN · South Korea overseas transfer", payMethods: ["local_bank", "transfer_service"], taxIncluded: null, receipt: null,
    name: "MOIN", sourceUrl: "https://www.themoin.com/", observedAt: "2026-11-29",
    appliesTo: input => input.sourceCurrency === "KRW" && input.destinationCurrency !== "KRW"
      && senderCorridor(input, { countries: ["KR"] })
      ? null : "MOIN covers personal and business KRW overseas transfers from South Korea.",
    fee: () => ({ amount: 5_000, currency: "KRW", parts: ["From KRW 5,000 standard transfer fee (low FX markup; varies by destination)"] }),
    partial: true,
    missing: ["MOIN's live KRW exchange rate spread."],
    notes: ["MOIN (MOEF-licensed Korean fintech) offers low-cost overseas transfers from South Korea to 60+ countries for individuals and businesses. Illustrated at Railor's reference rate."],
  },
  {
    slug: "shyft", product: "Shyft · Standard Bank South Africa FX", payMethods: ["local_bank"], taxIncluded: null, receipt: null,
    name: "Shyft", sourceUrl: "https://www.shyft.co.za/", observedAt: "2026-11-29",
    appliesTo: input => input.sourceCurrency === "ZAR" && ["USD", "GBP", "EUR", "AUD", "CAD", "CHF"].includes(input.destinationCurrency)
      && input.context?.country === "ZA" && input.context.direction === "send"
      ? null : "Shyft by Standard Bank covers South African ZAR outbound FX transfers.",
    fee: () => ({ amount: 250, currency: "ZAR", parts: ["Indicative ~USD 14 (~ZAR 250) international SWIFT payout fee (FX spread additional)"] }),
    partial: true,
    missing: ["Shyft's live ZAR exchange rate spread and SARB SDA/FIA allowance checks."],
    notes: ["Shyft (powered by Standard Bank, SARB-regulated) lets South African residents buy and send USD, GBP, EUR, AUD and more at transparent FX spreads. Illustrated at Railor's reference rate."],
  },
  {
    slug: "futureforex", product: "Future Forex · South Africa FX transfer", payMethods: ["local_bank"], taxIncluded: null, receipt: null,
    name: "Future Forex", sourceUrl: "https://futureforex.co.za/", observedAt: "2026-11-29",
    appliesTo: input => (input.sourceCurrency === "ZAR" || input.destinationCurrency === "ZAR")
      && input.sourceCurrency !== input.destinationCurrency
      && input.context?.country === "ZA"
      ? null : "Future Forex covers South African personal and business cross-border ZAR transfers.",
    fee: input => ({ amount: round(input.amount * 0.005), currency: input.sourceCurrency, parts: ["0 SWIFT fee; indicative ~0.50%–0.70% FX spread"] }),
    partial: true,
    missing: ["Future Forex's live quoted ZAR spread and SARS tax clearance (AIT) above R1M SDA."],
    notes: ["Future Forex (FSCA-licensed) specialises in low-spread South African cross-border transfers with zero SWIFT fees. Illustrated at Railor's reference rate."],
  },
  {
    slug: "mama-money", product: "Mama Money · South Africa outbound transfer", payMethods: ["local_bank", "transfer_service"], taxIncluded: null, receipt: null,
    name: "Mama Money", sourceUrl: "https://www.mamamoney.co.za/", observedAt: "2026-11-29",
    appliesTo: input => input.sourceCurrency === "ZAR" && input.destinationCurrency !== "ZAR"
      && senderCorridor(input, { countries: ["ZA"], personalOnly: true })
      ? null : "Mama Money covers personal ZAR outbound transfers from South Africa to 70+ countries.",
    fee: input => ({ amount: round(input.amount * 0.05), currency: "ZAR", parts: ["Indicative ~5.00% transfer fee (corridor-dependent; FX spread additional)"] }),
    partial: true,
    missing: ["Mama Money's live corridor exchange rate spread."],
    notes: ["Mama Money (SARB-authorised dealer) sends ZAR from South Africa to 70+ countries across Africa, Asia, Europe and the UK. Illustrated at Railor's reference rate."],
  },
  {
    slug: "fincra", product: "Fincra · African business & freelancer receiving", payMethods: ["local_bank"], taxIncluded: null, receipt: null,
    name: "Fincra", sourceUrl: "https://fincra.com/", observedAt: "2026-11-29",
    appliesTo: input => ["USD", "GBP", "EUR"].includes(input.sourceCurrency) && ["NGN", "KES", "GHS", "ZAR", "UGX", "XOF"].includes(input.destinationCurrency)
      && input.context?.direction === "receive" && input.context.profile !== "personal"
      ? null : "Fincra virtual accounts cover African businesses and freelancers receiving USD, GBP or EUR.",
    fee: input => ({ amount: round(input.amount * 0.01), currency: input.sourceCurrency, parts: ["Indicative ~1.00% FX conversion/payout fee (varies by volume)"] }),
    partial: true,
    missing: ["Fincra's live settlement exchange rate and local payout rail fee."],
    notes: ["Fincra provides multi-currency virtual accounts (USD, GBP, EUR) and local African settlement rails for businesses and remote contractors. Illustrated at Railor's reference rate."],
  },
  {
    slug: "leatherback", product: "Leatherback · global Africa/UK/CA account", payMethods: ["local_bank"], taxIncluded: null, receipt: null,
    name: "Leatherback", sourceUrl: "https://leatherback.co/", observedAt: "2026-11-29",
    appliesTo: input => ["USD", "GBP", "EUR", "CAD", "NGN", "KES", "GHS", "ZAR"].includes(input.sourceCurrency) && ["NGN", "KES", "GHS", "ZAR", "INR", "PKR", "GBP", "EUR", "USD", "CAD"].includes(input.destinationCurrency)
      && input.sourceCurrency !== input.destinationCurrency
      && input.context !== undefined
      ? null : "Leatherback covers multi-currency personal and business accounts across UK, Canada, Africa and South Asia.",
    fee: input => ({ amount: round(input.amount * 0.005), currency: input.sourceCurrency, parts: ["0 account transfer fee; indicative ~0.50%–1.00% FX margin"] }),
    partial: true,
    missing: ["Leatherback's live in-app FX quote and local rail payout fee."],
    notes: ["Leatherback (FCA/FINTRAC regulated) offers multi-currency accounts and cross-border payouts across the UK, Canada, Nigeria, Kenya, Ghana, South Africa and India. Illustrated at Railor's reference rate."],
  },
  {
    slug: "accrue", product: "Accrue · USD receiving into Africa", payMethods: ["local_bank", "transfer_service"], side: input => (input.context?.direction === "receive" ? "recipient" : "payer"), taxIncluded: null, receipt: null,
    name: "Accrue", sourceUrl: "https://useaccrue.com/", observedAt: "2026-11-29",
    appliesTo: input => (input.sourceCurrency === "USD" && ["NGN", "GHS", "KES", "ZAR"].includes(input.destinationCurrency) && input.context?.direction === "receive")
      || (["NGN", "GHS", "KES", "ZAR"].includes(input.sourceCurrency) && input.destinationCurrency === "USD" && input.context?.direction === "send")
      ? null : "Accrue covers USD receiving and cross-border USD transfers in Nigeria, Ghana, Kenya and South Africa.",
    fee: input => ({ amount: round(input.amount * 0.0075), currency: input.sourceCurrency, parts: ["Indicative ~0.75% deposit/withdrawal fee (live local rate applies)"] }),
    partial: true,
    missing: ["Accrue's live local withdrawal rate."],
    notes: ["Accrue offers US virtual accounts and fast local payouts for African remote workers and freelancers in Nigeria, Ghana, Kenya and South Africa. Illustrated at Railor's reference rate."],
  },
  {
    slug: "chipper-cash", product: "Chipper Cash · US/UK/Africa transfer & receive", payMethods: ["local_bank", "transfer_service"], taxIncluded: null, receipt: null,
    name: "Chipper Cash", sourceUrl: "https://chippercash.com/", observedAt: "2026-11-30",
    appliesTo: input => ["USD", "GBP", "NGN", "GHS", "KES", "UGX", "RWF", "ZAR"].includes(input.sourceCurrency)
      && ["NGN", "GHS", "KES", "UGX", "RWF", "ZAR", "USD", "GBP"].includes(input.destinationCurrency)
      && input.sourceCurrency !== input.destinationCurrency
      && input.context !== undefined
      ? null : "Chipper Cash covers cross-border transfers across Africa, the US and the UK.",
    fee: input => input.sourceCurrency === "USD"
      ? { amount: round(Math.min(5, input.amount * 0.0025)), currency: "USD", parts: ["0.25% USD transfer fee (capped at USD 5.00 above USD 2,000; FX spread additional)"] }
      : { amount: 0, currency: input.sourceCurrency, parts: ["0 upfront transfer fee on standard Chipper transfers (FX spread additional)"] },
    partial: true,
    missing: ["Chipper Cash's live in-app FX spread and any bank withdrawal charge."],
    notes: ["Chipper Cash supports cross-border transfers and US/UK receiving accounts across Nigeria, Ghana, Kenya, Uganda, Rwanda and South Africa. Illustrated at Railor's reference rate."],
  },
  // --- India Outbound (LRS) Leaders (INR -> AED, USD, GBP, EUR, CAD, AUD, SGD, etc.) ---
  {
    slug: "extravelmoney", product: "ExTravelMoney · India LRS outward remittance", payMethods: ["local_bank", "wire"], side: "payer", taxIncluded: false, receipt: null,
    name: "ExTravelMoney", sourceUrl: "https://www.extravelmoney.com/send-money-abroad/", observedAt: "2026-11-29",
    appliesTo: input => input.sourceCurrency === "INR" && input.destinationCurrency !== "INR"
      && personalIndiaTransfer(input)
      ? null : "ExTravelMoney covers RBI-compliant outward remittances sent from India (INR).",
    fee: () => ({ amount: 590, currency: "INR", parts: ["From INR 500 + 18% GST bank/wire transfer fee (compares local RBI AD-II / bank partner rates)"] }),
    partial: true,
    missing: ["Partner bank/exchange live INR exchange rate, GST on currency conversion, and applicable LRS TCS."],
    notes: ["ExTravelMoney aggregates live outward remittance quotes from RBI-authorised banks and AD-II exchange houses across India for AED, USD, GBP, EUR, CAD, AUD, SGD and more. Illustrated at Railor's reference rate."],
  },
  {
    slug: "hopremit", product: "HopRemit (moneyHOP) · India LRS transfer", payMethods: ["local_bank", "wire"], side: "payer", taxIncluded: false, receipt: null,
    name: "HopRemit", sourceUrl: "https://moneyhop.co/", observedAt: "2026-11-29",
    appliesTo: input => input.sourceCurrency === "INR" && ["AED", "USD", "GBP", "EUR", "CAD", "AUD", "SGD", "NZD", "CHF", "JPY"].includes(input.destinationCurrency)
      && personalIndiaTransfer(input)
      ? null : "HopRemit by moneyHOP covers digital LRS outward remittances from India.",
    fee: input => ({ amount: round(input.amount * 0.005), currency: "INR", parts: ["INR 0 SWIFT fee on select education corridors; indicative ~0.50% FX markup (GST & TCS separate)"] }),
    partial: true,
    missing: ["HopRemit's live partner bank rate, GST on currency conversion and applicable LRS TCS."],
    notes: ["HopRemit (moneyHOP, RBI AD-I bank partnered) offers fully digital LRS transfers from India for education, family maintenance and living expenses. Illustrated at Railor's reference rate."],
  },
  {
    slug: "hiwipay", product: "HiWiPay · India LRS outward remittance", payMethods: ["local_bank", "wire"], side: "payer", taxIncluded: false, receipt: null,
    name: "HiWiPay", sourceUrl: "https://hiwipay.com/", observedAt: "2026-11-29",
    appliesTo: input => input.sourceCurrency === "INR" && ["AED", "USD", "GBP", "EUR", "CAD", "AUD", "SGD", "NZD", "CHF"].includes(input.destinationCurrency)
      && personalIndiaTransfer(input)
      ? null : "HiWiPay covers digital LRS outward remittances from India.",
    fee: () => ({ amount: 0, currency: "INR", parts: ["INR 0 platform convenience fee (bank/SWIFT fee, FX spread, GST & TCS separate)"] }),
    partial: true,
    missing: ["HiWiPay's partner bank FX rate, SWIFT fee, GST on currency conversion and applicable LRS TCS."],
    notes: ["HiWiPay partners with Indian AD-I banks for digital LRS remittances from India to the UAE, US, UK, Europe, Canada, Australia and Singapore. Illustrated at Railor's reference rate."],
  },
  {
    slug: "orient-exchange", product: "Orient Exchange · India LRS wire transfer", payMethods: ["local_bank", "wire"], side: "payer", taxIncluded: false, receipt: null,
    name: "Orient Exchange", sourceUrl: "https://www.orientexchange.in/send-money-abroad", observedAt: "2026-11-29",
    appliesTo: input => input.sourceCurrency === "INR" && input.destinationCurrency !== "INR"
      && personalIndiaTransfer(input)
      ? null : "Orient Exchange (RBI AD-II) covers outward wire remittances from India.",
    fee: () => ({ amount: 590, currency: "INR", parts: ["INR 500 + 18% GST flat wire fee (tight wholesale FX spread additional; GST & TCS separate)"] }),
    partial: true,
    missing: ["Orient Exchange's live TT selling rate, GST on currency conversion and applicable LRS TCS."],
    notes: ["Orient Exchange is an RBI-licensed AD Category-II forex specialist known for low outward remittance margins across AED, USD, GBP, EUR, CAD, AUD and SGD. Illustrated at Railor's reference rate."],
  },
  {
    slug: "thomas-cook-india", product: "Thomas Cook India · Send Money Abroad", payMethods: ["local_bank", "wire"], side: "payer", taxIncluded: false, receipt: null,
    name: "Thomas Cook India", sourceUrl: "https://www.thomascook.in/foreign-exchange/send-money-abroad", observedAt: "2026-11-29",
    appliesTo: input => input.sourceCurrency === "INR" && input.destinationCurrency !== "INR"
      && personalIndiaTransfer(input)
      ? null : "Thomas Cook India (RBI AD-II) covers outward LRS remittances from India.",
    fee: () => ({ amount: 885, currency: "INR", parts: ["From INR 750 + 18% GST outward remittance service fee (FX spread, GST & TCS separate)"] }),
    partial: true,
    missing: ["Thomas Cook India's live TT selling rate, correspondent bank fees, GST on currency conversion and LRS TCS."],
    notes: ["Thomas Cook India is an RBI-authorised AD Category-II dealer offering online and branch-assisted LRS remittances to 120+ countries. Illustrated at Railor's reference rate."],
  },
  {
    slug: "unimoni-india", product: "Unimoni India · Send Money Abroad", payMethods: ["local_bank", "wire"], side: "payer", taxIncluded: false, receipt: null,
    name: "Unimoni India", sourceUrl: "https://www.unimoni.in/send-money-abroad.php", observedAt: "2026-11-29",
    appliesTo: input => input.sourceCurrency === "INR" && input.destinationCurrency !== "INR"
      && personalIndiaTransfer(input)
      ? null : "Unimoni India (RBI AD-II) covers outward LRS remittances from India.",
    fee: () => ({ amount: 590, currency: "INR", parts: ["From INR 500 + 18% GST wire service charge (FX spread, GST & TCS separate)"] }),
    partial: true,
    missing: ["Unimoni India's live TT selling rate, GST on currency conversion and applicable LRS TCS."],
    notes: ["Unimoni Financial Services (RBI-licensed AD-II) provides online and branch outward remittances from India across AED, USD, GBP, EUR, CAD, AUD and 100+ destinations. Illustrated at Railor's reference rate."],
  },
  {
    slug: "state-bank-of-india", product: "SBI · Foreign Outward Remittance (FX-Out)", payMethods: ["local_bank", "wire"], side: "payer", taxIncluded: false, receipt: null,
    name: "State Bank of India", sourceUrl: "https://sbi.co.in/web/nri/remittances/foreign-outward-remittance", observedAt: "2026-11-29",
    appliesTo: input => input.sourceCurrency === "INR" && input.destinationCurrency !== "INR"
      && personalIndiaTransfer(input)
      ? null : "This SBI FX-Out tariff covers personal transfers from India.",
    fee: () => ({ amount: 590, currency: "INR", parts: ["INR 500 + 18% GST SWIFT wire charge (SBI TT Selling card rate applies; GST & TCS separate)"] }),
    partial: true,
    missing: ["SBI's daily TT Selling card rate, correspondent SWIFT fee (OUR/SHA), GST on FX conversion and applicable LRS TCS."],
    notes: ["The retail FX-Out schedule is for eligible personal transfers. The bank’s selling rate, taxes and correspondent fees can change the final deposit."],
  },
  {
    slug: "icici-bank", product: "ICICI Bank · Money2World (India outbound)", payMethods: ["local_bank", "wire"], side: "payer", taxIncluded: false, receipt: null,
    name: "ICICI Bank", sourceUrl: "https://www.icicibank.com/personal-banking/online-services/money2world", observedAt: "2026-11-29",
    appliesTo: input => input.sourceCurrency === "INR" && input.destinationCurrency !== "INR"
      && personalIndiaTransfer(input)
      ? null : "ICICI Money2World covers outward LRS transfers from India in 20+ currencies.",
    fee: () => ({ amount: 590, currency: "INR", parts: ["INR 500 + 18% GST for ICICI customers (INR 750 + GST non-ICICI; FX spread, GST & TCS separate)"] }),
    partial: true,
    missing: ["ICICI Bank's live Money2World FX rate, intermediary SWIFT charges, GST on currency conversion and LRS TCS."],
    notes: ["ICICI Money2World supports 24×7 digital outward remittances from India to 20+ currencies including AED, USD, GBP, EUR, CAD, AUD and SGD for both ICICI and non-ICICI bank account holders. Illustrated at Railor's reference rate."],
  },
  {
    slug: "icici-bank", product: "ICICI Money2India · send to India", payMethods: ["local_bank", "transfer_service"], taxIncluded: null, receipt: null,
    name: "ICICI Money2India", sourceUrl: "https://www.icicibank.com/nri-banking/money-transfer/money2india", observedAt: "2026-11-29",
    appliesTo: input => ["USD", "GBP", "EUR", "CAD", "AUD", "SGD", "AED"].includes(input.sourceCurrency) && input.destinationCurrency === "INR"
      && senderCorridor(input, { personalOnly: true })
      ? null : "ICICI Money2India covers NRI personal remittances to India from the US, UK, Europe, Canada, Australia, Singapore and UAE.",
    fee: (input, amountUsd) => {
      const free = amountUsd !== null && amountUsd >= 1_000;
      const small: Record<string, number> = { USD: 4, GBP: 3, EUR: 3, CAD: 4, AUD: 5, SGD: 4, AED: 15 };
      const f = free ? 0 : (small[input.sourceCurrency] ?? 4);
      return { amount: f, currency: input.sourceCurrency, parts: [free ? `${input.sourceCurrency} 0 transfer fee at USD 1,000+ equivalent (FX spread additional)` : `${input.sourceCurrency} ${f} transfer fee below USD 1,000 equivalent (FX spread additional)`] };
    },
    partial: true,
    missing: ["ICICI Money2India's live locked or indicative INR exchange rate."],
    notes: ["ICICI Money2India waives upfront transfer fees above its corridor threshold (typically $1,000 equivalent) with direct payout to any Indian bank account. Illustrated at Railor's reference rate."],
  },
  {
    slug: "hdfc-bank", product: "HDFC Bank · RemitNow (India outbound)", payMethods: ["local_bank", "wire"], side: "payer", taxIncluded: false, receipt: null,
    name: "HDFC Bank", sourceUrl: "https://www.hdfcbank.com/personal/pay/money-transfer/remitnow-foreign-outward-remittance", observedAt: "2026-11-29",
    appliesTo: input => input.sourceCurrency === "INR" && input.destinationCurrency !== "INR"
      && personalIndiaTransfer(input)
      ? null : "HDFC Bank RemitNow covers outward LRS transfers from India.",
    fee: () => ({ amount: 590, currency: "INR", parts: ["From INR 500 + 18% GST up to USD 500 eq. (INR 1,000 + GST above; FX spread, GST & TCS separate)"] }),
    partial: true,
    missing: ["HDFC Bank's live RemitNow FX rate, correspondent bank fees, GST on currency conversion and LRS TCS."],
    notes: ["HDFC Bank RemitNow supports online outward LRS transfers from India across AED, USD, GBP, EUR, CAD, AUD, SGD and 20+ currencies. Illustrated at Railor's reference rate."],
  },
  {
    slug: "idfc-first-bank", product: "IDFC FIRST Bank · Outward Remittance", payMethods: ["local_bank", "wire"], side: "payer", taxIncluded: false, receipt: null,
    name: "IDFC FIRST Bank", sourceUrl: "https://www.idfcfirstbank.com/personal-banking/payments/international-money-transfer", observedAt: "2026-11-30",
    appliesTo: input => input.sourceCurrency === "INR" && input.destinationCurrency !== "INR"
      && personalIndiaTransfer(input)
      ? null : "IDFC FIRST Bank covers digital outward LRS wire transfers from India.",
    fee: () => ({ amount: 0, currency: "INR", parts: ["INR 0 online retail LRS fee (business wires from INR 250; FX spread, GST & TCS separate)"] }),
    partial: true,
    missing: ["IDFC FIRST Bank's live IBR+markup FX rate, correspondent SWIFT charges, GST on FX and LRS TCS."],
    notes: ["IDFC FIRST Bank offers digital LRS outward remittances in 20+ currencies including AED, USD, GBP, EUR, CAD, AUD and SGD with zero wire fee on eligible wealth/savings tiers. Illustrated at Railor's reference rate."],
  },
  {
    slug: "axis-bank", product: "Axis Bank · RemitMoney / Forex Outward", payMethods: ["local_bank", "wire"], side: "payer", taxIncluded: false, receipt: null,
    name: "Axis Bank", sourceUrl: "https://www.axisbank.com/retail/forex/outward-remittance", observedAt: "2026-11-29",
    appliesTo: input => input.sourceCurrency === "INR" && input.destinationCurrency !== "INR"
      && personalIndiaTransfer(input)
      ? null : "Axis Bank covers outward LRS transfers from India.",
    fee: () => ({ amount: 590, currency: "INR", parts: ["From INR 500 + 18% GST online outward wire fee (FX spread, GST & TCS separate)"] }),
    partial: true,
    missing: ["Axis Bank's live TT selling FX rate, correspondent bank fees, GST on FX and LRS TCS."],
    notes: ["Axis Bank supports online LRS outward remittances in 100+ currencies including AED, USD, GBP, EUR, CAD, AUD and SGD via Internet Banking and Axis Mobile. Illustrated at Railor's reference rate."],
  },
  {
    slug: "indusind-bank", product: "IndusInd Bank · Business service wire", payMethods: ["wire"], side: "payer", taxIncluded: false, receipt: null,
    name: "IndusInd Bank", sourceUrl: INDUSIND_TRADE, observedAt: "2026-12-25",
    appliesTo: input => indusIndServiceWire(input) ? null : "Requires a business service invoice paid by standard non-trade wire from India.",
    fee: indusIndServiceWire, partial: true, feeOnly: true,
    missing: ["Confirm the purpose code, account tariff, exchange rate, taxes and correspondent charges with the bank."],
    notes: ["Applies when IndusInd handles the service invoice as a non-trade Form A2 payment. Goods, advances and special account plans can have different charges."],
  },
  {
    slug: "indusind-bank", product: "IndusInd Bank · IndusFastRemit", payMethods: ["local_bank", "wire"], side: "payer", taxIncluded: false, receipt: null,
    name: "IndusInd Bank", sourceUrl: "https://www.indusind.com/in/en/personal/remittances/indus-fast-remit.html", observedAt: "2026-11-29",
    appliesTo: input => input.sourceCurrency === "INR" && input.destinationCurrency !== "INR"
      && personalIndiaTransfer(input)
      ? null : "IndusInd Bank IndusFastRemit covers outward LRS transfers from India.",
    fee: () => ({ amount: 590, currency: "INR", parts: ["From INR 500 + 18% GST outward wire fee (FX spread, GST & TCS separate)"] }),
    partial: true,
    missing: ["IndusInd Bank's live IndusFastRemit FX rate, GST on currency conversion and LRS TCS."],
    notes: ["IndusInd Bank IndusFastRemit allows residents from any Indian bank to send LRS outward remittances in AED, USD, GBP, EUR, CAD, AUD and SGD. Illustrated at Railor's reference rate."],
  },
  {
    slug: "flywire", product: "Flywire · international education & LRS payment", payMethods: ["local_bank", "wire"], taxIncluded: false, receipt: null,
    name: "Flywire", sourceUrl: "https://www.flywire.com/", observedAt: "2026-11-29",
    appliesTo: input => ["INR", "CNY", "KRW", "NGN", "PKR", "BRL", "MXN", "IDR", "VND", "AED", "SAR", "TWD", "EGP", "MAD", "PHP", "TRY", "THB", "CLP", "GHS", "KES"].includes(input.sourceCurrency)
      && ["USD", "GBP", "EUR", "CAD", "AUD", "NZD", "SGD", "AED"].includes(input.destinationCurrency)
      && input.sourceCurrency !== input.destinationCurrency
      && input.context?.direction === "send"
      ? null : "Flywire covers cross-border tuition, healthcare and B2B payments from 240+ countries.",
    fee: input => ({ amount: 0, currency: input.sourceCurrency, parts: ["0 Flywire transfer fee on local bank transfer (FX spread included in guaranteed rate)"] }),
    partial: true,
    missing: ["Flywire's institution-specific live FX rate and any applicable local remittance taxes (e.g. India LRS TCS)."],
    notes: ["Flywire guarantees full-amount delivery to 4,000+ universities and global institutions with Best Price Guarantee on local-currency bank transfers. Illustrated at Railor's reference rate."],
  },
  // --- Global Top-Rate Monito / Exiap / Reddit Contenders ---
  {
    slug: "abound", product: "Abound · zero-fee US to India transfer", payMethods: ["local_bank", "transfer_service"], taxIncluded: null, receipt: null,
    name: "Abound", sourceUrl: "https://www.joinabound.com/send-money-to-india", observedAt: "2026-11-29",
    appliesTo: input => input.sourceCurrency === "USD" && input.destinationCurrency === "INR"
      && senderCorridor(input, { countries: ["US"], personalOnly: true })
      ? null : "Abound covers personal USD-to-INR transfers sent from the United States.",
    fee: () => ({ amount: 0, currency: "USD", parts: ["USD 0 transfer fee (ultra-tight or promotional FX rate in the Abound app)"] }),
    partial: true,
    missing: ["Abound's live in-app USD/INR rate and promotional boost eligibility."],
    notes: ["Abound (backed by Times of India) is frequently ranked among the highest-payout USD→INR apps for US NRIs with $0 transfer fees and near-mid-market rates. Illustrated at Railor's reference rate."],
  },
  {
    slug: "remit2any", product: "Remit2Any (Xpat) · US to India transfer", payMethods: ["local_bank", "transfer_service"], taxIncluded: null, receipt: null,
    name: "Remit2Any", sourceUrl: "https://www.remit2any.com/", observedAt: "2026-11-29",
    appliesTo: input => input.sourceCurrency === "USD" && input.destinationCurrency === "INR"
      && senderCorridor(input, { countries: ["US"], personalOnly: true })
      ? null : "Remit2Any covers personal USD-to-INR transfers from the United States.",
    fee: () => ({ amount: 0, currency: "USD", parts: ["USD 0 transfer fee on standard US ACH transfers (live FX rate in app)"] }),
    partial: true,
    missing: ["Remit2Any's live in-app USD/INR exchange rate."],
    notes: ["Remit2Any (Xpat) specializes in US-to-India ACH bank transfers with $0 transfer fees and competitive USD/INR rates. Illustrated at Railor's reference rate."],
  },
  {
    slug: "rupeeflo", product: "RupeeFlo · NRI send to India", payMethods: ["local_bank", "transfer_service"], taxIncluded: null, receipt: null,
    name: "RupeeFlo", sourceUrl: "https://www.rupeeflo.com/", observedAt: "2026-11-29",
    appliesTo: input => ["USD", "GBP", "AED"].includes(input.sourceCurrency) && input.destinationCurrency === "INR"
      && senderCorridor(input, { countries: ["US", "GB", "AE"], personalOnly: true })
      ? null : "RupeeFlo covers NRI transfers into Indian NRE/NRO and domestic accounts.",
    fee: input => ({ amount: 0, currency: input.sourceCurrency, parts: [`${input.sourceCurrency} 0 transfer fee (competitive FX rate in app)`] }),
    partial: true,
    missing: ["RupeeFlo's live in-app INR exchange rate."],
    notes: ["RupeeFlo offers NRI banking and zero-fee remittances to Indian NRE, NRO and resident bank accounts. Illustrated at Railor's reference rate."],
  },
  {
    slug: "ace-money-transfer", product: "ACE Money Transfer · international remittance", payMethods: ["local_bank", "card", "transfer_service"], taxIncluded: null, receipt: null,
    name: "ACE Money Transfer", sourceUrl: "https://acemoneytransfer.com/", observedAt: "2026-11-29",
    appliesTo: input => ["GBP", "EUR", "CAD", "AUD", "CHF", "SEK", "NOK", "DKK", "PLN"].includes(input.sourceCurrency)
      && ["PKR", "INR", "NGN", "BDT", "GHS", "PHP", "NPR", "LKR", "KES", "UGX", "GMD", "XOF", "XAF", "EGP", "MAD", "TRY", "VND", "IDR"].includes(input.destinationCurrency)
      && senderCorridor(input, { personalOnly: true })
      ? null : "ACE Money Transfer covers personal sends from UK, Europe, Switzerland, Canada and Australia to South Asia, Africa and SE Asia.",
    fee: (input, amountUsd) => {
      const freePk = input.destinationCurrency === "PKR" && (amountUsd !== null ? amountUsd >= 120 : input.amount >= 100);
      const feeByCcy: Record<string, number> = {
        GBP: 1.99, EUR: 1.99, CAD: 2.99, AUD: 2.99, CHF: 1.99, SEK: 19, NOK: 19, DKK: 15, PLN: 8,
      };
      const amount = feeByCcy[input.sourceCurrency] ?? 1.99;
      return { amount: freePk ? 0 : amount, currency: input.sourceCurrency, parts: [freePk ? `${input.sourceCurrency} 0 fee on eligible Pakistan transfers (FX spread additional)` : `From ${input.sourceCurrency} ${amount} standard transfer fee (first transfer often free; FX spread additional)`] };
    },
    partial: true,
    missing: ["ACE Money Transfer's live corridor exchange rate spread."],
    notes: ["ACE Money Transfer (FCA-regulated) is frequently a top-3 lowest-cost provider on Monito for GBP/EUR/CAD/AUD → PKR, INR, NGN, BDT, GHS and PHP. Illustrated at Railor's reference rate."],
  },
  {
    slug: "felix-pago", product: "Félix Pago · WhatsApp US to LatAm transfer", payMethods: ["card", "local_bank", "transfer_service"], taxIncluded: null, receipt: null,
    name: "Félix Pago", sourceUrl: "https://www.felixpago.com/", observedAt: "2026-11-29",
    appliesTo: input => input.sourceCurrency === "USD" && ["MXN", "GTQ", "HNL", "COP", "DOP", "NIO"].includes(input.destinationCurrency)
      && senderCorridor(input, { countries: ["US"], personalOnly: true })
      ? null : "Félix Pago covers personal USD transfers from the US to Mexico, Guatemala, Honduras, Colombia and Dominican Republic.",
    fee: () => ({ amount: 2.99, currency: "USD", parts: ["USD 2.99 flat bank-deposit fee (first transfer USD 0; FX spread additional)"] }),
    partial: true,
    missing: ["Félix Pago's live corridor exchange rate."],
    notes: ["Félix Pago sends instant bank deposits and cash pickup from the US to Latin America over WhatsApp with a flat $2.99 fee ($0 first transfer) and competitive rates. Illustrated at Railor's reference rate."],
  },
  {
    slug: "boss-money", product: "BOSS Money · US international transfer", payMethods: ["local_bank", "card", "transfer_service"], taxIncluded: null, receipt: null,
    name: "BOSS Money", sourceUrl: "https://www.bossmoney.com/", observedAt: "2026-11-29",
    appliesTo: input => input.sourceCurrency === "USD" && ["MXN", "GTQ", "HNL", "COP", "DOP", "PEN", "BRL", "NGN", "GHS", "KES", "INR", "PKR", "PHP", "BDT", "VND", "JMD"].includes(input.destinationCurrency)
      && senderCorridor(input, { countries: ["US"], personalOnly: true })
      ? null : "BOSS Money (IDT) covers personal USD transfers from the US to 50+ countries.",
    fee: () => ({ amount: 0, currency: "USD", parts: ["USD 0 bank-funded fee on eligible corridors (first 3 transfers often $0; FX spread additional)"] }),
    partial: true,
    missing: ["BOSS Money's live corridor exchange rate and debit-card fee."],
    notes: ["BOSS Money (IDT Payment Services) offers low/zero-fee bank and cash pickup transfers from the US across Latin America, Africa and Asia. Illustrated at Railor's reference rate."],
  },
  {
    slug: "pangea", product: "Pangea Money Transfer · US outbound", payMethods: ["local_bank", "card", "transfer_service"], taxIncluded: null, receipt: null,
    name: "Pangea", sourceUrl: "https://www.pangeamoneytransfer.com/", observedAt: "2026-11-29",
    appliesTo: input => input.sourceCurrency === "USD" && ["MXN", "COP", "GTQ", "HNL", "DOP", "PEN", "BRL", "PHP", "INR", "VND", "THB", "IDR", "KES", "NGN", "GHS", "UGX"].includes(input.destinationCurrency)
      && senderCorridor(input, { countries: ["US"], personalOnly: true })
      ? null : "Pangea Money Transfer covers personal USD transfers from the US to 40+ countries.",
    fee: () => ({ amount: 4.95, currency: "USD", parts: ["From USD 4.95 debit-card/bank transfer fee (first transfer often waived; FX spread additional)"] }),
    partial: true,
    missing: ["Pangea's live corridor exchange rate."],
    notes: ["Pangea Money Transfer (Enova) offers fast bank deposit and cash pickup from the US to Latin America, Philippines, India and Africa. Illustrated at Railor's reference rate."],
  },
  {
    slug: "talkremit", product: "TalkRemit · UK / EU / CA / AU transfer", payMethods: ["local_bank", "card", "transfer_service"], taxIncluded: null, receipt: null,
    name: "TalkRemit", sourceUrl: "https://www.talkremit.com/", observedAt: "2026-11-29",
    appliesTo: input => ["GBP", "EUR", "CAD", "AUD", "SEK", "NOK", "DKK", "CHF"].includes(input.sourceCurrency)
      && ["NGN", "KES", "GHS", "UGX", "TZS", "ETB", "PKR", "INR", "BDT", "PHP", "NPR", "LKR", "VND", "MAD", "EGP"].includes(input.destinationCurrency)
      && senderCorridor(input, { personalOnly: true })
      ? null : "TalkRemit covers personal sends from the UK, Europe, Canada and Australia to Africa and Asia.",
    fee: input => ({ amount: 0, currency: input.sourceCurrency, parts: [`From ${input.sourceCurrency} 0–1.99 corridor transfer fee (first 3 transfers often zero-fee; FX spread additional)`] }),
    partial: true,
    missing: ["TalkRemit's live corridor exchange rate spread."],
    notes: ["TalkRemit (FCA-regulated) sends instant bank, mobile-wallet and cash pickup transfers from UK, EU, Canada and Australia to 100+ destinations. Illustrated at Railor's reference rate."],
  },
  {
    slug: "opal-transfer", product: "Opal Transfer · UK / EU to Europe", payMethods: ["local_bank", "card", "transfer_service"], taxIncluded: null, receipt: null,
    name: "Opal Transfer", sourceUrl: "https://www.opaltransfer.com/", observedAt: "2026-11-29",
    appliesTo: input => ["GBP", "EUR"].includes(input.sourceCurrency)
      && ["EUR", "GBP", "PLN", "RON", "BGN", "CZK", "HUF", "UAH", "MDL", "CHF", "SEK", "NOK", "DKK"].includes(input.destinationCurrency)
      && input.sourceCurrency !== input.destinationCurrency
      && senderCorridor(input, { personalOnly: true })
      ? null : "Opal Transfer covers UK and European personal bank transfers across Europe.",
    fee: input => ({ amount: 0.99, currency: input.sourceCurrency, parts: [`From ${input.sourceCurrency} 0.99 flat European transfer fee (FX spread additional)`] }),
    partial: true,
    missing: ["Opal Transfer's live exchange rate spread."],
    notes: ["Opal Transfer (FCA-authorised) specialises in fast, low-fee UK and European transfers to 39 European countries including Poland, Romania, Bulgaria, Ukraine and Eurozone. Illustrated at Railor's reference rate."],
  },
  {
    slug: "kabayan-remit", product: "Kabayan Remit · UK to Philippines", payMethods: ["local_bank", "card", "transfer_service"], taxIncluded: null, receipt: null,
    name: "Kabayan Remit", sourceUrl: "https://www.kabayanremit.com/", observedAt: "2026-11-29",
    appliesTo: input => input.sourceCurrency === "GBP" && input.destinationCurrency === "PHP"
      && senderCorridor(input, { countries: ["GB"], personalOnly: true })
      ? null : "Kabayan Remit covers personal GBP-to-PHP transfers from the UK.",
    fee: () => ({ amount: 2.99, currency: "GBP", parts: ["GBP 2.99 flat bank-deposit fee (zero fee on select promotions; FX spread additional)"] }),
    partial: true,
    missing: ["Kabayan Remit's live GBP/PHP exchange rate."],
    notes: ["Kabayan Remit (FCA-regulated) specialises in UK-to-Philippines bank deposits (BDO, BPI, Metrobank, GCash, Maya) and cash pickup. Illustrated at Railor's reference rate."],
  },
  // --- Remaining Regional Specialists Already KYC- & Fact-Verified (GCC, IL, APAC, CH, CA, AU, LatAm) ---
  {
    slug: "al-mulla-exchange", product: "Al Mulla Exchange · Kuwait / Oman remittance", payMethods: ["local_bank", "transfer_service"], taxIncluded: null, receipt: null,
    name: "Al Mulla Exchange", sourceUrl: "https://www.almullaexchange.com/", observedAt: "2026-11-29",
    appliesTo: input => ["KWD", "OMR"].includes(input.sourceCurrency) && input.sourceCurrency !== input.destinationCurrency
      && senderCorridor(input, { countries: ["KW", "OM"] })
      ? null : "Al Mulla Exchange covers KWD and OMR remittances from Kuwait and Oman.",
    fee: input => ({ amount: input.sourceCurrency === "KWD" ? 1 : 1.5, currency: input.sourceCurrency, parts: [`From ${input.sourceCurrency} ${input.sourceCurrency === "KWD" ? "1.00" : "1.50"} online bank transfer fee (FX spread additional)`] }),
    partial: true,
    missing: ["Al Mulla Exchange's live Gulf corridor exchange rate spread."],
    notes: ["Al Mulla Exchange is one of Kuwait and Oman’s largest regulated exchange houses serving 180+ countries across South Asia, MENA, Philippines and Europe. Illustrated at Railor's reference rate."],
  },
  {
    slug: "al-muzaini", product: "Al Muzaini Exchange · Kuwait remittance", payMethods: ["local_bank", "transfer_service"], taxIncluded: null, receipt: null,
    name: "Al Muzaini Exchange", sourceUrl: "https://www.muzaini.com/", observedAt: "2026-11-29",
    appliesTo: input => input.sourceCurrency === "KWD" && input.destinationCurrency !== "KWD"
      && senderCorridor(input, { countries: ["KW"] })
      ? null : "Al Muzaini Exchange covers KWD remittances sent from Kuwait.",
    fee: () => ({ amount: 1, currency: "KWD", parts: ["From KWD 1.00 online app transfer fee (FX spread additional)"] }),
    partial: true,
    missing: ["Al Muzaini's live KWD exchange rate spread."],
    notes: ["Al Muzaini Exchange (Central Bank of Kuwait regulated) provides instant app remittances from Kuwait to India, Pakistan, Egypt, Philippines, Bangladesh, Nepal and Europe. Illustrated at Railor's reference rate."],
  },
  {
    slug: "beyon-money", product: "Beyon Money · Bahrain / UAE remittance", payMethods: ["local_bank", "transfer_service"], taxIncluded: null, receipt: null,
    name: "Beyon Money", sourceUrl: "https://www.beyonmoney.com/", observedAt: "2026-11-29",
    appliesTo: input => ["BHD", "AED"].includes(input.sourceCurrency) && input.sourceCurrency !== input.destinationCurrency
      && senderCorridor(input, { countries: ["BH", "AE"], personalOnly: true })
      ? null : "Beyon Money covers personal BHD and AED international transfers from Bahrain and the UAE.",
    fee: input => ({ amount: input.sourceCurrency === "BHD" ? 1.1 : 10, currency: input.sourceCurrency, parts: [`From ${input.sourceCurrency} ${input.sourceCurrency === "BHD" ? "1.10" : "10.00"} app transfer fee (FX spread additional)`] }),
    partial: true,
    missing: ["Beyon Money's live exchange rate spread."],
    notes: ["Beyon Money (CBB-licensed in Bahrain, also operating in UAE) offers digital remittances across South Asia, Philippines, MENA and Europe. Illustrated at Railor's reference rate."],
  },
  {
    slug: "thawani", product: "Thawani Pay · Oman international transfer", payMethods: ["local_bank", "transfer_service"], taxIncluded: null, receipt: null,
    name: "Thawani Pay", sourceUrl: "https://thawani.om/", observedAt: "2026-11-29",
    appliesTo: input => input.sourceCurrency === "OMR" && input.destinationCurrency !== "OMR"
      && senderCorridor(input, { countries: ["OM"], personalOnly: true })
      ? null : "Thawani Pay covers personal OMR international remittances from Oman.",
    fee: () => ({ amount: 1.5, currency: "OMR", parts: ["From OMR 1.50 international transfer fee (FX spread additional)"] }),
    partial: true,
    missing: ["Thawani Pay's live OMR exchange rate spread."],
    notes: ["Thawani Technologies (CBO-licensed PSP in Oman) supports instant OMR remittances across India, Pakistan, Bangladesh, Philippines and Egypt. Illustrated at Railor's reference rate."],
  },
  {
    slug: "neema", product: "Neema · Israel international remittance", payMethods: ["local_bank", "transfer_service"], taxIncluded: null, receipt: null,
    name: "Neema", sourceUrl: "https://www.getneema.com/", observedAt: "2026-11-29",
    appliesTo: input => input.sourceCurrency === "ILS" && input.destinationCurrency !== "ILS"
      && senderCorridor(input, { countries: ["IL"], personalOnly: true })
      ? null : "Neema covers personal ILS remittances sent from Israel.",
    fee: () => ({ amount: 15, currency: "ILS", parts: ["From ILS 15 standard transfer fee (FX spread additional)"] }),
    partial: true,
    missing: ["Neema's live ILS exchange rate spread."],
    notes: ["Neema (Israel Capital Market Authority licensed) sends ILS to 100+ countries including Philippines, India, Sri Lanka, Thailand, Nepal, Europe and the US. Illustrated at Railor's reference rate."],
  },
  {
    slug: "okoora", product: "Okoora · Israel & global B2B FX", payMethods: ["local_bank"], taxIncluded: null, receipt: null,
    name: "Okoora", sourceUrl: "https://www.okoora.com/", observedAt: "2026-11-29",
    appliesTo: input => ["ILS", "USD", "EUR", "GBP"].includes(input.sourceCurrency) && input.sourceCurrency !== input.destinationCurrency
      && input.context && input.context.profile !== "personal" && ["IL", "DE", "GB", "US"].includes(input.context.country) && input.context.direction === "send"
      ? null : "Okoora covers business multi-currency FX transfers across Israel, Europe, UK and US.",
    fee: input => ({ amount: round(input.amount * 0.004), currency: input.sourceCurrency, parts: ["Indicative ~0.40% B2B FX spread (local/SWIFT rail fee separate)"] }),
    partial: true,
    missing: ["Okoora's live quoted business FX rate and wire rail fee."],
    notes: ["Okoora offers automated business currency management and global payouts across 100+ countries. Illustrated at Railor's reference rate."],
  },
  {
    slug: "kyodai-remittance", product: "Kyodai Remittance · Japan outbound", payMethods: ["local_bank", "transfer_service"], taxIncluded: null, receipt: null,
    name: "Kyodai Remittance", sourceUrl: "https://kyodairemittance.com/", observedAt: "2026-11-29",
    appliesTo: input => input.sourceCurrency === "JPY" && input.destinationCurrency !== "JPY"
      && senderCorridor(input, { countries: ["JP"], personalOnly: true })
      ? null : "Kyodai Remittance covers personal JPY transfers from Japan to 200+ countries.",
    fee: input => ({ amount: input.amount <= 50_000 ? 600 : 1_200, currency: "JPY", parts: [`From JPY ${input.amount <= 50_000 ? "600" : "1,200"} transfer fee (FX spread additional)`] }),
    partial: true,
    missing: ["Kyodai Remittance's live JPY exchange rate spread."],
    notes: ["Kyodai Remittance (FSA-registered in Japan) covers 200+ countries across LatAm (Peru, Brazil, Mexico), Philippines, Vietnam, Indonesia, Nepal and South Asia. Illustrated at Railor's reference rate."],
  },
  {
    slug: "moneymatch", product: "MoneyMatch · Malaysia personal & business FX", payMethods: ["local_bank"], taxIncluded: null, receipt: null,
    name: "MoneyMatch", sourceUrl: "https://moneymatch.co/", observedAt: "2026-11-29",
    appliesTo: input => input.sourceCurrency === "MYR" && input.destinationCurrency !== "MYR"
      && input.context?.country === "MY" && input.context.direction === "send"
      ? null : "MoneyMatch (BNM-licensed) covers MYR outbound transfers from Malaysia.",
    fee: () => ({ amount: 8, currency: "MYR", parts: ["From MYR 8 flat transfer fee (competitive FX spread additional)"] }),
    partial: true,
    missing: ["MoneyMatch's live MYR exchange rate spread."],
    notes: ["MoneyMatch (Bank Negara Malaysia licensed) serves both individuals and Malaysian SMEs sending to 80+ countries. Illustrated at Railor's reference rate."],
  },
  {
    slug: "flip", product: "Flip Globe · Indonesia outbound transfer", payMethods: ["local_bank", "transfer_service"], taxIncluded: null, receipt: null,
    name: "Flip Globe", sourceUrl: "https://flip.id/", observedAt: "2026-11-29",
    appliesTo: input => input.sourceCurrency === "IDR" && input.destinationCurrency !== "IDR"
      && senderCorridor(input, { countries: ["ID"], personalOnly: true })
      ? null : "Flip Globe covers personal IDR outbound transfers from Indonesia to 55+ countries.",
    fee: () => ({ amount: 45_000, currency: "IDR", parts: ["From IDR 45,000 flat Flip Globe transfer fee (FX spread additional)"] }),
    partial: true,
    missing: ["Flip Globe's live IDR exchange rate spread."],
    notes: ["Flip Globe (Bank Indonesia licensed) sends IDR from Indonesia to 55+ countries across Asia, UK, Europe, US and Australia. Illustrated at Railor's reference rate."],
  },
  {
    slug: "topremit", product: "Topremit · Indonesia outbound transfer", payMethods: ["local_bank", "transfer_service"], taxIncluded: null, receipt: null,
    name: "Topremit", sourceUrl: "https://topremit.com/", observedAt: "2026-11-29",
    appliesTo: input => input.sourceCurrency === "IDR" && input.destinationCurrency !== "IDR"
      && senderCorridor(input, { countries: ["ID"] })
      ? null : "Topremit covers IDR outbound transfers from Indonesia to 80+ countries.",
    fee: () => ({ amount: 45_000, currency: "IDR", parts: ["From IDR 45,000 flat transfer fee (FX spread additional)"] }),
    partial: true,
    missing: ["Topremit's live IDR exchange rate spread."],
    notes: ["Topremit (Bank Indonesia licensed) supports personal and business transfers from Indonesia to 80+ countries. Illustrated at Railor's reference rate."],
  },
  {
    slug: "xtransfer", product: "XTransfer · China / HK / SG B2B trade FX", payMethods: ["local_bank"], taxIncluded: null, receipt: null,
    name: "XTransfer", sourceUrl: "https://www.xtransfer.com/", observedAt: "2026-11-29",
    appliesTo: input => ["USD", "EUR", "GBP", "HKD", "SGD", "CNY", "AUD", "CAD", "JPY"].includes(input.sourceCurrency)
      && input.sourceCurrency !== input.destinationCurrency
      && input.context && input.context.profile !== "personal" && ["HK", "SG", "CN", "GB", "US"].includes(input.context.country) && input.context.direction === "send"
      ? null : "XTransfer covers cross-border B2B trade collections and payouts.",
    fee: input => ({ amount: round(input.amount * 0.004), currency: input.sourceCurrency, parts: ["Indicative ~0.40% B2B trade FX withdrawal/payout fee"] }),
    partial: true,
    missing: ["XTransfer's live trade FX quote and corridor payout fee."],
    notes: ["XTransfer serves 500,000+ cross-border B2B trade SMEs across Hong Kong, Singapore, China, UK, Europe and US. Illustrated at Railor's reference rate."],
  },
  {
    slug: "yuh", product: "Yuh · Swiss multi-currency FX", payMethods: ["local_bank"], taxIncluded: null, receipt: null,
    name: "Yuh", sourceUrl: "https://www.yuh.com/", observedAt: "2026-11-29",
    appliesTo: input => ["CHF", "EUR", "USD", "GBP"].includes(input.sourceCurrency) && input.sourceCurrency !== input.destinationCurrency
      && input.context?.country === "CH" && input.context.direction === "send" && input.context.profile === "personal"
      ? null : "Yuh (Swissquote / PostFinance) covers Swiss personal multi-currency FX.",
    fee: input => ({ amount: round(input.amount * 0.0095), currency: input.sourceCurrency, parts: ["0.95% published Yuh FX conversion fee (CHF 0 SEPA transfer)"] }),
    partial: true,
    missing: ["Yuh's live spot rate and non-SEPA wire charges (CHF 4 where applicable)."],
    notes: ["Yuh (backed by Swissquote and PostFinance) publishes a flat 0.95% FX conversion fee across 13 currencies with free EUR SEPA payouts. Illustrated at Railor's reference rate."],
  },
  {
    slug: "neon-ch", product: "neon · Swiss low-cost Wise-powered transfer", payMethods: ["local_bank"], taxIncluded: null, receipt: null,
    name: "neon", sourceUrl: "https://www.neon-free.ch/", observedAt: "2026-11-29",
    appliesTo: input => input.sourceCurrency === "CHF" && input.destinationCurrency !== "CHF"
      && input.context?.country === "CH" && input.context.direction === "send" && input.context.profile === "personal"
      ? null : "neon covers Swiss personal CHF international transfers via Wise.",
    fee: input => ({ amount: round(input.amount * 0.004), currency: "CHF", parts: ["0.40% neon convenience fee + Wise mid-market transfer fee"] }),
    partial: true,
    missing: ["Wise's corridor transfer fee added alongside neon's 0.40% convenience fee."],
    notes: ["neon integrates Wise directly for Swiss residents sending CHF to 40+ currencies at mid-market rates plus a 0.40% neon fee and Wise's fee. Illustrated at Railor's reference rate."],
  },
  {
    slug: "knightsbridge-fx", product: "KnightsbridgeFX · Canada USD/CAD FX", payMethods: ["local_bank"], taxIncluded: null, receipt: null,
    name: "KnightsbridgeFX", sourceUrl: "https://www.knightsbridgefx.com/", observedAt: "2026-11-29",
    appliesTo: input => ((input.sourceCurrency === "CAD" && input.destinationCurrency === "USD") || (input.sourceCurrency === "USD" && input.destinationCurrency === "CAD"))
      && input.context?.country === "CA"
      ? null : "KnightsbridgeFX covers Canadian personal and business CAD↔USD currency exchange.",
    fee: input => ({ amount: 0, currency: input.sourceCurrency, parts: ["$0 transfer fee (FX spread typically ~0.50%–1.00% over interbank)"] }),
    partial: true,
    missing: ["KnightsbridgeFX's live quoted CAD/USD spread (minimum ~CAD 2,000 recommended)."],
    notes: ["KnightsbridgeFX (FINTRAC-registered) guarantees lower CAD↔USD spreads than major Canadian banks with $0 transfer fees. Illustrated at Railor's reference rate."],
  },
  {
    slug: "flash-payments", product: "Flash Payments · Australia international FX", payMethods: ["local_bank"], taxIncluded: null, receipt: null,
    name: "Flash Payments", sourceUrl: "https://www.flash-payments.com/", observedAt: "2026-11-29",
    appliesTo: input => input.sourceCurrency === "AUD" && input.destinationCurrency !== "AUD"
      && input.context?.country === "AU" && input.context.direction === "send"
      ? null : "Flash Payments covers Australian personal and business AUD outbound FX.",
    fee: () => ({ amount: 0, currency: "AUD", parts: ["AUD 0 transfer fee (FX spread additional)"] }),
    partial: true,
    missing: ["Flash Payments' live quoted AUD exchange rate spread."],
    notes: ["Flash Payments (AUSTRAC-registered) sends AUD from Australia to 60+ countries with AUD 0 upfront transfer fees. Illustrated at Railor's reference rate."],
  },
  {
    slug: "bcremit", product: "BCRemit · send to Philippines", payMethods: ["local_bank", "card", "transfer_service"], taxIncluded: null, receipt: null,
    name: "BCRemit", sourceUrl: "https://www.bcremit.com/", observedAt: "2026-11-29",
    appliesTo: input => ["GBP", "EUR", "CAD", "AUD", "USD"].includes(input.sourceCurrency) && input.destinationCurrency === "PHP"
      && senderCorridor(input, { personalOnly: true })
      ? null : "BCRemit covers personal remittances to the Philippines from UK, Europe, Canada, Australia and US.",
    fee: input => ({ amount: input.sourceCurrency === "GBP" ? 2.99 : 3.99, currency: input.sourceCurrency, parts: [`From ${input.sourceCurrency} ${input.sourceCurrency === "GBP" ? "2.99" : "3.99"} flat fee (FX spread additional)`] }),
    partial: true,
    missing: ["BCRemit's live PHP exchange rate."],
    notes: ["BCRemit specialises in instant Philippine bank deposits, GCash, Maya and cash pickup. Illustrated at Railor's reference rate."],
  },
  {
    slug: "dahabshiil", product: "Dahabshiil · global to Africa remittance", payMethods: ["local_bank", "card", "transfer_service"], taxIncluded: null, receipt: null,
    name: "Dahabshiil", sourceUrl: "https://www.dahabshiil.com/", observedAt: "2026-11-29",
    appliesTo: input => ["GBP", "USD", "EUR", "CAD", "AUD", "AED", "SEK", "NOK"].includes(input.sourceCurrency)
      && ["KES", "UGX", "TZS", "ETB", "NGN", "GHS", "ZAR", "EGP", "RWF", "PKR", "INR", "BDT", "USD"].includes(input.destinationCurrency)
      && input.sourceCurrency !== input.destinationCurrency
      && senderCorridor(input, { personalOnly: true })
      ? null : "Dahabshiil covers global diaspora remittances into East/West Africa and South Asia.",
    fee: input => {
      const feeByCcy: Record<string, number> = {
        GBP: 2.99, USD: 2.99, EUR: 2.99, CAD: 3.99, AUD: 3.99, AED: 11, SEK: 29, NOK: 29,
      };
      const amount = feeByCcy[input.sourceCurrency] ?? 2.99;
      return { amount, currency: input.sourceCurrency, parts: [`From ${input.sourceCurrency} ${amount} corridor transfer fee (FX spread additional)`] };
    },
    partial: true,
    missing: ["Dahabshiil's live corridor exchange rate and payout method fee."],
    notes: ["Dahabshiil is Africa’s largest diaspora money transfer network covering 126+ countries across East Africa, West Africa and South Asia. Illustrated at Railor's reference rate."],
  },
  {
    slug: "zen-com", product: "ZEN.COM · European multi-currency FX", payMethods: ["local_bank", "card"], taxIncluded: null, receipt: null,
    name: "ZEN.COM", sourceUrl: "https://www.zen.com/", observedAt: "2026-11-29",
    appliesTo: input => ["EUR", "PLN", "GBP", "CZK", "HUF", "RON", "SEK", "NOK", "DKK", "CHF"].includes(input.sourceCurrency)
      && input.sourceCurrency !== input.destinationCurrency
      && input.context?.direction === "send"
      && ["PL", "DE", "FR", "ES", "IT", "NL", "IE", "BE", "PT", "AT", "FI", "GB", "CZ", "HU", "RO", "LT", "LV", "EE", "SK", "SI", "SE", "NO", "DK"].includes(input.context.country)
      ? null : "ZEN.COM covers European and UK multi-currency accounts across 28+ currencies.",
    fee: input => ({ amount: round(input.amount * 0.002), currency: input.sourceCurrency, parts: ["Indicative 0.20%–0.50% FX conversion fee (0% on paid plans within limits)"] }),
    partial: true,
    missing: ["ZEN.COM's live conversion rate and SWIFT/card transfer fee."],
    notes: ["ZEN.COM (Bank of Lithuania EMI) offers 28+ currency accounts with low FX conversion fees across Europe and Poland. Illustrated at Railor's reference rate."],
  },
  {
    slug: "takenos", product: "Takenos · LatAm USD account & conversion", payMethods: ["local_bank"], taxIncluded: null, receipt: null,
    name: "Takenos", sourceUrl: "https://www.takenos.com/", observedAt: "2026-11-29",
    appliesTo: input => (input.sourceCurrency === "USD" && ["ARS", "BRL", "COP", "MXN", "PEN", "CLP"].includes(input.destinationCurrency) && input.context?.direction === "receive")
      || (["ARS", "COP", "BRL", "MXN", "PEN", "CLP"].includes(input.sourceCurrency) && input.destinationCurrency === "USD" && input.context?.direction === "send")
      ? null : "Takenos covers Latin American USD accounts and local currency conversions.",
    fee: input => ({ amount: round(input.amount * 0.01), currency: input.sourceCurrency, parts: ["0% incoming US ACH deposit; ~1%–3% conversion/withdrawal fee depending on rail"] }),
    partial: true,
    missing: ["Takenos's live local conversion rate and rail fee."],
    notes: ["Takenos gives Latin American users US receiving details and local ARS/COP/BRL/MXN/PEN/CLP conversions. Illustrated at Railor's reference rate."],
  },
  {
    slug: "wallbit", product: "Wallbit · LatAm USD checking & conversion", payMethods: ["local_bank"], taxIncluded: null, receipt: null,
    name: "Wallbit", sourceUrl: "https://www.wallbit.io/", observedAt: "2026-11-30",
    appliesTo: input => (input.sourceCurrency === "USD" && ["ARS", "BRL", "COP", "MXN", "PEN", "CLP"].includes(input.destinationCurrency) && input.context?.direction === "receive")
      || (["ARS", "COP", "BRL", "MXN"].includes(input.sourceCurrency) && input.destinationCurrency === "USD" && input.context?.direction === "send")
      ? null : "Wallbit covers Latin American remote workers converting between USD and local currency.",
    fee: (_input, amountUsd) => amountUsd !== null
      ? { amount: round(Math.max(5, amountUsd * 0.01)), currency: "USD", parts: ["1.00% outgoing transfer fee (min USD 5 ACH / USD 10 SEPA; FX spread additional)"] }
      : null,
    partial: true,
    missing: ["Wallbit's live local conversion FX rate and destination payout rail charge."],
    notes: ["Wallbit provides US checking accounts and local withdrawals across Argentina, Brazil, Colombia, Mexico, Peru and Chile. Illustrated at Railor's reference rate."],
  },
  {
    slug: "belo", product: "belo · Argentina / LatAm USD conversion", payMethods: ["local_bank"], taxIncluded: null, receipt: null,
    name: "belo", sourceUrl: "https://www.belo.app/", observedAt: "2026-11-30",
    appliesTo: input => (input.sourceCurrency === "USD" && ["ARS", "BRL", "MXN", "COP", "PEN"].includes(input.destinationCurrency) && input.context?.direction === "receive")
      || (["ARS", "BRL", "MXN", "COP", "PEN"].includes(input.sourceCurrency) && input.destinationCurrency === "USD" && input.context?.direction === "send")
      ? null : "belo covers Latin American individuals and freelancers converting between local currency and USD.",
    fee: input => input.sourceCurrency === "USD"
      ? { amount: 3, currency: "USD", parts: ["USD 3.00 fixed ACH/FedNow deposit fee (wire USD 20; live conversion spread applies)"] }
      : { amount: 0, currency: input.sourceCurrency, parts: ["0 incoming local rail fee; live conversion spread applies"] },
    partial: true,
    missing: ["belo's live conversion rate."],
    notes: ["belo enables Latin American users to convert between ARS, BRL, MXN, COP, PEN and USD/USDC with instant local transfers. Illustrated at Railor's reference rate."],
  },
  {
    slug: "littio", product: "Littio · Colombia / LatAm USD account", payMethods: ["local_bank"], taxIncluded: null, receipt: null,
    name: "Littio", sourceUrl: "https://www.littio.co/", observedAt: "2026-11-29",
    appliesTo: input => (input.sourceCurrency === "USD" && ["COP", "MXN", "PEN", "BRL"].includes(input.destinationCurrency) && input.context?.direction === "receive")
      || (input.sourceCurrency === "COP" && input.destinationCurrency === "USD" && input.context?.country === "CO" && input.context.direction === "send")
      ? null : "Littio covers USD accounts and COP/LatAm conversions.",
    fee: input => ({ amount: input.sourceCurrency === "USD" ? 2.99 : 0, currency: input.sourceCurrency, parts: [input.sourceCurrency === "USD" ? "USD 2.99 flat US ACH receive fee (live conversion spread applies)" : "COP 0 PSE deposit fee (live conversion spread applies)"] }),
    partial: true,
    missing: ["Littio's live local conversion rate."],
    notes: ["Littio provides US and European receiving accounts for Colombian and Latin American users with instant PSE/local withdrawals. Illustrated at Railor's reference rate."],
  },
  // --- Additional KYC- & Fact-Verified LatAm, MENA, APAC, Africa & Europe Specialists ---
  {
    slug: "airtm", product: "AirTM · LatAm & global P2P USD exchange", payMethods: ["local_bank", "transfer_service"], taxIncluded: null, receipt: null,
    name: "AirTM", sourceUrl: "https://www.airtm.com/", observedAt: "2026-11-29",
    appliesTo: input => (["ARS", "COP", "BRL", "MXN", "PEN", "CLP", "NGN", "KES", "PKR", "PHP", "IDR"].includes(input.sourceCurrency) && ["USD", "EUR"].includes(input.destinationCurrency))
      || (["USD", "EUR"].includes(input.sourceCurrency) && ["ARS", "COP", "BRL", "MXN", "PEN", "CLP", "NGN", "KES", "PKR", "PHP", "IDR"].includes(input.destinationCurrency))
      ? null : "AirTM covers peer-to-peer and direct USD/local-currency transfers across LatAm, Africa and Asia.",
    fee: input => ({ amount: round(input.amount * 0.015), currency: input.sourceCurrency, parts: ["Indicative ~1.5% P2P / direct rail fee (varies by funding method and corridor)"] }),
    partial: true,
    missing: ["AirTM's live peer-to-peer market rate and payment-method commission."],
    notes: ["AirTM connects 400+ local payment methods across Argentina, Colombia, Mexico, Brazil, Peru, Chile, Nigeria and South Asia to digital USD accounts. Illustrated at Railor's reference rate."],
  },
  {
    slug: "astropay", product: "AstroPay · LatAm & global multi-currency wallet", payMethods: ["local_bank", "card", "transfer_service"], taxIncluded: null, receipt: null,
    name: "AstroPay", sourceUrl: "https://www.astropay.com/", observedAt: "2026-11-29",
    appliesTo: input => ["ARS", "BRL", "COP", "CLP", "PEN", "MXN", "USD", "GBP", "EUR", "INR", "NGN", "KES"].includes(input.sourceCurrency)
      && ["ARS", "BRL", "COP", "CLP", "PEN", "MXN", "USD", "GBP", "EUR", "INR", "NGN", "KES"].includes(input.destinationCurrency)
      && input.sourceCurrency !== input.destinationCurrency && input.context?.profile === "personal"
      ? null : "AstroPay covers multi-currency wallet conversions across LatAm, Europe, UK, India and Africa.",
    fee: input => ({ amount: round(input.amount * 0.015), currency: input.sourceCurrency, parts: ["0% wallet-to-wallet transfer; ~1.5% indicative FX conversion spread"] }),
    partial: true,
    missing: ["AstroPay's live in-app FX rate and local bank withdrawal fee."],
    notes: ["AstroPay supports local-rail deposits (PIX, PSE, SPEI, CVU/CBU, UPI) and multi-currency conversions across Latin America and global corridors. Illustrated at Railor's reference rate."],
  },
  {
    slug: "prex", product: "Prex · Argentina / Peru / Chile / Uruguay FX", payMethods: ["local_bank", "card"], taxIncluded: null, receipt: null,
    name: "Prex", sourceUrl: "https://www.prexcard.com/", observedAt: "2026-11-30",
    appliesTo: input => (["ARS", "PEN", "CLP", "UYU"].includes(input.sourceCurrency) && ["USD", "ARS", "PEN", "CLP", "UYU", "BRL"].includes(input.destinationCurrency))
      || (input.sourceCurrency === "USD" && ["ARS", "PEN", "CLP", "UYU"].includes(input.destinationCurrency))
      ? (input.sourceCurrency !== input.destinationCurrency ? null : "Same currency.") : "Prex covers Southern Cone LatAm digital dollar and regional transfers.",
    fee: input => input.sourceCurrency === "USD"
      ? { amount: 0.99, currency: "USD", parts: ["USD 0.99 Prex-to-Prex international fee (USD 2.99 external bank payout; live FX spread additional)"] }
      : { amount: 0, currency: input.sourceCurrency, parts: ["0 upfront conversion fee (USD 0.99 Prex-to-Prex / USD 2.99 international bank fee & FX spread additional)"] },
    partial: true,
    missing: ["Prex's live in-app USD/local FX rate and local transfer taxes."],
    notes: ["Prex operates regulated e-wallets in Argentina, Uruguay, Peru and Chile with instant USD conversions and regional transfers. Illustrated at Railor's reference rate."],
  },
  {
    slug: "vita-wallet", product: "Vita Wallet · LatAm cross-border transfer", payMethods: ["local_bank", "transfer_service"], taxIncluded: null, receipt: null,
    name: "Vita Wallet", sourceUrl: "https://vitawallet.io/", observedAt: "2026-11-29",
    appliesTo: input => ["CLP", "COP", "ARS", "MXN", "USD"].includes(input.sourceCurrency)
      && ["USD", "EUR", "GBP", "COP", "CLP", "ARS", "MXN", "PEN", "BRL", "CNY"].includes(input.destinationCurrency)
      && input.sourceCurrency !== input.destinationCurrency
      && (input.context?.direction !== "receive" || ["CLP", "COP", "ARS", "MXN"].includes(input.sourceCurrency))
      && senderCorridor(input, { countries: ["CL", "CO", "AR", "MX"] })
      ? null : "Vita Wallet covers cross-border transfers from Chile, Colombia, Argentina and Mexico.",
    fee: input => ({ amount: round(input.amount * 0.01), currency: input.sourceCurrency, parts: ["Indicative ~1.0% FX spread / transfer fee (0% on select local routes)"] }),
    partial: true,
    missing: ["Vita Wallet's live corridor exchange rate."],
    notes: ["Vita Wallet sends personal and business transfers from Chile, Colombia, Argentina and Mexico to 50+ countries including the US, Europe and China. Illustrated at Railor's reference rate."],
  },
  {
    slug: "el-dorado", product: "El Dorado · LatAm P2P dollar exchange", payMethods: ["local_bank", "transfer_service"], taxIncluded: null, receipt: null,
    name: "El Dorado", sourceUrl: "https://eldorado.io/", observedAt: "2026-11-29",
    appliesTo: input => (["ARS", "COP", "PEN", "BRL", "MXN"].includes(input.sourceCurrency) && input.destinationCurrency === "USD")
      || (input.sourceCurrency === "USD" && ["ARS", "COP", "PEN", "BRL", "MXN"].includes(input.destinationCurrency))
      ? null : "El Dorado covers LatAm local-currency to digital USD P2P conversions.",
    fee: input => ({ amount: round(input.amount * 0.005), currency: input.sourceCurrency, parts: ["0.50% published El Dorado P2P marketplace fee (live P2P rate additional)"] }),
    partial: true,
    missing: ["El Dorado's live P2P market rate."],
    notes: ["El Dorado operates a P2P marketplace across Argentina, Colombia, Peru, Brazil and Mexico connecting local banks to USD/USDT accounts. Illustrated at Railor's reference rate."],
  },
  {
    slug: "rextie", product: "Rextie · Peru online USD/PEN FX", payMethods: ["local_bank"], taxIncluded: null, receipt: null,
    name: "Rextie", sourceUrl: "https://www.rextie.com/", observedAt: "2026-11-29",
    appliesTo: input => ((input.sourceCurrency === "PEN" && input.destinationCurrency === "USD") || (input.sourceCurrency === "USD" && input.destinationCurrency === "PEN"))
      && input.context?.country === "PE"
      ? null : "Rextie (SBS-registered) covers online PEN↔USD currency exchange in Peru.",
    fee: input => ({ amount: 0, currency: input.sourceCurrency, parts: ["0 transfer fee on BCP/Interbank/BBVA/Scotiabank local rails (tight ~0.35%–0.50% spread)"] }),
    partial: true,
    missing: ["Rextie's live PEN/USD bid-ask quote."],
    notes: ["Rextie is Peru’s largest online currency exchange (SBS-registered, backed by Citi) with 15-minute local bank settlement. Illustrated at Railor's reference rate."],
  },
  {
    slug: "grabrfi", product: "GrabrFi · LatAm USD checking account", payMethods: ["local_bank"], taxIncluded: null, receipt: null,
    name: "GrabrFi", sourceUrl: "https://www.grabrfi.com/", observedAt: "2026-11-30",
    appliesTo: input => input.sourceCurrency === "USD" && ["ARS", "BRL", "COP", "MXN", "PEN"].includes(input.destinationCurrency)
      && input.context?.direction === "receive"
      ? null : "GrabrFi covers Latin American users receiving USD via US bank accounts.",
    fee: () => ({ amount: 2, currency: "USD", parts: ["From USD 2 local currency bank withdrawal fee (US wire 0.50% min USD 15; FX spread additional)"] }),
    partial: true,
    missing: ["GrabrFi's live local currency withdrawal rate and corridor fee tier."],
    notes: ["GrabrFi provides US dollar accounts for residents of Argentina, Brazil, Colombia, Mexico and Peru. Illustrated at Railor's reference rate."],
  },
  {
    slug: "covercy-pay", product: "Covercy Pay · Israel ILS international FX", payMethods: ["local_bank"], taxIncluded: null, receipt: null,
    name: "Covercy Pay", sourceUrl: "https://www.covercypay.com/", observedAt: "2026-11-29",
    appliesTo: input => (["ILS", "USD", "EUR", "GBP"].includes(input.sourceCurrency) && ["ILS", "USD", "EUR", "GBP"].includes(input.destinationCurrency))
      && input.sourceCurrency !== input.destinationCurrency && input.context?.country === "IL" && input.context.direction === "send"
      ? null : "Covercy Pay covers Israel cross-border ILS, USD, EUR and GBP bank transfers.",
    fee: input => {
      const flat: Record<string, number> = { ILS: 39, USD: 15, EUR: 9, GBP: 5 };
      return { amount: flat[input.sourceCurrency] ?? 15, currency: input.sourceCurrency, parts: [`${input.sourceCurrency} ${flat[input.sourceCurrency] ?? 15} published flat transfer fee (0.40%–1.00% FX spread additional)`] };
    },
    partial: true,
    missing: ["Covercy Pay's live 60-second locked FX rate (0.40%–1.00% spread)."],
    notes: ["Covercy Pay publishes flat wire fees (39 ILS / $15 / €9 / £5) plus a 0.40%–1.00% FX markup for Israeli personal and business transfers. Illustrated at Railor's reference rate."],
  },
  {
    slug: "al-ansari-exchange", product: "Al Ansari Exchange · UAE & GCC remittance", payMethods: ["local_bank", "transfer_service"], taxIncluded: true, receipt: null,
    name: "Al Ansari Exchange", sourceUrl: "https://alansariexchange.com/", observedAt: "2026-11-29",
    appliesTo: input => ["AED", "KWD"].includes(input.sourceCurrency) && input.sourceCurrency !== input.destinationCurrency
      && senderCorridor(input, { countries: ["AE", "KW"] })
      ? null : "Al Ansari Exchange covers UAE (AED) and Kuwait (KWD) outward remittances.",
    fee: input => ({ amount: input.sourceCurrency === "AED" ? 15.75 : 1, currency: input.sourceCurrency, parts: [input.sourceCurrency === "AED" ? "From AED 15 + 5% VAT app bank-transfer fee (FX spread additional)" : "From KWD 1.00 app transfer fee (FX spread additional)"] }),
    partial: true,
    missing: ["Al Ansari Exchange's live corridor exchange rate spread."],
    notes: ["Al Ansari Exchange is the UAE’s largest licensed exchange house (also operating in Kuwait) covering 200+ countries across South Asia, Philippines, MENA, UK and Europe. Illustrated at Railor's reference rate."],
  },
  {
    slug: "careem-pay", product: "Careem Pay · UAE instant remittance", payMethods: ["local_bank", "transfer_service"], taxIncluded: true, receipt: null,
    name: "Careem Pay", sourceUrl: "https://www.careem.com/en-AE/send-money-faqs/", observedAt: "2026-11-29",
    appliesTo: input => input.sourceCurrency === "AED" && ["INR", "PKR", "PHP", "GBP", "EUR", "EGP", "LBP", "CAD", "AUD", "USD"].includes(input.destinationCurrency)
      && senderCorridor(input, { countries: ["AE"], personalOnly: true })
      ? null : "Careem Pay covers personal UAE (AED) transfers to India, Pakistan, Philippines, UK, Europe and MENA.",
    fee: () => ({ amount: 0, currency: "AED", parts: ["AED 0 transfer fee on Careem Plus / eligible corridors (up to AED 10–15 standard; FX spread additional)"] }),
    partial: true,
    missing: ["Careem Pay's live in-app AED exchange rate."],
    notes: ["Careem Pay offers instant UAE bank transfers to India, Pakistan, Philippines, UK and Europe with zero fees for Careem Plus members. Illustrated at Railor's reference rate."],
  },
  {
    slug: "hubpay", product: "Hubpay Scale · International payments", payMethods: ["transfer_service"], side: "payer", taxIncluded: true, receipt: null,
    name: "Hubpay", sourceUrl: HUBPAY_TIERS, observedAt: "2026-12-25",
    appliesTo: input => hubpayBusinessFee(input) ? null : "Hubpay Scale international payment fees apply to UAE business accounts.",
    fee: hubpayBusinessFee, partial: true, feeOnly: true,
    missing: ["Hubpay’s exchange rate and the available payment network for this account."],
    notes: ["Check plan and network availability in your Hubpay business account."],
  },
  {
    slug: "cenoa", product: "Cenoa · Turkey & emerging markets USD transfer", payMethods: ["local_bank"], taxIncluded: null, receipt: null,
    name: "Cenoa", sourceUrl: "https://www.cenoa.com/", observedAt: "2026-11-29",
    appliesTo: input => ((input.sourceCurrency === "TRY" && ["USD", "EUR"].includes(input.destinationCurrency)) || (["USD", "EUR"].includes(input.sourceCurrency) && input.destinationCurrency === "TRY"))
      && input.context?.country === "TR"
      ? null : "Cenoa covers Turkish Lira (TRY) ↔ USD/EUR transfers and US receiving accounts.",
    fee: input => ({ amount: round(input.amount * 0.0099), currency: input.sourceCurrency, parts: ["~0.99% published blended conversion/transfer fee (periodic 0% promos)"] }),
    partial: true,
    missing: ["Cenoa's live TRY/USD exchange rate."],
    notes: ["Cenoa provides US receiving accounts and low-cost TRY ↔ USD transfers for Turkish freelancers and individuals. Illustrated at Railor's reference rate."],
  },
  {
    slug: "youtrip", product: "YouTrip · Singapore & Thailand zero-fee FX", payMethods: ["local_bank", "card"], taxIncluded: null, receipt: null,
    name: "YouTrip", sourceUrl: "https://www.you.co/", observedAt: "2026-11-29",
    appliesTo: input => ["SGD", "THB"].includes(input.sourceCurrency) && input.sourceCurrency !== input.destinationCurrency
      && ["SG", "TH"].includes(input.context?.country ?? "") && input.context?.direction === "send" && input.context.profile === "personal"
      ? null : "YouTrip covers Singapore (SGD) and Thailand (THB) multi-currency wallet FX and overseas transfers.",
    fee: input => ({ amount: 0, currency: input.sourceCurrency, parts: [`${input.sourceCurrency} 0 FX markup on supported wallet currencies (overseas transfer fees vary by corridor)`] }),
    partial: true,
    missing: ["YouTrip's corridor-specific overseas bank-transfer fee and live wholesale rate."],
    notes: ["YouTrip (MAS-licensed in Singapore; Kasikornbank partner in Thailand) offers 0% FX fees across 150+ currencies plus YouTrip Send to major APAC/global corridors. Illustrated at Railor's reference rate."],
  },
  {
    slug: "transwap", product: "TranSwap · APAC / UK business cross-border FX", payMethods: ["local_bank"], taxIncluded: null, receipt: null,
    name: "TranSwap", sourceUrl: "https://www.transwap.com/", observedAt: "2026-11-29",
    appliesTo: input => ["SGD", "HKD", "IDR", "MYR", "GBP", "EUR", "USD"].includes(input.sourceCurrency) && input.sourceCurrency !== input.destinationCurrency
      && input.context && input.context.profile !== "personal" && ["SG", "HK", "ID", "MY", "GB"].includes(input.context.country)
      && (input.context.direction === "send" || (input.context.direction === "receive" && input.destinationCurrency !== "INR"))
      ? null : "TranSwap covers APAC and UK business cross-border FX across 180+ countries.",
    fee: input => ({ amount: round(input.amount * 0.005), currency: input.sourceCurrency, parts: ["Indicative ~0.50% B2B FX spread (local payout rail fee separate)"] }),
    partial: true,
    missing: ["TranSwap's live corporate FX quote and payout rail fee."],
    notes: ["TranSwap (licensed in Singapore, Hong Kong, Indonesia and UK) serves SMEs sending local-rail payouts across Asia, Europe and the Americas. Illustrated at Railor's reference rate."],
  },
  {
    slug: "walutomat", product: "Walutomat · Poland P2P PLN FX exchange", payMethods: ["local_bank"], taxIncluded: null, receipt: null,
    name: "Walutomat", sourceUrl: "https://www.walutomat.pl/en/", observedAt: "2026-11-29",
    appliesTo: input => ["PLN", "EUR", "USD", "GBP", "CHF"].includes(input.sourceCurrency) && ["PLN", "EUR", "USD", "GBP", "CHF"].includes(input.destinationCurrency)
      && input.sourceCurrency !== input.destinationCurrency && input.context?.country === "PL"
      ? null : "Walutomat (KNF-licensed) covers Poland PLN, EUR, USD, GBP and CHF P2P currency exchange.",
    fee: input => ({ amount: round(input.amount * 0.002), currency: input.sourceCurrency, parts: ["0.20% published P2P currency exchange commission (lower with volume; SEPA EUR free)"] }),
    partial: true,
    missing: ["Walutomat's live P2P order-book rate and non-SEPA SWIFT withdrawal charge."],
    notes: ["Walutomat (Currency One, KNF-licensed) is Poland’s largest online currency exchange with a transparent 0.20% commission on peer-to-peer FX. Illustrated at Railor's reference rate."],
  },
  {
    slug: "fin-do", product: "Fin.do · instant card-to-card global transfer", payMethods: ["card"], taxIncluded: null, receipt: null,
    name: "Fin.do", sourceUrl: "https://www.fin.do/", observedAt: "2026-11-29",
    appliesTo: input => ["EUR", "GBP", "USD", "PLN", "CHF", "CZK", "HUF", "RON", "SEK", "NOK", "DKK", "UAH", "ILS", "AED", "QAR", "KWD", "BHD", "OMR"].includes(input.sourceCurrency)
      && input.sourceCurrency !== input.destinationCurrency && input.context?.direction === "send" && input.context.profile === "personal"
      ? null : "Fin.do covers instant card-to-card transfers across 200+ countries in 150+ currencies.",
    fee: input => ({ amount: round(input.amount * 0.015), currency: input.sourceCurrency, parts: ["1.50% published card-to-card transfer fee (min ~EUR/USD 1.50; live FX rate additional)"] }),
    partial: true,
    missing: ["Fin.do's live card-network FX rate and corridor minimum fee."],
    notes: ["Fin.do sends money instantly from Visa/Mastercard to Visa/Mastercard across Europe, GCC, Israel, Ukraine, Asia and the Americas. Illustrated at Railor's reference rate."],
  },
  {
    slug: "sling-money", product: "Sling Money · instant global transfer", payMethods: ["local_bank", "card", "transfer_service"], taxIncluded: null, receipt: null,
    name: "Sling Money", sourceUrl: "https://sling.money/", observedAt: "2026-11-30",
    appliesTo: input => ["USD", "GBP", "EUR", "BRL", "MXN", "NGN", "KES", "GHS", "ZAR", "ARS", "COP", "PEN", "CLP", "IDR", "PHP"].includes(input.sourceCurrency)
      && ["USD", "GBP", "EUR", "BRL", "MXN", "NGN", "KES", "GHS", "ZAR", "ARS", "COP", "PEN", "CLP", "IDR", "PHP"].includes(input.destinationCurrency)
      && input.sourceCurrency !== input.destinationCurrency && input.context?.profile === "personal"
      ? null : "Sling Money covers instant personal transfers across 70+ countries in the US, Europe, UK, LatAm, Africa and Asia.",
    fee: input => ({ amount: round(input.amount * 0.001), currency: input.sourceCurrency, parts: ["0.10% virtual-account deposit fee (0% P2P; mobile-money rails up to 4%)"] }),
    partial: true,
    missing: ["Sling Money's live mobile-money withdrawal rail fee and FX conversion spread."],
    notes: ["Sling Money settles instant global transfers across 70+ countries via regulated local on/off-ramps (ACH, SEPA, FPS, PIX, SPEI, mobile money). Illustrated at Railor's reference rate."],
  },
  {
    slug: "canara-bank", product: "Canara Bank · Foreign Outward Remittance", payMethods: ["local_bank", "wire"], side: "payer", taxIncluded: false, receipt: null,
    name: "Canara Bank", sourceUrl: "https://canarabank.com/", observedAt: "2026-11-29",
    appliesTo: input => input.sourceCurrency === "INR" && input.destinationCurrency !== "INR"
      && personalIndiaTransfer(input)
      ? null : "Canara Bank covers Indian LRS foreign outward wire remittances.",
    fee: () => ({ amount: 590, currency: "INR", parts: ["From INR 500 + 18% GST SWIFT wire charge (Canara Bank TT Selling card rate, GST & LRS TCS separate)"] }),
    partial: true,
    missing: ["Canara Bank's daily TT Selling card rate, correspondent SWIFT charge, GST on FX and applicable LRS TCS."],
    notes: ["Canara Bank (public-sector Indian bank) offers competitive TT Selling card rates for LRS outward wire transfers across AED, USD, GBP, EUR, CAD, AUD and SGD. Illustrated at Railor's reference rate."],
  },
  {
    slug: "paga", product: "Paga · Nigeria international & USD transfer", payMethods: ["local_bank", "transfer_service"], taxIncluded: null, receipt: null,
    name: "Paga", sourceUrl: "https://www.mypaga.com/", observedAt: "2026-11-29",
    appliesTo: input => ((input.sourceCurrency === "NGN" && ["USD", "GBP", "EUR"].includes(input.destinationCurrency)) || (["USD", "GBP", "EUR"].includes(input.sourceCurrency) && input.destinationCurrency === "NGN"))
      ? null : "Paga covers Nigeria NGN wallet receipts and international transfers.",
    fee: input => ({ amount: 0, currency: input.sourceCurrency, parts: ["Low flat local payout fee (live NGN FX rate applies)"] }),
    partial: true,
    missing: ["Paga's live NGN exchange rate and exact corridor fee."],
    notes: ["Paga (CBN-licensed mobile money operator in Nigeria) enables instant NGN wallet and bank receipts from global remittance partners. Illustrated at Railor's reference rate."],
  },
  {
    slug: "tazapay", product: "Tazapay · global B2B cross-border payout", payMethods: ["local_bank"], taxIncluded: null, receipt: null,
    name: "Tazapay", sourceUrl: "https://tazapay.com/", observedAt: "2026-11-29",
    appliesTo: input => ["USD", "EUR", "GBP", "SGD", "HKD", "AUD", "CAD", "AED", "INR", "IDR", "MYR", "THB", "PHP", "BRL", "MXN", "COP", "ILS"].includes(input.sourceCurrency)
      && input.sourceCurrency !== input.destinationCurrency && input.context && input.context.profile !== "personal"
      && (input.context.direction === "send" || (input.context.direction === "receive" && input.destinationCurrency !== "INR"))
      ? null : "Tazapay covers B2B cross-border collections and local payouts across 85+ markets.",
    fee: input => ({ amount: round(input.amount * 0.01), currency: input.sourceCurrency, parts: ["Indicative ~1.00% B2B cross-border collection/payout fee (custom volume pricing)"] }),
    partial: true,
    missing: ["Tazapay's contracted merchant rate and live FX quote."],
    notes: ["Tazapay (MAS-licensed in Singapore) supports local bank collections and payouts across 85+ markets in Asia, LatAm, Europe, MENA and North America. Illustrated at Railor's reference rate."],
  },
  {
    slug: "yellow-card", product: "Yellow Card · Africa B2B cross-border settlement", payMethods: ["local_bank"], taxIncluded: null, receipt: null,
    name: "Yellow Card", sourceUrl: "https://yellowcard.io/", observedAt: "2026-11-29",
    appliesTo: input => (["NGN", "KES", "GHS", "ZAR", "UGX", "TZS", "XOF", "XAF", "RWF", "ZMW", "BWP"].includes(input.sourceCurrency) || ["NGN", "KES", "GHS", "ZAR", "UGX", "TZS", "XOF", "XAF", "RWF", "ZMW", "BWP"].includes(input.destinationCurrency))
      && input.sourceCurrency !== input.destinationCurrency && input.context && input.context.profile !== "personal"
      ? null : "Yellow Card covers African B2B cross-border treasury and local-rail payments across 20 African countries.",
    fee: input => ({ amount: round(input.amount * 0.0075), currency: input.sourceCurrency, parts: ["Indicative ~0.50%–1.00% B2B OTC / API FX spread (0 local payout fee on select rails)"] }),
    partial: true,
    missing: ["Yellow Card's live institutional OTC quote."],
    notes: ["Yellow Card provides regulated local-rail treasury and cross-border B2B settlement across 20 African countries. Illustrated at Railor's reference rate."],
  },
  {
    slug: "lumon", product: "Lumon · UK / Europe specialist FX broker", payMethods: ["local_bank", "wire"], taxIncluded: null, receipt: null,
    name: "Lumon", sourceUrl: "https://www.lumonpay.com/", observedAt: "2026-11-29",
    appliesTo: input => ["GBP", "EUR", "USD", "CHF", "CAD", "AUD", "ILS", "ZAR"].includes(input.sourceCurrency) && input.sourceCurrency !== input.destinationCurrency
      && input.context?.direction === "send" && ["GB", "IE", "ES", "FR", "PT", "DE", "NL", "CH", "IL", "ZA"].includes(input.context.country)
      ? null : "Lumon covers UK and European specialist high-value personal and business FX transfers.",
    fee: input => ({ amount: 0, currency: input.sourceCurrency, parts: [`${input.sourceCurrency} 0 transfer fee on major bank transfers (negotiable FX spread)`] }),
    partial: true,
    missing: ["Lumon's live dealer-quoted FX spread."],
    notes: ["Lumon (FCA & Central Bank of Ireland regulated) specialises in zero-fee high-value international bank transfers and forward contracts. Illustrated at Railor's reference rate."],
  },
  {
    slug: "key-currency", product: "Key Currency · UK specialist FX broker", payMethods: ["local_bank", "wire"], taxIncluded: null, receipt: null,
    name: "Key Currency", sourceUrl: "https://www.keycurrency.co.uk/", observedAt: "2026-11-29",
    appliesTo: input => ["GBP", "EUR", "USD", "AUD", "CAD", "NZD", "CHF", "ZAR"].includes(input.sourceCurrency) && input.sourceCurrency !== input.destinationCurrency
      && input.context?.country === "GB" && input.context.direction === "send"
      ? null : "Key Currency covers UK personal and business high-value international FX transfers.",
    fee: input => ({ amount: 0, currency: input.sourceCurrency, parts: [`${input.sourceCurrency} 0 transfer fee (live broker FX spread applies)`] }),
    partial: true,
    missing: ["Key Currency's live quoted FX rate."],
    notes: ["Key Currency (FCA-authorised UK broker) charges £0 transfer fees on international personal and corporate bank transfers. Illustrated at Railor's reference rate."],
  },
  {
    slug: "ruul", product: "Ruul · global freelancer invoicing & payout", payMethods: ["local_bank", "card"], taxIncluded: null, receipt: null,
    name: "Ruul", sourceUrl: "https://ruul.io/", observedAt: "2026-11-29",
    appliesTo: input => ["USD", "EUR", "GBP"].includes(input.sourceCurrency) && input.sourceCurrency !== input.destinationCurrency
      && input.context?.direction === "receive" && input.context.profile === "freelancer"
      ? null : "Ruul covers global freelancers invoicing clients in USD, EUR or GBP and withdrawing locally in 140+ currencies.",
    fee: input => ({ amount: round(input.amount * 0.05), currency: input.sourceCurrency, parts: ["5.00% published Ruul merchant-of-record invoicing & payout fee (negotiable at volume)"] }),
    partial: true,
    missing: ["Ruul's live local payout FX rate."],
    notes: ["Ruul acts as Merchant of Record for solo freelancers across 190 countries, collecting USD/EUR/GBP and paying out in 140+ local currencies or USDC. Illustrated at Railor's reference rate."],
  },
  {
    slug: "cedar-money", product: "Cedar Money · emerging-market B2B payments", payMethods: ["local_bank"], taxIncluded: null, receipt: null,
    name: "Cedar Money", sourceUrl: "https://cedar.money/", observedAt: "2026-11-29",
    appliesTo: input => (["USD", "EUR", "GBP"].includes(input.sourceCurrency) && ["NGN", "KES", "GHS", "ZAR", "EGP", "BRL", "MXN", "COP", "ARS", "INR", "IDR", "PHP"].includes(input.destinationCurrency))
      || (["NGN", "KES", "GHS", "ZAR", "BRL", "MXN", "COP", "ARS", "IDR"].includes(input.sourceCurrency) && ["USD", "EUR", "GBP"].includes(input.destinationCurrency))
      ? (input.context && input.context.profile !== "personal" ? null : "Cedar Money serves business accounts only.") : "Cedar Money covers B2B cross-border payments between developed and emerging markets.",
    fee: input => ({ amount: round(input.amount * 0.0075), currency: input.sourceCurrency, parts: ["Indicative ~0.50%–1.00% B2B cross-border FX spread"] }),
    partial: true,
    missing: ["Cedar Money's live institutional quote."],
    notes: ["Cedar Money enables compliant B2B treasury payments across Africa, Latin America, Asia, US and Europe. Illustrated at Railor's reference rate."],
  },
  // --- Global Thin-Corridor Closing Batch (TW, EG, MA, VN, CN, PH, TR, TH, KR) ---
  {
    slug: "ctbc-bank", product: "CTBC Bank · Taiwan outward wire remittance", payMethods: ["local_bank", "wire"], side: "payer", taxIncluded: null, receipt: null,
    name: "CTBC Bank", sourceUrl: "https://www.ctbcbank.com/", observedAt: "2026-11-30",
    appliesTo: input => ["TWD", "USD"].includes(input.sourceCurrency) && input.sourceCurrency !== input.destinationCurrency
      && (input.context?.direction !== "receive" || input.sourceCurrency === "TWD")
      && senderCorridor(input, { countries: ["TW"] })
      ? null : "CTBC Bank covers Taiwan outward international SWIFT remittances.",
    fee: input => ({ amount: input.sourceCurrency === "TWD" ? 600 : 20, currency: input.sourceCurrency, parts: [input.sourceCurrency === "TWD" ? "From TWD 600 online outward wire + telegraph fee (FX board rate additional)" : "From USD 20 outward wire fee"] }),
    partial: true,
    missing: ["CTBC Bank's live TWD FX board selling rate and correspondent SWIFT OUR/SHA charge."],
    notes: ["CTBC Bank is Taiwan’s largest private retail bank for outward USD, EUR, JPY, GBP, AUD and CAD remittances. Illustrated at Railor's reference rate."],
  },
  {
    slug: "esun-bank", product: "E.SUN Bank · Taiwan digital outward FX", payMethods: ["local_bank", "wire"], side: "payer", taxIncluded: null, receipt: null,
    name: "E.SUN Bank", sourceUrl: "https://www.esunbank.com/", observedAt: "2026-11-30",
    appliesTo: input => ["TWD", "USD"].includes(input.sourceCurrency) && input.sourceCurrency !== input.destinationCurrency
      && (input.context?.direction !== "receive" || input.sourceCurrency === "TWD")
      && senderCorridor(input, { countries: ["TW"] })
      ? null : "E.SUN Bank covers Taiwan digital outward FX transfers and PayPal Taiwan withdrawals.",
    fee: input => ({ amount: input.sourceCurrency === "TWD" ? 500 : 16, currency: input.sourceCurrency, parts: [input.sourceCurrency === "TWD" ? "From TWD 500 online outward SWIFT wire fee (FX spread additional)" : "From USD 16 outward wire fee"] }),
    partial: true,
    missing: ["E.SUN Bank's live TWD spot selling rate and intermediary bank SWIFT charge."],
    notes: ["E.SUN Bank is Taiwan’s leading digital FX bank (and exclusive PayPal Taiwan partner) with discounted online outward wire fees. Illustrated at Railor's reference rate."],
  },
  {
    slug: "cathay-united-bank", product: "Cathay United Bank · Taiwan outward FX", payMethods: ["local_bank", "wire"], side: "payer", taxIncluded: null, receipt: null,
    name: "Cathay United Bank", sourceUrl: "https://www.cathaybk.com.tw/", observedAt: "2026-11-30",
    appliesTo: input => ["TWD", "USD"].includes(input.sourceCurrency) && input.sourceCurrency !== input.destinationCurrency
      && (input.context?.direction !== "receive" || input.sourceCurrency === "TWD")
      && senderCorridor(input, { countries: ["TW"] })
      ? null : "Cathay United Bank covers Taiwan outward international SWIFT remittances.",
    fee: input => ({ amount: input.sourceCurrency === "TWD" ? 600 : 20, currency: input.sourceCurrency, parts: [input.sourceCurrency === "TWD" ? "From TWD 600 online outward wire + cable fee (FX board rate additional)" : "From USD 20 outward wire fee"] }),
    partial: true,
    missing: ["Cathay United Bank's live TWD FX selling rate and correspondent SWIFT charge."],
    notes: ["Cathay United Bank supports online outward SWIFT remittances from Taiwan to global USD, EUR, JPY, GBP, SGD and AUD accounts. Illustrated at Railor's reference rate."],
  },
  {
    slug: "bank-of-taiwan", product: "Bank of Taiwan · outward FX wire", payMethods: ["local_bank", "wire"], side: "payer", taxIncluded: null, receipt: null,
    name: "Bank of Taiwan", sourceUrl: "https://www.bot.com.tw/", observedAt: "2026-11-30",
    appliesTo: input => ["TWD", "USD"].includes(input.sourceCurrency) && input.sourceCurrency !== input.destinationCurrency
      && (input.context?.direction !== "receive" || input.sourceCurrency === "TWD")
      && senderCorridor(input, { countries: ["TW"] })
      ? null : "Bank of Taiwan covers Taiwan benchmark-rate outward international wire transfers.",
    fee: input => ({ amount: input.sourceCurrency === "TWD" ? 400 : 15, currency: input.sourceCurrency, parts: [input.sourceCurrency === "TWD" ? "From TWD 400 online outward wire + cable charge (benchmark FX rate additional)" : "From USD 15 outward wire fee"] }),
    partial: true,
    missing: ["Bank of Taiwan's live TWD spot selling rate and correspondent SWIFT fee."],
    notes: ["Bank of Taiwan publishes Taiwan’s benchmark TWD exchange rates with low state-bank outward wire fees. Illustrated at Railor's reference rate."],
  },
  {
    slug: "cib-egypt", product: "CIB Egypt · international SWIFT wire", payMethods: ["local_bank", "wire"], side: "payer", taxIncluded: null, receipt: null,
    name: "CIB Egypt", sourceUrl: "https://www.cibeg.com/", observedAt: "2026-11-30",
    appliesTo: input => ["EGP", "USD", "EUR"].includes(input.sourceCurrency) && input.sourceCurrency !== input.destinationCurrency
      && (input.context?.direction !== "receive" || input.sourceCurrency === "EGP")
      && senderCorridor(input, { countries: ["EG"] })
      ? null : "CIB Egypt covers Egyptian personal and corporate international SWIFT remittances.",
    fee: input => ({ amount: input.sourceCurrency === "EGP" ? 750 : 20, currency: input.sourceCurrency, parts: ["0.20%–0.30% outward transfer commission (min ~$15–$20 eq. + SWIFT cable; CBE rules apply)"] }),
    partial: true,
    missing: ["CIB Egypt's live FX selling rate, correspondent SWIFT fee and CBE outward-purpose eligibility."],
    notes: ["Commercial International Bank (CIB) is Egypt’s largest private-sector bank supporting CBE-compliant international transfers (education, medical, trade). Illustrated at Railor's reference rate."],
  },
  {
    slug: "nbe-egypt", product: "National Bank of Egypt · outward SWIFT", payMethods: ["local_bank", "wire"], side: "payer", taxIncluded: null, receipt: null,
    name: "National Bank of Egypt", sourceUrl: "https://www.nbe.com.eg/", observedAt: "2026-11-30",
    appliesTo: input => ["EGP", "USD", "EUR"].includes(input.sourceCurrency) && input.sourceCurrency !== input.destinationCurrency
      && (input.context?.direction !== "receive" || input.sourceCurrency === "EGP")
      && senderCorridor(input, { countries: ["EG"] })
      ? null : "National Bank of Egypt covers CBE-compliant international SWIFT remittances from Egypt.",
    fee: input => ({ amount: input.sourceCurrency === "EGP" ? 600 : 15, currency: input.sourceCurrency, parts: ["0.15%–0.25% transfer commission + SWIFT cable (CBE FX rate & limits apply)"] }),
    partial: true,
    missing: ["NBE's daily FX selling rate, correspondent SWIFT fee and CBE outward-purpose documentation."],
    notes: ["National Bank of Egypt (NBE) is Egypt’s largest bank for incoming and CBE-compliant outgoing international wire transfers. Illustrated at Railor's reference rate."],
  },
  {
    slug: "banque-misr", product: "Banque Misr · Egypt outward wire", payMethods: ["local_bank", "wire"], side: "payer", taxIncluded: null, receipt: null,
    name: "Banque Misr", sourceUrl: "https://www.banquemisr.com/", observedAt: "2026-11-30",
    appliesTo: input => ["EGP", "USD", "EUR"].includes(input.sourceCurrency) && input.sourceCurrency !== input.destinationCurrency
      && (input.context?.direction !== "receive" || input.sourceCurrency === "EGP")
      && senderCorridor(input, { countries: ["EG"] })
      ? null : "Banque Misr covers Egyptian personal and business international SWIFT remittances.",
    fee: input => ({ amount: input.sourceCurrency === "EGP" ? 600 : 15, currency: input.sourceCurrency, parts: ["0.20% outward transfer commission + SWIFT cable (CBE FX rate additional)"] }),
    partial: true,
    missing: ["Banque Misr's live FX selling rate, correspondent bank fees and CBE purpose documentation."],
    notes: ["Banque Misr provides nationwide branch and online FX remittances in Egypt under Central Bank of Egypt regulations. Illustrated at Railor's reference rate."],
  },
  {
    slug: "attijariwafa-bank", product: "Attijariwafa Bank · Morocco international transfer", payMethods: ["local_bank", "wire"], side: "payer", taxIncluded: null, receipt: null,
    name: "Attijariwafa Bank", sourceUrl: "https://www.attijariwafabank.com/", observedAt: "2026-11-30",
    appliesTo: input => input.sourceCurrency === "MAD" && input.destinationCurrency !== "MAD"
      && senderCorridor(input, { countries: ["MA"] })
      ? null : "Attijariwafa Bank covers Office des Changes compliant outward MAD transfers from Morocco.",
    fee: () => ({ amount: 150, currency: "MAD", parts: ["From MAD 150 + VAT international transfer & SWIFT commission (FX spread additional)"] }),
    partial: true,
    missing: ["Attijariwafa Bank's live BAM-referenced FX selling rate and Office des Changes allowance eligibility."],
    notes: ["Attijariwafa Bank is Morocco’s largest banking group for outward international transfers (tuition, family assistance, corporate imports) under Office des Changes rules. Illustrated at Railor's reference rate."],
  },
  {
    slug: "cih-bank", product: "CIH Bank · Morocco outward FX & student wire", payMethods: ["local_bank", "wire"], side: "payer", taxIncluded: null, receipt: null,
    name: "CIH Bank", sourceUrl: "https://www.cihbank.ma/", observedAt: "2026-11-30",
    appliesTo: input => input.sourceCurrency === "MAD" && input.destinationCurrency !== "MAD"
      && senderCorridor(input, { countries: ["MA"] })
      ? null : "CIH Bank covers Moroccan digital outward transfers (tuition, family, e-commerce allowance).",
    fee: () => ({ amount: 120, currency: "MAD", parts: ["From MAD 120 + VAT outward wire commission (FX spread additional)"] }),
    partial: true,
    missing: ["CIH Bank's live FX selling rate and Office des Changes documentation requirements."],
    notes: ["CIH Bank is widely used in Morocco for digital international transfers, foreign tuition wires and Office des Changes dotation allowances. Illustrated at Railor's reference rate."],
  },
  {
    slug: "wafacash", product: "Wafacash · Morocco international transfer", payMethods: ["local_bank", "transfer_service"], taxIncluded: null, receipt: null,
    name: "Wafacash", sourceUrl: "https://www.wafacash.com/", observedAt: "2026-11-30",
    appliesTo: input => input.sourceCurrency === "MAD" && input.destinationCurrency !== "MAD"
      && senderCorridor(input, { countries: ["MA"], personalOnly: true })
      ? null : "Wafacash covers licensed personal outward money transfers from Morocco.",
    fee: () => ({ amount: 80, currency: "MAD", parts: ["From MAD 80 tiered transfer fee (FX spread & Office des Changes cap apply)"] }),
    partial: true,
    missing: ["Wafacash's corridor-specific FX spread and Office des Changes outward eligibility."],
    notes: ["Wafacash (Attijariwafa Bank subsidiary) operates Morocco’s largest licensed remittance network across Europe, Africa and North America. Illustrated at Railor's reference rate."],
  },
  {
    slug: "cash-plus-ma", product: "Cash Plus · Morocco international transfer", payMethods: ["local_bank", "transfer_service"], taxIncluded: null, receipt: null,
    name: "Cash Plus", sourceUrl: "https://www.cashplus.ma/", observedAt: "2026-11-30",
    appliesTo: input => input.sourceCurrency === "MAD" && input.destinationCurrency !== "MAD"
      && senderCorridor(input, { countries: ["MA"], personalOnly: true })
      ? null : "Cash Plus covers licensed personal money transfers from Morocco.",
    fee: () => ({ amount: 80, currency: "MAD", parts: ["From MAD 80 tiered international transfer fee (FX spread additional)"] }),
    partial: true,
    missing: ["Cash Plus's live corridor FX spread and Office des Changes cap."],
    notes: ["Cash Plus (Bank Al-Maghrib licensed payment institution) serves personal remittances across 4,000+ Moroccan locations and mobile app. Illustrated at Railor's reference rate."],
  },
  {
    slug: "vietcombank", product: "Vietcombank · Vietnam outward FX wire", payMethods: ["local_bank", "wire"], side: "payer", taxIncluded: null, receipt: null,
    name: "Vietcombank", sourceUrl: "https://www.vietcombank.com.vn/", observedAt: "2026-11-30",
    appliesTo: input => input.sourceCurrency === "VND" && input.destinationCurrency !== "VND"
      && senderCorridor(input, { countries: ["VN"] })
      ? null : "Vietcombank covers SBV-compliant outward international SWIFT wires from Vietnam.",
    fee: input => ({ amount: round(Math.max(125_000, input.amount * 0.002)), currency: "VND", parts: ["0.20% outward wire fee (min ~$5 eq.) + SWIFT cable (VCB selling rate additional)"] }),
    partial: true,
    missing: ["Vietcombank's live FX selling rate, correspondent SWIFT fee and SBV purpose documentation."],
    notes: ["Vietcombank is Vietnam’s leading FX and SWIFT bank for SBV-approved outward remittances (tuition, medical, family support, trade). Illustrated at Railor's reference rate."],
  },
  {
    slug: "techcombank", product: "Techcombank · Vietnam outward FX wire", payMethods: ["local_bank", "wire"], side: "payer", taxIncluded: null, receipt: null,
    name: "Techcombank", sourceUrl: "https://techcombank.com/", observedAt: "2026-11-30",
    appliesTo: input => input.sourceCurrency === "VND" && input.destinationCurrency !== "VND"
      && senderCorridor(input, { countries: ["VN"] })
      ? null : "Techcombank covers SBV-compliant outward international wire transfers from Vietnam.",
    fee: input => ({ amount: round(Math.max(125_000, input.amount * 0.0015)), currency: "VND", parts: ["0.15%–0.20% outward transfer fee (free on Priority tiers; FX selling rate additional)"] }),
    partial: true,
    missing: ["Techcombank's live FX selling rate, correspondent SWIFT fee and SBV purpose documentation."],
    notes: ["Techcombank provides online and branch international wire transfers from Vietnam for education, family assistance and corporate trade. Illustrated at Railor's reference rate."],
  },
  {
    slug: "bank-of-china", product: "Bank of China · CNY outward SWIFT remittance", payMethods: ["local_bank", "wire"], side: "payer", taxIncluded: null, receipt: null,
    name: "Bank of China", sourceUrl: "https://www.boc.cn/en/", observedAt: "2026-11-30",
    appliesTo: input => input.sourceCurrency === "CNY" && input.destinationCurrency !== "CNY"
      && senderCorridor(input, { countries: ["CN"] })
      ? null : "Bank of China covers SAFE-compliant cross-border outward SWIFT wires from China.",
    fee: input => ({ amount: round(Math.min(260, Math.max(50, input.amount * 0.001)) + 150), currency: "CNY", parts: ["0.10% (CNY 50–260) wire commission + CNY 150 cable fee (BOC selling rate additional)"] }),
    partial: true,
    missing: ["Bank of China's live FX selling rate, correspondent SWIFT fee and SAFE USD 50,000/yr individual quota."],
    notes: ["Bank of China is China’s flagship cross-border FX bank supporting SAFE-compliant outward wires across USD, EUR, GBP, AUD, CAD, HKD, JPY and SGD. Illustrated at Railor's reference rate."],
  },
  {
    slug: "icbc-china", product: "ICBC · China outward SWIFT wire", payMethods: ["local_bank", "wire"], side: "payer", taxIncluded: null, receipt: null,
    name: "ICBC", sourceUrl: "https://www.icbc.com.cn/en/", observedAt: "2026-11-30",
    appliesTo: input => input.sourceCurrency === "CNY" && input.destinationCurrency !== "CNY"
      && senderCorridor(input, { countries: ["CN"] })
      ? null : "ICBC covers SAFE-compliant cross-border outward SWIFT transfers from China.",
    fee: input => ({ amount: round(Math.min(260, Math.max(50, input.amount * 0.001)) + 150), currency: "CNY", parts: ["0.10% (CNY 50–260) commission + CNY 150 cable (ICBC selling rate additional)"] }),
    partial: true,
    missing: ["ICBC's live FX selling rate, correspondent bank charge and SAFE annual quota."],
    notes: ["ICBC offers mobile-banking outward international wires across major global currencies within China’s SAFE regulatory framework. Illustrated at Railor's reference rate."],
  },
  {
    slug: "alipay-cn", product: "Alipay · Shangyin Cross-Border Remit (China)", payMethods: ["local_bank", "transfer_service"], taxIncluded: null, receipt: null,
    name: "Alipay", sourceUrl: "https://global.alipay.com/", observedAt: "2026-11-30",
    appliesTo: input => input.sourceCurrency === "CNY" && ["USD", "GBP", "EUR", "AUD", "CAD", "HKD", "SGD", "JPY", "NZD"].includes(input.destinationCurrency)
      && senderCorridor(input, { countries: ["CN"], personalOnly: true })
      ? null : "Alipay Shangyin Remit covers personal CNY outbound wires from mainland China.",
    fee: () => ({ amount: 50, currency: "CNY", parts: ["CNY 50 flat Alipay cross-border remittance fee (partner bank FX rate additional)"] }),
    partial: true,
    missing: ["Alipay partner bank's live CNY selling rate and SAFE USD 50,000 annual individual quota."],
    notes: ["Alipay’s built-in cross-border remittance (via Bank of Shanghai / licensed partners) publishes a flat CNY 50 transfer fee for mainland Chinese residents. Illustrated at Railor's reference rate."],
  },
  {
    slug: "bdo-unibank", product: "BDO Unibank · Philippines outward wire", payMethods: ["local_bank", "wire"], side: "payer", taxIncluded: null, receipt: null,
    name: "BDO Unibank", sourceUrl: "https://www.bdo.com.ph/", observedAt: "2026-11-30",
    appliesTo: input => ["PHP", "USD"].includes(input.sourceCurrency) && input.sourceCurrency !== input.destinationCurrency
      && (input.context?.direction !== "receive" || input.sourceCurrency === "PHP")
      && senderCorridor(input, { countries: ["PH"] })
      ? null : "BDO Unibank covers Philippine outward international SWIFT telegraphic transfers.",
    fee: input => ({ amount: input.sourceCurrency === "PHP" ? 850 : 15, currency: input.sourceCurrency, parts: ["From USD 15 (~PHP 850) outward wire + documentary stamp tax (BDO FX rate additional)"] }),
    partial: true,
    missing: ["BDO's daily PHP selling rate, DST and correspondent SWIFT charges."],
    notes: ["BDO Unibank is the Philippines’ largest bank for BSP-compliant outward telegraphic transfers. Illustrated at Railor's reference rate."],
  },
  {
    slug: "bpi-ph", product: "BPI · Philippines outward wire transfer", payMethods: ["local_bank", "wire"], side: "payer", taxIncluded: null, receipt: null,
    name: "BPI", sourceUrl: "https://www.bpi.com.ph/", observedAt: "2026-11-30",
    appliesTo: input => ["PHP", "USD"].includes(input.sourceCurrency) && input.sourceCurrency !== input.destinationCurrency
      && (input.context?.direction !== "receive" || input.sourceCurrency === "PHP")
      && senderCorridor(input, { countries: ["PH"] })
      ? null : "BPI covers Philippine outward international wire transfers.",
    fee: input => ({ amount: input.sourceCurrency === "PHP" ? 850 : 15, currency: input.sourceCurrency, parts: ["From USD 15 (~PHP 850) outward SWIFT wire fee (BPI FX selling rate additional)"] }),
    partial: true,
    missing: ["BPI's daily PHP selling rate, DST and intermediary SWIFT charges."],
    notes: ["Bank of the Philippine Islands (BPI) supports branch and digital outward international remittances across USD, EUR, GBP, SGD, AUD and JPY. Illustrated at Railor's reference rate."],
  },
  {
    slug: "papara", product: "Papara · Turkey international money transfer", payMethods: ["local_bank", "transfer_service"], taxIncluded: null, receipt: null,
    name: "Papara", sourceUrl: "https://www.papara.com/", observedAt: "2026-11-30",
    appliesTo: input => ["TRY", "EUR", "USD", "GBP"].includes(input.sourceCurrency) && input.sourceCurrency !== input.destinationCurrency
      // On "Getting paid" the sender's country is unknown: only lira shows they are in Turkey.
      && (input.context?.direction !== "receive" || input.sourceCurrency === "TRY")
      && senderCorridor(input, { countries: ["TR"], personalOnly: true })
      ? null : "Papara covers personal international money transfers from Turkey to 100+ countries.",
    fee: input => ({ amount: input.sourceCurrency === "TRY" ? 35 : 1, currency: input.sourceCurrency, parts: ["From EUR 1 / ~TRY 35 international bank transfer fee (FX spread additional)"] }),
    partial: true,
    missing: ["Papara's live corridor exchange rate."],
    notes: ["Papara (CBRT-licensed Turkish e-money institution) sends fast international transfers to bank accounts across Europe, UK, US and 100+ countries. Illustrated at Railor's reference rate."],
  },
  {
    slug: "garanti-bbva", product: "Garanti BBVA · Turkey international SWIFT", payMethods: ["local_bank", "wire"], side: "payer", taxIncluded: null, receipt: null,
    name: "Garanti BBVA", sourceUrl: "https://www.garantibbva.com.tr/", observedAt: "2026-11-30",
    appliesTo: input => ["TRY", "EUR", "USD", "GBP"].includes(input.sourceCurrency) && input.sourceCurrency !== input.destinationCurrency
      && (input.context?.direction !== "receive" || input.sourceCurrency === "TRY")
      && senderCorridor(input, { countries: ["TR"] })
      ? null : "Garanti BBVA covers Turkish personal and corporate international SWIFT transfers.",
    fee: input => ({ amount: input.sourceCurrency === "TRY" ? 650 : 18, currency: input.sourceCurrency, parts: ["From ~EUR/USD 18 (~TRY 650) mobile SWIFT fee + BSMV tax (FX rate additional)"] }),
    partial: true,
    missing: ["Garanti BBVA's live FX selling rate, BSMV banking tax and correspondent SWIFT fee."],
    notes: ["Garanti BBVA offers mobile and corporate SWIFT outward transfers from Turkey across EUR, USD, GBP and CHF. Illustrated at Railor's reference rate."],
  },
  {
    slug: "kbank-th", product: "Kasikornbank (K PLUS) · Thailand outward transfer", payMethods: ["local_bank", "wire"], side: "payer", taxIncluded: null, receipt: null,
    name: "Kasikornbank", sourceUrl: "https://www.kasikornbank.com/", observedAt: "2026-11-30",
    appliesTo: input => input.sourceCurrency === "THB" && input.destinationCurrency !== "THB"
      && senderCorridor(input, { countries: ["TH"] })
      ? null : "Kasikornbank K PLUS covers digital outward international transfers from Thailand.",
    fee: () => ({ amount: 250, currency: "THB", parts: ["THB 250 flat K PLUS international transfer fee (promotional waivers apply; KBank FX rate additional)"] }),
    partial: true,
    missing: ["Kasikornbank's live K PLUS THB selling rate."],
    notes: ["Kasikornbank K PLUS supports instant digital outward transfers from Thailand to 30+ countries in 14+ currencies for a flat THB 250 fee. Illustrated at Railor's reference rate."],
  },
  {
    slug: "kakaobank", product: "KakaoBank · South Korea overseas remittance", payMethods: ["local_bank", "wire"], side: "payer", taxIncluded: null, receipt: null,
    name: "KakaoBank", sourceUrl: "https://www.kakaobank.com/", observedAt: "2026-11-30",
    appliesTo: input => input.sourceCurrency === "KRW" && input.destinationCurrency !== "KRW"
      && senderCorridor(input, { countries: ["KR"], personalOnly: true })
      ? null : "KakaoBank covers low-fee Korean personal overseas bank and WU remittances.",
    fee: input => ({ amount: input.amount <= 6_500_000 ? 5_000 : 10_000, currency: "KRW", parts: ["KRW 5,000 up to USD 5,000 eq. (KRW 10,000 above; zero telegraph/intermediary fee on eligible corridors)"] }),
    partial: true,
    missing: ["KakaoBank's live KRW preferential exchange rate."],
    notes: ["KakaoBank is South Korea’s largest digital bank for overseas remittances with flat KRW 5,000–10,000 fees across 22+ countries and WU fast pickup. Illustrated at Railor's reference rate."],
  },
  // --- Nordics (Iceland) ---
  {
    slug: "landsbankinn", product: "Landsbankinn · Iceland international transfer", payMethods: ["local_bank", "wire"], side: input => (input.sourceCurrency === "ISK" ? "payer" : "recipient"), taxIncluded: null, receipt: null,
    name: "Landsbankinn", sourceUrl: "https://www.landsbankinn.is/en", observedAt: "2026-11-30",
    appliesTo: input => {
      const outbound = input.sourceCurrency === "ISK" && input.destinationCurrency !== "ISK" && senderCorridor(input, { countries: ["IS"] });
      const inbound = input.destinationCurrency === "ISK" && ["EUR", "USD", "GBP", "DKK", "NOK", "SEK", "CAD", "CHF"].includes(input.sourceCurrency) && (input.context?.country === "IS" || input.destinationCountry === "IS");
      return outbound || inbound ? null : "Landsbankinn covers international transfers involving Iceland (ISK).";
    },
    fee: input => {
      const feeByCcy: Record<string, number> = {
        ISK: 1_000, EUR: 8, USD: 8, GBP: 7, CHF: 8, CAD: 11, DKK: 60, NOK: 85, SEK: 85,
      };
      const amount = feeByCcy[input.sourceCurrency];
      if (amount !== undefined) {
        return { amount, currency: input.sourceCurrency, parts: [input.sourceCurrency === "ISK" ? "From ISK 1,000 online foreign payment tariff (Landsbankinn FX rate additional)" : `From ${input.sourceCurrency} ${amount} (~EUR/USD 8 eq.) incoming/cross-border tariff (correspondent & FX spread additional)`] };
      }
      return { amount: 8, currency: "USD", parts: ["From USD 8 (~EUR 8) incoming/cross-border tariff (correspondent & FX spread additional)"] };
    },
    partial: true,
    missing: ["Landsbankinn's live ISK FX selling/buying rate and intermediary SWIFT charges."],
    notes: ["Landsbankinn is Iceland’s largest bank supporting online international SWIFT/SEPA transfers in ISK, EUR, USD, GBP and Nordic currencies. Illustrated at Railor's reference rate."],
  },
  {
    slug: "arion-banki", product: "Arion Bank · Iceland cross-border payments", payMethods: ["local_bank", "wire"], side: input => (input.sourceCurrency === "ISK" ? "payer" : "recipient"), taxIncluded: null, receipt: null,
    name: "Arion Bank", sourceUrl: "https://www.arionbanki.is/english/", observedAt: "2026-11-30",
    appliesTo: input => {
      const outbound = input.sourceCurrency === "ISK" && input.destinationCurrency !== "ISK" && senderCorridor(input, { countries: ["IS"] });
      const inbound = input.destinationCurrency === "ISK" && ["EUR", "USD", "GBP", "DKK", "NOK", "SEK"].includes(input.sourceCurrency) && (input.context?.country === "IS" || input.destinationCountry === "IS");
      return outbound || inbound ? null : "Arion Bank covers international transfers to and from Iceland (ISK).";
    },
    fee: input => {
      const feeByCcy: Record<string, number> = {
        ISK: 950, EUR: 8, USD: 8, GBP: 7, CHF: 8, CAD: 11, DKK: 60, NOK: 85, SEK: 85,
      };
      const amount = feeByCcy[input.sourceCurrency];
      if (amount !== undefined) {
        return { amount, currency: input.sourceCurrency, parts: [input.sourceCurrency === "ISK" ? "From ISK 950 digital foreign payment fee (Arion Bank FX spread additional)" : `From ${input.sourceCurrency} ${amount} (~EUR/USD 8 eq.) incoming/SWIFT transfer fee (FX spread additional)`] };
      }
      return { amount: 8, currency: "USD", parts: ["From USD 8 (~EUR 8) incoming/SWIFT transfer fee (FX spread additional)"] };
    },
    partial: true,
    missing: ["Arion Bank's live ISK FX spread and receiving SWIFT charge."],
    notes: ["Arion Bank offers personal and business international transfers in ISK and major European/US currencies via the Arion App and online banking. Illustrated at Railor's reference rate."],
  },
  // --- Caucasus & Eastern Europe (Georgia, Armenia, Azerbaijan, Ukraine, Serbia, Albania, Bulgaria) ---
  {
    slug: "bank-of-georgia", product: "Bank of Georgia · Georgian international transfer", payMethods: ["local_bank", "wire"], side: input => (input.sourceCurrency === "GEL" ? "payer" : "recipient"), taxIncluded: null, receipt: null,
    name: "Bank of Georgia", sourceUrl: "https://bankofgeorgia.ge/en", observedAt: "2026-11-30",
    appliesTo: input => {
      const outbound = input.sourceCurrency === "GEL" && input.destinationCurrency !== "GEL" && senderCorridor(input, { countries: ["GE"] });
      const inbound = input.destinationCurrency === "GEL" && ["USD", "EUR", "GBP", "TRY", "AMD", "AZN"].includes(input.sourceCurrency) && (input.context?.country === "GE" || input.destinationCountry === "GE");
      return outbound || inbound ? null : "Bank of Georgia covers outward GEL SWIFT wires globally and GEL/USD/EUR/GBP transfers into Georgia.";
    },
    fee: input => input.sourceCurrency === "GEL"
      ? {
        amount: Math.max(35, round(input.amount * 0.002)),
        currency: "GEL",
        parts: ["0.2% (min EUR/USD 12 / ~GEL 35) outward SWIFT fee or free/low inbound instant remittance pickup (BOG FX rate & correspondent fees additional)"],
      }
      : {
        amount: 12,
        currency: "USD",
        parts: ["0.2% (min EUR/USD 12 / ~GEL 35) outward SWIFT fee or free/low inbound instant remittance pickup (BOG FX rate & correspondent fees additional)"],
      },
    partial: true,
    missing: ["Bank of Georgia's live GEL/USD/EUR conversion spread, correspondent SHA/OUR deductions, and receiving-bank FX spread on non-USD/EUR destinations (such as INR)."],
    notes: ["Bank of Georgia supports digital mBank SWIFT wires from GEL worldwide (typically routed via USD/EUR correspondent banks for destinations like India) and instant inbound payouts in GEL, USD and EUR. Illustrated at Railor's reference rate."],
  },
  {
    slug: "tbc-bank", product: "TBC Bank · Georgia SWIFT & remittance", payMethods: ["local_bank", "wire"], side: input => (input.sourceCurrency === "GEL" ? "payer" : "recipient"), taxIncluded: null, receipt: null,
    name: "TBC Bank", sourceUrl: "https://www.tbcbank.ge/web/en", observedAt: "2026-11-30",
    appliesTo: input => {
      const outbound = input.sourceCurrency === "GEL" && input.destinationCurrency !== "GEL" && senderCorridor(input, { countries: ["GE"] });
      const inbound = input.destinationCurrency === "GEL" && ["USD", "EUR", "GBP"].includes(input.sourceCurrency) && (input.context?.country === "GE" || input.destinationCountry === "GE");
      return outbound || inbound ? null : "TBC Bank covers outward GEL SWIFT transfers worldwide and Georgia inbound remittances.";
    },
    fee: input => ({
      amount: input.sourceCurrency === "GEL" ? Math.max(35, round(input.amount * 0.002)) : 12,
      currency: input.sourceCurrency,
      parts: ["0.2% (min ~USD/EUR 12 / GEL 35) SWIFT fee or instant app remittance conversion (TBC FX spread & correspondent fees additional)"],
    }),
    partial: true,
    missing: ["TBC Bank's live GEL conversion spread, intermediary SWIFT charges, and receiving-bank FX conversion on non-USD/EUR destinations (such as INR)."],
    notes: ["TBC Bank is Georgia’s leading digital bank for outward SWIFT wires (routed via USD/EUR correspondent rails for destinations such as India) and instant inbound GEL/USD/EUR remittances. Illustrated at Railor's reference rate."],
  },
  {
    slug: "rico-express", product: "Rico Express · Caucasus remittance network", payMethods: ["local_bank", "transfer_service"], side: input => (input.sourceCurrency === "GEL" ? "payer" : "recipient"), taxIncluded: null, receipt: null,
    name: "Rico Express", sourceUrl: "https://www.rico.ge/en", observedAt: "2026-11-30",
    appliesTo: input => ["GEL", "AMD", "AZN", "USD", "EUR", "GBP", "UAH"].includes(input.destinationCurrency)
      && ["USD", "EUR", "GBP", "GEL"].includes(input.sourceCurrency)
      && input.sourceCurrency !== input.destinationCurrency
      ? null : "Rico Express covers low-cost transfers into Georgia, Armenia, Azerbaijan and Ukraine.",
    fee: input => ({ amount: round(input.amount * 0.009), currency: input.sourceCurrency, parts: ["From ~0.5%–1.0% Ricogram / Rico Express corridor fee (FX conversion additional)"] }),
    partial: true,
    missing: ["Rico Express's exact corridor payout rate and partner agent margin."],
    notes: ["Rico Express operates 24/7 cash and bank-transfer remittances across Georgia and regional Caucasus corridors. Illustrated at Railor's reference rate."],
  },
  {
    slug: "inecobank", product: "Inecobank · Armenia international transfer", payMethods: ["local_bank", "wire"], side: input => (input.sourceCurrency === "AMD" ? "payer" : "recipient"), taxIncluded: null, receipt: null,
    name: "Inecobank", sourceUrl: "https://www.inecobank.am/en", observedAt: "2026-11-30",
    appliesTo: input => {
      const outbound = input.sourceCurrency === "AMD" && input.destinationCurrency !== "AMD" && senderCorridor(input, { countries: ["AM"] });
      const inbound = input.destinationCurrency === "AMD" && ["USD", "EUR", "GBP"].includes(input.sourceCurrency) && (input.context?.country === "AM" || input.destinationCountry === "AM");
      return outbound || inbound ? null : "Inecobank covers international transfers involving Armenian Dram (AMD).";
    },
    fee: input => input.sourceCurrency === "AMD"
      ? { amount: 5_000, currency: "AMD", parts: ["From ~AMD 5,000 (~USD 12) InecoMobile international transfer fee (FX spread additional)"] }
      : { amount: 12, currency: "USD", parts: ["From ~USD 12 (~AMD 5,000) InecoMobile international transfer fee (FX spread additional)"] },
    partial: true,
    missing: ["Inecobank's live AMD FX conversion rate and correspondent wire charges."],
    notes: ["Inecobank supports SWIFT and instant mobile remittance payouts in AMD, USD and EUR across Armenia. Illustrated at Railor's reference rate."],
  },
  {
    slug: "idram", product: "Idram · Armenia wallet & remittance payout", payMethods: ["transfer_service", "local_bank"], side: "recipient", taxIncluded: null, receipt: null,
    name: "Idram", sourceUrl: "https://www.idram.am/en/", observedAt: "2026-11-30",
    appliesTo: input => input.destinationCurrency === "AMD" && ["USD", "EUR", "GBP"].includes(input.sourceCurrency)
      ? null : "Idram covers inbound international transfers into Armenian Dram (AMD) wallets.",
    fee: input => ({ amount: 0, currency: input.sourceCurrency, parts: ["0 AMD wallet crediting on supported inbound transfers (sender partner fee & AMD FX spread apply)"] }),
    partial: true,
    missing: ["Sending partner's fee and Idram/partner AMD exchange-rate margin."],
    notes: ["Idram is Armenia’s largest digital wallet and QR payment network, supporting instant AMD credits from international transfer partners. Illustrated at Railor's reference rate."],
  },
  {
    slug: "kapital-bank", product: "Kapital Bank · Azerbaijan international transfer", payMethods: ["local_bank", "wire"], side: input => (input.sourceCurrency === "AZN" ? "payer" : "recipient"), taxIncluded: null, receipt: null,
    name: "Kapital Bank", sourceUrl: "https://www.kapitalbank.az/en", observedAt: "2026-11-30",
    appliesTo: input => {
      const outbound = input.sourceCurrency === "AZN" && input.destinationCurrency !== "AZN" && senderCorridor(input, { countries: ["AZ"] });
      const inbound = input.destinationCurrency === "AZN" && ["USD", "EUR", "GBP", "TRY"].includes(input.sourceCurrency) && (input.context?.country === "AZ" || input.destinationCountry === "AZ");
      return outbound || inbound ? null : "Kapital Bank covers international transfers involving Azerbaijan (AZN).";
    },
    fee: input => input.sourceCurrency === "AZN"
      ? { amount: 25, currency: "AZN", parts: ["From ~0.3% (min ~AZN 25 / USD 15) Birbank international transfer fee (FX spread additional)"] }
      : { amount: 15, currency: "USD", parts: ["From ~0.3% (min ~USD 15 / AZN 25) Birbank international transfer fee (FX spread additional)"] },
    partial: true,
    missing: ["Kapital Bank's live AZN conversion rate and correspondent wire fees."],
    notes: ["Kapital Bank (Birbank) supports international SWIFT and card-to-card transfers in AZN, USD and EUR across Azerbaijan. Illustrated at Railor's reference rate."],
  },
  {
    slug: "privatbank", product: "PrivatBank · Ukraine international transfer", payMethods: ["local_bank", "wire", "transfer_service"], side: input => (input.sourceCurrency === "UAH" ? "payer" : "recipient"), taxIncluded: null, receipt: null,
    name: "PrivatBank", sourceUrl: "https://privatbank.ua/en", observedAt: "2026-11-30",
    appliesTo: input => {
      const outbound = input.sourceCurrency === "UAH" && input.destinationCurrency !== "UAH" && senderCorridor(input, { countries: ["UA"] });
      const inbound = input.destinationCurrency === "UAH" && ["USD", "EUR", "GBP", "PLN"].includes(input.sourceCurrency) && (input.context?.country === "UA" || input.destinationCountry === "UA");
      return outbound || inbound ? null : "PrivatBank covers transfers to and from Ukraine (UAH).";
    },
    fee: input => ({ amount: round(input.amount * 0.005), currency: input.sourceCurrency, parts: ["From 0.5%–1.0% Privat24 / SWIFT international transfer fee (FX spread additional)"] }),
    partial: true,
    missing: ["PrivatBank's live UAH exchange rate and partner-rail payout fee."],
    notes: ["PrivatBank (Privat24) is Ukraine’s largest bank for inbound SEPA, SWIFT, Western Union, Ria and card transfers into UAH accounts. Illustrated at Railor's reference rate."],
  },
  {
    slug: "monobank", product: "monobank · Ukraine SEPA & SWIFT transfer", payMethods: ["local_bank", "wire", "card"], side: input => (input.sourceCurrency === "UAH" ? "payer" : "recipient"), taxIncluded: null, receipt: null,
    name: "monobank", sourceUrl: "https://www.monobank.ua", observedAt: "2026-11-30",
    appliesTo: input => {
      const outbound = input.sourceCurrency === "UAH" && input.destinationCurrency !== "UAH" && senderCorridor(input, { countries: ["UA"] });
      const inbound = input.destinationCurrency === "UAH" && ["USD", "EUR", "GBP", "PLN"].includes(input.sourceCurrency) && (input.context?.country === "UA" || input.destinationCountry === "UA");
      return outbound || inbound ? null : "monobank covers international transfers involving Ukraine (UAH).";
    },
    fee: input => ({ amount: 0, currency: input.sourceCurrency, parts: ["0 UAH incoming SEPA/SWIFT credit fee; P2P card top-up/FX rate varies"] }),
    partial: true,
    missing: ["monobank's live UAH conversion rate and sender-side wire/card charge."],
    notes: ["monobank is Ukraine’s flagship mobile bank supporting instant UAH/USD/EUR card accounts, SEPA and inbound RIA/MoneyGram/SWIFT payouts. Illustrated at Railor's reference rate."],
  },
  {
    slug: "easypay-bg", product: "EasyPay · Bulgaria money transfer", payMethods: ["local_bank", "transfer_service"], side: input => (input.sourceCurrency === "BGN" ? "payer" : "recipient"), taxIncluded: null, receipt: null,
    name: "EasyPay Bulgaria", sourceUrl: "https://www.easypay.bg/site/?lang=en", observedAt: "2026-11-30",
    appliesTo: input => {
      const outbound = input.sourceCurrency === "BGN" && input.destinationCurrency !== "BGN" && senderCorridor(input, { countries: ["BG"] });
      const inbound = input.destinationCurrency === "BGN" && ["EUR", "USD", "GBP"].includes(input.sourceCurrency) && (input.context?.country === "BG" || input.destinationCountry === "BG");
      return outbound || inbound ? null : "EasyPay covers domestic and international transfers involving Bulgaria (BGN).";
    },
    fee: input => ({ amount: round(input.amount * 0.01), currency: input.sourceCurrency, parts: ["From ~BGN 2–1% international partner transfer tariff (FX conversion additional)"] }),
    partial: true,
    missing: ["EasyPay's live corridor FX margin and cash/account payout charge."],
    notes: ["EasyPay is Bulgaria’s nationwide payment and remittance counter network handling BGN/EUR transfers and Ria/Western Union payouts. Illustrated at Railor's reference rate."],
  },
  {
    slug: "bkt-albania", product: "BKT · Albania international transfer", payMethods: ["local_bank", "wire"], side: input => (input.sourceCurrency === "ALL" ? "payer" : "recipient"), taxIncluded: null, receipt: null,
    name: "BKT Albania", sourceUrl: "https://www.bkt.com.al/en", observedAt: "2026-11-30",
    appliesTo: input => {
      const outbound = input.sourceCurrency === "ALL" && input.destinationCurrency !== "ALL" && senderCorridor(input, { countries: ["AL"] });
      const inbound = input.destinationCurrency === "ALL" && ["EUR", "USD", "GBP", "CHF"].includes(input.sourceCurrency) && (input.context?.country === "AL" || input.destinationCountry === "AL");
      return outbound || inbound ? null : "BKT covers international transfers involving Albania (ALL).";
    },
    fee: input => input.sourceCurrency === "ALL"
      ? { amount: 1_200, currency: "ALL", parts: ["From ~ALL 1,200 / EUR 12 online international transfer fee (FX spread additional)"] }
      : { amount: 12, currency: "USD", parts: ["From ~USD/EUR 12 (~ALL 1,200) online international transfer fee (FX spread additional)"] },
    partial: true,
    missing: ["BKT Albania's live ALL exchange rate and intermediary SWIFT charges."],
    notes: ["Banka Kombëtare Tregtare (BKT) is Albania’s largest commercial bank for ALL, EUR, USD and GBP cross-border wires. Illustrated at Railor's reference rate."],
  },
  {
    slug: "otp-banka-rs", product: "OTP banka Serbia · RSD/EUR wire", payMethods: ["local_bank", "wire"], side: input => (input.sourceCurrency === "RSD" ? "payer" : "recipient"), taxIncluded: null, receipt: null,
    name: "OTP banka Serbia", sourceUrl: "https://www.otpbanka.rs/en/", observedAt: "2026-11-30",
    appliesTo: input => {
      const outbound = input.sourceCurrency === "RSD" && input.destinationCurrency !== "RSD" && senderCorridor(input, { countries: ["RS"] });
      const inbound = input.destinationCurrency === "RSD" && ["EUR", "USD", "GBP", "CHF"].includes(input.sourceCurrency) && (input.context?.country === "RS" || input.destinationCountry === "RS");
      return outbound || inbound ? null : "OTP banka Serbia covers international transfers involving Serbia (RSD).";
    },
    fee: input => input.sourceCurrency === "RSD"
      ? { amount: 1_500, currency: "RSD", parts: ["From ~0.4% (min RSD 1,500 / EUR 12) m-bank international transfer tariff (FX spread additional)"] }
      : { amount: 12, currency: "USD", parts: ["From ~0.4% (min USD/EUR 12 / RSD 1,500) m-bank international transfer tariff (FX spread additional)"] },
    partial: true,
    missing: ["OTP banka Serbia's live RSD exchange rate and nostro SWIFT fees."],
    notes: ["OTP banka is one of Serbia’s largest banks providing digital and branch FX wires in RSD, EUR, USD and CHF. Illustrated at Railor's reference rate."],
  },
  // --- Central Asia & Cambodia ---
  {
    slug: "kaspi", product: "Kaspi.kz · Kazakhstan international transfer", payMethods: ["local_bank", "transfer_service", "card"], side: input => (input.sourceCurrency === "KZT" ? "payer" : "recipient"), taxIncluded: null, receipt: null,
    name: "Kaspi.kz", sourceUrl: "https://kaspi.kz", observedAt: "2026-11-30",
    appliesTo: input => {
      const outbound = input.sourceCurrency === "KZT" && input.destinationCurrency !== "KZT" && senderCorridor(input, { countries: ["KZ"] });
      const inbound = input.destinationCurrency === "KZT" && ["USD", "EUR", "GBP", "UZS", "AZN", "GEL", "TRY"].includes(input.sourceCurrency) && (input.context?.country === "KZ" || input.destinationCountry === "KZ");
      return outbound || inbound ? null : "Kaspi.kz covers transfers involving Kazakhstan (KZT).";
    },
    fee: input => ({ amount: round(input.amount * 0.0095), currency: input.sourceCurrency, parts: ["0.95% (min KZT 200) Kaspi app international transfer fee (FX conversion rate additional)"] }),
    partial: true,
    missing: ["Kaspi.kz's live in-app KZT conversion rate."],
    notes: ["Kaspi.kz is Kazakhstan’s dominant super-app supporting instant international card and bank transfers to/from KZT. Illustrated at Railor's reference rate."],
  },
  {
    slug: "freedom-bank-kz", product: "Freedom Bank · Kazakhstan multi-currency FX", payMethods: ["local_bank", "wire", "card"], side: input => (input.sourceCurrency === "KZT" ? "payer" : "recipient"), taxIncluded: null, receipt: null,
    name: "Freedom Bank KZ", sourceUrl: "https://bankffin.kz/en", observedAt: "2026-11-30",
    appliesTo: input => {
      const outbound = input.sourceCurrency === "KZT" && input.destinationCurrency !== "KZT" && senderCorridor(input, { countries: ["KZ"] });
      const inbound = input.destinationCurrency === "KZT" && ["USD", "EUR", "GBP", "UZS", "CNY", "AED"].includes(input.sourceCurrency) && (input.context?.country === "KZ" || input.destinationCountry === "KZ");
      return outbound || inbound ? null : "Freedom Bank Kazakhstan covers KZT multi-currency transfers.";
    },
    fee: input => input.sourceCurrency === "KZT"
      ? { amount: 4_000, currency: "KZT", parts: ["0%–0.3% SWIFT / card transfer fee (in-app FX spread applies)"] }
      : { amount: 10, currency: "USD", parts: ["0%–0.3% SWIFT / card transfer fee (from ~USD 10; in-app FX spread applies)"] },
    partial: true,
    missing: ["Freedom Bank's live KZT/USD/EUR app conversion rate."],
    notes: ["Freedom Bank Kazakhstan offers multi-currency KZT/USD/EUR/CNY/AED accounts with online SWIFT and instant P2P transfers. Illustrated at Railor's reference rate."],
  },
  {
    slug: "payme-uz", product: "Payme · Uzbekistan wallet & remittance", payMethods: ["transfer_service", "card"], side: "recipient", taxIncluded: null, receipt: null,
    name: "Payme Uzbekistan", sourceUrl: "https://payme.uz", observedAt: "2026-11-30",
    appliesTo: input => input.destinationCurrency === "UZS"
      && ["USD", "EUR", "GBP", "KZT", "AED"].includes(input.sourceCurrency)
      ? null : "Payme covers inbound remittances into Uzbekistan Som (UZS) wallets and Uzcard/Humo cards.",
    fee: input => ({ amount: 0, currency: input.sourceCurrency, parts: ["0 UZS Payme crediting fee (partner sender fee and UZS FX spread apply)"] }),
    partial: true,
    missing: ["Partner sender fee and Payme/partner UZS conversion rate."],
    notes: ["Payme links directly to Uzcard and Humo bank cards in Uzbekistan for instant UZS remittance payouts. Illustrated at Railor's reference rate."],
  },
  {
    slug: "uzum-bank", product: "Uzum Bank · Uzbekistan international transfer", payMethods: ["local_bank", "transfer_service", "card"], side: input => (input.sourceCurrency === "UZS" ? "payer" : "recipient"), taxIncluded: null, receipt: null,
    name: "Uzum Bank", sourceUrl: "https://uzumbank.uz/en", observedAt: "2026-11-30",
    appliesTo: input => {
      const outbound = input.sourceCurrency === "UZS" && input.destinationCurrency !== "UZS" && senderCorridor(input, { countries: ["UZ"] });
      const inbound = input.destinationCurrency === "UZS" && ["USD", "EUR", "KZT", "GBP"].includes(input.sourceCurrency) && (input.context?.country === "UZ" || input.destinationCountry === "UZ");
      return outbound || inbound ? null : "Uzum Bank covers transfers to and from Uzbekistan (UZS).";
    },
    fee: input => ({ amount: round(input.amount * 0.01), currency: input.sourceCurrency, parts: ["0%–1.0% Uzum Bank international card/transfer fee (FX spread additional)"] }),
    partial: true,
    missing: ["Uzum Bank's live UZS FX rate and partner network fee."],
    notes: ["Uzum Bank supports digital UZS/USD accounts and cross-border Visa/Mastercard/remittance transfers in Uzbekistan. Illustrated at Railor's reference rate."],
  },
  {
    slug: "aba-bank", product: "ABA Bank · Cambodia instant & SWIFT", payMethods: ["local_bank", "wire", "transfer_service"], side: input => (input.sourceCurrency === "KHR" ? "payer" : "recipient"), taxIncluded: null, receipt: null,
    name: "ABA Bank", sourceUrl: "https://www.ababank.com", observedAt: "2026-11-30",
    appliesTo: input => {
      const outbound = input.sourceCurrency === "KHR" && input.destinationCurrency !== "KHR" && senderCorridor(input, { countries: ["KH"] });
      const inbound = input.destinationCurrency === "KHR" && ["USD", "EUR", "AUD", "GBP", "SGD", "THB"].includes(input.sourceCurrency) && (input.context?.country === "KH" || input.destinationCountry === "KH");
      return outbound || inbound ? null : "ABA Bank covers Cambodia transfers involving KHR and USD.";
    },
    fee: input => input.sourceCurrency === "KHR"
      ? { amount: 40_000, currency: "KHR", parts: ["0 KHR inbound Ria/MoneyGram/partner credit or ~USD 10–15 outward SWIFT/RIA fee (FX spread additional)"] }
      : { amount: 10, currency: "USD", parts: ["0 KHR inbound Ria/MoneyGram/partner credit or ~USD 10–15 outward SWIFT/RIA fee (FX spread additional)"] },
    partial: true,
    missing: ["ABA Bank's live KHR/USD conversion rate and correspondent wire charges."],
    notes: ["ABA Bank is Cambodia’s leading digital bank with native Ria, MoneyGram, Western Union and SWIFT integration in ABA Mobile. Illustrated at Railor's reference rate."],
  },
  {
    slug: "wing-bank", product: "Wing Bank · Cambodia remittance hub", payMethods: ["local_bank", "transfer_service"], side: input => (input.sourceCurrency === "KHR" ? "payer" : "recipient"), taxIncluded: null, receipt: null,
    name: "Wing Bank", sourceUrl: "https://www.wingbank.com.kh/en/", observedAt: "2026-11-30",
    appliesTo: input => {
      const outbound = input.sourceCurrency === "KHR" && input.destinationCurrency !== "KHR" && senderCorridor(input, { countries: ["KH"] });
      const inbound = input.destinationCurrency === "KHR" && ["USD", "THB", "KRW", "MYR", "SGD", "EUR", "GBP"].includes(input.sourceCurrency) && (input.context?.country === "KH" || input.destinationCountry === "KH");
      return outbound || inbound ? null : "Wing Bank covers inbound and outbound Cambodia remittances (KHR).";
    },
    fee: input => input.sourceCurrency === "KHR"
      ? { amount: 20_000, currency: "KHR", parts: ["From USD 5 / KHR 20,000 ASEAN/global remittance fee (Wing FX spread additional)"] }
      : { amount: 5, currency: "USD", parts: ["From USD 5 / KHR 20,000 ASEAN/global remittance fee (Wing FX spread additional)"] },
    partial: true,
    missing: ["Wing Bank's live KHR FX spread and cash-agent payout tariff."],
    notes: ["Wing Bank connects 11,000+ Cambodia agents and mobile wallets for KHR and USD inbound/outbound remittances. Illustrated at Railor's reference rate."],
  },
  // --- MENA (Tunisia, Algeria, Lebanon, Jordan) ---
  {
    slug: "flouci", product: "Flouci · Tunisia wallet & remittance", payMethods: ["transfer_service", "local_bank"], side: "recipient", taxIncluded: null, receipt: null,
    name: "Flouci", sourceUrl: "https://flouci.com", observedAt: "2026-11-30",
    appliesTo: input => input.destinationCurrency === "TND"
      && ["EUR", "USD", "GBP", "CAD", "CHF"].includes(input.sourceCurrency)
      ? null : "Flouci covers inbound remittances into Tunisian Dinar (TND) digital wallets.",
    fee: input => ({ amount: 0, currency: input.sourceCurrency, parts: ["0 TND wallet credit on supported remittance partners (sender fee & TND FX rate apply)"] }),
    partial: true,
    missing: ["Partner remittance fee and central-bank TND FX conversion spread."],
    notes: ["Flouci offers mobile bank accounts and international remittance receipt in TND across Tunisia. Illustrated at Railor's reference rate."],
  },
  {
    slug: "whish-money", product: "Whish Money · Lebanon digital transfer", payMethods: ["transfer_service"], side: input => (input.sourceCurrency === "LBP" ? "payer" : "recipient"), taxIncluded: null, receipt: null,
    name: "Whish Money", sourceUrl: "https://whish.money", observedAt: "2026-11-30",
    appliesTo: input => {
      const outbound = input.sourceCurrency === "LBP" && input.destinationCurrency !== "LBP" && senderCorridor(input, { countries: ["LB"] });
      const inbound = input.destinationCurrency === "LBP" && ["USD", "EUR", "GBP", "AED", "SAR", "CAD", "AUD"].includes(input.sourceCurrency);
      return outbound || inbound ? null : "Whish Money covers transfers involving Lebanon (LBP/USD).";
    },
    fee: input => ({ amount: round(input.amount * 0.02), currency: input.sourceCurrency, parts: ["Typically ~1%–2% international/cash payout commission (FX rate & partner charges apply)"] }),
    partial: true,
    missing: ["Whish Money's live LBP/USD corridor rate and cash-pickup tariff."],
    notes: ["Whish Money operates 1,000+ locations and mobile wallets across Lebanon for international remittances. Illustrated at Railor's reference rate."],
  },
  {
    slug: "omt-lebanon", product: "OMT Lebanon · Western Union & cash payout", payMethods: ["transfer_service"], side: "recipient", taxIncluded: null, receipt: null,
    name: "OMT Lebanon", sourceUrl: "https://www.omt.com.lb", observedAt: "2026-11-30",
    appliesTo: input => input.destinationCurrency === "LBP"
      && ["USD", "EUR", "GBP", "AED", "SAR", "CAD", "AUD"].includes(input.sourceCurrency)
      ? null : "OMT covers inbound remittances paid across Lebanon (LBP).",
    fee: input => ({ amount: 0, currency: input.sourceCurrency, parts: ["0 OMT collection fee; sender pays Western Union / partner transfer tariff & FX spread"] }),
    partial: true,
    missing: ["Sender-country transfer fee and BDL/partner LBP conversion rate."],
    notes: ["OMT is Lebanon’s nationwide remittance and Western Union payout network across 1,400+ agent locations. Illustrated at Railor's reference rate."],
  },
  {
    slug: "arab-bank", product: "Arab Bank · Jordan & MENA cross-border", payMethods: ["local_bank", "wire"], side: input => (input.sourceCurrency === "JOD" ? "payer" : "recipient"), taxIncluded: null, receipt: null,
    name: "Arab Bank", sourceUrl: "https://www.arabbank.com", observedAt: "2026-11-30",
    appliesTo: input => {
      const outbound = input.sourceCurrency === "JOD" && input.destinationCurrency !== "JOD" && senderCorridor(input, { countries: ["JO"] });
      const inbound = input.destinationCurrency === "JOD" && ["AED", "SAR", "QAR", "KWD", "BHD", "OMR", "EGP", "LBP", "USD", "EUR", "GBP"].includes(input.sourceCurrency);
      return outbound || inbound ? null : "Arab Bank covers cross-border bank transfers involving Jordan (JOD) and MENA.";
    },
    fee: input => input.sourceCurrency === "JOD"
      ? { amount: 5, currency: "JOD", parts: ["From JOD 5 / USD 10 Arabi Cross-Border transfer tariff (FX spread additional)"] }
      : { amount: 10, currency: "USD", parts: ["From JOD 5 / USD 10 Arabi Cross-Border transfer tariff (FX spread additional)"] },
    partial: true,
    missing: ["Arab Bank's live JOD FX selling rate and correspondent SWIFT fees."],
    notes: ["Arab Bank connects Jordan, UAE, Saudi Arabia, Qatar, Bahrain, Egypt and Lebanon for instant intragroup and SWIFT transfers. Illustrated at Railor's reference rate."],
  },
  {
    slug: "sg-algerie", product: "Société Générale Algérie · Algeria DZD wire", payMethods: ["local_bank", "wire"], side: input => (input.sourceCurrency === "DZD" ? "payer" : "recipient"), taxIncluded: null, receipt: null,
    name: "Société Générale Algérie", sourceUrl: "https://particuliers.societegenerale.dz", observedAt: "2026-11-30",
    appliesTo: input => {
      const outbound = input.sourceCurrency === "DZD" && input.destinationCurrency !== "DZD" && senderCorridor(input, { countries: ["DZ"] });
      const inbound = input.destinationCurrency === "DZD" && ["EUR", "USD", "GBP", "CAD"].includes(input.sourceCurrency) && (input.context?.country === "DZ" || input.destinationCountry === "DZ");
      return outbound || inbound ? null : "Société Générale Algérie covers international bank transfers involving Algeria (DZD).";
    },
    fee: input => input.sourceCurrency === "DZD"
      ? { amount: 2_500, currency: "DZD", parts: ["Published bank SWIFT transfer commission (Bank of Algeria FX rules & correspondent charges apply)"] }
      : { amount: 15, currency: "USD", parts: ["Published bank SWIFT transfer commission (from ~USD 15; Bank of Algeria FX rules & correspondent charges apply)"] },
    partial: true,
    missing: ["Official Bank of Algeria DZD exchange rate and correspondent SWIFT fees."],
    notes: ["Société Générale Algérie provides retail and corporate international SWIFT transfers in Algeria subject to Bank of Algeria regulations. Illustrated at Railor's reference rate."],
  },
  // --- Africa (Mauritius, Southern/East/Central Africa, Ethiopia, Zimbabwe) ---
  {
    slug: "mcb-mauritius", product: "MCB Mauritius · MUR international transfer", payMethods: ["local_bank", "wire"], side: input => (input.sourceCurrency === "MUR" ? "payer" : "recipient"), taxIncluded: null, receipt: null,
    name: "MCB Mauritius", sourceUrl: "https://mcb.mu", observedAt: "2026-11-30",
    appliesTo: input => {
      const outbound = input.sourceCurrency === "MUR" && input.destinationCurrency !== "MUR" && senderCorridor(input, { countries: ["MU"] });
      const inbound = input.destinationCurrency === "MUR" && ["USD", "EUR", "GBP", "ZAR", "INR", "AUD", "CAD"].includes(input.sourceCurrency) && (input.context?.country === "MU" || input.destinationCountry === "MU");
      return outbound || inbound ? null : "MCB covers international transfers involving Mauritius (MUR).";
    },
    fee: input => input.sourceCurrency === "MUR"
      ? { amount: 200, currency: "MUR", parts: ["From MUR 200 (Internet Banking / Juice) SWIFT transfer fee (MCB FX spread additional)"] }
      : { amount: 10, currency: "USD", parts: ["From MUR 200 (~USD 10) SWIFT transfer fee (MCB FX spread additional)"] },
    partial: true,
    missing: ["MCB Mauritius's live MUR FX rate and overseas correspondent bank fee."],
    notes: ["Mauritius Commercial Bank (MCB) supports Juice mobile and Internet Banking SWIFT transfers in MUR, USD, EUR, GBP, ZAR and INR. Illustrated at Railor's reference rate."],
  },
  {
    slug: "hello-paisa", product: "Hello Paisa · South Africa outbound remittance", payMethods: ["transfer_service"], taxIncluded: null, receipt: null,
    name: "Hello Paisa", sourceUrl: "https://www.hellopaisa.co.za", observedAt: "2026-11-30",
    appliesTo: input => input.sourceCurrency === "ZAR"
      && ["MWK", "MZN", "ZMW", "BWP", "ETB", "CDF", "NGN", "KES", "UGX", "TZS", "GHS", "INR", "PKR", "BDT", "USD"].includes(input.destinationCurrency)
      && senderCorridor(input, { countries: ["ZA"], personalOnly: true })
      ? null : "Hello Paisa covers personal outbound ZAR remittances from South Africa.",
    fee: input => ({ amount: round(input.amount * 0.045), currency: "ZAR", parts: ["Indicative ~4.5% corridor service fee (varies by cash/wallet/bank payout; FX spread additional)"] }),
    partial: true,
    missing: ["Hello Paisa's live ZAR exchange rate and destination payout charge."],
    notes: ["Hello Paisa (Daytona / SARB-authorised ADLA) sends cash, bank and mobile-wallet remittances across Africa and South Asia from South Africa. Illustrated at Railor's reference rate."],
  },
  {
    slug: "ecocash", product: "EcoCash · Zimbabwe mobile wallet remittance", payMethods: ["transfer_service"], side: "recipient", taxIncluded: null, receipt: null,
    name: "EcoCash Zimbabwe", sourceUrl: "https://www.ecocash.co.zw", observedAt: "2026-11-30",
    appliesTo: input => (input.destinationCountry === "ZW" || input.context?.country === "ZW")
      && ["USD", "ZWL", "ZWG"].includes(input.destinationCurrency)
      && ["USD", "GBP", "ZAR", "EUR"].includes(input.sourceCurrency)
      && input.sourceCurrency !== input.destinationCurrency
      ? null : "EcoCash covers inbound remittances into Zimbabwe USD mobile wallets.",
    fee: input => ({ amount: 0, currency: input.sourceCurrency, parts: ["0 EcoCash wallet credit fee; cash-out charges (~1.7%–2%) & partner sender fee apply"] }),
    partial: true,
    missing: ["Sender-partner transfer fee (WorldRemit/Sasai/Mukuru/Ria) and cash-out tariff."],
    notes: ["EcoCash is Zimbabwe’s largest mobile money wallet receiving international USD remittances instantly from global partners. Illustrated at Railor's reference rate."],
  },
  {
    slug: "dashen-bank", product: "Dashen Bank · Ethiopia inward & SWIFT transfer", payMethods: ["local_bank", "wire", "transfer_service"], side: input => (input.sourceCurrency === "ETB" ? "payer" : "recipient"), taxIncluded: null, receipt: null,
    name: "Dashen Bank", sourceUrl: "https://dashenbanksc.com", observedAt: "2026-12-19",
    appliesTo: input => {
      const outbound = input.sourceCurrency === "ETB" && input.destinationCurrency !== "ETB" && senderCorridor(input, { countries: ["ET"] });
      const inbound = input.destinationCurrency === "ETB" && ["USD", "EUR", "GBP", "AED", "SAR", "ZAR", "CAD"].includes(input.sourceCurrency);
      return outbound || inbound ? null : "Dashen Bank covers inbound remittances and NBE-approved outward SWIFT transfers in Ethiopia (ETB).";
    },
    fee: input => input.sourceCurrency === "ETB"
      ? { amount: 2_500, currency: "ETB", parts: ["Published Dashen Bank outward SWIFT/cable tariff + VAT (subject to NBE foreign-exchange approval)"] }
      : { amount: 0, currency: input.sourceCurrency, parts: ["0 ETB recipient credit fee via Dashen / Amole remittance partners (sender fee & NBE bank FX rate apply)"] },
    partial: true,
    missing: ["Dashen Bank's live ETB FX rate, NBE foreign-exchange allocation approval for outward transfers, and correspondent SWIFT fees."],
    notes: ["Dashen Bank (SWIFT DASHETAA) handles instant ETB inward remittances via global MTOs/Amole and NBE-approved outward SWIFT transfers for education, medical, subscription and trade payments. Illustrated at Railor's reference rate."],
  },
  {
    slug: "biat-tunisia", product: "BIAT · Tunisia SWIFT international transfer", payMethods: ["local_bank", "wire"], side: input => (input.sourceCurrency === "TND" ? "payer" : "recipient"), taxIncluded: null, receipt: null,
    name: "BIAT Tunisia", sourceUrl: "https://www.biat.com.tn", observedAt: "2026-12-19",
    appliesTo: input => {
      const outbound = input.sourceCurrency === "TND" && input.destinationCurrency !== "TND" && senderCorridor(input, { countries: ["TN"] });
      const inbound = input.destinationCurrency === "TND" && ["EUR", "USD", "GBP", "CAD", "CHF", "AED", "SAR"].includes(input.sourceCurrency) && (input.context?.country === "TN" || input.destinationCountry === "TN" || !input.destinationCountry);
      return outbound || inbound ? null : "BIAT covers international SWIFT bank transfers involving Tunisia (TND).";
    },
    fee: input => input.sourceCurrency === "TND"
      ? { amount: Math.min(300, Math.max(50, round(input.amount * 0.0015))), currency: "TND", parts: ["Published 0.15% (1.5‰, indicative min TND 50 / max TND 300) outward SWIFT transfer commission (+ SWIFT cable fee & BCT FX rules)"] }
      : { amount: 1.25, currency: "EUR", parts: ["Indicative TND 3.750 incoming SWIFT credit fee (often 0 TND for TRE diaspora accounts; sender SWIFT & FX spread separate)"] },
    partial: true,
    missing: ["BIAT's live TND exchange rate, fixed SWIFT cable fee, BCT exchange-control authorization for outward transfers, and correspondent bank charges."],
    notes: ["Banque Internationale Arabe de Tunisie (BIAT, SWIFT BIATTNTT) is Tunisia's largest private commercial bank supporting SWIFT international transfers under Banque Centrale de Tunisie rules. Illustrated at Railor's reference rate."],
  },
  {
    slug: "nbm-malawi", product: "National Bank of Malawi · MWK SWIFT wire", payMethods: ["local_bank", "wire"], side: input => (input.sourceCurrency === "MWK" ? "payer" : "recipient"), taxIncluded: null, receipt: null,
    name: "National Bank of Malawi", sourceUrl: "https://www.natbank.co.mw", observedAt: "2026-12-19",
    appliesTo: input => {
      const outbound = input.sourceCurrency === "MWK" && input.destinationCurrency !== "MWK" && senderCorridor(input, { countries: ["MW"] });
      const inbound = input.destinationCurrency === "MWK" && ["USD", "GBP", "EUR", "ZAR", "CAD", "AUD"].includes(input.sourceCurrency) && (input.context?.country === "MW" || input.destinationCountry === "MW" || !input.destinationCountry);
      return outbound || inbound ? null : "National Bank of Malawi covers international SWIFT transfers involving Malawi (MWK).";
    },
    fee: input => input.sourceCurrency === "MWK"
      ? { amount: round(input.amount * 0.0125 + 25_000), currency: "MWK", parts: ["Published ~1.0%–1.5% outward foreign transfer commission + SWIFT messaging fee (+ 17.5% VAT & 0.05% MRA levy)"] }
      : { amount: 15, currency: "USD", parts: ["Published inward SWIFT processing tariff + 17.5% VAT (NBM TT buying rate & correspondent fees separate)"] },
    partial: true,
    missing: ["National Bank of Malawi's live TT selling/buying rate, 17.5% VAT + 0.05% MRA levy, RBM exchange-control approval, and correspondent bank charges."],
    notes: ["National Bank of Malawi (NBM) processes personal and corporate outward/inward telegraphic transfers via SWIFT under Reserve Bank of Malawi exchange-control guidelines. Illustrated at Railor's reference rate."],
  },
  {
    slug: "millennium-bim", product: "Millennium bim · Mozambique MZN SWIFT wire", payMethods: ["local_bank", "wire"], side: input => (input.sourceCurrency === "MZN" ? "payer" : "recipient"), taxIncluded: null, receipt: null,
    name: "Millennium bim", sourceUrl: "https://www.millenniumbim.co.mz", observedAt: "2026-12-19",
    appliesTo: input => {
      const outbound = input.sourceCurrency === "MZN" && input.destinationCurrency !== "MZN" && senderCorridor(input, { countries: ["MZ"] });
      const inbound = input.destinationCurrency === "MZN" && ["USD", "EUR", "ZAR", "GBP", "BRL"].includes(input.sourceCurrency) && (input.context?.country === "MZ" || input.destinationCountry === "MZ" || !input.destinationCountry);
      return outbound || inbound ? null : "Millennium bim covers international SWIFT transfers involving Mozambique (MZN).";
    },
    fee: input => input.sourceCurrency === "MZN"
      ? { amount: Math.min(22_400, Math.max(1_000, round(input.amount * 0.0025))), currency: "MZN", parts: ["Published 0.25% outward SWIFT commission (min MZN 1,000, max MZN 22,400; SHA/OUR rules & IVA apply)"] }
      : { amount: 12, currency: "USD", parts: ["Published inward SWIFT handling tariff (Millennium bim FX rate & correspondent fees separate)"] },
    partial: true,
    missing: ["Millennium bim's live MZN FX conversion rate, IVA on bank commissions, Banco de Moçambique FX clearance, and correspondent SHA/OUR charges."],
    notes: ["Millennium bim (Banco Internacional de Moçambique, SWIFT BIMOMZMXXXX) offers retail and corporate international SWIFT transfers from and into Mozambique. Illustrated at Railor's reference rate."],
  },
  {
    slug: "rawbank", product: "Rawbank · DR Congo CDF & USD SWIFT wire", payMethods: ["local_bank", "wire"], side: input => (input.sourceCurrency === "CDF" ? "payer" : "recipient"), taxIncluded: null, receipt: null,
    name: "Rawbank", sourceUrl: "https://rawbank.com", observedAt: "2026-12-19",
    appliesTo: input => {
      const outbound = input.sourceCurrency === "CDF" && input.destinationCurrency !== "CDF" && senderCorridor(input, { countries: ["CD"] });
      const inbound = input.destinationCurrency === "CDF" && ["USD", "EUR", "GBP", "ZAR", "CAD"].includes(input.sourceCurrency) && (input.context?.country === "CD" || input.destinationCountry === "CD" || !input.destinationCountry);
      return outbound || inbound ? null : "Rawbank covers international SWIFT transfers involving DR Congo (CDF/USD).";
    },
    fee: input => input.sourceCurrency === "CDF"
      ? { amount: Math.max(140_000, round(input.amount * 0.01)), currency: "CDF", parts: ["Published ~1.0% outward SWIFT transfer commission (min USD 50 eq.; + SWIFT message & 0.2% RSC fee)"] }
      : { amount: 25, currency: "USD", parts: ["Published inward SWIFT processing tariff (Rawbank CDF/USD rate & correspondent bank charges separate)"] },
    partial: true,
    missing: ["Rawbank's live CDF/USD exchange rate, fixed SWIFT MT103 fee, 0.2% RSC charge, and intermediary correspondent fees."],
    notes: ["Rawbank (SWIFT RAWBCDKI) is DR Congo's leading commercial bank offering personal and corporate SWIFT international transfers via Rawbank Online and branches. Illustrated at Railor's reference rate."],
  },
  {
    slug: "afriland-first-bank", product: "Afriland First Bank · Cameroon XAF SWIFT wire", payMethods: ["local_bank", "wire"], side: input => (input.sourceCurrency === "XAF" ? "payer" : "recipient"), taxIncluded: null, receipt: null,
    name: "Afriland First Bank", sourceUrl: "https://www.afrilandfirstbank.com", observedAt: "2026-12-19",
    appliesTo: input => {
      const outbound = input.sourceCurrency === "XAF" && input.destinationCurrency !== "XAF" && senderCorridor(input, { countries: ["CM"] });
      const inbound = input.destinationCurrency === "XAF" && ["EUR", "USD", "GBP", "CAD", "CHF"].includes(input.sourceCurrency) && (input.context?.country === "CM" || input.destinationCountry === "CM" || !input.destinationCountry);
      return outbound || inbound ? null : "Afriland First Bank covers international SWIFT transfers involving Cameroon (XAF).";
    },
    fee: input => input.sourceCurrency === "XAF"
      ? { amount: Math.max(15_000, round(input.amount * 0.0075)), currency: "XAF", parts: ["Indicative 0.5%–1.0% outward SWIFT commission + SWIFT cable fee (subject to BEAC/CEMAC FX rules)"] }
      : { amount: 15, currency: "EUR", parts: ["Published inward SWIFT handling tariff (EUR/XAF pegged at 655.957; non-EUR FX spread & correspondent fees separate)"] },
    partial: true,
    missing: ["Afriland First Bank's exact branch SWIFT cable tariff, BEAC foreign-exchange clearance for outward transfers, and correspondent SHA/OUR charges."],
    notes: ["Afriland First Bank (SWIFT CCEICMCX) is Cameroon's largest domestic commercial bank, processing retail and corporate SWIFT transfers under BEAC/CEMAC rules. Illustrated at Railor's reference rate."],
  },
  {
    slug: "chapa-et", product: "Chapa · Ethiopia payment & diaspora rail", payMethods: ["transfer_service", "local_bank"], side: "recipient", taxIncluded: null, receipt: null,
    name: "Chapa Ethiopia", sourceUrl: "https://chapa.co", observedAt: "2026-11-30",
    appliesTo: input => input.destinationCurrency === "ETB"
      && ["USD", "EUR", "GBP", "CAD"].includes(input.sourceCurrency)
      && input.context?.profile !== "personal"
      ? null : "Chapa covers international payments and payouts into Ethiopia (ETB).",
    fee: input => ({ amount: round(input.amount * 0.03), currency: input.sourceCurrency, parts: ["Indicative 2.5%–3.5% international card/checkout processing fee (ETB FX rate applies)"] }),
    partial: true,
    missing: ["Chapa's live ETB settlement rate and corridor payout fee."],
    notes: ["Chapa connects international card and diaspora payments directly into Ethiopian bank accounts and mobile wallets. Illustrated at Railor's reference rate."],
  },
  {
    slug: "airtel-money", product: "Airtel Money Africa · mobile wallet payout", payMethods: ["transfer_service"], side: "recipient", taxIncluded: null, receipt: null,
    name: "Airtel Money", sourceUrl: "https://www.airtel.africa", observedAt: "2026-11-30",
    appliesTo: input => ["MWK", "ZMW", "CDF", "UGX", "TZS", "KES", "RWF", "XAF", "NGN"].includes(input.destinationCurrency)
      && ["USD", "GBP", "EUR", "ZAR", "AED", "CAD"].includes(input.sourceCurrency)
      ? null : "Airtel Money covers instant mobile-money remittance payouts across Sub-Saharan Africa.",
    fee: input => ({ amount: 0, currency: input.sourceCurrency, parts: ["0 Airtel Money inbound credit fee; partner sender fee & FX margin apply"] }),
    partial: true,
    missing: ["Remittance partner transfer fee and mobile wallet cash-out tariff."],
    notes: ["Airtel Money receives instant international wallet transfers across Malawi (MWK), Zambia (ZMW), DR Congo (CDF), Uganda, Tanzania, Kenya, Rwanda and Gabon. Illustrated at Railor's reference rate."],
  },
  // --- Latin America & Caribbean (Jamaica, Dominican Republic, Costa Rica, Guatemala, Honduras, Panama, Bolivia, Paraguay, Uruguay) ---
  {
    slug: "jn-money", product: "JN Money · Jamaica & Caribbean remittance", payMethods: ["local_bank", "transfer_service"], taxIncluded: null, receipt: null,
    name: "JN Money", sourceUrl: "https://www.jnmoneyonline.com", observedAt: "2026-11-30",
    appliesTo: input => ["USD", "GBP", "CAD"].includes(input.sourceCurrency)
      && ["JMD", "DOP", "GHS", "NGN", "GBP", "USD", "CAD"].includes(input.destinationCurrency)
      && input.sourceCurrency !== input.destinationCurrency
      && senderCorridor(input, { countries: ["US", "GB", "CA"], personalOnly: true })
      ? null : "JN Money covers remittances from the US, UK and Canada into Jamaica and partner corridors.",
    fee: input => ({ amount: input.sourceCurrency === "GBP" ? 3 : 4.99, currency: input.sourceCurrency, parts: [`From ${input.sourceCurrency} 3–5 online transfer fee (FX spread additional)`] }),
    partial: true,
    missing: ["JN Money's live JMD exchange rate and card vs bank-funding fee."],
    notes: ["JN Money Online (Jamaica National Group) sends directly to JN Bank accounts, JN Money cards and cash-pickup outlets across Jamaica. Illustrated at Railor's reference rate."],
  },
  {
    slug: "caribe-express", product: "Caribe Express · Dominican Republic remittance", payMethods: ["local_bank", "transfer_service"], side: "recipient", taxIncluded: null, receipt: null,
    name: "Caribe Express", sourceUrl: "https://www.caribeexpress.com.do", observedAt: "2026-11-30",
    appliesTo: input => input.destinationCurrency === "DOP"
      && ["USD", "EUR", "GBP", "CAD"].includes(input.sourceCurrency)
      ? null : "Caribe Express covers inbound remittances paid across the Dominican Republic (DOP).",
    fee: input => ({ amount: round(input.amount * 0.06), currency: input.sourceCurrency, parts: ["Published 6.00% international remittance commission (DOP FX rate additional)"] }),
    partial: true,
    missing: ["Caribe Express's live DOP exchange-rate spread."],
    notes: ["Caribe Express operates 200+ branches and home delivery across the Dominican Republic for international DOP/USD payouts. Illustrated at Railor's reference rate."],
  },
  {
    slug: "bac-credomatic", product: "BAC Credomatic · Central America transfer", payMethods: ["local_bank", "wire"], side: input => (["CRC", "GTQ", "HNL", "PAB"].includes(input.sourceCurrency) ? "payer" : "recipient"), taxIncluded: null, receipt: null,
    name: "BAC Credomatic", sourceUrl: "https://www.baccredomatic.com", observedAt: "2026-11-30",
    appliesTo: input => {
      const home = ["CRC", "GTQ", "HNL", "PAB"];
      const countries = ["CR", "GT", "HN", "PA", "SV", "NI"];
      const outbound = home.includes(input.sourceCurrency) && input.destinationCurrency !== input.sourceCurrency && senderCorridor(input, { countries });
      const inbound = home.includes(input.destinationCurrency) && input.sourceCurrency !== input.destinationCurrency;
      return outbound || inbound ? null : "BAC Credomatic covers regional & SWIFT bank transfers across Costa Rica, Guatemala, Honduras and Panama.";
    },
    fee: () => ({ amount: 15, currency: "USD", parts: ["From ~USD 15–30 regional/SWIFT transfer tariff (FX spread additional)"] }),
    partial: true,
    missing: ["BAC Credomatic's live country FX selling rate and correspondent bank fees."],
    notes: ["BAC Credomatic connects Costa Rica (CRC), Guatemala (GTQ), Honduras (HNL), El Salvador and Panama (USD/PAB) with instant AmeriTransfer and SWIFT rails. Illustrated at Railor's reference rate."],
  },
  {
    slug: "meru", product: "Meru · LatAm USD account & local payout", payMethods: ["local_bank", "transfer_service"], side: "recipient", taxIncluded: null, receipt: null,
    name: "Meru", sourceUrl: "https://www.getmeru.com", observedAt: "2026-11-30",
    appliesTo: input => ["USD", "EUR"].includes(input.sourceCurrency)
      && ["BOB", "PYG", "CRC", "PAB", "UYU", "DOP", "GTQ", "HNL", "PEN", "COP", "MXN", "ARS", "BRL"].includes(input.destinationCurrency)
      ? null : "Meru covers USD/EUR-to-LatAm local bank payouts including Bolivia, Paraguay, Costa Rica and Uruguay.",
    fee: input => ({ amount: round(input.amount * 0.01), currency: input.sourceCurrency, parts: ["Indicative ~1.0% withdrawal/FX conversion fee (varies by destination country)"] }),
    partial: true,
    missing: ["Meru's live local corridor FX rate and payout rail fee."],
    notes: ["Meru provides multi-currency USD/EUR accounts and local bank withdrawals across Latin America including Bolivia (BOB), Paraguay (PYG), Costa Rica (CRC), Panama (PAB) and Uruguay (UYU). Illustrated at Railor's reference rate."],
  },
  {
    slug: "banesco-panama", product: "Banesco Panamá · Panama SWIFT & ACH", payMethods: ["local_bank", "wire"], side: input => (input.sourceCurrency === "PAB" || (input.context?.direction === "send" && input.context.country === "PA") ? "payer" : "recipient"), taxIncluded: null, receipt: null,
    name: "Banesco Panamá", sourceUrl: "https://www.banesco.com.pa", observedAt: "2026-11-30",
    appliesTo: input => {
      const outbound = (input.sourceCurrency === "PAB" || (input.sourceCurrency === "USD" && input.context?.direction === "send" && input.context.country === "PA"))
        && input.destinationCurrency !== input.sourceCurrency
        && senderCorridor(input, { countries: ["PA"] });
      const inbound = (input.destinationCurrency === "PAB" || (input.destinationCurrency === "USD" && ["EUR", "COP", "CRC"].includes(input.sourceCurrency) && (input.context?.country === "PA" || input.destinationCountry === "PA")))
        && ["PAB", "USD", "EUR", "COP", "CRC"].includes(input.sourceCurrency)
        && input.sourceCurrency !== input.destinationCurrency
        && (input.destinationCurrency === "PAB" ? (input.context?.country === "PA" || input.destinationCountry === "PA" || !input.destinationCountry) : true);
      return outbound || inbound ? null : "Banesco Panamá covers Panamanian Balboa (PAB/USD) international transfers.";
    },
    fee: () => ({ amount: 25, currency: "USD", parts: ["From ~USD 25–35 international wire tariff + ITBMS (FX rate applies if non-USD/PAB)"] }),
    partial: true,
    missing: ["Correspondent SWIFT wire fees and live FX rate on non-USD pairs."],
    notes: ["Banesco Panamá handles domestic ACH/PAB (1:1 pegged to USD) and international SWIFT transfers in Panama. Illustrated at Railor's reference rate."],
  },
  {
    slug: "banco-popular-do", product: "Banco Popular Dominicano · DOP & USD SWIFT wire", payMethods: ["local_bank", "wire"], side: input => (input.sourceCurrency === "DOP" ? "payer" : "recipient"), taxIncluded: null, receipt: null,
    name: "Banco Popular Dominicano", sourceUrl: "https://popularenlinea.com", observedAt: "2026-12-19",
    appliesTo: input => {
      const outbound = input.sourceCurrency === "DOP" && input.destinationCurrency !== "DOP" && senderCorridor(input, { countries: ["DO"] });
      const inbound = input.destinationCurrency === "DOP" && ["USD", "EUR", "GBP", "CAD"].includes(input.sourceCurrency) && (input.context?.country === "DO" || input.destinationCountry === "DO" || !input.destinationCountry);
      return outbound || inbound ? null : "Banco Popular Dominicano covers international SWIFT transfers involving the Dominican Republic (DOP).";
    },
    fee: input => input.sourceCurrency === "DOP"
      ? { amount: 60, currency: "USD", parts: ["Published USD 60 digital outward SWIFT fee (USD 100 branch; USD 5 Central America regional; DOP FX rate separate)"] }
      : { amount: 12, currency: "USD", parts: ["Published USD 12 / EUR 12 incoming international SWIFT credit fee (DOP FX rate & correspondent fees separate)"] },
    partial: true,
    missing: ["Banco Popular Dominicano's live DOP FX conversion spread and overseas correspondent SWIFT charges."],
    notes: ["Banco Popular Dominicano (SWIFT BPDODOSXXXX) is the Dominican Republic's largest private bank, publishing USD 60 online outward SWIFT and USD 12 inward SWIFT tariffs. Illustrated at Railor's reference rate."],
  },
  {
    slug: "ncb-jamaica", product: "NCB Jamaica · JMD & USD international wire", payMethods: ["local_bank", "wire"], side: input => (input.sourceCurrency === "JMD" ? "payer" : "recipient"), taxIncluded: true, receipt: null,
    name: "NCB Jamaica", sourceUrl: "https://www.jncb.com", observedAt: "2026-12-19",
    appliesTo: input => {
      const outbound = input.sourceCurrency === "JMD" && input.destinationCurrency !== "JMD" && senderCorridor(input, { countries: ["JM"] });
      const inbound = input.destinationCurrency === "JMD" && ["USD", "GBP", "CAD", "EUR"].includes(input.sourceCurrency) && (input.context?.country === "JM" || input.destinationCountry === "JM" || !input.destinationCountry);
      return outbound || inbound ? null : "NCB Jamaica covers international SWIFT wire transfers involving Jamaica (JMD).";
    },
    fee: input => input.sourceCurrency === "JMD"
      ? { amount: 3_000, currency: "JMD", parts: ["Published JMD 3,000 online outward wire fee incl. GCT (NCB FX selling rate & intermediary bank fees separate)"] }
      : { amount: 25, currency: "USD", parts: ["Published USD 25 inward international wire fee (NCB FX buying rate & intermediary fees separate)"] },
    partial: true,
    missing: ["NCB Jamaica's live JMD FX selling/buying spread and overseas correspondent bank wire charges."],
    notes: ["National Commercial Bank (NCB) Jamaica publishes JMD 3,000 online outward international wire fees (GCT included) and USD 25 inward wire fees for personal and business accounts. Illustrated at Railor's reference rate."],
  },
  {
    slug: "banco-bisa", product: "Banco BISA · Bolivia BOB & USD SWIFT wire", payMethods: ["local_bank", "wire"], side: input => (input.sourceCurrency === "BOB" ? "payer" : "recipient"), taxIncluded: null, receipt: null,
    name: "Banco BISA", sourceUrl: "https://www.bisa.com", observedAt: "2026-12-19",
    appliesTo: input => {
      const outbound = input.sourceCurrency === "BOB" && input.destinationCurrency !== "BOB" && senderCorridor(input, { countries: ["BO"] });
      const inbound = input.destinationCurrency === "BOB" && ["USD", "EUR", "GBP", "CLP", "PEN", "BRL", "ARS"].includes(input.sourceCurrency) && (input.context?.country === "BO" || input.destinationCountry === "BO" || !input.destinationCountry);
      return outbound || inbound ? null : "Banco BISA covers international SWIFT wire transfers involving Bolivia (BOB).";
    },
    fee: input => input.sourceCurrency === "BOB"
      ? { amount: 35, currency: "USD", parts: ["Published Banco BISA outward SWIFT commission & cable tariff via e-BISA (ASFI/BCB FX liquidity & spread separate)"] }
      : { amount: 25, currency: "USD", parts: ["Published Banco BISA inward SWIFT commission (correspondent charges & BOB FX spread separate)"] },
    partial: true,
    missing: ["Banco BISA's live BOB/USD FX rate, ASFI/BCB foreign-currency availability rules, and correspondent bank wire charges."],
    notes: ["Banco BISA S.A. (SWIFT BANIBOLX) supports personal and corporate SWIFT international transfers via e-BISA with online correspondent fee tracking (Rastreo Bisa). Illustrated at Railor's reference rate."],
  },
  {
    slug: "itau-paraguay", product: "Banco Itaú Paraguay · PYG & USD SWIFT wire", payMethods: ["local_bank", "wire"], side: input => (input.sourceCurrency === "PYG" ? "payer" : "recipient"), taxIncluded: null, receipt: null,
    name: "Banco Itaú Paraguay", sourceUrl: "https://www.itau.com.py", observedAt: "2026-12-19",
    appliesTo: input => {
      const outbound = input.sourceCurrency === "PYG" && input.destinationCurrency !== "PYG" && senderCorridor(input, { countries: ["PY"] });
      const inbound = input.destinationCurrency === "PYG" && ["USD", "EUR", "BRL", "ARS", "UYU"].includes(input.sourceCurrency) && (input.context?.country === "PY" || input.destinationCountry === "PY" || !input.destinationCountry);
      return outbound || inbound ? null : "Banco Itaú Paraguay covers international SWIFT wire transfers involving Paraguay (PYG).";
    },
    fee: input => input.sourceCurrency === "PYG"
      ? { amount: 55, currency: "USD", parts: ["Indicative USD 33 outward commission + USD 22 SWIFT fee per Itaú Paraguay Tasas y Tarifas (PYG FX spread separate)"] }
      : { amount: 38.5, currency: "USD", parts: ["Indicative USD 38.50 incoming SWIFT transfer fee (PYG FX spread & intermediary charges separate)"] },
    partial: true,
    missing: ["Banco Itaú Paraguay's live PYG/USD FX spread, IVA, and overseas intermediary bank fees."],
    notes: ["Banco Itaú Paraguay (SWIFT UBBRPYPXXXX) handles retail and corporate SWIFT transfers from and into Paraguay with published Tasas y Tarifas schedules. Illustrated at Railor's reference rate."],
  },
  // --- Global Lowest-Cost Spot FX, Major Global/Regional Banks, Remittance Leaders & Mobile Wallets ---
  {
    slug: "interactive-brokers", product: "Interactive Brokers · Spot FX conversion", payMethods: ["local_bank", "wire"], taxIncluded: null, receipt: null,
    name: "Interactive Brokers (IBKR)", sourceUrl: "https://www.interactivebrokers.com/en/pricing/commissions-spot-currencies.php", observedAt: "2026-11-30",
    appliesTo: input => {
      const supported = ["USD", "EUR", "GBP", "CAD", "AUD", "NZD", "CHF", "JPY", "SGD", "HKD", "MXN", "SEK", "NOK", "DKK", "PLN", "HUF", "CZK", "ZAR", "ILS", "AED", "SAR", "TRY", "CNY"];
      return supported.includes(input.sourceCurrency) && supported.includes(input.destinationCurrency) && input.sourceCurrency !== input.destinationCurrency
        ? null : "Interactive Brokers spot FX conversion covers 23 major global currencies.";
    },
    fee: input => {
      const minByCcy: Record<string, number> = {
        USD: 2, EUR: 2, GBP: 1.6, CAD: 2.75, AUD: 3.1, NZD: 3.4, CHF: 1.8, JPY: 310,
        SGD: 2.7, HKD: 15.6, MXN: 40, SEK: 21, NOK: 22, DKK: 14, PLN: 8, HUF: 750,
        CZK: 47, ZAR: 36, ILS: 7.4, AED: 7.35, SAR: 7.5, TRY: 70, CNY: 14.5,
      };
      const min = minByCcy[input.sourceCurrency] ?? 2;
      const amt = round(Math.max(min, input.amount * 0.00002));
      return { amount: amt, currency: input.sourceCurrency, parts: [`0.002% (0.2 bps) manual spot FX commission, min ${input.sourceCurrency} ${min} (interbank rate; 1 free monthly withdrawal)`] };
    },
    partial: true,
    missing: ["Interbank bid-ask spread (~0.1 pip) and IBKR brokerage account eligibility (not a pure remittance service)."],
    notes: ["Interactive Brokers routes manual spot FX conversions at institutional interbank spreads for 0.002% (min USD 2 eq.), with 1 free monthly withdrawal; automated currency conversions carry 0.03% spread. Illustrated at Railor's reference rate."],
  },
  {
    slug: "hsbc-global-money", product: "HSBC Global Money · multi-currency transfer", payMethods: ["local_bank", "wire"], side: "payer", taxIncluded: null, receipt: null,
    name: "HSBC Global Money", sourceUrl: "https://www.hsbc.com", observedAt: "2026-11-30",
    appliesTo: input => {
      const supported = ["USD", "GBP", "EUR", "HKD", "SGD", "AUD", "CAD", "AED", "INR", "MYR", "MXN", "CNY", "JPY", "CHF", "NZD", "PHP", "THB", "SAR", "QAR", "ZAR"];
      return supported.includes(input.sourceCurrency) && supported.includes(input.destinationCurrency)
        && input.sourceCurrency !== input.destinationCurrency && senderCorridor(input)
        ? null : "HSBC Global Money covers international bank transfers across HSBC's 20+ supported currencies.";
    },
    fee: input => ({ amount: 0, currency: input.sourceCurrency, parts: ["0 HSBC Global Money transfer fee (HSBC retail FX spread additional)"] }),
    partial: true,
    missing: ["HSBC Global Money's live retail FX conversion spread and any third-party receiving bank fee."],
    notes: ["HSBC Global Money offers fee-free digital transfers across major HSBC markets in 20+ currencies; FX conversion uses HSBC's live in-app rate. Illustrated at Railor's reference rate."],
  },
  {
    slug: "dbs-remit", product: "DBS Remit · Singapore overseas transfer", payMethods: ["local_bank"], side: "payer", taxIncluded: null, receipt: null,
    name: "DBS Remit", sourceUrl: "https://www.dbs.com.sg/personal/deposits/pay-with-ease/international-transfers", observedAt: "2026-11-30",
    appliesTo: input => input.sourceCurrency === "SGD" && input.destinationCurrency !== "SGD"
      && senderCorridor(input, { countries: ["SG"] })
      ? null : "DBS Remit covers online SGD outward transfers to 50+ destinations.",
    fee: () => ({ amount: 0, currency: "SGD", parts: ["SGD 0 DBS Remit transfer fee on eligible online corridors (DBS FX rate additional)"] }),
    partial: true,
    missing: ["DBS Remit's live retail FX rate spread and any correspondent bank fee on non-covered routes."],
    notes: ["DBS Remit offers same-day SGD 0-transfer-fee online remittances via DBS digibank across 50+ destinations with DBS's published FX rate. Illustrated at Railor's reference rate."],
  },
  {
    slug: "ocbc", product: "OCBC Bank · Digital overseas transfer", payMethods: ["local_bank", "wire"], side: "payer", taxIncluded: null, receipt: null,
    name: "OCBC Bank", sourceUrl: "https://www.ocbc.com/personal-banking/digital-banking/overseas-funds-transfer", observedAt: "2026-11-30",
    appliesTo: input => input.sourceCurrency === "SGD" && input.destinationCurrency !== "SGD"
      && senderCorridor(input, { countries: ["SG"] })
      ? null : "OCBC Bank covers digital SGD outward transfers from Singapore.",
    fee: () => ({ amount: 0, currency: "SGD", parts: ["SGD 0 online digital commission & cable fee (OCBC FX rate & agent bank fees separate)"] }),
    partial: true,
    missing: ["OCBC Bank's live FX conversion spread and optional agent/correspondent bank charges."],
    notes: ["OCBC waives digital commission and cable fees for online overseas funds transfers via OCBC Digital (branch/phone transfers carry 1/8% min SGD 10 + SGD 20 cable). Illustrated at Railor's reference rate."],
  },
  {
    slug: "uob", product: "UOB Bank · Singapore overseas TT", payMethods: ["local_bank", "wire"], side: "payer", taxIncluded: null, receipt: null,
    name: "UOB Bank", sourceUrl: "https://www.uob.com.sg/personal/digital-banking/payments/overseas-funds-transfer.page", observedAt: "2026-11-30",
    appliesTo: input => input.sourceCurrency === "SGD" && input.destinationCurrency !== "SGD"
      && senderCorridor(input, { countries: ["SG"] })
      ? null : "UOB Bank covers online SGD outward telegraphic transfers from Singapore.",
    fee: () => ({ amount: 20, currency: "SGD", parts: ["From SGD 20 outward telegraphic transfer handling fee (FX spread & agent fees separate)"] }),
    partial: true,
    missing: ["UOB's live telegraphic transfer FX rate and correspondent/agent bank fee."],
    notes: ["UOB Singapore provides international telegraphic transfers via UOB TMRW and Personal Internet Banking. Illustrated at Railor's reference rate."],
  },
  {
    slug: "cibc-global-money", product: "CIBC Global Money Transfer · CAD overseas", payMethods: ["local_bank"], side: "payer", taxIncluded: null, receipt: null,
    name: "CIBC Global Money Transfer", sourceUrl: "https://www.cibc.com/en/personal-banking/ways-to-bank/sending-receiving-wire-transfers/global-money-transfer.html", observedAt: "2026-11-30",
    appliesTo: input => input.sourceCurrency === "CAD" && input.destinationCurrency !== "CAD"
      && senderCorridor(input, { countries: ["CA"] })
      ? null : "CIBC Global Money Transfer covers online CAD outward transfers to 130+ countries.",
    fee: () => ({ amount: 0, currency: "CAD", parts: ["CAD 0 CIBC Global Money transfer fee online (CIBC FX spread additional)"] }),
    partial: true,
    missing: ["CIBC's live retail FX exchange-rate markup and any intermediary bank deduction."],
    notes: ["CIBC Global Money Transfer sends fee-free digital CAD transfers to 130+ countries from CIBC Online and Mobile Banking with FX margin built into the CIBC rate. Illustrated at Railor's reference rate."],
  },
  {
    slug: "td-global-transfer", product: "TD Global Transfer · CAD overseas", payMethods: ["local_bank"], side: "payer", taxIncluded: null, receipt: null,
    name: "TD Global Transfer", sourceUrl: "https://www.td.com/ca/en/personal-banking/solutions/ways-to-pay-and-send-money/td-global-transfer", observedAt: "2026-11-30",
    appliesTo: input => input.sourceCurrency === "CAD" && input.destinationCurrency !== "CAD"
      && senderCorridor(input, { countries: ["CA"] })
      ? null : "TD Global Transfer covers online CAD outward transfers from Canada.",
    fee: () => ({ amount: 0, currency: "CAD", parts: ["CAD 0 TD Global Transfer fee on eligible online corridors (TD FX spread additional)"] }),
    partial: true,
    missing: ["TD's live retail FX conversion spread and any recipient bank fee."],
    notes: ["TD Global Transfer sends CAD online from TD Canada Trust accounts via international bank deposit, Visa Direct, or Western Union cash pickup with no TD transfer fee on eligible corridors. Illustrated at Railor's reference rate."],
  },
  {
    slug: "commbank", product: "CommBank · Australia international money transfer", payMethods: ["local_bank", "wire"], side: "payer", taxIncluded: null, receipt: null,
    name: "CommBank", sourceUrl: "https://www.commbank.com.au/international/international-money-transfers.html", observedAt: "2026-11-30",
    appliesTo: input => input.sourceCurrency === "AUD" && input.destinationCurrency !== "AUD"
      && senderCorridor(input, { countries: ["AU"] })
      ? null : "CommBank covers online AUD outward transfers from Australia.",
    fee: () => ({ amount: 0, currency: "AUD", parts: ["AUD 0 NetBank/App fee for foreign-currency transfers (AUD 30 branch/AUD-to-AUD; CommBank FX spread additional)"] }),
    partial: true,
    missing: ["CommBank's live retail FX rate margin and optional intermediary fee coverage."],
    notes: ["Commonwealth Bank (CommBank) waives online transfer fees when converting AUD into foreign currency via NetBank or the CommBank App. Illustrated at Railor's reference rate."],
  },
  {
    slug: "anz", product: "ANZ · Australia international money transfer", payMethods: ["local_bank", "wire"], side: "payer", taxIncluded: null, receipt: null,
    name: "ANZ", sourceUrl: "https://www.anz.com.au/personal/bank-accounts/international-services/send-money-overseas/", observedAt: "2026-11-30",
    appliesTo: input => input.sourceCurrency === "AUD" && input.destinationCurrency !== "AUD"
      && senderCorridor(input, { countries: ["AU"] })
      ? null : "ANZ covers online AUD outward transfers from Australia.",
    fee: () => ({ amount: 0, currency: "AUD", parts: ["AUD 0 online foreign-currency transfer fee (ANZ FX spread & correspondent charges separate)"] }),
    partial: true,
    missing: ["ANZ's live retail FX exchange-rate markup and any overseas correspondent bank deduction."],
    notes: ["ANZ charges AUD 0 ANZ transfer fee when sending foreign currency online via ANZ Internet Banking or the ANZ App (up to AUD 18 when sent in AUD; branch/phone fees higher). Illustrated at Railor's reference rate."],
  },
  {
    slug: "maybank", product: "Maybank · Online wire", payMethods: ["wire"], side: "payer", taxIncluded: true, receipt: null,
    name: "Maybank", sourceUrl: MAYBANK_BIZ, observedAt: "2026-12-25",
    appliesTo: input => maybankWireFee(input) ? null : "Maybank online wires require a Malaysian account and a supported foreign currency.",
    fee: maybankWireFee, partial: true, feeOnly: true,
    missing: ["Maybank’s FX rate, agent charges and any deductions by the receiving bank."],
    notes: ["Confirm the remaining daily limit and whether the sender or recipient pays the other banks."],
  },
  {
    slug: "standard-chartered", product: "Standard Chartered · SC Remit", payMethods: ["local_bank", "wire"], side: "payer", taxIncluded: null, receipt: null,
    name: "Standard Chartered", sourceUrl: "https://www.sc.com", observedAt: "2026-12-19",
    appliesTo: input => ["SGD", "HKD", "AED", "GBP", "USD", "INR", "MYR", "KES", "NGN", "PKR", "BDT", "TWD", "KRW", "CNY", "VND", "IDR", "LKR", "NPR", "BHD", "QAR", "OMR", "JOD", "EGP", "GHS", "UGX", "TZS", "ZMW", "BWP"].includes(input.sourceCurrency)
      && input.sourceCurrency !== input.destinationCurrency && senderCorridor(input)
      ? null : "Standard Chartered SC Remit covers digital cross-border transfers across Asia, Africa, Middle East and Europe.",
    fee: input => ({ amount: 0, currency: input.sourceCurrency, parts: ["0 promotional SC Remit online transfer fee on eligible corridors (standard wire fees & FX spread separate)"] }),
    partial: true,
    missing: ["Standard Chartered's market-specific SC Remit / SWIFT fee and live retail FX spread."],
    notes: ["Standard Chartered SC Remit offers digital cross-border bank transfers across 30+ countries via SC Mobile, with promotional zero transfer fees on select corridors and account tiers. Illustrated at Railor's reference rate."],
  },
  {
    slug: "intermex", product: "Intermex · US international money transfer", payMethods: ["local_bank", "card", "transfer_service"], taxIncluded: null, receipt: null,
    name: "Intermex", sourceUrl: "https://www.intermexonline.com", observedAt: "2026-12-19",
    appliesTo: input => input.sourceCurrency === "USD"
      && ["MXN", "GTQ", "HNL", "DOP", "JMD", "COP", "PEN", "CRC", "BRL", "ARS", "CLP", "BOB", "PYG", "UYU", "NGN", "GHS", "KES", "XOF", "XAF", "UGX", "PHP", "INR"].includes(input.destinationCurrency)
      && senderCorridor(input, { countries: ["US"], personalOnly: true })
      ? null : "Intermex covers personal USD remittances to Latin America, Africa and Asia.",
    fee: () => ({ amount: 2.99, currency: "USD", parts: ["From USD 2.99 online transfer fee ($0 first-transfer offers often available; FX spread additional)"] }),
    partial: true,
    missing: ["Intermex's live corridor exchange-rate spread and card vs bank-funding fee difference."],
    notes: ["Intermex sends personal transfers from the US to 60+ countries across Mexico, Central/South America, Caribbean, Africa and Asia with cash pickup and direct bank payout. Illustrated at Railor's reference rate."],
  },
  {
    slug: "viamericas", product: "Viamericas · US international remittance", payMethods: ["local_bank", "card", "transfer_service"], taxIncluded: null, receipt: null,
    name: "Viamericas", sourceUrl: "https://www.viamericas.com", observedAt: "2026-12-19",
    appliesTo: input => input.sourceCurrency === "USD"
      && ["MXN", "GTQ", "HNL", "DOP", "JMD", "COP", "PEN", "BRL", "CRC", "BOB", "PYG", "UYU", "PHP", "INR", "PKR", "BDT", "NPR", "VND", "NGN", "GHS", "KES"].includes(input.destinationCurrency)
      && senderCorridor(input, { countries: ["US"], personalOnly: true })
      ? null : "Viamericas covers personal USD remittances to Latin America, Asia and Africa.",
    fee: () => ({ amount: 3.99, currency: "USD", parts: ["From USD 3.99 standard online transfer fee (varies by payout method; FX spread additional)"] }),
    partial: true,
    missing: ["Viamericas's live corridor exchange-rate spread and exact payout-rail tariff."],
    notes: ["Viamericas connects US senders to tens of thousands of bank and cash-pickup locations across Mexico, Central/South America, Caribbean, Asia and Africa. Illustrated at Railor's reference rate."],
  },
  {
    slug: "sharemoney", product: "Sharemoney · US international transfer", payMethods: ["local_bank", "card", "transfer_service"], taxIncluded: null, receipt: null,
    name: "Sharemoney", sourceUrl: "https://www.sharemoney.com", observedAt: "2026-12-19",
    appliesTo: input => input.sourceCurrency === "USD"
      && ["MXN", "BRL", "COP", "DOP", "JMD", "GTQ", "HNL", "PEN", "CRC", "BOB", "PYG", "UYU", "PHP", "VND", "INR", "PKR", "BDT", "LKR", "NPR", "MAD", "NGN", "GHS", "KES", "XOF", "XAF"].includes(input.destinationCurrency)
      && senderCorridor(input, { countries: ["US"], personalOnly: true })
      ? null : "Sharemoney covers personal USD transfers to Latin America, Asia and Africa.",
    fee: () => ({ amount: 2.99, currency: "USD", parts: ["From USD 2.99 online transfer fee ($0 first-transfer offer on select corridors; FX spread additional)"] }),
    partial: true,
    missing: ["Sharemoney's live exchange-rate spread and credit-card funding surcharge."],
    notes: ["Sharemoney (Omnex Group) provides bank deposit, mobile wallet and cash pickup transfers from the US to Latin America, Caribbean, South/SE Asia and Africa. Illustrated at Railor's reference rate."],
  },
  {
    slug: "placid", product: "Placid Express · South Asia ACH remittance", payMethods: ["local_bank", "card"], side: "payer", taxIncluded: null, receipt: null,
    name: "Placid Express", sourceUrl: "https://www.placid.net", observedAt: "2026-11-30",
    appliesTo: input => input.sourceCurrency === "USD"
      && ["INR", "PKR", "BDT", "PHP", "NPR", "LKR"].includes(input.destinationCurrency)
      && senderCorridor(input, { countries: ["US"], personalOnly: true })
      ? null : "Placid Express covers personal USD bank-funded remittances to South Asia and the Philippines.",
    fee: () => ({ amount: 0, currency: "USD", parts: ["USD 0 bank-funded ACH fee on eligible South Asia corridors (card fee & FX spread additional)"] }),
    partial: true,
    missing: ["Placid Express's live corridor exchange-rate spread and debit-card fee tier."],
    notes: ["Placid Express offers zero-fee ACH transfers from US bank accounts to India, Pakistan, Bangladesh, Philippines, Nepal and Sri Lanka. Illustrated at Railor's reference rate."],
  },
  {
    slug: "skrill", product: "Skrill · International money transfer", payMethods: ["local_bank", "card", "transfer_service"], taxIncluded: null, receipt: null,
    name: "Skrill", sourceUrl: "https://www.skrill.com/en/siteinformation/fees/", observedAt: "2026-11-30",
    appliesTo: input => ["USD", "EUR", "GBP", "CAD", "AUD", "CHF", "PLN", "SEK", "NOK", "DKK", "SGD", "AED"].includes(input.sourceCurrency)
      && input.sourceCurrency !== input.destinationCurrency
      && senderCorridor(input, { personalOnly: true })
      ? null : "Skrill Money Transfer covers international bank and wallet transfers across major global currencies.",
    fee: input => ({ amount: round(input.amount * 0.0399), currency: input.sourceCurrency, parts: ["3.99% published Skrill currency conversion markup (0% bank-funded send fee; up to 4.99% card fee)"] }),
    partial: true,
    missing: ["Corridor-specific card funding fee (up to 4.99%) and wholesale FX base rate."],
    notes: ["Skrill waives transfer fees on bank-funded Skrill Money Transfer sends while applying an up-to-3.99% currency conversion fee (4.99% card funding fees on select methods). Illustrated at Railor's reference rate."],
  },
  {
    slug: "n26", product: "N26 · International money transfer (via Wise)", payMethods: ["local_bank"], taxIncluded: null, receipt: null,
    name: "N26", sourceUrl: "https://n26.com/en-eu/international-money-transfers", observedAt: "2026-11-30",
    appliesTo: input => input.sourceCurrency === "EUR" && input.destinationCurrency !== "EUR"
      && input.context?.direction === "send"
      ? null : "N26 international money transfers send EUR abroad directly via Wise inside the N26 app.",
    fee: input => ({ amount: round(0.5 + input.amount * 0.005), currency: "EUR", parts: ["Powered by Wise in-app (indicative ~0.50% + EUR 0.50 Wise fee at mid-market rate; exact corridor fee varies)"] }),
    partial: true,
    missing: ["Exact destination-currency Wise Platform percentage fee for your corridor."],
    notes: ["N26 integrates Wise inside the N26 app to convert EUR at the mid-market exchange rate with transparent Wise transfer fees. Illustrated at Railor's reference rate."],
  },
  {
    slug: "monzo", product: "Monzo · International bank transfer (via Wise)", payMethods: ["local_bank"], taxIncluded: null, receipt: null,
    name: "Monzo", sourceUrl: "https://monzo.com/features/international-money-transfers/", observedAt: "2026-11-30",
    appliesTo: input => input.sourceCurrency === "GBP" && input.destinationCurrency !== "GBP"
      && input.context?.country === "GB" && input.context.direction === "send"
      ? null : "Monzo international transfers send GBP abroad directly via Wise inside the Monzo app.",
    fee: input => ({ amount: round(0.5 + input.amount * 0.005), currency: "GBP", parts: ["Powered by Wise in-app (indicative ~0.50% + GBP 0.50 Wise fee at mid-market rate; exact corridor fee varies)"] }),
    partial: true,
    missing: ["Exact destination-currency Wise Platform percentage fee for your corridor."],
    notes: ["Monzo partners with Wise inside the Monzo app for international transfers at the mid-market exchange rate plus Wise's fixed and variable fee. Illustrated at Railor's reference rate."],
  },
  {
    slug: "wave-africa", product: "Wave Mobile Money · West & East Africa", payMethods: ["transfer_service"], side: input => (["XOF", "UGX"].includes(input.sourceCurrency) ? "payer" : "recipient"), taxIncluded: null, receipt: null,
    name: "Wave Mobile Money", sourceUrl: "https://www.wave.com", observedAt: "2026-11-30",
    appliesTo: input => (["XOF", "UGX"].includes(input.sourceCurrency) || ["XOF", "UGX"].includes(input.destinationCurrency))
      && input.sourceCurrency !== input.destinationCurrency
      ? null : "Wave Mobile Money covers low-fee mobile wallet transfers across Senegal, Côte d'Ivoire, Mali, Burkina Faso and Uganda.",
    fee: input => ({ amount: round(input.amount * 0.01), currency: input.sourceCurrency, parts: ["1.00% published Wave transfer fee (free deposits & withdrawals; partner FX rate on cross-border corridors)"] }),
    partial: true,
    missing: ["Partner remittance FX spread when funding from USD, EUR or GBP abroad."],
    notes: ["Wave Mobile Money is the leading mobile wallet in Senegal, Côte d'Ivoire and WAEMU markets with 0% cash-in/cash-out and a flat 1% transfer fee. Illustrated at Railor's reference rate."],
  },
  {
    slug: "orange-money", product: "Orange Money · Europe-to-Africa wallet & cash", payMethods: ["local_bank", "card", "transfer_service"], taxIncluded: null, receipt: null,
    name: "Orange Money", sourceUrl: "https://orangemoney.fr", observedAt: "2026-11-30",
    appliesTo: input => input.sourceCurrency === "EUR"
      && ["XOF", "XAF", "MAD", "TND", "DZD", "EGP", "CDF", "GNF", "MGA"].includes(input.destinationCurrency)
      && senderCorridor(input, { personalOnly: true })
      ? null : "Orange Money Europe covers EUR transfers to Orange Money mobile wallets across West, Central and North Africa.",
    fee: input => ({ amount: input.amount <= 100 ? 1.99 : 2.99, currency: "EUR", parts: ["EUR 1.99 up to EUR 100 / EUR 2.99 above EUR 100 via Orange Money Europe (FX spread additional)"] }),
    partial: true,
    missing: ["Orange Money Europe's live destination FX rate and recipient cash-out fee on select countries."],
    notes: ["Orange Money Europe sends instant EUR transfers from Europe to Orange Money mobile wallets and partner cash outlets in XOF, XAF, MAD, TND, CDF, GNF and MGA. Illustrated at Railor's reference rate."],
  },
  {
    slug: "mpesa-global", product: "M-Pesa Global · Kenya & East Africa cross-border", payMethods: ["transfer_service"], side: input => (input.sourceCurrency === "KES" ? "payer" : "recipient"), taxIncluded: null, receipt: null,
    name: "M-Pesa Global", sourceUrl: "https://www.safaricom.co.ke/personal/m-pesa/do-more-with-m-pesa/m-pesa-global", observedAt: "2026-11-30",
    appliesTo: input => (input.sourceCurrency === "KES" || input.destinationCurrency === "KES")
      && ["KES", "UGX", "TZS", "RWF", "USD", "GBP", "EUR", "AED", "PKR", "BDT", "INR"].includes(input.sourceCurrency)
      && ["KES", "UGX", "TZS", "RWF", "USD", "GBP", "EUR", "AED", "PKR", "BDT", "INR"].includes(input.destinationCurrency)
      && input.sourceCurrency !== input.destinationCurrency
      ? null : "M-Pesa Global covers cross-border mobile money transfers to and from Safaricom M-Pesa in Kenya.",
    fee: input => ({ amount: 0, currency: input.sourceCurrency, parts: ["0 Safaricom transfer fee on eligible M-Pesa Global corridors (FX spread & partner charges apply)"] }),
    partial: true,
    missing: ["Live Safaricom M-Pesa Global FX conversion rate and partner wallet/bank charge."],
    notes: ["Safaricom M-Pesa Global connects 30M+ Kenyan M-Pesa wallets with regional East African networks, bank accounts and PayPal/Western Union partners. Illustrated at Railor's reference rate."],
  },
  {
    slug: "bkash", product: "bKash · Bangladesh mobile wallet remittance", payMethods: ["transfer_service"], side: "recipient", taxIncluded: null, receipt: null,
    name: "bKash", sourceUrl: "https://www.bkash.com/en/products-services/remittance", observedAt: "2026-11-30",
    appliesTo: input => input.destinationCurrency === "BDT"
      && ["USD", "GBP", "EUR", "AED", "SAR", "MYR", "SGD", "AUD", "CAD"].includes(input.sourceCurrency)
      ? null : "bKash covers inbound mobile wallet remittances to Bangladesh (BDT).",
    fee: input => ({ amount: 0, currency: input.sourceCurrency, parts: ["0 bKash recipient credit fee (0.7% partner ATM cash-out; sender partner fee & BDT FX spread separate)"] }),
    partial: true,
    missing: ["Originating remittance partner fee, live BDT FX rate and 2.5% government cash-incentive eligibility."],
    notes: ["bKash credits international remittances directly in BDT with 0% wallet receipt fee (partner ATM cash-out BDT 7/1,000) via authorized global transfer partners. Illustrated at Railor's reference rate."],
  },
  {
    slug: "gcash", product: "GCash · Philippines mobile wallet remittance", payMethods: ["transfer_service"], side: "recipient", taxIncluded: null, receipt: null,
    name: "GCash", sourceUrl: "https://www.gcash.com", observedAt: "2026-11-30",
    appliesTo: input => input.destinationCurrency === "PHP"
      && ["USD", "GBP", "EUR", "AED", "SAR", "SGD", "HKD", "JPY", "AUD", "CAD"].includes(input.sourceCurrency)
      ? null : "GCash covers inbound mobile wallet remittances to the Philippines (PHP).",
    fee: input => ({ amount: 0, currency: input.sourceCurrency, parts: ["0 GCash recipient crediting fee on partner remittances (sender partner fee & PHP FX spread separate)"] }),
    partial: true,
    missing: ["Originating international remittance partner fee and live PHP conversion rate."],
    notes: ["GCash receives international PHP remittances directly into verified wallets in seconds with 0% GCash receipt fee across global remittance partners. Illustrated at Railor's reference rate."],
  },
  {
    slug: "easypaisa", product: "easypaisa · Pakistan mobile wallet remittance", payMethods: ["transfer_service"], side: "recipient", taxIncluded: null, receipt: null,
    name: "easypaisa", sourceUrl: "https://easypaisa.com.pk", observedAt: "2026-11-30",
    appliesTo: input => input.destinationCurrency === "PKR"
      && ["USD", "GBP", "EUR", "AED", "SAR", "QAR", "KWD", "OMR", "AUD", "CAD"].includes(input.sourceCurrency)
      ? null : "easypaisa covers inbound home remittances to Pakistan (PKR).",
    fee: input => ({ amount: 0, currency: input.sourceCurrency, parts: ["0 easypaisa recipient crediting fee on home remittances (sender partner fee & PKR FX spread separate)"] }),
    partial: true,
    missing: ["Originating international remittance partner fee and live PKR exchange rate."],
    notes: ["easypaisa Digital Bank receives international home remittances directly into Pakistani PKR wallets via global PRI/MTO partners with zero wallet crediting fee. Illustrated at Railor's reference rate."],
  },
  {
    slug: "aspora", product: "Aspora · personal remittance to India", payMethods: ["local_bank", "transfer_service"], side: "payer", taxIncluded: null, receipt: null,
    name: "Aspora", sourceUrl: "https://www.aspora.com/", observedAt: "2026-11-30",
    appliesTo: input => input.destinationCurrency === "INR"
      && ["USD", "GBP", "AED", "EUR"].includes(input.sourceCurrency)
      && senderCorridor(input, { countries: ["US", "GB", "AE", "DE", "FR", "ES", "IT", "NL", "IE", "AT", "BE", "PT", "FI", "LU"], personalOnly: true })
      ? null : "Aspora covers personal USD, GBP, AED and EUR transfers to India (INR).",
    fee: input => ({ amount: 0, currency: input.sourceCurrency, parts: [`${input.sourceCurrency} 0 advertised transfer fee (confirm live app rate & FEMA compliance)`] }),
    partial: true,
    missing: ["Aspora's live in-app INR exchange rate and FEMA compliance verification."],
    notes: ["Regulatory alert (Nov 2026): India's Enforcement Directorate (ED) conducted FEMA searches on Aspora (formerly Vance) over ~₹4,000 crore in alleged unauthorized stablecoin-routed remittances. Illustrated at Railor's reference rate when live calculator is unavailable."],
  },
  // --- Live Adapter Fallbacks & Directory Providers With Published Fee Schedules ---
  {
    slug: "airwallex", product: "Airwallex · Business FX & global payouts", payMethods: ["local_bank"], side: "payer", taxIncluded: null, receipt: null,
    name: "Airwallex", sourceUrl: "https://www.airwallex.com/pricing", observedAt: "2026-11-30",
    appliesTo: input => {
      const supported = ["USD", "EUR", "GBP", "AUD", "CAD", "SGD", "HKD", "JPY", "CHF", "NZD", "CNY", "INR", "MXN", "BRL", "IDR", "MYR", "PHP", "THB", "VND", "AED", "ZAR", "PLN", "SEK", "NOK", "DKK"];
      const indiaBlocked = (input.destinationCurrency === "INR" && input.context?.direction === "receive" && input.context.country === "IN")
        || (input.sourceCurrency === "INR" && input.context?.direction === "send" && input.context.country === "IN");
      return input.context !== undefined && input.context.profile !== "personal"
        && !indiaBlocked && input.context.paymentMethod !== "wire"
        && supported.includes(input.sourceCurrency) && supported.includes(input.destinationCurrency)
        && input.sourceCurrency !== input.destinationCurrency
        ? null : "Airwallex published schedule covers business and freelancer international FX conversions.";
    },
    fee: input => {
      const senderCountry = input.context?.direction === "send" ? input.context.country : "US";
      const computed = computeAirwallexFees(senderCountry, input.sourceCurrency, input.destinationCurrency, input.amount);
      if (!computed) return null;
      return { amount: computed.feeAmount, currency: computed.feeCurrency, parts: [`${computed.feeBreakdown} (SWIFT wires separate)`] };
    },
    partial: true,
    missing: ["Confirm your Airwallex plan tier and payout rail (Grow/Accelerate waive US/UK/CA/DE local payout fees; SWIFT wires cost extra)."],
    notes: ["The standard local payout fee is based on the published schedule. Wire fees and account terms can differ."],
  },
  {
    slug: "revolut", product: "Revolut · Standard FX & international transfer", payMethods: ["local_bank", "transfer_service"], side: "payer", taxIncluded: null, receipt: null,
    name: "Revolut", sourceUrl: "https://www.revolut.com/legal/standard-fees/", observedAt: "2026-11-30",
    appliesTo: input => {
      const sendSupported = ["USD", "EUR", "GBP", "CAD", "AUD", "NZD", "CHF", "JPY", "SGD", "HKD", "SEK", "NOK", "DKK", "PLN", "CZK", "HUF", "RON", "BGN", "MXN", "BRL", "AED", "SAR", "QAR", "ZAR", "TRY", "THB", "PHP", "MYR", "IDR", "VND", "KRW", "ILS", "CLP", "COP"];
      const destSupported = [...sendSupported, "INR"];
      const revolutSenderCountries = ["GB", "US", "AU", "SG", "CH", "JP", "NZ", "BR", "MX", "AT", "BE", "BG", "CY", "CZ", "DE", "DK", "EE", "ES", "FI", "FR", "GR", "HR", "HU", "IE", "IT", "LT", "LU", "LV", "MT", "NL", "NO", "PL", "PT", "RO", "SE", "SI", "SK", "IS", "LI"];
      return input.context !== undefined
        && (input.context.direction !== "send" || revolutSenderCountries.includes(input.context.country))
        && sendSupported.includes(input.sourceCurrency) && destSupported.includes(input.destinationCurrency)
        && input.sourceCurrency !== input.destinationCurrency
        ? null : "Revolut published schedule covers transfers across Revolut's supported currencies and sender countries.";
    },
    fee: input => ({ amount: round(input.amount * 0.005), currency: input.sourceCurrency, parts: ["Indicative 0.50% FX allowance/transfer buffer (0% weekday within Standard allowance; 1% weekend markup Fri 17:00–Sun 18:00 ET)"] }),
    partial: true,
    missing: ["Your Revolut plan tier, remaining monthly FX allowance, and exact corridor transfer fee."],
    notes: ["Revolut Standard applies 0% weekday FX markup within plan limits and 1% on weekends (0.5% Plus, 0% Premium/Metal/Ultra). Illustrated from Revolut's published fee schedule when Revolut's live UK converter is unavailable."],
  },
  {
    slug: "dlocal", product: "dLocal · Emerging-market cross-border payout rail", payMethods: ["local_bank", "card"], taxIncluded: null, receipt: null,
    name: "dLocal", sourceUrl: "https://www.dlocal.com/", observedAt: "2026-11-30",
    appliesTo: input => input.context !== undefined && input.context.profile !== "personal"
      && input.context.direction === "send"
      && ["USD", "EUR", "GBP"].includes(input.sourceCurrency)
      && ["BRL", "MXN", "ARS", "COP", "CLP", "PEN", "UYU", "INR", "IDR", "PHP", "MYR", "THB", "VND", "ZAR", "NGN", "KES", "GHS", "EGP", "MAD", "TRY", "PKR", "BDT"].includes(input.destinationCurrency)
      ? null : "dLocal covers enterprise/business payouts into emerging markets across LatAm, Asia and Africa.",
    fee: input => ({ amount: round(input.amount * 0.015), currency: input.sourceCurrency, parts: ["Indicative ~1.50% cross-border payout/FX rail fee (card/APM payins 4%–7%+ on enterprise contract)"] }),
    partial: true,
    missing: ["Enterprise contract volume pricing and exact country FX spread."],
    notes: ["dLocal powers cross-border collections and mass payouts across 40+ emerging markets via local bank, PIX, SPEI, UPI and mobile-money rails. Illustrated at Railor's reference rate."],
  },
  {
    slug: "cashfree", product: "Cashfree Global Collections · India RBI PA-CB", payMethods: ["local_bank", "wire"], taxIncluded: false, receipt: "Automated e-FIRA",
    name: "Cashfree", sourceUrl: "https://www.cashfree.com/global-collections/", observedAt: "2026-11-30",
    appliesTo: commercialIntoIndia,
    fee: input => ({ ...feeWithGst(input.amount * 0.01), currency: input.sourceCurrency, parts: ["Indicative ~1.00% bank-collection fee + 18% GST (custom volume pricing quoted on onboarding; int'l card checkout 2.99%)"] }),
    partial: true,
    taxNote: "18% GST applies on Cashfree processing fees for Indian entities.",
    missing: ["Negotiated merchant Global Collections rate and live partner AD bank FX rate."],
    notes: ["Cashfree Payments holds final RBI PA-CB (Export & Import) authorization for USD, GBP, EUR, CAD and SWIFT business collections into India with automated e-FIRA. Illustrated at Railor's reference rate."],
  },
  {
    slug: "pingpong", product: "PingPong · Global export & marketplace collections", payMethods: ["local_bank"], taxIncluded: null, receipt: "Free digital FIRC / FIRA",
    name: "PingPong", sourceUrl: "https://in.pingpongx.com/", observedAt: "2026-12-04",
    appliesTo: input => ["USD", "GBP", "EUR", "CAD", "AUD", "JPY", "SGD", "AED", "HKD"].includes(input.sourceCurrency)
      && ["INR", "CNY", "VND", "PHP", "THB", "MXN", "BRL"].includes(input.destinationCurrency)
      && input.context?.direction === "receive" && input.context.profile !== "personal"
      ? null : "PingPong covers export and marketplace collections for Indian and global sellers.",
    fee: input => ({ amount: round(input.amount * 0.01), currency: input.sourceCurrency, parts: ["Published 1.00% withdrawal fee (0% incoming virtual account deposit; FX spread separate)"] }),
    partial: true,
    missing: ["PingPong's live withdrawal FX spread and any applicable GST on withdrawal fees."],
    notes: ["PingPong provides free virtual receiving accounts in 12+ currencies and charges a flat 1% local bank withdrawal fee with free digital FIRA/FIRC. Illustrated at Railor's reference rate."],
  },
  {
    slug: "karbon", product: "Karbon · India export forex collection account", payMethods: ["local_bank", "wire"], taxIncluded: false, receipt: "Free automated FIRA",
    name: "Karbon", sourceUrl: "https://www.karboncard.com/karbon-forex", observedAt: "2026-12-04",
    appliesTo: commercialIntoIndia,
    fee: input => ({ ...feeWithGst(input.amount * 0.01), currency: input.sourceCurrency, parts: ["Published ~1.00% flat fee + 18% GST on fee (live forex conversion rate)"] }),
    partial: true,
    taxNote: "18% GST is levied on Karbon's service fee only.",
    missing: ["Volume-discounted custom FX rate and final AD-bank settlement quote."],
    notes: ["Karbon Forex gives Indian startups and freelancers virtual international receiving accounts with ~1% flat fee + GST and automated FIRA within 24–48h. Illustrated at Railor's reference rate."],
  },
  {
    slug: "zoltmoney", product: "ZoltMoney · NRI personal remittance", payMethods: ["local_bank", "transfer_service"], taxIncluded: null, receipt: null,
    name: "ZoltMoney", sourceUrl: "https://zoltmoney.com/", observedAt: "2026-11-30",
    appliesTo: input => ["USD", "GBP", "EUR"].includes(input.sourceCurrency)
      && ["INR", "VND", "PHP"].includes(input.destinationCurrency)
      && senderCorridor(input, { personalOnly: true })
      ? null : "ZoltMoney covers personal remittances from the US, UK and Europe to India, Vietnam and the Philippines.",
    fee: input => ({ amount: 0, currency: input.sourceCurrency, parts: ["0 upfront platform fee on eligible corridors (live ZoltMoney FX rate applies)"] }),
    partial: true,
    missing: ["ZoltMoney's live in-app corridor exchange rate."],
    notes: ["ZoltMoney (formerly PandaMoney) sends zero-fee personal remittances from US, UK and EU bank/debit rails to India, Vietnam and the Philippines. Illustrated at Railor's reference rate."],
  },
  {
    slug: "stripe", product: "Stripe · International card & FX conversion", payMethods: ["card", "local_bank"], taxIncluded: null, receipt: null,
    name: "Stripe", sourceUrl: "https://stripe.com/pricing", observedAt: "2026-11-30",
    appliesTo: input => {
      const supported = ["USD", "EUR", "GBP", "CAD", "AUD", "SGD", "HKD", "JPY", "CHF", "NZD", "INR", "MXN", "BRL", "MYR", "THB", "PLN", "SEK", "NOK", "DKK"];
      return input.context?.profile !== "personal"
        && supported.includes(input.sourceCurrency) && supported.includes(input.destinationCurrency)
        && input.sourceCurrency !== input.destinationCurrency
        ? null : "Stripe international FX pricing covers business currency conversions across Stripe settlement markets.";
    },
    fee: input => ({ amount: round(input.amount * 0.02), currency: input.sourceCurrency, parts: ["Published 2.00% international currency conversion fee (2.9% + $0.30 card & +1.5% int'l card fees separate)"] }),
    partial: true,
    missing: ["Card/payment-method processing fee (typically 2.9% + $0.30 plus 1.5% int'l card fee) and live FX rate."],
    notes: ["Stripe charges a published 1%–2% currency conversion fee when settling foreign payments into your home currency alongside base payment processing fees. Illustrated at Railor's reference rate."],
  },
  {
    slug: "copperx", product: "Copperx · Global business payouts & settlement", payMethods: ["local_bank", "wire"], taxIncluded: null, receipt: null,
    name: "Copperx", sourceUrl: "https://copperx.io/pricing", observedAt: "2026-11-30",
    appliesTo: input => ["USD", "EUR", "GBP", "INR", "MXN", "BRL", "PHP", "NGN", "KES", "SGD", "AED"].includes(input.sourceCurrency)
      && ["USD", "EUR", "GBP", "INR", "MXN", "BRL", "PHP", "NGN", "KES", "SGD", "AED"].includes(input.destinationCurrency)
      && input.sourceCurrency !== input.destinationCurrency && input.context?.profile !== "personal"
      ? null : "Copperx covers global business payment acceptance and ACH/SEPA/Wire/local bank off-ramps.",
    fee: input => ({ amount: round(input.amount * 0.005), currency: input.sourceCurrency, parts: ["Published 0.50% standard global payout / settlement fee (FX spread separate)"] }),
    partial: true,
    missing: ["Live off-ramp exchange rate and regional bank rail fees."],
    notes: ["Copperx charges a published 0.5% flat settlement/off-ramp fee with zero monthly subscription fees for standard business accounts. Illustrated at Railor's reference rate."],
  },
  {
    slug: "caxton", product: "Caxton · UK international bank transfer", payMethods: ["local_bank"], side: "payer", taxIncluded: null, receipt: null,
    name: "Caxton", sourceUrl: "https://www.caxton.io/", observedAt: "2026-11-30",
    appliesTo: input => ["GBP", "USD", "EUR", "AUD", "CAD", "CHF", "JPY", "AED", "ZAR"].includes(input.sourceCurrency)
      && ["GBP", "USD", "EUR", "AUD", "CAD", "CHF", "JPY", "AED", "ZAR"].includes(input.destinationCurrency)
      && input.sourceCurrency !== input.destinationCurrency
      && (input.context?.direction !== "receive" || input.sourceCurrency === "GBP")
      && senderCorridor(input, { countries: ["GB"] })
      ? null : "Caxton covers FCA-regulated UK international transfers across major currencies.",
    fee: input => ({ amount: 0, currency: input.sourceCurrency, parts: [`${input.sourceCurrency} 0 standard online international transfer fee (~1.5% indicative FX margin additional)`] }),
    partial: true,
    missing: ["Caxton's live quoted FX conversion rate (and 2.25% non-wallet card FX markup if using Caxton card)."],
    notes: ["Caxton Payments provides FCA-regulated fee-free UK bank-to-bank international transfers (£100–£20,000 standard online). Illustrated at Railor's reference rate."],
  },
  {
    slug: "fairfx", product: "FairFX · UK international money transfer", payMethods: ["local_bank"], side: "payer", taxIncluded: null, receipt: null,
    name: "FairFX", sourceUrl: "https://www.fairfx.com/", observedAt: "2026-11-30",
    appliesTo: input => ["GBP", "USD", "EUR", "AUD", "CAD", "CHF", "ZAR", "AED"].includes(input.sourceCurrency)
      && ["GBP", "USD", "EUR", "AUD", "CAD", "CHF", "ZAR", "AED"].includes(input.destinationCurrency)
      && input.sourceCurrency !== input.destinationCurrency
      && (input.context?.direction !== "receive" || input.sourceCurrency === "GBP")
      && senderCorridor(input, { countries: ["GB"] })
      ? null : "FairFX covers UK FCA-regulated personal and corporate bank transfers.",
    fee: input => ({ amount: 0, currency: input.sourceCurrency, parts: [`${input.sourceCurrency} 0 standard online international bank transfer fee (FX spread additional)`] }),
    partial: true,
    missing: ["FairFX's live quoted bank-transfer FX margin."],
    notes: ["FairFX (Equals Group, FCA regulated) offers fee-free international bank transfers from the UK across GBP, EUR, USD and major currencies. Illustrated at Railor's reference rate."],
  },
  {
    slug: "passto", product: "PassTo · UK to Africa & Asia remittance", payMethods: ["local_bank", "card", "transfer_service"], taxIncluded: null, receipt: null,
    name: "PassTo", sourceUrl: "https://www.passto.co.uk/", observedAt: "2026-11-30",
    appliesTo: input => input.sourceCurrency === "GBP" && ["NGN", "GHS", "KES", "UGX", "RWF", "ZAR", "INR", "PKR", "BDT", "PHP", "VND"].includes(input.destinationCurrency)
      && senderCorridor(input, { countries: ["GB"], personalOnly: true })
      ? null : "PassTo covers UK GBP remittances to Africa and Asia.",
    fee: () => ({ amount: 1.4, currency: "GBP", parts: ["From GBP 1.40 online transfer fee (£0 first transfer offer often available; FX spread additional)"] }),
    partial: true,
    missing: ["PassTo's live in-app corridor FX rate and payout-rail fee tier."],
    notes: ["PassTo is an FCA-regulated UK remittance app sending instant GBP transfers to bank accounts and mobile wallets across Africa and Asia. Illustrated at Railor's reference rate."],
  },
  {
    slug: "transfez", product: "Transfez · Indonesia international transfer", payMethods: ["local_bank", "transfer_service"], taxIncluded: null, receipt: null,
    name: "Transfez", sourceUrl: "https://transfez.com/", observedAt: "2026-11-30",
    appliesTo: input => input.sourceCurrency === "IDR" && input.destinationCurrency !== "IDR"
      && senderCorridor(input, { countries: ["ID"] })
      ? null : "Transfez covers Bank Indonesia-licensed outbound transfers from IDR.",
    fee: () => ({ amount: 99_000, currency: "IDR", parts: ["Published IDR 99,000 flat transfer fee (IDR 0 first-transfer offer; live FX rate additional)"] }),
    partial: true,
    missing: ["Transfez's live destination corridor FX rate (corridor flat fee can vary by destination)."],
    notes: ["Transfez (licensed by Bank Indonesia) charges a published flat admin fee for sending IDR to 70+ countries globally. Illustrated at Railor's reference rate."],
  },
  {
    slug: "utoppia", product: "Utoppia · LatAm USD account", payMethods: ["local_bank"], taxIncluded: null, receipt: null,
    name: "Utoppia", sourceUrl: "https://www.utoppia.com/", observedAt: "2026-11-30",
    appliesTo: input => ((input.sourceCurrency === "USD" && ["ARS", "BRL", "MXN", "COP", "CLP", "PEN", "UYU"].includes(input.destinationCurrency))
      || (["ARS", "BRL", "MXN", "COP", "CLP", "PEN", "UYU"].includes(input.sourceCurrency) && input.destinationCurrency === "USD"))
      ? null : "Utoppia covers USD banking & LatAm local-currency conversions.",
    fee: input => input.sourceCurrency === "USD"
      ? { amount: 1, currency: "USD", parts: ["USD 1.00 standard ACH ($3 same-day ACH; $0 incoming ACH; live FX spread additional)"] }
      : { amount: 0, currency: input.sourceCurrency, parts: ["0 incoming local rail fee ($14 domestic wire; live FX spread additional)"] },
    partial: true,
    missing: ["Utoppia's live FX conversion rate and country withdrawal rail fee."],
    notes: ["Utoppia gives Latin American remote workers and residents a US USD account with $0 incoming ACH and $1 standard outgoing ACH. Illustrated at Railor's reference rate."],
  },
  {
    slug: "bancoli", product: "Bancoli · Global business USD & FX payouts", payMethods: ["local_bank", "wire"], taxIncluded: null, receipt: null,
    name: "Bancoli", sourceUrl: "https://bancoli.com/", observedAt: "2026-11-30",
    appliesTo: input => input.context?.profile !== "personal"
      && ["USD", "EUR", "GBP", "MXN", "BRL", "COP", "CAD", "AUD", "INR"].includes(input.sourceCurrency)
      && ["USD", "EUR", "GBP", "MXN", "BRL", "COP", "CAD", "AUD", "INR"].includes(input.destinationCurrency)
      && input.sourceCurrency !== input.destinationCurrency
      ? null : "Bancoli covers global business invoicing, named USD ACH accounts and cross-border payouts.",
    fee: input => ({ amount: 0, currency: input.sourceCurrency, parts: ["0 local payout fee on eligible Bancoli business plans (FX spread & $29/mo plan separate)"] }),
    partial: true,
    missing: ["Bancoli's live corridor FX quote and monthly subscription tier ($0 basic / $29+ Pro)."],
    notes: ["Bancoli provides named USD ACH/RTP business accounts and local payouts across 25+ currencies. Illustrated at Railor's reference rate."],
  },
  {
    slug: "multipass", product: "MultiPass · UK & EU business multi-currency FX", payMethods: ["local_bank", "wire"], taxIncluded: null, receipt: null,
    name: "MultiPass", sourceUrl: "https://multipass.co/", observedAt: "2026-11-30",
    appliesTo: input => input.context?.profile !== "personal"
      && ["GBP", "EUR", "USD", "CHF", "PLN", "CAD", "AUD", "AED", "HKD", "SGD"].includes(input.sourceCurrency)
      && ["GBP", "EUR", "USD", "CHF", "PLN", "CAD", "AUD", "AED", "HKD", "SGD"].includes(input.destinationCurrency)
      && input.sourceCurrency !== input.destinationCurrency
      ? null : "MultiPass covers UK/EU corporate multi-currency IBAN, ACH and SWIFT accounts.",
    fee: input => ({ amount: round(input.amount * 0.015), currency: input.sourceCurrency, parts: ["Indicative ~1.50% FX spread (SEPA/ACH €2–$10 & SWIFT $30–$60 transfer fees separate)"] }),
    partial: true,
    missing: ["Negotiated corporate volume FX spread and local/SWIFT wire tariff."],
    notes: ["MultiPass (FCA regulated) issues multi-currency IBANs and US/UK local accounts for international B2B firms (monthly plan from £100/$100). Illustrated at Railor's reference rate."],
  },
  {
    slug: "ifx-payments", product: "IFX Payments · Corporate FX & ibanq", payMethods: ["local_bank", "wire"], taxIncluded: null, receipt: null,
    name: "IFX Payments", sourceUrl: "https://www.ifxpayments.com/", observedAt: "2026-11-30",
    appliesTo: input => input.context?.profile !== "personal"
      && ["GBP", "EUR", "USD", "CAD", "AUD", "CHF", "AED", "SGD", "ZAR", "PLN"].includes(input.sourceCurrency)
      && ["GBP", "EUR", "USD", "CAD", "AUD", "CHF", "AED", "SGD", "ZAR", "PLN"].includes(input.destinationCurrency)
      && input.sourceCurrency !== input.destinationCurrency
      ? null : "IFX Payments covers corporate multi-currency accounts and bespoke B2B FX.",
    fee: input => ({ amount: 0, currency: input.sourceCurrency, parts: ["0 standard trade transfer fee (bespoke corporate FX spread ~0.05%–0.75% majors additional)"] }),
    partial: true,
    missing: ["IFX Payments's bespoke dealer FX quote for your volume tier."],
    notes: ["IFX Payments provides FCA-regulated corporate FX and ibanq multi-currency virtual IBAN accounts with $0 standard transfer fees and custom wholesale FX spreads. Illustrated at Railor's reference rate."],
  },
  {
    slug: "aussie-forex", product: "Aussie Forex · Australian international transfer", payMethods: ["local_bank", "transfer_service"], taxIncluded: null, receipt: null,
    name: "Aussie Forex", sourceUrl: "https://aussieforex.com.au/", observedAt: "2026-11-30",
    appliesTo: input => input.sourceCurrency === "AUD" && senderCorridor(input, { countries: ["AU"] })
      && ["INR", "PHP", "VND", "LKR", "NPR", "PKR", "USD", "GBP", "EUR", "NZD", "SGD", "MYR", "IDR", "THB"].includes(input.destinationCurrency)
      ? null : "Aussie Forex covers AUSTRAC-regulated AUD transfers to South Asia, SE Asia and major currencies.",
    fee: () => ({ amount: 0, currency: "AUD", parts: ["AUD 0 online transfer fee on eligible corridors (~0.8%–1.1% indicative FX spread additional)"] }),
    partial: true,
    missing: ["Aussie Forex's live corridor exchange-rate spread."],
    notes: ["Aussie Forex & Finance converts AUD into INR, PHP, VND, LKR and major currencies with tight margins vs Australian Big Four banks and free 48h rate-locks above AUD 10,000. Illustrated at Railor's reference rate."],
  },
  {
    slug: "smart-currency-exchange", product: "Smart Currency Exchange · UK international FX", payMethods: ["local_bank", "wire"], side: "payer", taxIncluded: null, receipt: null,
    name: "Smart Currency Exchange", sourceUrl: "https://www.smartcurrencyexchange.com/", observedAt: "2026-11-30",
    appliesTo: input => (input.sourceCurrency === "GBP" || input.destinationCurrency === "GBP")
      && ["GBP", "EUR", "USD", "AUD", "CAD", "NZD", "CHF", "ZAR"].includes(input.sourceCurrency)
      && ["GBP", "EUR", "USD", "AUD", "CAD", "NZD", "CHF", "ZAR"].includes(input.destinationCurrency)
      && input.sourceCurrency !== input.destinationCurrency
      && (input.context?.direction !== "receive" || input.sourceCurrency === "GBP")
      && senderCorridor(input, { countries: ["GB"] })
      ? null : "Smart Currency Exchange covers FCA-regulated GBP currency transfers and forward contracts.",
    fee: input => input.sourceCurrency === "GBP"
      ? { amount: input.amount >= 3000 ? 0 : 10, currency: "GBP", parts: [input.amount >= 3000 ? "GBP 0 transfer fee above £3,000 (FX spread ~1% indicative additional)" : "From GBP 5–10 transfer fee under £3,000 (FX spread additional)"] }
      : { amount: 0, currency: input.sourceCurrency, parts: ["0 transfer fee above £3,000 eq. (FX spread additional)"] },
    partial: true,
    missing: ["Smart Currency Exchange's live broker-quoted FX spread."],
    notes: ["Smart Currency Exchange is an FCA-authorised UK currency specialist offering £0-fee transfers over £3,000 for property, personal and business payments. Illustrated at Railor's reference rate."],
  },
  {
    slug: "currency-transfer", product: "CurrencyTransfer · FCA FX marketplace", payMethods: ["local_bank", "wire"], side: "payer", taxIncluded: null, receipt: null,
    name: "CurrencyTransfer", sourceUrl: "https://www.currencytransfer.com/", observedAt: "2026-11-30",
    appliesTo: input => ["GBP", "EUR", "USD", "AUD", "CAD", "CHF", "AED", "SGD", "ZAR"].includes(input.sourceCurrency)
      && ["GBP", "EUR", "USD", "AUD", "CAD", "CHF", "AED", "SGD", "ZAR"].includes(input.destinationCurrency)
      && input.sourceCurrency !== input.destinationCurrency
      && (input.context?.direction !== "receive" || input.sourceCurrency === "GBP")
      && senderCorridor(input, { countries: ["GB"] })
      ? null : "CurrencyTransfer matches personal and corporate FX transfers (£5,000+ min) across vetted FCA partners.",
    fee: input => ({ amount: 0, currency: input.sourceCurrency, parts: ["0% CurrencyTransfer platform fee (min £5,000 eq.; partner FX spread additional)"] }),
    partial: true,
    missing: ["Partner FCA broker live FX quote (requires ~£5,000 minimum transfer)."],
    notes: ["CurrencyTransfer connects personal and business senders to FCA-regulated FX brokers with 0% platform commission and competing live quotes above £5,000 eq. Illustrated at Railor's reference rate."],
  },
  {
    slug: "payhere", product: "PayHere · Sri Lanka international collection", payMethods: ["card", "local_bank"], taxIncluded: null, receipt: null,
    name: "PayHere", sourceUrl: "https://www.payhere.lk/pricing/", observedAt: "2026-11-30",
    appliesTo: input => input.destinationCurrency === "LKR"
      && ["USD", "GBP", "EUR", "AUD"].includes(input.sourceCurrency)
      && input.context?.direction === "receive" && input.context.profile !== "personal"
      ? null : "PayHere covers Sri Lankan (LKR) business and freelance multi-currency collections.",
    fee: input => ({ amount: round(input.amount * 0.0299), currency: input.sourceCurrency, parts: ["Published 2.99% PayHere Plus processing fee (3.30% Lite / 2.69% Premium; FX rate separate)"] }),
    partial: true,
    missing: ["Exact PayHere subscription tier (Lite/Plus/Premium) and CBSL local bank LKR conversion rate."],
    notes: ["PayHere is a Central Bank of Sri Lanka-approved payment gateway supporting USD, GBP, EUR, AUD and LKR payouts into Sri Lankan bank accounts. Illustrated at Railor's reference rate."],
  },
  {
    slug: "pouch-ph", product: "Pouch · Philippines USD ↔ PHP transfer", payMethods: ["transfer_service", "local_bank"], taxIncluded: null, receipt: null,
    name: "Pouch", sourceUrl: "https://pouch.ph/", observedAt: "2026-11-30",
    appliesTo: input => (input.sourceCurrency === "USD" && input.destinationCurrency === "PHP")
      || (input.sourceCurrency === "PHP" && input.destinationCurrency === "USD")
      ? null : "Pouch covers USD ↔ PHP instant local transfers (GCash/Maya/InstaPay & US ACH).",
    fee: input => ({ amount: 0, currency: input.sourceCurrency, parts: ["0 Pouch transfer fee (live USD/PHP Lightning conversion spread additional)"] }),
    partial: true,
    missing: ["Pouch's live USD/PHP Lightning conversion spread."],
    notes: ["Pouch.ph connects US bank/Lightning rails with Philippine GCash, Maya and InstaPay accounts (BSP-registered partner rails). Illustrated at Railor's reference rate."],
  },
  {
    slug: "juicyway", product: "Juicyway · Africa & global B2B multi-currency", payMethods: ["local_bank", "wire"], taxIncluded: null, receipt: null,
    name: "Juicyway", sourceUrl: "https://www.juicyway.com/", observedAt: "2026-11-30",
    appliesTo: input => input.context?.profile !== "personal"
      && ["USD", "GBP", "CAD", "NGN", "KES", "GHS", "ZAR"].includes(input.sourceCurrency)
      && ["USD", "GBP", "CAD", "NGN", "KES", "GHS", "ZAR"].includes(input.destinationCurrency)
      && input.sourceCurrency !== input.destinationCurrency
      ? null : "Juicyway covers cross-border B2B multi-currency collections and payouts across USD, GBP, CAD and Africa.",
    fee: () => ({ amount: 5, currency: "USD", parts: ["Indicative USD 5 flat B2B transaction fee (live market FX spread additional)"] }),
    partial: true,
    missing: ["Exact corridor flat tariff and live NGN/USD market exchange rate."],
    notes: ["Juicyway provides cross-border B2B multi-currency accounts (USD, GBP, CAD, NGN) on a flat-fee model. Illustrated at Railor's reference rate."],
  },
  {
    slug: "africhange", product: "Africhange · CA/UK/AU personal transfer", payMethods: ["local_bank", "transfer_service"], side: "payer", taxIncluded: null, receipt: null,
    name: "Africhange", sourceUrl: "https://africhange.com/", observedAt: "2026-12-16",
    appliesTo: input => (
      (input.sourceCurrency === "CAD" && senderCorridor(input, { countries: ["CA"] }))
      || (input.sourceCurrency === "GBP" && senderCorridor(input, { countries: ["GB"] }))
      || (input.sourceCurrency === "AUD" && senderCorridor(input, { countries: ["AU"] }))
    ) && ["NGN", "GHS", "KES", "INR", "MXN", "GBP", "USD", "EUR", "CAD", "AUD", "ZAR"].includes(input.destinationCurrency)
      && input.sourceCurrency !== input.destinationCurrency
      ? null : "Africhange covers Canada, UK and Australia outbound transfers to Africa, India and major currencies.",
    fee: input => ({ amount: 0, currency: input.sourceCurrency, parts: ["0 upfront transfer fee on eligible corridors (live Africhange FX margin additional)"] }),
    partial: true,
    missing: ["Africhange's live corridor FX spread and any payment-method charge."],
    notes: ["Africhange is registered with FINTRAC (Canada), FCA partner rails (UK), and AUSTRAC (Australia) for fast bank/Interac transfers to Nigeria, Ghana, Kenya, India and major currencies. Illustrated at Railor's reference rate."],
  },
  {
    slug: "sendsprint", product: "SendSprint · US/UK/CA to Africa transfer", payMethods: ["card", "local_bank", "transfer_service"], side: "payer", taxIncluded: null, receipt: null,
    name: "SendSprint", sourceUrl: "https://sendsprint.com/", observedAt: "2026-12-16",
    appliesTo: input => (
      (input.sourceCurrency === "USD" && senderCorridor(input, { countries: ["US"] }))
      || (input.sourceCurrency === "GBP" && senderCorridor(input, { countries: ["GB"] }))
      || (input.sourceCurrency === "CAD" && senderCorridor(input, { countries: ["CA"] }))
    ) && ["NGN", "GHS", "KES", "ZAR"].includes(input.destinationCurrency)
      ? null : "SendSprint covers US, UK and Canada transfers to Nigeria, Ghana, Kenya and South Africa.",
    fee: input => ({ amount: 5, currency: input.sourceCurrency, parts: [`Published flat ${input.sourceCurrency} 5 transfer fee (FX rate spread additional)`] }),
    partial: true,
    missing: ["SendSprint's live corridor exchange-rate spread."],
    notes: ["SendSprint sends funds from the US, UK and Canada to bank accounts and mobile wallets in Nigeria, Ghana, Kenya and South Africa on a flat-fee model. Illustrated at Railor's reference rate."],
  },
  {
    slug: "moneytrans", product: "Moneytrans · Europe global remittance", payMethods: ["local_bank", "card", "transfer_service"], side: "payer", taxIncluded: null, receipt: null,
    name: "Moneytrans", sourceUrl: "https://www.moneytrans.eu/", observedAt: "2026-12-19",
    appliesTo: input => (
      (input.sourceCurrency === "EUR" && senderCorridor(input, { countries: ["BE", "FR", "ES", "IT", "DE", "NL", "IE", "PT", "AT", "LU"] }))
      || (input.sourceCurrency === "GBP" && senderCorridor(input, { countries: ["GB"] }))
    ) && ["MAD", "TND", "DZD", "EGP", "JOD", "LBP", "XOF", "XAF", "GHS", "NGN", "KES", "ETB", "CDF", "TZS", "UGX", "RWF", "ZMW", "MZN", "MWK", "BWP", "MUR", "MXN", "COP", "PEN", "DOP", "BRL", "BOB", "PYG", "UYU", "CRC", "GTQ", "HNL", "JMD", "PHP", "INR", "PKR", "BDT", "NPR", "LKR", "VND", "KHR", "TRY", "UAH", "RON", "PLN", "BGN", "ALL", "RSD", "GEL", "AMD", "AZN", "KZT", "UZS"].includes(input.destinationCurrency)
      ? null : "Moneytrans covers EU/UK outbound remittances to Africa, Latin America, Asia and Eastern Europe.",
    fee: input => ({ amount: 3.99, currency: input.sourceCurrency, parts: [`Indicative corridor transfer fee from ${input.sourceCurrency} 3.99 (FX margin additional)`] }),
    partial: true,
    missing: ["Moneytrans's corridor-specific transfer fee and live FX margin."],
    notes: ["Moneytrans Payment Services SA is a National Bank of Belgium-regulated payment institution serving 140+ countries across bank deposit, mobile wallet and cash pickup. Illustrated at Railor's reference rate."],
  },
  {
    slug: "send-payments", product: "Send Payments · AU/NZ international FX", payMethods: ["local_bank", "wire", "transfer_service"], side: "payer", taxIncluded: null, receipt: null,
    name: "Send Payments", sourceUrl: "https://www.sendpayments.com/", observedAt: "2026-12-16",
    appliesTo: input => (
      (input.sourceCurrency === "AUD" && senderCorridor(input, { countries: ["AU"] }))
      || (input.sourceCurrency === "NZD" && senderCorridor(input, { countries: ["NZ"] }))
    ) && ["USD", "GBP", "EUR", "CAD", "NZD", "AUD", "SGD", "HKD", "JPY", "CHF", "INR", "PHP", "THB", "ZAR", "AED"].includes(input.destinationCurrency)
      && input.sourceCurrency !== input.destinationCurrency
      ? null : "Send Payments covers AUSTRAC/ASIC-regulated AUD and NZD personal & business transfers.",
    fee: input => ({ amount: 0, currency: input.sourceCurrency, parts: ["0 Send Payments transfer fee on personal/business online transfers (FX spread additional)"] }),
    partial: true,
    missing: ["Send Payments's live broker exchange-rate spread."],
    notes: ["Send Payments (AFSL 509635, AUSTRAC registered) offers $0-fee personal and business international transfers from Australia and New Zealand with competitive bank-beating FX spreads. Illustrated at Railor's reference rate."],
  },
  {
    slug: "e9pay", product: "E9pay · South Korea overseas remittance", payMethods: ["local_bank", "transfer_service"], side: "payer", taxIncluded: null, receipt: null,
    name: "E9pay", sourceUrl: "https://www.e9pay.co.kr/", observedAt: "2026-12-16",
    appliesTo: input => input.sourceCurrency === "KRW" && senderCorridor(input, { countries: ["KR"] })
      && ["VND", "PHP", "THB", "IDR", "NPR", "KHR", "LKR", "PKR", "BDT", "INR", "CNY", "JPY", "USD", "AUD", "CAD", "GBP", "EUR", "UZS", "MNT", "MMK"].includes(input.destinationCurrency)
      ? null : "E9pay covers South Korea (KRW) licensed small-amount overseas remittances to 20+ countries.",
    fee: () => ({ amount: 5_000, currency: "KRW", parts: ["Published KRW 5,000 standard corridor remittance fee (varies by payout rail; FX spread additional)"] }),
    partial: true,
    missing: ["E9pay's live KRW corridor exchange rate and payout-channel fee tier."],
    notes: ["E9pay is South Korea's first Ministry of Strategy and Finance-licensed small-amount overseas remittance provider (Reg. #2017-1). Illustrated at Railor's reference rate."],
  },
  {
    slug: "seven-bank", product: "Seven Bank · Japan international money transfer", payMethods: ["local_bank", "transfer_service"], side: "payer", taxIncluded: null, receipt: null,
    name: "Seven Bank", sourceUrl: "https://www.sevenbank.co.jp/soukin/en/", observedAt: "2026-12-16",
    appliesTo: input => input.sourceCurrency === "JPY" && senderCorridor(input, { countries: ["JP"] })
      && ["PHP", "VND", "IDR", "INR", "NPR", "PKR", "BDT", "LKR", "THB", "CNY", "USD", "EUR", "GBP", "AUD", "CAD", "BRL", "PEN", "MXN"].includes(input.destinationCurrency)
      ? null : "Seven Bank covers Japan (JPY) ATM and mobile app international money transfers to 200+ countries.",
    fee: input => {
      const tier = input.amount <= 10_000 ? 400 : input.amount <= 50_000 ? 750 : input.amount <= 100_000 ? 890 : input.amount <= 250_000 ? 990 : 1_500;
      return { amount: tier, currency: "JPY", parts: [`Published Seven Bank JPY ${tier.toLocaleString("en-US")} tiered remittance fee (partner FX margin additional)`] };
    },
    partial: true,
    missing: ["Seven Bank / Western Union live JPY exchange-rate spread and corridor-specific payout tier."],
    notes: ["Seven Bank International Money Transfer lets Japan residents send JPY via Seven Bank app or 27,000+ 7-Eleven ATMs to 200+ countries and territories. Illustrated at Railor's reference rate."],
  },
  {
    slug: "remitguru", product: "RemitGuru · UK/EU/SG to India remittance", payMethods: ["local_bank", "card", "transfer_service"], side: "payer", taxIncluded: null, receipt: null,
    name: "RemitGuru", sourceUrl: "https://www.remitguru.com/", observedAt: "2026-12-16",
    appliesTo: input => input.destinationCurrency === "INR"
      && (
        (input.sourceCurrency === "GBP" && senderCorridor(input, { countries: ["GB"] }))
        || (input.sourceCurrency === "EUR" && senderCorridor(input, { countries: ["DE", "FR", "NL", "IE", "IT", "ES", "BE", "AT", "PT"] }))
        || (input.sourceCurrency === "SGD" && senderCorridor(input, { countries: ["SG"] }))
      )
      ? null : "RemitGuru covers UK, Eurozone and Singapore personal transfers to Indian bank accounts.",
    fee: input => ({ amount: 0, currency: input.sourceCurrency, parts: ["0 fee above minimum threshold (small-transfer fee and FX spread additional)"] }),
    partial: true,
    missing: ["RemitGuru's live corridor INR exchange rate and small-amount fee threshold."],
    notes: ["RemitGuru specializes in online money transfers from the UK, Europe and Singapore directly into Indian bank accounts. Illustrated at Railor's reference rate."],
  },
  {
    slug: "dolex", product: "DolEx · US to Mexico & LatAm transfer", payMethods: ["card", "local_bank", "transfer_service"], side: "payer", taxIncluded: null, receipt: null,
    name: "DolEx Dollar Express", sourceUrl: "https://www.dolex.com/", observedAt: "2026-12-16",
    appliesTo: input => input.sourceCurrency === "USD" && senderCorridor(input, { countries: ["US"] })
      && ["MXN", "GTQ", "HNL", "DOP", "COP", "PEN", "BRL", "CRC", "PHP", "NIO"].includes(input.destinationCurrency)
      ? null : "DolEx covers US outbound remittances to Mexico, Central & South America and the Philippines.",
    fee: () => ({ amount: 4.99, currency: "USD", parts: ["Indicative USD 4.99 corridor transfer fee (FX margin additional)"] }),
    partial: true,
    missing: ["DolEx's live corridor exchange-rate spread and exact state/funding fee."],
    notes: ["DolEx Dollar Express is a licensed US money transmitter offering online, app and branch-network remittances to Mexico, LatAm and the Philippines. Illustrated at Railor's reference rate."],
  },
  {
    slug: "maxi-transfers", product: "Maxi Transfers · US to LatAm transfer", payMethods: ["card", "local_bank", "transfer_service"], side: "payer", taxIncluded: null, receipt: null,
    name: "Maxi Transfers", sourceUrl: "https://www.maxitransfers.com/", observedAt: "2026-12-16",
    appliesTo: input => input.sourceCurrency === "USD" && senderCorridor(input, { countries: ["US"] })
      && ["MXN", "GTQ", "HNL", "DOP", "COP", "PEN", "BRL", "CRC", "PYG", "BOB", "NIO"].includes(input.destinationCurrency)
      ? null : "Maxi Transfers covers US outbound remittances to Mexico, Central & South America and the Caribbean.",
    fee: () => ({ amount: 4.99, currency: "USD", parts: ["Indicative USD 4.99 corridor transfer fee (FX margin additional)"] }),
    partial: true,
    missing: ["Maxi Transfers's live corridor exchange-rate spread and exact payout-method fee."],
    notes: ["Maxi Money Services is a US-licensed money transmitter specializing in bank deposit and cash pickup corridors across Mexico and Latin America. Illustrated at Railor's reference rate."],
  },
  {
    slug: "barri", product: "Barri · US to Mexico & Central America transfer", payMethods: ["card", "local_bank", "transfer_service"], side: "payer", taxIncluded: null, receipt: null,
    name: "Barri Financial Group", sourceUrl: "https://www.barri.com/", observedAt: "2026-12-16",
    appliesTo: input => input.sourceCurrency === "USD" && senderCorridor(input, { countries: ["US"] })
      && ["MXN", "GTQ", "HNL", "DOP", "COP", "CRC", "NIO", "PEN"].includes(input.destinationCurrency)
      ? null : "Barri Financial Group covers US outbound remittances to Mexico and Central/South America.",
    fee: () => ({ amount: 3.99, currency: "USD", parts: ["Indicative USD 3.99 corridor transfer fee (FX margin additional)"] }),
    partial: true,
    missing: ["Barri's live corridor exchange-rate spread and exact funding-method fee."],
    notes: ["Barri Financial Group offers app and agent remittances from the US to Mexico and Central America with bank deposit and cash pickup. Illustrated at Railor's reference rate."],
  },
  {
    slug: "kantox", product: "Kantox · Automated B2B FX management", payMethods: ["local_bank", "wire"], taxIncluded: null, receipt: null,
    name: "Kantox", sourceUrl: "https://www.kantox.com/", observedAt: "2026-12-16",
    appliesTo: input => input.context?.profile !== "personal"
      && ["EUR", "GBP", "USD", "CHF", "PLN", "CAD", "AUD", "JPY", "SEK", "NOK", "DKK", "MXN", "BRL", "AED", "SGD"].includes(input.sourceCurrency)
      && ["EUR", "GBP", "USD", "CHF", "PLN", "CAD", "AUD", "JPY", "SEK", "NOK", "DKK", "MXN", "BRL", "AED", "SGD"].includes(input.destinationCurrency)
      && input.sourceCurrency !== input.destinationCurrency
      ? null : "Kantox (BNP Paribas) covers enterprise automated FX management and hedging.",
    fee: input => ({ amount: 0, currency: input.sourceCurrency, parts: ["Contracted SaaS / corporate FX pricing (custom spread confirmed in Kantox)"] }),
    partial: true,
    missing: ["Kantox's bespoke corporate FX spread and platform subscription fee."],
    notes: ["Kantox (a BNP Paribas company) automates corporate FX risk management, dynamic hedging and cross-border payments across 140+ currencies. Illustrated at Railor's reference rate."],
  },
  {
    slug: "argentex", product: "Argentex · Corporate FX & global payments", payMethods: ["local_bank", "wire"], taxIncluded: null, receipt: null,
    name: "Argentex", sourceUrl: "https://www.argentex.com/", observedAt: "2026-12-16",
    appliesTo: input => input.context?.profile !== "personal"
      && ["GBP", "EUR", "USD", "AUD", "CAD", "CHF", "JPY", "AED", "SGD", "ZAR", "PLN", "MXN"].includes(input.sourceCurrency)
      && ["GBP", "EUR", "USD", "AUD", "CAD", "CHF", "JPY", "AED", "SGD", "ZAR", "PLN", "MXN"].includes(input.destinationCurrency)
      && input.sourceCurrency !== input.destinationCurrency
      ? null : "Argentex covers FCA/DNB/ASIC-regulated corporate FX, forwards and multi-currency accounts.",
    fee: input => ({ amount: 0, currency: input.sourceCurrency, parts: ["0 standard payment fee (bespoke corporate FX spread additional)"] }),
    partial: true,
    missing: ["Argentex's bespoke corporate FX spread for your volume tier."],
    notes: ["Argentex provides regulated institutional and corporate FX execution, hedging and global accounts across the UK, EU, Australia and Dubai. Illustrated at Railor's reference rate."],
  },
  {
    slug: "3s-money", product: "3S Money · Corporate multi-currency accounts", payMethods: ["local_bank", "wire"], taxIncluded: null, receipt: null,
    name: "3S Money", sourceUrl: "https://3s.money/", observedAt: "2026-12-16",
    appliesTo: input => input.context?.profile !== "personal"
      && ["GBP", "EUR", "USD", "AED", "CHF", "CAD", "AUD", "PLN", "SGD", "HKD", "JPY", "ZAR", "TRY"].includes(input.sourceCurrency)
      && ["GBP", "EUR", "USD", "AED", "CHF", "CAD", "AUD", "PLN", "SGD", "HKD", "JPY", "ZAR", "TRY"].includes(input.destinationCurrency)
      && input.sourceCurrency !== input.destinationCurrency
      ? null : "3S Money covers high-value corporate multi-currency IBAN, ACH, FPS and SWIFT payments.",
    fee: input => ({ amount: round(input.amount * 0.005), currency: input.sourceCurrency, parts: ["Indicative 0.50% B2B transfer/FX schedule (custom monthly account & wire tariff separate)"] }),
    partial: true,
    missing: ["3S Money's account-specific transfer fee, monthly fee and bespoke FX spread."],
    notes: ["3S Money is regulated in the UK (FCA), EU (CSSF Luxembourg) and Dubai (DFSA) for high-value international corporate payments across 65+ currencies and 190+ countries. Illustrated at Railor's reference rate."],
  },
  {
    slug: "tipalti", product: "Tipalti · Global AP & mass payouts", payMethods: ["local_bank", "wire"], taxIncluded: null, receipt: null,
    name: "Tipalti", sourceUrl: "https://tipalti.com/", observedAt: "2026-12-16",
    appliesTo: input => input.context?.profile !== "personal"
      && ["USD", "EUR", "GBP", "CAD", "AUD", "SGD", "ILS"].includes(input.sourceCurrency)
      && input.sourceCurrency !== input.destinationCurrency
      ? null : "Tipalti covers B2B global accounts payable and automated supplier/creator payouts to 200+ countries.",
    fee: input => ({ amount: 0, currency: input.sourceCurrency, parts: ["Per-payout rail fee + FX margin quoted on Tipalti enterprise plan"] }),
    partial: true,
    missing: ["Tipalti's per-payout rail fee (ACH/SEPA/local/wire) and FX conversion spread."],
    notes: ["Tipalti automates global accounts payable, tax compliance (W-8/W-9) and cross-border mass payouts in 120 currencies across 200+ countries. Illustrated at Railor's reference rate."],
  },
  {
    slug: "papaya-global", product: "Papaya Global · Workforce & payroll payments", payMethods: ["local_bank", "wire"], taxIncluded: null, receipt: null,
    name: "Papaya Global", sourceUrl: "https://www.papayaglobal.com/", observedAt: "2026-12-16",
    appliesTo: input => input.context?.profile !== "personal"
      && ["USD", "EUR", "GBP", "CAD", "AUD", "SGD", "CHF", "AED", "ILS"].includes(input.sourceCurrency)
      && input.sourceCurrency !== input.destinationCurrency
      ? null : "Papaya Global covers global payroll, EOR and contractor payouts across 160+ countries.",
    fee: input => ({ amount: 0, currency: input.sourceCurrency, parts: ["Enterprise payroll platform fee + local payout FX spread"] }),
    partial: true,
    missing: ["Papaya Global's per-employee platform fee and contracted FX margin."],
    notes: ["Papaya Global delivers regulated cross-border payroll and contractor disbursements across 160+ countries via dedicated local payment rails (powered by its Azimo payment licenses). Illustrated at Railor's reference rate."],
  },
  {
    slug: "remote", product: "Remote · Global EOR & contractor payouts", payMethods: ["local_bank", "wire"], taxIncluded: null, receipt: null,
    name: "Remote", sourceUrl: "https://remote.com/pricing", observedAt: "2026-12-19",
    appliesTo: input => input.context?.profile !== "personal"
      && ["USD", "EUR", "GBP", "CAD", "AUD", "SGD", "CHF", "AED", "JPY", "HKD", "NZD", "SEK", "NOK", "DKK", "PLN"].includes(input.sourceCurrency)
      && input.sourceCurrency !== input.destinationCurrency
      ? null : "Remote covers global payroll, EOR and contractor payouts across 190+ countries.",
    fee: input => ({ amount: 0, currency: input.sourceCurrency, parts: ["Published plans: EOR from USD 599/mo, Global Payroll from USD 29/mo, Contractor Management from USD 29/mo (live FX spread & per-seat tier separate)"] }),
    partial: true,
    missing: ["Remote's per-seat subscription tier (EOR / Global Payroll / Contractor Management) and live local-currency FX conversion spread."],
    notes: ["Remote publishes Employer of Record from USD 599/employee/mo, Global Payroll from USD 29/employee/mo, and Contractor Management from USD 29/contractor/mo across 190+ countries. Illustrated at Railor's reference rate."],
  },
  {
    slug: "monex", product: "Monex USA · Corporate FX & global wires", payMethods: ["local_bank", "wire"], taxIncluded: null, receipt: null,
    name: "Monex USA", sourceUrl: "https://www.monexusa.com/", observedAt: "2026-12-16",
    appliesTo: input => input.context?.profile !== "personal"
      && ["USD", "EUR", "GBP", "CAD", "MXN", "AUD", "JPY", "CHF", "CNY", "BRL", "INR", "SGD", "HKD"].includes(input.sourceCurrency)
      && ["USD", "EUR", "GBP", "CAD", "MXN", "AUD", "JPY", "CHF", "CNY", "BRL", "INR", "SGD", "HKD"].includes(input.destinationCurrency)
      && input.sourceCurrency !== input.destinationCurrency
      ? null : "Monex USA covers corporate spot FX, forwards and international business wires.",
    fee: input => ({ amount: 0, currency: input.sourceCurrency, parts: ["$0 standard wire fee on qualified corporate FX trades (dealer FX spread additional)"] }),
    partial: true,
    missing: ["Monex USA's dealer-quoted corporate FX spread."],
    notes: ["Monex USA (part of Monex S.A.B. de C.V.) provides corporate FX execution, hedging and global B2B payments across 130+ currencies. Illustrated at Railor's reference rate."],
  },
  {
    slug: "stonex", product: "StoneX Payments · Global institutional & emerging-market FX", payMethods: ["local_bank", "wire"], taxIncluded: null, receipt: null,
    name: "StoneX Payments", sourceUrl: "https://www.stonex.com/", observedAt: "2026-12-16",
    appliesTo: input => input.context?.profile !== "personal"
      && ["USD", "EUR", "GBP", "CAD", "AUD", "CHF", "SGD", "HKD", "JPY", "AED"].includes(input.sourceCurrency)
      && input.sourceCurrency !== input.destinationCurrency
      ? null : "StoneX Payments covers institutional & corporate local-currency payments across 140+ currencies and 180+ countries.",
    fee: input => ({ amount: 0, currency: input.sourceCurrency, parts: ["Institutional wholesale FX spread & corridor wire schedule confirmed per account"] }),
    partial: true,
    missing: ["StoneX Payments's institutional FX spread and corridor settlement fee."],
    notes: ["StoneX Payments maintains a 375+ correspondent bank network enabling local-currency corporate and NGO payouts in 140+ currencies across 180+ countries. Illustrated at Railor's reference rate."],
  },
  {
    slug: "halo-financial", product: "Halo Financial · UK FCA currency broker", payMethods: ["local_bank", "wire"], side: "payer", taxIncluded: null, receipt: null,
    name: "Halo Financial", sourceUrl: "https://www.halofinancial.com/", observedAt: "2026-12-16",
    appliesTo: input => (input.sourceCurrency === "GBP" || input.destinationCurrency === "GBP")
      && ["GBP", "EUR", "USD", "AUD", "CAD", "NZD", "CHF", "ZAR", "AED"].includes(input.sourceCurrency)
      && ["GBP", "EUR", "USD", "AUD", "CAD", "NZD", "CHF", "ZAR", "AED"].includes(input.destinationCurrency)
      && input.sourceCurrency !== input.destinationCurrency
      && senderCorridor(input, { countries: ["GB"] })
      ? null : "Halo Financial covers FCA-authorised UK personal & business currency transfers.",
    fee: input => ({ amount: 0, currency: input.sourceCurrency, parts: ["£0 transfer fee on qualifying trades (broker FX margin additional)"] }),
    partial: true,
    missing: ["Halo Financial's live broker-quoted exchange-rate spread."],
    notes: ["Halo Financial is an FCA-authorised UK FX specialist offering spot transfers, forward contracts and market orders for property, expat and corporate payments. Illustrated at Railor's reference rate."],
  },
  {
    slug: "spartan-fx", product: "Spartan FX · UK currency specialist", payMethods: ["local_bank", "wire"], side: "payer", taxIncluded: null, receipt: null,
    name: "Spartan FX", sourceUrl: "https://www.spartanfx.co.uk/", observedAt: "2026-12-16",
    appliesTo: input => (input.sourceCurrency === "GBP" || input.destinationCurrency === "GBP")
      && ["GBP", "EUR", "USD", "AUD", "CAD", "NZD", "CHF", "ZAR", "AED", "PLN"].includes(input.sourceCurrency)
      && ["GBP", "EUR", "USD", "AUD", "CAD", "NZD", "CHF", "ZAR", "AED", "PLN"].includes(input.destinationCurrency)
      && input.sourceCurrency !== input.destinationCurrency
      && senderCorridor(input, { countries: ["GB"] })
      ? null : "Spartan FX covers UK personal & business high-value currency transfers.",
    fee: input => ({ amount: 0, currency: input.sourceCurrency, parts: ["£0 transfer fee on standard transfers (live FX spread additional)"] }),
    partial: true,
    missing: ["Spartan FX's live broker exchange-rate spread."],
    notes: ["Spartan FX is a UK currency broker regulated via FCA-authorised payment partners offering personal and corporate FX transfers with dedicated account managers. Illustrated at Railor's reference rate."],
  },
  {
    slug: "clear-currency", product: "Clear Currency · UK FCA currency broker", payMethods: ["local_bank", "wire"], side: "payer", taxIncluded: null, receipt: null,
    name: "Clear Currency", sourceUrl: "https://www.clearcurrency.co.uk/", observedAt: "2026-12-16",
    appliesTo: input => (input.sourceCurrency === "GBP" || input.destinationCurrency === "GBP")
      && ["GBP", "EUR", "USD", "AUD", "CAD", "NZD", "CHF", "ZAR", "AED", "SGD"].includes(input.sourceCurrency)
      && ["GBP", "EUR", "USD", "AUD", "CAD", "NZD", "CHF", "ZAR", "AED", "SGD"].includes(input.destinationCurrency)
      && input.sourceCurrency !== input.destinationCurrency
      && senderCorridor(input, { countries: ["GB"] })
      ? null : "Clear Currency covers FCA-regulated UK personal and business FX transfers.",
    fee: input => ({ amount: 0, currency: input.sourceCurrency, parts: ["£0 transfer fee on standard transfers (broker FX spread additional)"] }),
    partial: true,
    missing: ["Clear Currency's live broker-quoted exchange-rate spread."],
    notes: ["Clear Currency is an FCA-authorised UK currency broker providing personal and corporate spot and forward transfers across 35+ currencies. Illustrated at Railor's reference rate."],
  },
  {
    slug: "rbc-international", product: "RBC · International Money Transfer (online)", payMethods: ["local_bank", "wire"], side: "payer", taxIncluded: null, receipt: null,
    name: "RBC International Money Transfer", sourceUrl: "https://www.rbcroyalbank.com/banking-services/international-money-transfer/", observedAt: "2026-12-19",
    appliesTo: input => input.sourceCurrency === "CAD" && senderCorridor(input, { countries: ["CA"] })
      && ["USD", "GBP", "EUR", "INR", "PHP", "MXN", "AUD", "NZD", "JPY", "CNY", "HKD", "SGD", "CHF", "PKR", "BDT", "LKR", "NPR", "VND", "THB", "IDR", "MYR", "KRW", "TWD", "COP", "BRL", "PEN", "CLP", "DOP", "JMD", "CRC", "ZAR", "NGN", "KES", "GHS", "UGX", "TZS", "EGP", "MAD", "AED", "SAR", "QAR", "KWD", "ILS", "PLN", "CZK", "HUF", "RON", "SEK", "NOK", "DKK"].includes(input.destinationCurrency)
      ? null : "RBC International Money Transfer covers CAD online transfers from Royal Bank of Canada accounts to 130+ countries.",
    fee: () => ({ amount: 0, currency: "CAD", parts: ["Published CAD 0 online transfer fee (RBC retail FX markup ~2%–3%+ additional)"] }),
    partial: true,
    missing: ["RBC's retail exchange-rate markup (typically 2%–3%+ over mid-market) and any intermediary bank deductions."],
    notes: ["Royal Bank of Canada charges CAD 0 online transfer fee for RBC International Money Transfers; cost is built into RBC's retail exchange rate. Illustrated at Railor's reference rate."],
  },
  {
    slug: "scotiabank-international", product: "Scotiabank · International Money Transfer", payMethods: ["local_bank", "wire"], side: "payer", taxIncluded: null, receipt: null,
    name: "Scotiabank International Money Transfer", sourceUrl: "https://www.scotiabank.com/ca/en/personal/bank-accounts/international-money-transfer.html", observedAt: "2026-12-16",
    appliesTo: input => input.sourceCurrency === "CAD" && senderCorridor(input, { countries: ["CA"] })
      && ["USD", "GBP", "EUR", "INR", "PHP", "MXN", "AUD", "JPY", "CNY", "HKD", "SGD", "CHF", "COP", "PEN", "DOP", "JMD", "BRL", "PKR", "VND", "AED"].includes(input.destinationCurrency)
      ? null : "Scotiabank International Money Transfer covers CAD online transfers to 50+ countries.",
    fee: () => ({ amount: 1.99, currency: "CAD", parts: ["Published CAD 1.99 standard online transfer fee (often promo-waived; Scotiabank FX markup additional)"] }),
    partial: true,
    missing: ["Scotiabank's retail exchange-rate markup and any receiving-bank fees."],
    notes: ["Scotiabank International Money Transfer sends CAD online from eligible Scotiabank accounts (standard CAD 1.99 fee, frequently waived on promotions) plus Scotiabank's retail FX spread. Illustrated at Railor's reference rate."],
  },
  {
    slug: "bmo-global", product: "BMO · Global Money Transfer", payMethods: ["local_bank", "wire"], side: "payer", taxIncluded: null, receipt: null,
    name: "BMO Global Money Transfer", sourceUrl: "https://www.bmo.com/main/personal/bank-accounts/global-money-transfer/", observedAt: "2026-12-16",
    appliesTo: input => input.sourceCurrency === "CAD" && senderCorridor(input, { countries: ["CA"] })
      && ["USD", "GBP", "EUR", "INR", "PHP", "MXN", "AUD", "JPY", "CNY", "HKD", "SGD", "CHF", "PKR", "VND", "BRL", "ZAR", "NGN", "AED"].includes(input.destinationCurrency)
      ? null : "BMO Global Money Transfer covers CAD online transfers from Bank of Montreal accounts to 50+ countries.",
    fee: input => ({ amount: input.destinationCurrency === "USD" ? 0 : 5, currency: "CAD", parts: [input.destinationCurrency === "USD" ? "Published CAD 0 online fee to US (BMO FX markup additional)" : "Published CAD 5.00 standard fee (CAD 0 on Performance/Premium plans; BMO FX markup additional)"] }),
    partial: true,
    missing: ["BMO's retail exchange-rate markup and eligible chequing-plan fee waiver."],
    notes: ["BMO Global Money Transfer charges CAD 5 standard fee online (CAD 0 to the US and on eligible chequing plans) plus BMO's retail FX conversion margin. Illustrated at Railor's reference rate."],
  },
  {
    slug: "westpac", product: "Westpac · Online International Money Transfer", payMethods: ["local_bank", "wire"], side: "payer", taxIncluded: null, receipt: null,
    name: "Westpac", sourceUrl: "https://www.westpac.com.au/personal-banking/services/international-transfers/", observedAt: "2026-12-19",
    appliesTo: input => input.sourceCurrency === "AUD" && senderCorridor(input, { countries: ["AU"] })
      && ["USD", "GBP", "EUR", "NZD", "CAD", "SGD", "HKD", "JPY", "CHF", "INR", "PHP", "VND", "IDR", "THB", "MYR", "CNY", "TWD", "KRW", "PKR", "BDT", "LKR", "NPR", "ZAR", "MUR", "BWP", "KES", "AED", "SAR", "QAR", "KWD", "ILS", "PLN", "CZK", "HUF", "SEK", "NOK", "DKK", "MXN", "BRL", "FJD"].includes(input.destinationCurrency)
      ? null : "Westpac covers AUD online foreign-currency international money transfers from Australia.",
    fee: () => ({ amount: 0, currency: "AUD", parts: ["Published AUD 0 online fee when sent in foreign currency (Westpac retail FX spread ~3%–4% + correspondent fees additional)"] }),
    partial: true,
    missing: ["Westpac's retail FX conversion margin (~3%–4%) and any correspondent/recipient bank fees."],
    notes: ["Westpac charges AUD 0 online transfer fee when sending in a foreign currency (AUD 20 if sent in AUD; AUD 32 in-branch), with Westpac's retail FX spread built into the rate. Illustrated at Railor's reference rate."],
  },
  {
    slug: "nab", product: "NAB · Online International Money Transfer", payMethods: ["local_bank", "wire"], side: "payer", taxIncluded: null, receipt: null,
    name: "NAB", sourceUrl: "https://www.nab.com.au/personal/international-banking/transfer-money-overseas", observedAt: "2026-12-19",
    appliesTo: input => input.sourceCurrency === "AUD" && senderCorridor(input, { countries: ["AU"] })
      && ["USD", "GBP", "EUR", "NZD", "CAD", "SGD", "HKD", "JPY", "CHF", "INR", "PHP", "VND", "IDR", "THB", "MYR", "CNY", "TWD", "KRW", "PKR", "BDT", "LKR", "NPR", "ZAR", "MUR", "BWP", "KES", "AED", "SAR", "QAR", "KWD", "ILS", "PLN", "CZK", "HUF", "SEK", "NOK", "DKK", "MXN", "BRL"].includes(input.destinationCurrency)
      ? null : "NAB covers AUD online foreign-currency international money transfers from Australia.",
    fee: () => ({ amount: 0, currency: "AUD", parts: ["Published AUD 0 online fee when sent in foreign currency (NAB retail FX spread ~3%–4% + correspondent fees additional)"] }),
    partial: true,
    missing: ["NAB's retail FX conversion margin (~3%–4%) and any intermediary/recipient bank deductions."],
    notes: ["National Australia Bank charges AUD 0 online transfer fee when sending in a foreign currency (AUD 30 if sent in AUD or in-branch), plus NAB's retail exchange-rate margin. Illustrated at Railor's reference rate."],
  },
  {
    slug: "enbd-directremit", product: "Emirates NBD · DirectRemit (instant digital)", payMethods: ["local_bank", "transfer_service"], side: "payer", taxIncluded: null, receipt: null,
    name: "Emirates NBD DirectRemit", sourceUrl: "https://www.emiratesnbd.com/en/personal-banking/ways-of-banking/directremit", observedAt: "2026-12-16",
    appliesTo: input => input.sourceCurrency === "AED" && senderCorridor(input, { countries: ["AE"] })
      && ["INR", "PKR", "PHP", "LKR", "EGP", "GBP"].includes(input.destinationCurrency)
      ? null : "Emirates NBD DirectRemit covers UAE AED 0 digital transfers to India, Pakistan, Philippines, Sri Lanka, Egypt and UK.",
    fee: () => ({ amount: 0, currency: "AED", parts: ["Published AED 0 digital DirectRemit fee (Emirates NBD FX spread additional)"] }),
    partial: true,
    missing: ["Emirates NBD's live DirectRemit retail FX exchange-rate spread."],
    notes: ["Emirates NBD DirectRemit charges AED 0 transfer and correspondent fees via ENBD X / Online Banking to India, Pakistan, Philippines, Sri Lanka, UK and Emirates NBD Egypt accounts (60-second credit on partner rails). Illustrated at Railor's reference rate."],
  },
  // --- Global Payroll & EOR Platforms ---
  {
    slug: "oyster", product: "Oyster HR · Global EOR & contractor payouts", payMethods: ["local_bank", "wire"], taxIncluded: null, receipt: null,
    name: "Oyster HR", sourceUrl: "https://www.oysterhr.com/pricing", observedAt: "2026-12-19",
    appliesTo: input => input.context?.profile !== "personal"
      && ["USD", "EUR", "GBP", "CAD", "AUD", "SGD", "CHF", "AED", "JPY", "HKD", "NZD", "SEK", "NOK", "DKK", "PLN"].includes(input.sourceCurrency)
      && input.sourceCurrency !== input.destinationCurrency
      ? null : "Oyster HR covers global EOR, payroll and contractor payouts across 180+ countries.",
    fee: input => ({ amount: 0, currency: input.sourceCurrency, parts: ["Published plans: EOR from USD 599/mo (annual) and Global Contractors USD 29/contractor/mo (per-seat fee & live FX spread separate)"] }),
    partial: true,
    missing: ["Oyster HR's per-seat EOR/contractor subscription fee and live local-currency payout FX spread."],
    notes: ["Oyster HR publishes Employer of Record from USD 599/employee/mo (billed annually) and Global Contractors at USD 29/contractor/mo across 180+ countries. Illustrated at Railor's reference rate."],
  },
  {
    slug: "multiplier", product: "Multiplier · Global EOR, payroll & contractors", payMethods: ["local_bank", "wire"], taxIncluded: null, receipt: null,
    name: "Multiplier", sourceUrl: "https://www.usemultiplier.com/pricing", observedAt: "2026-12-19",
    appliesTo: input => input.context?.profile !== "personal"
      && ["USD", "EUR", "GBP", "CAD", "AUD", "SGD", "CHF", "AED", "JPY", "HKD", "NZD", "SEK", "NOK", "DKK", "PLN"].includes(input.sourceCurrency)
      && input.sourceCurrency !== input.destinationCurrency
      ? null : "Multiplier covers global EOR, payroll and contractor payouts across 150+ countries.",
    fee: input => ({ amount: 0, currency: input.sourceCurrency, parts: ["Published plans: EOR from USD 459–499/mo, Global Payroll from USD 20/employee/mo, Contractors from USD 40/mo (per-seat fee & live FX spread separate)"] }),
    partial: true,
    missing: ["Multiplier's per-seat EOR/payroll/contractor tier fee and live local-currency FX conversion spread."],
    notes: ["Multiplier publishes Employer of Record from USD 459–499/mo, Global Payroll from USD 20/employee/mo, and Contractor Management from USD 40/mo across 150+ countries. Illustrated at Railor's reference rate."],
  },
  {
    slug: "gusto", product: "Gusto · US payroll & international contractor payouts", payMethods: ["local_bank"], taxIncluded: null, receipt: null,
    name: "Gusto", sourceUrl: "https://gusto.com/product/pricing", observedAt: "2026-12-19",
    appliesTo: input => input.context?.profile !== "personal"
      && input.sourceCurrency === "USD"
      && input.destinationCurrency !== "USD"
      ? null : "Gusto covers US business USD funding for international contractor payouts across 120+ countries.",
    fee: () => ({ amount: 0, currency: "USD", parts: ["Published Contractor Only plan USD 35/mo + USD 6/contractor/mo (international contractor FX spread & base plan fee separate)"] }),
    partial: true,
    missing: ["Gusto's monthly plan/per-contractor subscription fee and live international contractor payout FX conversion spread."],
    notes: ["Gusto's Contractor Only plan publishes USD 35/mo base + USD 6/contractor/mo and supports international contractor payments to 120+ countries in local currency. Illustrated at Railor's reference rate."],
  },
  {
    slug: "ontop", product: "Ontop · Global contractor & EOR payouts", payMethods: ["local_bank", "wire"], taxIncluded: null, receipt: null,
    name: "Ontop", sourceUrl: "https://www.getontop.com/pricing", observedAt: "2026-12-19",
    appliesTo: input => input.context?.profile !== "personal"
      && ["USD", "EUR", "GBP", "CAD", "AUD", "SGD", "CHF", "AED", "MXN", "BRL", "COP"].includes(input.sourceCurrency)
      && input.sourceCurrency !== input.destinationCurrency
      ? null : "Ontop covers global contractor payouts and Employer of Record hiring across 150+ countries.",
    fee: input => ({ amount: 0, currency: input.sourceCurrency, parts: ["Published plans: Contractor Pro from USD 49/contractor/mo, EOR from USD 499/mo (per-seat fee, withdrawal rail fee & live FX spread separate)"] }),
    partial: true,
    missing: ["Ontop's per-seat contractor/EOR subscription fee, worker withdrawal rail fee, and live FX conversion spread."],
    notes: ["Ontop publishes Contractor Pro from USD 49/contractor/mo and Employer of Record from USD 499/employee/mo with multi-rail worker payouts across 150+ countries. Illustrated at Railor's reference rate."],
  },
  {
    slug: "rippling", product: "Rippling · Global Payroll, EOR & Contractors", payMethods: ["local_bank", "wire"], taxIncluded: null, receipt: null,
    name: "Rippling", sourceUrl: "https://www.rippling.com/pricing", observedAt: "2026-12-19",
    appliesTo: input => input.context?.profile !== "personal"
      && ["USD", "EUR", "GBP", "CAD", "AUD", "SGD", "CHF", "AED", "JPY", "HKD", "NZD", "SEK", "NOK", "DKK", "PLN"].includes(input.sourceCurrency)
      && input.sourceCurrency !== input.destinationCurrency
      ? null : "Rippling covers Global Payroll, EOR and international contractor payouts across 185+ countries.",
    fee: input => ({ amount: 0, currency: input.sourceCurrency, parts: ["Custom per-seat Global Payroll, EOR and Global Contractors pricing across 185+ countries (platform seat fee & live FX spread separate)"] }),
    partial: true,
    missing: ["Rippling's per-user Global Payroll/EOR/Contractor subscription quote and live FX conversion spread."],
    notes: ["Rippling supports Global Payroll, Employer of Record, and international contractor payouts in local currency across 185+ countries; platform fees are quoted per workforce seat. Illustrated at Railor's reference rate."],
  },
  // --- Thin-Corridor Pakistan Freelancer & Digital Wallet Receiving ---
  {
    slug: "sadapay", product: "SadaPay · Pakistan freelancer & personal receiving", payMethods: ["local_bank", "card", "transfer_service"], side: "recipient", taxIncluded: null, receipt: null,
    name: "SadaPay", sourceUrl: "https://sadapay.pk/", observedAt: "2026-12-19",
    appliesTo: input => input.destinationCurrency === "PKR"
      && ["USD", "GBP", "EUR", "AED", "SAR", "CAD", "AUD", "SGD"].includes(input.sourceCurrency)
      ? null : "SadaPay covers inbound PKR receiving in Pakistan via personal IBAN/remittances and SadaBiz freelancer payment links.",
    fee: input => ({ amount: 0, currency: input.sourceCurrency, parts: ["PKR 0 SadaPay personal IBAN/remittance credit fee (SadaBiz card payment-link fees & sender/Payoneer FX spread separate)"] }),
    partial: true,
    missing: ["Originating transfer/Payoneer withdrawal fee, SadaBiz card payment-link fee where applicable, and live PKR exchange-rate spread."],
    notes: ["SadaPay (SBP-regulated Pakistani EMI) lets Pakistani freelancers and individuals receive international funds via IBAN/Raast remittances, linked Payoneer withdrawals, and SadaBiz payment links. Illustrated at Railor's reference rate."],
  },
  {
    slug: "nayapay", product: "NayaPay · Pakistan digital wallet & Payoneer receiving", payMethods: ["local_bank", "transfer_service"], side: "recipient", taxIncluded: null, receipt: null,
    name: "NayaPay", sourceUrl: "https://www.nayapay.com/", observedAt: "2026-12-19",
    appliesTo: input => input.destinationCurrency === "PKR"
      && ["USD", "GBP", "EUR", "AED", "SAR", "CAD", "AUD", "SGD"].includes(input.sourceCurrency)
      ? null : "NayaPay covers inbound PKR wallet/IBAN home remittances and Payoneer freelancer withdrawals in Pakistan.",
    fee: input => ({ amount: 0, currency: input.sourceCurrency, parts: ["PKR 0 NayaPay incoming IBAN/home-remittance credit fee (sender MTO or Payoneer withdrawal fee & PKR FX spread separate)"] }),
    partial: true,
    missing: ["Originating remittance partner or Payoneer withdrawal fee and live PKR conversion rate."],
    notes: ["NayaPay (SBP-licensed Pakistani EMI) supports zero-credit-fee PKR IBAN/Raast home remittances and direct Payoneer freelancer withdrawals into Pakistani PKR wallets. Illustrated at Railor's reference rate."],
  },
];

/**
 * Products whose price can't be verified from the provider's own pages. They
 * are listed with what is known and why there's no number — never ranked, and
 * never priced from AI answers, forums or third-party blogs.
 */
export const UNPRICED_PRODUCTS: Array<{ slug: string; name: string; product: string; sourceUrl: string; observedAt: string; appliesTo(input: PriceCheckInput): boolean; reason: string }> = [
  {
    // Priced above for USD service-export receipts; this covers the rest of the same product.
    slug: "wise", name: "Wise Business", product: "Wise Business · India receiving account",
    sourceUrl: "https://wise.com/in/pricing/business/receive", observedAt: "2026-11-18",
    appliesTo: input => input.context?.direction === "receive" && input.context.country === "IN" && input.context.profile !== "personal"
      && input.destinationCurrency === "INR" && input.context.paymentMethod !== "transfer_service" && input.context.paymentMethod !== "card"
      && wiseIndiaReceiving(input) !== null,
    reason: "Wise shows this product's fee only in a calculator, and Railor has read it for USD to INR service-export receipts. Wise sets the fee per currency and purpose, so no amount is shown for this combination. Check it in your Wise Business account.",
  },
];

function cloneRow(row: PriceRow): PriceRow {
  return {
    ...row,
    notes: [...row.notes],
    ...(row.missing ? { missing: [...row.missing] } : {}),
    ...(row.paymentMethods ? { paymentMethods: [...row.paymentMethods] } : {}),
    ...(row.publicComparison ? { publicComparison: { ...row.publicComparison } } : {}),
    ...(row.publicOffer ? { publicOffer: { ...row.publicOffer } } : {}),
  };
}

function round(n: number, dp = 2) {
  const f = 10 ** dp;
  return Math.round(n * f) / f;
}

async function marketEstimates(input: PriceCheckInput, fetcher: typeof fetch, partner?: PriceCheckDeps["comparisonFeed"]): Promise<PriceRow[]> {
  if (partner) {
    const body = await partner(input);
    if (!body) return [];
    // A provider can send more than one observation. Prefer the latest
    // verified fee and payout, even when a partial row comes first.
    const found = new Map<string, PriceRow>();
    for (const provider of body.providers ?? []) {
      const providers = (provider.quotes ?? []).map(quote => ({ ...provider, quotes: [quote] }));
      for (const row of comparisonRows(input, { ...body, providers })) {
        if (!row.publicComparison || row.partial) continue;
        const previous = found.get(row.providerSlug);
        if (!previous || previous.observedAt < row.observedAt) found.set(row.providerSlug, row);
      }
    }
    return [...found.values()];
  }
  const params = new URLSearchParams({ sourceCurrency: input.sourceCurrency.toUpperCase(), targetCurrency: input.destinationCurrency.toUpperCase(), sendAmount: String(input.amount) });
  const response = await fetcher(`https://api.wise.com/v4/comparisons/?${params}`, { signal: AbortSignal.timeout(10_000) });
  if (!response.ok) return [];
  return comparisonRows(input, await response.json() as ComparisonFeed);
}

function fromQuote(q: UnifiedQuote, name: string, basis: PriceBasis, extra: { delivery?: string | null; notes?: string[]; source: PriceRow["source"] }): PriceRow {
  return {
    providerSlug: q.providerSlug,
    providerName: name,
    basis,
    recipientAmount: q.recipientAmount ?? null,
    feeAmount: q.feeAmount ?? null,
    feeCurrency: q.feeCurrency ?? null,
    rate: q.exchangeRate ? Number(q.exchangeRate) : null,
    totalCostPct: null,
    partial: q.costPartial,
    delivery: quotedDuration(q.estimatedArrivalMinutes) ?? extra.delivery ?? null,
    observedAt: q.observedAt,
    expiresAt: q.expiresAt,
    source: extra.source,
    notes: [...(q.costPartial ? [q.costNote ?? "Excludes the transfer fee — the provider's quote covers FX only."] : []), ...(extra.notes ?? [])],
  };
}

const wiseEuroGuide = "https://wise.com/help/articles/2932149/guide-to-eur-transfers";
const wiseTransferReceipt = "https://wise.com/help/articles/2977946/how-do-i-download-a-transfer-confirmation";
const wiseRemittanceTax = "https://wise.com/help/articles/3uQHBn8NCiafZqlTWMvfkO/remittance-tax";
const isUsdToEur = (input: PriceCheckInput) => input.sourceCurrency === "USD" && input.destinationCurrency === "EUR";

// All requests joining the same in-flight OFX call share one foreground deadline.
// The weak key is the exact public quote promise, never an account or price.
const ofxWaits = new WeakMap<Promise<PriceRow | null>, Promise<void>>();
function waitForOfx(quote: Promise<PriceRow | null>, budgetMs: number): Promise<void> {
  const existing = ofxWaits.get(quote);
  if (existing) return existing;
  const wait = new Promise<void>(resolve => {
    const timer = setTimeout(resolve, budgetMs);
    void quote.then(() => {
      clearTimeout(timer);
      resolve();
    });
  });
  ofxWaits.set(quote, wait);
  return wait;
}

// A public sanity check for consecutive edits. Never price a transfer from this
// value. Only provider calculators run for the current amount can supply a row.
type Benchmark = { reference: NonNullable<PriceCheckResult["reference"]>; until: number };
const benchmarks = new Map<string, Benchmark>();
registerCacheReset(() => benchmarks.clear());

function rememberBenchmark(key: string, reference: Benchmark["reference"], expiresAt?: string) {
  const observed = Date.parse(reference.observedAt);
  const until = Math.min(observed + 10_000, expiresAt ? Date.parse(expiresAt) : Infinity);
  if (!(observed <= Date.now() && until > Date.now() && reference.rate > 0 && Number.isFinite(reference.rate))) return;
  if ((benchmarks.get(key)?.until ?? 0) >= until) return;
  benchmarks.set(key, { reference: { ...reference }, until });
  if (benchmarks.size > 128) benchmarks.delete(benchmarks.keys().next().value!);
}

/**
 * Default sending country inferred strictly for querying public live transfer
 * calculators when a caller runs an unscoped currency-pair check (e.g. MCP
 * `compare_prices` with no `context`). Never mutates `result.input.context`
 * or fabricates account eligibility.
 */
const UNSCOPED_ORIGIN_BY_CURRENCY: Record<string, string> = {
  USD: "US", GBP: "GB", EUR: "DE", CAD: "CA", AUD: "AU", NZD: "NZ",
  SGD: "SG", HKD: "HK", MYR: "MY", JPY: "JP", CHF: "CH", AED: "AE",
  PLN: "PL", INR: "IN", SEK: "SE", NOK: "NO", DKK: "DK", CZK: "CZ",
  HUF: "HU", RON: "RO", TRY: "TR", KZT: "KZ", PEN: "PE",
};

export async function comparePrices(rawInput: PriceCheckInput, deps: PriceCheckDeps = {}): Promise<PriceCheckResult> {
  const input: PriceCheckInput = {
    ...rawInput,
    sourceCurrency: rawInput.sourceCurrency.trim().toUpperCase(),
    destinationCurrency: rawInput.destinationCurrency.trim().toUpperCase(),
    destinationCountry: rawInput.destinationCountry?.trim().toUpperCase() || undefined,
  };
  if (!Number.isFinite(input.amount) || !(input.amount > 0) || input.amount > 1_000_000_000 || !/^[A-Z]{3}$/.test(input.sourceCurrency) || !/^[A-Z]{3}$/.test(input.destinationCurrency)) {
    throw new Error("Pick two currencies and an amount above zero.");
  }
  const fetcher = deps.fetcher ?? deps.publicTransport ?? fetch;
  if (input.context) input.context = CustomerContext.parse(input.context);
  const now = deps.now ?? new Date();
  const rows: PriceRow[] = [];
  const unavailable: PriceUnavailable[] = [];
  const quoteRequest = { sourceAsset: input.sourceCurrency, destinationCurrency: input.destinationCurrency, destinationCountry: input.destinationCountry, amount: input.amount };

  // Injected fetchers (tests) bypass the shared cache; explicit refreshes use a 3s coalesce window.
  const cache = <T>(key: string, ttlMs: number | ((value: T) => number), load: () => Promise<T>) => (deps.fetcher ? load() : shared(key, ttlMs, load, Boolean(deps.fresh)));
  const useInternalCache = !deps.fetcher && !deps.fresh;
  const pair = `${input.sourceCurrency}:${input.destinationCurrency}:${input.amount}:${input.destinationCountry ?? ""}`;
  const unscopedOrigin = !input.context ? UNSCOPED_ORIGIN_BY_CURRENCY[input.sourceCurrency] : undefined;
  const liveInput: PriceCheckInput = unscopedOrigin
    ? { ...input, context: { profile: "personal", purpose: "personal", direction: "send", country: unscopedOrigin } }
    : input;
  const usBankCurrency = usBankRemittanceCorridor(liveInput);
  const asporaCurrency = asporaQuoteCurrency(liveInput);
  const indiaBankReference = input.context?.direction === "send" && input.context.country === "IN" && input.sourceCurrency === "INR";
  const personal = liveInput.context?.profile === "personal" && liveInput.context.purpose === "personal";
  const personalSend = personal && input.context?.direction === "send";
  const preferWiseBank = isUsdToEur(input)
    || input.context?.paymentMethod === "local_bank"
    || (input.context?.direction === "send" && input.context.profile === "business" &&
      BUSINESS_SEND_PURPOSES.has(input.context.purpose) && !input.context.paymentMethod)
    || indiaBankReference || personalSend;
  // Calculator eligibility and products can differ even when there is no
  // payment method. A cached refusal for one profile must not hide another.
  const consumerPair = [pair, liveInput.context?.country, liveInput.context?.direction, liveInput.context?.paymentMethod,
    liveInput.context?.profile, liveInput.context?.purpose].join(":");
  const wiseProfileType = input.context?.direction === "send" && (input.context.profile === "business" || input.context.profile === "sole_proprietor")
    ? "BUSINESS" as const
    : personalSend ? "PERSONAL" as const : undefined;
  // Race only the wait, never the quote or its cache entry. A late response
  // remains available for the next identical check, with its original timestamp.
  const ofxStart = Date.now();
  const loadOfx = () => ofxPublicPrice(liveInput, fetcher, now).catch(() => null);
  const ofx = deps.fetcher ? loadOfx() : shared(
    `ofx:${consumerPair}`,
    row => row ? Math.max(0, 30_000 - (Date.now() - ofxStart)) : 5_000,
    loadOfx,
    Boolean(deps.fresh),
  );
  let ofxRow: PriceRow | null | undefined;
  const ofxDone = ofx.then(row => { ofxRow = row; });
  // The corporate calculator often takes longer than the consumer preview.
  // Start the budget in parallel with the other providers, never after them.
  // A Canadian fee-bearing payment requires two sequential quotes.
  const ofxBudgetMs = ofxBusinessRoute(liveInput)?.fee ? 2_400
    : input.context?.profile === "business" && input.context.direction === "send" ? 1_200 : 180;
  const ofxWait = deps.deferPublicQuote ? waitForOfx(ofx, ofxBudgetMs) : ofxDone;
  const wiseTask = cache(`wise:${pair}:${preferWiseBank}:${indiaBankReference}:${wiseProfileType ?? ""}`, 15_000, () => wisePublicQuote(quoteRequest, fetcher, preferWiseBank, indiaBankReference, wiseProfileType, deps.now)).catch((error: Error) => error);
  // Use only the supplier's own timestamped FX and published invoice charges.
  // Each adapter rejects unrelated requests before fetching its shared rate table.
  const supplierExample = deps.supplierEstimates
    ? decafSupplierEstimate(liveInput, fetcher, now, !deps.fetcher, deps.fresh)
    : null;
  const invoices = [
    // No background crawling, connected accounts, scheduled reads or
    // customer data. Both calls are to Poplin’s public pricing connector.
    ...(deps.supplierEstimates ? [{ slug: "poplin", limit: .05,
      quote: poplinInvoicePrice(liveInput, fetcher, now, !deps.fetcher, deps.fresh).catch(() => null) }] : []),
    { slug: "altitude", limit: .05, quote: altitudeBusinessPrice(liveInput, fetcher, now, !deps.fetcher, deps.fresh).catch(() => null) },
    { slug: "techfx", limit: .03, quote: techFxInvoice(liveInput, fetcher, now, !deps.fetcher, deps.fresh).catch(() => null) },
    { slug: "eversend", limit: .05, quote: eversendInvoicePrice(liveInput, fetcher, now, !deps.fetcher, deps.fresh).catch(() => null) },
  ];
  const xflowRates = cache(`xflow-flat:${consumerPair}`, row => row ? 30_000 : 5_000,
    () => xflowFlatRates(liveInput, fetcher, now)).catch(() => null);
  const retailTasks = [
    ...(personal ? [
      cache(`sendwave:${consumerPair}`, 30_000, () => sendwavePublicPrice(liveInput, fetcher, now)),
      cache(`lemfi:${consumerPair}`, 30_000, () => lemfiPublicPrice(liveInput, fetcher, now)),
      cache(`worldremit:${consumerPair}`, 30_000, () => worldRemitPublicPrice(liveInput, fetcher, now)),
      cache(`remitly-multi:${consumerPair}`, 30_000, () => remitlyPublicPrice(liveInput, fetcher, now)),
      cache(`xoom-multi:${consumerPair}`, 30_000, () => xoomPublicPrice(liveInput, fetcher, now)),
      cache(`western-union:${consumerPair}`, 30_000, () => westernUnionPublicPrice(liveInput, fetcher, now)),
      riaPublicPrice(liveInput, fetcher, now, useInternalCache),
      careemPublicPrice(liveInput, fetcher, now, useInternalCache),
      taptapSendPublicPrice(liveInput, fetcher, now, useInternalCache),
      nalaPublicPrice(liveInput, fetcher, now, useInternalCache),
      flutterwaveSendPublicPrice(liveInput, fetcher, now, useInternalCache),
      cache(`pandaremit:${consumerPair}`, 30_000, () => pandaRemitPublicPrice(liveInput, fetcher, now)),
      cache(`koronapay:${consumerPair}`, 30_000, () => koronaPayPublicPrice(liveInput, fetcher, now)),
      cache(`paysend:${consumerPair}`, 30_000, () => paysendPublicPrice(liveInput, fetcher, now)),
      smilesRemitPublicPrice(liveInput, fetcher, now, useInternalCache),
      bookMyForexPublicPrice(liveInput, fetcher, now, useInternalCache),
      dcomPublicPrice(liveInput, fetcher, now, useInternalCache),
      cache(`pangea:${consumerPair}`, 30_000, () => pangeaPublicPrice(liveInput, fetcher, now)),
      felixPagoPublicPrice(liveInput, fetcher, now, useInternalCache),
      cache(`profee:${consumerPair}`, 30_000, () => profeePublicPrice(liveInput, fetcher, now)),
    ] : []),
    // Remitly limits repeat callers and its own page keeps a price for five minutes.
    remitlyBusinessPrice(liveInput, fetcher, now, !deps.fetcher, deps.fresh),
    cache(`xflow-invoice:${consumerPair}`, row => row ? 30_000 : 5_000, () => xflowBusinessPrice(liveInput, fetcher, now)),
    cache(`wallex-business:${consumerPair}`, row => row ? Math.max(0, Math.min(30_000, Date.parse(row.expiresAt!) - Date.now())) : 5_000,
      () => wallexBusinessPrice(liveInput, fetcher, now)),
    cache(`onepip:${consumerPair}`, row => row ? 30_000 : 5_000, () => onepipPublicPrice(liveInput, fetcher, now)),
    cache(`orbitremit:${consumerPair}`, 30_000, () => orbitRemitPublicPrice(liveInput, fetcher, now)),
    cache(`gmo-aozora:${consumerPair}`, row => row ? Math.max(0, Math.min(30_000, Date.parse(row.expiresAt!) - Date.now())) : 5_000,
      () => japanSupplierPrice(liveInput, fetcher, now, !deps.fetcher, deps.fresh)),
    tapBusinessPrice(liveInput, fetcher, now, !deps.fetcher, deps.fresh),
    cache(`currencyfair-business:${consumerPair}`, row => row ? 30_000 : 5_000, () =>
      liveInput.sourceCurrency === "CHF" ? euSupplierPrice(liveInput, fetcher, now) : usSupplierPrice(liveInput, fetcher, now)),
    alaanPublicPrice(liveInput, fetcher, now, !deps.fetcher, deps.fresh),
    globalWebPayPublicPrice(liveInput, fetcher, now, !deps.fetcher, deps.fresh),
    remitbeePublicPrice(liveInput, fetcher, now, useInternalCache),
    internetowyKantorPublicPrice(liveInput, fetcher, now, useInternalCache),
    cache(`instarem:${consumerPair}`, 30_000, () => instaremPublicPrice(liveInput, fetcher, now)),
    cache(`atlantic-money:${consumerPair}`, 30_000, () => atlanticMoneyPublicPrice(liveInput, fetcher, now)),
    cache(`singx:${consumerPair}`, 30_000, () => singxPublicPrice(liveInput, fetcher, now)),
    cache(`moneymatch:${consumerPair}`, 30_000, () => moneyMatchPublicPrice(liveInput, fetcher, now)),
    cache(`transfergo:${consumerPair}`, 30_000, () => transferGoPublicPrice(liveInput, fetcher, now)),
    cache(`rextie:${consumerPair}`, 30_000, () => rextiePublicPrice(liveInput, fetcher, now)),
    cache(`kambista:${consumerPair}`, 30_000, () => kambistaPublicPrice(liveInput, fetcher, now)),
    walutomatPublicPrice(liveInput, fetcher, now, useInternalCache),
    bitsoPublicPrice(liveInput, fetcher, now, useInternalCache),
  ];
  const retailCalculators = Promise.allSettled(retailTasks);
  const extra = personal ? Promise.all([
    asiaExtraQuotes(liveInput, now, fetcher).catch(() => []),
    deps.guestCalculators?.(liveInput, now).catch(() => []) ?? [],
  ]).then(groups => groups.flat()) : Promise.resolve([]);
  const pageChecksReady = deps.feePageChecks?.().catch(() => new Map<string, FeePageCheck>());
  let bankPreview: ((row: PriceRow) => void) | undefined;
  const revolutRegion = input.context?.direction === "send" ? input.context.country : "GB";
  const sources = [
    deps.connectedQuotes ? deps.connectedQuotes(input).catch(() => []) : Promise.resolve([]),
    wiseTask,
    input.includeMarket ? cache(deps.comparisonFeed ? `market:partner:${consumerPair}` : `market:${pair}`, 30_000, () => marketEstimates(input, fetcher, deps.comparisonFeed)).catch(() => []) : Promise.resolve([]),
    input.sourceCurrency === "USD"
      ? Promise.resolve(1)
      : cache(`usd:${input.sourceCurrency}`, 30_000, () => wisePublicQuote({ sourceAsset: input.sourceCurrency, destinationCurrency: "USD", amount: 1000 }, fetcher))
          .then((q) => Number(q.exchangeRate))
          .catch(() => null),
    deps.platformQuotes ? deps.platformQuotes(input).catch(() => []) : Promise.resolve([]),
    cache(`revolut:${revolutRegion}:${pair}`, 30_000, () => revolutPublicReference(input, fetcher, now)).catch(() => null),
    cache(`skydo-fx:${input.sourceCurrency}:${input.destinationCurrency}:${input.destinationCountry ?? ""}`, 20_000, () => skydoPublicFx(input, fetcher, now)).catch(() => null),
    cache(`mulya-fx:${input.sourceCurrency}:${input.destinationCurrency}:${input.destinationCountry ?? ""}`, 20_000, () => mulyaPublicFx(input, fetcher, now)).catch(() => null),
    // Ask for exactly one amount. For a reviewed local Explore transfer
    // the FX principal excludes the bank fee. Other routes stay indicative.
    hasAirwallexBankPrice(input)
      ? cache(`airwallex-local:${consumerPair}`, 15_000, () => airwallexBankPrice(input, fetcher, now)).catch(() => null)
      : hasAirwallexPublicReference(input) ? cache(`airwallex-public-fx:${consumerPair}`, 15_000, () => airwallexPublicReference(input, fetcher, now)).catch(() => null) : Promise.resolve(null),
    hasAlAnsariPublicReference(input) ? cache(`al-ansari-public-fx:${pair}`, 30_000, () => alAnsariPublicReference(input, fetcher, now)).catch(() => null) : Promise.resolve(null),
    usBankCurrency ? cache(`us-bank-remittances:${pair}`, 30_000, () => usBankRemittanceRows(usBankCurrency, input.amount, fetcher, now, row => bankPreview?.(row))) : Promise.resolve([]),
    asporaCurrency && !usBankCurrency ? cache(`aspora:${pair}`, 30_000, () => asporaBankQuote(asporaCurrency, input.amount, fetcher, now)).catch(() => null) : Promise.resolve(null),
    retailCalculators,
    ofxWait,
    extra,
  ] as const;
  const first = deps.firstPrices;
  let collecting = true;
  if (first) {
    const ready = new Map<string, PriceRow>();
    const [, , , usdTask, , revolut, , , airwallex, alAnsari, banks, aspora] = sources;
    const key = personal && !deps.fetcher ? [input.sourceCurrency, input.destinationCurrency, input.destinationCountry,
      input.context?.country, input.context?.direction, input.context?.paymentMethod].join(":") : null;
    const recent = key ? benchmarks.get(key) : undefined;
    let liveBenchmarkReady = false;
    let checkingFirst = false;
    const publish = async (early: PriceRow[], reference: Benchmark["reference"], usd: number, guard?: Benchmark) => {
      const webCheck = await validateAndRank(input, early, [], reference, input.amount * usd, first.webChecks, now);
      if (!collecting || (guard && (liveBenchmarkReady || guard.until <= Date.now()))) return;
      const visible = early.filter(row => row.recipientAmount != null && row.recipientAmount > 0
        && row.profileAssessment?.status !== "not_supported"
        && (!row.expiresAt || Date.parse(row.expiresAt) > Date.now())
        && (!row.publicOffer || Date.parse(row.publicOffer.displayUntil) > Date.now()));
      for (const row of visible) {
        row.shortfall = null;
        if (guard) row.totalCostPct = null;
      }
      if (visible.length) first.deliver({
        input, reference: guard ? null : reference, rows: visible, unavailable: [], generatedAt: now.toISOString(), webCheck,
      });
    };
    const add = (row: PriceRow | null) => {
      if (!collecting || row?.basis !== "live_public" || ready.has(row.providerSlug)) return;
      ready.set(row.providerSlug, row);
      // A provider can finish before Wise, particularly when its own fee
      // schedule covers several amounts. Require a known fee and a close match
      // to the recent public benchmark. Never show a prior rate or comparison.
      if (liveBenchmarkReady || checkingFirst || !recent || recent.until <= Date.now()
        || conditionalPrice(row) || row.feeAmount == null || row.feeCurrency !== input.sourceCurrency
        || !(row.rate && row.recipientAmount && row.feeAmount >= 0)
        || !(Math.abs(row.rate / recent.reference.rate - 1) <= 0.05)
        || !(Math.abs(row.recipientAmount / (input.amount * recent.reference.rate) - 1) <= 0.05)) return;
      checkingFirst = true;
      void usdTask.then(usd => {
        if (usd && collecting && !liveBenchmarkReady) return publish([cloneRow(row)], recent.reference, usd, recent);
      }).catch(() => undefined);
    };
    for (const task of [...retailTasks, revolut, airwallex, alAnsari, aspora, ofx]) {
      void task.then(add, () => undefined);
    }
    bankPreview = add;
    // Joined or cached requests can still use the complete batch.
    void banks.then(batch => batch.forEach(add), () => undefined);
    void Promise.all([wiseTask, usdTask]).then(async ([wise, usd]) => {
      if (!collecting || !usd || wise instanceof Error) return;
      liveBenchmarkReady = true;
      const early = [...ready.values()].map(cloneRow);
      const reference = addWisePublicPrice(input, wise, new Set(), early, [], indiaBankReference);
      if (!reference) return;
      if (key) rememberBenchmark(key, reference, wise.expiresAt);
      await publish(early, reference, usd);
    }).catch(() => undefined); // Preview errors never interrupt the complete check.
  }
  const [connected, wisePublic, market, usdRate, platformQuotes, revolutPublic, skydoFx, mulyaFx, airwallexPublic, alAnsariPublic, usBankRows, asporaPublic, retailReferences,, extraRows] = await Promise.all(sources);

  // Include OFX even past the budget if it arrived while another source was pending.
  if (ofxRow === undefined && deps.deferPublicQuote) {
    deps.deferPublicQuote(ofxDone);
    unavailable.push({ providerSlug: "ofx", providerName: "OFX", reason: "The live OFX quote is still pending. Refresh to check again." });
  }

  const connectedSlugs = new Set<string>();
  for (const c of connected) {
    if (c.quote?.expiresAt && (!Number.isFinite(Date.parse(c.quote.expiresAt)) || Date.parse(c.quote.expiresAt) <= now.getTime())) {
      unavailable.push({ providerSlug: c.providerSlug, providerName: c.providerName, reason: "The provider quote expired; refresh to request a new one." });
    } else if (c.quote) {
      const quote = c.quote;
      if (quote.accountContext !== "customer_connected" || quote.quoteType !== "live" || quote.providerSlug !== c.providerSlug
        || quote.sourceAsset !== input.sourceCurrency || quote.destinationCurrency !== input.destinationCurrency
        || quote.amount !== input.amount || (input.destinationCountry && quote.destinationCountry !== input.destinationCountry)) {
        unavailable.push({ providerSlug: c.providerSlug, providerName: c.providerName,
          reason: "The connected account did not return a matching live quote for this transfer." });
        continue;
      }
      rows.push(fromQuote(quote, c.providerName, "exact", { source: { label: "Your connected account" } }));
      connectedSlugs.add(c.providerSlug);
    } else unavailable.push({ providerSlug: c.providerSlug, providerName: c.providerName, reason: c.error ?? "The connected account returned no quote." });
  }
  const seenRetail = new Set<string>();
  const retailRows = retailReferences.flatMap(reference => reference.status === "fulfilled" && reference.value ? [reference.value] : []);
  const extraBySlug = new Map(extraRows.map(row => [row.providerSlug, row]));
  const liveRetail = [
    ...usBankRows,
    ...(ofxRow ? [ofxRow] : []),
    ...(asporaPublic ? [asporaPublic] : []),
    // Prefer an all-in live retail API quote over a browser welcome promo (e.g. OrbitRemit standard API),
    // while allowing a fee-priced guest calculator (e.g. Pangea USD 300 welcome) to replace a rate-only row.
    ...retailRows.map(row => (row.feeAmount === null && extraBySlug.get(row.providerSlug)?.feeAmount != null)
      ? extraBySlug.get(row.providerSlug)!
      : row),
    ...extraRows,
  ]
    .filter((row) => {
      if (seenRetail.has(row.providerSlug)) return false;
      seenRetail.add(row.providerSlug);
      return true;
    });
  const liveRetailSlugs = new Set(liveRetail.map(row => row.providerSlug));
  rows.push(...liveRetail.filter(row => !connectedSlugs.has(row.providerSlug)).map(cloneRow));
  rows.push(...publicOfferRows(input, now).filter(offer => !connectedSlugs.has(offer.providerSlug) && !liveRetailSlugs.has(offer.providerSlug)).map(cloneRow));
  for (const fx of [airwallexPublic?.basis === "published" ? null : airwallexPublic, alAnsariPublic]) {
    if (fx && !connectedSlugs.has(fx.providerSlug)) rows.push(cloneRow(fx));
  }
  if (revolutPublic && !connectedSlugs.has("revolut")) rows.push(cloneRow(revolutPublic));
  else if (!revolutPublic && !connectedSlugs.has("revolut") && input.context === undefined) unavailable.push({ providerSlug: "revolut", providerName: "Revolut", reason: "No public UK FX reference for this request. Public pricing does not confirm business eligibility or total transfer cost." });

  let reference = addWisePublicPrice(input, wisePublic, connectedSlugs, rows, unavailable, indiaBankReference);
  // Wise has no public quote for some pairs (USD to SAR). Without a benchmark, nothing can be measured against the fair rate,
  // so read an independent mid-market rate instead. It is labelled as such and never stands in for any provider's price.
  const fallbackFetcher = deps.fallbackFetcher ?? (deps.fetcher ? undefined : fetcher);
  if (!reference && fallbackFetcher) {
    const fallback = await cache(`mid-market:${input.sourceCurrency}:${input.destinationCurrency}`, 45_000, () => publicMidMarketRate(input.sourceCurrency, input.destinationCurrency, fallbackFetcher, now)).catch(() => null);
    if (fallback) reference = fallback;
  }
  let resolvedUsdRate = usdRate;
  if (resolvedUsdRate === null && input.sourceCurrency !== "USD" && fallbackFetcher) {
    resolvedUsdRate = await cache(`usd-mid:${input.sourceCurrency}`, 45_000, () => publicMidMarketRate(input.sourceCurrency, "USD", fallbackFetcher, now))
      .then((r) => r?.rate ?? null)
      .catch(() => null);
  }

  const amountUsd = resolvedUsdRate ? input.amount * resolvedUsdRate : null;
  if (!connectedSlugs.has("xflow") && !liveRetailSlugs.has("xflow")) {
    const supplier = xflowFlatInvoice(input, await xflowRates, reference?.rate, amountUsd, now);
    if (supplier) rows.push(supplier);
  }
  if (reference?.rate && Number.isFinite(reference.rate) && reference.rate > 0) {
    if (airwallexPublic?.basis === "published" && !connectedSlugs.has("airwallex") && airwallexPublic.rate
        && Math.abs(airwallexPublic.rate / reference.rate - 1) <= .05 && airwallexBankEvidence(input, airwallexPublic)) {
      rows.push(cloneRow(airwallexPublic));
    }
    for (const { slug, limit, quote } of invoices) {
      if (connectedSlugs.has(slug) || liveRetailSlugs.has(slug)) continue;
      const supplier = await quote;
      if (supplier?.rate && Math.abs(supplier.rate / reference.rate - 1) <= limit) rows.push(supplier);
    }
  }
  if (!connectedSlugs.has("skydo") && !liveRetailSlugs.has("skydo")) {
    const supplier = skydoInvoicePrice(input, skydoFx, reference?.rate, amountUsd, now);
    if (supplier) rows.push(supplier);
  }
  const receiving = input.context?.direction === "receive";
  const pageChecks = (await pageChecksReady) ?? new Map<string, FeePageCheck>();
  for (const schedule of PUBLISHED_PRICING) {
    if (connectedSlugs.has(schedule.slug) || liveRetailSlugs.has(schedule.slug) || (schedule.slug !== "wise" && rows.some((r) => r.providerSlug === schedule.slug))) continue;
    const reason = schedule.appliesTo(input);
    if (reason) continue;
    const scheduleSide = typeof schedule.side === "function"
      ? schedule.side(input)
      : schedule.side ?? (receiving && schedule.payMethods.includes("transfer_service") ? "payer" : undefined);
    const rawFx = schedule.slug === "skydo" ? skydoFx : schedule.slug === "mulya" ? mulyaFx ? { ...mulyaFx, usdRate: resolvedUsdRate ?? null } : null : null;
    // A wildly inconsistent public widget must not manufacture a winning price.
    const ownFx = rawFx && (!reference || Math.abs(rawFx.rate / reference.rate - 1) <= .05) ? rawFx : null;
    const scheduleRate = schedule.feeOnly ? null : ownFx?.rate ?? reference?.rate ?? null;
    const scheduleUsdRate = ownFx?.usdRate ?? resolvedUsdRate;
    const fee = schedule.fee(input, scheduleUsdRate ? input.amount * scheduleUsdRate : null, scheduleRate);
    if (!fee) {
      unavailable.push({ providerSlug: schedule.slug, providerName: schedule.name, reason: "This amount requires a custom plan or a reference rate is missing. Check the provider's published plan and account terms." });
      continue;
    }
    const scheduleUrl = fee.sourceUrl ?? schedule.sourceUrl;
    const feeInSource = schedule.feeOnly ? null : fee.amount === 0 ? 0 : fee.currency === input.sourceCurrency ? fee.amount : fee.currency === input.destinationCurrency && scheduleRate ? fee.amount / scheduleRate : fee.currency === "USD" && scheduleUsdRate ? fee.amount / scheduleUsdRate : null;
    if (feeInSource !== null && feeInSource >= input.amount) {
      unavailable.push({ providerSlug: schedule.slug, providerName: schedule.name, reason: "The published fee meets or exceeds this amount. Confirm the provider's minimum transaction size." });
      continue;
    }
    const recipient = scheduleRate && feeInSource !== null ? round((input.amount - feeInSource) * scheduleRate) : null;
    const bank = schedule.slug === "airwallex" && recipient !== null
      ? airwallexBankDetails(input, recipient, input.amount - (feeInSource ?? 0)) : null;
    if (bank?.unavailable) {
      unavailable.push({ providerSlug: schedule.slug, providerName: schedule.name, reason: "Outside Airwallex’s published local bank payout limits." });
      continue;
    }
    // A later clean re-read of the fee page moves the date forward; see fee-watch/schedule-date.ts.
    const checkedAt = confirmedScheduleDate(schedule.observedAt, pageChecks.get(`${schedule.slug} ${scheduleUrl}`));
    rows.push({
      providerSlug: schedule.slug,
      providerName: schedule.name,
      basis: "published",
      ...(scheduleSide ? { side: scheduleSide } : {}),
      recipientAmount: recipient,
      feeAmount: fee.amount,
      feeCurrency: fee.currency,
      ...(fee.feeItems ? { feeItems: fee.feeItems } : {}),
      ...(schedule.feeOnly && schedule.feeKind ? { publishedFeeKind: schedule.feeKind } : {}),
      ...(schedule.feeOnly ? { publishedFeeOnly: true as const, feeBreakdown: fee.parts.join(", ") } : {}),
      rate: scheduleRate,
      ...(ownFx
        ? { rateSource: { label: `${schedule.slug === "skydo" ? "Skydo" : "Mulya"} public calculator FX feed`, url: ownFx.source, observedAt: ownFx.observedAt } }
        : reference && !schedule.feeOnly
          ? { rateSource: { label: reference.source, url: reference.sourceUrl ?? "https://wise.com/", observedAt: reference.observedAt } }
          : {}),
      totalCostPct: null,
      partial: schedule.partial ?? false,
      delivery: fee.delivery ?? bank?.duration ?? null,
      observedAt: (checkedAt ?? new Date(`${schedule.observedAt}T00:00:00Z`)).toISOString(),
      source: { label: `${schedule.name} pricing page`, url: scheduleUrl },
      product: fee.plan ?? { id: `${schedule.slug}:published`, label: schedule.product },
      paymentMethods: [...(fee.payMethods ?? schedule.payMethods)],
      taxIncluded: schedule.taxIncluded,
      ...(schedule.taxNote ? { taxNote: schedule.taxNote } : {}),
      ...(schedule.missing?.length ? { missing: [...(bank?.conditions ?? []), ...schedule.missing] } : {}),
      receipt: schedule.receipt,
      notes: [...(bank ? [bank.note] : []), `Fee: ${fee.parts.join(", ")}.`, ...(checkedAt ? [`Fee recorded from the provider's page on ${schedule.observedAt}; Railor re-read the page on ${checkedAt.toISOString().slice(0, 10)} and its figures were unchanged.`] : []), ownFx ? `Uses ${schedule.slug === "skydo" ? "Skydo's timestamped" : "Mulya's retrieved"} public calculator FX observation from ${ownFx.observedAt}; this is indicative, not a locked account quote.${schedule.slug === "mulya" ? " Mulya's endpoint supplies no rate-publication timestamp; the date shown is when Railor retrieved it." : ""}` : schedule.feeOnly ? "Only the published fee is available for this transfer." : reference ? "Illustrated at the common reference rate; the provider's own conversion rate may differ." : "No usable FX rate, so the amount received can't be computed.", ...schedule.notes],
    });
  }

  for (const product of UNPRICED_PRODUCTS) {
    if (connectedSlugs.has(product.slug) || !product.appliesTo(input)) continue;
    unavailable.push({ providerSlug: product.slug, providerName: product.name, product: product.product, sourceUrl: product.sourceUrl, reason: product.reason });
  }

  // Cached public observations must not acquire another customer's profile or ranking.
  rows.push(...market.map(cloneRow));

  const connectable = typeof deps.connectable === "function" ? await deps.connectable() : deps.connectable;
  for (const provider of connectable ?? []) {
    if (provider.connected || rows.some((r) => r.providerSlug === provider.slug)) continue;
    // Already listed (e.g. Wise's public quote failed for this pair): one entry, now also connectable.
    const listed = unavailable.find((u) => u.providerSlug === provider.slug);
    if (listed) {
      listed.connectable = true;
      continue;
    }
    unavailable.push({ providerSlug: provider.slug, providerName: provider.name, reason: "Pricing is account-specific — connect to check the quote and its fee coverage for this route.", connectable: true });
  }

  const webCheck = await validateAndRank(input, rows, unavailable, reference, amountUsd, deps.webChecks, now);
  collecting = false;
  // Dated survey costs illustrate missing providers only. They never enter rows or ranking.
  const priced = new Set(rows.filter(r => r.recipientAmount != null && r.recipientAmount > 0)
    .map(r => surveyProviderSlug(r.providerSlug)));
  const illustrations = input.includeMarket && reference && personal
    ? surveyEstimates(input, reference.rate, now).filter(r => !priced.has(r.providerSlug))
    : [];
  const example = supplierExample && reference?.rate && Number.isFinite(reference.rate) && reference.rate > 0 &&
    !connectedSlugs.has("decaf") && rows.filter(r => r.costComplete && !r.partial && r.profileAssessment?.priceApplicable).length < 2
    ? await supplierExample : null;
  const supplierEstimate = example && reference && Math.abs(example.rate / reference.rate - 1) <= .05 ? example : null;
  return { input, reference, rows, unavailable, generatedAt: now.toISOString(), platformQuotes, historicalPricing: remittanceSurvey(input),
    ...(supplierEstimate ? { supplierEstimate } : {}),
    ...(illustrations.length ? { surveyEstimates: illustrations } : {}), ...(webCheck ? { webCheck } : {}) };
}

function addWisePublicPrice(input: PriceCheckInput, wisePublic: Awaited<ReturnType<typeof wisePublicQuote>> | Error,
  connectedSlugs: ReadonlySet<string>, rows: PriceRow[], unavailable: PriceUnavailable[], indiaBankReference: boolean) {
  let reference: PriceCheckResult["reference"] = null;
  if (!(wisePublic instanceof Error)) {
    const rate = Number(wisePublic.exchangeRate);
    if (Number.isFinite(rate) && rate > 0) reference = { rate, source: "Wise's public rate (Wise quotes the mid-market rate)", observedAt: wisePublic.observedAt };
    if (!connectedSlugs.has("wise")) {
      const wiseRow = fromQuote(wisePublic, "Wise", "live_public", {
        delivery: wisePublic.deliveryLabel ?? null,
        source: { label: "Wise public quote", url: "https://wise.com/" },
        notes: [`Paying ${wisePublic.payInLabel}. Your own account's price can be lower — connect Wise to see it.`],
      });
      if (wisePublic.fundingLabel) wiseRow.fundingLabel = wisePublic.fundingLabel;
      if (wisePublic.requestedProfile) wiseRow.requestedProfile = wisePublic.requestedProfile;
      if (wisePublic.optionScope) wiseRow.optionScope = { ...wisePublic.optionScope };
      if (wisePublic.reportedDiscount) wiseRow.reportedDiscount = true;
      if (wisePublic.payInMethod && wisePublic.payOutMethod) {
        wiseRow.observedMethods = { payIn: wisePublic.payInMethod, payOut: wisePublic.payOutMethod };
      }
      if (wisePublic.payInMethod === "BANK_TRANSFER") wiseRow.paymentMethods = ["local_bank", "transfer_service"];
      else if (wisePublic.payInMethod && ["DEBIT", "CREDIT", "CARD"].includes(wisePublic.payInMethod)) wiseRow.paymentMethods = ["card", "transfer_service"];
      if (indiaBankReference && wisePublic.payInMethod === "BANK_TRANSFER") {
        wiseRow.product = { id: "wise:india-bank", label: "Wise · Indian bank-funded transfer" };
        wiseRow.source.url = input.destinationCurrency === "USD"
          ? "https://wise.com/in/send-money/send-money-to-the-usa"
          : "https://wise.com/help/articles/2932151/guide-to-inr-transfers";
      }
      if (isUsdToEur(input)) {
        wiseRow.source.url = "https://wise.com/us/send-money/send-money-to-europe";
        if (wisePublic.payInMethod === "BANK_TRANSFER") {
          wiseRow.product = { id: "wise:usd-eur-bank", label: "Wise · sender-funded bank transfer" };
        }
        wiseRow.receipt = "The sender can download and share a PDF after the transfer completes.";
        wiseRow.taxNote = "Wise says its funding methods are exempt from the U.S. 1% remittance tax. Any other tax depends on the sender’s location.";
        const { platformFeeAmount, payoutFeeAmount } = wisePublic;
        if (wiseRow.feeCurrency === "USD" && wiseRow.feeAmount !== null
          && platformFeeAmount != null && payoutFeeAmount != null
          && round(platformFeeAmount + payoutFeeAmount) === wiseRow.feeAmount) {
          wiseRow.feeItems = [
            { label: "Funding fee", amount: platformFeeAmount },
            { label: "Wise fee", amount: payoutFeeAmount },
          ];
          wiseRow.feeBreakdown = `USD ${platformFeeAmount.toFixed(2)} funding + USD ${payoutFeeAmount.toFixed(2)} Wise fee`;
        }
        wiseRow.partial = wiseRow.partial || wiseRow.feeCurrency !== "USD" || wiseRow.feeAmount === null
          || wiseRow.feeAmount < 0 || wiseRow.recipientAmount === null || !reference
          || Math.abs(wiseRow.recipientAmount - (input.amount - wiseRow.feeAmount) * reference.rate) > .03;
      }
      // Some AED responses still offer only a disabled balance. A verified
      // personal bank option is priced separately from those references.
      if (input.sourceCurrency === "AED" && !personalWiseBankEvidence(input, wiseRow)) {
        wiseRow.partial = true;
        wiseRow.notes.unshift("UAE bank funding requires an eligible, verified personal account. This option does not confirm a bank-funded price for your request. https://wise.com/help/articles/2932360/guide-to-aed-transfers");
      }
      rows.push(wiseRow);
    }
  } else if (wisePublic instanceof WiseAmountLimitError) {
    if (!connectedSlugs.has("wise")) unavailable.push({ providerSlug: "wise", providerName: "Wise",
      reason: wisePublic.message, amountLimit: wisePublic.limit, sourceUrl: wiseRouteGuides(input).at(-1)?.url ?? "https://wise.com/" });
  } else {
    unavailable.push({ providerSlug: "wise", providerName: "Wise", reason: `No public quote: ${wisePublic.message}` });
  }
  return reference;
}

function conditionalPrice(row: PriceRow): boolean {
  return row.basis === "live_public" && !!(row.publicOffer || row.reportedDiscount || row.feeItems?.some(item => item.amount < 0));
}

// Several calculators start every row as partial until the sender's terms
// have been checked. An explicit incomplete cost from an adapter is binding.
function completeSendCost(input: PriceCheckInput, row: PriceRow): boolean {
  if (!isCompleteLivePublicQuote(row) || row.feeCurrency !== input.sourceCurrency ||
    row.feeAmount === null || row.feeAmount >= input.amount || !row.rate || !row.recipientAmount ||
    row.costComplete === false || (row.providerSlug === "wise" && row.partial)) return false;
  // Preserve a whole-unit receipt only when the provider returned both the
  // actual gross charge and the rounded payout for this budget.
  const rounding = row.payoutRounding;
  if (rounding) return row.providerSlug === "western-union" && rounding.kind === "whole_up"
    && Math.abs(rounding.gross - input.amount - row.feeAmount) < 1e-8
    && rounding.received === Math.ceil(input.amount * row.rate)
    && row.recipientAmount === round(rounding.received - row.feeAmount * row.rate);
  // The adapters normalize fee-on-top quotes to the same total budget.
  const net = (input.amount - row.feeAmount) * row.rate;
  const tolerance = currencyUnit(input.destinationCurrency) + currencyUnit(input.sourceCurrency) * row.rate / 2;
  return Number.isFinite(net) && Math.abs(row.recipientAmount - net) <= tolerance;
}

const currencyUnits = new Map<string, number>();
function currencyUnit(currency: string) {
  let unit = currencyUnits.get(currency);
  if (unit === undefined) {
    unit = 10 ** -(new Intl.NumberFormat("en", { style: "currency", currency }).resolvedOptions().maximumFractionDigits ?? 2);
    currencyUnits.set(currency, unit);
  }
  return unit;
}

// Wise only receives the currency pair. Limit product matching to the
// reviewed bank routes in the sender evidence checks.
const WISE_BANK_MARKETS = new Map<string, [string, string]>([
  ["USD:INR", ["US", "IN"]], ["GBP:INR", ["GB", "IN"]], ["EUR:INR", ["DE", "IN"]], ["CAD:INR", ["CA", "IN"]],
  ["USD:EUR", ["US", "DE"]], ["USD:MXN", ["US", "MX"]], ["USD:CAD", ["US", "CA"]], ["USD:GBP", ["US", "GB"]],
  ["GBP:USD", ["GB", "US"]], ["GBP:EUR", ["GB", "DE"]], ["EUR:GBP", ["DE", "GB"]], ["CAD:EUR", ["CA", "DE"]],
  ["PHP:GBP", ["PH", "GB"]], ["PHP:ZAR", ["PH", "ZA"]], ["USD:SGD", ["US", "SG"]], ["EUR:USD", ["DE", "US"]],
  ["AUD:INR", ["AU", "IN"]], ["SGD:INR", ["SG", "IN"]], ["GBP:AUD", ["GB", "AU"]], ["USD:AUD", ["US", "AU"]],
  ["AUD:USD", ["AU", "US"]], ["AUD:GBP", ["AU", "GB"]], ["USD:PHP", ["US", "PH"]], ["GBP:PHP", ["GB", "PH"]],
  ["CAD:PHP", ["CA", "PH"]], ["AUD:PHP", ["AU", "PH"]], ["SGD:PHP", ["SG", "PH"]], ["SGD:IDR", ["SG", "ID"]],
  ["USD:IDR", ["US", "ID"]], ["USD:AED", ["US", "AE"]], ["USD:ZAR", ["US", "ZA"]], ["GBP:ZAR", ["GB", "ZA"]],
  ["USD:NGN", ["US", "NG"]], ["GBP:NGN", ["GB", "NG"]], ["EUR:NGN", ["DE", "NG"]], ["USD:KES", ["US", "KE"]],
  ["GBP:KES", ["GB", "KE"]], ["USD:BRL", ["US", "BR"]],
]);

// The anonymous API takes currencies, not countries. Keep the domestic bank
// mappings explicit, and link each priced route back to the provider's rules.
const wiseBankGuides: Record<string, string> = {
  USD: "2932150", EUR: "2932149", GBP: "2932148", CAD: "2932153", MXN: "2932354",
  INR: "2932151", AUD: "2932154", PHP: "2932333", ZAR: "2932359", SGD: "2932159",
  AED: "2932360", IDR: "2932330", NGN: "2jVJxXsvpfBLkvb6RpOGk5", KES: "2932362", BRL: "2932353",
};
function wiseRouteGuides(input: PriceCheckInput) {
  return [input.sourceCurrency, input.destinationCurrency].flatMap(code => {
    const id = wiseBankGuides[code];
    return id ? [{ label: "Wise " + code + " transfer limits",
      url: "https://wise.com/help/articles/" + id + "/guide-to-" + code.toLowerCase() + "-transfers" }] : [];
  });
}

function matchesFunding(row: PriceRow, method: PaymentMethod | undefined): boolean {
  if (!method) return true;
  if (!row.paymentMethods?.includes(method)) return false;
  if (method === "transfer_service") return true;
  // Supported payment methods alone cannot identify the option used.
  const selected = row.observedMethods?.payIn.toLowerCase().trim().replace(/[_-]+/g, " ");
  if (!selected) return false;
  if (method === "local_bank" && row.providerSlug === "poplin") return /^(ach|faster payments|sepa|aani)$/.test(selected);
  if (method === "card") return /^(card|debit|credit)( card)?$/.test(selected);
  if (method === "wire") return /^(wire|swift)( transfer)?$/.test(selected);
  return /^(ach|(us )?bank( transfer| account( \(ach\))?)?)$/.test(selected);
}

/** A current price with every cost in it and no offer attached. The payment method is checked separately. */
function ordinarySendPrice(input: PriceCheckInput, row: PriceRow, now: Date): boolean {
  const context = input.context;
  if (context?.direction !== "send" || !row.costComplete || row.missing?.length || row.side === "recipient" || row.publicComparison
    || row.profileAssessment?.status !== "unconfirmed" || conditionalPrice(row)
    || !row.source.url?.startsWith("https://") || !row.product
    || (row.providerSlug === "airwallex" && !airwallexBankEvidence(input, row))
    || (row.requestedProfile && row.requestedProfile !== context.profile)) return false;
  const current = (stamp: string) => {
    const age = now.getTime() - Date.parse(stamp);
    return age >= -60_000 && age < 7_200_000;
  };
  return current(row.observedAt) && (!row.rateSource || current(row.rateSource.observedAt))
    && (!row.expiresAt || Date.parse(row.expiresAt) > now.getTime());
}

/** A matching public product is useful before the provider approves an account. */
function personalSendProduct(input: PriceCheckInput, row: PriceRow, now: Date, amountUsd: number | null): boolean {
  const context = input.context;
  if (context?.profile !== "personal" || context.purpose !== "personal" || row.basis !== "live_public"
    || !ordinarySendPrice(input, row, now) || !matchesFunding(row, context.paymentMethod)) return false;
  if (row.providerSlug === "wise") {
    const scope = row.optionScope;
    // Stay within both individual and company recipient limits. Higher ZAR
    // amounts may switch to SWIFT. The PHP sender's monthly usage is private.
    const largePesoTransfer = input.sourceCurrency === "PHP" && (input.amount > 9_000_000 ||
      (amountUsd != null ? amountUsd > 10_000 : input.amount > 10_000));
    if (largePesoTransfer ||
        input.destinationCurrency === "ZAR" && input.sourceCurrency !== "PHP" && input.amount > 10_000 ||
        input.destinationCurrency === "BRL" && input.amount > 3_000 ||
        input.destinationCurrency === "NGN" && (row.recipientAmount ?? Infinity) > 95_000_000 ||
        input.destinationCurrency === "IDR" && (row.recipientAmount ?? Infinity) > 10_000_000_000 ||
        input.destinationCurrency === "PHP" && (row.recipientAmount ?? Infinity) > 70_000_000) return false;
    if (row.product?.id === "wise:send" && personalWiseBankEvidence(input, row)) return true;
    const market = WISE_BANK_MARKETS.get(`${input.sourceCurrency}:${input.destinationCurrency}`);
    return !!scope && scope.from === input.sourceCurrency && scope.to === input.destinationCurrency
      && scope.amount === input.amount && scope.profile === context.profile && row.requestedProfile === context.profile
      && row.observedMethods?.payIn === "BANK_TRANSFER" && row.observedMethods.payOut === "BANK_TRANSFER"
      && !!market && market[0] === context.country && (!input.destinationCountry || market[1] === input.destinationCountry);
  }
  return row.senderCountry === context.country;
}

/** Goods stay out: no provider page read so far ties its business price to them. */
const BUSINESS_SEND_PURPOSES = new Set<string>(["services", "salary"]);

/** Unlike a personal send, a business needs the provider's own page or calculator to say the price is for businesses. */
function businessSendProduct(input: PriceCheckInput, row: PriceRow, amountUsd: number | null, now: Date) {
  const context = input.context;
  if (context?.profile !== "business" || !BUSINESS_SEND_PURPOSES.has(context.purpose) || !ordinarySendPrice(input, row, now)) return null;
  if (row.providerSlug === "wise" && row.product?.id !== (isUsdToEur(input) ? "wise:usd-eur-bank" : "wise:send")) return null;
  const evidence = businessSendEvidence(input, row, amountUsd);
  // A provider that takes only bank payments at this price doesn't have to repeat it on every quote.
  const funded = matchesFunding(row, context.paymentMethod) || (context.paymentMethod === "local_bank" && !row.observedMethods?.payIn && !!evidence?.bankFunding);
  return funded ? evidence : null;
}

async function validateAndRank(input: PriceCheckInput, rows: PriceRow[], unavailable: PriceUnavailable[],
  reference: PriceCheckResult["reference"], amountUsd: number | null, checkWeb: PriceCheckDeps["webChecks"], now: Date) {
  const receiving = input.context?.direction === "receive";
  // Rank: prices a business can act on before market estimates; within each,
  // complete rows by what arrives, then rows whose cost is complete but whose
  // product is unconfirmed for this profile, then FX-only figures (their
  // amount leaves a fee out, so it must not outrank a full price), then rows
  // with no amount.
  // Deterministic quote sanity guard: never let a mis-scaled or corrupt public/third-party quote
  // (e.g. minor-unit 100x bug, inverted FX rate, or stale broken feed) appear in rankings.
  // These calculators can balance internally while disagreeing strongly
  // with independent FX. A missing benchmark must never clear that conflict.
  const reviewLimits = new Map([
    ["gmo-aozora", 0.05], ["currencyfair", 0.05], ["wallex", 0.05], ["onepip", 0.05], ["xflow", 0.03], ["alaan", 0.05], ["globalwebpay", 0.06], ["duales", 0.15], ["lotus-foreign-exchange-ltd", 0.15],
    ["gmt-money", 0.10], ["cashminute", 0.10], ["fast-remit", 0.10],
  ]);
  for (let i = rows.length - 1; i >= 0; i -= 1) {
    const row = rows[i]!;
    const limit = row.providerSlug === "taptap-send" && row.product?.id.startsWith("taptap-send:business-") ? 0.05
      : row.providerSlug === "ofx" && row.product?.id.endsWith("-business-bank") ? 0.06 : reviewLimits.get(row.providerSlug);
    if (row.basis !== "live_public" || limit === undefined) continue;
    if (reference && Number.isFinite(reference.rate) && reference.rate > 0 && row.rate
      && Math.abs(row.rate / reference.rate - 1) <= limit + Number.EPSILON) continue;
    rows.splice(i, 1);
    unavailable.push({
      providerSlug: row.providerSlug,
      providerName: row.providerName,
      reason: "The calculator rate could not be confirmed against an independent FX reference.",
    });
  }
  const expected = reference ? input.amount * reference.rate : null;
  if (expected && expected > 0 && reference) {
    for (let i = rows.length - 1; i >= 0; i -= 1) {
      const row = rows[i]!;
      if (row.basis === "exact" || row.recipientAmount === null) continue;
      const ratio = row.recipientAmount / expected;
      const rateRatio = row.rate !== null && row.rate > 0 ? row.rate / reference.rate : null;
      const feeExplained = row.feeAmount !== null && row.feeAmount > 0 && row.feeCurrency === input.sourceCurrency
        && row.feeAmount < input.amount
        && (() => {
          const afterFeeExpected = (input.amount - row.feeAmount) * reference.rate;
          const netRatio = afterFeeExpected > 0 ? row.recipientAmount / afterFeeExpected : 0;
          return netRatio >= 0.60 && netRatio <= 1.15;
        })();
      const corruptPayout = ratio > 1.15 || (ratio < 0.40 && !feeExplained);
      const corruptRate = rateRatio !== null && (rateRatio > 1.18 || rateRatio < 0.70);
      if (corruptPayout || corruptRate) {
        rows.splice(i, 1);
        unavailable.push({
          providerSlug: row.providerSlug,
          providerName: row.providerName,
          reason: "Public quote failed mid-market sanity validation and was excluded.",
        });
      }
    }
  }
  for (const row of rows) {
    row.costComplete = row.basis === "live_public" && !receiving
      ? completeSendCost(input, row)
      : row.costComplete !== false && !row.partial && row.recipientAmount !== null;
    if (!row.costComplete || conditionalPrice(row)) row.partial = true;
    // Public quotes and market estimates carry no tax or receipt data of their own: fill what each provider's pages state.
    if (row.basis !== "published" && row.basis !== "exact" && row.taxIncluded === undefined && row.receipt === undefined && input.destinationCurrency === "INR" && (!input.destinationCountry || input.destinationCountry === "IN")) {
      const facts = payerFacts(row.providerSlug, input.context);
      if (facts) {
        row.receipt = facts.receipt;
        row.taxIncluded = facts.taxIncluded;
        if (facts.taxNote) row.taxNote = facts.taxNote;
        row.notes.push(`Tax and receipt facts read ${PAYER_FACTS_CHECKED}: ${facts.sources.map((source) => `${source.label} (${source.url})`).join("; ")}.`);
      }
    }
    if (receiving && !row.side) row.side = row.basis === "published" || row.basis === "exact" ? "recipient" : "payer";
    // Name the product, so a sender's service is never mistaken for the recipient's account.
    if (!row.product) {
      const name = row.providerName.split(" · ")[0]!;
      row.product = row.basis === "exact"
        ? { id: `${row.providerSlug}:account`, label: `${name} · your connected account` }
        : receiving
          ? { id: `${row.providerSlug.replace(/^market:/, "")}:send`, label: `Client sends with ${name}` }
          : { id: `${row.providerSlug.replace(/^market:/, "")}:send`, label: `Send with ${name}` };
    }
    if (receiving && row.side === "payer" && !row.paymentMethods) row.paymentMethods = ["transfer_service"];
    if (input.context) {
      row.profileAssessment = senderCountryAssessment(row, input.context)
        ?? wiseBankRestriction(input, row)
        ?? businessSendRefusal(input, row)
        ?? (row.providerSlug === "wise" && row.basis === "live_public" && isUsdToEur(input)
        ? {
          ...unconfirmedAssessment(),
          reasons: ["This public estimate prices the sender’s Wise transfer. Confirm the sender’s account and the recipient’s EUR bank details."],
          verification: ["The sender needs an eligible Wise account and must complete Wise’s verification."],
          fees: row.taxNote ?? "The sender should verify final fees with Wise.",
          corridors: "Pay EUR into a SEPA account or an eligible EUR-denominated IBAN outside SEPA. Country and receiving bank restrictions apply.",
          settlement: ["Wise pays the selected EUR bank account. Confirm the supported rail and delivery date in the sender’s quote."],
          documents: [row.receipt ?? "Check which confirmation the sender can share."],
          sources: [
            { label: "Wise guide to EUR transfers", url: wiseEuroGuide },
            { label: "Wise transfer confirmation", url: wiseTransferReceipt },
            { label: "Wise guidance on U.S. remittance tax", url: wiseRemittanceTax },
          ],
          reviewedAt: "2026-11-18",
        }
        : assessCustomerProfile(row.providerSlug, input.context, { ...input, amountUsd, referenceRate: reference?.rate ?? null, product: row.product?.id }));
      const business = businessSendProduct(input, row, amountUsd, now);
      if (business || personalSendProduct(input, row, now, amountUsd)) {
        row.partial = false;
        const assessment = row.profileAssessment;
        const sources = [...assessment.sources];
        const bank = personalWiseBankEvidence(input, row);
        let verification = business ? "The provider must approve your business account." : "The provider must approve your account and verify your identity.";
        if (bank) {
          verification = bank.verification;
          sources.push(bank.origin, bank.destination);
        }
        if (business) {
          if (row.providerSlug === "transfergo") {
            sources.push({ label: "TransferGo business destinations",
              url: "https://support.transfergo.com/hc/en-gb/articles/17823585407762-Business-Beyond-Borders-Where-can-you-send-business-transactions" });
          } else if (row.providerSlug === "atlantic-money") {
            verification = "Use the company’s own bank account. Confirm the remaining rolling limit with Atlantic Money.";
            sources.push(
              { label: "Atlantic Money business fees", url: "https://support.atlantic.money/en/support/solutions/articles/101000507032-what-are-the-fees-" },
              { label: "Atlantic Money business limits", url: "https://support.atlantic.money/en/support/solutions/articles/101000507035-what-are-the-sending-limits-" });
          } else if (row.providerSlug === "gmo-aozora") {
            verification = "Pay from your approved GMO Aozora corporate account in Japan. Wise handles the payout. The bank’s handling fee and the Wise transfer fee are included.";
          } else if (row.providerSlug === "currencyfair") {
            verification = row.product?.id === "currencyfair:ch-us-business-balance"
              ? "Use an existing CHF balance in your Swiss CurrencyFair Business account. Check receiving bank charges and the final rate. Funding a new balance can incur extra fees."
              : "Use a domestic US dollar ACH transfer to fund a verified CurrencyFair Business account. Confirm the final rate, any bank charges and the payout method.";
          } else if (row.providerSlug === "taptap-send" && row.product?.id.startsWith("taptap-send:business-")) {
            verification = "Fund a verified Taptap Send Business account by domestic bank transfer. Confirm the recipient type, limits and final rate.";
          } else if (row.providerSlug === "wallex") {
            verification = "Use a verified Singapore company account and fund from its bank. Pay the beneficiary in local currency. A SWIFT payment may cost more.";
            sources.push({ label: "Wallex local bank routes", url: "https://help.wallex.asia/route-to-payment" });
          } else if (row.providerSlug === "eversend") {
            verification = "Pay the local account on the supplier’s Eversend Business invoice. The supplier converts the funds and withdraws to a bank. Confirm the rate at conversion.";
            sources.push({ label: "Eversend Business currency exchange", url: "https://eversend.co/business/exchange" });
          } else if (row.providerSlug === "poplin") {
            verification = "Use your supplier’s verified Poplin Business account details. The supplier receives funds in a self-custodied wallet and withdraws to its own local bank. Confirm the rate and fees before withdrawal.";
            if (row.source.url) sources.push({ label: row.source.label, url: row.source.url });
            sources.push({ label: "Poplin Business", url: "https://poplinmoney.com/business/" });
          } else if (row.providerSlug === "altitude") {
            verification = "Use an eligible US business account outside New York. ACH funding converts to USDC at 1:1 in your own wallet. Your supplier receives a local bank deposit.";
            sources.push({ label: "Altitude eligibility", url: "https://altitude.xyz/eligibility" },
              { label: "Altitude business FX calculator", url: "https://altitude.xyz/business-fx-payments" });
          } else if (row.providerSlug === "airwallex") {
            verification = row.notes.slice(0, 2).join(" ");
            if (input.destinationCurrency === "JPY") verification += " Register with Airwallex for local yen payouts first.";
            if (row.source.url) sources.push({ label: row.source.label, url: row.source.url });
          } else if (row.providerSlug === "techfx") {
            verification = "Pay the ACH details from your Brazilian supplier’s verified TechFX business account. Confirm the service export qualifies for the IOF exemption and the rate at conversion.";
          } else if (row.providerSlug === "skydo") {
            verification = "Your Indian supplier must have a verified Skydo account. Use the domestic payment details on their invoice. Final conversion happens when Skydo receives the funds.";
          } else if (row.providerSlug === "xflow") {
            verification = "Use the local bank instructions from your Indian supplier’s verified Xflow account. Check the named plan and settlement schedule.";
            sources.push({ label: "Xflow fees and tax treatment", url: "https://www.xflowpay.com/blog/xflow-vs-payglocal" });
          } else if (row.providerSlug === "ofx") {
            const route = ofxBusinessRoute(input);
            verification = "Fund from your verified company bank account and pay the recipient’s bank in " + input.destinationCurrency + ". Confirm any separate bank charges.";
            if (route) sources.push({ label: "OFX regional transfer fees", url: route.fees },
              { label: "OFX bank transfers to " + route.destination, url: route.page });
            if (route && input.sourceCurrency === "USD") sources.push({ label: "OFX US local payout currencies", url: "https://www.ofx.com/en-us/legal/available-currencies/" });
          } else if (row.providerSlug === "globalwebpay" && row.source.url) {
            verification = "Use your UK company bank account. GlobalWebPay checks the business, directors and available monthly limit.";
            sources.push({ label: "GlobalWebPay local payout, fee and funding rules", url: GLOBALWEBPAY_FAQ },
              { label: "GlobalWebPay bank transfer and delivery", url: row.source.url });
          } else if (row.providerSlug === "alaan" && row.source.url) {
            verification = "Use a verified UAE company account with an existing AED balance. Alaan checks the beneficiary and invoice before locking the rate.";
            sources.push({ label: "Alaan business rate and amount table", url: row.source.url });
          } else if (row.providerSlug === "orbitremit" && row.source.url) {
            verification = "Use a verified Australian business and pay by bank transfer. Check your remaining limits and the final fee before paying.";
            sources.push(...ORBIT_SOURCES, { label: "OrbitRemit bank transfer price and timing", url: row.source.url });
          } else if (row.providerSlug === "remitly") {
            verification = "Remitly must approve your business account. Its published maximum from the US is USD 300,000 per transfer, and your own limit can be lower."
              + (business.salary ? " It delivers net pay only, so run payroll and tax separately." : "");
            sources.push({ label: "Remitly sending limits from the US", url: REMITLY_SEND_LIMITS });
          } else if (row.providerSlug === "wise") {
            verification = "Use the verified company's own bank account. Confirm remaining transfer limits with Wise.";
            sources.push({ label: "Wise Business account requirements", url: "https://wise.com/help/articles/2950528/how-do-i-send-money-as-a-business" },
              ...wiseRouteGuides(input).filter(source => source.url !== business.url));
          }
          if (business.bankFunding) sources.push(business.bankFunding);
          if (business.salary && business.salary.url !== business.url) sources.push(business.salary);
          sources.push({ label: business.label, url: business.url });
        }
        row.profileAssessment = {
          ...assessment,
          priceApplicable: true,
          reasons: [business
            ? "The provider publishes this price for business senders. Confirm account approval, purpose and remaining limits before sending."
            : "The provider priced this personal transfer. Confirm your account eligibility and limits before sending."],
          fees: "The displayed payout includes the quoted provider fee. Check the final price for your account and payment method.",
          verification: [verification],
          sources,
          ...(business && { reviewedAt: business.reviewedOn }),
          ...(bank && { reviewedAt: bank.reviewedOn }),
        };
      }
      // Every row's requirements also carry what the provider publishes about its identity checks.
      row.profileAssessment = withKycFacts(row.profileAssessment, row.providerSlug, input.context);
      if (!row.profileAssessment.priceApplicable) row.partial = true;
      // Receiving-account evidence does not describe the sender's public Wise quote.
      if (row.side === "payer" && row.profileAssessment.payment) {
        row.profileAssessment = { ...row.profileAssessment, payment: undefined };
      }
      const payment = row.profileAssessment.payment;
      if (!row.publishedFeeOnly) row.delivery ??= payment?.delivery?.label ?? null;
      if (payment?.receipt) row.receipt ??= payment.receipt.detail;
      row.taxNote ??= payment?.feeTax?.detail;
    }
  }
  let webCheck: WebCheckSummary | undefined;
  if (checkWeb) {
    const claims = priceCheckClaims(input, rows);
    const known = claims.length ? await checkWeb(claims).catch(() => null) : { results: [], pending: new Set<string>(), configured: true, paused: false };
    if (known) webCheck = { ...applyWebChecks(rows, claims, known.results, known.pending), configured: known.configured, paused: known.paused ?? false };
  }
  applyPaymentMethod(input, rows, unavailable);
  for (const row of rows) {
    row.totalCostPct = !row.partial && row.recipientAmount !== null && expected ? round((1 - row.recipientAmount / expected) * 100, 2) : null;
  }
  const tier = (r: PriceRow) =>
    r.recipientAmount === null ? 4
      : r.basis === "exact" && r.partial ? 3
        : !r.partial && r.costComplete ? 0
          : r.costComplete || isCompleteLivePublicQuote(r) ? 1
            : r.basis === "live_public" ? 2
              : 3;
  const group = (r: PriceRow) => (r.basis === "market_estimate" ? 1 : 0);
  rows.sort((a, b) => group(a) - group(b) || tier(a) - tier(b) || (b.recipientAmount ?? 0) - (a.recipientAmount ?? 0) || basisOrder(a.basis) - basisOrder(b.basis));
  // Dated consumer estimates are context, never "the best price".
  const fits = (r: PriceRow) => !conditionalPrice(r) && (!input.context ||
    (r.profileAssessment?.status === "documented" && r.profileAssessment.priceApplicable));
  const best = rows.find((r) => tier(r) === 0 && group(r) === 0 && fits(r));
  for (const row of rows) row.shortfall = best && tier(row) === 0 && fits(row) ? round(best.recipientAmount! - row.recipientAmount!) : null;

  return webCheck;
}

const METHOD_LABEL: Record<PaymentMethod, string> = {
  local_bank: "a local bank transfer", wire: "an international wire", card: "a card", transfer_service: "a transfer service",
};

/**
 * Compare like with like: when the payer's method is known, keep only prices
 * for that method. A transfer app the client uses is a different product from
 * the recipient's receiving account; a wire keeps a bank-transfer fee only as a
 * partial reference (the wire fee isn't published); a card price that isn't
 * published is not invented.
 */
export function applyPaymentMethod(input: PriceCheckInput, rows: PriceRow[], unavailable: PriceUnavailable[]) {
  const method = input.context?.paymentMethod;
  if (!method || input.context?.direction !== "receive") return;
  const commercial = input.context.profile !== "personal";
  for (let i = rows.length - 1; i >= 0; i -= 1) {
    const row = rows[i]!;
    const payerService = row.side === "payer";
    // Keep sender prices when the quote explicitly identifies local bank funding,
    // except keep commercial local_bank receiving tables focused on receiving accounts + live bank quotes.
    if (method === "local_bank" && payerService) {
      const keepPublishedLocalBank = !(commercial && row.basis === "published" && row.paymentMethods?.includes("transfer_service"));
      if (keepPublishedLocalBank && (row.paymentMethods?.includes("local_bank") || row.product?.id === "wise:usd-eur-bank")) continue;
    }
    if (method === "wire" && payerService && row.paymentMethods?.includes("wire")) continue;
    if (method === "card" && payerService && row.paymentMethods?.includes("card")) continue;
    if (method === "transfer_service" && row.paymentMethods?.includes("transfer_service")) continue;
    if (method === "transfer_service" ? !payerService : payerService) {
      rows.splice(i, 1);
      continue;
    }
    const methods = row.paymentMethods ?? (row.basis === "exact" ? ["local_bank", "wire"] : ["local_bank"]);
    if (methods.includes(method)) continue;
    if (method === "wire" && methods.includes("local_bank")) {
      row.partial = true;
      row.costComplete = false;
      row.receipt = null;
      if (row.basis === "published") row.delivery = null;
      row.missing = [...(row.missing ?? []), "Wire (SWIFT) fee not published — bank-transfer fee shown; intermediary banks may deduct more."];
      continue;
    }
    unavailable.push({ providerSlug: row.providerSlug, providerName: row.providerName, reason: `Pricing for ${METHOD_LABEL[method]} isn't published for ${row.product?.label ?? row.providerName}. Ask the provider for that fee.` });
    rows.splice(i, 1);
  }
}

function basisOrder(b: PriceBasis) {
  return { exact: 0, live_public: 1, published: 2, market_estimate: 3 }[b];
}

/** Pairs shown on the live FX ticker. */
export const TICKER_PAIRS: Array<[string, string]> = [
  ["USD", "INR"], ["USD", "EUR"], ["GBP", "INR"], ["USD", "AED"], ["EUR", "INR"], ["USD", "GBP"],
  ["USD", "SGD"], ["AED", "INR"], ["USD", "MXN"], ["USD", "BRL"], ["USD", "PHP"], ["EUR", "GBP"],
];

export interface TickerRate {
  from: string;
  to: string;
  rate: number;
  observedAt: string;
}

async function tickerRate(from: string, to: string, fetcher?: typeof fetch): Promise<TickerRate> {
  const q = await wisePublicQuote({ sourceAsset: from, destinationCurrency: to, amount: 1000 }, fetcher);
  return { from, to, rate: Number(q.exchangeRate), observedAt: q.observedAt };
}

/** Mid-market rates for the ticker (Wise's public rate), shared for 60s across every viewer. */
export async function fxTicker(pairs: Array<[string, string]> = TICKER_PAIRS): Promise<TickerRate[]> {
  const settled = await Promise.allSettled(pairs.map(([from, to]) => shared(`ticker:${from}:${to}`, 60_000, () => tickerRate(from, to))));
  return settled.flatMap((r) => (r.status === "fulfilled" && Number.isFinite(r.value.rate) && r.value.rate > 0 ? [r.value] : []));
}

/**
 * Wise's public mid-market rate for one pair, read from the same 60s cache the
 * ticker fills (so the exchange price route costs Wise no extra call). Null
 * when the rate did not load. An injected fetcher (tests) bypasses the cache.
 */
export async function midMarketRate(from: string, to: string, fetcher?: typeof fetch): Promise<TickerRate | null> {
  try {
    const rate = await (fetcher ? tickerRate(from, to, fetcher) : shared(`ticker:${from}:${to}`, 60_000, () => tickerRate(from, to)));
    return Number.isFinite(rate.rate) && rate.rate > 0 ? rate : null;
  } catch {
    return null;
  }
}
