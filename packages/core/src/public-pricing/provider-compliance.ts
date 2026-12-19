export type ComplianceStatus = "compliant" | "alert" | "caution";

export interface ComplianceRoute {
  from?: string;
  to?: string;
  sourceCountry?: string;
  destinationCountry?: string;
}

export interface ComplianceBadgeInfo {
  status: ComplianceStatus;
  label: string;
  title: string;
  regime: string;
  detail: string;
  extra?: string;
  sourceLabel: string;
  sourceUrl: string;
  updatedAt: string;
}

export interface ComplianceRule extends ComplianceBadgeInfo {
  slug: string;
  currencies?: string[];
  countries?: string[];
  direction?: "from" | "to" | "either";
}

export const COMPLIANCE_REVIEWED_AT = "2026-11-30";

const ALIASES: Record<string, string> = {
  vance: "aspora",
  worldremit: "world-remit",
  "wise-business": "wise",
  "xoom-paypal": "xoom",
  dolarapp: "arq",
  geegpay: "raenest",
  stcpay: "stc-bank",
  "stc-pay": "stc-bank",
  vertofx: "verto",
  "saber-money": "mudrex",
  saber: "mudrex",
  cinkciarz: "conotoxia",
  "cinkciarz-pl": "conotoxia",
};

const ALERTS: ComplianceRule[] = [
  {
    slug: "aspora",
    currencies: ["INR"],
    countries: ["IN"],
    status: "alert",
    label: "Under ED investigation",
    regime: "IN · FEMA / ED",
    title: "Recent ED FEMA investigation (Nov 2026)",
    detail: "India’s Enforcement Directorate (ED) conducted FEMA search operations on Aspora (formerly Vance) on Nov 26–27, 2026 (press release Nov 30, 2026) over ~₹4,000 crore in alleged unauthorized cross-border remittances routed via USDT/USDC stablecoins outside RBI-authorized banking channels.",
    extra: "Applies to India (INR) routes only. Investigation is ongoing — verify FEMA compliance before transferring.",
    sourceLabel: "ED FEMA Press Release & News (30 Nov 2026)",
    sourceUrl: "https://enforcementdirectorate.gov.in/press-release",
    updatedAt: COMPLIANCE_REVIEWED_AT,
  },
  {
    slug: "dodo-payments",
    currencies: ["INR"],
    countries: ["IN"],
    status: "alert",
    label: "FEMA not compliant",
    regime: "IN · FEMA / RBI",
    title: "Recent ED FEMA raid · No RBI PA-CB",
    detail: "India’s Enforcement Directorate (ED) searched Dodo Payments (Sarvapanchhi Technologies) under FEMA in Nov 2026, stating it operated cross-border payment collections without FEMA Authorized Person status or an RBI PA-CB license, routing flows through offshore entities and stablecoins.",
    extra: "Applies to India (INR) cross-border collections. Investigation is ongoing — confirm FEMA & RBI PA-CB authorization before use.",
    sourceLabel: "ED FEMA Press Release & News (30 Nov 2026)",
    sourceUrl: "https://enforcementdirectorate.gov.in/press-release",
    updatedAt: COMPLIANCE_REVIEWED_AT,
  },
  {
    slug: "mudrex",
    currencies: ["INR"],
    countries: ["IN"],
    status: "alert",
    label: "FEMA not compliant",
    regime: "IN · FEMA / ED",
    title: "Recent ED FEMA investigation (Oct 2026)",
    detail: "India’s Enforcement Directorate (ED) conducted Section 37 FEMA searches on RPFAS Technologies (Mudrex & Saber.money) on Oct 27, 2026 (press release Oct 29, 2026) alleging an unauthorized cross-border stablecoin (USDT/USDC) payment system bypassing RBI-authorized banking channels.",
    extra: "Applies to India (INR) routes. Verify FEMA and RBI legality before using for cross-border settlement.",
    sourceLabel: "ED Press Release (29 Oct 2026)",
    sourceUrl: "https://enforcementdirectorate.gov.in/press-release",
    updatedAt: COMPLIANCE_REVIEWED_AT,
  },
  {
    slug: "wazirx",
    currencies: ["INR"],
    countries: ["IN"],
    status: "alert",
    label: "ED / FEMA alert",
    regime: "IN · FEMA / ED",
    title: "ED scrutiny & post-hack withdrawal freeze",
    detail: "WazirX has faced Enforcement Directorate (ED) FEMA/PMLA inquiries alongside ongoing restructuring and investor petitions following its 2024 hack and asset freeze.",
    extra: "Applies to India (INR) routes. Confirm current withdrawal status before depositing.",
    sourceLabel: "ED / Regulatory Advisories",
    sourceUrl: "https://enforcementdirectorate.gov.in/press-release",
    updatedAt: COMPLIANCE_REVIEWED_AT,
  },
  {
    slug: "bybit",
    currencies: ["INR"],
    countries: ["IN"],
    status: "alert",
    label: "FIU-IND alert",
    regime: "IN · FIU-IND / PMLA",
    title: "FIU-IND ₹9.27 cr penalty & block (2025)",
    detail: "India’s FIU-IND imposed a ₹9.27 crore PMLA penalty on Bybit Fintech Ltd. in Jan 2025 for operating without mandatory reporting registration, accompanied by MeitY URL blocks.",
    extra: "Applies to India (INR) routes only.",
    sourceLabel: "FIU-IND Enforcement Orders",
    sourceUrl: "https://fiuindia.gov.in/",
    updatedAt: COMPLIANCE_REVIEWED_AT,
  },
  {
    slug: "binance",
    currencies: ["NGN"],
    countries: ["NG"],
    status: "alert",
    label: "CBN / SEC alert",
    regime: "NG · CBN / SEC",
    title: "NGN services halted amid CBN/SEC action",
    detail: "Binance discontinued Nigerian Naira (NGN) deposits, withdrawals and P2P pairs in March 2024 following Central Bank of Nigeria (CBN) and SEC enforcement actions.",
    extra: "Applies to Nigeria (NGN) routes only.",
    sourceLabel: "Central Bank of Nigeria (CBN)",
    sourceUrl: "https://www.cbn.gov.ng/",
    updatedAt: COMPLIANCE_REVIEWED_AT,
  },
  {
    slug: "conotoxia",
    currencies: ["PLN", "EUR", "GBP", "USD", "CHF"],
    countries: ["PL"],
    status: "alert",
    label: "KNF license revoked",
    regime: "PL · KNF",
    title: "KNF license revoked (Oct 2024) · Cinkciarz.pl insolvency & fraud probe",
    detail: "Poland’s Financial Supervision Authority (KNF) revoked Conotoxia sp. z o.o.’s national payment institution license on Oct 2, 2024 (immediately enforceable) over customer-fund safeguarding violations, freezing Cinkciarz.pl operations; the Warsaw Administrative Court (WSA) dismissed the appeal, and Poznań prosecutors launched criminal fraud proceedings alongside insolvency.",
    extra: "Do not transfer funds via Cinkciarz.pl or Conotoxia. Use licensed alternatives (e.g. Atlantic Money, Walutomat, Wise, TransferGo).",
    sourceLabel: "KNF (Polish Financial Supervision Authority)",
    sourceUrl: "https://www.knf.gov.pl/en/",
    updatedAt: "2026-12-07",
  },
];

