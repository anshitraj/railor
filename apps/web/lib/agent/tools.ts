import "server-only";
import { findPartners, PARTNER_REGISTERS } from "./partners";
import { DIRECTORY_NEEDS, isDirectoryListing, searchDirectories } from "./directories";
import { findGateways } from "./gateway-search";
import { businessEmails, contactPages, isMissingPage, knownCompany, searchDirectory } from "./contacts";
import { loadDirectoryCatalog } from "../provider-directory-catalog";
import { tregRoleEmails } from "./treg";
import { INDIA_RECEIVING_PRODUCTS, registrableDomain, type CustomerContext } from "@railor/core";
import { getDb, organizations, providers } from "@railor/database";
import { eq } from "drizzle-orm";
import { hasApprovedBusinessAccess } from "../workspace-profile";
import { DISCOVERED_PROVIDERS } from "../corridor-discovery";
import { RAILOR_TOOLS, ToolError, callRailorTool, isRailorTool } from "../railor-tools";
import { loadRateHistory, HISTORY_RANGES, type HistoryDays } from "../rate-history";
import { loadProviderHistory, PROVIDER_HISTORY_RANGES, type ProviderHistoryDays } from "../provider-history";
import type { EvidenceKind, EvidenceLedger } from "./evidence";
import { collectComparison } from "./price-comparison";
import type { FunctionDeclaration } from "./gemini";
import {
  calculateGlobalTransferCosts,
  getCorridorIntelligence,
} from "./global-corridors";
import {
  buildProviderProfile,
  calculateIndiaRemittanceTaxes,
  computeFxAnalytics,
  queryRegulatoryAlerts,
  searchRailorGuides,
  type IndiaRemittancePurpose,
} from "./knowledge";
import { communitySearch, exaRegulatorySearch, exaSearch, readPage, type SearchHit } from "./web";

/**
 * The tools each kind of worker agent may call.
 *   - `railor`: live/published Railor prices, multi-amount break-even tiers,
 *     unified first-party provider dossiers (limits, fees, KYC docs/verifiers,
 *     active ED/FEMA/RBI alerts), all 21 Railor editorial guides, deterministic
 *     FX analytics, stablecoin off-ramps + live DEX EURC swaps, and history.
 *   - `web`: Exa-first neural web search, official regulator/tax search
 *     (`livecrawl: "preferred"`), recent news, and fast full-page reader.
 *   - `community`: dual-engine Exa (Trustpilot, TechnoFino, Quora, HN,
 *     IndieHackers) + Firecrawl (Reddit) in parallel.
 *
 * Every result is recorded in the evidence ledger before the model sees it,
 * and identical tool calls within one run are memoized to avoid wasted work.
 */

export type WorkerKind = "railor" | "web" | "community";

export interface ToolContext {
  organizationId: string | null;
  ledger: EvidenceLedger;
  signal?: AbortSignal;
  /** Per-run exact-call memoization cache so workers never repeat the same call. */
  cache?: Map<string, ToolOutcome>;
  /** Optional subject provider/company (auto-passed for Sunday competitive intelligence) to pre-compute exact pairwise deltas vs competitors. */
  subjectCompany?: string | null;
}

export interface ToolOutcome {
  /** What the model reads (clipped to MODEL_LIMIT). */
  response: Record<string, unknown>;
  /** Optional unclipped structured payload for deterministic fast-path preview/finding builders (never sent to the model). */
  data?: unknown;
  /** One line for the person watching, e.g. "Searching Reddit & Trustpilot: wise india held". */
  label: string;
  evidenceIds: string[];
}

const MODEL_LIMIT = 28_000;
const EVIDENCE_LIMIT = 90_000;
const clip = (text: string, max: number) => (text.length > max ? `${text.slice(0, max)}…[cut]` : text);

/* -------------------------------------------------------------------------- */
/* Declarations                                                                */
/* -------------------------------------------------------------------------- */

// check_provider_price is the free API tier; the in-app agent already has the full comparison.
const railorDeclarations: FunctionDeclaration[] = RAILOR_TOOLS.filter((tool) => tool.name !== "check_provider_price").map((tool) => ({
  name: tool.name,
  description: tool.description,
  parameters: JSON.parse(JSON.stringify(tool.inputSchema)) as Record<string, unknown>,
}));

