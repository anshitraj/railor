import "server-only";

import {
  INDIA_RECEIVING_PRODUCTS,
  KNOWN_PROVIDER_SITES,
  PUBLISHED_PRICING,
  UNPRICED_PRODUCTS,
  assessCustomerProfile,
  indiaReceivingAssessment,
  loadProviderBySlug,
  loadProviderSummaries,
  remittanceCostBenchmarks,
  remittanceProviderDirectory,
  type ProviderSummary,
} from "@railor/core";
import { ADAPTERS } from "@railor/core/adapters";
import {
  PROVIDER_COMPLIANCE_RULES,
  normalizeComplianceSlug,
  type ComplianceRule,
} from "@railor/core/compliance";
import {
  KYC_REVIEWED_AT,
  PROVIDER_KYC,
  kycFor,
  type KycEntry,
} from "@railor/core/kyc";
import { COUNTRY_TERMS } from "@railor/core/vocab";

import universeJson from "../../../RAILOR_PROVIDER_UNIVERSE.json";
import corridorDiscoveryJson from "../../../packages/core/src/public-pricing/corridor-discovery.json";
import { payerFacts } from "../../../packages/core/src/public-pricing/payer-facts";
import pricingReviewJson from "../../../packages/core/src/public-pricing/provider-pricing-review.json";
import sourceAuditJson from "../../../packages/core/src/public-pricing/provider-source-audit.json";
import { withReceivingEvidence } from "../../../packages/core/src/public-pricing/receiving-evidence";
import transferDiscoveryJson from "../../../packages/core/src/public-pricing/transfer-provider-discovery.json";

import {
  EXCHANGES_CHECKED,
  INDIA_EXCHANGES,
  exchangePublishedFeeSummary,
  type IndiaExchange,
} from "./india-exchanges";
import { SEND_REVIEWED_ON, VERIFIED_PROVIDER_COVERAGE, VERIFIED_SENDS } from "./provider-directory-coverage";
import { isPlaceholder, providerFacts, type ProviderFacts } from "./provider-facts";
import { PROVIDER_HUBS } from "./provider-hubs";
import logoManifestJson from "./provider-logo-manifest.json";
import { providerSite } from "./provider-sites";
import { providerWordmark } from "./provider-wordmarks";
import {
  CASH_OUT_RAILS,
  GLOBAL_CASHOUT_VENUES,
  venueSupportsProfile,
  type CashOutVenueSpec,
} from "./stablecoin-cash-out";
import {
  ALL_NETWORKS,
  NETWORKS,
  STABLECOIN_CHECKED,
  TOKENS,
  type Network,
  type Stablecoin,
} from "./stablecoin-routes";
import type {
  DirectoryCatalogPayload,
  DirectoryComplianceRecord,
  DirectoryConverterDefaults,
  DirectoryCryptoVenue,
  DirectoryDbFee,
  DirectoryDbLimit,
  DirectoryDbProduct,
  DirectoryDbRequirement,
  DirectoryDeliveryInfo,
  DirectoryDetailRecord,
  DirectoryFacetOption,
  DirectoryFacets,
  DirectoryFactEntry,
  DirectoryIndexItem,
  DirectoryKycRecord,
  DirectoryPricingReviewNote,
  DirectoryPricingTier,
  DirectoryPublishedSchedule,
  DirectoryQuickCorridor,
  DirectoryReceivingProduct,
  DirectoryRouteRecord,
  DirectorySourceLink,
  DirectoryStats,
  DirectoryUseCaseCard,
  DirectoryWorldBankSample,
  DirectoryWorldBankSummary,
} from "./provider-directory-types";

/* -------------------------------------------------------------------------- */
/* Canonical slugs, aliases & exclusions                                      */
/* -------------------------------------------------------------------------- */

/**
 * Known synthetic demo providers seeded in `packages/database/src/seed/data.ts`.
 * Excluded in addition to filtering `isDemo === true` on every database row.
 */
const KNOWN_DEMO_SLUGS = new Set<string>([
  "northwind-rails",
  "meridian-pay",
  "corvus-financial",
  "atlas-ramp",
  "kestrel-payments",
  "verdant-rails",
  "sablefin",
  "halcyon-clearing",
  "orbita-money",
  "ironwood-settlement",
  "cobalt-ramp",
  "lyra-cards",
  "solstice-treasury",
  "tessellate-payments",
  "marlin-accounts",
]);

/** Non-payment tax portals / software listed in logo manifests for tax guidance links. */
const EXCLUDED_NON_PROVIDER_SLUGS = new Set<string>([
  "koinx",
  "koinly",
  "cleartax",
  "incometax",
]);

/**
 * Alias -> canonical directory slug map.
 *
 * NOTE: `ramp` (Ramp, ramp.com — US corporate spend & global bill pay) and
 * `ramp-network` (Ramp Network, rampnetwork.com — global fiat-to-crypto on/off-ramp)
 * are two distinct real companies in Railor's registries, so `ramp` is deliberately
 * NOT collapsed into `ramp-network`.
 */
const CANONICAL_ALIASES: Readonly<Record<string, string>> = {
  worldremit: "world-remit",
  "orbit-remit": "orbitremit",
  morse: "sling-money",
  dolarapp: "arq",
  geegpay: "raenest",
  vault: "venn",
  stcpay: "stc-bank",
  "stc-pay": "stc-bank",
  vance: "aspora",
  vertofx: "verto",
  "wise-business": "wise",
  "xoom-paypal": "xoom",
  zerohash: "zero-hash",
  checkout: "checkout-com",
  "al-ansari": "al-ansari-exchange",
  "al-muzaini-exchange": "al-muzaini",
  careem: "careem-pay",
  "moneygram-ramps": "moneygram",
  settle: "ledgerpe",
  "settle-inr": "ledgerpe",
  cinkciarz: "conotoxia",
  "cinkciarz-pl": "conotoxia",
  "saber-money": "mudrex",
  saber: "mudrex",
  "aussie-forex-finance": "aussie-forex",
  "m-pesa": "mpesa-global",
  "placid-express": "placid",
  "dcom-money-express": "dcom",
  "dolex-dollar-express": "dolex",
  "national-australia-bank-nab": "nab",
  scotiabank: "scotiabank-international",
  "royal-bank-of-canada": "rbc-international",
  "emirates-nbd": "enbd-directremit",
};

const ALIASES_BY_CANONICAL: ReadonlyMap<string, string[]> = (() => {
  const map = new Map<string, string[]>();
  for (const [alias, canonical] of Object.entries(CANONICAL_ALIASES)) {
    const list = map.get(canonical) ?? [];
    if (!list.includes(alias)) list.push(alias);
    map.set(canonical, list);
  }
  return map;
})();

/** Resolves any `market:`-prefixed or legacy/alternate provider slug to its canonical directory slug. */
export function resolveCanonicalDirectorySlug(rawSlug: string): string {
  const cleaned = rawSlug
    .trim()
    .replace(/^market:/i, "")
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, "-")
    .replace(/^-+|-+$/g, "");
  if (!cleaned) return "";
  const direct = CANONICAL_ALIASES[cleaned];
  if (direct) return direct;
  const fromCompliance = normalizeComplianceSlug(cleaned);
  return CANONICAL_ALIASES[fromCompliance] ?? fromCompliance;
}

function isExcludedSlug(slug: string): boolean {
  return !slug || KNOWN_DEMO_SLUGS.has(slug) || EXCLUDED_NON_PROVIDER_SLUGS.has(slug);
}

/* -------------------------------------------------------------------------- */
/* Exact verified live public quote & reference feed registry                 */
/* -------------------------------------------------------------------------- */

/**
 * Unauthenticated live public quote / FX calculator feeds wired in
 * `packages/core/src/pricing.ts`, `public-pricing/retail-calculators.ts`,
 * `public-pricing/us-bank-remittances.ts`, `public-pricing/provider-calculators.ts`,
 * `public-pricing/stablecoin-references.ts`, and `public-pricing/exchange-rates.ts`.
 * Global exchange order books (`GLOBAL_CASHOUT_VENUES`) and Indian exchange feeds
 * (`INDIA_EXCHANGES` without `noLivePrice`) are appended programmatically.
 */
const STATIC_LIVE_PUBLIC_ADAPTERS: Readonly<Record<string, readonly string[]>> = {
  // Core pricing.ts direct public quotes & FX feeds
  wise: ["Wise public quote API"],
  altitude: ["Altitude business calculator FX rate"],
  poplin: ["Poplin public business receipt and bank payout estimates"],
  onepip: ["ONEPIP indicative SGD exchange rates and estimated outgoing charges"],
  "gmo-aozora": ["GMO Aozora corporate calculator via Wise"],
  currencyfair: ["CurrencyFair Business US calculator", "CurrencyFair Business Swiss balance"],
  wallex: ["Wallex Singapore business bank calculator"],
  alaan: ["Alaan SuperPay AED business calculator"],
  globalwebpay: ["GlobalWebPay GBP bank transfer calculator"],
  orbitremit: ["OrbitRemit AUD bank transfer calculator"],
  revolut: ["Revolut public FX reference"],
  airwallex: ["Airwallex public FX reference", "Local business estimates for eligible US, German and Malaysian accounts"],
  "al-ansari-exchange": ["Al Ansari Exchange public FX reference"],
  skydo: ["Skydo public calculator FX feed"],
  mulya: ["Mulya public calculator FX feed"],

  // us-bank-remittances.ts
  aspora: ["Aspora public remittance quote"],
  remitly: ["Remitly public calculator API"],
  xoom: ["Xoom public calculator API"],
  ofx: ["OFX public calculator API"],
  "world-remit": ["WorldRemit public calculator API"],

  // retail-calculators.ts (22 verified public calculators)
  sendwave: ["Sendwave public quote API"],
  lemfi: ["LemFi public quote API"],
  "careem-pay": ["Careem Pay public quote API"],
  "taptap-send": ["Taptap Send public quote API", "Taptap Send Business calculator"],
  instarem: ["Instarem public quote API"],
  ria: ["Ria Money Transfer public quote API"],
  "western-union": ["Western Union public calculator API"],
  transfergo: ["TransferGo public quote API"],
  nala: ["NALA public quote API"],
  bookmyforex: ["BookMyForex public FX feed"],
  rextie: ["Rextie public FX feed"],
  walutomat: ["Walutomat public FX feed"],
  bitso: ["Bitso public order book & FX feed"],
  "atlantic-money": ["Atlantic Money public quote API"],
  flutterwave: ["Flutterwave Send public quote API"],
  singx: ["SingX public quote API"],
  pandaremit: ["Panda Remit public quote API"],
  koronapay: ["KoronaPay public quote API"],
  kambista: ["Kambista public FX feed"],
  paysend: ["Paysend public quote API"],
  moneymatch: ["MoneyMatch public quote API"],
  "smiles-remit": ["Smiles Remit public quote API"],
  remitbee: ["RemitBee live CAD rate & fee feed"],
  internetowykantor: ["InternetowyKantor.pl live 58-pair FX feed"],
  dcom: ["DCOM Money Express live JPY rate & fee feed"],
  pangea: ["Pangea live US FX calculator API"],
  "felix-pago": ["Félix Pago live US-to-LatAm FX feed"],

  // provider-calculators.ts (warm verified browser calculators; MoneyGram excluded as illustrative-only)
  xe: ["Xe public send-money calculator"],

  // stablecoin-references.ts & exchange-rates.ts non-exchange live references
  xerof: ["XEROF live market-rates API"],
  xflow: ["Xflow live JPMC RFQ USD/INR feed", "Xflow invoice calculator for Indian suppliers"],
  disburz: ["Disburz live Trans Ramp USDT/INR feed"],
  ledgerpe: ["SETTLE public calculator USD/INR feed"],
};

const PARTNER_KEY_RAMPS: Readonly<
  Record<
    string,
    {
      name: string;
      assets: Stablecoin[];
      networks: Network[];
      currencies: string[];
      feeSummary: string;
      withdrawalNote: string;
      feesUrl: string;
      website: string;
    }
  >
> = {
  moonpay: {
    name: "MoonPay",
    assets: ["USDC", "USDT"],
    networks: ["ethereum", "base", "arbitrum", "optimism", "polygon", "avalanche", "solana", "tron"],
    currencies: ["USD", "EUR", "GBP", "CAD", "AUD", "CHF", "PLN", "JPY", "SGD", "NZD", "AED", "ZAR", "NGN", "TRY", "MXN", "BRL", "COP"],
    feeSummary: "Partner-key live quote (buy/sell spread + network fee; requires MOONPAY_API_KEY)",
    withdrawalNote: "Bank transfer / Visa Direct payout; minutes to 2 business days; min 20 in quote currency.",
    feesUrl: "https://support.moonpay.com/customers/docs/moonpay-fees",
    website: "https://www.moonpay.com",
  },
  transak: {
    name: "Transak",
    assets: ["USDC", "USDT"],
    networks: ["ethereum", "base", "arbitrum", "optimism", "polygon", "avalanche", "solana", "tron"],
    currencies: ["USD", "EUR", "GBP", "CAD", "AUD", "CHF", "PLN", "JPY", "SGD", "NZD", "AED", "ZAR", "TRY", "MXN", "BRL", "PHP", "INR"],
    feeSummary: "Partner-key live quote (fiat rail + network fee; requires TRANSAK_API_KEY)",
    withdrawalNote: "Bank transfer / local instant rails where eligible; subject to jurisdiction and KYC tier.",
    feesUrl: "https://transak.com/pricing",
    website: "https://transak.com",
  },
};

/* -------------------------------------------------------------------------- */
/* Geography, countries, regions, currencies & blockchain normalization       */
/* -------------------------------------------------------------------------- */

const COUNTRY_NAME_BY_CODE = new Map<string, string>(
  COUNTRY_TERMS.map((item) => [item.code.toUpperCase(), item.name]),
);
const DEFAULT_CURRENCY_BY_COUNTRY = new Map<string, string>(
  COUNTRY_TERMS.map((item) => [item.code.toUpperCase(), item.defaultCurrency.toUpperCase()]),
);

let intlRegionNames: Intl.DisplayNames | null | undefined;
function getCountryName(code: string): string {
  const upper = code.toUpperCase();
  const known = COUNTRY_NAME_BY_CODE.get(upper);
  if (known) return known;
  if (upper === "XK") return "Kosovo";
  if (upper === "EU") return "European Union";
  if (intlRegionNames === undefined) {
    try {
      intlRegionNames = new Intl.DisplayNames(["en"], { type: "region" });
    } catch {
      intlRegionNames = null;
    }
  }
  try {
    const resolved = intlRegionNames?.of(upper);
    if (resolved && resolved.toUpperCase() !== upper) return resolved;
  } catch {
    /* keep code */
  }
  return upper;
}

/** Exact ISO 3166-1 alpha-3 -> alpha-2 mapping covering all 125 World Bank RPW codes (incl. KSV -> XK). */
const ISO3_TO_ISO2: Readonly<Record<string, string>> = {
  AFG: "AF", AGO: "AO", ALB: "AL", ARE: "AE", ARM: "AM", AUS: "AU", AUT: "AT",
  BEL: "BE", BGD: "BD", BGR: "BG", BHR: "BH", BIH: "BA", BOL: "BO", BRA: "BR",
  BWA: "BW", CAN: "CA", CHE: "CH", CHL: "CL", CHN: "CN", CIV: "CI", CMR: "CM",
  COD: "CD", COL: "CO", COM: "KM", CPV: "CV", CRI: "CR", CUB: "CU", CZE: "CZ",
  DEU: "DE", DOM: "DO", DZA: "DZ", ECU: "EC", EGY: "EG", ERI: "ER", ESP: "ES",
  ETH: "ET", FJI: "FJ", FRA: "FR", GBR: "GB", GHA: "GH", GMB: "GM", GTM: "GT",
  GUY: "GY", HND: "HN", HRV: "HR", HTI: "HT", HUN: "HU", IDN: "ID", IND: "IN",
  ISR: "IL", ITA: "IT", JAM: "JM", JOR: "JO", JPN: "JP", KEN: "KE", KGZ: "KG",
  KHM: "KH", KOR: "KR", KSV: "XK", KWT: "KW", LAO: "LA", LBN: "LB", LBR: "LR",
  LKA: "LK", LSO: "LS", LTU: "LT", MAR: "MA", MDA: "MD", MDG: "MG", MEX: "MX",
  MKD: "MK", MLI: "ML", MMR: "MM", MOZ: "MZ", MWI: "MW", MYS: "MY", NAM: "NA",
  NGA: "NG", NIC: "NI", NLD: "NL", NOR: "NO", NPL: "NP", NZL: "NZ", OMN: "OM",
  PAK: "PK", PAN: "PA", PER: "PE", PHL: "PH", POL: "PL", PRT: "PT", PRY: "PY",
  PSE: "PS", QAT: "QA", ROU: "RO", RWA: "RW", SAU: "SA", SDN: "SD", SEN: "SN",
  SGP: "SG", SLE: "SL", SLV: "SV", SOM: "SO", SRB: "RS", SSD: "SS", SUR: "SR",
  SWE: "SE", SWZ: "SZ", SYR: "SY", TGO: "TG", THA: "TH", TJK: "TJ", TON: "TO",
  TUN: "TN", TUR: "TR", TZA: "TZ", UGA: "UG", UKR: "UA", USA: "US", VNM: "VN",
  VUT: "VU", WSM: "WS", YEM: "YE", ZAF: "ZA", ZMB: "ZM", ZWE: "ZW",
};

const NORTH_AMERICA = new Set(["US", "CA", "PR", "BM"]);
const EUROPE = new Set([
  "GB", "DE", "FR", "NL", "ES", "IT", "PT", "IE", "BE", "SE", "NO", "DK", "PL",
  "AT", "FI", "CZ", "RO", "HU", "GR", "EE", "LT", "LV", "BG", "HR", "SK", "SI",
  "LU", "CY", "MT", "IS", "CH", "LI", "UA", "RS", "AL", "BA", "MK", "MD", "XK",
  "RU", "BY", "ME", "GE", "AM", "AZ", "AD", "MC", "SM", "GI", "IM", "JE", "GG",
]);
const SOUTH_ASIA_INDIA = new Set(["IN", "PK", "BD", "LK", "NP", "AF", "BT", "MV"]);
const APAC = new Set([
  "SG", "HK", "AU", "NZ", "JP", "KR", "CN", "TW", "VN", "TH", "MY", "PH", "ID",
  "KH", "LA", "MM", "MN", "KZ", "UZ", "KG", "TJ", "TM", "FJ", "WS", "TO", "VU",
  "PG", "BN", "MO",
]);
const LATAM = new Set([
  "MX", "BR", "AR", "CO", "CL", "PE", "DO", "JM", "GT", "HN", "SV", "EC", "CR",
  "PA", "UY", "BO", "PY", "NI", "CU", "HT", "GY", "SR", "TT", "BB", "BS", "BZ",
  "VE", "AW", "CW", "KY", "VG",
]);
const MIDDLE_EAST_AFRICA = new Set([
  "AE", "SA", "QA", "KW", "BH", "OM", "IL", "TR", "EG", "JO", "LB", "MA", "TN",
  "DZ", "PS", "YE", "SY", "IQ", "IR", "LY", "SD", "SS", "NG", "KE", "ZA", "GH",
  "TZ", "UG", "CI", "SN", "ET", "RW", "CM", "ZM", "BW", "MW", "CD", "CG", "ZW",
  "MU", "MZ", "AO", "NA", "LS", "SZ", "MG", "KM", "CV", "GM", "LR", "SL", "ML",
  "TG", "BJ", "BF", "NE", "GN", "GA", "TD", "SO", "ER", "DJ", "SC", "MR",
]);

function regionForCountry(iso2: string): string | null {
  const code = iso2.toUpperCase();
  if (NORTH_AMERICA.has(code)) return "North America";
  if (EUROPE.has(code)) return "Europe";
  if (SOUTH_ASIA_INDIA.has(code)) return "South Asia / India";
  if (APAC.has(code)) return "APAC";
  if (LATAM.has(code)) return "LATAM";
  if (MIDDLE_EAST_AFRICA.has(code)) return "Middle East & Africa";
  return null;
}