type RegimeSpec = Omit<ComplianceRule, "slug" | "status" | "updatedAt">;

function addRegime(slugs: string[], spec: RegimeSpec): ComplianceRule[] {
  return slugs.map((slug) => ({
    ...spec,
    slug,
    status: "compliant" as const,
    updatedAt: COMPLIANCE_REVIEWED_AT,
  }));
}

const RBI_URL = "https://www.rbi.org.in/Scripts/bs_viewcontent.aspx?Id=2490";

const COMPLIANT_RULES: ComplianceRule[] = [
  // India — FEMA / RBI PA-CB & AD-I banking framework
  ...addRegime(["skydo", "cashfree", "razorpay", "payglocal", "briskpe", "eximpe"], {
    currencies: ["INR"],
    countries: ["IN"],
    label: "FEMA compliant",
    regime: "IN · RBI PA-CB",
    title: "RBI PA-CB & FEMA compliant",
    detail: "Authorised by the Reserve Bank of India under the Payment Aggregator – Cross Border (PA-CB) framework and settled through RBI-regulated banking channels in compliance with FEMA, 1999.",
    sourceLabel: "RBI Authorised Payment System Operators",
    sourceUrl: RBI_URL,
  }),
  ...addRegime(["paypal", "payoneer", "xflow", "wise"], {
    currencies: ["INR"],
    countries: ["IN"],
    label: "FEMA compliant",
    regime: "IN · RBI PA-CB",
    title: "RBI PA-CB (In-Principle) & FEMA compliant",
    detail: "Holds RBI PA-CB authorization / in-principle approval or settles India transfers via RBI Authorised Dealer Category-I partner banks under FEMA regulations.",
    sourceLabel: "RBI Authorised Payment System Operators",
    sourceUrl: RBI_URL,
  }),
  ...addRegime(
    [
      "hdfc-bank", "icici-bank", "state-bank-of-india", "axis-bank", "idfc-first-bank",
      "kotak-bank", "indusind-bank", "canara-bank", "yes-bank", "federal-bank",
      "hsbc-global-money", "standard-chartered", "dbs-remit",
      "bookmyforex", "extravelmoney", "thomas-cook-india",
    ],
    {
      currencies: ["INR"],
      countries: ["IN"],
      label: "FEMA compliant",
      regime: "IN · RBI AD-I / AD-II",
      title: "RBI Authorised Dealer (FEMA compliant)",
      detail: "Licensed directly by the Reserve Bank of India as an Authorised Dealer bank (AD-I / AD-II) to process inbound remittances and LRS outward transfers under FEMA, 1999.",
      sourceLabel: "RBI Authorised Dealers & FEMA",
      sourceUrl: RBI_URL,
    },
  ),
  ...addRegime(
    [
      "western-union", "moneygram", "ria", "remitly", "xoom", "world-remit",
      "instarem", "xe", "ofx", "transfergo", "paysend", "taptap-send",
      "sendwave", "lemfi", "singx", "al-ansari-exchange", "lulu-exchange",
      "botim", "eand-money", "careem-pay", "stc-bank", "abound", "placid",
      "intermex", "viamericas", "sharemoney", "infinity", "mulya", "salt",
      "karbon", "winvesta", "pingpong", "refrens", "zendt", "airwallex",
      "nala", "payzoll", "dashx", "interactive-brokers", "zoltmoney",
    ],
    {
      currencies: ["INR"],
      countries: ["IN"],
      label: "FEMA compliant",
      regime: "IN · RBI MTSS / AD-I",
      title: "FEMA & RBI banking-rail compliant",
      detail: "Routes Indian Rupee transfers through RBI-authorized MTSS Indian Agents or Authorised Dealer Category-I (AD-I) partner banks in compliance with FEMA regulations.",
      sourceLabel: "RBI Cross-Border & MTSS Framework",
      sourceUrl: RBI_URL,
    },
  ),
  // India — FIU-IND registered VDA exchanges
  ...addRegime(["coindcx", "giottus", "flitpay", "zebpay", "suncrypto", "coinswitch", "koinbx"], {
    currencies: ["INR"],
    countries: ["IN"],
    label: "FIU-IND registered",
    regime: "IN · FIU-IND / PMLA",
    title: "FIU-IND registered VDA exchange",
    detail: "Registered as a Virtual Digital Asset (VDA) reporting entity with India’s Financial Intelligence Unit (FIU-IND) under PMLA, collecting mandatory 1% TDS and KYC.",
    sourceLabel: "FIU-IND VDA Reporting Entities",
    sourceUrl: "https://fiuindia.gov.in/",
  }),
  {
    slug: "binance",
    currencies: ["INR"],
    countries: ["IN"],
    status: "compliant",
    label: "FIU-IND registered",
    regime: "IN · FIU-IND / PMLA",
    title: "FIU-IND registered (since Aug 2024)",
    detail: "Binance resumed compliant Indian operations in August 2024 after registering with FIU-IND as a PMLA reporting entity and settling its ₹18.82 crore compliance penalty.",
    sourceLabel: "FIU-IND VDA Registration",
    sourceUrl: "https://fiuindia.gov.in/",
    updatedAt: COMPLIANCE_REVIEWED_AT,
  },

  // United States — FinCEN MSB / SEC-FINRA
  ...addRegime(
    [
      "wise", "remitly", "xoom", "paypal", "western-union", "moneygram", "ria",
      "world-remit", "xe", "ofx", "revolut", "airwallex", "payoneer", "mercury",
      "stripe", "intermex", "viamericas", "sharemoney", "placid", "taptap-send",
      "sendwave", "lemfi", "instarem", "paysend", "corpay", "convera",
      "coinbase", "kraken", "gemini", "abound", "remit2any", "boss-money",
      "nala", "skrill", "currencies-direct", "moneycorp", "torfx", "ebury",
      "transfermate", "flywire",
    ],
    {
      currencies: ["USD"],
      countries: ["US"],
      label: "FinCEN MSB",
      regime: "US · FinCEN / State MTL",
      title: "FinCEN MSB & US state licensed",
      detail: "Operates in the United States as a FinCEN-registered Money Services Business (or partnered FDIC bank) subject to CFPB Remittance Rule and Bank Secrecy Act AML rules.",
      sourceLabel: "FinCEN MSB Registration",
      sourceUrl: "https://www.fincen.gov/msb-state-selector",
    },
  ),
  {
    slug: "interactive-brokers",
    currencies: ["USD"],
    countries: ["US"],
    status: "compliant",
    label: "SEC / FINRA",
    regime: "US · SEC / FINRA / CFTC",
    title: "SEC, FINRA & CFTC regulated broker",
    detail: "Interactive Brokers LLC is regulated by the US SEC, FINRA and CFTC with direct interbank spot FX clearing and segregated client accounts.",
    sourceLabel: "FINRA BrokerCheck / IBKR",
    sourceUrl: "https://www.interactivebrokers.com/en/general/about/regulatory-registrations.php",
    updatedAt: COMPLIANCE_REVIEWED_AT,
  },

  // United Kingdom — FCA
  ...addRegime(
    [
      "wise", "revolut", "monzo", "starling", "hsbc-global-money", "standard-chartered",
      "remitly", "world-remit", "taptap-send", "sendwave", "lemfi", "xe", "ofx",
      "currencies-direct", "torfx", "moneycorp", "equals-money", "ebury", "corpay",
      "convera", "atlantic-money", "transfergo", "instarem", "airwallex", "payoneer",
      "paypal", "western-union", "moneygram", "ria", "paysend", "skrill",
      "interactive-brokers", "worldfirst", "lumon", "key-currency", "sokin",
      "nala", "talkremit", "transfermate", "flywire", "kraken", "coinbase",
      "caxton", "fairfx", "passto", "ifx-payments", "smart-currency-exchange", "currency-transfer", "multipass",
    ],
    {
      currencies: ["GBP"],
      countries: ["GB"],
      label: "FCA regulated",
      regime: "UK · FCA",
      title: "UK FCA authorised / regulated",
      detail: "Authorised by the UK Financial Conduct Authority (FCA) under the Payment Services Regulations 2017, Electronic Money Regulations, or FSMA with safeguarded customer funds.",
      sourceLabel: "UK FCA Financial Services Register",
      sourceUrl: "https://register.fca.org.uk/",
    },
  ),

  // European Union / EEA — PSD2 / BaFin / Central Bank of Ireland / LBoL / DNB
  ...addRegime(
    [
      "wise", "revolut", "n26", "transfergo", "atlantic-money", "airwallex",
      "paypal", "payoneer", "remitly", "western-union", "moneygram", "ria",
      "xe", "ebury", "corpay", "convera", "currencyfair", "skrill",
      "orange-money", "bitvavo", "kraken", "coinbase", "sokin", "transfermate",
      "flywire", "interactive-brokers", "world-remit", "taptap-send",
      "paysend", "instarem", "currencies-direct", "moneycorp",
      "qonto", "finom", "paysera", "ibanfirst", "moneytrans", "zen-com", "mollie",
    ],
    {
      currencies: ["EUR"],
      countries: [
        "AT", "BE", "BG", "CY", "CZ", "DE", "DK", "EE", "ES",
        "FI", "FR", "GR", "HR", "HU", "IE", "IT", "LT", "LU",
        "LV", "MT", "NL", "PL", "PT", "RO", "SE", "SI", "SK",
      ],
      label: "EU PSD2",
      regime: "EU · EBA / PSD2",
      title: "EU PSD2 authorised institution",
      detail: "Passported across the EEA as an EU licensed credit institution, Payment Institution or Electronic Money Institution supervised by its home EEA central bank / financial authority.",
      sourceLabel: "EBA EUCLID Payment Register",
      sourceUrl: "https://euclid.eba.europa.eu/",
    },
  ),

  // Singapore — MAS
  ...addRegime(
    [
      "dbs-remit", "ocbc", "uob", "hsbc-global-money", "standard-chartered",
      "wise", "revolut", "airwallex", "instarem", "singx", "youtrip",
      "remitly", "worldfirst", "statrys", "currenxie", "western-union",
      "moneygram", "interactive-brokers",
    ],
    {
      currencies: ["SGD"],
      countries: ["SG"],
      label: "MAS licensed",
      regime: "SG · MAS PSA",
      title: "MAS Major Payment Institution / Bank",
      detail: "Licensed by the Monetary Authority of Singapore (MAS) under the Banking Act or Payment Services Act for cross-border money transfer and FX services.",
      sourceLabel: "MAS Financial Institutions Directory",
      sourceUrl: "https://eservices.mas.gov.sg/fid",
    },
  ),

  // UAE — CBUAE & VARA
  ...addRegime(
    [
      "al-ansari-exchange", "lulu-exchange", "wio", "botim", "eand-money",
      "careem-pay", "hubpay", "wise", "hsbc-global-money", "standard-chartered",
      "western-union", "moneygram",
    ],
    {
      currencies: ["AED"],
      countries: ["AE"],
      label: "CBUAE licensed",
      regime: "AE · CBUAE",
      title: "Central Bank of UAE licensed",
      detail: "Licensed and supervised by the Central Bank of the UAE (CBUAE) as a bank, exchange house, or stored-value / payment services operator.",
      sourceLabel: "Central Bank of the UAE",
      sourceUrl: "https://www.centralbank.ae/",
    },
  ),
  {
    slug: "bitoasis",
    currencies: ["AED"],
    countries: ["AE"],
    status: "compliant",
    label: "VARA licensed",
    regime: "AE · Dubai VARA",
    title: "Dubai VARA licensed virtual asset exchange",
    detail: "BitOasis operates in Dubai under Virtual Assets Regulatory Authority (VARA) licensing with AED local bank deposit/withdrawal rails.",
    sourceLabel: "Dubai VARA Public Register",
    sourceUrl: "https://www.vara.ae/",
    updatedAt: COMPLIANCE_REVIEWED_AT,
  },

  // Nigeria — CBN IMTO
  ...addRegime(
    [
      "lemfi", "flutterwave", "sendwave", "world-remit", "western-union",
      "moneygram", "ria", "remitly", "wise", "taptap-send", "nala",
      "chipper-cash", "paga",
    ],
    {
      currencies: ["NGN"],
      countries: ["NG"],
      label: "CBN IMTO",
      regime: "NG · CBN IMTO",
      title: "CBN authorised IMTO / payment partner",
      detail: "Operates inbound NGN transfers in Nigeria under the Central Bank of Nigeria (CBN) International Money Transfer Operator (IMTO) / licensed settlement framework.",
      sourceLabel: "Central Bank of Nigeria IMTOs",
      sourceUrl: "https://www.cbn.gov.ng/",
    },
  ),

  // Australia — AUSTRAC / ASIC
  ...addRegime(
    [
      "commbank", "anz", "wise", "ofx", "revolut", "airwallex", "remitly",
      "instarem", "singx", "orbitremit", "flash-payments", "western-union",
      "moneygram", "xe", "torfx", "currencies-direct", "interactive-brokers",
      "btc-markets", "independent-reserve", "coinjar", "aussie-forex",
    ],
    {
      currencies: ["AUD"],
      countries: ["AU"],
      label: "AUSTRAC / ASIC",
      regime: "AU · AUSTRAC / ASIC",
      title: "AUSTRAC registered & ASIC regulated",
      detail: "Registered with AUSTRAC for Independent Remittance / Digital Currency Exchange reporting and regulated by ASIC (AFSL) / APRA in Australia.",
      sourceLabel: "AUSTRAC & ASIC Registers",
      sourceUrl: "https://www.austrac.gov.au/",
    },
  ),

  // Canada — FINTRAC MSB
  ...addRegime(
    [
      "cibc-global-money", "td-global-transfer", "wise", "remitbee", "knightsbridge-fx",
      "remitly", "western-union", "moneygram", "ria", "xe", "ofx",
      "airwallex", "payoneer", "venn", "interactive-brokers", "ndax",
      "kraken", "transfermate",
    ],
    {
      currencies: ["CAD"],
      countries: ["CA"],
      label: "FINTRAC MSB",
      regime: "CA · FINTRAC / OSFI",
      title: "Canadian Bank or FINTRAC MSB",
      detail: "Supervised in Canada by OSFI (Schedule I Bank) or registered with FINTRAC as a Money Services Business under the PCMLTFA and Bank of Canada RPAA.",
      sourceLabel: "FINTRAC MSB Registry",
      sourceUrl: "https://www.fintrac-canafe.gc.ca/",
    },
  ),

  // Brazil — Banco Central do Brasil (BCB)
  ...addRegime(
    [
      "wise", "remessa-online", "husky", "techfx", "higlobe", "arq",
      "global66", "bitso", "foxbit", "western-union", "moneygram",
      "remitly", "lemfi", "sendwave", "taptap-send", "payoneer", "dlocal",
      "nomad", "ria", "xoom", "world-remit", "xe", "paysend",
    ],
    {
      currencies: ["BRL"],
      countries: ["BR"],
      label: "BCB regulated",
      regime: "BR · Banco Central",
      title: "Banco Central do Brasil regulated FX",
      detail: "Operates cross-border BRL foreign exchange and PIX settlement directly or through correspondent banks authorised by Banco Central do Brasil (BCB).",
      sourceLabel: "Banco Central do Brasil",
      sourceUrl: "https://www.bcb.gov.br/",
    },
  ),

  // Colombia — Superintendencia Financiera de Colombia (SFC)
  ...addRegime(
    [
      "global66", "remitly", "wise", "western-union", "moneygram", "ria",
      "world-remit", "xoom", "sendwave", "taptap-send", "dlocal", "payoneer",
      "bitso", "intermex", "viamericas", "sharemoney", "arq",
    ],
    {
      currencies: ["COP"],
      countries: ["CO"],
      label: "SFC supervised",
      regime: "CO · SFC",
      title: "Superintendencia Financiera de Colombia channel",
      detail: "Settles cross-border COP remittances and local PSE / ACH Colombia payouts through banks, SEDPEs or exchange intermediaries supervised by the Superintendencia Financiera de Colombia (SFC).",
      sourceLabel: "Superintendencia Financiera de Colombia",
      sourceUrl: "https://www.superfinanciera.gov.co/",
    },
  ),

  // Mexico — CNBV / Banxico
  ...addRegime(
    [
      "bitso", "arq", "global66", "higlobe", "wise", "remitly", "sendwave", "xoom",
      "western-union", "moneygram", "ria", "intermex", "viamericas", "sharemoney", "dlocal",
    ],
    {
      currencies: ["MXN"],
      countries: ["MX"],
      label: "CNBV / Banxico",
      regime: "MX · CNBV / Banxico",
      title: "CNBV & Banxico SPEI compliant",
      detail: "Settles MXN cross-border remittances through institutions supervised by Mexico’s CNBV and Banxico SPEI clearing rules.",
      sourceLabel: "CNBV Financial Entities",
      sourceUrl: "https://www.gob.mx/cnbv",
    },
  ),

  // Philippines — BSP
  ...addRegime(
    [
      "gcash", "bdo-unibank", "bpi-ph", "coins-ph", "wise", "remitly", "taptap-send",
      "sendwave", "al-ansari-exchange", "careem-pay",
      "western-union", "moneygram", "ria", "world-remit", "xoom", "instarem", "pouch-ph",
    ],
    {
      currencies: ["PHP"],
      countries: ["PH"],
      label: "BSP licensed",
      regime: "PH · BSP",
      title: "Bangko Sentral ng Pilipinas supervised",
      detail: "Licensed by the Bangko Sentral ng Pilipinas (BSP) as a bank, EMI, or Remittance and Transfer Company (or partnered with BSP-supervised payout channels).",
      sourceLabel: "Bangko Sentral ng Pilipinas",
      sourceUrl: "https://www.bsp.gov.ph/",
    },
  ),

  // Kenya — CBK
  ...addRegime(
    [
      "mpesa-global", "nala", "sendwave", "taptap-send", "world-remit",
      "remitly", "western-union", "moneygram", "lemfi", "chipper-cash", "airtel-money",
      "ria", "wise", "flutterwave", "xe", "mukuru", "dahabshiil", "talkremit",
    ],
    {
      currencies: ["KES"],
      countries: ["KE"],
      label: "CBK licensed",
      regime: "KE · CBK",
      title: "Central Bank of Kenya authorised",
      detail: "Authorised by the Central Bank of Kenya (CBK) under the Money Remittance Regulations / National Payment System Act or settled via CBK-licensed partners.",
      sourceLabel: "Central Bank of Kenya",
      sourceUrl: "https://www.centralbank.go.ke/",
    },
  ),

  // Ghana — Bank of Ghana (BoG)
  ...addRegime(
    [
      "sendwave", "taptap-send", "world-remit", "remitly", "lemfi", "nala",
      "western-union", "moneygram", "ria", "chipper-cash", "flutterwave", "wise",
    ],
    {
      currencies: ["GHS"],
      countries: ["GH"],
      label: "BoG authorised",
      regime: "GH · Bank of Ghana",
      title: "Bank of Ghana authorised DEMI / remittance partner",
      detail: "Settles inbound GHS bank and mobile-money remittances through Bank of Ghana (BoG) licensed banks, Dedicated Electronic Money Issuers (DEMIs) and authorised remittance partners.",
      sourceLabel: "Bank of Ghana",
      sourceUrl: "https://www.bog.gov.gh/",
    },
  ),

  // Morocco — Bank Al-Maghrib (BAM)
  ...addRegime(
    [
      "attijariwafa-bank", "cih-bank", "wafacash", "cash-plus-ma",
      "western-union", "moneygram", "remitly", "world-remit", "ria",
      "taptap-send", "wise", "moneytrans",
    ],
    {
      currencies: ["MAD"],
      countries: ["MA"],
      label: "BAM licensed",
      regime: "MA · Bank Al-Maghrib",
      title: "Bank Al-Maghrib authorised bank / payment partner",
      detail: "Licensed by Bank Al-Maghrib (BAM) as a Moroccan bank or payment institution (établissement de paiement), or settles inbound MAD remittances via BAM-authorised payout partners.",
      sourceLabel: "Bank Al-Maghrib (BAM)",
      sourceUrl: "https://www.bkam.ma/",
    },
  ),

  // South Africa — SARB / FSCA
  ...addRegime(
    [
      "shyft", "mukuru", "hello-paisa", "futureforex", "mama-money",
      "wise", "western-union", "moneygram", "remitly", "world-remit",
      "ria", "xe", "ofx", "currencies-direct",
    ],
    {
      currencies: ["ZAR"],
      countries: ["ZA"],
      label: "SARB ADLA",
      regime: "ZA · SARB FinSurv",
      title: "SARB Authorised Dealer / ADLA",
      detail: "Authorised by the South African Reserve Bank (SARB) Financial Surveillance Department as an Authorised Dealer or ADLA under SA Exchange Control Regulations.",
      sourceLabel: "South African Reserve Bank",
      sourceUrl: "https://www.resbank.co.za/",
    },
  ),
  ...addRegime(["valr", "luno"], {
    currencies: ["ZAR"],
    countries: ["ZA"],
    label: "FSCA CASP",
    regime: "ZA · FSCA",
    title: "South Africa FSCA licensed CASP",
    detail: "Licensed by the Financial Sector Conduct Authority (FSCA) as an authorised Crypto Asset Service Provider (CASP) in South Africa.",
    sourceLabel: "FSCA Licensed CASPs",
    sourceUrl: "https://www.fsca.co.za/",
  }),

  // Saudi Arabia — SAMA
  ...addRegime(
    [
      "stc-bank", "barq", "urpay", "tiqmo", "mobily-pay", "d360", "enjaz",
      "western-union", "moneygram", "ria",
    ],
    {
      currencies: ["SAR"],
      countries: ["SA"],
      label: "SAMA licensed",
      regime: "SA · SAMA",
      title: "Saudi Central Bank (SAMA) licensed",
      detail: "Licensed and supervised by the Saudi Central Bank (SAMA) for cross-border digital wallet and international remittance services.",
      sourceLabel: "Saudi Central Bank (SAMA)",
      sourceUrl: "https://www.sama.gov.sa/",
    },
  ),

  // Malaysia — BNM
  ...addRegime(
    [
      "maybank", "sunway-money", "moneymatch", "merchantrade", "bigpay",
      "wise", "instarem", "western-union", "moneygram", "remitly",
      "ria", "world-remit", "taptap-send", "paysend",
    ],
    {
      currencies: ["MYR"],
      countries: ["MY"],
      label: "BNM licensed",
      regime: "MY · Bank Negara",
      title: "Bank Negara Malaysia licensed",
      detail: "Licensed by Bank Negara Malaysia (BNM) under the Financial Services Act or Money Services Business Act.",
      sourceLabel: "Bank Negara Malaysia",
      sourceUrl: "https://www.bnm.gov.my/",
    },
  ),

  // Thailand — Bank of Thailand (BOT) & SEC Thailand
  ...addRegime(
    [
      "kbank-th", "deemoney", "wise", "remitly", "western-union",
      "moneygram", "ria", "world-remit", "instarem", "xoom", "paysend",
    ],
    {
      currencies: ["THB"],
      countries: ["TH"],
      label: "BOT licensed",
      regime: "TH · Bank of Thailand",
      title: "Bank of Thailand licensed bank / money transfer channel",
      detail: "Licensed by the Bank of Thailand (BOT) under the Payment Systems Act / Exchange Control Act, or settles THB PromptPay and bank payouts through BOT-authorised Thai partner banks.",
      sourceLabel: "Bank of Thailand",
      sourceUrl: "https://www.bot.or.th/",
    },
  ),
  {
    slug: "bitkub",
    currencies: ["THB"],
    countries: ["TH"],
    status: "compliant",
    label: "SEC Thailand",
    regime: "TH · SEC Thailand",
    title: "SEC Thailand licensed digital asset exchange",
    detail: "Bitkub Online Co., Ltd. is licensed by Thailand’s Ministry of Finance and supervised by the Securities and Exchange Commission (SEC) of Thailand with local THB banking rails.",
    sourceLabel: "SEC Thailand Licensed Operators",
    sourceUrl: "https://www.sec.or.th/",
    updatedAt: COMPLIANCE_REVIEWED_AT,
  },

  // Bangladesh — Bangladesh Bank (BB)
  ...addRegime(["bkash", "western-union", "moneygram", "ria", "remitly", "taptap-send", "world-remit"], {
    currencies: ["BDT"],
    countries: ["BD"],
    label: "BB licensed",
    regime: "BD · Bangladesh Bank",
    title: "Bangladesh Bank authorised MFS / remittance",
    detail: "Settles inbound remittances into Bangladesh through Bangladesh Bank Authorised Dealer banks and licensed Mobile Financial Services (MFS).",
    sourceLabel: "Bangladesh Bank Remittance",
    sourceUrl: "https://www.bb.org.bd/",
  }),

  // Pakistan — State Bank of Pakistan (SBP / PRI)
  ...addRegime(
    [
      "easypaisa", "sadapay", "nayapay", "ace-money-transfer",
      "remitly", "western-union", "moneygram", "ria", "world-remit",
      "taptap-send", "sendwave", "lemfi", "wise", "placid",
    ],
    {
      currencies: ["PKR"],
      countries: ["PK"],
      label: "SBP / PRI",
      regime: "PK · SBP / PRI",
      title: "State Bank of Pakistan / PRI channel",
      detail: "Settles home remittances to Pakistan through State Bank of Pakistan (SBP) Authorised Dealers, licensed EMIs and the Pakistan Remittance Initiative (PRI).",
      sourceLabel: "Pakistan Remittance Initiative (PRI)",
      sourceUrl: "https://www.pri.gov.pk/",
    },
  ),

  // Hong Kong — HKMA / Customs MSO
  ...addRegime(["hsbc-global-money", "standard-chartered", "airwallex", "currenxie", "statrys", "worldfirst", "wise", "instarem", "interactive-brokers"], {
    currencies: ["HKD"],
    countries: ["HK"],
    label: "HKMA / MSO",
    regime: "HK · HKMA / C&ED",
    title: "HKMA Bank / Licensed MSO",
    detail: "Regulated in Hong Kong by the HKMA (Licensed Bank / SVF) or Hong Kong Customs & Excise as a licensed Money Service Operator (MSO).",
    sourceLabel: "Hong Kong Monetary Authority",
    sourceUrl: "https://www.hkma.gov.hk/",
  }),

  // Switzerland — FINMA / SRO
  ...addRegime(["b-sharpe", "alpian", "yuh", "wise", "revolut", "interactive-brokers", "western-union", "moneygram"], {
    currencies: ["CHF"],
    countries: ["CH"],
    label: "FINMA / SRO",
    regime: "CH · FINMA / VQF",
    title: "Swiss FINMA / SRO regulated",
    detail: "Supervised in Switzerland by FINMA or a FINMA-recognised Self-Regulatory Organisation (SRO) under Swiss AMLA financial intermediary rules.",
    sourceLabel: "FINMA Supervised Institutions",
    sourceUrl: "https://www.finma.ch/",
  }),

  // Japan — FSA Japan
  ...addRegime(
    [
      "wise", "revolut", "remitly", "smiles-remit", "sbi-remit", "kyodai-remittance",
      "dcom", "seven-bank", "western-union", "moneygram", "ria",
      "payoneer", "airwallex", "interactive-brokers",
    ],
    {
      currencies: ["JPY"],
      countries: ["JP"],
      label: "FSA Japan",
      regime: "JP · FSA Kanto",
      title: "Japan FSA Funds Transfer Provider",
      detail: "Registered with Japan’s Financial Services Agency (FSA) under the Payment Services Act for cross-border funds transfers.",
      sourceLabel: "Financial Services Agency Japan",
      sourceUrl: "https://www.fsa.go.jp/en/",
    },
  ),

  // South Korea — MOEF & FIU Korea
  ...addRegime(
    [
      "sentbe", "kakaobank", "hanpass", "moin", "wirebarley", "gme-remit", "e9pay",
      "wise", "western-union", "moneygram", "remitly",
    ],
    {
      currencies: ["KRW"],
      countries: ["KR"],
      label: "MOEF licensed",
      regime: "KR · MOEF / FSS",
      title: "Korea MOEF licensed FX / remittance",
      detail: "Licensed by South Korea’s Ministry of Economy and Finance (MOEF) or Financial Supervisory Service (FSS) for small-amount overseas remittances.",
      sourceLabel: "Bank of Korea / MOEF",
      sourceUrl: "https://www.bok.or.kr/eng/main/main.do",
    },
  ),
  ...addRegime(["upbit", "bithumb", "coinone"], {
    currencies: ["KRW"],
    countries: ["KR"],
    label: "FIU Korea",
    regime: "KR · KoFIU",
    title: "KoFIU registered KRW exchange",
    detail: "Registered Virtual Asset Service Provider with Korea Financial Intelligence Unit (KoFIU) offering real-name verified KRW bank accounts.",
    sourceLabel: "Korea Financial Intelligence Unit",
    sourceUrl: "https://www.kofiu.go.kr/",
  }),

  // Indonesia — Bank Indonesia (BI) / OJK
  ...addRegime(
    [
      "flip", "topremit", "transfez", "wise", "instarem", "indodax",
      "western-union", "moneygram", "remitly", "ria", "world-remit",
    ],
    {
      currencies: ["IDR"],
      countries: ["ID"],
      label: "BI licensed",
      regime: "ID · Bank Indonesia",
      title: "Bank Indonesia licensed PSP / exchange",
      detail: "Licensed by Bank Indonesia (BI) as a Fund Transfer Provider (PJP) or by Bappebti / OJK for domestic IDR settlement.",
      sourceLabel: "Bank Indonesia Payment Systems",
      sourceUrl: "https://www.bi.go.id/",
    },
  ),
];

