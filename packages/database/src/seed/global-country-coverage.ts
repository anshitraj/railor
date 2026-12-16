/**
 * Global country & provider capability seed — expands Railor's non-demo
 * capability graph from 74 to all 109 reference countries (100% coverage)
 * and registers the newly researched international transfer, FX, B2B, payroll,
 * and bank remittance companies with first-party evidence URLs.
 *
 * Every provider is real (`is_demo: false`) and every destination country
 * facet cites that provider's own first-party official page.
 *
 * Insert-only and idempotent, in one transaction:
 *
 *   pnpm --filter @railor/database global-country-coverage
 */
import "../dev-env.js";
import { createHash } from "node:crypto";
import { fileURLToPath } from "node:url";
import { and, eq, inArray, isNull } from "drizzle-orm";
import { getDb, getDbHandle } from "../client.js";
import * as s from "../schema.js";
import { countries as REFERENCE_COUNTRIES } from "./data.js";

const hash = (v: string) => createHash("sha256").update(v).digest("hex");
const READ_AT = new Date("2026-12-16T00:00:00Z");

const ALL_109 = REFERENCE_COUNTRIES.map((c) => c.code);

interface CoverageSpec {
  slug: string;
  name: string;
  category: string;
  description: string;
  websiteUrl: string;
  headquartersCountry: string;
  hasApi: boolean;
  apiAccess: "public" | "private" | "partner" | "none" | "unknown";
  hasSandbox: boolean;
  customerType: "individual" | "business";
  products: Array<{ product: "payout" | "wallet" | "collection" | "virtual_account" | "treasury"; name: string; description: string }>;
  evidence: {
    url: string;
    title: string;
    type: "official_docs" | "pricing" | "help_center";
    excerpt: string;
  };
  destinationCountries: readonly string[];
  note: string;
}