const CRYPTO_ASSET_CANONICAL: Readonly<Record<string, string>> = {
  USDC: "USDC",
  USDT: "USDT",
  EURC: "EURC",
  PYUSD: "PYUSD",
  USDG: "USDG",
  GHO: "GHO",
  USDS: "USDS",
  USDE: "USDe",
  FDUSD: "FDUSD",
  RLUSD: "RLUSD",
  USDP: "USDP",
  TUSD: "TUSD",
  GUSD: "GUSD",
  USYC: "USYC",
  BRL1: "BRL1",
  MXNB: "MXNB",
  USDPT: "USDPT",
  RDUSD: "RDUSD",
  EURT: "EURT",
  CIRBTC: "CIRBTC",
  BTC: "BTC",
  ETH: "ETH",
  SOL: "SOL",
  DAI: "DAI",
  XRP: "XRP",
  WBTC: "WBTC",
  WETH: "WETH",
};

const BLOCKCHAIN_LABELS: Readonly<Record<string, string>> = {
  ethereum: "Ethereum",
  eth: "Ethereum",
  erc20: "Ethereum",
  base: "Base",
  arbitrum: "Arbitrum",
  "arbitrum-one": "Arbitrum",
  arb: "Arbitrum",
  optimism: "Optimism",
  "op-mainnet": "Optimism",
  op: "Optimism",
  polygon: "Polygon",
  "polygon-pos": "Polygon",
  matic: "Polygon",
  pol: "Polygon",
  avalanche: "Avalanche",
  "avalanche-c-chain": "Avalanche",
  avax: "Avalanche",
  bnb: "BNB Chain",
  "bnb-chain": "BNB Chain",
  "bnb-smart-chain": "BNB Chain",
  bsc: "BNB Chain",
  solana: "Solana",
  sol: "Solana",
  tron: "Tron",
  trc20: "Tron",
  ton: "TON",
  aptos: "Aptos",
  stellar: "Stellar",
  xlm: "Stellar",
  arc: "Arc",
  celo: "Celo",
  linea: "Linea",
  monad: "Monad",
  near: "NEAR",
  tempo: "Tempo",
  plasma: "Plasma",
  "world-chain": "World Chain",
  zksync: "zkSync",
};

function normalizeBlockchain(raw: string): string | null {
  const key = raw
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  if (!key) return null;
  return BLOCKCHAIN_LABELS[key] ?? titleCaseSlug(key);
}

const RAIL_LABELS: Readonly<Record<string, string>> = {
  ach: "ACH",
  ach_us: "ACH",
  ach_hk: "ACH (HK)",
  fedwire: "Wire",
  wire: "Wire",
  fednow: "FedNow",
  rtp: "RTP",
  sepa: "SEPA",
  sepa_ct_de: "SEPA",
  sepa_ct_nl: "SEPA",
  sepa_ict_de: "SEPA Instant",
  sepa_ict_nl: "SEPA Instant",
  faster_payments: "Faster Payments",
  faster_payments_gb: "Faster Payments",
  bacs: "Bacs",
  chaps: "CHAPS",
  pix: "PIX",
  spei: "SPEI",
  imps: "IMPS",
  neft: "NEFT",
  rtgs: "RTGS",
  rtgs_ae: "RTGS",
  rtgs_hk: "RTGS",
  rtgs_id: "RTGS",
  upi: "UPI",
  interac_e_transfer: "Interac e-Transfer",
  eft_ca: "EFT",
  becs: "BECS",
  fast_sg: "FAST",
  fast_tr: "FAST (TR)",
  paynow: "PayNow",
  giro_sg: "GIRO",
  fps_hk: "FPS (HK)",
  bi_fast: "BI-FAST",
  promptpay: "PromptPay",
  instapay: "InstaPay",
  pesonet: "PESONet",
  qr_ph: "QR Ph",
  zengin: "Zengin",
  sic: "SIC",
  elixir: "ELIXIR",
  express_elixir: "ELIXIR",
  sorbnet: "SORBNET",
  ipi_ae: "UAE IPI",
  direct_credit_nz: "NZ Direct Credit",
  masav: "Masav",
  zahav: "Zahav",
  faster_payments_il: "Zahav",
  bank_transfer_local: "Local Bank Transfer",
  local_bank: "Local Bank Transfer",
  bank_transfer_swift: "SWIFT",
  swift: "SWIFT",
  card: "Card",
  transfer_service: "Online Transfer",
  wallet_transfer: "Mobile Wallet",
  cash_pickup: "Cash Pickup",
  meps: "MEPS+",
  skn: "SKNBI",
  cenit: "CENIT",
  datacleringen: "Clearing",
  dataclearingen: "Danish Clearing",
  intradagclearing: "Danish Clearing",
  kronos2: "Kronos2",
  straksclearing: "Straksclearing",
};

function normalizeRail(raw: string): string | null {
  const key = raw.trim().toLowerCase().replace(/[\s-]+/g, "_");
  if (!key) return null;
  if (RAIL_LABELS[key]) return RAIL_LABELS[key]!;
  if (key.includes("sepa_instant")) return "SEPA Instant";
  if (key.includes("sepa")) return "SEPA";
  if (key.includes("faster_payment")) return "Faster Payments";
  if (key.includes("interac")) return "Interac e-Transfer";
  if (key.includes("ach")) return "ACH";
  if (key.includes("pix")) return "PIX";
  if (key.includes("spei")) return "SPEI";
  if (key.includes("imps")) return "IMPS";
  if (key.includes("upi")) return "UPI";
  if (key.includes("swift")) return "SWIFT";
  if (key.includes("mobile_money") || key.includes("mobile_wallet")) return "Mobile Wallet";
  if (key.includes("cash")) return "Cash Pickup";
  if (key.includes("credit_card") || key.includes("debit_card") || key === "card") return "Card";
  if (key.includes("bank_account") || key.includes("bank_transfer") || key.includes("direct_to_bank")) return "Local Bank Transfer";
  if (key.includes("wire")) return "Wire";
  if (key.includes("eft")) return "EFT";
  return null;
}

function railsFromMethodText(method: string): string[] {
  const out: string[] = [];
  const rules: Array<[RegExp, string]> = [
    [/\bSEPA\s+Instant\b/i, "SEPA Instant"],
    [/\bSEPA\b/i, "SEPA"],
    [/\bACH\b/i, "ACH"],
    [/\bFaster Payments\b/i, "Faster Payments"],
    [/\bInterac\b/i, "Interac e-Transfer"],
    [/\bEFT\b/i, "EFT"],
    [/\bPIX\b/i, "PIX"],
    [/\bSPEI\b/i, "SPEI"],
    [/\bIMPS\b/i, "IMPS"],
    [/\bNEFT\b/i, "NEFT"],
    [/\bRTGS\b/i, "RTGS"],
    [/\bUPI\b/i, "UPI"],
    [/\bSIC\b/i, "SIC"],
    [/\bFAST\b/, "FAST"],
    [/\bELIXIR\b/i, "ELIXIR"],
    [/\bBLIK\b/i, "BLIK"],
    [/\bCVU|CBU\b/i, "CVU / CBU"],
    [/\bVisa Direct\b/i, "Visa Direct"],
    [/\bInstaPay\b/i, "InstaPay"],
    [/\bPESONet\b/i, "PESONet"],
    [/\bPromptPay\b/i, "PromptPay"],
    [/\bOsko|PayID|NPP\b/i, "PayID / NPP"],
    [/\bwire\b/i, "Wire"],
    [/\bcard\b/i, "Card"],
    [/\bbank transfer\b/i, "Local Bank Transfer"],
  ];
  for (const [pattern, label] of rules) {
    if (pattern.test(method) && !out.includes(label)) out.push(label);
  }
  return out;
}

const UNIVERSE_CATEGORY_LABELS: Readonly<Record<string, string>> = {
  STABLECOIN_INFRA: "Stablecoin Infrastructure",
  PAYMENT_NETWORK: "Payment Network",
  DIRECT_PAYOUT_PROVIDER: "Payouts & Transfers",
  LOCAL_PAYOUT_PROVIDER: "Local Payout Provider",
  LOCAL_RAIL_OPERATOR: "Local Rail Operator",
  BANKING_INFRA: "Banking Infrastructure",
  ONRAMP: "On-Ramp",
  OFFRAMP: "Off-Ramp",
  CUSTODY_SIGNING: "Custody & Signing",
  FX_LIQUIDITY: "FX & Liquidity",
  LIQUIDITY_PROVIDER: "FX & Liquidity",
  CARD_INFRA: "Card Infrastructure",
  WALLET_INFRA: "Wallet Infrastructure",
  ISSUER: "Stablecoin Issuer",
  MOBILE_MONEY: "Mobile Money",
  AGGREGATOR: "Payment Aggregator",
};

const CATEGORY_PRIORITY: readonly string[] = [
  "Stablecoin Issuer",
  "DEX / Swap Protocol",
  "Crypto Exchange",
  "Export Collections",
  "Stablecoin Infrastructure",
  "Banking Infrastructure",
  "Custody & Signing",
  "Card Infrastructure",
  "Wallet Infrastructure",
  "Payment Network",
  "FX & Liquidity",
  "Business Payments",
  "Money Transfer",
  "Payouts & Transfers",
  "On-Ramp",
  "Off-Ramp",
  "Local Payout Provider",
  "Local Rail Operator",
  "Payment Aggregator",
  "Mobile Money",
  "Bank",
  "Post Office",
  "Payment Provider",
];

function normalizeCategory(raw: string): string[] {
  const trimmed = raw.trim();
  if (!trimmed) return [];
  const lower = trimmed.toLowerCase();
  const exactCanonical = CATEGORY_PRIORITY.find((cat) => cat.toLowerCase() === lower);
  if (exactCanonical) return [exactCanonical];
  const upper = trimmed.toUpperCase().replace(/[\s-]+/g, "_");
  if (UNIVERSE_CATEGORY_LABELS[upper]) return [UNIVERSE_CATEGORY_LABELS[upper]!];

  if (lower === "bank / money transfer operator") return ["Bank", "Money Transfer"];
  if (lower === "money transfer operator / post office") return ["Money Transfer", "Post Office"];
  if (lower === "money transfer operator" || lower === "money transfer") return ["Money Transfer"];
  if (lower === "business payments") return ["Business Payments"];
  if (lower === "bank") return ["Bank"];
  if (lower === "mobile operator" || lower === "mobile money") return ["Mobile Money"];
  if (lower === "post office") return ["Post Office"];
  if (lower === "on/off-ramp" || lower === "on/off ramp") return ["On-Ramp", "Off-Ramp"];
  if (lower === "on-ramp" || lower === "onramp") return ["On-Ramp"];
  if (lower === "off-ramp" || lower === "offramp") return ["Off-Ramp"];
  if (lower.includes("exchange")) return ["Crypto Exchange"];
  if (lower.includes("stablecoin")) return ["Stablecoin Infrastructure"];
  if (lower.includes("payout")) return ["Payouts & Transfers"];
  if (lower.includes("card")) return ["Card Infrastructure"];
  if (lower.includes("custody")) return ["Custody & Signing"];
  if (lower.includes("bank")) return ["Banking Infrastructure"];
  if (lower.includes("fx") || lower.includes("liquidity")) return ["FX & Liquidity"];
  if (lower.includes("wallet")) return ["Wallet Infrastructure"];
  if (lower.includes("network")) return ["Payment Network"];
  if (lower.includes("aggregator")) return ["Payment Aggregator"];
  return [titleCaseSlug(trimmed)];
}

const UPPERCASE_TOKENS = new Set([
  "fx", "uk", "us", "usa", "eu", "uae", "gcc", "sbi", "icici", "hdfc", "hsbc",
  "dbs", "ocbc", "uob", "cibc", "td", "anz", "bdo", "bpi", "bkt", "otp", "tbc",
  "cib", "nbe", "cih", "mcb", "aba", "ctbc", "icbc", "gme", "bac", "bfc", "jn",
  "omt", "stc", "sg", "p2p", "api", "kyc", "kyb", "idfc", "bbva", "cbw", "ndax",
  "b2c2", "bvnk", "fomo", "rbi", "valr", "ofx", "nala", "arq", "moin", "okx",
  "rbc", "bmo", "nab", "asb", "bnz", "ing", "abn", "kbc", "seb", "dnb", "rbs",
  "tsb", "pnc", "boa", "ubs", "sca", "fnb", "kcb", "uba", "gtb", "atm", "max",
]);

function titleCaseSlug(raw: string): string {
  return raw
    .trim()
    .split(/[-_\s]+/)
    .filter(Boolean)
    .map((part) => {
      const lower = part.toLowerCase();
      if (UPPERCASE_TOKENS.has(lower)) return lower.toUpperCase();
      return lower.charAt(0).toUpperCase() + lower.slice(1);
    })
    .join(" ");
}

function cleanDisplayName(raw: string): string {
  const trimmed = raw.trim().replace(/\s+/g, " ");
  // Strip product suffix from PUBLISHED_PRICING labels (e.g. "Refrens · bank transfer")
  const primary = trimmed.split(/\s+·\s+/)[0]?.trim() ?? trimmed;
  return primary || trimmed;
}

function normalizeIsoDate(raw: string | Date | null | undefined): string | null {
  if (!raw) return null;
  if (raw instanceof Date) {
    return Number.isNaN(raw.getTime()) ? null : raw.toISOString().slice(0, 10);
  }
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const isoMatch = trimmed.match(/^(\d{4}-\d{2}-\d{2})/);
  if (isoMatch) return isoMatch[1]!;
  const parsed = Date.parse(trimmed);
  return Number.isFinite(parsed) ? new Date(parsed).toISOString().slice(0, 10) : null;
}

function maxDate(a: string | null, b: string | null): string | null {
  if (!a) return b;
  if (!b) return a;
  return a >= b ? a : b;
}

function extractDomain(url: string | null): string | null {
  if (!url) return null;
  try {
    const host = new URL(url).hostname.toLowerCase();
    return host.replace(/^www\./, "") || null;
  } catch {
    return null;
  }
}

function safeOrigin(url: string | null | undefined): string | null {
  if (!url) return null;
  try {
    const parsed = new URL(url);
    return parsed.protocol === "https:" || parsed.protocol === "http:" ? parsed.origin : null;
  } catch {
    return null;
  }
}

function truncateSentence(text: string, maxLen = 220): string {
  const clean = text.trim().replace(/\s+/g, " ");
  if (clean.length <= maxLen) return clean;
  const slice = clean.slice(0, maxLen);
  const lastPeriod = Math.max(slice.lastIndexOf(". "), slice.lastIndexOf("? "), slice.lastIndexOf("! "));
  if (lastPeriod >= 80) return slice.slice(0, lastPeriod + 1).trim();
  const lastSpace = slice.lastIndexOf(" ");
  return `${(lastSpace > 80 ? slice.slice(0, lastSpace) : slice).trim().replace(/[,;:\s]+$/, "")}…`;
}

function firstSentence(text: string, maxLen = 120): string {
  const clean = text.trim().replace(/\s+/g, " ");
  const periodIdx = clean.search(/\.(?:\s|$)/);
  const sentence = periodIdx > 10 && periodIdx < maxLen ? clean.slice(0, periodIdx + 1) : clean;
  return truncateSentence(sentence, maxLen);
}

/* -------------------------------------------------------------------------- */
/* Typed JSON loaders                                                         */
/* -------------------------------------------------------------------------- */

interface UniverseProviderRow {
  slug: string;
  name: string;
  categories: string[];
  website: string | null;
  docs: string | null;
  apiDocs: string | null;
  regions: string[];
  stablecoins: string[];
  networks: string[];
  countryCount: number;
  currencies: string[];
  localRails: string[];
  lastVerified: string | null;
}

interface CorridorDiscoveryRow {
  slug: string;
  name: string;
  website: string;
  reviewedAt: string;
  routes: Array<{
    from: string;
    to: string;
    origin?: string;
    destination?: string;
    profiles?: string[];
  }>;
  pricingNote?: string;
  sources?: string[];
}

interface PricingReviewRow {
  slug: string;
  name: string;
  sourceUrl: string | null;
  checkedAt: string | null;
  status: string;
  method: string | null;
  summary: string | null;
  pricingReview?: {
    reviewedOn?: string;
    label?: string;
    reason?: string;
    url?: string;
    feeHighlight?: string;
  } | null;
  routeNotes?: Array<{
    from?: string;
    origin?: string;
    to?: string;
    label: string;
    reason: string;
    feeHighlight?: string;
    sources?: Array<{ label: string; url: string }>;
  }>;
}

interface SourceAuditRow {
  slug: string;
  name: string;
  website: string | null;
  checkedAt: string | null;
  pricingUrls: string[];
}

interface TransferDiscoveryRow {
  slug: string;
  name: string;
  website: string | null;
  category: string;
}

const logoManifest = logoManifestJson as Readonly<Record<string, string>>;

/* -------------------------------------------------------------------------- */
/* Internal mutable accumulator for deterministic merging                     */
/* -------------------------------------------------------------------------- */

interface NamedCandidate {
  value: string;
  priority: number;
}

interface ProviderAccumulator {
  slug: string;
  nameCandidates: NamedCandidate[];
  aliases: Set<string>;
  rawCategories: Set<string>;
  products: Set<string>;
  customerTypes: Set<string>;
  countries: Set<string>;
  currencies: Set<string>;
  assets: Set<string>;
  blockchains: Set<string>;
  paymentRails: Set<string>;
  rampSupport: Set<string>;
  liveQuoteAdapters: Set<string>;
  contributingRegistries: Set<string>;
  sdkLanguages: Set<string>;
  websiteCandidates: Array<{ url: string; priority: number }>;
  docsUrl: string | null;
  statusPageUrl: string | null;
  pricingPageUrl: string | null;
  scopeLabel: string | null;
  headquartersCountry: string | null;
  headquartersCity: string | null;
  licensingSummary: string | null;
  advertisedSettlement: string | null;
  onboardingDays: number | null;
  lastVerifiedAt: string | null;
  hasApi: boolean;
  hasSandbox: boolean;
  hasWebhooks: boolean;
  hasDbProfile: boolean;
  hasConnectedAdapter: boolean;
  hasUniverseRecord: boolean;
  hasVerifiedCoverage: boolean;
  dbDescription: string | null;
  dbCountryCount: number;
  dbCurrencyCount: number;
  coverageSummary: string | null;
  corridorNote: string | null;
  publishedSchedules: DirectoryPublishedSchedule[];
  receivingProduct: DirectoryReceivingProduct | null;
  cryptoVenue: DirectoryCryptoVenue | null;
  pricingReview: DirectoryPricingReviewNote | null;
  pricingReviewFeeHighlight: string | null;
  routes: DirectoryRouteRecord[];
  worldBank: DirectoryWorldBankSummary | null;
  kycRecords: DirectoryKycRecord[];
  complianceRecords: DirectoryComplianceRecord[];
  alerts: DirectoryComplianceRecord[];
  sourceLinks: Map<string, DirectorySourceLink>;
  facts: DirectoryFactEntry[];
  delivery: DirectoryDeliveryInfo | null;
  payerReceiptNote: DirectoryDetailRecord["payerReceiptNote"];
  stablecoinDefaultAsset: Stablecoin | null;
  stablecoinDefaultDest: string | null;
  stablecoinDefaultNetwork: string | null;
  stablecoinMinAmount: number | null;
  stablecoinFeeHint: string | null;
  isDex: boolean;
  isPersonalOnlyVenue: boolean;
  isExportCompliantStablecoin: boolean;
}