const intelligenceDeclarations: FunctionDeclaration[] = [
  {
    name: "compare_price_tiers",
    description:
      "Compare the SAME corridor across 2 to 4 different transfer amounts in parallel (e.g. [100, 1000, 10000] or [1000, 5000, 25000]) to find exact break-even inflection points, non-promo leaders, direct-live leaders, excluded first-transfer promos, and partial reference schedules. Always prefer this over calling compare_prices multiple times. Pass focus_providers (e.g. ['wise', 'skydo', 'instarem']) so key companies are ALWAYS included with their exact rank and gap even if they rank outside top 8 or are partial.",
    parameters: {
      type: "object",
      required: ["source_currency", "destination_currency", "amounts"],
      properties: {
        source_currency: { type: "string", description: "ISO 4217, e.g. USD" },
        destination_currency: { type: "string", description: "ISO 4217, e.g. INR" },
        amounts: { type: "array", items: { type: "number" }, description: "2 to 4 amounts in source currency, sorted low to high" },
        destination_country: { type: "string", description: "ISO 3166-1 alpha-2, e.g. IN" },
        include_market: { type: "boolean" },
        focus_providers: {
          type: "array",
          items: { type: "string" },
          description: "Optional provider slugs to guarantee inclusion in every tier (e.g. the user's company and named rivals).",
        },
        context: {
          type: "object",
          properties: {
            profile: { type: "string", enum: ["business", "freelancer", "sole_proprietor", "personal"] },
            country: { type: "string" },
            direction: { type: "string", enum: ["send", "receive"] },
            purpose: { type: "string", enum: ["services", "goods", "salary", "personal"] },
            payment_method: { type: "string", enum: ["local_bank", "wire", "card", "transfer_service"] },
          },
          required: ["profile", "country", "direction", "purpose"],
        },
      },
    },
  },
  {
    name: "get_provider_profile",
    description:
      "Unified first-party Railor dossier for ONE provider: published per-currency transfer limits (e.g. Wise INR/USD/SGD/AUD/CAD caps), fee rules, tax treatment (including US 1% cash remittance tax), delivery speed, country-specific KYC documents, exact approval times, named KYC verification partners, active ED/FEMA/RBI regulatory alerts, and official source URLs. Use this FIRST for any question about limits, KYC, safety, or a specific provider.",
    parameters: {
      type: "object",
      required: ["provider"],
      properties: {
        provider: { type: "string", description: "Provider slug, e.g. wise, remitly, skydo, dashx, infinity, zendt, dodo-payments, aspora, revolut, atlantic-money, paypal, xoom" },
        from: { type: "string", description: "Optional source currency ISO 4217, e.g. USD" },
        to: { type: "string", description: "Optional destination currency ISO 4217, e.g. INR" },
        profile: { type: "string", enum: ["personal", "freelancer", "sole_proprietor", "business"] },
        country: { type: "string", description: "ISO 3166-1 alpha-2 of the user, e.g. IN, US, GB, SG" },
        direction: { type: "string", enum: ["send", "receive"] },
      },
    },
  },
  {
    name: "search_railor_guides",
    description:
      "Search Railor's 21 verified, live-checked knowledge guides (updated Dec 2026) covering FY 2026-27 India LRS ($250k) & Union Budget 2026 TCS slabs (0% Sec 80E loan, 2% self-funded study/medical > ₹10L, 20% general > ₹10L), NRE/NRO/FCNR(B) repatriation (USD 1M, Form 15CA/15CB), SWIFT OUR/SHA/BEN, country bank codes (ABA/Sort Code/IBAN/BSB/IFSC/CLABE/Transit), HDFC/ICICI/SBI LRS wire fees, Flywire/Convera vs banks, RBI AD-I/AD-II/FFMC/PA-CB safety, and Indian freelancer e-FIRA/GST LUT/purpose codes. Fast and verified — call this FIRST on rule, tax, banking-code, and corridor-process questions.",
    parameters: {
      type: "object",
      required: ["query"],
      properties: {
        query: { type: "string", description: "Keywords, e.g. 'India LRS TCS 2026 education loan', 'NRE NRO Form 15CB repatriation', 'SWIFT OUR SHA BEN', 'Canada GIC 20635 Flywire'" },
        limit: { type: "number", description: "1 to 3 guides (default 2)" },
      },
    },
  },
  {
    name: "get_regulatory_alerts",
    description:
      "Check Railor's verified compliance database and live enforcement alerts (e.g., ED FEMA raids on Dodo Payments, Aspora, Mudrex/Saber, WazirX freeze, plus RBI/FCA/FinCEN/MAS/AUSTRAC licensing regimes) for a provider, country, or currency.",
    parameters: {
      type: "object",
      properties: {
        provider: { type: "string", description: "Optional provider slug" },
        country: { type: "string", description: "Optional ISO alpha-2 country, e.g. IN, US, GB" },
        currency: { type: "string", description: "Optional ISO currency, e.g. INR, USD" },
        alerts_only: { type: "boolean", description: "Set true to list only active enforcement/compliance alerts" },
      },
    },
  },
  {
    name: "calculate_india_remittance_taxes",
    description:
      "Deterministic FY 2026-27 India outbound remittance tax calculator: computes exact Section 206C(1G) LRS TCS (0% Sec 80E loan, 2% self-funded education/medical above ₹10L, 20% gift/other LRS above ₹10L, plus exact even or asymmetric multi-PAN splits via pan_allocations with TCS savings and extra GST delta), exact CGST Rule 32(2)(b) forex conversion GST slab, 18% GST on bank wire commission, and Section 194S 1% VDA TDS. ALWAYS call this in ONE call (passing pan_allocations when remitters have different amounts or prior LRS) instead of doing mental arithmetic.",
    parameters: {
      type: "object",
      required: ["amount_inr", "purpose"],
      properties: {
        amount_inr: { type: "number", description: "Gross INR remittance amount (e.g. 1500000 for ₹15 lakh, 800000 for ₹8 lakh)" },
        purpose: {
          type: "string",
          enum: ["education_loan_80e", "education_self_funded", "medical", "gift_or_other_lrs", "tour_package", "vda_crypto"],
          description: "Remittance purpose category under FY 2026-27 rules",
        },
        prior_lrs_used_inr: { type: "number", description: "Optional prior FY 2026-27 LRS already used under the primary PAN (default 0)" },
        num_pans: { type: "number", description: "Optional number of remitters/PANs splitting the remittance (e.g. 2 for spouse/parents; automatically computes optimal split when prior_lrs_used_inr > 0)" },
        pan_allocations: {
          type: "array",
          description: "Optional exact per-PAN split amounts & prior LRS (e.g. [{ label: 'Primary', amount_inr: 500000, prior_lrs_used_inr: 700000 }, { label: 'Spouse', amount_inr: 1000000, prior_lrs_used_inr: 0 }]).",
          items: {
            type: "object",
            required: ["amount_inr"],
            properties: {
              label: { type: "string" },
              amount_inr: { type: "number" },
              prior_lrs_used_inr: { type: "number" },
            },
          },
        },
        bank_fee_inr: { type: "number", description: "Optional base bank wire fee in INR (e.g. 1000) to compute exact 18% GST total" },
      },
    },
  },
  {
    name: "get_corridor_intelligence",
    description:
      "Railor's verified first-party Global Corridor Intelligence Atlas covering 30 major economies (US, UK, EU/SEPA, Japan, UAE, Saudi Arabia, Singapore, Malaysia, Philippines, China, Hong Kong, Indonesia, Vietnam, Thailand, South Korea, Brazil, Mexico, Colombia, Nigeria, Kenya, Ghana, South Africa, Pakistan, Switzerland, Canada, Australia, New Zealand, Poland, Turkey, India). Returns exact domestic payment rails & instant caps (SEPA Instant Reg 2024/886, UK FPS, PayNow–DuitNow S$1k/RM3k cap, BSP InstaPay ₱50k cap vs PESONet, Saudi SARIE SAR 20k, China Alipay/WeChat CNY 50k/tx, Kenya M-Pesa KES 250k/tx & 500k wallet balance vs PesaLink, Indonesia BI-FAST Rp 250M, Vietnam NAPAS 247 VND 500M, Thailand PromptPay, Colombia Bre-B 1,000 UVB, Ghana GIP, Turkey FAST TRY 300k, Mexico SPEI/CLABE, Brazil Pix/CPF/CNPJ, Nigeria NIP/NUBAN), exact 2025–2026 statutory taxes & FX controls (US 2026 1% cash excise, Brazil IOF 0% export vs 0.38% personal vs 3.5% outbound, UAE 5% VAT, Saudi 15% ZATCA VAT, South Africa April 2026 SARB R2M SDA vs R10M FIA + SARS AIT, South Korea MOEF ORIS + $50k expat vs $100k resident, Pakistan PRI $200 / Pasban / RDA, China SAFE $50k quota), enforcement alerts (Poland KNF Conotoxia/Cinkciarz license revocation, Nigeria Binance NGN halt), and Wise outbound availability caveats (SAR/ZAR/KRW unsupported). ALWAYS call this on Turn 1 for EVERY non-trivial corridor question!",
    parameters: {
      type: "object",
      properties: {
        from_country: { type: "string", description: "ISO 3166-1 alpha-2 origin country, e.g. GB, US, JP, AE, SA, SG, CH, CA, PT, ZA, KR, HK, AU, DE" },
        to_country: { type: "string", description: "ISO 3166-1 alpha-2 destination country, e.g. DE, PL, MX, GB, PH, MY, BR, NG, KE, PK, CN, ID, VN, TH, CO, GH, TR, AU, NZ" },
        from_currency: { type: "string", description: "ISO 4217 source currency, e.g. GBP, USD, JPY, AED, SAR, ZAR, KRW, HKD, SGD, CHF, CAD, AUD, EUR, NZD" },
        to_currency: { type: "string", description: "ISO 4217 destination currency, e.g. EUR, PLN, MXN, GBP, PHP, MYR, BRL, NGN, KES, PKR, CNY, IDR, VND, THB, COP, GHS, TRY, AUD" },
      },
    },
  },
  {
    name: "calculate_global_transfer_costs",
    description:
      "Deterministic calculator for non-India transfer taxes, VAT on fees, weekend markups, flat-fee vs % break-even, and wallet balance/transaction cap overflow checks (Brazil IOF 0%/0.38%/1.1%/3.5%; UAE 5% VAT; Saudi 15% ZATCA VAT; US 1% cash excise; Revolut/weekend surcharges; flat vs % break-even; M-Pesa/Alipay/GCash wallet overflow & max existing balance headroom). Call this instead of doing mental arithmetic so every printed figure is 100% verified!",
    parameters: {
      type: "object",
      required: ["amount", "currency", "scenario"],
      properties: {
        amount: { type: "number", description: "Transfer amount (or incoming destination amount for wallet_cap_check)" },
        currency: { type: "string", description: "ISO 4217 currency code, e.g. GBP, USD, AED, SAR, CHF, BRL, KES, CNY, PHP" },
        scenario: {
          type: "string",
          enum: ["brazil_iof", "uae_vat_fee", "saudi_vat_fee", "us_cash_excise", "flat_vs_pct_breakeven", "weekend_markup", "wallet_cap_check"],
        },
        brazil_flow: { type: "string", enum: ["export_inflow", "personal_inflow", "outbound_general", "outbound_investment"] },
        base_fee: { type: "number", description: "For uae_vat_fee / saudi_vat_fee: base service fee before VAT (e.g. 10, 15, or 20)" },
        flat_fee: { type: "number", description: "For flat_vs_pct_breakeven: flat fee amount (e.g. 3 for Atlantic Money £3)" },
        pct_rate: { type: "number", description: "Percentage fee rate (e.g. 0.33 for 0.33%, or 1 for 1% fair-usage fee)" },
        free_allowance: { type: "number", description: "For weekend_markup: monthly free FX allowance (e.g. 1000 GBP or 1250 CHF)" },
        weekend_pct: { type: "number", description: "For weekend_markup: weekend surcharge % (e.g. 1 for 1% Standard or 0.5 for Plus)" },
        existing_balance: { type: "number", description: "For wallet_cap_check: recipient's existing wallet balance (e.g. 150000 KES)" },
        tx_cap: { type: "number", description: "For wallet_cap_check: single-transaction cap (e.g. 250000 KES or 50000 CNY/PHP)" },
        wallet_cap: { type: "number", description: "For wallet_cap_check: max cumulative wallet balance cap (e.g. 500000 KES)" },
      },
    },
  },
];

const historyDeclarations: FunctionDeclaration[] = [
  {
    name: "fx_history",
    description:
      "Daily mid-market exchange rate for a currency pair over the last 7, 30, 90 or 365 days PLUS deterministic Aladdin-grade analytics: latest rate, period high & low with exact dates, period mean, % change, 0-100 percentile rank in range, directional timing signal, and realized volatility.",
    parameters: {
      type: "object",
      required: ["from", "to"],
      properties: {
        from: { type: "string", description: "ISO 4217, e.g. USD" },
        to: { type: "string", description: "ISO 4217, e.g. INR" },
        days: { type: "number", description: `One of ${HISTORY_RANGES.bank.join(", ")}` },
      },
    },
  },
  {
    name: "provider_price_history",
    description: "What arrived through each provider on each day Railor priced this pair, beside the mid-market value. Use it for trends: who got cheaper, who raised fees.",
    parameters: {
      type: "object",
      required: ["from", "to", "amount"],
      properties: {
        from: { type: "string" },
        to: { type: "string" },
        amount: { type: "number" },
        profile: { type: "string", enum: ["business", "freelancer", "sole_proprietor", "personal"] },
        days: { type: "number", description: `One of ${PROVIDER_HISTORY_RANGES.join(", ")}` },
      },
    },
  },
];