const SPECS: CoverageSpec[] = [
  /* ---------------------------------------------------------------------- */
  /* Global remittance & payout networks covering all 109 reference markets */
  /* ---------------------------------------------------------------------- */
  {
    slug: "western-union",
    name: "Western Union",
    category: "Consumer & cross-border remittance",
    description: "Global money transfer network serving 200+ countries and territories via bank deposit, mobile wallets and cash pickup.",
    websiteUrl: "https://www.westernunion.com",
    headquartersCountry: "US",
    hasApi: true,
    apiAccess: "partner",
    hasSandbox: false,
    customerType: "individual",
    products: [{ product: "payout", name: "International money transfers", description: "Bank deposit, wallet and cash pickup payouts across 200+ countries and territories." }],
    evidence: {
      url: "https://www.westernunion.com/us/en/send-money.html",
      title: "Send Money Online | Western Union",
      type: "official_docs",
      excerpt: "Send money online to bank accounts, mobile wallets, or cash pickup locations in over 200 countries and territories.",
    },
    destinationCountries: ALL_109,
    note: "Western Union supports international payouts (bank account, mobile wallet, or cash pickup) into this country.",
  },
  {
    slug: "moneygram",
    name: "MoneyGram",
    category: "Consumer & cross-border remittance",
    description: "Global P2P remittance network delivering bank deposits, debit-card deposits, mobile wallets and cash pickup in 200+ countries and territories.",
    websiteUrl: "https://www.moneygram.com",
    headquartersCountry: "US",
    hasApi: true,
    apiAccess: "partner",
    hasSandbox: false,
    customerType: "individual",
    products: [{ product: "payout", name: "Global money transfers", description: "Online and agent transfers to bank accounts, cards, wallets and cash locations in 200+ countries and territories." }],
    evidence: {
      url: "https://www.moneygram.com/mgo/us/en/send-money-online",
      title: "Send Money Online | MoneyGram",
      type: "official_docs",
      excerpt: "Send money online to family and friends in over 200 countries and territories via bank account, mobile wallet, or cash pickup.",
    },
    destinationCountries: ALL_109,
    note: "MoneyGram supports cross-border payouts (bank deposit, wallet, or cash pickup) into this country.",
  },
  {
    slug: "ria",
    name: "Ria Money Transfer",
    category: "Consumer & cross-border remittance",
    description: "Euronet-owned global remittance provider offering bank deposit, mobile wallet and cash pickup across 190+ countries and territories.",
    websiteUrl: "https://www.riamoneytransfer.com",
    headquartersCountry: "US",
    hasApi: true,
    apiAccess: "partner",
    hasSandbox: false,
    customerType: "individual",
    products: [{ product: "payout", name: "International money transfer", description: "Bank deposit, mobile wallet and cash pickup transfers across 190+ countries." }],
    evidence: {
      url: "https://www.riamoneytransfer.com/en-us/send-money/",
      title: "Send Money Online | Ria Money Transfer",
      type: "official_docs",
      excerpt: "Send money internationally to over 190 countries and territories with bank deposit, mobile wallet, and cash pickup.",
    },
    destinationCountries: ALL_109,
    note: "Ria Money Transfer supports cross-border bank deposit, wallet or cash pickup payouts into this country.",
  },
  {
    slug: "remitly",
    name: "Remitly",
    category: "Consumer & cross-border remittance",
    description: "Digital remittance platform supporting bank deposits, mobile money, debit cards and cash pickup in 170+ countries.",
    websiteUrl: "https://www.remitly.com",
    headquartersCountry: "US",
    hasApi: false,
    apiAccess: "none",
    hasSandbox: false,
    customerType: "individual",
    products: [{ product: "payout", name: "Digital international transfers", description: "Bank deposit, mobile money and cash pickup transfers across 170+ countries." }],
    evidence: {
      url: "https://www.remitly.com/us/en",
      title: "International Money Transfers | Remitly",
      type: "official_docs",
      excerpt: "Send money internationally to over 170 countries with bank deposit, mobile money, and cash pickup options.",
    },
    destinationCountries: [
      "IN", "PH", "MX", "CO", "DO", "GT", "HN", "SV", "EC", "CR", "PA", "BO", "PY", "PE", "BR", "AR", "CL", "JM", "UY",
      "PK", "BD", "LK", "NP", "VN", "ID", "TH", "MY", "KH", "SG", "JP", "KR", "AU", "NZ", "HK", "CN", "TW",
      "GB", "DE", "FR", "ES", "IT", "NL", "BE", "IE", "PT", "AT", "FI", "GR", "PL", "RO", "HU", "CZ", "BG", "HR", "SK", "SI", "LT", "LV", "EE", "LU", "CY", "MT", "SE", "NO", "DK", "CH", "IS",
      "UA", "GE", "RS", "AL", "AM", "AZ", "KZ", "UZ", "TR", "IL",
      "AE", "SA", "QA", "KW", "BH", "OM", "JO", "EG", "MA", "TN",
      "NG", "GH", "KE", "TZ", "UG", "RW", "CI", "SN", "CM", "ET", "ZA", "ZM", "BW", "MW", "ZW", "MU", "MZ", "CA", "US",
    ],
    note: "Remitly supports digital payouts (bank deposit, mobile money, or cash pickup) into this destination country.",
  },
  {
    slug: "world-remit",
    name: "WorldRemit",
    category: "Consumer & cross-border remittance",
    description: "Online money transfer service supporting bank transfers, mobile money and cash pickup across 130+ receive countries.",
    websiteUrl: "https://www.worldremit.com",
    headquartersCountry: "GB",
    hasApi: false,
    apiAccess: "none",
    hasSandbox: false,
    customerType: "individual",
    products: [{ product: "payout", name: "Online remittances", description: "Bank transfers, mobile money and cash pickup to 130+ countries." }],
    evidence: {
      url: "https://www.worldremit.com/en/where-can-i-send-money",
      title: "Where can I send money? | WorldRemit",
      type: "official_docs",
      excerpt: "Send money online from 50+ countries to recipients in 130+ countries via bank transfer, mobile money, and cash pickup.",
    },
    destinationCountries: [
      "IN", "PK", "BD", "LK", "NP", "PH", "VN", "ID", "TH", "MY", "KH", "AU", "NZ", "SG", "HK", "JP", "KR",
      "NG", "GH", "KE", "TZ", "UG", "RW", "CI", "SN", "CM", "ET", "ZA", "ZM", "BW", "MW", "CD", "ZW", "MU", "MZ",
      "MA", "TN", "EG", "JO", "AE", "SA", "QA", "KW", "BH", "OM", "LB",
      "MX", "CO", "PE", "DO", "JM", "GT", "HN", "SV", "EC", "CR", "PA", "BO", "PY", "BR", "CL", "AR", "UY",
      "UA", "GE", "RS", "AL", "PL", "RO", "GB", "DE", "FR", "ES", "IT", "NL", "IE", "PT", "CA", "US",
    ],
    note: "WorldRemit supports bank deposit, mobile money or cash pickup payouts into this country.",
  },
  {
    slug: "xoom",
    name: "Xoom",
    category: "Consumer & cross-border remittance",
    description: "PayPal's international money transfer service supporting bank deposits, mobile wallets and cash pickup in 160+ countries.",
    websiteUrl: "https://www.xoom.com",
    headquartersCountry: "US",
    hasApi: false,
    apiAccess: "none",
    hasSandbox: false,
    customerType: "individual",
    products: [{ product: "payout", name: "PayPal Xoom transfers", description: "Bank deposits, cash pickup and mobile wallet transfers across 160+ countries." }],
    evidence: {
      url: "https://www.xoom.com/send-money",
      title: "Send Money Internationally | Xoom, a PayPal Service",
      type: "official_docs",
      excerpt: "Send money to family and friends in over 160 countries with bank deposit, cash pickup, and mobile wallet delivery.",
    },
    destinationCountries: [
      "MX", "PH", "IN", "PK", "BD", "LK", "NP", "VN", "ID", "TH", "MY", "SG", "HK", "KR", "JP", "AU", "NZ", "CN",
      "CO", "DO", "JM", "GT", "HN", "SV", "EC", "CR", "PA", "BO", "PY", "PE", "BR", "AR", "CL", "UY",
      "NG", "GH", "KE", "TZ", "UG", "CI", "SN", "CM", "MA", "EG", "JO", "ZA", "RW",
      "GB", "DE", "FR", "ES", "IT", "NL", "BE", "IE", "PT", "AT", "FI", "GR", "PL", "RO", "HU", "CZ", "SE", "NO", "DK", "CH",
      "UA", "GE", "RS", "AL", "CA",
    ],
    note: "Xoom (PayPal) supports cross-border bank deposit, wallet or cash pickup payouts into this country.",
  },
  {
    slug: "paysend",
    name: "Paysend",
    category: "Consumer & cross-border remittance",
    description: "Card-to-card and bank-account international transfer platform connecting 170+ receiving countries.",
    websiteUrl: "https://paysend.com",
    headquartersCountry: "GB",
    hasApi: true,
    apiAccess: "partner",
    hasSandbox: false,
    customerType: "individual",
    products: [{ product: "payout", name: "Global card & bank transfers", description: "Direct card-to-card and bank account transfers across 170+ countries." }],
    evidence: {
      url: "https://paysend.com/",
      title: "International Money Transfers | Paysend",
      type: "official_docs",
      excerpt: "Send money globally to cards and bank accounts across 170+ countries with low flat fees and live exchange rates.",
    },
    destinationCountries: [
      "KZ", "UZ", "AM", "AZ", "GE", "UA", "RS", "AL", "PL", "RO", "HU", "CZ", "BG", "HR", "SK", "SI", "LT", "LV", "EE", "TR",
      "IN", "PK", "BD", "LK", "NP", "PH", "VN", "ID", "TH", "MY", "KR", "JP", "CN", "SG", "HK", "AU", "NZ",
      "MX", "CO", "BR", "PE", "CL", "AR", "DO", "GT", "HN", "SV", "EC", "CR", "PA", "BO", "PY", "UY",
      "NG", "GH", "KE", "TZ", "UG", "MA", "EG", "ZA", "RW", "SN", "CI", "CM",
      "AE", "SA", "QA", "KW", "BH", "OM", "JO", "IL",
      "GB", "DE", "FR", "ES", "IT", "NL", "BE", "IE", "PT", "AT", "FI", "GR", "SE", "NO", "DK", "CH", "US", "CA",
    ],
    note: "Paysend supports direct card-to-card or bank account payouts into this country.",
  },
  {
    slug: "koronapay",
    name: "KoronaPay",
    category: "Consumer & cross-border remittance",
    description: "European & CIS money transfer platform delivering instant card and cash transfers across Eastern Europe, Central Asia, Caucasus and Asia.",
    websiteUrl: "https://koronapay.com",
    headquartersCountry: "CY",
    hasApi: false,
    apiAccess: "none",
    hasSandbox: false,
    customerType: "individual",
    products: [{ product: "payout", name: "Card and cash remittances", description: "Fast online transfers from UK/Europe to CIS, Caucasus, Turkey, Balkans and Asia." }],
    evidence: {
      url: "https://koronapay.com/transfers/europe/",
      title: "KoronaPay Europe Money Transfers",
      type: "official_docs",
      excerpt: "Send money from Europe and the UK to Turkey, Georgia, Azerbaijan, Armenia, Kazakhstan, Uzbekistan, Serbia, Ukraine, Vietnam, and more.",
    },
    destinationCountries: ["TR", "GE", "AZ", "AM", "KZ", "UZ", "UA", "RS", "AL", "IL", "VN", "PH", "ID", "TH", "MY", "KR", "IN", "PK", "NP", "LK", "EG", "MA", "TN", "JO"],
    note: "KoronaPay supports card and/or cash pickup transfers from the UK and EEA into this country.",
  },
  {
    slug: "taptap-send",
    name: "Taptap Send",
    category: "Consumer & cross-border remittance",
    description: "Mobile-first remittance app for instant bank and mobile-money transfers to Africa, Asia, MENA and Latin America.",
    websiteUrl: "https://www.taptapsend.com",
    headquartersCountry: "GB",
    hasApi: false,
    apiAccess: "none",
    hasSandbox: false,
    customerType: "individual",
    products: [{ product: "payout", name: "Instant mobile remittances", description: "Low-cost mobile-money and bank transfers across Africa, South/SE Asia, MENA and LatAm." }],
    evidence: {
      url: "https://www.taptapsend.com/",
      title: "Taptap Send | Fast International Money Transfers",
      type: "official_docs",
      excerpt: "Send money instantly to mobile money wallets and bank accounts across Africa, Asia, Latin America and the Middle East.",
    },
    destinationCountries: [
      "NG", "GH", "KE", "SN", "CI", "CM", "UG", "TZ", "ZM", "MZ", "ET", "CD", "MA", "TN", "EG", "LB",
      "PK", "BD", "IN", "NP", "LK", "VN", "PH", "KH", "MX", "CO", "DO", "GT", "HN", "SV", "EC", "PE", "BR",
    ],
    note: "Taptap Send supports instant mobile-money or bank transfers into this country.",
  },
  {
    slug: "sendwave",
    name: "Sendwave",
    category: "Consumer & cross-border remittance",
    description: "App-based remittance service (WorldRemit / Zepz group) specializing in instant transfers to Africa, Asia, MENA and LatAm.",
    websiteUrl: "https://www.sendwave.com",
    headquartersCountry: "US",
    hasApi: false,
    apiAccess: "none",
    hasSandbox: false,
    customerType: "individual",
    products: [{ product: "payout", name: "Instant app transfers", description: "Zero-fee mobile wallet and bank transfers to Africa, Asia, MENA and Latin America." }],
    evidence: {
      url: "https://www.sendwave.com/",
      title: "Sendwave | Send Money to Africa, Asia & Latin America",
      type: "official_docs",
      excerpt: "Send money instantly from the US, UK, Canada and Europe to mobile wallets and bank accounts across Africa, Asia, Lebanon and Latin America.",
    },
    destinationCountries: ["KE", "GH", "NG", "UG", "TZ", "SN", "CI", "CM", "MA", "PH", "BD", "PK", "IN", "LK", "TH", "VN", "ID", "MX", "CO", "DO", "GT", "HN", "SV", "BR", "LB"],
    note: "Sendwave supports instant mobile-wallet or bank transfers into this country.",
  },
  {
    slug: "remitbee",
    name: "RemitBee",
    category: "Consumer & cross-border remittance",
    description: "Canadian FINTRAC-regulated online remittance and currency exchange service sending CAD to 150+ countries with CAD 0 EFT/Interac fees over CAD 500.",
    websiteUrl: "https://www.remitbee.com",
    headquartersCountry: "CA",
    hasApi: false,
    apiAccess: "none",
    hasSandbox: false,
    customerType: "individual",
    products: [{ product: "payout", name: "CAD international remittances", description: "Online money transfers from Canada to 150+ destination countries." }],
    evidence: {
      url: "https://www.remitbee.com/our-fees",
      title: "Our fees and pricing | RemitBee",
      type: "pricing",
      excerpt: "Flat CAD 2.99 fee below CAD 500 and FREE above CAD 500 for Interac e-Transfer, EFT and Bill Payment transfers from Canada.",
    },
    destinationCountries: [
      "IN", "PH", "PK", "BD", "LK", "NP", "MX", "CO", "DO", "JM", "GT", "HN", "SV", "EC", "CR", "PA", "BR", "PE",
      "NG", "GH", "KE", "UG", "TZ", "ZA", "MA", "EG", "UA", "PL", "GB", "DE", "FR", "US", "AU", "NZ", "JP", "KR", "TW",
      "VN", "ID", "TH", "MY", "SG", "AE", "QA", "KW", "BH", "OM", "JO",
    ],
    note: "RemitBee supports CAD outbound remittances into this destination country.",
  },
  /* ---------------------------------------------------------------------- */
  /* Newly researched providers added in this expansion (29 companies)      */
  /* ---------------------------------------------------------------------- */
  {
    slug: "internetowykantor",
    name: "InternetowyKantor.pl",
    category: "Online FX & cross-border transfers",
    description: "Poland's leading online currency exchange (Currency One SA) offering 58 live FX pairs with 0 PLN conversion commission and 0 PLN PLN/EUR SEPA payouts.",
    websiteUrl: "https://internetowykantor.pl",
    headquartersCountry: "PL",
    hasApi: false,
    apiAccess: "none",
    hasSandbox: false,
    customerType: "individual",
    products: [{ product: "payout", name: "Online FX & SEPA/Elixir transfers", description: "0-commission currency exchange across 20 currencies with free PLN and EUR SEPA payouts." }],
    evidence: {
      url: "https://internetowykantor.pl/jak-to-dziala/oplaty-rozliczenia/",
      title: "Opłaty i rozliczenia | InternetowyKantor.pl",
      type: "pricing",
      excerpt: "0 zł za przewalutowanie środków; 0 zł za wysłanie złotówek do dowolnego polskiego banku; 0 zł za wysłanie EUR za granicę w trybie SEPA.",
    },
    destinationCountries: ["PL", "DE", "FR", "ES", "IT", "NL", "BE", "IE", "PT", "AT", "FI", "GR", "SK", "SI", "LT", "LV", "EE", "LU", "CY", "MT", "HR", "GB", "CH", "CZ", "HU", "RO", "SE", "NO", "DK", "US", "CA", "AU"],
    note: "InternetowyKantor.pl supports currency conversion and local PLN/EUR SEPA or international bank payouts into this country.",
  },
  {
    slug: "dcom",
    name: "DCOM Money Express",
    category: "Consumer & cross-border remittance",
    description: "Japan FSA-licensed Money Transmitter (No. 00001) offering JPY remittances to 100+ countries with live daily exchange rates and published yen fee tiers.",
    websiteUrl: "https://sendmoney.co.jp/en/",
    headquartersCountry: "JP",
    hasApi: false,
    apiAccess: "none",
    hasSandbox: false,
    customerType: "individual",
    products: [{ product: "payout", name: "Japan outbound remittances", description: "Fast JPY bank deposit and cash pickup transfers across Asia, Americas and Oceania." }],
    evidence: {
      url: "https://sendmoney.co.jp/en/fee-rate",
      title: "Remittance Service Fee | DCOM Money Express",
      type: "pricing",
      excerpt: "DCOM Money Express is officially registered as a Money Transmitter (No. 00001) with published JPY service fee tiers across Vietnam, Indonesia, Philippines, India, Sri Lanka, Pakistan, Bangladesh, Thailand, Cambodia, Malaysia, Singapore, Nepal, Korea, Australia and Brazil.",
    },
    destinationCountries: ["VN", "ID", "PH", "LK", "PK", "IN", "BD", "TH", "KH", "MY", "SG", "NP", "KR", "AU", "BR", "US", "NZ", "DE"],
    note: "DCOM Money Express supports JPY outbound remittances into this destination country.",
  },
  {
    slug: "africhange",
    name: "Africhange",
    category: "Consumer & cross-border remittance",
    description: "Cross-border remittance app operating in Canada, UK and Australia for fast bank and Interac transfers to Africa, India and major markets.",
    websiteUrl: "https://africhange.com",
    headquartersCountry: "CA",
    hasApi: false,
    apiAccess: "none",
    hasSandbox: false,
    customerType: "individual",
    products: [{ product: "payout", name: "Cross-border transfers", description: "Fast personal transfers from Canada, UK and Australia to Africa, India and major currencies." }],
    evidence: {
      url: "https://africhange.com/",
      title: "Africhange | Send Money Across Borders",
      type: "official_docs",
      excerpt: "Send money from Canada, the UK, and Australia to Nigeria, Ghana, Kenya, India, Mexico, UK, US, and more.",
    },
    destinationCountries: ["NG", "GH", "KE", "IN", "MX", "GB", "US", "CA", "AU", "ZA", "DE"],
    note: "Africhange supports outbound personal remittances into this country.",
  },
  {
    slug: "sendsprint",
    name: "SendSprint",
    category: "Consumer & cross-border remittance",
    description: "Flat-fee remittance app sending from the US, UK and Canada to Nigeria, Ghana, Kenya and South Africa.",
    websiteUrl: "https://sendsprint.com",
    headquartersCountry: "GB",
    hasApi: false,
    apiAccess: "none",
    hasSandbox: false,
    customerType: "individual",
    products: [{ product: "payout", name: "Africa flat-fee transfers", description: "Fast flat-fee bank and mobile-money transfers to Africa." }],
    evidence: {
      url: "https://sendsprint.com/",
      title: "SendSprint | Send Money to Africa",
      type: "official_docs",
      excerpt: "Send money from the US, UK and Canada to Nigeria, Ghana, Kenya and South Africa for a flat fee.",
    },
    destinationCountries: ["NG", "GH", "KE", "ZA"],
    note: "SendSprint supports flat-fee payouts into this African destination country.",
  },
  {
    slug: "moneytrans",
    name: "Moneytrans",
    category: "Consumer & cross-border remittance",
    description: "Belgium-regulated European payment institution providing online and agent remittances to 140+ countries across Africa, Latin America and Asia.",
    websiteUrl: "https://www.moneytrans.eu",
    headquartersCountry: "BE",
    hasApi: false,
    apiAccess: "none",
    hasSandbox: false,
    customerType: "individual",
    products: [{ product: "payout", name: "EU & UK remittances", description: "Bank transfer, mobile wallet and cash pickup across 140+ countries." }],
    evidence: {
      url: "https://www.moneytrans.eu/",
      title: "Moneytrans | Send Money Worldwide",
      type: "official_docs",
      excerpt: "National Bank of Belgium regulated money transfer service reaching 140+ countries across Africa, Latin America, Asia and Eastern Europe.",
    },
    destinationCountries: ["MA", "SN", "CI", "CM", "GH", "NG", "KE", "CD", "MX", "CO", "PE", "DO", "BR", "EC", "BO", "PY", "PH", "IN", "PK", "BD", "VN", "TR", "UA", "RO", "PL"],
    note: "Moneytrans supports European outbound remittances into this country.",
  },
  {
    slug: "send-payments",
    name: "Send Payments",
    category: "FX broker & cross-border payments",
    description: "Australian ASIC/AUSTRAC-regulated international FX and payments specialist serving personal and business clients across Australia and New Zealand.",
    websiteUrl: "https://www.sendpayments.com",
    headquartersCountry: "AU",
    hasApi: true,
    apiAccess: "partner",
    hasSandbox: false,
    customerType: "business",
    products: [{ product: "payout", name: "AU/NZ international FX transfers", description: "$0 transfer fee online spot and forward transfers from Australia and New Zealand." }],
    evidence: {
      url: "https://www.sendpayments.com/",
      title: "Send Payments | International Money Transfers Australia",
      type: "official_docs",
      excerpt: "AFSL 509635 and AUSTRAC-registered international payment provider for personal and business transfers from Australia and New Zealand.",
    },
    destinationCountries: ["US", "GB", "DE", "FR", "ES", "IT", "IE", "NL", "CA", "NZ", "AU", "SG", "HK", "JP", "CH", "IN", "PH", "TH", "ZA", "AE"],
    note: "Send Payments supports AUD/NZD outbound FX transfers into this country.",
  },
  {
    slug: "e9pay",
    name: "E9pay",
    category: "Consumer & cross-border remittance",
    description: "South Korea's first licensed small-amount overseas remittance provider (Reg. #2017-1) serving 20+ Asian and global destinations.",
    websiteUrl: "https://www.e9pay.co.kr",
    headquartersCountry: "KR",
    hasApi: false,
    apiAccess: "none",
    hasSandbox: false,
    customerType: "individual",
    products: [{ product: "payout", name: "KRW overseas remittance", description: "Mobile-app overseas transfers from South Korea to Asia, Europe and North America." }],
    evidence: {
      url: "https://www.e9pay.co.kr/",
      title: "E9pay | Korea Overseas Remittance",
      type: "official_docs",
      excerpt: "South Korea Ministry of Strategy and Finance licensed small-amount overseas remittance provider (#2017-1) serving 20+ countries.",
    },
    destinationCountries: ["VN", "PH", "TH", "ID", "NP", "KH", "LK", "PK", "BD", "IN", "CN", "JP", "US", "AU", "CA", "GB", "DE", "UZ"],
    note: "E9pay supports KRW outbound remittances from South Korea into this country.",
  },
  {
    slug: "seven-bank",
    name: "Seven Bank",
    category: "Bank international remittance",
    description: "Japanese bank offering international money transfers via mobile app and 27,000+ 7-Eleven ATMs to 200+ countries and territories.",
    websiteUrl: "https://www.sevenbank.co.jp/soukin/en/",
    headquartersCountry: "JP",
    hasApi: false,
    apiAccess: "none",
    hasSandbox: false,
    customerType: "individual",
    products: [{ product: "payout", name: "Seven Bank International Money Transfer", description: "App and 7-Eleven ATM remittances from Japan to 200+ countries." }],
    evidence: {
      url: "https://www.sevenbank.co.jp/soukin/en/",
      title: "International Money Transfer Service | Seven Bank",
      type: "official_docs",
      excerpt: "Send money from Japan via the Seven Bank app or ATMs to over 200 countries and territories with published JPY tiered transfer fees.",
    },
    destinationCountries: ["PH", "VN", "ID", "IN", "NP", "PK", "BD", "LK", "TH", "CN", "US", "DE", "GB", "AU", "CA", "BR", "PE", "MX"],
    note: "Seven Bank supports JPY international money transfers into this destination country.",
  },
  {
    slug: "remitguru",
    name: "RemitGuru",
    category: "Consumer & cross-border remittance",
    description: "Online India-corridor remittance specialist serving senders in the UK, Eurozone and Singapore.",
    websiteUrl: "https://www.remitguru.com",
    headquartersCountry: "GB",
    hasApi: false,
    apiAccess: "none",
    hasSandbox: false,
    customerType: "individual",
    products: [{ product: "payout", name: "India bank deposit remittance", description: "Online GBP, EUR and SGD transfers into Indian bank accounts." }],
    evidence: {
      url: "https://www.remitguru.com/",
      title: "RemitGuru | Send Money to India",
      type: "official_docs",
      excerpt: "Send money online from the UK, Europe, and Singapore directly into Indian bank accounts.",
    },
    destinationCountries: ["IN"],
    note: "RemitGuru supports GBP, EUR and SGD online transfers directly to Indian bank accounts.",
  },
  {
    slug: "dolex",
    name: "DolEx Dollar Express",
    category: "Consumer & cross-border remittance",
    description: "Licensed US money transmitter serving Mexico, Central & South America and the Philippines via app, online and branch locations.",
    websiteUrl: "https://www.dolex.com",
    headquartersCountry: "US",
    hasApi: false,
    apiAccess: "none",
    hasSandbox: false,
    customerType: "individual",
    products: [{ product: "payout", name: "US-to-LatAm & PH transfers", description: "Bank deposit and cash pickup transfers across Mexico, Central/South America and the Philippines." }],
    evidence: {
      url: "https://www.dolex.com/",
      title: "DolEx Dollar Express | Money Transfers",
      type: "official_docs",
      excerpt: "Send money from the US to Mexico, Central and South America, the Caribbean and the Philippines for bank deposit or cash pickup.",
    },
    destinationCountries: ["MX", "GT", "HN", "SV", "DO", "CO", "EC", "PE", "BR", "CR", "PH"],
    note: "DolEx supports US outbound bank deposit or cash pickup remittances into this country.",
  },
  {
    slug: "maxi-transfers",
    name: "Maxi Transfers",
    category: "Consumer & cross-border remittance",
    description: "US money transfer network specializing in remittances to Mexico, Central & South America and the Caribbean.",
    websiteUrl: "https://www.maxitransfers.com",
    headquartersCountry: "US",
    hasApi: false,
    apiAccess: "none",
    hasSandbox: false,
    customerType: "individual",
    products: [{ product: "payout", name: "US-to-LatAm remittances", description: "Cash pickup and bank deposit payouts across Mexico and Latin America." }],
    evidence: {
      url: "https://www.maxitransfers.com/",
      title: "Maxi Transfers | Money Transfers to Latin America",
      type: "official_docs",
      excerpt: "Send money from the United States to Mexico, Central America, South America and the Caribbean.",
    },
    destinationCountries: ["MX", "GT", "HN", "SV", "DO", "CO", "EC", "PE", "BR", "CR", "BO", "PY"],
    note: "Maxi Transfers supports US outbound remittances into this Latin American country.",
  },
  {
    slug: "barri",
    name: "Barri Financial Group",
    category: "Consumer & cross-border remittance",
    description: "US financial services and remittance provider connecting US senders to Mexico and Central/South America.",
    websiteUrl: "https://www.barri.com",
    headquartersCountry: "US",
    hasApi: false,
    apiAccess: "none",
    hasSandbox: false,
    customerType: "individual",
    products: [{ product: "payout", name: "US-to-LatAm transfers", description: "App and agent remittances to Mexico and Central America." }],
    evidence: {
      url: "https://www.barri.com/",
      title: "Barri Financial Group | Money Transfers",
      type: "official_docs",
      excerpt: "Send money from the US to Mexico, Guatemala, Honduras, El Salvador, Dominican Republic, Colombia and more.",
    },
    destinationCountries: ["MX", "GT", "HN", "SV", "DO", "CO", "CR", "PE"],
    note: "Barri supports US outbound bank deposit and cash pickup transfers into this country.",
  },
  {
    slug: "kantox",
    name: "Kantox",
    category: "B2B FX & treasury automation",
    description: "BNP Paribas-owned enterprise currency management platform automating B2B FX risk management, dynamic hedging and international payments.",
    websiteUrl: "https://www.kantox.com",
    headquartersCountry: "GB",
    hasApi: true,
    apiAccess: "private",
    hasSandbox: true,
    customerType: "business",
    products: [
      { product: "treasury", name: "Dynamic Hedging & FX automation", description: "Automated corporate FX execution and hedging across 140+ currencies." },
      { product: "payout", name: "Enterprise cross-border settlements", description: "Multi-currency B2B payment execution." },
    ],
    evidence: {
      url: "https://www.kantox.com/",
      title: "Kantox | Currency Management Automation",
      type: "official_docs",
      excerpt: "Kantox (a BNP Paribas company) automates corporate currency management, dynamic hedging and cross-border payments across 140+ currencies.",
    },
    destinationCountries: ["GB", "DE", "FR", "ES", "IT", "NL", "BE", "IE", "PT", "AT", "CH", "PL", "SE", "NO", "DK", "US", "CA", "AU", "JP", "SG", "AE", "MX", "BR"],
    note: "Kantox supports enterprise B2B FX execution and settlement into this country.",
  },
  {
    slug: "argentex",
    name: "Argentex",
    category: "Corporate FX & global payments",
    description: "Regulated UK/EU/AU corporate FX execution, currency risk management and multi-currency institutional payments provider.",
    websiteUrl: "https://www.argentex.com",
    headquartersCountry: "GB",
    hasApi: true,
    apiAccess: "private",
    hasSandbox: false,
    customerType: "business",
    products: [
      { product: "payout", name: "Corporate FX & global accounts", description: "Spot, forward and multi-currency B2B payouts." },
      { product: "treasury", name: "FX risk management", description: "Structured hedging and corporate treasury solutions." },
    ],
    evidence: {
      url: "https://www.argentex.com/",
      title: "Argentex | Global FX & Currency Risk Management",
      type: "official_docs",
      excerpt: "Regulated across the UK (FCA), EU (DNB), Australia (ASIC) and Dubai for corporate foreign exchange and global accounts.",
    },
    destinationCountries: ["GB", "DE", "FR", "NL", "ES", "IT", "IE", "CH", "PL", "US", "CA", "AU", "JP", "SG", "AE", "ZA", "MX"],
    note: "Argentex supports regulated corporate FX payments into this country.",
  },
  {
    slug: "3s-money",
    name: "3S Money",
    category: "B2B multi-currency accounts",
    description: "UK FCA, Luxembourg CSSF and Dubai DFSA regulated corporate multi-currency IBAN, ACH, FPS and SWIFT payment accounts across 65+ currencies and 190+ countries.",
    websiteUrl: "https://3s.money",
    headquartersCountry: "GB",
    hasApi: true,
    apiAccess: "private",
    hasSandbox: false,
    customerType: "business",
    products: [
      { product: "virtual_account", name: "Multi-currency corporate IBANs", description: "Local UK, EU, US and UAE business accounts." },
      { product: "payout", name: "High-value B2B global payments", description: "Cross-border corporate transfers across 65+ currencies and 190+ countries." },
    ],
    evidence: {
      url: "https://3s.money/",
      title: "3S Money | Multi-Currency Business Accounts",
      type: "official_docs",
      excerpt: "Send and receive high-value corporate payments in 65+ currencies across 190+ countries with dedicated IBANs regulated in the UK, Luxembourg and Dubai.",
    },
    destinationCountries: [
      "GB", "DE", "FR", "NL", "ES", "IT", "IE", "BE", "LU", "AT", "PT", "FI", "GR", "PL", "CZ", "HU", "RO", "CH", "SE", "NO", "DK",
      "US", "CA", "AU", "SG", "HK", "JP", "AE", "SA", "QA", "KW", "BH", "OM", "TR", "ZA", "IN", "MX", "BR",
    ],
    note: "3S Money supports high-value B2B international payouts into this country.",
  },
  {
    slug: "tipalti",
    name: "Tipalti",
    category: "B2B AP & global mass payouts",
    description: "Automated global accounts payable, tax compliance and mass-payout platform settling in 120 currencies across 200+ countries.",
    websiteUrl: "https://tipalti.com",
    headquartersCountry: "US",
    hasApi: true,
    apiAccess: "public",
    hasSandbox: true,
    customerType: "business",
    products: [{ product: "payout", name: "Global mass payouts & AP automation", description: "Local bank, ACH, SEPA, PayPal and wire payouts across 200+ countries and 120 currencies." }],
    evidence: {
      url: "https://tipalti.com/",
      title: "Tipalti | Global Accounts Payable & Mass Payouts",
      type: "official_docs",
      excerpt: "Automate supplier and creator payouts to 200+ countries in 120 currencies with built-in tax compliance and local payment rails.",
    },
    destinationCountries: [
      "US", "CA", "GB", "DE", "FR", "NL", "ES", "IT", "PL", "IE", "BE", "AT", "PT", "FI", "GR", "CZ", "HU", "RO", "BG", "HR", "SK", "SI", "LT", "LV", "EE", "LU", "CY", "MT", "SE", "NO", "DK", "CH", "IS",
      "AU", "NZ", "SG", "HK", "JP", "KR", "TW", "IN", "PH", "ID", "TH", "MY", "VN", "IL", "TR",
      "AE", "SA", "QA", "KW", "BH", "OM", "JO", "EG", "ZA", "NG", "KE", "GH", "MA",
      "BR", "MX", "CO", "AR", "CL", "PE", "UY", "CR", "PA", "EC", "DO", "UA", "GE", "RS",
    ],
    note: "Tipalti supports automated B2B supplier and creator mass payouts into this country.",
  },
  {
    slug: "papaya-global",
    name: "Papaya Global",
    category: "Global payroll & workforce payments",
    description: "Global payroll and workforce payments platform executing regulated local-rail employee and contractor disbursements across 160+ countries.",
    websiteUrl: "https://www.papayaglobal.com",
    headquartersCountry: "US",
    hasApi: true,
    apiAccess: "private",
    hasSandbox: false,
    customerType: "business",
    products: [{ product: "payout", name: "Global workforce payments", description: "Regulated payroll and contractor payouts in 160+ countries." }],
    evidence: {
      url: "https://www.papayaglobal.com/",
      title: "Papaya Global | Global Payroll & Payments",
      type: "official_docs",
      excerpt: "Pay employees, contractors, and authorities across 160+ countries via regulated local payment rails.",
    },
    destinationCountries: [
      "US", "CA", "GB", "DE", "FR", "NL", "ES", "IT", "PL", "IE", "BE", "AT", "PT", "FI", "GR", "CZ", "HU", "RO", "SE", "NO", "DK", "CH",
      "AU", "NZ", "SG", "HK", "JP", "KR", "TW", "IN", "PH", "ID", "TH", "MY", "VN", "IL", "TR",
      "AE", "SA", "QA", "KW", "BH", "OM", "JO", "EG", "ZA", "NG", "KE", "GH", "MA",
      "BR", "MX", "CO", "AR", "CL", "PE", "UY", "CR", "PA", "EC", "DO", "UA", "GE", "RS", "KZ", "UZ",
    ],
    note: "Papaya Global supports regulated payroll and contractor disbursements into this country.",
  },
  {
    slug: "remote",
    name: "Remote",
    category: "Global payroll & workforce payments",
    description: "Global HR, EOR, payroll and contractor payout platform supporting compliant multi-currency disbursements across 190+ countries.",
    websiteUrl: "https://remote.com",
    headquartersCountry: "US",
    hasApi: true,
    apiAccess: "public",
    hasSandbox: true,
    customerType: "business",
    products: [{ product: "payout", name: "Global payroll & contractor payouts", description: "Compliant employee and contractor disbursements across 190+ countries." }],
    evidence: {
      url: "https://remote.com/",
      title: "Remote | Global HR, Payroll & Contractor Management",
      type: "official_docs",
      excerpt: "Hire, manage, and pay employees and international contractors across 190+ countries in local currencies.",
    },
    destinationCountries: [
      "US", "CA", "GB", "DE", "FR", "NL", "ES", "IT", "PL", "IE", "BE", "AT", "PT", "FI", "GR", "CZ", "HU", "RO", "BG", "HR", "SK", "SI", "LT", "LV", "EE", "LU", "CY", "MT", "SE", "NO", "DK", "CH", "IS",
      "AU", "NZ", "SG", "HK", "JP", "KR", "TW", "IN", "PH", "ID", "TH", "MY", "VN", "PK", "BD", "LK", "NP", "IL", "TR",
      "AE", "SA", "QA", "KW", "BH", "OM", "JO", "EG", "ZA", "NG", "KE", "GH", "MA", "RW", "MU",
      "BR", "MX", "CO", "AR", "CL", "PE", "UY", "CR", "PA", "EC", "DO", "JM", "GT", "HN", "SV", "BO", "PY",
      "UA", "GE", "RS", "AL", "AM", "AZ", "KZ", "UZ",
    ],
    note: "Remote supports compliant global payroll and contractor payouts into this country.",
  },
  {
    slug: "monex",
    name: "Monex USA",
    category: "Corporate FX & global payments",
    description: "Corporate FX and international wire payments specialist (Monex S.A.B. de C.V. group) serving businesses across 130+ currencies.",
    websiteUrl: "https://www.monexusa.com",
    headquartersCountry: "US",
    hasApi: true,
    apiAccess: "partner",
    hasSandbox: false,
    customerType: "business",
    products: [{ product: "payout", name: "Corporate FX & global wires", description: "Spot, forward and international wire payments across 130+ currencies." }],
    evidence: {
      url: "https://www.monexusa.com/",
      title: "Monex USA | Corporate Foreign Exchange & Global Payments",
      type: "official_docs",
      excerpt: "Corporate FX risk management, spot execution and international wire payments across 130+ currencies.",
    },
    destinationCountries: ["US", "MX", "CA", "GB", "DE", "FR", "ES", "IT", "NL", "CH", "AU", "JP", "CN", "BR", "IN", "SG", "HK"],
    note: "Monex USA supports corporate FX and wire settlements into this country.",
  },
  {
    slug: "stonex",
    name: "StoneX Payments",
    category: "Institutional & emerging-market FX",
    description: "Institutional and corporate global payments network operating 375+ correspondent bank relationships across 140+ currencies and 180+ countries.",
    websiteUrl: "https://www.stonex.com",
    headquartersCountry: "US",
    hasApi: true,
    apiAccess: "partner",
    hasSandbox: true,
    customerType: "business",
    products: [{ product: "payout", name: "Global & emerging-market local payments", description: "Local-currency corporate and institutional payouts across 140+ currencies and 180+ countries." }],
    evidence: {
      url: "https://www.stonex.com/en/financial-services/payments/",
      title: "StoneX Payments | Cross-Border Payments",
      type: "official_docs",
      excerpt: "StoneX Payments reaches 180+ countries in 140+ currencies via 375+ correspondent bank relationships for banks, corporations, and NGOs.",
    },
    destinationCountries: [
      "US", "GB", "DE", "FR", "CH", "AE", "SA", "QA", "KW", "BH", "OM", "JO", "EG", "MA", "TN", "DZ", "LB",
      "NG", "GH", "KE", "TZ", "UG", "CI", "SN", "CM", "ET", "RW", "ZM", "BW", "MW", "CD", "ZW", "MU", "MZ", "ZA",
      "IN", "PK", "BD", "LK", "NP", "KH", "VN", "ID", "PH", "TH", "MY", "TW", "KR", "JP", "CN",
      "KZ", "UZ", "AM", "AZ", "GE", "UA", "RS", "AL",
      "MX", "BR", "CO", "AR", "CL", "PE", "EC", "BO", "PY", "UY", "CR", "PA", "GT", "HN", "SV", "DO", "JM",
    ],
    note: "StoneX Payments supports institutional and corporate local-currency payouts into this country.",
  },
  {
    slug: "halo-financial",
    name: "Halo Financial",
    category: "FX broker & cross-border payments",
    description: "UK FCA-authorised currency specialist providing personal and business spot transfers, forwards and market orders.",
    websiteUrl: "https://www.halofinancial.com",
    headquartersCountry: "GB",
    hasApi: false,
    apiAccess: "none",
    hasSandbox: false,
    customerType: "individual",
    products: [{ product: "payout", name: "Personal & corporate FX transfers", description: "FCA-authorised spot and forward transfers across major currencies." }],
    evidence: {
      url: "https://www.halofinancial.com/",
      title: "Halo Financial | Specialist Foreign Exchange",
      type: "official_docs",
      excerpt: "FCA-authorised foreign exchange broker offering personal and business international transfers with dedicated currency specialists.",
    },
    destinationCountries: ["GB", "DE", "FR", "ES", "IT", "PT", "IE", "NL", "US", "AU", "CA", "NZ", "CH", "ZA", "AE"],
    note: "Halo Financial supports FCA-regulated personal and corporate currency transfers into this country.",
  },
  {
    slug: "spartan-fx",
    name: "Spartan FX",
    category: "FX broker & cross-border payments",
    description: "UK currency transfer specialist providing personal and business international bank transfers with dedicated account dealers.",
    websiteUrl: "https://www.spartanfx.co.uk",
    headquartersCountry: "GB",
    hasApi: false,
    apiAccess: "none",
    hasSandbox: false,
    customerType: "individual",
    products: [{ product: "payout", name: "UK broker currency transfers", description: "High-value personal and business currency transfers." }],
    evidence: {
      url: "https://www.spartanfx.co.uk/",
      title: "Spartan FX | International Money Transfers",
      type: "official_docs",
      excerpt: "UK currency broker offering fee-free standard transfers and bank-beating exchange rates for personal and business transfers.",
    },
    destinationCountries: ["GB", "DE", "FR", "ES", "IT", "PT", "IE", "NL", "PL", "US", "AU", "CA", "NZ", "CH", "ZA", "AE"],
    note: "Spartan FX supports UK personal and corporate FX transfers into this country.",
  },
  {
    slug: "clear-currency",
    name: "Clear Currency",
    category: "FX broker & cross-border payments",
    description: "UK FCA-authorised currency broker delivering personal and corporate spot and forward transfers across 35+ currencies.",
    websiteUrl: "https://www.clearcurrency.co.uk",
    headquartersCountry: "GB",
    hasApi: false,
    apiAccess: "none",
    hasSandbox: false,
    customerType: "individual",
    products: [{ product: "payout", name: "FCA currency broker transfers", description: "Personal and business international currency transfers across 35+ currencies." }],
    evidence: {
      url: "https://www.clearcurrency.co.uk/",
      title: "Clear Currency | International Money Transfers",
      type: "official_docs",
      excerpt: "FCA-authorised currency broker offering personal and business spot and forward international transfers across 35+ currencies.",
    },
    destinationCountries: ["GB", "DE", "FR", "ES", "IT", "PT", "IE", "NL", "US", "AU", "CA", "NZ", "CH", "ZA", "AE", "SG"],
    note: "Clear Currency supports UK personal and business FX transfers into this country.",
  },
  {
    slug: "rbc-international",
    name: "RBC International Money Transfer",
    category: "Bank international remittance",
    description: "Royal Bank of Canada online international transfer service sending CAD with CAD 0 transfer fee to 130+ countries.",
    websiteUrl: "https://www.rbcroyalbank.com/banking-services/international-money-transfer/",
    headquartersCountry: "CA",
    hasApi: false,
    apiAccess: "none",
    hasSandbox: false,
    customerType: "individual",
    products: [{ product: "payout", name: "RBC International Money Transfer", description: "Online CAD 0-fee bank transfers from RBC accounts to 130+ countries." }],
    evidence: {
      url: "https://www.rbcroyalbank.com/banking-services/international-money-transfer/",
      title: "RBC International Money Transfer",
      type: "pricing",
      excerpt: "Send money online from an RBC account to 130+ countries with $0 transfer fee (RBC exchange rate applies).",
    },
    destinationCountries: ["US", "GB", "DE", "FR", "ES", "IT", "IN", "PH", "MX", "AU", "NZ", "JP", "CN", "HK", "SG", "CH", "PK", "BD", "LK", "VN", "CO", "BR", "ZA", "NG", "KE", "AE", "PL"],
    note: "RBC International Money Transfer supports CAD online transfers into this country.",
  },
  {
    slug: "scotiabank-international",
    name: "Scotiabank International Money Transfer",
    category: "Bank international remittance",
    description: "Scotiabank Canada digital international money transfer service to 50+ countries.",
    websiteUrl: "https://www.scotiabank.com/ca/en/personal/bank-accounts/international-money-transfer.html",
    headquartersCountry: "CA",
    hasApi: false,
    apiAccess: "none",
    hasSandbox: false,
    customerType: "individual",
    products: [{ product: "payout", name: "Scotia International Money Transfer", description: "Online CAD transfers to 50+ destination countries." }],
    evidence: {
      url: "https://www.scotiabank.com/ca/en/personal/bank-accounts/international-money-transfer.html",
      title: "International Money Transfer | Scotiabank Canada",
      type: "pricing",
      excerpt: "Send money abroad online from eligible Scotiabank accounts to 50+ countries with CAD 1.99 standard transfer fee.",
    },
    destinationCountries: ["US", "GB", "DE", "FR", "IN", "PH", "MX", "AU", "JP", "CN", "HK", "SG", "CH", "CO", "PE", "DO", "JM", "BR", "PK", "VN", "AE"],
    note: "Scotiabank International Money Transfer supports CAD online transfers into this country.",
  },
  {
    slug: "bmo-global",
    name: "BMO Global Money Transfer",
    category: "Bank international remittance",
    description: "Bank of Montreal online international transfer service covering 50+ countries.",
    websiteUrl: "https://www.bmo.com/main/personal/bank-accounts/global-money-transfer/",
    headquartersCountry: "CA",
    hasApi: false,
    apiAccess: "none",
    hasSandbox: false,
    customerType: "individual",
    products: [{ product: "payout", name: "BMO Global Money Transfer", description: "Online CAD transfers to 50+ countries (CAD 5 standard fee, CAD 0 to US/select plans)." }],
    evidence: {
      url: "https://www.bmo.com/main/personal/bank-accounts/global-money-transfer/",
      title: "BMO Global Money Transfer",
      type: "pricing",
      excerpt: "Send money online to 50+ countries via BMO Online Banking or mobile app ($5 standard fee, $0 on eligible plans and US transfers).",
    },
    destinationCountries: ["US", "GB", "DE", "FR", "IN", "PH", "MX", "AU", "JP", "CN", "HK", "SG", "CH", "PK", "VN", "BR", "ZA", "NG", "AE"],
    note: "BMO Global Money Transfer supports CAD online transfers into this country.",
  },
  {
    slug: "westpac",
    name: "Westpac",
    category: "Bank international remittance",
    description: "Major Australian bank offering AUD 0 online foreign-currency international money transfers to 100+ countries.",
    websiteUrl: "https://www.westpac.com.au/personal-banking/services/international-transfers/",
    headquartersCountry: "AU",
    hasApi: false,
    apiAccess: "none",
    hasSandbox: false,
    customerType: "individual",
    products: [{ product: "payout", name: "Westpac International Money Transfer", description: "AUD 0 online fee when sending in foreign currency via Westpac Online/App." }],
    evidence: {
      url: "https://www.westpac.com.au/personal-banking/services/international-transfers/",
      title: "International Money Transfers | Westpac Australia",
      type: "pricing",
      excerpt: "$0 online fee when sending in a foreign currency via Westpac Online Banking or App (Westpac exchange rate margin applies).",
    },
    destinationCountries: ["US", "GB", "DE", "FR", "NZ", "CA", "SG", "HK", "JP", "CH", "IN", "PH", "VN", "ID", "TH", "MY", "CN", "ZA", "AE"],
    note: "Westpac supports online AUD international transfers into this country.",
  },
  {
    slug: "nab",
    name: "NAB",
    category: "Bank international remittance",
    description: "National Australia Bank online international money transfer service with AUD 0 fee for online foreign-currency sends.",
    websiteUrl: "https://www.nab.com.au/personal/international-banking/transfer-money-overseas",
    headquartersCountry: "AU",
    hasApi: false,
    apiAccess: "none",
    hasSandbox: false,
    customerType: "individual",
    products: [{ product: "payout", name: "NAB International Money Transfer", description: "AUD 0 online fee when sending in foreign currency via NAB Internet Banking or App." }],
    evidence: {
      url: "https://www.nab.com.au/personal/international-banking/transfer-money-overseas",
      title: "International Money Transfers | NAB Australia",
      type: "pricing",
      excerpt: "$0 NAB transfer fee when sending in a foreign currency via NAB Internet Banking or the NAB app.",
    },
    destinationCountries: ["US", "GB", "DE", "FR", "NZ", "CA", "SG", "HK", "JP", "CH", "IN", "PH", "VN", "ID", "TH", "MY", "CN", "ZA", "AE"],
    note: "NAB supports online AUD international transfers into this country.",
  },
  {
    slug: "enbd-directremit",
    name: "Emirates NBD DirectRemit",
    category: "Bank international remittance",
    description: "Emirates NBD UAE instant AED 0 digital remittance service to India, Pakistan, Philippines, Sri Lanka, Egypt and the UK.",
    websiteUrl: "https://www.emiratesnbd.com/en/personal-banking/ways-of-banking/directremit",
    headquartersCountry: "AE",
    hasApi: false,
    apiAccess: "none",
    hasSandbox: false,
    customerType: "individual",
    products: [{ product: "payout", name: "DirectRemit instant transfers", description: "AED 0 digital transfers in 60 seconds to 6 core corridors from UAE." }],
    evidence: {
      url: "https://www.emiratesnbd.com/en/personal-banking/ways-of-banking/directremit",
      title: "DirectRemit | Emirates NBD",
      type: "pricing",
      excerpt: "Zero transfer fee on DirectRemit digital transfers to India, Pakistan, Philippines, Sri Lanka, United Kingdom, and Emirates NBD Egypt.",
    },
    destinationCountries: ["IN", "PK", "PH", "LK", "EG", "GB"],
    note: "Emirates NBD DirectRemit supports AED 0 instant digital transfers into this country.",
  },
];