function createAccumulator(slug: string): ProviderAccumulator {
  const acc: ProviderAccumulator = {
    slug,
    nameCandidates: [],
    aliases: new Set<string>(),
    rawCategories: new Set<string>(),
    products: new Set<string>(),
    customerTypes: new Set<string>(),
    countries: new Set<string>(),
    currencies: new Set<string>(),
    assets: new Set<string>(),
    blockchains: new Set<string>(),
    paymentRails: new Set<string>(),
    rampSupport: new Set<string>(),
    liveQuoteAdapters: new Set<string>(),
    contributingRegistries: new Set<string>(),
    sdkLanguages: new Set<string>(),
    websiteCandidates: [],
    docsUrl: null,
    statusPageUrl: null,
    pricingPageUrl: null,
    scopeLabel: null,
    headquartersCountry: null,
    headquartersCity: null,
    licensingSummary: null,
    advertisedSettlement: null,
    onboardingDays: null,
    lastVerifiedAt: null,
    hasApi: false,
    hasSandbox: false,
    hasWebhooks: false,
    hasDbProfile: false,
    hasConnectedAdapter: false,
    hasUniverseRecord: false,
    hasVerifiedCoverage: false,
    dbDescription: null,
    dbCountryCount: 0,
    dbCurrencyCount: 0,
    coverageSummary: null,
    corridorNote: null,
    publishedSchedules: [],
    receivingProduct: null,
    cryptoVenue: null,
    pricingReview: null,
    pricingReviewFeeHighlight: null,
    routes: [],
    worldBank: null,
    kycRecords: [],
    complianceRecords: [],
    alerts: [],
    sourceLinks: new Map<string, DirectorySourceLink>(),
    facts: [],
    delivery: null,
    payerReceiptNote: null,
    stablecoinDefaultAsset: null,
    stablecoinDefaultDest: null,
    stablecoinDefaultNetwork: null,
    stablecoinMinAmount: null,
    stablecoinFeeHint: null,
    isDex: false,
    isPersonalOnlyVenue: false,
    isExportCompliantStablecoin: false,
  };
  for (const alias of ALIASES_BY_CANONICAL.get(slug) ?? []) {
    acc.aliases.add(alias);
  }
  return acc;
}

function addName(acc: ProviderAccumulator, name: string | null | undefined, priority: number) {
  if (!name) return;
  const cleaned = cleanDisplayName(name);
  if (!cleaned) return;
  acc.nameCandidates.push({ value: cleaned, priority });
}

function addWebsite(acc: ProviderAccumulator, url: string | null | undefined, priority: number) {
  if (!url) return;
  const trimmed = url.trim();
  if (!trimmed.startsWith("http://") && !trimmed.startsWith("https://")) return;
  acc.websiteCandidates.push({ url: trimmed, priority });
}

function addSourceLink(
  acc: ProviderAccumulator,
  link: { label: string; url: string | null | undefined; kind: DirectorySourceLink["kind"]; observedAt?: string | null },
) {
  if (!link.url) return;
  const url = link.url.trim();
  if (!url.startsWith("http://") && !url.startsWith("https://")) return;
  const normalizedDate = normalizeIsoDate(link.observedAt);
  const existing = acc.sourceLinks.get(url);
  if (!existing) {
    acc.sourceLinks.set(url, { label: link.label.trim() || url, url, kind: link.kind, observedAt: normalizedDate });
  } else if (!existing.observedAt && normalizedDate) {
    existing.observedAt = normalizedDate;
  }
}

function addCountry(acc: ProviderAccumulator, raw: string | null | undefined) {
  if (!raw) return;
  const upper = raw.trim().toUpperCase();
  if (/^[A-Z]{2}$/.test(upper) && upper !== "XX" && upper !== "ZZ") {
    acc.countries.add(upper);
  } else if (ISO3_TO_ISO2[upper]) {
    acc.countries.add(ISO3_TO_ISO2[upper]!);
  }
}

function addCurrencyOrAsset(acc: ProviderAccumulator, raw: string | null | undefined) {
  if (!raw) return;
  const trimmed = raw.trim();
  if (!trimmed) return;
  const upper = trimmed.toUpperCase();
  if (CRYPTO_ASSET_CANONICAL[upper]) {
    acc.assets.add(CRYPTO_ASSET_CANONICAL[upper]!);
    return;
  }
  if (/^[A-Z]{3}$/.test(upper)) {
    acc.currencies.add(upper);
  }
}

function addAsset(acc: ProviderAccumulator, raw: string | null | undefined) {
  if (!raw) return;
  const upper = raw.trim().toUpperCase();
  if (!upper) return;
  acc.assets.add(CRYPTO_ASSET_CANONICAL[upper] ?? upper);
}

function addBlockchain(acc: ProviderAccumulator, raw: string | null | undefined) {
  if (!raw) return;
  const label = normalizeBlockchain(raw);
  if (label) acc.blockchains.add(label);
}

function addRail(acc: ProviderAccumulator, raw: string | null | undefined) {
  if (!raw) return;
  const label = normalizeRail(raw);
  if (label) acc.paymentRails.add(label);
}

function addCategory(acc: ProviderAccumulator, raw: string | null | undefined) {
  if (!raw) return;
  for (const label of normalizeCategory(raw)) {
    acc.rawCategories.add(label);
  }
}

function recordAliasIfDifferent(acc: ProviderAccumulator, rawSlug: string) {
  const normalized = rawSlug.trim().replace(/^market:/i, "").toLowerCase();
  if (normalized && normalized !== acc.slug) {
    acc.aliases.add(normalized);
  }
}

/* -------------------------------------------------------------------------- */
/* Finalization: accumulator -> DirectoryIndexItem & DirectoryDetailRecord    */
/* -------------------------------------------------------------------------- */

function pickBestName(acc: ProviderAccumulator): string {
  if (acc.nameCandidates.length === 0) return titleCaseSlug(acc.slug);
  const sorted = [...acc.nameCandidates].sort((a, b) => a.priority - b.priority);
  const nonSlug = sorted.find((c) => c.value.toLowerCase() !== acc.slug || !acc.slug.includes("-"));
  return (nonSlug ?? sorted[0]!).value;
}

function pickBestWebsite(acc: ProviderAccumulator): string | null {
  if (acc.websiteCandidates.length === 0) return null;
  const sorted = [...acc.websiteCandidates].sort((a, b) => a.priority - b.priority);
  return sorted[0]!.url;
}

function hasBundledLogo(slug: string, aliases: ReadonlySet<string>): { hasLocalLogo: boolean; hasWordmark: boolean } {
  const keys = [slug, ...aliases];
  const hasWordmark = keys.some((k) => Boolean(providerWordmark(k)));
  const hasIcon = keys.some((k) => Object.prototype.hasOwnProperty.call(logoManifest, k));
  return { hasLocalLogo: hasIcon || hasWordmark, hasWordmark };
}

function computeCategories(acc: ProviderAccumulator): { primaryCategory: string; categories: string[] } {
  const set = new Set<string>(acc.rawCategories);
  if (acc.receivingProduct) set.add("Export Collections");
  if (acc.cryptoVenue) {
    if (acc.cryptoVenue.kind === "partner_ramp") {
      set.add("On-Ramp");
      set.add("Off-Ramp");
    } else {
      set.add("Crypto Exchange");
    }
  }
  if (acc.isDex) set.add("DEX / Swap Protocol");

  if (set.size === 0) {
    const productText = acc.publishedSchedules.map((s) => s.product).join(" ");
    const kycText = acc.kycRecords.map((k) => k.scope).join(" ");
    if (/\b(business|bill pay|corporate|treasury|b2b)\b/i.test(productText)) {
      set.add("Business Payments");
    } else if (/\bexchange\b/i.test(kycText) && acc.assets.size > 0) {
      set.add("Crypto Exchange");
    } else if (/-bank$|bank-|^bank-/i.test(acc.slug)) {
      set.add("Bank");
    } else if (acc.publishedSchedules.length > 0 || acc.worldBank) {
      set.add("Money Transfer");
    } else if (acc.assets.size > 0 || acc.blockchains.size > 0) {
      set.add("Stablecoin Infrastructure");
    } else {
      set.add("Payment Provider");
    }
  }

  const ordered = [...set].sort((a, b) => {
    const ia = CATEGORY_PRIORITY.indexOf(a);
    const ib = CATEGORY_PRIORITY.indexOf(b);
    if (ia !== -1 && ib !== -1) return ia - ib;
    if (ia !== -1) return -1;
    if (ib !== -1) return 1;
    return a.localeCompare(b);
  });

  return { primaryCategory: ordered[0]!, categories: ordered };
}

function computeAudiences(acc: ProviderAccumulator): string[] {
  const out = new Set<string>();
  for (const ct of acc.customerTypes) {
    const lower = ct.toLowerCase();
    if (lower === "individual" || lower === "personal") out.add("Personal");
    if (lower === "freelancer" || lower === "sole_proprietor") out.add("Freelancer");
    if (lower === "business") out.add("Business");
  }
  for (const kyc of acc.kycRecords) {
    for (const p of kyc.profiles) {
      if (p === "personal") out.add("Personal");
      if (p === "freelancer" || p === "sole_proprietor") out.add("Freelancer");
      if (p === "business") out.add("Business");
    }
  }
  for (const route of acc.routes) {
    for (const p of route.profiles) {
      if (p === "personal" || p === "individual") out.add("Personal");
      if (p === "freelancer" || p === "sole_proprietor") out.add("Freelancer");
      if (p === "business") out.add("Business");
    }
  }
  if (acc.receivingProduct) {
    out.add("Freelancer");
    out.add("Business");
  }
  if (acc.worldBank) out.add("Personal");
  if (acc.cryptoVenue) {
    out.add("Personal");
    if (acc.cryptoVenue.kind === "global_cashout" && !acc.isPersonalOnlyVenue) {
      out.add("Freelancer");
      out.add("Business");
    }
  }
  if (acc.isPersonalOnlyVenue && !acc.customerTypes.has("business")) {
    out.delete("Business");
  }
  const order = ["Personal", "Freelancer", "Business"];
  return [...out].sort((a, b) => order.indexOf(a) - order.indexOf(b));
}

function computeUseCases(acc: ProviderAccumulator, categories: readonly string[]): string[] {
  const set = new Set<string>();
  const hasExportReceipt =
    Boolean(acc.receivingProduct) ||
    acc.isExportCompliantStablecoin ||
    acc.publishedSchedules.some((s) => Boolean(s.receipt && /fira|firc|firs|noc/i.test(s.receipt)));

  if (hasExportReceipt) set.add("Export Collections & e-FIRA");
  if (
    categories.includes("Money Transfer") ||
    Boolean(acc.worldBank) ||
    acc.publishedSchedules.some((s) => /remittance|money transfer|send money/i.test(s.product))
  ) {
    set.add("Send Money Abroad");
  }
  if (
    acc.products.has("payout") ||
    categories.includes("Payouts & Transfers") ||
    categories.includes("Local Payout Provider")
  ) {
    set.add("Global Payouts");
  }
  if (
    acc.products.has("collection") ||
    acc.products.has("virtual_account") ||
    categories.includes("Business Payments")
  ) {
    set.add("Business Collections");
  }
  if (acc.products.has("virtual_account")) set.add("Virtual Accounts");
  if (
    categories.includes("Stablecoin Infrastructure") ||
    categories.includes("Stablecoin Issuer") ||
    acc.isExportCompliantStablecoin ||
    acc.stablecoinDefaultAsset !== null
  ) {
    set.add("Stablecoin Settlement");
  }
  if (
    acc.cryptoVenue !== null ||
    acc.products.has("off_ramp") ||
    acc.products.has("on_ramp") ||
    categories.includes("Crypto Exchange")
  ) {
    set.add("Crypto Off-Ramp & Trading");
  }
  if (acc.isDex) set.add("On-Chain Swaps");
  if (
    acc.products.has("treasury") ||
    categories.includes("FX & Liquidity")
  ) {
    set.add("Treasury & FX");
  }
  if (
    acc.products.has("card_issuing") ||
    acc.products.has("card_funding") ||
    categories.includes("Card Infrastructure")
  ) {
    set.add("Card Issuing & Spend");
  }
  if (
    acc.products.has("wallet") ||
    categories.includes("Wallet Infrastructure") ||
    categories.includes("Custody & Signing")
  ) {
    set.add("Wallets & Custody");
  }
  if (acc.products.has("kyc_kyb")) set.add("Embedded Compliance");

  return [...set].sort((a, b) => a.localeCompare(b));
}

function computeRampSupport(acc: ProviderAccumulator, categories: readonly string[]): string[] {
  const set = new Set<string>(acc.rampSupport);
  if (acc.products.has("on_ramp") || categories.includes("On-Ramp")) {
    set.add("On-ramp (Fiat → Crypto)");
  }
  if (acc.products.has("off_ramp") || categories.includes("Off-Ramp")) {
    set.add("Off-ramp (Crypto → Fiat)");
  }
  if (acc.cryptoVenue) {
    set.add("On-ramp (Fiat → Crypto)");
    set.add("Off-ramp (Crypto → Fiat)");
  }
  if (acc.isDex) {
    set.add("On-chain Swap");
  }
  if (
    acc.receivingProduct ||
    acc.worldBank ||
    acc.publishedSchedules.length > 0 ||
    categories.includes("Money Transfer") ||
    categories.includes("Bank") ||
    categories.includes("Business Payments") ||
    acc.currencies.size >= 2
  ) {
    set.add("Fiat-to-Fiat");
  }
  const order = ["Fiat-to-Fiat", "On-ramp (Fiat → Crypto)", "Off-ramp (Crypto → Fiat)", "On-chain Swap"];
  return [...set].sort((a, b) => {
    const ia = order.indexOf(a);
    const ib = order.indexOf(b);
    return (ia === -1 ? 99 : ia) - (ib === -1 ? 99 : ib);
  });
}

function computeRegions(countries: readonly string[], scopeLabel: string | null): string[] {
  const set = new Set<string>();
  for (const code of countries) {
    const region = regionForCountry(code);
    if (region) set.add(region);
  }
  const order = [
    "North America",
    "Europe",
    "South Asia / India",
    "APAC",
    "LATAM",
    "Middle East & Africa",
  ];
  const sorted = [...set].sort((a, b) => order.indexOf(a) - order.indexOf(b));
  if (scopeLabel || sorted.length >= 4) {
    return ["Global", ...sorted];
  }
  return sorted;
}

function buildConverterDefaults(
  acc: ProviderAccumulator,
  countries: readonly string[],
  currencies: readonly string[],
  audiences: readonly string[],
): DirectoryConverterDefaults {
  const quickCorridors: DirectoryQuickCorridor[] = [];
  const seenKeys = new Set<string>();
  const pushQuick = (corridor: DirectoryQuickCorridor) => {
    if (quickCorridors.length >= 4) return;
    const key = `${corridor.mode ?? "fiat"}:${corridor.from}:${corridor.to}:${corridor.network ?? ""}`;
    if (seenKeys.has(key)) return;
    seenKeys.add(key);
    quickCorridors.push(corridor);
  };

  // A supported send route takes priority over an unrelated survey example
  // or the alphabetical fallback, which can reverse a one-way calculator.
  const send = VERIFIED_SENDS[acc.slug];
  if (send) {
    const [from, to] = send.currencies;
    for (const currency of send.currencies.slice(1)) {
      if (send.fundingOnly?.includes(currency)) continue;
      pushQuick({ from, to: currency, label: `${from} → ${currency}`, mode: "fiat" });
    }
    return {
      mode: "fiat", from, to, amount: send.exampleAmount, profile: send.exampleProfile,
      direction: "send", quickCorridors, recordedFeeHint: send.fee?.notes ?? null,
    };
  }

  // 1. India export receiving products (plus Skydo & BRISKPE)
  const isIndiaReceiving =
    acc.receivingProduct !== null || acc.slug === "skydo" || acc.slug === "briskpe";
  if (isIndiaReceiving) {
    const recvCurrencies = acc.receivingProduct?.currencies.length
      ? acc.receivingProduct.currencies
      : currencies.filter((c) => c !== "INR");
    const from = recvCurrencies.includes("USD") ? "USD" : (recvCurrencies[0] ?? "USD");
    for (const c of recvCurrencies) {
      if (c === "INR") continue;
      pushQuick({ from: c, to: "INR", label: `${c} → INR`, mode: "fiat" });
      if (quickCorridors.length >= (acc.isExportCompliantStablecoin ? 3 : 4)) break;
    }
    if (acc.isExportCompliantStablecoin) {
      const net = acc.stablecoinDefaultNetwork ?? "polygon";
      pushQuick({
        from: "USDC",
        to: "INR",
        label: "USDC → INR",
        mode: "stablecoin",
        asset: "USDC",
        network: net,
      });
    }
    const hint = acc.receivingProduct?.fee
      ? firstSentence(acc.receivingProduct.fee, 140)
      : acc.pricingReviewFeeHighlight ??
        (acc.facts.find((f) => f.label === "Fees")?.value
          ? firstSentence(acc.facts.find((f) => f.label === "Fees")!.value, 140)
          : null);
    return {
      mode: "fiat",
      from,
      to: "INR",
      amount: 5000,
      profile: "freelancer",
      direction: "receive",
      quickCorridors,
      recordedFeeHint: hint,
    };
  }

  // 2. Global crypto exchanges & partner ramps
  if (acc.cryptoVenue && acc.cryptoVenue.kind !== "india_exchange") {
    const asset: Stablecoin = acc.cryptoVenue.assets.includes("USDC") ? "USDC" : "USDT";
    const dest = acc.cryptoVenue.currencies[0] ?? "USD";
    const net = acc.stablecoinDefaultNetwork ?? undefined;
    for (const c of acc.cryptoVenue.currencies) {
      pushQuick({
        from: asset,
        to: c,
        label: `${asset} → ${c}`,
        mode: "stablecoin",
        asset,
        ...(net ? { network: net } : {}),
      });
    }
    if (quickCorridors.length < 4 && acc.cryptoVenue.assets.includes("USDT") && asset === "USDC") {
      pushQuick({
        from: "USDT",
        to: dest,
        label: `USDT → ${dest}`,
        mode: "stablecoin",
        asset: "USDT",
        ...(net ? { network: net } : {}),
      });
    }
    return {
      mode: "stablecoin",
      from: asset,
      to: dest,
      dest,
      asset,
      ...(net ? { network: net } : {}),
      amount: 1000,
      profile: "personal",
      direction: "send",
      quickCorridors,
      recordedFeeHint: acc.cryptoVenue.feeSummary,
    };
  }

  // 3. Indian VDA exchanges
  if (acc.cryptoVenue && acc.cryptoVenue.kind === "india_exchange") {
    const asset: Stablecoin = acc.cryptoVenue.assets.includes("USDT") ? "USDT" : "USDC";
    const net = acc.stablecoinDefaultNetwork ?? undefined;
    pushQuick({
      from: asset,
      to: "INR",
      label: `${asset} → INR`,
      mode: "stablecoin",
      asset,
      ...(net ? { network: net } : {}),
    });
    if (acc.cryptoVenue.assets.includes("USDC") && asset !== "USDC") {
      pushQuick({
        from: "USDC",
        to: "INR",
        label: "USDC → INR",
        mode: "stablecoin",
        asset: "USDC",
        ...(net ? { network: net } : {}),
      });
    }
    return {
      mode: "stablecoin",
      from: asset,
      to: "INR",
      dest: "INR",
      asset,
      ...(net ? { network: net } : {}),
      amount: 1000,
      profile: "personal",
      direction: "send",
      quickCorridors,
      recordedFeeHint: acc.cryptoVenue.feeSummary,
    };
  }

  // 4. Dedicated stablecoin issuers, stablecoin-to-INR ramps, and DEX protocols
  if (acc.stablecoinDefaultAsset && acc.stablecoinDefaultDest && !acc.worldBank) {
    const asset = acc.stablecoinDefaultAsset;
    const dest = acc.stablecoinDefaultDest;
    const net = acc.stablecoinDefaultNetwork ?? undefined;
    pushQuick({
      from: asset,
      to: dest,
      label: `${asset} → ${dest}`,
      mode: "stablecoin",
      asset,
      ...(net ? { network: net } : {}),
    });
    if (acc.assets.has("EURC") && dest !== "EURC") {
      pushQuick({
        from: "USDC",
        to: "EURC",
        label: "USDC → EURC",
        mode: "stablecoin",
        asset: "USDC",
        ...(net ? { network: net } : {}),
      });
    }
    if (asset === "USDC" && acc.assets.has("USDT") && dest === "INR") {
      pushQuick({
        from: "USDT",
        to: "INR",
        label: "USDT → INR",
        mode: "stablecoin",
        asset: "USDT",
        ...(net ? { network: net } : {}),
      });
    }
    if (asset === "USDT" && acc.assets.has("USDC") && dest === "INR") {
      pushQuick({
        from: "USDC",
        to: "INR",
        label: "USDC → INR",
        mode: "stablecoin",
        asset: "USDC",
        ...(net ? { network: net } : {}),
      });
    }
    const profile: DirectoryConverterDefaults["profile"] =
      acc.slug === "circle" ? "business" : audiences.includes("Freelancer") ? "freelancer" : "personal";
    return {
      mode: "stablecoin",
      from: asset,
      to: dest,
      dest,
      asset,
      ...(net ? { network: net } : {}),
      amount: acc.stablecoinMinAmount ?? 1000,
      profile,
      direction: dest === "INR" ? "receive" : "send",
      quickCorridors,
      recordedFeeHint: acc.stablecoinFeeHint ?? acc.pricingReviewFeeHighlight ?? null,
    };
  }

  // 5. Fiat remittance, business payment, banking & infrastructure providers
  for (const r of acc.routes) {
    if (r.fromCurrency && r.toCurrency && r.fromCurrency !== r.toCurrency) {
      pushQuick({
        from: r.fromCurrency,
        to: r.toCurrency,
        label: `${r.fromCurrency} → ${r.toCurrency}`,
        mode: "fiat",
      });
    }
  }
  if (acc.worldBank) {
    for (const s of acc.worldBank.samples) {
      const toCur = DEFAULT_CURRENCY_BY_COUNTRY.get(s.toCountry.toUpperCase());
      if (s.fromCurrency && toCur && s.fromCurrency !== toCur) {
        pushQuick({
          from: s.fromCurrency,
          to: toCur,
          label: `${s.fromCurrency} → ${toCur}`,
          mode: "fiat",
        });
      }
    }
  }
  if (quickCorridors.length < 4 && currencies.length >= 2) {
    const preferredSources = ["USD", "EUR", "GBP", "AED", "CAD", "AUD", "SGD"];
    const source = preferredSources.find((c) => currencies.includes(c)) ?? currencies[0]!;
    const targets = currencies.filter((c) => c !== source);
    if (targets.includes("INR") && countries.includes("IN")) {
      pushQuick({ from: source, to: "INR", label: `${source} → INR`, mode: "fiat" });
    }
    for (const target of targets) {
      pushQuick({ from: source, to: target, label: `${source} → ${target}`, mode: "fiat" });
    }
  }
  if (acc.slug === "moneygram") {
    pushQuick({
      from: "USDC",
      to: "INR",
      label: "USDC → INR (Solana)",
      mode: "stablecoin",
      asset: "USDC",
      network: "solana",
    });
  }

  let primaryFrom = quickCorridors[0]?.from;
  let primaryTo = quickCorridors[0]?.to;
  if (!primaryFrom || !primaryTo) {
    if (currencies.length === 1) {
      const only = currencies[0]!;
      primaryFrom = only === "USD" ? "USD" : only;
      primaryTo = only === "INR" ? "USD" : countries.includes("IN") ? "INR" : only === "USD" ? "EUR" : "USD";
    } else if (countries.includes("IN")) {
      primaryFrom = "USD";
      primaryTo = "INR";
    } else {
      primaryFrom = "USD";
      primaryTo = "EUR";
    }
  }

  const businessOnly = audiences.length === 1 && audiences[0] === "Business";
  const feeFact = acc.facts.find((f) => f.label === "Fees")?.value;
  const recordedFeeHint =
    acc.pricingReviewFeeHighlight ??
    (feeFact && !isPlaceholder(feeFact) ? firstSentence(feeFact, 130) : null);

  return {
    mode: "fiat",
    from: primaryFrom,
    to: primaryTo,
    amount: 1000,
    profile: businessOnly ? "business" : "personal",
    direction: "send",
    quickCorridors,
    recordedFeeHint,
  };
}