const webDeclarations: FunctionDeclaration[] = [
  {
    name: "web_search",
    description:
      "Search the web via Exa (neural search with focused highlights & optional live crawl). Best for provider fee schedules, exact limits, help-centre conditions, and facts Railor does not hold.",
    parameters: {
      type: "object",
      required: ["query"],
      properties: {
        query: { type: "string", description: "A natural search query. Never include a person's name, email or account number." },
        domains: { type: "array", items: { type: "string" }, description: "Only these sites, e.g. [\"wise.com\"] for a provider's own pages." },
        fresh: { type: "boolean", description: "Set true to prefer live-crawled pages for current fees, rates, or 2026 rules." },
        num_results: { type: "number" },
      },
    },
  },
  {
    name: "regulatory_search",
    description:
      "Exa search scoped strictly to official regulators, tax authorities, and primary banking/provider docs (RBI, Income Tax India, ED, FCA, CFPB, FinCEN, IRS, MAS, HMRC, HDFC/ICICI/SBI, Wise, Remitly) with live crawl preferred. Use this FIRST for tax, FEMA, LRS, licensing, or compliance verification.",
    parameters: {
      type: "object",
      required: ["query"],
      properties: {
        query: { type: "string" },
        region: {
          type: "string",
          enum: ["IN", "US", "UK", "EU", "PL", "JP", "SG", "MY", "AE", "SA", "PH", "CN", "KR", "PK", "ID", "VN", "TH", "BR", "MX", "CO", "NG", "KE", "GH", "ZA", "CH", "CA", "AU", "NZ", "TR", "GLOBAL"],
          description: "Jurisdiction to focus official regulator, central-bank, and tax domains on",
        },
        extra_domains: { type: "array", items: { type: "string" }, description: "Optional extra first-party domains to include" },
      },
    },
  },
  {
    name: "news_search",
    description: "Recent news via Exa (last 180 days): provider launches, closures, ED/RBI/FCA enforcement actions, fee hikes, and regulatory updates.",
    parameters: { type: "object", required: ["query"], properties: { query: { type: "string" } } },
  },
];

const readDeclaration: FunctionDeclaration = {
  name: "read_page",
  description: "Read one web page in full via Exa live crawl (Firecrawl fallback). Use selectively on the 1–2 highest-value primary URLs when search highlights don't already contain the exact table or rule.",
  parameters: { type: "object", required: ["url"], properties: { url: { type: "string" } } },
};

const communityDeclaration: FunctionDeclaration = {
  name: "community_search",
  description:
    "Dual-engine real user research: searches BOTH Reddit (via Firecrawl) AND Trustpilot + region-matched finance forums (MoneySavingExpert UK, HardwareZone SG/MY, RedFlagDeals CA, Whirlpool AU, TechnoFino IN) + Quora, Hacker News & IndieHackers (via Exa) in parallel in a single call. Surfaces held transfers, surprise SWIFT deductions, freezes, real settlement times, and support patterns.",
  parameters: {
    type: "object",
    required: ["query"],
    properties: {
      query: { type: "string", description: "Short natural query, e.g. \"atlantic money vs wise uk eur delay review\" or \"skydo vs wise india freelancer delay review\". No personal details." },
      sites: { type: "array", items: { type: "string" }, description: "Optional site override; omit to search Reddit + Trustpilot + region-matched finance forums + Quora + HN in parallel." },
      recent: { type: "string", enum: ["month", "year", "any"] },
    },
  },
};

const partnerDeclaration: FunctionDeclaration = {
  name: "find_partners",
  description:
    "Companies Railor checked by hand that can collect, pay out or on/off-ramp in a market: services, rails, whether the market regulator's register lists them, published fees and limits, the company's published business contact, and source pages. Call this FIRST for any question about who can do payments in a country. When it returns no checked market, research the web instead and say the market is not checked yet.",
  parameters: {
    type: "object",
    properties: {
      country: { type: "string", description: "ISO 3166-1 alpha-2 market, e.g. CD for DR Congo, IL for Israel" },
      currency: { type: "string", description: "ISO 4217, e.g. CDF" },
      service: { type: "string", enum: ["collect", "payout", "onramp", "offramp"], description: "Omit to list every service." },
    },
  },
};

const directoryDeclaration: FunctionDeclaration = {
  name: "search_directory",
  description:
    "Railor's provider directory: banks, transfer apps, payment APIs, exchanges and on/off-ramps with website, category, recorded countries and currencies, ramp support and whether it has an API. Give at least one of name, country, currency or service. A recorded country is not a licence or a promise of service there.",
  parameters: {
    type: "object",
    properties: {
      name: { type: "string", description: "Company name or part of it" },
      country: { type: "string", description: "ISO 3166-1 alpha-2, e.g. IL" },
      currency: { type: "string", description: "ISO 4217, e.g. ILS" },
      service: { type: "string", enum: ["onramp", "offramp"] },
    },
  },
};

const contactDeclaration: FunctionDeclaration = {
  name: "find_company_contact",
  description:
    "How to reach ONE company for business: reads its own website's contact, sales and partner pages and returns the shared business addresses and pages found there. Never returns a named person. Call it once per company. When it knows no website, search the web for the official site and call it again with website.",
  parameters: {
    type: "object",
    required: ["company"],
    properties: {
      company: { type: "string", description: "Company name, e.g. pawaPay" },
      website: { type: "string", description: "The company's official website, only when Railor holds none" },
    },
  },
};

const gatewayDeclaration: FunctionDeclaration = {
  name: "find_gateways",
  description:
    "Payment gateways Railor checked by hand, for taking money from customers: fee per payment method (UPI, cards, netbanking or bank transfer, M-Pesa and mobile money, foreign cards), tax on the fee, settlement time, payout fees where published, published rules for trading or prop firms, and source pages. Markets checked: IN, GB, NG, KE, GH, ZA and GLOBAL (selling worldwide). Call this FIRST for any question about gateways, UPI or mobile money acceptance, card processing, merchant fees or settlement times. Pass what the business does so restrictions come back.",
  parameters: {
    type: "object",
    properties: {
      countries: { type: "array", items: { type: "string" }, description: "ISO 3166-1 alpha-2 markets where customers pay, e.g. [\"IN\",\"KE\"]; GLOBAL for selling worldwide. Omit for every checked market." },
      business: { type: "string", description: "What the merchant does, e.g. \"prop trading firm\" or \"SaaS\"" },
    },
  },
};

const partnerDirectoryDeclaration: FunctionDeclaration = {
  name: "search_partner_directories",
  description:
    "Searches public partner directories live: the Circle Alliance Directory (about 1,500 companies in stablecoin payments, ramps, payouts, wallets, cards, banking and compliance) plus Visa, Mastercard, Open Banking Tracker or Fireblocks pages for the topic you name. Use it to find providers for any building block, and to find companies that could become the user's customers or partners. Each listing is written by the company itself and nobody has checked it. Call it once per need.",
  parameters: {
    type: "object",
    required: ["need"],
    properties: {
      need: { type: "string", description: "What the listed company should do, in plain words, e.g. \"stablecoin off-ramp to local bank accounts\" or \"wallet or neobank that pays out to Africa\". Never the user's name or email." },
      country: { type: "string", description: "Market as an ISO code, country name or region, e.g. NG, Israel, LatAm" },
      topic: { type: "string", enum: [...DIRECTORY_NEEDS], description: "Adds the directories that specialise in this. buyers = companies that could buy from the user." },
    },
  },
};

export function declarationsFor(kind: WorkerKind, product?: "metabolic" | "sunday"): FunctionDeclaration[] {
  const sunday = product === "sunday";
  if (kind === "railor") return [...(sunday ? [gatewayDeclaration, partnerDeclaration, partnerDirectoryDeclaration, directoryDeclaration, contactDeclaration] : []), ...intelligenceDeclarations, ...railorDeclarations, ...historyDeclarations];
  if (kind === "web") return [...(sunday ? [partnerDirectoryDeclaration, contactDeclaration] : []), ...webDeclarations, readDeclaration];
  return [communityDeclaration, readDeclaration];
}

/* -------------------------------------------------------------------------- */
/* Official domain recognition                                                 */
/* -------------------------------------------------------------------------- */