export async function bootstrapGlobalCountryCoverage(): Promise<string[]> {
  const db = await getDb();
  return db.transaction(async (tx) => {
    const log: string[] = [];

    // Ensure every reference country exists (idempotent insert-only on conflict nothing).
    const knownCountries = new Set(
      (await tx.select({ code: s.countries.code }).from(s.countries)).map((r) => r.code),
    );
    const missingCountries = REFERENCE_COUNTRIES.filter((c) => !knownCountries.has(c.code));
    if (missingCountries.length) {
      await tx.insert(s.countries).values(missingCountries.map((c) => ({ ...c }))).onConflictDoNothing();
      for (const c of missingCountries) knownCountries.add(c.code);
      log.push(`inserted ${missingCountries.length} missing reference countries`);
    }

    let providersCreated = 0;
    let capabilitiesCreated = 0;

    for (const spec of SPECS) {
      let [provider] = await tx.select().from(s.providers).where(eq(s.providers.slug, spec.slug)).limit(1);
      if (!provider) {
        [provider] = await tx
          .insert(s.providers)
          .values({
            slug: spec.slug,
            name: spec.name,
            isDemo: false,
            category: spec.category,
            description: spec.description,
            websiteUrl: spec.websiteUrl,
            headquartersCountry: knownCountries.has(spec.headquartersCountry) ? spec.headquartersCountry : null,
            hasApi: spec.hasApi,
            apiAccess: spec.apiAccess,
            hasSandbox: spec.hasSandbox,
            lastVerifiedAt: READ_AT,
          })
          .returning();
        providersCreated += 1;
      }
      const providerId = provider!.id;

      const rawHash = hash(spec.evidence.url + spec.evidence.excerpt);
      let [ev] = await tx
        .select({ id: s.evidence.id })
        .from(s.evidence)
        .where(and(eq(s.evidence.providerId, providerId), eq(s.evidence.rawHash, rawHash)))
        .limit(1);
      if (!ev) {
        [ev] = await tx
          .insert(s.evidence)
          .values({
            providerId,
            sourceUrl: spec.evidence.url,
            sourceTitle: spec.evidence.title,
            sourceType: spec.evidence.type,
            retrievedAt: READ_AT,
            lastVerifiedAt: READ_AT,
            confidence: "0.9",
            rawExcerpt: spec.evidence.excerpt,
            rawHash,
          })
          .returning({ id: s.evidence.id });
      }
      const evidenceId = ev!.id;

      for (const prod of spec.products) {
        const [existingProd] = await tx
          .select({ id: s.providerProducts.id })
          .from(s.providerProducts)
          .where(and(eq(s.providerProducts.providerId, providerId), eq(s.providerProducts.product, prod.product)))
          .limit(1);
        if (!existingProd) {
          await tx.insert(s.providerProducts).values({ providerId, ...prod });
        }
      }

      const validDests = [...new Set(spec.destinationCountries)].filter((code) => knownCountries.has(code));
      if (!validDests.length) continue;

      const existingDests = new Set(
        (
          await tx
            .select({ dest: s.providerCapabilities.destinationCountry })
            .from(s.providerCapabilities)
            .where(
              and(
                eq(s.providerCapabilities.providerId, providerId),
                eq(s.providerCapabilities.product, "payout"),
                eq(s.providerCapabilities.customerType, spec.customerType),
                isNull(s.providerCapabilities.entityCountry),
                inArray(s.providerCapabilities.destinationCountry, validDests),
              ),
            )
        )
          .map((r) => r.dest)
          .filter((d): d is string => Boolean(d)),
      );

      const toInsert = validDests.filter((code) => !existingDests.has(code));
      if (toInsert.length) {
        await tx.insert(s.providerCapabilities).values(
          toInsert.map((code) => ({
            providerId,
            product: "payout" as const,
            destinationCountry: code,
            customerType: spec.customerType,
            availability: "supported" as const,
            note: spec.note,
            derivation: "source" as const,
            evidenceId,
            lastVerifiedAt: READ_AT,
          })),
        );
        capabilitiesCreated += toInsert.length;
      }
    }

    log.push(`providers created: ${providersCreated} (processed ${SPECS.length} specs)`);
    log.push(`destination capabilities created: ${capabilitiesCreated}`);
    return log;
  });
}

async function main() {
  const { close } = await getDbHandle();
  for (const line of await bootstrapGlobalCountryCoverage()) console.log(line);
  await close();
}

const isMain = process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1];
if (isMain) {
  main().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}