function buildSummary(acc: ProviderAccumulator, primaryCategory: string): string {
  const candidates: Array<string | null | undefined> = [
    acc.dbDescription && !acc.dbDescription.startsWith("Check the provider’s website") && !acc.dbDescription.startsWith("Check the provider's website")
      ? acc.dbDescription
      : null,
    acc.coverageSummary,
    acc.pricingReview?.summary,
    acc.corridorNote,
    acc.facts.find((f) => f.label === "Fees")?.value,
    acc.receivingProduct
      ? `Indian export-collection account supporting ${acc.receivingProduct.currencies.join(", ")} into INR. ${acc.receivingProduct.fee}`
      : null,
    acc.cryptoVenue
      ? acc.cryptoVenue.kind === "india_exchange"
        ? `Indian VDA exchange supporting ${acc.cryptoVenue.assets.join(" and ")} cash-out to INR (${acc.cryptoVenue.feeSummary}).`
        : acc.cryptoVenue.kind === "partner_ramp"
          ? `Fiat-to-crypto on/off-ramp supporting ${acc.cryptoVenue.assets.join(" and ")} across ${acc.cryptoVenue.currencies.length} currencies.`
          : `Crypto exchange supporting ${acc.cryptoVenue.assets.join(" and ")} spot markets across ${acc.cryptoVenue.currencies.join(", ")} (${acc.cryptoVenue.feeSummary}).`
      : null,
    acc.publishedSchedules[0]?.notes[0],
  ];

  for (const candidate of candidates) {
    if (candidate && !isPlaceholder(candidate)) {
      return truncateSentence(candidate, 220);
    }
  }

  if (acc.worldBank) {
    const wb = acc.worldBank;
    const sampleWord = wb.sampleCount === 1 ? "sample" : "samples";
    const countryWord = wb.receivingCountries.length === 1 ? "country" : "countries";
    return `${wb.providerType} tracked in the World Bank Remittance Prices Worldwide survey (${wb.period}) across ${wb.sampleCount} ${sampleWord} and ${wb.receivingCountries.length} receiving ${countryWord}.`;
  }

  if (acc.complianceRecords[0]?.summary && !isPlaceholder(acc.complianceRecords[0].summary)) {
    return truncateSentence(acc.complianceRecords[0].summary, 220);
  }

  if (acc.kycRecords[0]?.scope && !isPlaceholder(acc.kycRecords[0].scope)) {
    return truncateSentence(acc.kycRecords[0].scope, 220);
  }

  const hqPart =
    acc.headquartersCity && acc.headquartersCountry
      ? ` headquartered in ${acc.headquartersCity}, ${getCountryName(acc.headquartersCountry)}`
      : acc.headquartersCountry
        ? ` headquartered in ${getCountryName(acc.headquartersCountry)}`
        : "";
  return `${primaryCategory}${hqPart} tracked in Railor’s public provider registries.`;
}

function buildCompareHref(c: {
  mode: "fiat" | "stablecoin";
  from: string;
  to: string;
  amount: number;
  profile: string;
  direction: string;
  asset?: string;
  network?: string;
  dest?: string;
  provider?: string;
}): string {
  const params = new URLSearchParams();
  if (c.mode === "stablecoin") {
    params.set("mode", "stablecoin");
    if (c.asset) params.set("asset", c.asset);
    if (c.network) params.set("network", c.network);
    params.set("dest", c.dest ?? c.to);
    params.set("amount", String(c.amount));
    params.set("profile", c.profile);
  } else {
    params.set("from", c.from);
    params.set("to", c.to);
    params.set("amount", String(c.amount));
    params.set("direction", c.direction);
    params.set("profile", c.profile);
    if (c.provider) params.set("provider", c.provider);
  }
  return `/app/prices?${params.toString()}`;
}

function buildUseCaseCards(
  acc: ProviderAccumulator,
  name: string,
  defaults: DirectoryConverterDefaults,
  useCases: readonly string[],
): DirectoryUseCaseCard[] {
  const cards: DirectoryUseCaseCard[] = [];

  if (acc.receivingProduct) {
    cards.push({
      id: "export-collections",
      eyebrow: "Export collections",
      title: `Receive ${defaults.from} into India (INR)`,
      description: `Compare ${name}’s published collection terms and bank-issued remittance documentation alongside live alternatives for Indian freelancers and exporters.`,
      compareHref: buildCompareHref({
        mode: "fiat",
        from: defaults.from,
        to: "INR",
        amount: 5000,
        profile: "freelancer",
        direction: "receive",
        provider: acc.slug,
      }),
      compareLabel: `Compare ${defaults.from} → INR`,
    });
  }

  if (acc.isExportCompliantStablecoin) {
    cards.push({
      id: "stablecoin-export",
      eyebrow: "Stablecoin collections",
      title: "Settle USDC / USDT into INR with e-FIRA",
      description: `Inspect ${name}’s supported blockchain networks, settlement window, and published stablecoin-to-INR collection terms.`,
      compareHref: buildCompareHref({
        mode: "stablecoin",
        from: "USDC",
        to: "INR",
        dest: "INR",
        asset: "USDC",
        network: acc.stablecoinDefaultNetwork ?? "polygon",
        amount: 1000,
        profile: "freelancer",
        direction: "receive",
      }),
      compareLabel: "Compare stablecoin routes",
    });
  }

  if (acc.cryptoVenue) {
    const asset = defaults.asset ?? "USDC";
    const dest = defaults.dest ?? defaults.to;
    cards.push({
      id: "crypto-cashout",
      eyebrow: acc.cryptoVenue.kind === "india_exchange" ? "India VDA exchange" : "Exchange cash-out",
      title: `Sell ${asset} to ${dest}`,
      description:
        acc.cryptoVenue.kind === "india_exchange"
          ? `Compare live ${asset}/INR order-book proceeds including 18% GST on trading fees and 1% TDS under Section 194S.`
          : `Compare ${name}’s ${asset}/${dest} spot liquidity, published taker fee, and local bank payout rail.`,
      compareHref: buildCompareHref({
        mode: "stablecoin",
        from: asset,
        to: dest,
        dest,
        asset,
        network: defaults.network,
        amount: 1000,
        profile: "personal",
        direction: "send",
      }),
      compareLabel: `Check ${asset} → ${dest}`,
    });
  }

  if (!acc.receivingProduct && defaults.mode === "fiat") {
    cards.push({
      id: "fiat-transfer",
      eyebrow: useCases.includes("Business Collections") ? "Cross-border payments" : "International transfer",
      title: `Compare ${defaults.from} → ${defaults.to}`,
      description: `Check live public quotes, published fee schedules, KYC requirements, and compliance status for sending ${defaults.from} to ${defaults.to}.`,
      compareHref: buildCompareHref({
        mode: "fiat",
        from: defaults.from,
        to: defaults.to,
        amount: defaults.amount,
        profile: defaults.profile,
        direction: defaults.direction,
        provider: acc.slug,
      }),
      compareLabel: `Compare ${defaults.from} → ${defaults.to}`,
    });
  }

  if (acc.hasConnectedAdapter || acc.hasApi) {
    cards.push({
      id: "api-integration",
      eyebrow: acc.hasConnectedAdapter ? "Connected API adapter" : "Developer API",
      title: acc.hasConnectedAdapter ? `Connect your ${name} account` : `Evaluate ${name} for API routing`,
      description: acc.hasConnectedAdapter
        ? `Railor includes a built-in connector adapter for ${name}. Bring your own credentials to retrieve account-specific quotes.`
        : `${name} publishes developer APIs${acc.hasSandbox ? " with a sandbox environment" : ""}. Review recorded rail coverage and compliance sources before onboarding.`,
      compareHref: "/app/connectors",
      compareLabel: acc.hasConnectedAdapter ? "Open connections" : "View connectors",
    });
  }

  if (acc.worldBank && cards.length < 4) {
    cards.push({
      id: "wb-benchmark",
      eyebrow: `World Bank RPW · ${acc.worldBank.period}`,
      title: "Review historical corridor survey",
      description: `Inspect ${acc.worldBank.sampleCount} surveyed cost samples across ${acc.worldBank.receivingCountries.length} receiving countries alongside today’s live calculators.`,
      compareHref: buildCompareHref({
        mode: "fiat",
        from: defaults.from,
        to: defaults.to,
        amount: 1000,
        profile: "personal",
        direction: "send",
      }),
      compareLabel: "Open price check",
    });
  }

  return cards.slice(0, 4);
}

function enrichFactsAndDelivery(acc: ProviderAccumulator, primaryFrom: string, primaryTo: string) {
  const seenKeys = [acc.slug, ...acc.aliases];
  let pf: ProviderFacts | null = null;
  for (const key of seenKeys) {
    pf = providerFacts(key, { from: primaryFrom, to: primaryTo });
    if (pf) break;
  }

  const facts: DirectoryFactEntry[] = [];
  const pushFact = (label: string, lines: readonly string[] | undefined, url: string | null) => {
    if (!lines?.length) return;
    const cleanLines = lines.map((l) => l.trim()).filter((l) => l && !isPlaceholder(l));
    if (!cleanLines.length) return;
    facts.push({ label, value: cleanLines.join(" "), sourceUrl: url });
  };

  if (pf) {
    acc.contributingRegistries.add("First-party provider facts");
    acc.lastVerifiedAt = maxDate(acc.lastVerifiedAt, normalizeIsoDate(pf.reviewedAt));
    pushFact("Fees", pf.fees?.lines, pf.fees?.sources[0]?.url ?? null);
    pushFact("Transfer limits", pf.limits?.lines, pf.limits?.sources[0]?.url ?? null);
    pushFact("Tax treatment", pf.tax?.lines, pf.tax?.sources[0]?.url ?? null);
    pushFact("Paperwork & receipts", pf.paperwork?.lines, pf.paperwork?.sources[0]?.url ?? null);

    for (const bucket of [pf.fees, pf.limits, pf.tax, pf.paperwork, pf.delivery]) {
      for (const s of bucket?.sources ?? []) {
        addSourceLink(acc, {
          label: s.label,
          url: s.url,
          kind: bucket === pf.fees ? "pricing" : "evidence",
          observedAt: pf.reviewedAt,
        });
      }
    }

    if (pf.delivery && !isPlaceholder(pf.delivery.label)) {
      acc.delivery = {
        headline: pf.delivery.label,
        detail: !isPlaceholder(pf.delivery.detail) ? pf.delivery.detail : null,
        methods: [...acc.paymentRails].slice(0, 6),
        sourceUrl: pf.delivery.sources[0]?.url ?? null,
      };
    }
  }

  // Receiving evidence (delivery / receipt / feeTax / exportTax) via core helper
  if (acc.receivingProduct) {
    const assessment = indiaReceivingAssessment(
      acc.slug,
      { country: "IN", direction: "receive", profile: "freelancer", purpose: "services", paymentMethod: "local_bank" },
      { sourceCurrency: acc.receivingProduct.currencies[0] ?? "USD", destinationCurrency: "INR" },
    );
    const payment = assessment?.payment;
    if (payment) {
      acc.receivingProduct = {
        ...acc.receivingProduct,
        delivery: payment.delivery ? `${payment.delivery.label} — ${payment.delivery.detail}` : acc.receivingProduct.delivery,
        receipt: payment.receipt ? `${payment.receipt.label} — ${payment.receipt.detail}` : acc.receivingProduct.receipt,
        feeTax: payment.feeTax?.detail ?? acc.receivingProduct.feeTax,
        exportTax: payment.exportTax?.detail ?? acc.receivingProduct.exportTax,
      };
      if (payment.delivery && !acc.delivery) {
        acc.delivery = {
          headline: payment.delivery.label,
          detail: payment.delivery.detail,
          methods: [...acc.paymentRails].slice(0, 6),
          sourceUrl: payment.delivery.url,
        };
      }
      for (const item of [payment.delivery, payment.receipt, payment.feeTax, payment.exportTax]) {
        if (item?.url) {
          addSourceLink(acc, {
            label: `${acc.receivingProduct.name} · receiving evidence`,
            url: item.url,
            kind: "evidence",
            observedAt: assessment?.reviewedAt ?? null,
          });
        }
      }
    }
  } else if (["skydo", "briskpe", "dodo-payments", "wise"].includes(acc.slug)) {
    const base = assessCustomerProfile(
      acc.slug,
      { country: "IN", direction: "receive", profile: "freelancer", purpose: "services", paymentMethod: "local_bank" },
      { sourceCurrency: "USD", destinationCurrency: "INR", amount: 5000, amountUsd: 5000, referenceRate: null },
    );
    const enriched = withReceivingEvidence(
      base,
      acc.slug,
      { country: "IN", direction: "receive", profile: "freelancer", purpose: "services", paymentMethod: "local_bank" },
      "USD",
    );
    const payment = enriched.payment;
    if (payment?.delivery && !acc.delivery) {
      acc.delivery = {
        headline: payment.delivery.label,
        detail: payment.delivery.detail,
        methods: [...acc.paymentRails].slice(0, 6),
        sourceUrl: payment.delivery.url,
      };
    }
    if (payment?.receipt && !facts.some((f) => f.label === "Paperwork & receipts")) {
      facts.push({
        label: "Paperwork & receipts",
        value: `${payment.receipt.label}: ${payment.receipt.detail}`,
        sourceUrl: payment.receipt.url,
      });
    }
  }

  // Payer receipt & tax note for sender-side services paying into India
  const payer = payerFacts(acc.slug);
  if (payer) {
    acc.payerReceiptNote = {
      receipt: payer.receipt ?? "Not stated on provider’s terms page",
      taxIncluded: payer.taxIncluded === true,
      taxNote:
        payer.taxNote ??
        (payer.taxIncluded === false
          ? "Applicable taxes are charged in addition to the published transfer fee."
          : null),
      sources: payer.sources.map((s) => s.url),
    };
    for (const s of payer.sources) {
      addSourceLink(acc, { label: s.label, url: s.url, kind: "evidence", observedAt: "2026-11-18" });
    }
  }

  acc.facts = facts;
}

const SOURCE_KIND_ORDER: readonly DirectorySourceLink["kind"][] = [
  "website",
  "pricing",
  "docs",
  "status",
  "kyc",
  "compliance",
  "evidence",
  "audit",
  "survey",
];