const REGULATOR_DOMAINS = [
  "rbi.org.in",
  "incometax.gov.in",
  "enforcementdirectorate.gov.in",
  "dgft.gov.in",
  "fca.org.uk",
  "bankofengland.co.uk",
  "fscs.org.uk",
  "legislation.gov.uk",
  "gov.uk",
  "wearepay.uk",
  "ecb.europa.eu",
  "eur-lex.europa.eu",
  "eba.europa.eu",
  "consumerfinance.gov",
  "fincen.gov",
  "irs.gov",
  "mas.gov.sg",
  "abs.org.sg",
  "bnm.gov.my",
  "centralbank.ae",
  "tax.gov.ae",
  "bsp.gov.ph",
  "bcb.gov.br",
  "planalto.gov.br",
  "banxico.org.mx",
  "cbn.gov.ng",
  "sec.gov.ng",
  "fsa.go.jp",
  "boj.or.jp",
  "nta.go.jp",
  "finma.ch",
  "six-group.com",
  "sec.gov",
  "fintrac-canafe.gc.ca",
  "fintrac-canafe.canada.ca",
  "canada.ca",
  "austrac.gov.au",
  "ato.gov.au",
  "asic.gov.au",
  "rba.gov.au",
  "resbank.co.za",
  "sars.gov.za",
  "fsca.co.za",
  "centralbank.go.ke",
  "safaricom.co.ke",
  "knf.gov.pl",
  "nbp.pl",
  "sama.gov.sa",
  "zatca.gov.sa",
  "safe.gov.cn",
  "pbc.gov.cn",
  "moef.go.kr",
  "bok.or.kr",
  "fss.or.kr",
  "sbp.org.pk",
  "bi.go.id",
  "ojk.go.id",
  "sbv.gov.vn",
  "bot.or.th",
  "banrep.gov.co",
  "bog.gov.gh",
  "tcmb.gov.tr",
  "rbnz.govt.nz",
  "hdfcbank.com",
  "hdfc.bank.in",
  "icicibank.com",
  "sbi.co.in",
  "wise.com",
  "remitly.com",
  "paypal.com",
  "xoom.com",
  "revolut.com",
  "westernunion.com",
  "moneygram.com",
  "riamoneytransfer.com",
  "instarem.com",
  "atlantic.money",
  "transfergo.com",
  "paysend.com",
  "sendwave.com",
  "lemfi.com",
  "taptapsend.com",
  "nala.com",
  "singx.co",
  "moneymatch.co",
  "smileswallet.com",
  "alansariexchange.com",
  "careem.com",
  "eandmoney.com",
  "airwallex.com",
  "payoneer.com",
  "ofx.com",
  "xe.com",
  "worldremit.com",
  "flutterwave.com",
  "walutomat.pl",
  "alpian.com",
  "yuh.com",
  "remitbee.com",
  "remessaonline.com.br",
  "bitso.com",
  "kraken.com",
  "coinbase.com",
  "coins.ph",
  "skydo.com",
  "dashx.xyz",
  "infinityapp.in",
  "zendtpayments.com",
  "payglocal.in",
  "xflowpay.com",
  "flywire.com",
  "convera.com",
  "bookmyforex.com",
  "mercury.com",
];

let officialDomains: { at: number; domains: Set<string> } | null = null;

/** Registrable domains of every provider Railor maps + official regulators, so pages on wise.com or rbi.org.in count as official. */
async function providerDomains(): Promise<Set<string>> {
  if (officialDomains && Date.now() - officialDomains.at < 3_600_000) return officialDomains.domains;
  const domains = new Set<string>(REGULATOR_DOMAINS.map((d) => registrableDomain(`https://${d}`)).filter(Boolean));
  for (const p of INDIA_RECEIVING_PRODUCTS) {
    const d = registrableDomain(p.url);
    if (d) domains.add(d);
  }
  for (const p of DISCOVERED_PROVIDERS) {
    const d = registrableDomain(p.website);
    if (d) domains.add(d);
  }
  try {
    const db = await getDb();
    const rows = await db.select({ url: providers.websiteUrl }).from(providers);
    for (const row of rows) {
      if (row.url) {
        const d = registrableDomain(row.url);
        if (d) domains.add(d);
      }
    }
  } catch { /* static + regulator domains still apply */ }
  officialDomains = { at: Date.now(), domains };
  return domains;
}

const SUMMARY_TITLE: Record<string, (args: Record<string, unknown>) => string> = {
  compare_prices: (a) => `Railor price check: ${a.amount ?? ""} ${a.source_currency ?? ""} → ${a.destination_currency ?? ""}`,
  compare_price_tiers: (a) => `Railor multi-tier check: ${Array.isArray(a.amounts) ? a.amounts.join("/") : ""} ${a.source_currency ?? ""} → ${a.destination_currency ?? ""}`,
  get_provider_profile: (a) => `Railor provider dossier: ${a.provider ?? ""}`,
  search_railor_guides: (a) => `Railor verified guides: ${String(a.query ?? "").slice(0, 60)}`,
  get_regulatory_alerts: (a) => `Railor regulatory alerts${a.provider ? `: ${a.provider}` : a.country ? ` (${a.country})` : ""}`,
  calculate_india_remittance_taxes: (a) => `India FY 2026-27 TCS & GST calculator: ₹${Number(a.amount_inr || 0).toLocaleString("en-IN")} (${a.purpose ?? "lrs"})`,
  get_corridor_intelligence: (a) => `Railor global corridor playbook: ${a.from_currency ?? a.from_country ?? ""} → ${a.to_currency ?? a.to_country ?? ""}`,
  calculate_global_transfer_costs: (a) => `Global cost/tax calculator (${a.scenario ?? "fx"}): ${a.amount ?? ""} ${a.currency ?? ""}`,
  stablecoin_offramps: (a) => `Railor stablecoin cash-out: ${a.amount ?? ""} ${a.asset ?? ""} on ${a.network ?? ""} → ${a.destination ?? "INR"}`,
  search_corridors: () => "Railor corridor coverage",
  check_eligibility: (a) => `Railor eligibility: ${a.provider ?? ""}`,
  search_providers: () => "Railor provider list",
  compare_providers: (a) => `Railor provider comparison: ${Array.isArray(a.providers) ? a.providers.join(", ") : ""}`,
  get_provider_capabilities: (a) => `Railor capabilities: ${a.provider ?? ""}`,
  get_provider_changes: (a) => `Railor change log${a.provider ? `: ${a.provider}` : ""}`,
  get_kyb_requirements: (a) => `Railor KYC/KYB requirements: ${a.provider ?? ""}`,
  get_supported_countries: () => "Railor supported countries",
  get_supported_currencies: () => "Railor supported currencies",
};

function railorLink(name: string, args: Record<string, unknown>): string | null {
  if (name === "compare_prices" && args.source_currency && args.destination_currency) {
    const params = new URLSearchParams({ from: String(args.source_currency), to: String(args.destination_currency), amount: String(args.amount ?? 1000) });
    return `/app/prices?${params}`;
  }
  if (name === "compare_price_tiers" && args.source_currency && args.destination_currency) {
    const firstAmt = Array.isArray(args.amounts) && args.amounts[0] ? String(args.amounts[0]) : "1000";
    const params = new URLSearchParams({ from: String(args.source_currency), to: String(args.destination_currency), amount: firstAmt });
    return `/app/prices?${params}`;
  }
  if (typeof args.provider === "string" && args.provider) return `/app/providers/${encodeURIComponent(args.provider)}`;
  return null;
}

/** Compact view of compare_prices that splits complete vs partial/ineligible quotes clearly so nothing vital gets clipped. */
function formatPriceResultForModel(raw: Record<string, unknown>) {
  const prices = Array.isArray(raw.prices) ? (raw.prices as Array<Record<string, unknown>>) : [];
  const trimRow = (p: Record<string, unknown>) => {
    const kyc = p.kyc as { approval_time?: string | null; verified_by?: string[]; documents?: string[]; documents_count?: number } | null | undefined;
    return {
      provider: p.provider,
      provider_name: p.provider_name,
      product: p.product,
      basis: p.basis,
      recipient_amount: p.recipient_amount,
      fee_amount: p.fee_amount,
      fee_currency: p.fee_currency,
      fee_pct_of_send: p.fee_pct_of_send,
      fee_breakdown: p.fee_breakdown,
      rate: p.rate,
      total_cost_pct: p.total_cost_pct,
      bps: p.bps,
      cost_amount_destination: p.cost_amount_destination,
      shortfall_vs_best: p.shortfall_vs_best,
      rank_non_promo: p.rank_non_promo,
      shortfall_vs_best_non_promo: p.shortfall_vs_best_non_promo,
      bps_vs_best_non_promo: p.bps_vs_best_non_promo,
      shortfall_vs_best_direct: p.shortfall_vs_best_direct,
      bps_vs_best_direct: p.bps_vs_best_direct,
      ...(p.ahead_of_runner_up_amount !== undefined ? { ahead_of_runner_up_amount: p.ahead_of_runner_up_amount } : {}),
      ...(p.delta_vs_subject_amount !== undefined
        ? {
            delta_vs_subject_amount: p.delta_vs_subject_amount,
            abs_delta_vs_subject_amount: p.abs_delta_vs_subject_amount,
          }
        : {}),
      ...(p.delta_vs_subject_bps !== undefined
        ? {
            delta_vs_subject_bps: p.delta_vs_subject_bps,
            abs_delta_vs_subject_bps: p.abs_delta_vs_subject_bps,
          }
        : {}),
      cost_complete: p.cost_complete,
      needs_confirmation: p.cost_complete === true ? false : p.needs_confirmation,
      price_status: p.price_status,
      missing: p.cost_complete === true ? [] : p.missing,
      funding: p.funding,
      delivery: p.delivery,
      limits: typeof p.limits === "string" ? p.limits.slice(0, 160) : null,
      is_first_transfer_offer: p.is_first_transfer_offer,
      offer_terms: p.offer_terms,
      sender_country_restriction: p.sender_country_restriction,
      tax_included: p.tax_included,
      receipt: p.receipt,
      paperwork: typeof p.paperwork === "string" ? p.paperwork.slice(0, 140) : null,
      eligibility: p.eligibility,
      eligibility_note: p.eligibility_note,
      kyc: kyc
        ? {
            approval_time: kyc.approval_time ?? null,
            verified_by: kyc.verified_by ?? [],
            documents: Array.isArray(kyc.documents) ? kyc.documents.slice(0, 2) : [],
          }
        : null,
      compliance: p.compliance,
      notes: Array.isArray(p.notes) ? p.notes.slice(0, 1) : [],
    };
  };
  const completeEligible = prices
    .filter((p) => p.cost_complete === true && p.eligibility !== "not_supported" && p.recipient_amount !== null)
    .map(trimRow);
  const partialOrRestricted = prices
    .filter((p) => !(p.cost_complete === true && p.eligibility !== "not_supported" && p.recipient_amount !== null))
    .sort((a, b) => {
      // Surface live rate-only public observations (Al Ansari, Careem, Revolut, NALA, PandaRemit, TapTap Send, Airwallex) ahead of static published bank schedules.
      const rank = (x: Record<string, unknown>) => (x.basis === "live_public" ? 0 : x.basis === "market_estimate" ? 1 : 2);
      return rank(a) - rank(b) || Number(b.recipient_amount ?? 0) - Number(a.recipient_amount ?? 0);
    })
    .map(trimRow);
  return {
    source_currency: raw.source_currency,
    destination_currency: raw.destination_currency,
    amount: raw.amount,
    destination_country: raw.destination_country,
    scope: raw.scope,
    reference: raw.reference,
    benchmarks: raw.benchmarks,
    ranking_rule: "Rank ONLY complete_eligible_quotes as #1/recommended (preferring non-promo live quotes for returning users; clearly label first-transfer promos). Never crown partial_or_restricted_references or active ED/FEMA/CBN alert providers over complete compliant quotes. Never claim a partial reference has 0 bps cost.",
    complete_eligible_quotes: completeEligible.slice(0, 14),
    partial_or_restricted_references: partialOrRestricted.slice(0, 12),
    promotions: raw.promotions,
    unavailable: Array.isArray(raw.unavailable) ? raw.unavailable.slice(0, 8) : [],
    ...(completeEligible.length < 6 ? { market_coverage_highlights: raw.market_coverage_highlights } : {}),
    generated_at: raw.generated_at,
  };
}