export const PROVIDER_COMPLIANCE_RULES: ComplianceRule[] = [...ALERTS, ...COMPLIANT_RULES];

/** A provider slug as the compliance rules key it: market prefix dropped, renamed brands mapped to today's slug. */
export function normalizeComplianceSlug(slug: string): string {
  const raw = slug.replace(/^market:/i, "").trim().toLowerCase();
  return ALIASES[raw] ?? raw;
}
const normalizeSlug = normalizeComplianceSlug;

function matchesRule(rule: ComplianceRule, route: ComplianceRoute): boolean {
  const from = route.from?.trim().toUpperCase();
  const to = route.to?.trim().toUpperCase();
  const srcC = route.sourceCountry?.trim().toUpperCase();
  const dstC = route.destinationCountry?.trim().toUpperCase();
  const dir = rule.direction ?? "either";

  const hasCurrencyList = Boolean(rule.currencies?.length);
  const hasCountryList = Boolean(rule.countries?.length);
  if (!hasCurrencyList && !hasCountryList) return true;

  const currencyHit = hasCurrencyList && (
    (dir !== "to" && Boolean(from && rule.currencies!.includes(from))) ||
    (dir !== "from" && Boolean(to && rule.currencies!.includes(to)))
  );
  const countryHit = hasCountryList && (
    (dir !== "to" && Boolean(srcC && rule.countries!.includes(srcC))) ||
    (dir !== "from" && Boolean(dstC && rule.countries!.includes(dstC)))
  );
  return currencyHit || countryHit;
}