function finalizeBaseItem(acc: ProviderAccumulator): {
  item: DirectoryIndexItem;
  converterDefaults: DirectoryConverterDefaults;
} {
  // Attach official websites from providerSite & KNOWN_PROVIDER_SITES
  const lookupKeys = [acc.slug, ...acc.aliases];
  for (const key of lookupKeys) {
    const s = providerSite(key);
    if (s) addWebsite(acc, s, 2);
    const known = KNOWN_PROVIDER_SITES[key];
    if (known) addWebsite(acc, known, 3);
  }

  const websiteUrl = pickBestWebsite(acc);
  const domain = extractDomain(websiteUrl);
  if (websiteUrl) {
    addSourceLink(acc, { label: "Official website", url: websiteUrl, kind: "website" });
  }
  if (acc.pricingPageUrl) {
    addSourceLink(acc, { label: "Official pricing page", url: acc.pricingPageUrl, kind: "pricing" });
  }
  if (acc.docsUrl) {
    addSourceLink(acc, { label: "Developer documentation", url: acc.docsUrl, kind: "docs" });
  }
  if (acc.statusPageUrl) {
    addSourceLink(acc, { label: "Status page", url: acc.statusPageUrl, kind: "status" });
  }

  const name = pickBestName(acc);
  const { primaryCategory, categories } = computeCategories(acc);
  const countries = [...acc.countries].sort();
  const currencies = [...acc.currencies].sort();
  const assets = [...acc.assets].sort();
  const blockchains = [...acc.blockchains].sort((a, b) => a.localeCompare(b));
  const paymentRails = [...acc.paymentRails].sort((a, b) => a.localeCompare(b));
  const audiences = computeAudiences(acc);

  // Determine a sensible route before calling providerFacts (matters for Wise's per-currency limits)
  const sampleFrom = currencies.includes("USD") ? "USD" : (currencies[0] ?? "USD");
  const sampleTo =
    acc.receivingProduct || (currencies.includes("INR") && countries.includes("IN"))
      ? "INR"
      : currencies.find((c) => c !== sampleFrom) ?? (sampleFrom === "EUR" ? "USD" : "EUR");

  if (acc.facts.length === 0 && !acc.delivery && !acc.payerReceiptNote) {
    enrichFactsAndDelivery(acc, sampleFrom, sampleTo);
  }

  const useCases = computeUseCases(acc, categories);
  const rampSupport = computeRampSupport(acc, categories);
  const regions = computeRegions(countries, acc.scopeLabel);
  const converterDefaults = buildConverterDefaults(acc, countries, currencies, audiences);

  const hasLiveQuote = acc.liveQuoteAdapters.size > 0;
  const hasPublishedSchedule = acc.publishedSchedules.length > 0;
  const hasCompleteSchedule = acc.publishedSchedules.some((s) => !s.partial);
  const hasKycGuide = acc.kycRecords.length > 0;
  const hasActiveAlert = acc.alerts.length > 0;
  const hasComplianceRecord = acc.complianceRecords.length > 0 || hasActiveAlert;
  const hasWorldBankData = acc.worldBank !== null;
  const { hasLocalLogo, hasWordmark } = hasBundledLogo(acc.slug, acc.aliases);

  const pricingTier: DirectoryPricingTier = hasLiveQuote
    ? "live_quote"
    : hasCompleteSchedule
      ? "complete_schedule"
      : hasPublishedSchedule
        ? "partial_schedule"
        : hasWorldBankData
          ? "survey_only"
          : "directory_only";

  const dataCoverage: string[] = [];
  if (hasLiveQuote) dataCoverage.push(VERIFIED_SENDS[acc.slug]?.indicativeFx ? "Live indicative FX" : "Live public quotes");
  if (hasCompleteSchedule) dataCoverage.push("Complete fee schedule");
  if (hasPublishedSchedule) dataCoverage.push("Published fee schedule");
  if (hasKycGuide) dataCoverage.push("KYC / KYB guide");
  if (hasComplianceRecord) dataCoverage.push("Compliance & licensing");
  if (hasWorldBankData) dataCoverage.push("World Bank RPW data");
  if (acc.hasConnectedAdapter) dataCoverage.push("Connected API adapter");
  if (acc.hasDbProfile) dataCoverage.push("Database profile");
  if (hasActiveAlert) dataCoverage.push("Active regulatory alert");

  // Deterministic count of distinct verified data dimensions
  const dimensions = [
    hasLiveQuote,
    hasCompleteSchedule,
    hasPublishedSchedule,
    hasKycGuide,
    hasComplianceRecord,
    hasWorldBankData,
    acc.hasDbProfile,
    acc.hasConnectedAdapter,
    acc.receivingProduct !== null,
    acc.cryptoVenue !== null,
    acc.facts.length > 0,
    acc.delivery !== null,
    acc.pricingReview !== null,
    acc.routes.length > 0,
    acc.hasUniverseRecord,
    acc.hasVerifiedCoverage,
    acc.headquartersCountry !== null,
    websiteUrl !== null,
    hasLocalLogo,
  ];
  const richnessScore = dimensions.reduce((sum, flag) => sum + (flag ? 1 : 0), 0);

  const countryCount = Math.max(countries.length, acc.dbCountryCount);
  const currencyCount = Math.max(currencies.length, acc.dbCurrencyCount);
  const summary = buildSummary(acc, primaryCategory);

  const primaryCorridorLabel =
    converterDefaults.quickCorridors[0]?.label ??
    (currencies.length >= 2 || acc.cryptoVenue || acc.receivingProduct || acc.stablecoinDefaultAsset
      ? `${converterDefaults.from} → ${converterDefaults.to}`
      : null);

  const aliases = [...acc.aliases].filter((a) => a !== acc.slug).sort();

  const item: DirectoryIndexItem = {
    slug: acc.slug,
    name,
    aliases,
    primaryCategory,
    categories,
    summary,
    websiteUrl,
    domain,
    hasLocalLogo,
    hasWordmark,
    useCases,
    dataCoverage,
    pricingTier,
    hasLiveQuote,
    hasCompleteSchedule,
    hasPublishedSchedule,
    hasKycGuide,
    hasComplianceRecord,
    hasWorldBankData,
    hasDbProfile: acc.hasDbProfile,
    hasConnectedAdapter: acc.hasConnectedAdapter,
    hasActiveAlert,
    hasApi: acc.hasApi || acc.hasConnectedAdapter,
    hasSandbox: acc.hasSandbox,
    hasWebhooks: acc.hasWebhooks,
    blockchains,
    paymentRails,
    rampSupport,
    assets,
    audiences,
    regions,
    countries,
    countryCount,
    currencies,
    currencyCount,
    scopeLabel: acc.scopeLabel,
    headquartersCountry: acc.headquartersCountry,
    headquartersCity: acc.headquartersCity,
    lastVerifiedAt: acc.lastVerifiedAt,
    richnessScore,
    sourceCount: acc.sourceLinks.size,
    primaryCorridorLabel,
  };

  return { item, converterDefaults };
}

function buildFacetsAndStats(
  providers: readonly DirectoryIndexItem[],
  worldBankPeriod: string | null,
): { facets: DirectoryFacets; stats: DirectoryStats } {
  const countFacet = (
    extract: (item: DirectoryIndexItem) => readonly string[],
    labelFor: (value: string) => string = (v) => v,
  ): DirectoryFacetOption[] => {
    const counts = new Map<string, number>();
    for (const p of providers) {
      for (const value of new Set(extract(p))) {
        if (!value) continue;
        counts.set(value, (counts.get(value) ?? 0) + 1);
      }
    }
    return [...counts.entries()]
      .map(([value, count]) => ({ value, label: labelFor(value), count }))
      .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label));
  };

  const facets: DirectoryFacets = {
    categories: countFacet((p) => p.categories),
    useCases: countFacet((p) => p.useCases),
    dataCoverage: countFacet((p) => p.dataCoverage),
    blockchains: countFacet((p) => p.blockchains),
    paymentRails: countFacet((p) => p.paymentRails),
    rampSupport: countFacet((p) => p.rampSupport),
    audiences: countFacet((p) => p.audiences),
    regions: countFacet((p) => p.regions),
    countries: countFacet((p) => p.countries, (code) => getCountryName(code)),
    currencies: countFacet((p) => p.currencies),
  };

  let liveQuoteCount = 0;
  let publishedScheduleCount = 0;
  let completeScheduleCount = 0;
  let kycVerifiedCount = 0;
  let complianceCount = 0;
  let worldBankCount = 0;
  let apiProviderCount = 0;
  let activeAlertCount = 0;
  let lastReviewedAt: string | null = null;

  for (const p of providers) {
    if (p.hasLiveQuote) liveQuoteCount += 1;
    if (p.hasPublishedSchedule) publishedScheduleCount += 1;
    if (p.hasCompleteSchedule) completeScheduleCount += 1;
    if (p.hasKycGuide) kycVerifiedCount += 1;
    if (p.hasComplianceRecord) complianceCount += 1;
    if (p.hasWorldBankData) worldBankCount += 1;
    if (p.hasApi) apiProviderCount += 1;
    if (p.hasActiveAlert) activeAlertCount += 1;
    lastReviewedAt = maxDate(lastReviewedAt, p.lastVerifiedAt);
  }

  const stats: DirectoryStats = {
    totalProviders: providers.length,
    liveQuoteCount,
    publishedScheduleCount,
    completeScheduleCount,
    kycVerifiedCount,
    complianceCount,
    worldBankCount,
    apiProviderCount,
    countryCount: facets.countries.length,
    currencyCount: facets.currencies.length,
    blockchainCount: facets.blockchains.length,
    activeAlertCount,
    worldBankPeriod,
    lastReviewedAt,
  };

  return { facets, stats };
}

function sortProviders(providers: DirectoryIndexItem[]): DirectoryIndexItem[] {
  return providers.sort(
    (a, b) =>
      b.richnessScore - a.richnessScore ||
      Number(b.hasLiveQuote) - Number(a.hasLiveQuote) ||
      Number(b.hasCompleteSchedule) - Number(a.hasCompleteSchedule) ||
      b.sourceCount - a.sourceCount ||
      b.countryCount - a.countryCount ||
      a.name.localeCompare(b.name),
  );
}

/* -------------------------------------------------------------------------- */
/* Static base index (built lazily once, cached in-process)                   */
/* -------------------------------------------------------------------------- */

interface StaticDirectoryIndex {
  accumulators: Map<string, ProviderAccumulator>;
  itemsBySlug: Map<string, DirectoryIndexItem>;
  defaultsBySlug: Map<string, DirectoryConverterDefaults>;
  payload: DirectoryCatalogPayload;
  worldBankPeriod: string | null;
}

let cachedStaticIndex: StaticDirectoryIndex | null = null;