async function recordHits(hits: SearchHit[], kind: EvidenceKind, ctx: ToolContext) {
  const domains = kind === "web" || kind === "official" ? await providerDomains() : null;
  return hits.map((hit) => {
    // A directory listing is the listed company's own claim, whoever runs the directory.
    const official = !isDirectoryListing(hit.url) && (kind === "official" || (domains?.has(registrableDomain(hit.url)) ?? false));
    const storedKind: EvidenceKind = official ? "official" : kind;
    const evidence = ctx.ledger.add({ kind: storedKind, title: hit.title, url: hit.url, observedAt: hit.publishedAt, content: clip(hit.text, EVIDENCE_LIMIT) });
    return {
      evidence_id: evidence.id,
      source: storedKind === "official" ? "official / regulator site" : storedKind,
      title: hit.title,
      url: hit.url,
      published: hit.publishedAt,
      text: hit.text,
    };
  });
}

const str = (value: unknown) => (typeof value === "string" ? value.trim() : "");
const strings = (value: unknown) => (Array.isArray(value) ? value.map(str).filter(Boolean) : []);
const failure = (label: string, reason: string): ToolOutcome => ({ response: { error: reason }, label, evidenceIds: [] });

function cacheKey(name: string, args: Record<string, unknown>): string {
  const sorted = Object.keys(args)
    .sort()
    .reduce<Record<string, unknown>>((acc, k) => {
      acc[k] = args[k];
      return acc;
    }, {});
  return `${name}:${JSON.stringify(sorted)}`;
}

export async function runTool(name: string, args: Record<string, unknown>, ctx: ToolContext): Promise<ToolOutcome> {
  const key = cacheKey(name, args);
  const cached = ctx.cache?.get(key);
  if (cached) return cached;

  const outcome = await executeTool(name, args, ctx);
  if (ctx.cache && outcome.evidenceIds.length) ctx.cache.set(key, outcome);
  return outcome;
}

async function approvedDirectory(organizationId: string | null) {
  if (!organizationId) return null;
  const db = await getDb();
  const [org] = await db.select({ businessStatus: organizations.businessStatus })
    .from(organizations).where(eq(organizations.id, organizationId)).limit(1);
  return hasApprovedBusinessAccess(org) ? loadDirectoryCatalog() : null;
}

