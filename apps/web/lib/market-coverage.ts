import {
  INDIA_RECEIVING_PRODUCTS,
  PUBLISHED_PRICING,
  type PriceCheckInput,
  type ProviderInput,
} from "@railor/core";
import { PROVIDER_KYC } from "@railor/core/kyc";
import { COUNTRY_TERMS } from "@railor/core/vocab";
import { GLOBAL_COVERAGE_SPECS } from "@railor/database/global-coverage";
import corridorDiscovery from "../../../packages/core/src/public-pricing/corridor-discovery.json";
import type { CoverageRow } from "../components/marketing/coverage-explorer";
import { GATEWAYS } from "./gateways";
import { INDIA_EXCHANGES } from "./india-exchanges";
import { CURRENCY_HOME_COUNTRY, countryCurrency } from "./price-destination";
import { providerIdentity } from "./price-display";
import { GLOBAL_CASHOUT_VENUES } from "./stablecoin-cash-out";

export interface ReferenceCountry {
  code: string;
  name: string;
  region: string;
}

export interface MarketCoverageInput {
  countries: readonly ReferenceCountry[];
  providerInputs: readonly ProviderInput[];
}

export interface MarketCoverageDetail extends CoverageRow {
  payoutSlugs: string[];
  onboardingSlugs: string[];
}

/**
 * Known synthetic demo provider slugs (from `packages/database/src/seed/data.ts`),
 * excluded in addition to `provider.isDemo === true`.
 */