function buildStaticIndex(): StaticDirectoryIndex {
  const accumulators = new Map<string, ProviderAccumulator>();

  const ensure = (rawSlug: string): ProviderAccumulator | null => {
    const canonical = resolveCanonicalDirectorySlug(rawSlug);
    if (isExcludedSlug(canonical)) return null;
    let acc = accumulators.get(canonical);
    if (!acc) {
      acc = createAccumulator(canonical);
      accumulators.set(canonical, acc);
    }
    recordAliasIfDifferent(acc, rawSlug);
    return acc;
  };

  // 1. RAILOR_PROVIDER_UNIVERSE.json (~90 real providers)
  const universeProviders = (universeJson as { providers: UniverseProviderRow[] }).providers;
  for (const row of universeProviders) {
    const acc = ensure(row.slug);
    if (!acc) continue;
    acc.hasUniverseRecord = true;
    acc.contributingRegistries.add("Provider Universe");
    addName(acc, row.name, 2);
    for (const cat of row.categories ?? []) addCategory(acc, cat);
    addWebsite(acc, row.website, 2);
    if (row.docs || row.apiDocs) {
      acc.docsUrl = acc.docsUrl ?? row.apiDocs ?? row.docs;
      acc.hasApi = true;
    }
    for (const r of row.regions ?? []) addCountry(acc, r);
    for (const cur of row.currencies ?? []) addCurrencyOrAsset(acc, cur);
    for (const sc of row.stablecoins ?? []) addAsset(acc, sc);
    for (const net of row.networks ?? []) addBlockchain(acc, net);
    for (const rail of row.localRails ?? []) addRail(acc, rail);
    acc.lastVerifiedAt = maxDate(acc.lastVerifiedAt, normalizeIsoDate(row.lastVerified));
  }

  // 2. VERIFIED_PROVIDER_COVERAGE
  for (const [slug, cov] of Object.entries(VERIFIED_PROVIDER_COVERAGE)) {
    const acc = ensure(slug);
    if (!acc) continue;
    acc.hasVerifiedCoverage = true;
    acc.contributingRegistries.add("Verified Coverage");
    const send = VERIFIED_SENDS[slug];
    const reviewedAt = send ? send.reviewedOn ?? SEND_REVIEWED_ON : "2026-11-26";
    if (send) {
      addName(acc, send.name, 0);
      acc.rawCategories.add(send.customerTypes?.includes("business") ? "Business Payments" : "Money Transfer");
      if (send.fee) {
        const { product, notes, missing, method, sourceUrl = send.sourceUrl } = send.fee;
        acc.contributingRegistries.add("Published Fee Schedules");
        acc.publishedSchedules.push({
          product, sourceUrl, observedAt: reviewedAt,
          partial: true, missing: [missing], notes: [notes], payMethods: [method],
          side: "payer", taxIncluded: null, taxNote: null, receipt: null,
        });
        addRail(acc, method);
        acc.pricingPageUrl ??= sourceUrl;
        if (sourceUrl !== send.sourceUrl) {
          addSourceLink(acc, { label: product + " · fees", url: sourceUrl, kind: "pricing", observedAt: reviewedAt });
        }
      }
    }
    for (const c of cov.countries ?? []) addCountry(acc, c);
    for (const cur of cov.currencies ?? []) addCurrencyOrAsset(acc, cur);
    for (const a of cov.assets ?? []) addAsset(acc, a);
    for (const p of cov.products ?? []) acc.products.add(p);
    for (const ct of cov.customerTypes ?? []) acc.customerTypes.add(ct);
    if (cov.hasApi) acc.hasApi = true;
    if (cov.hasSandbox) acc.hasSandbox = true;
    if (cov.scopeLabel && !acc.scopeLabel) acc.scopeLabel = cov.scopeLabel;
    if (cov.summary && !isPlaceholder(cov.summary) && !acc.coverageSummary) {
      acc.coverageSummary = cov.summary;
    }
    if (cov.sourceUrl) {
      addWebsite(acc, safeOrigin(cov.sourceUrl), 4);
      addSourceLink(acc, {
        label: send?.indicativeFx ? "Indicative FX calculator" :
          send?.fee ? send.fee.product + " · fees" : "Official coverage & documentation",
        url: cov.sourceUrl,
        kind: send?.fee ? "pricing" : "evidence",
        observedAt: reviewedAt,
      });
    }
    acc.lastVerifiedAt = maxDate(acc.lastVerifiedAt, reviewedAt);
  }

  // 3. PUBLISHED_PRICING (290 rows / ~288 unique slugs) — metadata ONLY, never calls fee()!
  for (const schedule of PUBLISHED_PRICING) {
    const acc = ensure(schedule.slug);
    if (!acc) continue;
    acc.contributingRegistries.add("Published Fee Schedules");
    addName(acc, schedule.name, 9);
    const side =
      typeof schedule.side === "string"
        ? schedule.side
        : typeof schedule.side === "function"
          ? "context-dependent"
          : null;
    acc.publishedSchedules.push({
      product: schedule.product,
      sourceUrl: schedule.sourceUrl,
      observedAt: schedule.observedAt,
      partial: Boolean(schedule.partial),
      missing: schedule.missing ? [...schedule.missing] : [],
      payMethods: [...schedule.payMethods],
      taxIncluded: schedule.taxIncluded,
      taxNote: schedule.taxNote ?? null,
      receipt: schedule.receipt ?? null,
      side,
      notes: [...schedule.notes],
    });
    for (const pm of schedule.payMethods) addRail(acc, pm);
    if (!acc.pricingPageUrl) acc.pricingPageUrl = schedule.sourceUrl;
    addWebsite(acc, safeOrigin(schedule.sourceUrl), 7);
    addSourceLink(acc, {
      label: `${schedule.product} · pricing page`,
      url: schedule.sourceUrl,
      kind: "pricing",
      observedAt: schedule.observedAt,
    });
    acc.lastVerifiedAt = maxDate(acc.lastVerifiedAt, normalizeIsoDate(schedule.observedAt));
  }

  // 4. UNPRICED_PRODUCTS (explicitly recorded unpriced product notes — never complete)
  for (const prod of UNPRICED_PRODUCTS) {
    const acc = ensure(prod.slug);
    if (!acc) continue;
    acc.contributingRegistries.add("Published Fee Schedules");
    addName(acc, prod.name, 10);
    const alreadySameTitle = acc.publishedSchedules.some((s) => s.product === prod.product);
    acc.publishedSchedules.push({
      product: alreadySameTitle ? `${prod.product} (additional currencies)` : prod.product,
      sourceUrl: prod.sourceUrl,
      observedAt: prod.observedAt,
      partial: true,
      missing: ["Account-specific or per-currency fee calculator quote required."],
      payMethods: ["local_bank"],
      taxIncluded: null,
      taxNote: null,
      receipt: null,
      side: "recipient",
      notes: [prod.reason],
    });
    addSourceLink(acc, {
      label: `${prod.product} · pricing reference`,
      url: prod.sourceUrl,
      kind: "pricing",
      observedAt: prod.observedAt,
    });
    acc.lastVerifiedAt = maxDate(acc.lastVerifiedAt, normalizeIsoDate(prod.observedAt));
  }

  // 5. Verified static live public quote adapters
  for (const [slug, labels] of Object.entries(STATIC_LIVE_PUBLIC_ADAPTERS)) {
    const acc = ensure(slug);
    if (!acc) continue;
    acc.contributingRegistries.add("Live Public Quote Adapters");
    for (const label of labels) acc.liveQuoteAdapters.add(label);
  }

  // 6. INDIA_RECEIVING_PRODUCTS (17 export collection accounts)
  for (const product of INDIA_RECEIVING_PRODUCTS) {
    const acc = ensure(product.slug);
    if (!acc) continue;
    acc.contributingRegistries.add("India Receiving Products");
    addName(acc, product.name, 4);
    addCategory(acc, "Export Collections");
    acc.products.add("collection");
    acc.products.add("virtual_account");
    acc.customerTypes.add("freelancer");
    acc.customerTypes.add("business");
    addCountry(acc, "IN");
    addCurrencyOrAsset(acc, "INR");
    for (const c of product.currencies) addCurrencyOrAsset(acc, c);
    acc.paymentRails.add("Local Bank Transfer");
    acc.receivingProduct = {
      name: product.name,
      url: product.url,
      currencies: [...product.currencies],
      fee: product.fee,
      delivery: null,
      receipt: null,
      feeTax: null,
      exportTax: null,
    };
    if (!acc.pricingPageUrl) acc.pricingPageUrl = product.url;
    addWebsite(acc, safeOrigin(product.url), 5);
    addSourceLink(acc, {
      label: `${product.name} · official product page`,
      url: product.url,
      kind: "pricing",
      observedAt: "2026-10-29",
    });
    acc.lastVerifiedAt = maxDate(acc.lastVerifiedAt, "2026-10-29");
  }

  // 7. PROVIDER_KYC (427 canonical slugs, 503 entries)
  for (const [rawSlug, entries] of Object.entries(PROVIDER_KYC as Record<string, readonly KycEntry[]>)) {
    const acc = ensure(rawSlug);
    if (!acc) continue;
    acc.contributingRegistries.add("KYC / KYB Registry");
    for (const entry of entries) {
      const sampleProfile = entry.profiles[0] ?? "personal";
      const sampleCountry = entry.countries?.[0] ?? "US";
      const resolvedKyc = kycFor(rawSlug, {
        profile: sampleProfile,
        country: sampleCountry,
        direction: entry.for === "sender" ? "send" : "receive",
      });
      const verifiedBy = [
        ...new Set([
          ...(entry.verifiedBy ?? []),
          ...(resolvedKyc?.verifiedBy ?? []),
        ]),
      ];
      const approvalTime = entry.approvalTime
        ? entry.approvalTime.detail && entry.approvalTime.detail !== entry.approvalTime.label
          ? `${entry.approvalTime.label} — ${entry.approvalTime.detail}`
          : entry.approvalTime.label
        : "Not published";

      acc.kycRecords.push({
        forLabel: entry.for === "sender" ? "Sender verification" : "Account holder verification",
        profiles: [...entry.profiles],
        countries: entry.countries ? [...entry.countries] : [],
        scope: entry.scope,
        verifiedBy,
        documents: [...entry.documents],
        documentsNote: entry.documentsNote ?? null,
        documentsUrl: entry.documentsUrl,
        approvalTime,
      });

      for (const c of entry.countries ?? []) addCountry(acc, c);
      addWebsite(acc, safeOrigin(entry.documentsUrl), 8);
      addSourceLink(acc, {
        label: `KYC guide · ${entry.for === "sender" ? "Sender" : "Account holder"}`,
        url: entry.documentsUrl,
        kind: "kyc",
        observedAt: KYC_REVIEWED_AT,
      });
    }
    acc.lastVerifiedAt = maxDate(acc.lastVerifiedAt, normalizeIsoDate(KYC_REVIEWED_AT));
  }

  // 8. PROVIDER_COMPLIANCE_RULES (418 rules across 181 slugs)
  const seenComplianceKeys = new Map<string, Set<string>>();
  for (const rule of PROVIDER_COMPLIANCE_RULES as readonly ComplianceRule[]) {
    const acc = ensure(rule.slug);
    if (!acc) continue;
    acc.contributingRegistries.add("Compliance & Regulatory Registry");
    const dedupeKey = `${rule.status}:${rule.regime}:${rule.title}`;
    let seen = seenComplianceKeys.get(acc.slug);
    if (!seen) {
      seen = new Set<string>();
      seenComplianceKeys.set(acc.slug, seen);
    }
    if (seen.has(dedupeKey)) continue;
    seen.add(dedupeKey);

    const textCheck = `${rule.label} ${rule.title}`;
    const isAlert =
      rule.status === "alert" ||
      rule.status === "caution" ||
      /\b(revoked|suspended|halted|warning|discontinued|raid|penalty|investigation)\b/i.test(textCheck);
    const severity: DirectoryComplianceRecord["severity"] = isAlert
      ? "alert"
      : rule.status === "compliant"
        ? "compliant"
        : "info";

    const record: DirectoryComplianceRecord = {
      status: rule.label || rule.status,
      regime: rule.regime,
      title: rule.title,
      summary: rule.extra ? `${rule.detail} ${rule.extra}` : rule.detail,
      severity,
      countries: rule.countries ? [...rule.countries] : [],
      currencies: rule.currencies ? [...rule.currencies] : [],
      sourceUrl: rule.sourceUrl || null,
      reviewedAt: normalizeIsoDate(rule.updatedAt),
    };

    if (severity === "alert") {
      acc.alerts.push(record);
    } else {
      acc.complianceRecords.push(record);
    }
    for (const c of rule.countries ?? []) addCountry(acc, c);
    for (const cur of rule.currencies ?? []) addCurrencyOrAsset(acc, cur);
    if (rule.sourceUrl) {
      addSourceLink(acc, {
        label: rule.sourceLabel || rule.regime,
        url: rule.sourceUrl,
        kind: "compliance",
        observedAt: rule.updatedAt,
      });
    }
    acc.lastVerifiedAt = maxDate(acc.lastVerifiedAt, normalizeIsoDate(rule.updatedAt));
  }

  // 9. PROVIDER_HUBS (head-office cities & curated brand names)
  for (const hub of PROVIDER_HUBS) {
    for (const [slug, name] of hub.providers) {
      const acc = ensure(slug);
      if (!acc) continue;
      addName(acc, name, 3);
      if (!acc.headquartersCity) acc.headquartersCity = hub.city;
      if (!acc.headquartersCountry) acc.headquartersCountry = hub.country.toUpperCase();
      addCountry(acc, hub.country);
    }
  }

  // 10. corridor-discovery.json (113 providers, 483 routes)
  const corridorRows = (corridorDiscoveryJson as { providers: CorridorDiscoveryRow[] }).providers;
  for (const row of corridorRows) {
    const acc = ensure(row.slug);
    if (!acc) continue;
    acc.contributingRegistries.add("Corridor Discovery");
    addName(acc, row.name, 5);
    addWebsite(acc, safeOrigin(row.website) ?? row.website, 4);
    if (row.pricingNote && !isPlaceholder(row.pricingNote) && !acc.corridorNote) {
      acc.corridorNote = row.pricingNote;
    }
    for (const r of row.routes ?? []) {
      const from = r.from?.toUpperCase() ?? null;
      const to = r.to?.toUpperCase() ?? null;
      const origin = r.origin?.toUpperCase() ?? null;
      const destination = r.destination?.toUpperCase() ?? null;
      addCurrencyOrAsset(acc, from);
      addCurrencyOrAsset(acc, to);
      addCountry(acc, origin);
      addCountry(acc, destination);
      acc.routes.push({
        source: "corridor_discovery",
        fromCurrency: from,
        toCurrency: to,
        originCountry: origin,
        destinationCountry: destination,
        product: null,
        rail: null,
        network: null,
        asset: null,
        profiles: r.profiles ? [...r.profiles] : [],
        settlement: null,
        limits: null,
        availability: "documented",
        note: null,
        sourceUrl: row.sources?.[0] ?? row.website ?? null,
      });
    }
    for (const url of row.sources ?? []) {
      addSourceLink(acc, {
        label: `${row.name} · corridor source`,
        url,
        kind: "evidence",
        observedAt: row.reviewedAt,
      });
    }
    acc.lastVerifiedAt = maxDate(acc.lastVerifiedAt, normalizeIsoDate(row.reviewedAt));
  }

  // 11. provider-pricing-review.json (116 providers)
  const reviewRows = (pricingReviewJson as { providers: PricingReviewRow[] }).providers;
  for (const row of reviewRows) {
    const acc = ensure(row.slug);
    if (!acc) continue;
    acc.contributingRegistries.add("Pricing Review Audit");
    addName(acc, row.name, 7);
    const reviewSummary = row.summary || row.pricingReview?.reason || "";
    const checkedAt = normalizeIsoDate(row.pricingReview?.reviewedOn ?? row.checkedAt);
    const reviewUrl = row.pricingReview?.url ?? row.sourceUrl ?? null;
    const routeNotes = (row.routeNotes ?? []).map((rn) => {
      const fromPart = rn.from ?? rn.origin ?? "Any";
      const toPart = rn.to ?? "Any";
      if (rn.from) addCurrencyOrAsset(acc, rn.from);
      if (rn.to) addCurrencyOrAsset(acc, rn.to);
      if (rn.origin) addCountry(acc, rn.origin);
      for (const s of rn.sources ?? []) {
        addSourceLink(acc, { label: s.label, url: s.url, kind: "pricing", observedAt: checkedAt });
      }
      return {
        corridor: rn.from ? `${fromPart} → ${toPart}` : `To ${toPart}`,
        label: rn.label,
        reason: rn.reason,
        feeHighlight: rn.feeHighlight ?? null,
      };
    });

    if (reviewSummary || routeNotes.length > 0) {
      acc.pricingReview = {
        status: row.status,
        method: row.method ?? null,
        summary: reviewSummary || row.pricingReview?.label || "Official pricing page reviewed.",
        checkedAt,
        sourceUrl: reviewUrl,
        routeNotes,
      };
    }
    const highlight =
      row.pricingReview?.feeHighlight ??
      routeNotes.find((rn) => Boolean(rn.feeHighlight))?.feeHighlight ??
      null;
    if (highlight && !acc.pricingReviewFeeHighlight) {
      acc.pricingReviewFeeHighlight = highlight;
    }
    if (reviewUrl) {
      if (!acc.pricingPageUrl) acc.pricingPageUrl = reviewUrl;
      addSourceLink(acc, {
        label: `${row.name} · pricing review`,
        url: reviewUrl,
        kind: "pricing",
        observedAt: checkedAt,
      });
    }
    acc.lastVerifiedAt = maxDate(acc.lastVerifiedAt, checkedAt);
  }

  // 12. provider-source-audit.json (112 providers, pricingUrls)
  const auditRows = (sourceAuditJson as { providers: SourceAuditRow[] }).providers;
  for (const row of auditRows) {
    const acc = ensure(row.slug);
    if (!acc) continue;
    acc.contributingRegistries.add("Source Audit");
    addName(acc, row.name, 8);
    addWebsite(acc, row.website, 5);
    const checkedAt = normalizeIsoDate(row.checkedAt);
    for (const url of row.pricingUrls ?? []) {
      if (!acc.pricingPageUrl) acc.pricingPageUrl = url;
      addSourceLink(acc, {
        label: `${row.name} · official pricing URL`,
        url,
        kind: "audit",
        observedAt: checkedAt,
      });
    }
    acc.lastVerifiedAt = maxDate(acc.lastVerifiedAt, checkedAt);
  }

  // 13. transfer-provider-discovery.json (112 providers, category)
  const transferPayload = transferDiscoveryJson as {
    reviewedAt?: string;
    providers: TransferDiscoveryRow[];
  };
  for (const row of transferPayload.providers) {
    const acc = ensure(row.slug);
    if (!acc) continue;
    acc.contributingRegistries.add("Transfer Provider Discovery");
    addName(acc, row.name, 6);
    addCategory(acc, row.category);
    addWebsite(acc, safeOrigin(row.website) ?? row.website, 6);
    if (row.website) {
      addSourceLink(acc, {
        label: `${row.name} · transfer page`,
        url: row.website,
        kind: "website",
        observedAt: transferPayload.reviewedAt ?? null,
      });
    }
    acc.lastVerifiedAt = maxDate(acc.lastVerifiedAt, normalizeIsoDate(transferPayload.reviewedAt));
  }

  // 14. World Bank RPW survey (400 providers, 2025 Q3)
  const wbBenchmarks = remittanceCostBenchmarks();
  const wbProviders = remittanceProviderDirectory();
  for (const row of wbProviders) {
    const acc = ensure(row.slug);
    if (!acc) continue;
    acc.contributingRegistries.add(`World Bank RPW (${wbBenchmarks.period})`);
    addName(acc, row.name, 11);
    addCategory(acc, row.type);
    for (const cur of row.sourceCurrencies) addCurrencyOrAsset(acc, cur);

    const sampleRecords: DirectoryWorldBankSample[] = [];
    for (const s of row.countryExamples) {
      const toIso2 = ISO3_TO_ISO2[s.destinationCountry.toUpperCase()] ?? s.destinationCountry;
      addCountry(acc, s.sourceCountry);
      addCountry(acc, toIso2);
      if (s.paymentMethod) addRail(acc, s.paymentMethod);
      if (s.pickupMethod) addRail(acc, s.pickupMethod);
      const feePct =
        Number.isFinite(s.amount) && s.amount > 0 && Number.isFinite(s.fee)
          ? Math.round((s.fee / s.amount) * 10_000) / 100
          : null;
      sampleRecords.push({
        corridor: `${s.sourceCountryName} (${s.sourceCurrency}) → ${s.destinationCountryName}`,
        fromCurrency: s.sourceCurrency,
        toCountry: toIso2,
        toCountryName: s.destinationCountryName,
        product: [s.paymentMethod, s.pickupMethod].filter(Boolean).join(" → ") || null,
        feePct,
        totalCostPct: s.totalCostPct,
        speed: s.delivery || null,
        channel: s.paymentMethod || null,
      });
      acc.lastVerifiedAt = maxDate(acc.lastVerifiedAt, normalizeIsoDate(s.observedAt));
    }

    if (!acc.worldBank) {
      acc.worldBank = {
        providerType: row.type,
        period: wbBenchmarks.period,
        sampleCount: row.sampleCount,
        sourceCurrencies: [...row.sourceCurrencies],
        receivingCountries: [...row.receivingCountries],
        samples: sampleRecords.slice(0, 25),
        sourceUrl: wbBenchmarks.sourceUrl,
        attribution: wbBenchmarks.attribution,
      };
    } else {
      // Merge when an alias combines two World Bank rows
      const existing = acc.worldBank;
      const seenCorridors = new Set(existing.samples.map((x) => `${x.corridor}:${x.product ?? ""}`));
      for (const sr of sampleRecords) {
        if (existing.samples.length >= 25) break;
        const k = `${sr.corridor}:${sr.product ?? ""}`;
        if (!seenCorridors.has(k)) {
          seenCorridors.add(k);
          existing.samples.push(sr);
        }
      }
      existing.sampleCount += row.sampleCount;
      existing.sourceCurrencies = [...new Set([...existing.sourceCurrencies, ...row.sourceCurrencies])].sort();
      existing.receivingCountries = [...new Set([...existing.receivingCountries, ...row.receivingCountries])].sort();
    }

    addSourceLink(acc, {
      label: `World Bank RPW survey (${wbBenchmarks.period})`,
      url: wbBenchmarks.sourceUrl,
      kind: "survey",
      observedAt: null,
    });
  }

  // 15. GLOBAL_CASHOUT_VENUES (24 global crypto exchanges) + MoonPay & Transak partner ramps
  for (const venue of GLOBAL_CASHOUT_VENUES as readonly CashOutVenueSpec[]) {
    const acc = ensure(venue.slug);
    if (!acc) continue;
    acc.contributingRegistries.add("Global Exchange Order Books");
    addName(acc, venue.name, 3);
    addCategory(acc, "Crypto Exchange");
    acc.liveQuoteAdapters.add(
      `${venue.name} public ${venue.depthKind === "book" ? "order book" : "ticker"}`,
    );
    const personalOnly = !venueSupportsProfile(venue.slug, "business");
    acc.isPersonalOnlyVenue = personalOnly;
    acc.customerTypes.add("individual");
    if (!personalOnly) acc.customerTypes.add("business");

    const listedNets = new Set<Network>();
    for (const a of venue.assets) {
      addAsset(acc, a);
      for (const n of venue.networks[a] ?? []) {
        listedNets.add(n);
        addBlockchain(acc, n);
      }
    }
    const withdrawalParts: string[] = [];
    for (const cur of venue.currencies) {
      addCurrencyOrAsset(acc, cur);
      const rail = venue.rails[cur] ?? (Object.prototype.hasOwnProperty.call(CASH_OUT_RAILS, cur) ? CASH_OUT_RAILS[cur as keyof typeof CASH_OUT_RAILS] : undefined);
      if (rail) {
        for (const rLabel of railsFromMethodText(rail.method)) {
          acc.paymentRails.add(rLabel);
        }
        if (withdrawalParts.length < 3) {
          const feeText = rail.feeRate
            ? `${(rail.feeRate * 100).toFixed(2)}%`
            : rail.flatFee === 0
              ? "0 fee"
              : `${rail.flatFee} ${cur}`;
          withdrawalParts.push(`${cur} via ${rail.method} (${feeText}, ${rail.timing})`);
        }
      }
    }
    const preferredAsset: Stablecoin = venue.assets.includes("USDC") ? "USDC" : "USDT";
    const firstNet = venue.networks[preferredAsset]?.[0] ?? [...listedNets][0] ?? null;
    if (firstNet) acc.stablecoinDefaultNetwork = firstNet;

    const takerPct = (venue.takerRate * 100).toFixed(2).replace(/\.?0+$/, "");
    const normalizedNetworks = [...listedNets]
      .map((n) => normalizeBlockchain(n))
      .filter((x): x is string => Boolean(x));

    acc.cryptoVenue = {
      kind: "global_cashout",
      displayName: venue.name,
      currencies: [...venue.currencies],
      assets: [...venue.assets],
      networks: normalizedNetworks,
      feeSummary: `${takerPct}% published entry taker fee · min ${venue.minTrade} ${preferredAsset}`,
      withdrawalNote: withdrawalParts.length ? withdrawalParts.join("; ") : null,
      personalOnly,
      sourceUrl: venue.feesUrl,
    };

    if (!acc.pricingPageUrl) acc.pricingPageUrl = venue.feesUrl;
    addWebsite(acc, safeOrigin(venue.feesUrl), 6);
    addSourceLink(acc, {
      label: `${venue.name} · fee schedule`,
      url: venue.feesUrl,
      kind: "pricing",
      observedAt: STABLECOIN_CHECKED,
    });
    acc.lastVerifiedAt = maxDate(acc.lastVerifiedAt, STABLECOIN_CHECKED);
  }

  for (const [slug, ramp] of Object.entries(PARTNER_KEY_RAMPS)) {
    const acc = ensure(slug);
    if (!acc) continue;
    acc.contributingRegistries.add("Partner Ramp Integrations");
    addName(acc, ramp.name, 3);
    addCategory(acc, "On-Ramp");
    addCategory(acc, "Off-Ramp");
    acc.products.add("on_ramp");
    acc.products.add("off_ramp");
    acc.hasApi = true;
    for (const a of ramp.assets) addAsset(acc, a);
    for (const n of ramp.networks) addBlockchain(acc, n);
    for (const c of ramp.currencies) addCurrencyOrAsset(acc, c);
    acc.paymentRails.add("Local Bank Transfer");
    acc.paymentRails.add("Card");
    acc.stablecoinDefaultNetwork = ramp.networks[0] ?? "base";
    if (!acc.cryptoVenue) {
      acc.cryptoVenue = {
        kind: "partner_ramp",
        displayName: ramp.name,
        currencies: [...ramp.currencies],
        assets: [...ramp.assets],
        networks: ramp.networks.map((n) => normalizeBlockchain(n)!),
        feeSummary: ramp.feeSummary,
        withdrawalNote: ramp.withdrawalNote,
        personalOnly: false,
        sourceUrl: ramp.feesUrl,
      };
    }
    addWebsite(acc, ramp.website, 3);
    if (!acc.pricingPageUrl) acc.pricingPageUrl = ramp.feesUrl;
    addSourceLink(acc, { label: `${ramp.name} · fees`, url: ramp.feesUrl, kind: "pricing" });
  }

  // 16. INDIA_EXCHANGES (9 Indian VDA exchanges)
  for (const ex of INDIA_EXCHANGES as readonly IndiaExchange[]) {
    const acc = ensure(ex.slug);
    if (!acc) continue;
    acc.contributingRegistries.add("India VDA Exchanges");
    addName(acc, ex.name, 3);
    addCategory(acc, "Crypto Exchange");
    addCountry(acc, "IN");
    addCurrencyOrAsset(acc, "INR");
    acc.paymentRails.add("IMPS");
    acc.paymentRails.add("Local Bank Transfer");
    acc.customerTypes.add("individual");

    const assets: Stablecoin[] = ex.assets ? [...ex.assets] : ["USDT", "USDC"];
    const listedNets = new Set<Network>();
    for (const a of assets) {
      addAsset(acc, a);
      for (const n of ex.networks[a].listed) {
        listedNets.add(n);
        addBlockchain(acc, n);
      }
    }
    const defaultAsset: Stablecoin = assets.includes("USDT") ? "USDT" : "USDC";
    const firstNet = ex.networks[defaultAsset].listed[0] ?? [...listedNets][0] ?? null;
    if (firstNet) acc.stablecoinDefaultNetwork = firstNet;

    // Only flag hasLiveQuote when exchange-rates.ts reads a usable public sell/bid feed
    if (!ex.noLivePrice) {
      acc.liveQuoteAdapters.add(`${ex.name} public INR market feed`);
    }

    const reviewedAt = normalizeIsoDate(ex.reviewedAt ?? EXCHANGES_CHECKED);
    const feeSummary = exchangePublishedFeeSummary(ex, defaultAsset);
    acc.cryptoVenue = {
      kind: "india_exchange",
      displayName: ex.name,
      currencies: ["INR"],
      assets,
      networks: [...listedNets].map((n) => normalizeBlockchain(n)!),
      feeSummary: `${feeSummary} · ${ex.feeNote}`,
      withdrawalNote:
        ex.withdrawalNote ??
        (ex.withdrawalFee !== null
          ? `INR withdrawal ₹${ex.withdrawalFee}${ex.payoutTiming ? ` · ${ex.payoutTiming}` : ""}`
          : ex.payoutTiming ?? null),
      personalOnly: false,
      sourceUrl: ex.feeSource,
    };

    if (ex.payoutTiming && !acc.delivery) {
      acc.delivery = {
        headline: ex.payoutTiming,
        detail: ex.withdrawalNote ?? `INR bank withdrawal timing published by ${ex.name}.`,
        methods: ["IMPS", "Local Bank Transfer"],
        sourceUrl: ex.withdrawalSource,
      };
    }

    addWebsite(acc, ex.site, 2);
    if (!acc.pricingPageUrl) acc.pricingPageUrl = ex.feeSource;
    addSourceLink(acc, { label: `${ex.name} · fee schedule`, url: ex.feeSource, kind: "pricing", observedAt: reviewedAt });
    addSourceLink(acc, { label: `${ex.name} · withdrawal fees`, url: ex.withdrawalSource, kind: "evidence", observedAt: reviewedAt });
    acc.lastVerifiedAt = maxDate(acc.lastVerifiedAt, reviewedAt);
  }

  // 17. Stablecoin route providers (strictly from stablecoin-routes.ts TOKENS & NETWORKS)
  const usdcChains = ALL_NETWORKS.filter((n) => Boolean(TOKENS.USDC.addresses[n]));
  const usdtChains = ALL_NETWORKS.filter((n) => Boolean(TOKENS.USDT.addresses[n]));
  const eurcChains = ALL_NETWORKS.filter((n) => Boolean(TOKENS.EURC.addresses[n]));
  const uniswapChains = ALL_NETWORKS.filter((n) => Boolean(NETWORKS[n].uniswap));

  const stablecoinSpecs: Array<{
    slug: string;
    name: string;
    website: string;
    assets: string[];
    networks: Network[];
    currencies: string[];
    defaultAsset: Stablecoin;
    defaultDest: string;
    minAmount?: number;
    feeHint: string;
    sourceUrl: string;
    checkedAt: string;
    category: string;
    profiles: string[];
    exportCompliant?: boolean;
    isDex?: boolean;
    rails?: string[];
  }> = [
    {
      slug: "circle",
      name: "Circle",
      website: "https://www.circle.com",
      assets: ["USDC", "EURC"],
      networks: [...new Set([...usdcChains, ...eurcChains])],
      currencies: ["USD", "EUR"],
      defaultAsset: "USDC",
      defaultDest: "USD",
      feeHint: "0% Standard USDC Mint redemption (1–2d); 0.05% Express",
      sourceUrl: "https://www.circle.com/circle-mint",
      checkedAt: STABLECOIN_CHECKED,
      category: "Stablecoin Issuer",
      profiles: ["business"],
      rails: ["Wire"],
    },
    {
      slug: "tether",
      name: "Tether",
      website: "https://tether.to",
      assets: ["USDT"],
      networks: usdtChains,
      currencies: ["USD"],
      defaultAsset: "USDT",
      defaultDest: "USD",
      minAmount: 100_000,
      feeHint: "Greater of USD 1,000 or 0.1% redemption fee (USD 100,000 min)",
      sourceUrl: "https://tether.to/en/fees/",
      checkedAt: STABLECOIN_CHECKED,
      category: "Stablecoin Issuer",
      profiles: ["personal", "freelancer", "business"],
      rails: ["Wire"],
    },
    {
      slug: "moneygram",
      name: "MoneyGram",
      website: "https://www.moneygram.com",
      assets: ["USDC"],
      networks: ["solana"],
      currencies: ["USD", "INR", "MXN", "BRL", "COP", "PHP"],
      defaultAsset: "USDC",
      defaultDest: "INR",
      feeHint: "Wallet quote for Solana USDC cash-out via MoneyGram Ramps",
      sourceUrl: "https://xramps.moneygram.com/",
      checkedAt: STABLECOIN_CHECKED,
      category: "Money Transfer",
      profiles: ["personal"],
      rails: ["Cash Pickup"],
    },
    {
      slug: "ledgerpe",
      name: "SETTLE by LedgerPe",
      website: "https://settle.ledgerpe.com",
      assets: ["USDC", "USDT"],
      networks: ["ethereum", "base", "arbitrum", "optimism", "polygon", "avalanche", "solana"],
      currencies: ["INR"],
      defaultAsset: "USDT",
      defaultDest: "INR",
      feeHint: "0.50% illustrative fee on public USDT/USDC → INR calculator",
      sourceUrl: "https://settle.ledgerpe.com/convert/usdt-inr",
      checkedAt: "2026-11-20",
      category: "Off-Ramp",
      profiles: ["personal", "freelancer"],
      rails: ["IMPS", "UPI"],
    },
    {
      slug: "disburz",
      name: "Disburz",
      website: "https://disburz.money",
      assets: ["USDT"],
      networks: ["tron"],
      currencies: ["INR"],
      defaultAsset: "USDT",
      defaultDest: "INR",
      feeHint: "₹50 payout fee + 3 USDT network deduction (min 13.95 USDT, TRC20 only)",
      sourceUrl: "https://disburz.money/usdt-to-inr-calculator",
      checkedAt: "2026-11-20",
      category: "Off-Ramp",
      profiles: ["personal", "freelancer"],
      rails: ["IMPS", "NEFT", "RTGS"],
    },
    {
      slug: "dashx",
      name: "DashX",
      website: "https://dashx.xyz",
      assets: ["USDC", "USDT"],
      networks: ["polygon", "base", "arbitrum", "solana"],
      currencies: ["USD", "GBP", "EUR", "AED", "INR"],
      defaultAsset: "USDC",
      defaultDest: "INR",
      feeHint: "0.35% flat fee (0% FX spread, no added GST) + USD 3 eFIRA on stablecoin receipts",
      sourceUrl: "https://dashx.xyz/pricing",
      checkedAt: "2026-12-03",
      category: "Export Collections",
      profiles: ["freelancer", "business"],
      exportCompliant: true,
      rails: ["Local Bank Transfer"],
    },
    {
      slug: "xflow",
      name: "Xflow",
      website: "https://www.xflowpay.com",
      assets: ["USDC", "USDT"],
      networks: ["solana", "tron", "ethereum", "polygon"],
      currencies: ["USD", "GBP", "EUR", "CAD", "INR"],
      defaultAsset: "USDC",
      defaultDest: "INR",
      feeHint: "Stablecoin collections quoted via partner; fiat Starter USD 12 through USD 2,000, then 0.6%",
      sourceUrl: "https://www.xflowpay.com/products/stablecoins",
      checkedAt: STABLECOIN_CHECKED,
      category: "Export Collections",
      profiles: ["freelancer", "business"],
      exportCompliant: true,
      rails: ["Local Bank Transfer"],
    },
    {
      slug: "xerof",
      name: "XEROF",
      website: "https://xerof.com",
      assets: ["USDC", "USDT"],
      networks: ["ethereum"],
      currencies: ["INR", "USD", "EUR", "GBP", "CHF"],
      defaultAsset: "USDT",
      defaultDest: "INR",
      feeHint: "1.00% entry brokerage fee (+0.25% third-party payout); ERC-20 only",
      sourceUrl: "https://xerof.com/payouts/india",
      checkedAt: STABLECOIN_CHECKED,
      category: "Off-Ramp",
      profiles: ["personal", "freelancer", "business"],
      exportCompliant: true,
      rails: ["Local Bank Transfer", "SEPA"],
    },
    {
      slug: "uniswap",
      name: "Uniswap",
      website: "https://app.uniswap.org",
      assets: ["USDC", "USDT", "EURC"],
      networks: uniswapChains,
      currencies: [],
      defaultAsset: "USDC",
      defaultDest: "EURC",
      feeHint: "On-chain AMM pool fee + network gas (quoted per swap)",
      sourceUrl: "https://app.uniswap.org/swap",
      checkedAt: STABLECOIN_CHECKED,
      category: "DEX / Swap Protocol",
      profiles: ["personal", "freelancer", "business"],
      isDex: true,
    },
    {
      slug: "titan",
      name: "Titan",
      website: "https://titan.exchange",
      assets: ["USDC", "USDT", "EURC"],
      networks: ["solana"],
      currencies: [],
      defaultAsset: "USDC",
      defaultDest: "EURC",
      feeHint: "On-chain Solana swap routing + network fee (quoted per swap)",
      sourceUrl: "https://app.titan.exchange/swap",
      checkedAt: STABLECOIN_CHECKED,
      category: "DEX / Swap Protocol",
      profiles: ["personal", "freelancer", "business"],
      isDex: true,
    },
  ];

  for (const spec of stablecoinSpecs) {
    const acc = ensure(spec.slug);
    if (!acc) continue;
    acc.contributingRegistries.add("Stablecoin Routes");
    addName(acc, spec.name, 3);
    addWebsite(acc, spec.website, 3);
    addCategory(acc, spec.category);
    for (const a of spec.assets) addAsset(acc, a);
    for (const n of spec.networks) addBlockchain(acc, n);
    for (const c of spec.currencies) addCurrencyOrAsset(acc, c);
    for (const p of spec.profiles) acc.customerTypes.add(p);
    for (const r of spec.rails ?? []) acc.paymentRails.add(r);
    if (spec.defaultDest === "INR") addCountry(acc, "IN");
    if (spec.isDex) {
      acc.isDex = true;
      if (!acc.scopeLabel) acc.scopeLabel = "Global on-chain protocol";
    } else if (spec.slug === "circle" || spec.slug === "tether") {
      acc.rampSupport.add("On-ramp (Fiat → Crypto)");
      acc.rampSupport.add("Off-ramp (Crypto → Fiat)");
      if (!acc.scopeLabel) acc.scopeLabel = "Global token issuer";
    } else {
      acc.rampSupport.add("Off-ramp (Crypto → Fiat)");
    }
    if (spec.exportCompliant) acc.isExportCompliantStablecoin = true;
    acc.stablecoinDefaultAsset = spec.defaultAsset;
    acc.stablecoinDefaultDest = spec.defaultDest;
    acc.stablecoinDefaultNetwork = spec.networks[0] ?? null;
    acc.stablecoinMinAmount = spec.minAmount ?? null;
    acc.stablecoinFeeHint = spec.feeHint;

    addSourceLink(acc, {
      label: `${spec.name} · stablecoin route source`,
      url: spec.sourceUrl,
      kind: "pricing",
      observedAt: spec.checkedAt,
    });
    acc.lastVerifiedAt = maxDate(acc.lastVerifiedAt, normalizeIsoDate(spec.checkedAt));
  }

  // Add Circle & Tether issuer contract address docs
  const circleAcc = accumulators.get("circle");
  if (circleAcc) {
    addSourceLink(circleAcc, { label: "Circle · USDC contract addresses", url: TOKENS.USDC.source, kind: "docs", observedAt: STABLECOIN_CHECKED });
    addSourceLink(circleAcc, { label: "Circle · EURC contract addresses", url: TOKENS.EURC.source, kind: "docs", observedAt: STABLECOIN_CHECKED });
  }
  const tetherAcc = accumulators.get("tether");
  if (tetherAcc) {
    addSourceLink(tetherAcc, { label: "Tether · supported protocols", url: TOKENS.USDT.source, kind: "docs", observedAt: STABLECOIN_CHECKED });
  }

  // 18. Connected API adapters (@railor/core/adapters — 13 adapters)
  for (const [slug, adapter] of Object.entries(ADAPTERS)) {
    const acc = ensure(adapter.slug || slug);
    if (!acc) continue;
    acc.contributingRegistries.add("Connected API Adapters");
    acc.hasConnectedAdapter = true;
    acc.hasApi = true;
  }

  // 19. Any remaining provider present in BOTH KNOWN_PROVIDER_SITES and providerFacts
  for (const [rawSlug, siteUrl] of Object.entries(KNOWN_PROVIDER_SITES)) {
    const canonical = resolveCanonicalDirectorySlug(rawSlug);
    if (isExcludedSlug(canonical) || accumulators.has(canonical)) continue;
    if (providerFacts(canonical, { from: "USD", to: "EUR" })) {
      const acc = ensure(canonical);
      if (acc) addWebsite(acc, siteUrl, 3);
    }
  }

  // Finalize lean index items + converter defaults
  const itemsBySlug = new Map<string, DirectoryIndexItem>();
  const defaultsBySlug = new Map<string, DirectoryConverterDefaults>();
  const list: DirectoryIndexItem[] = [];

  for (const acc of accumulators.values()) {
    const { item, converterDefaults } = finalizeBaseItem(acc);
    itemsBySlug.set(item.slug, item);
    defaultsBySlug.set(item.slug, converterDefaults);
    list.push(item);
  }

  sortProviders(list);
  const { facets, stats } = buildFacetsAndStats(list, wbBenchmarks.period);

  return {
    accumulators,
    itemsBySlug,
    defaultsBySlug,
    payload: { providers: list, facets, stats },
    worldBankPeriod: wbBenchmarks.period,
  };
}