async function executeTool(name: string, args: Record<string, unknown>, ctx: ToolContext): Promise<ToolOutcome> {
  try {
    if (isRailorTool(name)) {
      const title = SUMMARY_TITLE[name]?.(args) ?? `Railor ${name}`;
      const effectiveArgs =
        name === "compare_prices" && ctx.subjectCompany && !args.subject_provider
          ? { ...args, subject_provider: ctx.subjectCompany }
          : args;
      const result = await callRailorTool(name, effectiveArgs, { organizationId: ctx.organizationId });
      const shaped = name === "compare_prices" ? formatPriceResultForModel(result as Record<string, unknown>) : result;
      const json = JSON.stringify(shaped);
      const observed = (result as { generated_at?: string }).generated_at ?? new Date().toISOString();
      const evidence = ctx.ledger.add({ kind: "railor", title, url: railorLink(name, args), observedAt: observed, content: clip(json, EVIDENCE_LIMIT) });
      if (name === "compare_prices") {
        const comparison = collectComparison(result as Record<string, unknown>, args.context);
        if (comparison) ctx.ledger.comparisons.set(evidence.id, [comparison]);
      }
      return { response: { evidence_id: evidence.id, result: clip(json, MODEL_LIMIT) }, data: shaped, label: title, evidenceIds: [evidence.id] };
    }

    switch (name) {
      case "find_partners": {
        const result = findPartners({ country: str(args.country), currency: str(args.currency), service: str(args.service) });
        const label = `Checked partner list: ${str(args.country).toUpperCase() || str(args.currency).toUpperCase() || "market not named"}`;
        const register = result.country ? PARTNER_REGISTERS[result.country] : undefined;
        const registerEvidence = register
          ? ctx.ledger.add({ kind: "official", title: `${register.regulator} register`, url: register.url, observedAt: register.asOf, content: JSON.stringify(register) })
          : null;
        const rows = result.partners.map((partner) => {
          const evidence = ctx.ledger.add({
            kind: "official",
            title: `${partner.name}: checked ${partner.checkedOn}`,
            url: partner.sources[0] ?? null,
            observedAt: partner.checkedOn,
            content: JSON.stringify(partner),
          });
          return { evidence_id: evidence.id, ...partner };
        });
        return {
          response: {
            checked_markets: result.checkedMarkets,
            market_checked: result.country !== null,
            register: register && registerEvidence ? { evidence_id: registerEvidence.id, ...register } : null,
            partners: rows,
          },
          label,
          evidenceIds: [...(registerEvidence ? [registerEvidence.id] : []), ...rows.map((row) => row.evidence_id)],
        };
      }

      case "find_gateways": {
        const found = findGateways(strings(args.countries), str(args.business));
        const label = `Checked gateway list: ${found.markets.join(" ") || "no checked market"}`;
        const rows = found.gateways.map((row) => {
          const evidence = ctx.ledger.add({ kind: "railor", title: `${row.name} (${row.market}): checked ${found.checkedOn}`, url: row.sources[0] ?? null, observedAt: found.checkedOn, content: JSON.stringify(row) });
          return { evidence_id: evidence.id, ...row };
        });
        const alert = found.alert
          ? ctx.ledger.add({ kind: "official", title: "RBI Alert List of unauthorised forex platforms", url: found.alert.url, observedAt: found.checkedOn, content: found.alert.text })
          : null;
        return {
          response: {
            checked_on: found.checkedOn,
            markets_returned: found.markets,
            markets_not_checked: found.unchecked,
            trading_business: found.trading,
            rbi_alert_list: alert && found.alert ? { evidence_id: alert.id, ...found.alert } : null,
            gateways: rows,
            note: "Published list rates for accepting payments. Acceptance or success rates are not published. A listed gateway has not agreed to take this business.",
          },
          label,
          evidenceIds: [...(alert ? [alert.id] : []), ...rows.map((row) => row.evidence_id)],
        };
      }

      case "search_directory": {
        const directory = await approvedDirectory(ctx.organizationId);
        if (!directory) return failure("Business approval required", "The provider directory requires an approved business workspace.");
        const query = { name: str(args.name), country: str(args.country), currency: str(args.currency), service: str(args.service) };
        const label = `Searched provider directory: ${[query.name, query.country.toUpperCase(), query.currency.toUpperCase(), query.service].filter(Boolean).join(" ") || "no filter"}`;
        const found = searchDirectory(directory.providers, query);
        const rows = found.items.map((item) => {
          const row = {
            name: item.name,
            category: item.primaryCategory,
            summary: clip(item.summary, 300),
            website: item.websiteUrl,
            headquarters: item.headquartersCountry,
            countries_recorded: item.countryCount,
            currencies: item.currencies.slice(0, 15),
            ramp_support: item.rampSupport,
            payment_rails: item.paymentRails.slice(0, 8),
            has_api: item.hasApi,
            last_checked: item.lastVerifiedAt,
          };
          const evidence = ctx.ledger.add({ kind: "railor", title: `Railor directory: ${item.name}`, url: item.websiteUrl, observedAt: item.lastVerifiedAt, content: JSON.stringify(row) });
          return { evidence_id: evidence.id, ...row };
        });
        return { response: { total_matches: found.total, providers: rows }, label, evidenceIds: rows.map((row) => row.evidence_id) };
      }

      case "search_partner_directories": {
        const query = str(args.need);
        const country = str(args.country);
        const label = `Searched partner directories: ${query || "nothing named"}${country ? ` (${country})` : ""}`;
        if (!query) return failure(label, "need is required");
        const found = await searchDirectories(
          (text, domains, numResults) => exaSearch(text, { type: "auto", includeDomains: domains, numResults, plainText: true, livecrawl: "fallback", signal: ctx.signal }),
          { query, need: str(args.topic), country },
        );
        if (!found.listings.length && found.failure) return failure(label, found.failure);
        const listings = found.listings.map(({ page, ...row }) => {
          const updated = row.listing_updated ? new Date(row.listing_updated) : null;
          const evidence = ctx.ledger.add({
            kind: "web",
            title: `${row.directory}: ${row.company}`,
            url: row.url,
            observedAt: updated && !Number.isNaN(updated.getTime()) ? updated.toISOString() : null,
            content: clip(`${JSON.stringify(row)}\n${page}`, EVIDENCE_LIMIT),
          });
          return { evidence_id: evidence.id, ...row };
        });
        return {
          response: {
            market: found.market,
            searched: found.searched,
            listings,
            note: "Each listing is the company's own claim; no directory or Railor has checked it, so write 'lists' or 'says', never 'licensed' or 'verified'. names_market true means the company's own list includes the market, false means its list leaves it out, null means it cannot be told. This is a search result, not the whole directory.",
          },
          label,
          evidenceIds: listings.map((row) => row.evidence_id),
        };
      }

      case "find_company_contact": {
        const company = str(args.company);
        const label = `Looking up contact: ${company || "no company named"}`;
        if (!company) return failure(label, "Name the company.");
        const known = knownCompany(company, (await approvedDirectory(ctx.organizationId))?.providers ?? []);
        // Railor's recorded website wins over one a search turned up.
        const website = known.website ?? str(args.website);
        const checked = known.checkedContact
          ? ctx.ledger.add({ kind: "official", title: `${known.name}: contact Railor checked`, url: known.website, observedAt: null, content: known.checkedContact })
          : null;
        const urls = contactPages(website);
        if (!urls.length) {
          return { response: { company: known.name, website: null, next: "Search the web for the company's official website, then call this again with website." }, label, evidenceIds: [] };
        }
        const read = await Promise.all(urls.map(async (url) => ({ url, page: await readPage(url, ctx.signal, { fallback: url.endsWith("/contact") }) })));
        const pages = read.flatMap(({ url, page }) => {
          if (!page.ok || isMissingPage(page.value.title, page.value.text)) return [];
          const evidence = ctx.ledger.add({ kind: "official", title: page.value.title, url, observedAt: new Date().toISOString(), content: clip(page.value.text, EVIDENCE_LIMIT) });
          return [{ evidence_id: evidence.id, url, title: page.value.title, business_emails: businessEmails(page.value.text, website) }];
        });
        // A paid lookup only when the company's own pages show no address.
        const looked = pages.some((page) => page.business_emails.length) ? [] : await tregRoleEmails(website, ctx.signal);
        const lookup = looked.length
          ? ctx.ledger.add({ kind: "web", title: `Treg lookup: ${known.name}`, url: null, observedAt: new Date().toISOString(), content: `Shared mailboxes a data provider holds for ${website}: ${looked.join(", ")}` })
          : null;
        return {
          response: {
            company: known.name,
            website,
            website_from: known.websiteSource ?? "web search: confirm it is the company's own site",
            railor_checked_contact: checked ? { evidence_id: checked.id, contact: known.checkedContact } : null,
            pages_read: pages,
            found_by_lookup: lookup ? { evidence_id: lookup.id, business_emails: looked, caveat: "From a data provider, not from the company's pages. Say so, and tell the user to confirm before relying on it." } : null,
            note: pages.length || lookup
              ? "Give only these business emails and pages. Never guess an address."
              : "No page on the site could be read. Give the website and say no address was found.",
          },
          label,
          evidenceIds: [...(checked ? [checked.id] : []), ...pages.map((page) => page.evidence_id), ...(lookup ? [lookup.id] : [])],
        };
      }

      case "compare_price_tiers": {
        const from = str(args.source_currency).toUpperCase();
        const to = str(args.destination_currency).toUpperCase();
        const rawAmounts = Array.isArray(args.amounts) ? args.amounts.map(Number).filter((n) => Number.isFinite(n) && n > 0 && n <= 10_000_000) : [];
        const amounts = [...new Set(rawAmounts)].sort((a, b) => a - b).slice(0, 4);
        const focusSet = new Set(strings(args.focus_providers).map((s) => s.toLowerCase()));
        const label = SUMMARY_TITLE.compare_price_tiers!({ ...args, amounts });
        if (!from || !to || amounts.length < 2) return failure(label, "Provide source_currency, destination_currency, and 2-4 positive amounts.");

        // Compact row shape so 3-4 tiers + focus_providers fit well under MODEL_LIMIT (28k) with zero truncation.
        const shapeTierRow = (p: Record<string, unknown>) => {
          const compliance = p.compliance as { status?: string; title?: string } | null | undefined;
          return {
            provider: p.provider,
            provider_name: p.provider_name,
            basis: p.basis,
            recipient_amount: p.recipient_amount,
            ...(p.fee_amount !== null && p.fee_amount !== undefined ? { fee_amount: p.fee_amount, fee_currency: p.fee_currency } : {}),
            ...(p.fee_pct_of_send !== null && p.fee_pct_of_send !== undefined ? { fee_pct_of_send: p.fee_pct_of_send } : {}),
            ...(p.rate !== null && p.rate !== undefined ? { rate: p.rate } : {}),
            ...(p.bps !== null && p.bps !== undefined ? { bps: p.bps } : {}),
            ...(p.total_cost_pct !== null && p.total_cost_pct !== undefined ? { total_cost_pct: p.total_cost_pct } : {}),
            ...(p.cost_amount_destination !== null && p.cost_amount_destination !== undefined ? { cost_amount_destination: p.cost_amount_destination } : {}),
            ...(p.rank_non_promo !== null && p.rank_non_promo !== undefined ? { rank_non_promo: p.rank_non_promo } : {}),
            ...(p.shortfall_vs_best_non_promo !== null && p.shortfall_vs_best_non_promo !== undefined ? { shortfall_vs_best_non_promo: p.shortfall_vs_best_non_promo } : {}),
            ...(p.bps_vs_best_non_promo !== null && p.bps_vs_best_non_promo !== undefined ? { bps_vs_best_non_promo: p.bps_vs_best_non_promo } : {}),
            ...(p.shortfall_vs_best_direct !== null && p.shortfall_vs_best_direct !== undefined ? { shortfall_vs_best_direct: p.shortfall_vs_best_direct } : {}),
            ...(p.bps_vs_best_direct !== null && p.bps_vs_best_direct !== undefined ? { bps_vs_best_direct: p.bps_vs_best_direct } : {}),
            ...(p.is_first_transfer_offer ? { is_first_transfer_offer: true, ...(p.offer_terms ? { offer_terms: p.offer_terms } : {}) } : {}),
            ...(p.sender_country_restriction ? { sender_country_restriction: p.sender_country_restriction } : {}),
            ...(p.delivery ? { delivery: p.delivery } : {}),
            ...(p.receipt ? { receipt: p.receipt } : {}),
            ...(compliance?.status === "alert" ? { compliance_alert: compliance.title } : {}),
          };
        };

        const tierResults = await Promise.all(
          amounts.map(async (amount) => {
            const raw = (await callRailorTool(
              "compare_prices",
              {
                source_currency: from,
                destination_currency: to,
                amount,
                ...(args.destination_country ? { destination_country: args.destination_country } : {}),
                ...(args.include_market !== undefined ? { include_market: args.include_market } : {}),
                ...(args.context ? { context: args.context } : {}),
              },
              { organizationId: ctx.organizationId },
            )) as Record<string, unknown>;
            const prices = Array.isArray(raw.prices) ? (raw.prices as Array<Record<string, unknown>>) : [];
            const complete = prices.filter(
              (p) => p.cost_complete === true && p.eligibility !== "not_supported" && p.recipient_amount !== null,
            );
            const partial = prices.filter((p) => p.cost_complete === false && p.recipient_amount !== null);
            const topComplete = complete.slice(0, 6);
            const topSlugs = new Set(topComplete.map((p) => String(p.provider ?? "").toLowerCase()));
            const extraFocusComplete = focusSet.size
              ? complete.filter((p) => focusSet.has(String(p.provider ?? "").toLowerCase()) && !topSlugs.has(String(p.provider ?? "").toLowerCase()))
              : [];
            const topPartial = partial.slice(0, 4);
            const partialSlugs = new Set(topPartial.map((p) => String(p.provider ?? "").toLowerCase()));
            const extraFocusPartial = focusSet.size
              ? partial.filter((p) => focusSet.has(String(p.provider ?? "").toLowerCase()) && !partialSlugs.has(String(p.provider ?? "").toLowerCase()))
              : [];
            const benchmarks = (raw.benchmarks ?? null) as {
              best_non_promo?: Record<string, unknown> | null;
              best_direct_non_promo?: Record<string, unknown> | null;
              excluded_first_transfer_promos?: Array<{ provider_name?: string; recipient_amount?: number | null }>;
              excluded_partial_references?: Array<{ provider_name?: string; missing?: string[] }>;
            } | null;

            return {
              amount,
              reference: raw.reference,
              comparison: collectComparison(raw, args.context),
              benchmarks,
              top_complete: [...topComplete, ...extraFocusComplete].map(shapeTierRow),
              partial_references: [...topPartial, ...extraFocusPartial].map((p) => ({
                provider: p.provider,
                provider_name: p.provider_name,
                basis: p.basis,
                recipient_amount: p.recipient_amount,
                ...(p.fee_amount !== null && p.fee_amount !== undefined ? { fee_amount: p.fee_amount, fee_currency: p.fee_currency } : {}),
                ...(p.missing ? { missing: p.missing } : {}),
              })),
            };
          }),
        );

        const winnersByTier = tierResults.map((t) => ({
          amount: t.amount,
          best_non_promo: t.benchmarks?.best_non_promo ?? null,
          best_direct_non_promo: t.benchmarks?.best_direct_non_promo ?? null,
          excluded_first_transfer_promos: (t.benchmarks?.excluded_first_transfer_promos ?? []).slice(0, 5).map((p) => p.provider_name ?? "").filter(Boolean),
          excluded_partial_references: (t.benchmarks?.excluded_partial_references ?? []).slice(0, 6).map((p) =>
            p.missing?.length ? `${p.provider_name} (missing: ${p.missing.join(", ")})` : p.provider_name ?? "",
          ).filter(Boolean),
        }));
        const payload = {
          corridor: `${from} → ${to}`,
          winners_by_tier: winnersByTier,
          tiers: tierResults.map(({ benchmarks: _b, comparison: _c, ...rest }) => rest),
          generated_at: new Date().toISOString(),
        };
        const json = JSON.stringify(payload);
        const evidence = ctx.ledger.add({
          kind: "railor",
          title: label,
          url: railorLink("compare_price_tiers", { ...args, amounts }),
          observedAt: payload.generated_at,
          content: clip(json, EVIDENCE_LIMIT),
        });
        const comparisons = tierResults.flatMap(tier => tier.comparison ? [tier.comparison] : []);
        if (comparisons.length) ctx.ledger.comparisons.set(evidence.id, comparisons);
        return { response: { evidence_id: evidence.id, result: clip(json, MODEL_LIMIT) }, label, evidenceIds: [evidence.id] };
      }

      case "get_provider_profile": {
        const slug = str(args.provider).toLowerCase();
        const label = SUMMARY_TITLE.get_provider_profile!({ provider: slug });
        if (!slug) return failure(label, "provider slug is required.");
        const dossier = await buildProviderProfile(slug, {
          from: str(args.from) || undefined,
          to: str(args.to) || undefined,
          profile: (str(args.profile) as CustomerContext["profile"]) || undefined,
          country: str(args.country) || undefined,
          direction: (str(args.direction) as CustomerContext["direction"]) || undefined,
        });
        if (!dossier) return failure(label, `No first-party dossier found for "${slug}". Try search_providers or web_search.`);
        const json = JSON.stringify(dossier);
        const evidence = ctx.ledger.add({
          kind: "railor",
          title: `Railor dossier: ${dossier.name}`,
          url: railorLink("get_provider_profile", { provider: slug }),
          observedAt: new Date().toISOString(),
          content: clip(json, EVIDENCE_LIMIT),
        });
        return { response: { evidence_id: evidence.id, result: clip(json, MODEL_LIMIT) }, label, evidenceIds: [evidence.id] };
      }

      case "search_railor_guides": {
        const query = str(args.query);
        const label = SUMMARY_TITLE.search_railor_guides!({ query });
        if (!query) return failure(label, "query is required.");
        const matches = searchRailorGuides(query, Number(args.limit) || 2);
        if (!matches.length) return failure(label, "No matching Railor guide found; try web_search or regulatory_search.");
        const items = matches.map((m) => {
          const json = JSON.stringify(m);
          const ev = ctx.ledger.add({
            kind: "railor",
            title: `Railor guide: ${m.title}`,
            url: m.url,
            observedAt: m.updated,
            content: clip(json, EVIDENCE_LIMIT),
          });
          return { evidence_id: ev.id, ...m };
        });
        return {
          response: { results: items },
          label,
          evidenceIds: items.map((x) => x.evidence_id),
        };
      }

      case "get_regulatory_alerts": {
        const label = SUMMARY_TITLE.get_regulatory_alerts!(args);
        const data = await queryRegulatoryAlerts({
          provider: str(args.provider) || undefined,
          country: str(args.country) || undefined,
          currency: str(args.currency) || undefined,
          alertsOnly: Boolean(args.alerts_only),
        });
        const json = JSON.stringify(data);
        const evidence = ctx.ledger.add({
          kind: "railor",
          title: label,
          url: args.provider ? `/app/providers/${encodeURIComponent(str(args.provider))}` : "/app/providers",
          observedAt: data.reviewed_at,
          content: clip(json, EVIDENCE_LIMIT),
        });
        return { response: { evidence_id: evidence.id, result: clip(json, MODEL_LIMIT) }, label, evidenceIds: [evidence.id] };
      }

      case "calculate_india_remittance_taxes": {
        const amountInr = Number(args.amount_inr);
        const purpose = str(args.purpose) as IndiaRemittancePurpose;
        const label = SUMMARY_TITLE.calculate_india_remittance_taxes!(args);
        if (!Number.isFinite(amountInr) || amountInr <= 0) {
          return failure(label, "Provide a positive amount_inr (e.g. 1800000 for ₹18 lakh).");
        }
        const panAllocations = Array.isArray(args.pan_allocations)
          ? (args.pan_allocations as Array<Record<string, unknown>>)
              .filter((p) => Number.isFinite(Number(p.amount_inr)) && Number(p.amount_inr) > 0)
              .map((p) => ({
                label: typeof p.label === "string" ? p.label : undefined,
                amountInr: Number(p.amount_inr),
                priorLrsUsedInr: Number.isFinite(Number(p.prior_lrs_used_inr)) ? Number(p.prior_lrs_used_inr) : 0,
              }))
          : undefined;
        const data = calculateIndiaRemittanceTaxes({
          amountInr,
          purpose,
          priorLrsUsedInr: Number.isFinite(Number(args.prior_lrs_used_inr)) ? Number(args.prior_lrs_used_inr) : 0,
          numPans: Number.isFinite(Number(args.num_pans)) ? Number(args.num_pans) : 1,
          panAllocations,
          bankFeeInr: Number.isFinite(Number(args.bank_fee_inr)) ? Number(args.bank_fee_inr) : undefined,
        });
        const json = JSON.stringify(data);
        const evidence = ctx.ledger.add({
          kind: "railor",
          title: label,
          url: "/guides/india-lrs-tcs-rules",
          observedAt: new Date().toISOString().slice(0, 10),
          content: clip(json, EVIDENCE_LIMIT),
        });
        return { response: { evidence_id: evidence.id, result: clip(json, MODEL_LIMIT) }, label, evidenceIds: [evidence.id] };
      }

      case "get_corridor_intelligence": {
        const label = SUMMARY_TITLE.get_corridor_intelligence!(args);
        const data = getCorridorIntelligence({
          fromCountry: str(args.from_country) || undefined,
          toCountry: str(args.to_country) || undefined,
          fromCurrency: str(args.from_currency) || undefined,
          toCurrency: str(args.to_currency) || undefined,
        });
        if (!data.origin && !data.destination) {
          return failure(label, "Specify at least one supported country or currency (e.g. from_currency: 'GBP', to_currency: 'EUR').");
        }
        const json = JSON.stringify(data);
        const evidence = ctx.ledger.add({
          kind: "railor",
          title: label,
          url: "/guides/how-to-send-money-abroad",
          observedAt: data.reviewed_at,
          content: clip(json, EVIDENCE_LIMIT),
        });
        return { response: { evidence_id: evidence.id, result: clip(json, MODEL_LIMIT) }, data, label, evidenceIds: [evidence.id] };
      }

      case "calculate_global_transfer_costs": {
        const amount = Number(args.amount);
        const currency = str(args.currency).toUpperCase();
        const scenario = str(args.scenario) as Parameters<typeof calculateGlobalTransferCosts>[0]["scenario"];
        const label = SUMMARY_TITLE.calculate_global_transfer_costs!(args);
        if (!Number.isFinite(amount) || amount <= 0 || !currency) {
          return failure(label, "Provide positive amount, currency, and scenario.");
        }
        const data = calculateGlobalTransferCosts({
          amount,
          currency,
          scenario,
          brazilFlow: (str(args.brazil_flow) as Parameters<typeof calculateGlobalTransferCosts>[0]["brazilFlow"]) || undefined,
          baseFee: Number.isFinite(Number(args.base_fee)) ? Number(args.base_fee) : undefined,
          flatFee: Number.isFinite(Number(args.flat_fee)) ? Number(args.flat_fee) : undefined,
          pctRate: Number.isFinite(Number(args.pct_rate)) ? Number(args.pct_rate) : undefined,
          freeAllowance: Number.isFinite(Number(args.free_allowance)) ? Number(args.free_allowance) : undefined,
          weekendPct: Number.isFinite(Number(args.weekend_pct)) ? Number(args.weekend_pct) : undefined,
          existingBalance: Number.isFinite(Number(args.existing_balance)) ? Number(args.existing_balance) : undefined,
          txCap: Number.isFinite(Number(args.tx_cap)) ? Number(args.tx_cap) : undefined,
          walletCap: Number.isFinite(Number(args.wallet_cap)) ? Number(args.wallet_cap) : undefined,
        });
        const json = JSON.stringify(data);
        const evidence = ctx.ledger.add({
          kind: "railor",
          title: label,
          url: "/guides/real-cost-of-sending-money",
          observedAt: new Date().toISOString().slice(0, 10),
          content: clip(json, EVIDENCE_LIMIT),
        });
        return { response: { evidence_id: evidence.id, result: clip(json, MODEL_LIMIT) }, data, label, evidenceIds: [evidence.id] };
      }

      case "fx_history": {
        const from = str(args.from).toUpperCase();
        const to = str(args.to).toUpperCase();
        const days = (HISTORY_RANGES.bank as readonly number[]).includes(Number(args.days)) ? (Number(args.days) as HistoryDays) : 30;
        const label = `Mid-market FX analytics: ${from}→${to}, ${days} days`;
        const history = await loadRateHistory({ mode: "bank", from, to, days });
        const analytics = computeFxAnalytics(history);
        // Keep full analytics + recent 14 daily observations so payload stays crisp and verifiable.
        const validPoints = history.points.filter((pt) => pt.rate !== null);
        const shaped = {
          from: history.from,
          to: history.to,
          start: history.start,
          end: history.end,
          source: history.source,
          sourceUrl: history.sourceUrl,
          note: history.note,
          analytics,
          recent_daily_rates: validPoints.slice(-14),
        };
        const json = JSON.stringify(shaped);
        const evidence = ctx.ledger.add({
          kind: "market",
          title: `${history.source}: ${from}→${to} (${days}d analytics, ${history.start} to ${history.end})`,
          url: history.sourceUrl,
          observedAt: analytics?.latest_date ?? history.end,
          content: clip(json, EVIDENCE_LIMIT),
        });
        return { response: { evidence_id: evidence.id, result: clip(json, MODEL_LIMIT) }, label, evidenceIds: [evidence.id] };
      }

      case "provider_price_history": {
        const from = str(args.from).toUpperCase();
        const to = str(args.to).toUpperCase();
        const amount = Number(args.amount) > 0 ? Number(args.amount) : 1_000;
        const days = (PROVIDER_HISTORY_RANGES as readonly number[]).includes(Number(args.days)) ? (Number(args.days) as ProviderHistoryDays) : 30;
        const profile = str(args.profile) || "personal";
        const label = `Railor price history: ${amount} ${from}→${to}, ${days} days`;
        const history = await loadProviderHistory({ from, to, amount, profile, days });
        const json = JSON.stringify(history);
        const evidence = ctx.ledger.add({
          kind: "railor",
          title: label,
          url: `/app/prices?${new URLSearchParams({ from, to, amount: String(amount) })}`,
          observedAt: new Date().toISOString(),
          content: clip(json, EVIDENCE_LIMIT),
        });
        return { response: { evidence_id: evidence.id, recorded_days: history.recordedDays, result: clip(json, MODEL_LIMIT) }, label, evidenceIds: [evidence.id] };
      }

      case "web_search": {
        const query = str(args.query);
        const domains = strings(args.domains);
        const fast = Boolean(args.fast);
        const fresh = !fast && Boolean(args.fresh || domains.length > 0);
        const timeoutMs = Number(args.timeout_ms) > 0 ? Number(args.timeout_ms) : undefined;
        const label = `Exa web search: ${query}${domains.length ? ` (${domains.join(", ")})` : ""}`;
        if (!query) return failure(label, "query is required");
        const found = await exaSearch(query, {
          type: fast ? "fast" : "auto",
          includeDomains: domains,
          numResults: Number(args.num_results) || (fast ? 4 : 5),
          livecrawl: fresh ? "preferred" : fast ? "never" : "fallback",
          highlightQuery: `${query} exact fee rate limit rule threshold requirement`,
          timeoutMs,
          signal: ctx.signal,
        });
        if (!found.ok) return failure(label, found.reason);
        const results = await recordHits(found.value, "web", ctx);
        return { response: { results }, label, evidenceIds: results.map((r) => r.evidence_id) };
      }

      case "regulatory_search": {
        const query = str(args.query);
        const region = str(args.region).toUpperCase() || "GLOBAL";
        const extraDomains = strings(args.extra_domains);
        const fast = Boolean(args.fast);
        const timeoutMs = Number(args.timeout_ms) > 0 ? Number(args.timeout_ms) : undefined;
        const label = `Exa official/regulator search (${region}): ${query}`;
        if (!query) return failure(label, "query is required");
        const found = await exaRegulatorySearch(query, {
          region,
          extraDomains,
          numResults: Number(args.num_results) || (fast ? 3 : 5),
          fast,
          timeoutMs,
          signal: ctx.signal,
        });
        if (!found.ok) return failure(label, found.reason);
        const results = await recordHits(found.value, "web", ctx);
        return { response: { results }, label, evidenceIds: results.map((r) => r.evidence_id) };
      }

      case "news_search": {
        const query = str(args.query);
        const fast = Boolean(args.fast);
        const timeoutMs = Number(args.timeout_ms) > 0 ? Number(args.timeout_ms) : undefined;
        const label = `Exa news search: ${query}`;
        if (!query) return failure(label, "query is required");
        const since = new Date(Date.now() - 180 * 86_400_000).toISOString();
        const found = await exaSearch(query, {
          type: fast ? "fast" : "auto",
          category: "news",
          startPublishedDate: since,
          numResults: Number(args.num_results) || (fast ? 3 : 5),
          livecrawl: fast ? "never" : "preferred",
          highlightQuery: `${query} fee change launch regulatory enforcement alert`,
          timeoutMs,
          signal: ctx.signal,
        });
        if (!found.ok) return failure(label, found.reason);
        const results = await recordHits(found.value, "news", ctx);
        return { response: { results }, label, evidenceIds: results.map((r) => r.evidence_id) };
      }

      case "community_search": {
        const query = str(args.query);
        const sites = strings(args.sites);
        const fast = Boolean(args.fast);
        const timeoutMs = Number(args.timeout_ms) > 0 ? Number(args.timeout_ms) : undefined;
        const label = `Community search (${sites.length ? sites.join(", ") : "Reddit + Trustpilot + regional forums"}): ${query}`;
        if (!query) return failure(label, "query is required");
        const recent = args.recent === "month" || args.recent === "any" ? args.recent : "year";
        const found = await communitySearch(query, {
          sites,
          recent,
          limit: fast ? 4 : 5,
          fast,
          timeoutMs,
          signal: ctx.signal,
        });
        if (!found.ok) return failure(label, found.reason);
        const results = await recordHits(found.value, "community", ctx);
        return { response: { results, note: "These are real user reports (Reddit, Trustpilot, and regional finance forums), not verified facts." }, label, evidenceIds: results.map((r) => r.evidence_id) };
      }

      case "read_page": {
        const url = str(args.url);
        let host = url;
        try { host = new URL(url).hostname.replace(/^www\./, ""); } catch { /* shown as given */ }
        const label = `Exa reading ${host}`;
        const page = await readPage(url, ctx.signal);
        if (!page.ok) return failure(label, page.reason);
        const domains = await providerDomains();
        const domain = registrableDomain(url);
        const kind: EvidenceKind = isDirectoryListing(url) ? "web" : domains.has(domain) ? "official" : /(^|\.)(reddit|trustpilot|technofino|quora)\.com$|\.in$/i.test(domain) && /reddit|trustpilot|technofino|quora/i.test(domain) ? "community" : "web";
        const evidence = ctx.ledger.add({ kind, title: page.value.title, url, observedAt: new Date().toISOString(), content: clip(page.value.text, EVIDENCE_LIMIT) });
        return { response: { evidence_id: evidence.id, source: kind === "official" ? "official / regulator site" : kind, title: page.value.title, text: clip(page.value.text, MODEL_LIMIT) }, label, evidenceIds: [evidence.id] };
      }

      default:
        return failure(`Unknown tool ${name}`, `There is no tool called ${name}.`);
    }
  } catch (error) {
    const reason = error instanceof ToolError ? error.message : `${name} failed. Try different arguments or another tool.`;
    if (!(error instanceof ToolError)) {
      console.error(JSON.stringify({ event: "agent_tool_failed", tool: name, errorType: error instanceof Error ? error.name : "UnknownError", message: error instanceof Error ? error.message.slice(0, 200) : undefined }));
    }
    return failure(name, reason);
  }
}