function scoreRule(rule: ComplianceRule, route: ComplianceRoute): number {
  const statusWeight = rule.status === "alert" ? 1000 : rule.status === "caution" ? 500 : 100;
  const from = route.from?.trim().toUpperCase();
  const to = route.to?.trim().toUpperCase();
  const srcC = route.sourceCountry?.trim().toUpperCase();
  const dstC = route.destinationCountry?.trim().toUpperCase();
  const hasIndia = from === "INR" || to === "INR" || srcC === "IN" || dstC === "IN";
  const indiaBonus = hasIndia && rule.regime.startsWith("IN ") ? 50 : 0;
  const toHit = Boolean((to && rule.currencies?.includes(to)) || (dstC && rule.countries?.includes(dstC))) ? 20 : 0;
  const fromHit = Boolean((from && rule.currencies?.includes(from)) || (srcC && rule.countries?.includes(srcC))) ? 10 : 0;
  return statusWeight + indiaBonus + toHit + fromHit;
}

function toBadgeInfo(rule: ComplianceRule): ComplianceBadgeInfo {
  const { slug: _slug, currencies: _c, countries: _co, direction: _d, ...info } = rule;
  return info;
}

/**
 * Returns the highest-priority corridor compliance badge or regulatory alert
 * for a provider slug on a given route, or null when none applies. `live`
 * adds reviewed alerts from the database (provider news), which rank with the
 * hand-written rules: an alert outranks a caution, which outranks a licence.
 */
export function complianceFor(slug: string, route: ComplianceRoute, live: readonly ComplianceRule[] = []): ComplianceBadgeInfo | null {
  const key = normalizeSlug(slug);
  const matching = [...live, ...PROVIDER_COMPLIANCE_RULES].filter((rule) => normalizeSlug(rule.slug) === key && matchesRule(rule, route));
  if (!matching.length) return null;
  matching.sort((a, b) => scoreRule(b, route) - scoreRule(a, route));
  return toBadgeInfo(matching[0]!);
}

/** Returns all active regulatory alerts for a provider on the given route. */
export function complianceAlertsFor(slug: string, route: ComplianceRoute, live: readonly ComplianceRule[] = []): ComplianceBadgeInfo[] {
  const key = normalizeSlug(slug);
  return [...live, ...PROVIDER_COMPLIANCE_RULES]
    .filter((rule) => normalizeSlug(rule.slug) === key && rule.status === "alert" && matchesRule(rule, route))
    .map(toBadgeInfo);
}