function getStaticIndex(): StaticDirectoryIndex {
  if (!cachedStaticIndex) {
    cachedStaticIndex = buildStaticIndex();
  }
  return cachedStaticIndex;
}

/* -------------------------------------------------------------------------- */
/* Database overlay helpers (strictly fail-safe, never include demo rows)     */
/* -------------------------------------------------------------------------- */

async function safeLoadDbSummaries(): Promise<ProviderSummary[]> {
  try {
    const rows = await loadProviderSummaries();
    return rows.filter((p) => p.isDemo !== true && !isExcludedSlug(resolveCanonicalDirectorySlug(p.slug)));
  } catch {
    return [];
  }
}

type DbProviderDetail = NonNullable<Awaited<ReturnType<typeof loadProviderBySlug>>>;

async function safeLoadDbProvider(slug: string, aliases: readonly string[]): Promise<DbProviderDetail | null> {
  const candidates = [slug, ...aliases];
  for (const candidate of candidates) {
    try {
      const row = await loadProviderBySlug(candidate);
      if (!row) continue;
      if (row.provider.isDemo === true || isExcludedSlug(resolveCanonicalDirectorySlug(row.provider.slug))) {
        return null;
      }
      return row;
    } catch {
      return null;
    }
  }
  return null;
}

function cloneAccumulator(src: ProviderAccumulator): ProviderAccumulator {
  return {
    ...src,
    nameCandidates: [...src.nameCandidates],
    aliases: new Set(src.aliases),
    rawCategories: new Set(src.rawCategories),
    products: new Set(src.products),
    customerTypes: new Set(src.customerTypes),
    countries: new Set(src.countries),
    currencies: new Set(src.currencies),
    assets: new Set(src.assets),
    blockchains: new Set(src.blockchains),
    paymentRails: new Set(src.paymentRails),
    rampSupport: new Set(src.rampSupport),
    liveQuoteAdapters: new Set(src.liveQuoteAdapters),
    contributingRegistries: new Set(src.contributingRegistries),
    sdkLanguages: new Set(src.sdkLanguages),
    websiteCandidates: [...src.websiteCandidates],
    publishedSchedules: [...src.publishedSchedules],
    receivingProduct: src.receivingProduct ? { ...src.receivingProduct } : null,
    cryptoVenue: src.cryptoVenue ? { ...src.cryptoVenue } : null,
    pricingReview: src.pricingReview ? { ...src.pricingReview } : null,
    routes: [...src.routes],
    worldBank: src.worldBank ? { ...src.worldBank } : null,
    kycRecords: [...src.kycRecords],
    complianceRecords: [...src.complianceRecords],
    alerts: [...src.alerts],
    sourceLinks: new Map(src.sourceLinks),
    facts: [...src.facts],
    delivery: src.delivery ? { ...src.delivery } : null,
    payerReceiptNote: src.payerReceiptNote ? { ...src.payerReceiptNote } : null,
  };
}

function applyDbSummary(acc: ProviderAccumulator, row: ProviderSummary) {
  acc.hasDbProfile = true;
  acc.contributingRegistries.add("Capability Graph DB");
  addName(acc, row.name, 1);
  addCategory(acc, row.category);
  if (row.description && !isPlaceholder(row.description)) {
    acc.dbDescription = row.description;
  }
  if (row.headquartersCountry) {
    acc.headquartersCountry = row.headquartersCountry.toUpperCase();
    addCountry(acc, row.headquartersCountry);
  }
  if (row.licensingSummary && !isPlaceholder(row.licensingSummary)) {
    acc.licensingSummary = row.licensingSummary;
  }
  if (row.hasApi) acc.hasApi = true;
  if (row.hasSandbox) acc.hasSandbox = true;
  if (row.hasWebhooks) acc.hasWebhooks = true;
  for (const sdk of row.sdkLanguages ?? []) acc.sdkLanguages.add(sdk);
  if (row.advertisedSettlement && !isPlaceholder(row.advertisedSettlement)) {
    acc.advertisedSettlement = row.advertisedSettlement;
  }
  if (typeof row.onboardingDays === "number" && Number.isFinite(row.onboardingDays)) {
    acc.onboardingDays = row.onboardingDays;
  }
  for (const p of row.products ?? []) acc.products.add(p);
  for (const a of row.assets ?? []) addAsset(acc, a);
  for (const n of row.networks ?? []) addBlockchain(acc, n);
  for (const ct of row.customerTypes ?? []) acc.customerTypes.add(ct);
  acc.dbCountryCount = Math.max(acc.dbCountryCount, row.countryCount || 0);
  acc.dbCurrencyCount = Math.max(acc.dbCurrencyCount, row.currencyCount || 0);
  acc.lastVerifiedAt = maxDate(acc.lastVerifiedAt, normalizeIsoDate(row.lastVerifiedAt));
}

function findRelatedProviders(
  target: DirectoryIndexItem,
  all: readonly DirectoryIndexItem[],
  limit = 6,
): DirectoryIndexItem[] {
  const targetUseCases = new Set(target.useCases);
  const targetRegions = new Set(target.regions.filter((r) => r !== "Global"));
  const targetCurrencies = new Set(target.currencies);
  const targetAssets = new Set(target.assets);

  return all
    .filter((candidate) => candidate.slug !== target.slug)
    .map((candidate) => {
      let score = 0;
      if (candidate.primaryCategory === target.primaryCategory) score += 4;
      else if (candidate.categories.some((c) => target.categories.includes(c))) score += 2;

      let ucOverlap = 0;
      for (const uc of candidate.useCases) {
        if (targetUseCases.has(uc)) ucOverlap += 1;
      }
      score += Math.min(ucOverlap, 3);

      let regOverlap = 0;
      for (const r of candidate.regions) {
        if (r !== "Global" && targetRegions.has(r)) regOverlap += 1;
      }
      score += Math.min(regOverlap, 2);

      let curOverlap = 0;
      for (const cur of candidate.currencies) {
        if (targetCurrencies.has(cur)) curOverlap += 0.5;
      }
      for (const a of candidate.assets) {
        if (targetAssets.has(a)) curOverlap += 0.5;
      }
      score += Math.min(curOverlap, 2);

      if (candidate.hasLiveQuote) score += 0.6;
      else if (candidate.hasCompleteSchedule) score += 0.4;

      return { candidate, score };
    })
    .filter((entry) => entry.score > 0)
    .sort(
      (a, b) =>
        b.score - a.score ||
        b.candidate.richnessScore - a.candidate.richnessScore ||
        a.candidate.name.localeCompare(b.candidate.name),
    )
    .slice(0, limit)
    .map((entry) => entry.candidate);
}

/* -------------------------------------------------------------------------- */
/* Public API                                                                 */
/* -------------------------------------------------------------------------- */

/** Loads the complete, deduplicated Provider Directory index, facets, and summary stats. */
export async function loadDirectoryCatalog(): Promise<DirectoryCatalogPayload> {
  const base = getStaticIndex();
  const dbSummaries = await safeLoadDbSummaries();
  if (dbSummaries.length === 0) {
    return base.payload;
  }

  const mergedBySlug = new Map<string, DirectoryIndexItem>(base.itemsBySlug);
  for (const row of dbSummaries) {
    const canonical = resolveCanonicalDirectorySlug(row.slug);
    if (isExcludedSlug(canonical)) continue;
    const existing = base.accumulators.get(canonical);
    const acc = existing ? cloneAccumulator(existing) : createAccumulator(canonical);
    recordAliasIfDifferent(acc, row.slug);
    applyDbSummary(acc, row);
    const { item } = finalizeBaseItem(acc);
    mergedBySlug.set(canonical, item);
  }

  const providers = sortProviders([...mergedBySlug.values()]);
  const { facets, stats } = buildFacetsAndStats(providers, base.worldBankPeriod);
  return { providers, facets, stats };
}