const KNOWN_DEMO_SLUGS = new Set([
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

/** Non-payment tax portals/software that must never count as payment coverage. */
const NON_PROVIDER_SLUGS = new Set(["koinx", "koinly", "cleartax", "incometax"]);

/** Canonical company-level aliases so a provider appearing across multiple registries is counted once. */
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
  // Country/region-suffixed gateway IDs from `gateways.ts`
  "stripe-in": "stripe",
  "stripe-us": "stripe",
  "stripe-gb": "stripe",
  "stripe-eu": "stripe",
  "stripe-ca": "stripe",
  "stripe-au": "stripe",
  "stripe-sg": "stripe",
  "stripe-ae": "stripe",
  "stripe-br": "stripe",
  "stripe-mx": "stripe",
  "paypal-in": "paypal",
  "paypal-us": "paypal",
  "square-us": "square",
  "square-ca": "square",
  "square-au": "square",
  "mollie-eu": "mollie",
  "hitpay-sg": "hitpay",
  "ziina-ae": "ziina",
  "mercado-pago-br": "mercado-pago",
  "mercado-pago-mx": "mercado-pago",
  "paymongo-ph": "paymongo",
  "xendit-ph": "xendit",
  "dodo-in": "dodo-payments",
  dodo: "dodo-payments",
  "paystack-ng": "paystack",
  "paystack-ke": "paystack",
  "paystack-gh": "paystack",
  "paystack-za": "paystack",
  "flutterwave-ng": "flutterwave",
  "flutterwave-ke": "flutterwave",
  "flutterwave-gh": "flutterwave",
  "flutterwave-za": "flutterwave",
  alipay: "alipay-cn",
  "wave-money": "wave-africa",
  "payhere-lk": "payhere",
  chapa: "chapa-et",
};

const EUROZONE_COUNTRIES = [
  "AT", "BE", "CY", "DE", "EE", "ES", "FI", "FR", "GR", "HR",
  "IE", "IT", "LT", "LU", "LV", "MT", "NL", "PT", "SI", "SK",
] as const;
const EUROZONE_SET = new Set<string>(EUROZONE_COUNTRIES);
const XOF_COUNTRIES = ["SN", "CI"] as const;
const MULTI_COUNTRY_CURRENCIES = new Set(["EUR", "USD", "XOF", "XAF"]);

const DEFAULT_CURRENCY_BY_COUNTRY = new Map(
  COUNTRY_TERMS.map((entry) => [entry.code.toUpperCase(), entry.defaultCurrency.toUpperCase()]),
);

const SENTINEL_COUNTRY = "XX";
const SENTINEL_CURRENCY = "ZZZ";

/** Normalizes any raw provider slug/ID to its canonical company identity (or "" if excluded). */
export function canonicalCoverageSlug(rawSlug: string): string {
  const cleaned = providerIdentity(rawSlug.trim())
    .replace(/[^a-z0-9-]+/g, "-")
    .replace(/^-+|-+$/g, "");
  if (!cleaned) return "";
  const canonical = CANONICAL_ALIASES[cleaned] ?? cleaned;
  if (KNOWN_DEMO_SLUGS.has(canonical) || NON_PROVIDER_SLUGS.has(canonical)) return "";
  return canonical;
}

function defaultCurrencyFor(countryCode: string): string | null {
  const code = countryCode.toUpperCase();
  return DEFAULT_CURRENCY_BY_COUNTRY.get(code) ?? countryCurrency(code);
}

/**
 * Strictly maps a currency code to the country codes served by domestic local rails for that
 * currency. Note: USD maps ONLY to "US" (not dollarized economies like EC/SV/PA/ZW), so
 * US ACH / USD-bank rails are never falsely attributed to other countries unless explicitly
 * mapped by ISO country code.
 */
function strictCountriesForCurrency(currency: string): readonly string[] {
  const ccy = currency.toUpperCase();
  if (ccy === "EUR") return EUROZONE_COUNTRIES;
  if (ccy === "USD") return ["US"];
  if (ccy === "XOF") return XOF_COUNTRIES;
  if (ccy === "XAF") return ["CM"];
  const home = CURRENCY_HOME_COUNTRY[ccy];
  return home ? [home] : [];
}

/* -------------------------------------------------------------------------- */
/* Code-backed live public quote adapter coverage                             */
/*                                                                            */
/* Mirrored verbatim from the live-verified origin/destination tables in      */
/* `packages/core/src/public-pricing/retail-calculators.ts` and               */
/* `packages/core/src/public-pricing/us-bank-remittances.ts`.                 */
/* -------------------------------------------------------------------------- */

interface LiveAdapterSpec {
  slug: string;
  origins?: readonly string[];
  destinationCountries?: readonly string[];
  destinationCurrencies?: readonly string[];
}

const LIVE_ADAPTER_COVERAGE: readonly LiveAdapterSpec[] = [
  {
    slug: "sendwave",
    origins: ["US", "GB", "CA", "FR", "IT", "ES", "IE", "PT", "BE", "DE", "NL"],
    destinationCountries: [
      "GH", "KE", "NG", "PH", "UG", "TZ", "BD", "LK", "SN", "IN", "PK", "MX", "BR", "CO",
      "VN", "ID", "CI", "RW", "MA", "PE", "EG", "TH", "ET", "NP", "ZA", "CM", "DO", "GT",
      "HN", "JM", "MW", "ZM", "TN", "AM", "UZ",
    ],
  },
  {
    slug: "lemfi",
    origins: ["US", "GB", "CA", "DE", "FR", "IE", "ES", "IT", "NL"],
    destinationCountries: [
      "KE", "GH", "NG", "NP", "PK", "BD", "PH", "BR", "UG", "EG", "SN", "CI", "CM", "TZ",
      "ET", "RW", "VN",
    ],
  },
  {
    slug: "careem-pay",
    origins: ["AE"],
    destinationCountries: [
      "GB", "IN", "PK", "PH", "SA", "BD", "TR", "LB", "EG", "JO", "CA",
      ...EUROZONE_COUNTRIES,
    ],
  },
  {
    slug: "instarem",
    origins: [
      "US", "GB", "AU", "SG", "CA", "MY", "HK", "IN",
      ...EUROZONE_COUNTRIES.filter((c) => c !== "HR"),
      "PL", "SE", "NO", "DK", "CZ", "HU", "RO",
    ],
    destinationCurrencies: [
      "INR", "PHP", "EUR", "GBP", "USD", "AUD", "SGD", "CAD", "MYR", "HKD", "MXN", "BRL",
      "BDT", "PKR", "LKR", "NPR", "VND", "IDR", "THB", "CNY", "JPY", "KRW", "NZD", "CHF", "PLN", "ZAR",
      "NGN", "KES", "GHS", "UGX", "COP", "PEN", "CLP", "ARS", "AED", "SAR", "TRY", "DOP", "GTQ",
    ],
  },
  {
    slug: "ria",
    origins: [
      "US", "GB", "AU", "CA", "NZ", "CH", "MY", "SG",
      "DE", "FR", "ES", "IT", "NL", "BE", "IE", "PT", "AT", "FI", "SE", "NO", "DK", "PL",
    ],
    destinationCountries: [
      "IN", "MX", "PH", "CO", "NG", "PK", "BD", "NP", "LK",
      "BR", "PE", "CL", "AR", "DO", "GT", "HN", "JM",
      "VN", "ID", "TH", "MY", "CN",
      "KE", "GH", "UG", "TZ", "RW", "SN", "CI", "CM", "ET", "ZA", "ZM",
      "EG", "MA", "JO", "TR", "AE", "SA",
      "GB", "DE", "FR", "ES", "IT", "NL", "IE", "PT",
      "PL", "RO", "CZ", "HU", "UA", "GE",
      "AU", "CA", "US", "SG", "JP", "KR",
    ],
  },
  {
    slug: "western-union",
    origins: [
      "US", "GB", "CA", "AU", "NZ", "SG", "HK", "JP", "IN", "MY",
      "AE", "SA", "QA", "KW", "BH", "OM", "CH", "MX",
      ...EUROZONE_COUNTRIES, "SE", "NO", "DK", "PL",
      "AR", "BR", "CL", "PE", "PA", "ID", "PH", "IS", "CZ", "HU", "RO",
    ],
    destinationCountries: [
      "IN", "MX", "PH", "CO", "NG", "PK", "BD", "NP", "LK",
      "BR", "PE", "CL", "AR", "DO", "GT", "HN", "JM", "UY",
      "VN", "ID", "TH", "MY", "CN", "KH", "KZ",
      "KE", "GH", "UG", "TZ", "RW", "SN", "CI", "CM", "ET", "ZA", "ZM", "MW",
      "EG", "MA", "TN", "JO", "TR",
      "GB", ...EUROZONE_COUNTRIES,
      "PL", "RO", "CZ", "HU", "UA", "GE",
      "AU", "CA", "US", "SG", "JP", "KR", "AE", "SA",
      "AL", "AZ", "BH", "BO", "BW", "CR", "IL", "IS",
      "KW", "MU", "MZ", "OM", "PY", "QA",
      "EC", "PA", "SV", "ZW",
      "CH", "DK", "NO", "SE",
    ],
  },
  {
    slug: "transfergo",
    origins: [
      "GB", ...EUROZONE_COUNTRIES,
      "PL", "NO", "SE", "DK", "CH", "RO", "HU", "CZ", "BG", "TR", "IS",
    ],
    destinationCountries: [
      ...EUROZONE_COUNTRIES.filter((c) => c !== "LU" && c !== "MT"),
      "GB", "PL", "RO", "HU", "CZ", "BG", "TR", "UA", "GE",
      "IN", "PK", "BD", "PH", "NP", "LK",
      "NG", "GH", "KE", "UG", "ZA", "MA", "EG", "CM", "SN",
      "MX", "BR", "CO", "PE", "CL",
      "AU", "NZ", "CA", "US", "SG", "MY", "TH", "VN", "ID", "CN", "AE",
      "CH", "SE", "NO", "DK",
      "JP", "KR", "HK", "SA", "QA", "IL", "TW",
      "KZ", "UZ", "AM", "AZ", "AL", "DO", "EC", "UY", "PY",
      "BO", "BW", "CI", "CR", "ET", "HN", "JM", "KH", "MU", "MW", "MZ", "RW", "TN", "ZM",
    ],
  },
  {
    slug: "nala",
    origins: ["US", "GB", ...EUROZONE_COUNTRIES],
    // First-party NALA corridors in Africa & South Asia (verified live feed)
    destinationCountries: ["KE", "TZ", "UG", "RW", "GH", "NG", "SN", "CI", "CM", "ZA", "IN", "PK", "BD", "PH"],
  },
  {
    slug: "atlantic-money",
    origins: ["GB", ...EUROZONE_COUNTRIES],
    destinationCurrencies: ["AUD", "CAD", "CZK", "DKK", "EUR", "GBP", "INR", "NOK", "PLN", "SEK", "USD"],
  },
  {
    slug: "flutterwave",
    origins: ["GB", "US", ...EUROZONE_COUNTRIES],
    destinationCountries: [
      "NG", "KE", "GH", "ZA", "EG", "RW", "CM", "CI", "SN", "MW",
      "GB", "US", ...EUROZONE_COUNTRIES,
    ],
  },
  {
    slug: "singx",
    origins: ["SG", "AU", "HK"],
    destinationCurrencies: [
      "INR", "PKR", "BDT", "LKR", "NPR", "PHP", "MYR", "IDR", "VND", "THB", "CNY", "KRW", "JPY", "TWD",
      "USD", "GBP", "EUR", "AUD", "SGD", "HKD", "CAD", "NZD", "CHF", "DKK", "NOK", "SEK", "PLN",
      "AED", "SAR", "BHD", "OMR", "QAR", "NGN", "KES", "GHS", "ZAR", "RWF", "UGX", "TZS", "ETB", "EGP",
      "MXN", "BRL", "COP", "PEN", "TRY", "ILS",
    ],
  },
  {
    slug: "pandaremit",
    origins: ["US", "GB", "AU", "SG", "HK", "CA", "JP", "NZ", "AE", ...EUROZONE_COUNTRIES],
    destinationCurrencies: [
      "CNY", "INR", "PKR", "PHP", "BDT", "NPR", "LKR", "VND", "IDR", "THB", "MYR", "KRW",
      "GHS", "MXN", "BRL", "USD", "GBP", "EUR", "AUD", "CAD", "SGD", "HKD", "JPY",
      "AED", "NZD", "TRY", "EGP", "COP", "PEN", "TWD", "DOP", "GTQ", "MAD", "UYU",
    ],
  },
  {
    slug: "koronapay",
    origins: [
      "GB", "DE", "FR", "ES", "IT", "NL", "AT", "BE", "FI", "IE", "PT", "GR", "CY", "LT", "LV", "EE", "SK", "SI",
      "PL", "CZ", "SE", "NO", "DK",
    ],
    destinationCountries: ["TR", "GE", "AZ", "KZ", "AM", "PH", "VN", "MY", "PL", "CY", "CZ", "IL"],
  },
  {
    slug: "paysend",
    origins: [
      "US", "GB", "CA", "AU", "NZ", "CH", ...EUROZONE_COUNTRIES,
      "PL", "SE", "NO", "DK", "CZ", "HU", "RO", "BG", "TR", "KZ",
    ],
    destinationCountries: [
      "US", "GB", "CA", "AU", "NZ", "CH", "SG", "HK", "JP", "KR",
      "AE", "SA", "QA", "KW", "BH", "OM", "JO", "IL", "TR",
      ...EUROZONE_COUNTRIES,
      "PL", "SE", "NO", "DK", "CZ", "HU", "RO", "UA", "GE",
      "KZ", "UZ", "AM", "AZ",
      "IN", "PK", "BD", "NP", "LK", "PH", "VN", "ID", "TH", "MY", "CN", "TW",
      "MX", "BR", "CO", "PE", "CL", "AR", "DO", "GT",
      "NG", "KE", "GH", "ZA", "EG", "MA",
      "DZ", "BW", "CD", "MW", "MZ", "ET", "ZM", "TN",
      "CI", "SN", "CM", "TZ", "UG", "RW",
      "AL", "RS", "KH", "JM", "BO", "PY", "UY", "CR", "HN", "PA",
    ],
  },
  {
    slug: "moneymatch",
    origins: ["MY"],
    destinationCurrencies: [
      "USD", "AED", "JPY", "SGD", "GBP", "EUR", "AUD", "NZD", "CAD", "CHF", "HKD",
      "INR", "PHP", "IDR", "THB", "VND", "CNY", "KRW", "PKR", "BDT", "NPR", "LKR",
      "SAR", "QAR", "KWD", "BHD", "OMR", "ZAR", "TRY", "PLN", "SEK", "NOK", "DKK", "TWD",
      "BGN", "CZK", "GHS", "HUF", "KES", "KHR", "UGX", "UZS",
    ],
  },
  {
    slug: "smiles-remit",
    origins: ["JP"],
    destinationCountries: ["PH", "US", "NP", "VN", "ID", "IN", "BD"],
  },
  {
    slug: "dcom",
    origins: ["JP"],
    destinationCurrencies: [
      "VND", "IDR", "PHP", "LKR", "PKR", "INR", "BDT", "THB", "KHR", "MYR",
      "SGD", "AUD", "BRL", "NPR", "KRW", "USD", "EUR", "NZD",
    ],
  },
  {
    slug: "pangea",
    origins: ["US"],
    destinationCountries: [
      "MX", "PH", "CO", "DO", "GT", "HN", "BD", "FR", "DE", "IT",
      "GH", "ID", "IN", "KE", "MY", "NP", "SG", "TH", "UG", "VN", "CI", "SN",
    ],
  },
  {
    slug: "felix-pago",
    origins: ["US"],
    destinationCountries: ["MX", "CO", "HN", "DO", "GT", "BR", "PE", "CR"],
  },
  {
    slug: "orbitremit",
    origins: ["AU", "NZ"],
    destinationCurrencies: [
      "AUD", "BDT", "CAD", "CHF", "CNY", "DKK", "EUR", "GBP", "HKD", "IDR", "INR", "JPY", "KRW",
      "LKR", "MYR", "NOK", "NPR", "NZD", "PHP", "PKR", "PLN", "SEK", "SGD", "THB", "USD", "VND", "ZAR",
    ],
  },
  {
    slug: "profee",
    origins: [
      ...EUROZONE_COUNTRIES,
      "GB", "CH", "PL", "CZ", "DK", "HU", "IS", "NO", "RO", "SE",
    ],
    destinationCurrencies: [
      "ALL", "AMD", "AZN", "BDT", "BRL", "CHF", "CLP", "COP", "CRC", "CZK", "DKK", "EGP", "GBP", "GEL", "GHS",
      "GTQ", "HUF", "IDR", "ILS", "INR", "ISK", "JOD", "KES", "KZT", "LKR", "MAD", "MXN", "MYR", "NGN", "NOK",
      "NPR", "PEN", "PHP", "PKR", "PLN", "RON", "RSD", "SEK", "THB", "TND", "TRY", "UAH", "USD", "UYU", "UZS", "VND",
      "AED", "ARS", "AUD", "BHD", "BWP", "CAD", "CNY", "HKD", "KHR", "KRW", "KWD", "MUR",
      "NZD", "OMR", "QAR", "RWF", "SAR", "SGD", "TZS", "UGX", "XAF", "XOF", "ZAR", "ZMW",
    ],
  },
  {
    slug: "remitly",
    origins: [
      "US", "GB", "CA", "AU", "NZ", "AE", "SG", "JP", "CH",
      "DE", "FR", "ES", "IT", "NL", "IE", "BE", "PT", "AT", "FI",
      "SE", "NO", "DK", "PL",
    ],
    destinationCountries: [
      "IN", "PH", "MX", "PK", "BD", "NP", "LK",
      "KE", "GH", "NG", "UG", "TZ", "SN", "CI", "ZA", "MA", "RW", "CM",
      "VN", "ID", "TH", "MY", "SG", "CN",
      "BR", "CO", "PE", "CL", "AR", "GT", "HN", "JM", "DO",
      ...EUROZONE_COUNTRIES, "PL", "RO", "TR", "GB", "AU", "CA", "US", "EG",
      "AE", "JP", "KR", "NZ", "SA", "QA", "BH", "JO", "IL", "SE", "DK", "CZ", "HU",
      "DZ", "BW", "ET", "MW", "ZM", "MU", "TN",
      "BO", "PY", "UY", "CR", "AL", "RS", "GE", "UA", "UZ",
      "KW", "OM", "KH", "HK", "NO", "EC", "SV", "PA", "ZW",
    ],
  },
  {
    slug: "xoom",
    origins: [
      "US", "GB", "CA",
      "DE", "FR", "ES", "IT", "NL", "IE", "BE", "PT", "AT", "FI",
    ],
    destinationCountries: [
      "IN", "PK", "NG", "PH", "MX", "BD", "NP", "LK",
      "KE", "GH", "UG", "TZ", "RW", "CM", "ZA", "EG", "MA",
      "BR", "CO", "PE", "CL", "DO", "GT", "HN", "JM",
      "VN", "ID", "TH", "MY", "SG", "CN", "JP", "KR",
      "GB", ...EUROZONE_COUNTRIES, "PL", "AU", "CA",
      "AE", "NZ", "CH", "HK", "SE", "NO", "DK", "CZ", "HU", "RO", "TR", "QA", "IL",
      "DZ", "ET", "MW", "MZ", "MU", "SN", "TN", "ZM",
      "AR", "BO", "CR", "EC", "PY", "SV", "UY",
      "AM", "AZ", "GE", "IS", "KZ", "UA", "UZ",
      "BH", "JO", "OM", "KH",
    ],
  },
  {
    slug: "world-remit",
    origins: [
      "US", "GB", "CA", "AU", "NZ", "SG", "CH",
      "DE", "FR", "ES", "IT", "NL", "IE", "BE", "PT", "AT", "FI", "SE", "NO", "DK",
    ],
    destinationCountries: [
      "IN", "PH", "PK", "BD", "NP", "LK",
      "NG", "GH", "KE", "UG", "TZ", "RW", "ZA", "EG", "MA",
      "CM", "SN", "CI", "ET",
      "MX", "CO", "BR", "PE", "CL", "DO", "GT", "HN", "JM",
      "VN", "ID", "MY", "TH", "SG",
      "DE", "FR", "ES", "IT", "NL", "IE", "PT", "GB", "US", "CA", "AU", "NZ", "AE",
    ],
  },
  {
    slug: "ofx",
    origins: [
      "US", "GB", "AU", "CA", "NZ", "SG", "HK",
      "DE", "FR", "IE", "NL", "ES", "IT", "AT", "BE", "PT", "FI",
      "CH", "AE", "JP", "SE", "NO", "DK", "PL", "CZ", "HU",
      "ZA", "MY", "TH", "MX", "BR", "IL", "TR", "BH", "OM", "KR",
      "IN", "CN", "VN", "ID", "PH", "EG", "MA", "PE", "PK",
    ],
    destinationCurrencies: [
      "USD", "EUR", "GBP", "INR", "AUD", "CAD", "NZD", "SGD", "HKD", "JPY", "CHF",
      "PHP", "MXN", "BRL", "ZAR", "AED", "THB", "PLN", "NOK", "SEK", "DKK", "ILS",
      "PKR", "LKR", "VND", "IDR", "MYR", "CNY", "KRW", "EGP", "TRY", "PEN",
      "BHD", "OMR", "CZK", "HUF", "MAD", "XOF",
    ],
  },
  {
    slug: "aspora",
    origins: ["US", "GB", "AE", "DE", "IE", "IT"],
    destinationCountries: ["IN"],
  },
  {
    slug: "walutomat",
    origins: [
      "PL", ...EUROZONE_COUNTRIES, "SE", "DK", "NO", "CZ", "HU", "RO", "BG", "CH", "GB",
    ],
    destinationCurrencies: ["PLN", "EUR", "GBP", "USD", "CHF"],
  },
  {
    slug: "internetowykantor",
    origins: [
      "PL", ...EUROZONE_COUNTRIES, "SE", "DK", "NO", "CZ", "HU", "RO", "BG", "CH", "GB",
    ],
    destinationCurrencies: ["PLN", "EUR"],
  },
  {
    slug: "bitso",
    origins: ["MX", "BR", "AR", "CO"],
    destinationCountries: ["MX", "BR", "AR", "CO", "US"],
  },
  {
    slug: "rextie",
    origins: ["PE"],
    destinationCountries: ["PE", "US"],
  },
  {
    slug: "kambista",
    origins: ["PE"],
    destinationCountries: ["PE", "US"],
  },
  {
    slug: "bookmyforex",
    origins: ["IN"],
    destinationCurrencies: ["USD", "EUR", "GBP", "CAD", "AUD", "SGD", "AED", "NZD", "CHF", "JPY"],
  },
];

/* -------------------------------------------------------------------------- */
/* Differential probing of PUBLISHED_PRICING schedules                        */
/* -------------------------------------------------------------------------- */

const PROBE_ORIGINS: ReadonlyArray<{ country: string; currency: string }> = [
  { country: "US", currency: "USD" },
  { country: "GB", currency: "GBP" },
  { country: "DE", currency: "EUR" },
  { country: "AE", currency: "AED" },
  { country: "SA", currency: "SAR" },
  { country: "QA", currency: "QAR" },
  { country: "BH", currency: "BHD" },
  { country: "KW", currency: "KWD" },
  { country: "SG", currency: "SGD" },
  { country: "AU", currency: "AUD" },
  { country: "CA", currency: "CAD" },
  { country: "IN", currency: "INR" },
  { country: "CH", currency: "CHF" },
  { country: "JP", currency: "JPY" },
  { country: "KR", currency: "KRW" },
  { country: "MY", currency: "MYR" },
];

const PROBE_PROFILES: ReadonlyArray<{
  profile: "personal" | "business";
  purpose: "personal" | "services";
  receiveMethod: "local_bank" | "transfer_service";
}> = [
  { profile: "personal", purpose: "personal", receiveMethod: "transfer_service" },
  { profile: "business", purpose: "services", receiveMethod: "local_bank" },
];

function buildStaticRegistryMaps(): {
  payoutByCountry: Map<string, Set<string>>;
  onboardingByCountry: Map<string, Set<string>>;
} {
  const payoutByCountry = new Map<string, Set<string>>();
  const onboardingByCountry = new Map<string, Set<string>>();

  const addPayout = (country: string, rawSlug: string) => {
    const slug = canonicalCoverageSlug(rawSlug);
    const code = country.toUpperCase();
    if (!slug || !code) return;
    let set = payoutByCountry.get(code);
    if (!set) {
      set = new Set();
      payoutByCountry.set(code, set);
    }
    set.add(slug);
  };

  const addOnboarding = (country: string, rawSlug: string) => {
    const slug = canonicalCoverageSlug(rawSlug);
    const code = country.toUpperCase();
    if (!slug || !code) return;
    let set = onboardingByCountry.get(code);
    if (!set) {
      set = new Set();
      onboardingByCountry.set(code, set);
    }
    set.add(slug);
  };

  // 1. Explicit country-specific KYC onboarding guides (`PROVIDER_KYC`).
  //    Generic fallback entries (without `countries`) are NEVER counted.
  for (const [slug, entries] of Object.entries(PROVIDER_KYC)) {
    for (const entry of entries) {
      if (!entry.countries || entry.countries.length === 0) continue;
      for (const country of entry.countries) {
        addOnboarding(country, slug);
      }
    }
  }

  // 2. Verified first-party directional routes in `corridor-discovery.json`.
  for (const provider of corridorDiscovery.providers) {
    for (const route of provider.routes) {
      if (route.destination) addPayout(route.destination, provider.slug);
      if (route.origin) addOnboarding(route.origin, provider.slug);
    }
  }

  // 3. Code-backed live public quote adapters (`retail-calculators.ts` & `us-bank-remittances.ts`).
  for (const adapter of LIVE_ADAPTER_COVERAGE) {
    for (const origin of adapter.origins ?? []) {
      addOnboarding(origin, adapter.slug);
    }
    for (const destCountry of adapter.destinationCountries ?? []) {
      addPayout(destCountry, adapter.slug);
    }
    for (const destCcy of adapter.destinationCurrencies ?? []) {
      for (const country of strictCountriesForCurrency(destCcy)) {
        addPayout(country, adapter.slug);
      }
    }
  }

  // 4. Verified global stablecoin cash-out orderbooks (`GLOBAL_CASHOUT_VENUES`) & Indian exchanges.
  for (const venue of GLOBAL_CASHOUT_VENUES) {
    for (const currency of venue.currencies) {
      for (const country of strictCountriesForCurrency(currency)) {
        addPayout(country, venue.slug);
      }
    }
  }
  for (const exchange of INDIA_EXCHANGES) {
    addPayout("IN", exchange.slug);
  }

  // 5. Verified India commercial export-collection receiving products.
  for (const product of INDIA_RECEIVING_PRODUCTS) {
    addPayout("IN", product.slug);
    addOnboarding("IN", product.slug);
  }

  // 6. Verified payment gateways (`GATEWAYS`).
  //    Only explicit country markets (or explicit `sellers` entries, never wildcard `"GLOBAL"`).
  for (const gateway of GATEWAYS) {
    const markets: string[] = [];
    const pushMarket = (market: string) => {
      if (market === "GLOBAL") return;
      if (market === "EU") {
        markets.push(...EUROZONE_COUNTRIES);
      } else {
        markets.push(market);
      }
    };
    if (gateway.market === "GLOBAL") {
      for (const seller of gateway.sellers ?? []) {
        pushMarket(seller);
      }
    } else {
      pushMarket(gateway.market);
    }
    const strippedId = gateway.market !== "GLOBAL"
      ? gateway.id.replace(new RegExp(`-${gateway.market.toLowerCase()}$`), "")
      : gateway.id;
    for (const country of markets) {
      addPayout(country, strippedId);
      addOnboarding(country, strippedId);
    }
  }

  // 7. Differential probing of `PUBLISHED_PRICING` schedules across all reference countries.
  //    A schedule only counts for a country when it explicitly accepts that country/currency
  //    AND rejects a sentinel unknown country/currency — preventing wildcard outbound banks
  //    or India-only receive schedules from leaking into unrelated markets.
  for (const term of COUNTRY_TERMS) {
    const code = term.code.toUpperCase();
    const ccy = term.defaultCurrency.toUpperCase();
    const isUniqueNationalCcy = !MULTI_COUNTRY_CURRENCIES.has(ccy) && CURRENCY_HOME_COUNTRY[ccy] === code;
    const isStrictUsdNonUs = ccy === "USD" && code !== "US";
    const foreignOrigin = ccy === "USD" ? { country: "DE", currency: "EUR" } : { country: "US", currency: "USD" };

    for (const schedule of PUBLISHED_PRICING) {
      // --- 7a. Payout into `code` ---
      let coversPayout = false;

      // Receive-side probe into `code` (catches local receiving accounts, banks, wallets, e.g. Skydo/DashX in IN, Kaspi in KZ, Priyo Pay in BD).
      for (const origin of PROBE_ORIGINS) {
        if (origin.currency === ccy || origin.country === code) continue;
        for (const variant of PROBE_PROFILES) {
          const probe: PriceCheckInput = {
            sourceCurrency: origin.currency,
            destinationCurrency: ccy,
            destinationCountry: code,
            amount: 500,
            context: {
              profile: variant.profile,
              purpose: variant.purpose,
              direction: "receive",
              country: code,
              paymentMethod: variant.receiveMethod,
            },
          };
          if (schedule.appliesTo(probe) !== null) continue;

          // Reject wildcards that accept any unknown currency/country.
          const sentinelProbe: PriceCheckInput = {
            ...probe,
            destinationCurrency: SENTINEL_CURRENCY,
            destinationCountry: SENTINEL_COUNTRY,
            context: { ...probe.context!, country: SENTINEL_COUNTRY },
          };
          if (schedule.appliesTo(sentinelProbe) === null) continue;

          // For non-US dollarized markets (EC, SV, PA, ZW), require explicit country allowlisting,
          // not merely accepting `destinationCurrency === "USD"`.
          if (isStrictUsdNonUs) {
            const sameCcyOtherCountry: PriceCheckInput = {
              ...probe,
              destinationCountry: SENTINEL_COUNTRY,
              context: { ...probe.context!, country: SENTINEL_COUNTRY },
            };
            if (schedule.appliesTo(sameCcyOtherCountry) === null) continue;
          }

          coversPayout = true;
          break;
        }
        if (coversPayout) break;
      }

      // Send-side probe from major origins into `code` (catches explicit destination allowlists like Revolut, Airwallex, dLocal, urpay, ooredoo-money, bfc-pay, enbd-directremit, flywire).
      if (!coversPayout) {
        for (const origin of PROBE_ORIGINS) {
          if (origin.currency === ccy || origin.country === code) continue;
          for (const variant of PROBE_PROFILES) {
            const probe: PriceCheckInput = {
              sourceCurrency: origin.currency,
              destinationCurrency: ccy,
              destinationCountry: code,
              amount: 500,
              context: {
                profile: variant.profile,
                purpose: variant.purpose,
                direction: "send",
                country: origin.country,
              },
            };
            if (schedule.appliesTo(probe) !== null) continue;

            const sentinelProbe: PriceCheckInput = {
              ...probe,
              destinationCurrency: SENTINEL_CURRENCY,
              destinationCountry: SENTINEL_COUNTRY,
            };
            if (schedule.appliesTo(sentinelProbe) === null) continue;

            if (isStrictUsdNonUs) {
              const sameCcyOtherCountry: PriceCheckInput = {
                ...probe,
                destinationCountry: SENTINEL_COUNTRY,
              };
              if (schedule.appliesTo(sameCcyOtherCountry) === null) continue;
            }

            coversPayout = true;
            break;
          }
          if (coversPayout) break;
        }
      }

      if (coversPayout) addPayout(code, schedule.slug);

      // --- 7b. Onboarding / sending from `code` ---
      let coversOnboarding = false;

      for (const variant of PROBE_PROFILES) {
        const sendProbe: PriceCheckInput = {
          sourceCurrency: ccy,
          destinationCurrency: foreignOrigin.currency,
          destinationCountry: foreignOrigin.country,
          amount: 500,
          context: {
            profile: variant.profile,
            purpose: variant.purpose,
            direction: "send",
            country: code,
          },
        };
        if (schedule.appliesTo(sendProbe) === null) {
          const sentinelCountryProbe: PriceCheckInput = {
            ...sendProbe,
            context: { ...sendProbe.context!, country: SENTINEL_COUNTRY },
          };
          const explicitCountryMatch = schedule.appliesTo(sentinelCountryProbe) !== null;

          // For a single-country national currency (e.g. KZT, QAR, CZK, KRW, THB, BHD, KWD),
          // matching that exact sourceCurrency while rejecting sentinel currency proves country specificity.
          let explicitUniqueCcyMatch = false;
          if (!explicitCountryMatch && isUniqueNationalCcy) {
            const sentinelCcyProbe: PriceCheckInput = {
              ...sendProbe,
              sourceCurrency: SENTINEL_CURRENCY,
            };
            explicitUniqueCcyMatch = schedule.appliesTo(sentinelCcyProbe) !== null;
          }

          if (explicitCountryMatch || explicitUniqueCcyMatch) {
            coversOnboarding = true;
            break;
          }
        }

        // Recipient-side account opened in `code` (e.g. India export-collection accounts, Brazil PJ receiving, Bangladesh/Egypt/Africa USD receiving accounts).
        const receiveProbe: PriceCheckInput = {
          sourceCurrency: foreignOrigin.currency,
          destinationCurrency: ccy,
          destinationCountry: code,
          amount: 500,
          context: {
            profile: variant.profile,
            purpose: variant.purpose,
            direction: "receive",
            country: code,
            paymentMethod: variant.receiveMethod,
          },
        };
        if (schedule.appliesTo(receiveProbe) === null) {
          const sentinelCountryReceive: PriceCheckInput = {
            ...receiveProbe,
            destinationCountry: SENTINEL_COUNTRY,
            context: { ...receiveProbe.context!, country: SENTINEL_COUNTRY },
          };
          const side = typeof schedule.side === "function" ? schedule.side(receiveProbe) : schedule.side;
          const sendEquiv: PriceCheckInput = {
            ...receiveProbe,
            context: {
              profile: variant.profile,
              purpose: variant.purpose,
              direction: "send",
              country: foreignOrigin.country,
            },
          };
          const isRecipientProduct = side === "recipient" || schedule.appliesTo(sendEquiv) !== null;
          if (isRecipientProduct && schedule.appliesTo(sentinelCountryReceive) !== null) {
            coversOnboarding = true;
            break;
          }
        }
      }

      if (coversOnboarding) addOnboarding(code, schedule.slug);
    }
  }

  // 8. Verified global, regional & local provider coverage specs (shared with `global-country-coverage` seed).
  for (const spec of GLOBAL_COVERAGE_SPECS) {
    for (const dest of spec.destinationCountries) {
      addPayout(dest, spec.slug);
    }
    for (const entity of spec.entityCountries ?? []) {
      addOnboarding(entity, spec.slug);
    }
  }

  return { payoutByCountry, onboardingByCountry };
}

let cachedStaticMaps: ReturnType<typeof buildStaticRegistryMaps> | null = null;
function staticRegistryMaps() {
  return (cachedStaticMaps ??= buildStaticRegistryMaps());
}

/**
 * Computes deduplicated, strictly verified payout & onboarding coverage for each reference country
 * by combining the non-demo Postgres capability graph with Railor's verified fee schedules,
 * country-specific KYC guides, live public quote adapters, first-party corridor discoveries,
 * stablecoin cash-out venues, and payment gateways.
 */
export function buildMarketCoverageDetails({
  countries,
  providerInputs,
}: MarketCoverageInput): MarketCoverageDetail[] {
  const realInputs = providerInputs.filter((p) => !p.isDemo && canonicalCoverageSlug(p.slug) !== "");
  const staticMaps = staticRegistryMaps();

  return countries.map((country) => {
    const code = country.code.toUpperCase();
    const payoutSet = new Set<string>(staticMaps.payoutByCountry.get(code) ?? []);
    const onboardingSet = new Set<string>(staticMaps.onboardingByCountry.get(code) ?? []);
    const currencySet = new Set<string>();

    for (const provider of realInputs) {
      const slug = canonicalCoverageSlug(provider.slug);
      if (!slug) continue;

      let canPayout = false;
      let canOnboard = false;
      for (const facet of provider.facets) {
        if (facet.destinationCountry?.toUpperCase() === code) {
          if (facet.availability === "supported" || facet.availability === "partial") {
            canPayout = true;
          }
          if (facet.destinationCurrency) {
            currencySet.add(facet.destinationCurrency.toUpperCase());
          }
        }
        if (facet.entityCountry?.toUpperCase() === code && facet.availability === "supported") {
          canOnboard = true;
        }
      }

      if (canPayout) payoutSet.add(slug);
      if (canOnboard) onboardingSet.add(slug);
    }

    const defaultCcy = defaultCurrencyFor(code);
    if (defaultCcy && (payoutSet.size > 0 || onboardingSet.size > 0)) {
      currencySet.add(defaultCcy);
    }

    // Eurozone countries with verified coverage always include EUR cleanly.
    if (EUROZONE_SET.has(code) && (payoutSet.size > 0 || onboardingSet.size > 0)) {
      currencySet.add("EUR");
    }

    const payoutSlugs = [...payoutSet].sort();
    const onboardingSlugs = [...onboardingSet].sort();

    return {
      code,
      name: country.name,
      region: country.region,
      payoutProviders: payoutSlugs.length,
      onboardingProviders: onboardingSlugs.length,
      currencies: [...currencySet].sort(),
      payoutSlugs,
      onboardingSlugs,
    };
  });
}

export function buildMarketCoverageRows(input: MarketCoverageInput): CoverageRow[] {
  return buildMarketCoverageDetails(input).map(
    ({ payoutSlugs: _p, onboardingSlugs: _o, ...row }) => row,
  );
}