/** Loads the full recorded profile for a single provider (resolving legacy/alternate slugs). */
export async function loadDirectoryProviderBySlug(
  rawSlug: string,
): Promise<{ record: DirectoryDetailRecord; canonicalSlug: string } | null> {
  const canonicalSlug = resolveCanonicalDirectorySlug(rawSlug);
  if (isExcludedSlug(canonicalSlug)) return null;

  const base = getStaticIndex();
  const baseAcc = base.accumulators.get(canonicalSlug);
  const aliasList = baseAcc ? [...baseAcc.aliases] : (ALIASES_BY_CANONICAL.get(canonicalSlug) ?? []);
  const dbDetail = await safeLoadDbProvider(canonicalSlug, aliasList);

  if (!baseAcc && !dbDetail) return null;

  const acc = baseAcc ? cloneAccumulator(baseAcc) : createAccumulator(canonicalSlug);

  const dbProducts: DirectoryDbProduct[] = [];
  const dbFees: DirectoryDbFee[] = [];
  const dbLimits: DirectoryDbLimit[] = [];
  const dbRequirements: DirectoryDbRequirement[] = [];

  if (dbDetail) {
    const { provider } = dbDetail;
    acc.hasDbProfile = true;
    acc.contributingRegistries.add("Capability Graph DB");
    addName(acc, provider.name, 1);
    addCategory(acc, provider.category);
    if (provider.description && !isPlaceholder(provider.description)) {
      acc.dbDescription = provider.description;
    }
    addWebsite(acc, provider.websiteUrl, 1);
    if (provider.docsUrl) acc.docsUrl = provider.docsUrl;
    if (provider.statusPageUrl) acc.statusPageUrl = provider.statusPageUrl;
    if (provider.headquartersCountry) {
      acc.headquartersCountry = provider.headquartersCountry.toUpperCase();
      addCountry(acc, provider.headquartersCountry);
    }
    if (provider.licensingSummary && !isPlaceholder(provider.licensingSummary)) {
      acc.licensingSummary = provider.licensingSummary;
    }
    if (provider.hasApi) acc.hasApi = true;
    if (provider.hasSandbox) acc.hasSandbox = true;
    if (provider.hasWebhooks) acc.hasWebhooks = true;
    for (const sdk of provider.sdkLanguages ?? []) acc.sdkLanguages.add(sdk);
    if (provider.advertisedSettlement && !isPlaceholder(provider.advertisedSettlement)) {
      acc.advertisedSettlement = provider.advertisedSettlement;
    }
    if (typeof provider.onboardingDays === "number" && Number.isFinite(provider.onboardingDays)) {
      acc.onboardingDays = provider.onboardingDays;
    }
    acc.lastVerifiedAt = maxDate(acc.lastVerifiedAt, normalizeIsoDate(provider.lastVerifiedAt));

    for (const prod of dbDetail.products) {
      acc.products.add(prod.product);
      dbProducts.push({
        code: prod.product,
        name: prod.name,
        description: prod.description && !isPlaceholder(prod.description) ? prod.description : null,
        availability: prod.availability ?? null,
      });
    }

    for (const { capability, evidence } of dbDetail.facets) {
      if (capability.availability === "supported" || capability.availability === "partial") {
        addCountry(acc, capability.sourceCountry);
        addCountry(acc, capability.destinationCountry);
        addCountry(acc, capability.entityCountry);
        addCurrencyOrAsset(acc, capability.sourceCurrency);
        addCurrencyOrAsset(acc, capability.destinationCurrency);
        addAsset(acc, capability.sourceAsset);
        addBlockchain(acc, capability.sourceNetwork);
        addRail(acc, capability.sourceNamedRail);
        addRail(acc, capability.paymentMethod);
        if (capability.customerType) acc.customerTypes.add(capability.customerType);
      }
      if (
        capability.destinationCountry ||
        capability.destinationCurrency ||
        capability.sourceCurrency ||
        capability.sourceAsset
      ) {
        acc.routes.push({
          source: "database",
          fromCurrency: capability.sourceCurrency ?? null,
          toCurrency: capability.destinationCurrency ?? null,
          originCountry: capability.sourceCountry ?? capability.entityCountry ?? null,
          destinationCountry: capability.destinationCountry ?? null,
          product: capability.product ?? null,
          rail: capability.sourceNamedRail ?? capability.paymentMethod ?? null,
          network: capability.sourceNetwork ? normalizeBlockchain(capability.sourceNetwork) : null,
          asset: capability.sourceAsset ?? null,
          profiles: capability.customerType ? [capability.customerType] : [],
          settlement: null,
          limits: null,
          availability: capability.availability ?? null,
          note: capability.note && !isPlaceholder(capability.note) ? capability.note : null,
          sourceUrl: evidence?.sourceUrl ?? null,
        });
      }
      if (evidence?.sourceUrl) {
        addSourceLink(acc, {
          label: evidence.sourceTitle || "Capability evidence",
          url: evidence.sourceUrl,
          kind: "evidence",
          observedAt: normalizeIsoDate(evidence.lastVerifiedAt),
        });
      }
      acc.lastVerifiedAt = maxDate(acc.lastVerifiedAt, normalizeIsoDate(capability.lastVerifiedAt));
    }

    for (const { endpoint, namedRailName, evidence } of dbDetail.receivingEndpoints) {
      if (endpoint.availability === "supported" || endpoint.availability === "partial") {
        addCountry(acc, endpoint.countryCode);
        addCurrencyOrAsset(acc, endpoint.destinationCurrency);
        addAsset(acc, endpoint.incomingAsset);
        addBlockchain(acc, endpoint.incomingNetwork);
        addRail(acc, endpoint.namedRail ?? namedRailName ?? endpoint.paymentMethod);
        if (endpoint.customerType) acc.customerTypes.add(endpoint.customerType);
      }
      acc.routes.push({
        source: "receiving_endpoint",
        fromCurrency: null,
        toCurrency: endpoint.destinationCurrency ?? null,
        originCountry: null,
        destinationCountry: endpoint.countryCode ?? null,
        product: endpoint.endpointType ?? null,
        rail: namedRailName ?? endpoint.namedRail ?? endpoint.paymentMethod ?? null,
        network: endpoint.incomingNetwork ? normalizeBlockchain(endpoint.incomingNetwork) : null,
        asset: endpoint.incomingAsset ?? null,
        profiles: endpoint.customerType ? [endpoint.customerType] : [],
        settlement: endpoint.settlementEstimate ?? null,
        limits: null,
        availability: endpoint.availability ?? null,
        note: endpoint.note && !isPlaceholder(endpoint.note) ? endpoint.note : null,
        sourceUrl: evidence?.sourceUrl ?? null,
      });
      if (evidence?.sourceUrl) {
        addSourceLink(acc, {
          label: evidence.sourceTitle || "Receiving endpoint evidence",
          url: evidence.sourceUrl,
          kind: "evidence",
          observedAt: normalizeIsoDate(evidence.lastVerifiedAt),
        });
      }
    }

    for (const fee of dbDetail.fees) {
      dbFees.push({
        product: fee.product ?? null,
        destinationCurrency: fee.destinationCurrency ?? null,
        percentBps: fee.percentBps ?? null,
        fixedAmount: fee.fixedAmount !== null && fee.fixedAmount !== undefined ? String(fee.fixedAmount) : null,
        fixedCurrency: fee.fixedCurrency ?? null,
        fxSpreadBps: fee.fxSpreadBps ?? null,
        summary: fee.summary && !isPlaceholder(fee.summary) ? fee.summary : null,
        lastVerifiedAt: normalizeIsoDate(fee.lastVerifiedAt),
      });
    }

    for (const lim of dbDetail.limits) {
      dbLimits.push({
        product: lim.product ?? null,
        customerType: lim.customerType ?? null,
        currency: lim.currency ?? null,
        minAmount: lim.minAmount !== null && lim.minAmount !== undefined ? String(lim.minAmount) : null,
        maxAmount: lim.maxAmount !== null && lim.maxAmount !== undefined ? String(lim.maxAmount) : null,
        dailyMax: lim.dailyMax !== null && lim.dailyMax !== undefined ? String(lim.dailyMax) : null,
        monthlyMax: lim.monthlyMax !== null && lim.monthlyMax !== undefined ? String(lim.monthlyMax) : null,
        summary: lim.summary && !isPlaceholder(lim.summary) ? lim.summary : null,
      });
    }

    for (const req of dbDetail.requirements) {
      dbRequirements.push({
        label: req.label,
        mandatory: Boolean(req.mandatory),
        entityCountry: req.entityCountry ?? null,
        customerType: req.customerType ?? null,
      });
    }

    for (const doc of dbDetail.sources) {
      const kind: DirectorySourceLink["kind"] =
        doc.sourceType === "pricing"
          ? "pricing"
          : doc.sourceType === "official_docs" || doc.sourceType === "api"
            ? "docs"
            : doc.sourceType === "status_page"
              ? "status"
              : "evidence";
      addSourceLink(acc, {
        label: doc.title || "Monitored source document",
        url: doc.url,
        kind,
        observedAt: normalizeIsoDate(doc.lastCheckedAt),
      });
    }
  }

  const { item, converterDefaults } = finalizeBaseItem(acc);

  // If DB had a fee summary and converterDefaults lacked a recordedFeeHint, use it
  if (!converterDefaults.recordedFeeHint && dbFees[0]?.summary) {
    converterDefaults.recordedFeeHint = firstSentence(dbFees[0].summary, 130);
  }

  // Deduplicate overview paragraphs (strictly non-placeholder, recorded facts)
  const overviewParagraphs: string[] = [];
  const seenPara = new Set<string>();
  const pushPara = (text: string | null | undefined) => {
    if (!text || isPlaceholder(text)) return;
    const clean = text.trim().replace(/\s+/g, " ");
    if (!clean) return;
    const key = clean.toLowerCase().slice(0, 80);
    if (seenPara.has(key)) return;
    seenPara.add(key);
    overviewParagraphs.push(clean);
  };
  pushPara(acc.dbDescription);
  pushPara(acc.coverageSummary);
  pushPara(acc.pricingReview?.summary);
  pushPara(acc.corridorNote);
  if (acc.receivingProduct) {
    pushPara(
      `${acc.receivingProduct.name} supports ${acc.receivingProduct.currencies.join(", ")} commercial export receipts into INR. ${acc.receivingProduct.fee}`,
    );
  }
  if (acc.worldBank) {
    const wb = acc.worldBank;
    pushPara(
      `Tracked as a ${wb.providerType} in the World Bank Remittance Prices Worldwide survey (${wb.period}) across ${wb.sampleCount} ${wb.sampleCount === 1 ? "sample" : "samples"}, ${wb.sourceCurrencies.length} source ${wb.sourceCurrencies.length === 1 ? "currency" : "currencies"}, and ${wb.receivingCountries.length} receiving ${wb.receivingCountries.length === 1 ? "country" : "countries"}.`,
    );
  }
  if (overviewParagraphs.length === 0) {
    pushPara(item.summary);
  }

  // Build crisp headline
  const headlineParts: string[] = [item.primaryCategory];
  if (item.hasLiveQuote) headlineParts.push(VERIFIED_SENDS[item.slug]?.indicativeFx ? "Live indicative FX" : "Live public quotes");
  else if (item.hasCompleteSchedule) headlineParts.push("Complete published fee schedule");
  else if (item.hasPublishedSchedule) headlineParts.push("Partial published fee schedule");
  else if (item.hasWorldBankData && acc.worldBank) headlineParts.push(`World Bank RPW ${acc.worldBank.period}`);
  if (item.scopeLabel) headlineParts.push(item.scopeLabel);
  else if (item.countryCount > 0) {
    headlineParts.push(`${item.countryCount} ${item.countryCount === 1 ? "country" : "countries"}`);
  }
  const headline = headlineParts.join(" · ");

  // Concise highlights from verified facts
  const highlights: string[] = [];
  if (acc.liveQuoteAdapters.size > 0) {
    highlights.push(`Live public pricing via ${[...acc.liveQuoteAdapters].join(", ")}.`);
  }
  if (item.hasCompleteSchedule) {
    highlights.push("Complete published fee schedule available (no omitted fee inputs on the covered product).");
  } else if (item.hasPublishedSchedule) {
    highlights.push(
      `${acc.publishedSchedules.length} partial published reference ${acc.publishedSchedules.length === 1 ? "schedule" : "schedules"} recorded with explicit missing cost items.`,
    );
  }
  if (acc.receivingProduct?.receipt) {
    highlights.push(`Remittance documentation: ${firstSentence(acc.receivingProduct.receipt, 120)}`);
  } else if (acc.publishedSchedules.some((s) => Boolean(s.receipt))) {
    const rec = acc.publishedSchedules.find((s) => Boolean(s.receipt))!.receipt!;
    highlights.push(`Remittance documentation: ${rec}`);
  }
  if (acc.kycRecords[0]?.approvalTime && acc.kycRecords[0].approvalTime !== "Not published") {
    highlights.push(`Published verification turnaround: ${acc.kycRecords[0].approvalTime.split(" — ")[0]}.`);
  }
  if (acc.complianceRecords.length > 0) {
    const regimes = [...new Set(acc.complianceRecords.map((c) => c.regime))].slice(0, 3);
    highlights.push(`Recorded regulatory regimes: ${regimes.join(", ")}.`);
  }
  if (acc.alerts.length > 0) {
    highlights.push(
      `Active regulatory alert recorded: ${acc.alerts[0]!.regime} — ${acc.alerts[0]!.title}.`,
    );
  }
  if (acc.headquartersCity && acc.headquartersCountry) {
    highlights.push(`Head office: ${acc.headquartersCity}, ${getCountryName(acc.headquartersCountry)}.`);
  }
  if (acc.hasConnectedAdapter) {
    highlights.push("Built-in Railor API connector adapter available for bring-your-own-credentials quotes.");
  }
  if (item.blockchains.length > 0) {
    highlights.push(`Recorded networks (${item.blockchains.length}): ${item.blockchains.slice(0, 6).join(", ")}${item.blockchains.length > 6 ? "…" : ""}.`);
  }

  const recordedDimensions: DirectoryDetailRecord["recordedDimensions"] = [
    {
      label: VERIFIED_SENDS[item.slug]?.indicativeFx ? "Live indicative FX" : "Live public quotes",
      recorded: item.hasLiveQuote,
      detail: item.hasLiveQuote
        ? [...acc.liveQuoteAdapters].join("; ")
        : "No unauthenticated live public quote feed recorded.",
    },
    {
      label: "Published fee schedule",
      recorded: item.hasPublishedSchedule,
      detail: item.hasCompleteSchedule
        ? `${acc.publishedSchedules.length} schedule(s), including complete fee terms.`
        : item.hasPublishedSchedule
          ? `${acc.publishedSchedules.length} partial reference schedule(s) with explicit missing inputs.`
          : "No structured fee schedule recorded in PUBLISHED_PRICING.",
    },
    {
      label: "KYC / KYB documentation",
      recorded: item.hasKycGuide,
      detail: item.hasKycGuide
        ? `${acc.kycRecords.length} first-party verification ${acc.kycRecords.length === 1 ? "guide" : "guides"} recorded.`
        : "Not yet documented from official pages.",
    },
    {
      label: "Compliance & licensing",
      recorded: item.hasComplianceRecord,
      detail: item.hasActiveAlert
        ? `${acc.alerts.length} active alert(s) and ${acc.complianceRecords.length} regime entry(s).`
        : acc.complianceRecords.length > 0
          ? `${acc.complianceRecords.length} regulatory regime entry(s) recorded.`
          : "No structured compliance rule recorded yet.",
    },
    {
      label: "Corridor & route coverage",
      recorded: acc.routes.length > 0 || item.countryCount > 0 || Boolean(item.scopeLabel),
      detail: item.scopeLabel
        ? item.scopeLabel
        : `${item.countryCount} countries · ${item.currencyCount} fiat currencies · ${acc.routes.length} explicit route rows.`,
    },
    {
      label: "Delivery & settlement timing",
      recorded: acc.delivery !== null || Boolean(acc.advertisedSettlement),
      detail: acc.delivery?.headline ?? acc.advertisedSettlement ?? "Not published in Railor’s delivery table.",
    },
    {
      label: "World Bank RPW survey",
      recorded: item.hasWorldBankData,
      detail: acc.worldBank
        ? `${acc.worldBank.sampleCount} samples (${acc.worldBank.period}) across ${acc.worldBank.receivingCountries.length} receiving countries.`
        : "Not listed in the World Bank RPW 2025 Q3 dataset.",
    },
    {
      label: "API & connector adapter",
      recorded: item.hasApi || item.hasConnectedAdapter,
      detail: item.hasConnectedAdapter
        ? "Built-in Railor connector adapter available."
        : item.hasApi
          ? `Developer API recorded${item.hasSandbox ? " (sandbox available)" : ""}.`
          : "No public developer API recorded.",
    },
  ];

  // Customer profile eligibility note
  const profileNotes: string[] = [];
  if (acc.isPersonalOnlyVenue) {
    profileNotes.push("Restricted to verified individual resident accounts (real-name local bank rules); corporate accounts are not supported in Railor’s cash-out flow.");
  }
  if (acc.receivingProduct) {
    profileNotes.push("Export-collection accounts are documented for Indian commercial service exporters (freelancers, sole proprietors, and businesses); personal family remittances are separate.");
  }
  if (item.audiences.length === 1 && item.audiences[0] === "Business") {
    profileNotes.push("Recorded exclusively for business / institutional customers (KYB required).");
  }
  if (acc.slug === "tether") {
    profileNotes.push("Direct issuer redemption requires a verified Tether account (USD 150 verification fee) and a USD 100,000 minimum.");
  }
  if (acc.slug === "circle") {
    profileNotes.push("Circle Mint is restricted to qualifying institutional distributors (not available to retail individuals).");
  }

  const licensingSummary =
    acc.licensingSummary ??
    (acc.complianceRecords.length > 0
      ? acc.complianceRecords.map((r) => `${r.regime}: ${r.title}`).slice(0, 4).join(" · ")
      : null);

  // Deduplicate & order sourceLinks cleanly
  const sourceLinks = [...acc.sourceLinks.values()].sort((a, b) => {
    const ia = SOURCE_KIND_ORDER.indexOf(a.kind);
    const ib = SOURCE_KIND_ORDER.indexOf(b.kind);
    return ia - ib || a.label.localeCompare(b.label);
  });

  // Deduplicate routes (cap at 120 to keep detail payload crisp)
  const seenRoutes = new Set<string>();
  const routes: DirectoryRouteRecord[] = [];
  for (const r of acc.routes) {
    const key = [
      r.source,
      r.fromCurrency ?? "",
      r.toCurrency ?? "",
      r.originCountry ?? "",
      r.destinationCountry ?? "",
      r.product ?? "",
      r.rail ?? "",
      r.network ?? "",
      r.asset ?? "",
    ].join("|");
    if (seenRoutes.has(key)) continue;
    seenRoutes.add(key);
    routes.push(r);
    if (routes.length >= 120) break;
  }

  const countryNames = item.countries
    .map((code) => ({ code, name: getCountryName(code) }))
    .sort((a, b) => a.name.localeCompare(b.name));

  const useCaseCards = buildUseCaseCards(acc, item.name, converterDefaults, item.useCases);
  const relatedProviders = findRelatedProviders(item, base.payload.providers, 6);

  const record: DirectoryDetailRecord = {
    ...item,
    sourceCount: sourceLinks.length,
    headline,
    overviewParagraphs: overviewParagraphs.slice(0, 4),
    highlights: highlights.slice(0, 8),
    recordedDimensions,
    docsUrl: acc.docsUrl,
    statusPageUrl: acc.statusPageUrl,
    pricingPageUrl: acc.pricingPageUrl,
    licensingSummary,
    advertisedSettlement: acc.advertisedSettlement ?? acc.delivery?.headline ?? null,
    onboardingDays: acc.onboardingDays,
    sdkLanguages: [...acc.sdkLanguages].sort(),
    liveQuoteAdapters: [...acc.liveQuoteAdapters].sort(),
    customerProfileNote: profileNotes.length > 0 ? profileNotes.join(" ") : null,
    converterDefaults,
    publishedSchedules: acc.publishedSchedules,
    receivingProduct: acc.receivingProduct,
    cryptoVenue: acc.cryptoVenue,
    pricingReview: acc.pricingReview,
    facts: acc.facts,
    delivery: acc.delivery,
    payerReceiptNote: acc.payerReceiptNote,
    routes,
    worldBank: acc.worldBank,
    kycRecords: acc.kycRecords,
    complianceRecords: acc.complianceRecords,
    alerts: acc.alerts,
    dbProducts,
    dbFees,
    dbLimits,
    dbRequirements,
    sourceLinks,
    countryNames,
    useCaseCards,
    relatedProviders,
    contributingRegistries: [...acc.contributingRegistries].sort((a, b) => a.localeCompare(b)),
  };

  return { record, canonicalSlug };
}

/** Returns summary counts across the unified real-provider directory. */
export async function getDirectoryStats(): Promise<DirectoryStats> {
  const { stats } = await loadDirectoryCatalog();
  return stats;
}
