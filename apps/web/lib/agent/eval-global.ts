import type { EvalCase } from "./eval-prompts";

const UK_PERSONAL_WS = {
  name: "London Personal",
  entityCountry: "GB",
  targetCountries: ["DE", "NG", "US"],
  settlementCurrencies: ["GBP"],
  interests: ["personal-remittance", "fx-rates"],
  building: null,
};

const US_PERSONAL_WS = {
  name: "California Personal",
  entityCountry: "US",
  targetCountries: ["MX", "BR", "PH"],
  settlementCurrencies: ["USD"],
  interests: ["personal-remittance"],
  building: null,
};

const JP_EXPAT_WS = {
  name: "Tokyo Personal",
  entityCountry: "JP",
  targetCountries: ["GB", "US"],
  settlementCurrencies: ["JPY"],
  interests: ["personal-remittance", "fx-rates"],
  building: null,
};

const AE_PERSONAL_WS = {
  name: "Dubai Personal",
  entityCountry: "AE",
  targetCountries: ["PH", "IN"],
  settlementCurrencies: ["AED"],
  interests: ["personal-remittance"],
  building: null,
};

const SG_PERSONAL_WS = {
  name: "Singapore Personal",
  entityCountry: "SG",
  targetCountries: ["MY", "IN"],
  settlementCurrencies: ["SGD"],
  interests: ["personal-remittance"],
  building: null,
};

const US_BIZ_WS = {
  name: "Bay Area SaaS Inc",
  entityCountry: "US",
  targetCountries: ["BR", "MX", "EU"],
  settlementCurrencies: ["USD"],
  interests: ["business-payouts", "payroll"],
  building: "B2B SaaS",
};

const CH_PERSONAL_WS = {
  name: "Zurich Personal",
  entityCountry: "CH",
  targetCountries: ["FR", "DE"],
  settlementCurrencies: ["CHF"],
  interests: ["personal-remittance", "fx-rates"],
  building: null,
};

const PT_FREELANCER_WS = {
  name: "Lisbon Design Studio",
  entityCountry: "PT",
  targetCountries: ["US", "GB"],
  settlementCurrencies: ["EUR"],
  interests: ["freelancer-receiving", "fx-rates"],
  building: "Independent product design",
};

const CA_PERSONAL_WS = {
  name: "Toronto Personal",
  entityCountry: "CA",
  targetCountries: ["AU", "GB"],
  settlementCurrencies: ["CAD"],
  interests: ["personal-remittance"],
  building: null,
};

/**
 * 10 demanding, real-world global stress-test questions outside USD->INR.
 * Tests live multi-provider pricing, non-India local rails/taxes/regulations,
 * small-rate precision, FX timing analytics, returning-user vs promo filtering,
 * and human-grade misconception correction.
 */
export const GLOBAL_EVAL_CASES: EvalCase[] = [
  {
    id: "GL01",
    product: "metabolic",
    category: "global-uk-eu-large",
    mode: "standard",
    question:
      "I'm in London and need to send £15,000 to my contractor in Berlin (EUR). Is Wise actually cheapest, or do Atlantic Money, TransferGo, Paysend, or Revolut beat it? And what happens if I do this on a Sunday?",
    workspace: UK_PERSONAL_WS,
    expectAgents: ["railor", "web"],
    expectSignals: [
      "atlantic\\s*money",
      "wise",
      "revolut",
      "transfergo|paysend",
      "weekend|sunday|1%|market.*closed",
      "sepa|iban",
    ],
    expectOptions: true,
    expectWarnings: true,
  },
  {
    id: "GL02",
    product: "metabolic",
    category: "global-us-mexico",
    mode: "standard",
    question:
      "I send $1,000 every month from California to my parents in Guadalajara, Mexico (MXN). Ignore first-transfer teaser rates — who actually lands the most pesos for a returning customer to a CLABE bank account vs cash pickup, and does the 2026 US 1% remittance tax hit me?",
    workspace: US_PERSONAL_WS,
    expectAgents: ["railor", "web"],
    expectSignals: [
      "clabe|spei",
      "sendwave|xoom|ria|wise|remitly",
      "1%|excise",
      "cash|money order|cashier",
      "bank|ach|electronic|exempt|avoid|does not apply|not apply",
    ],
    expectOptions: true,
  },
  {
    id: "GL03",
    product: "metabolic",
    category: "global-japan-uk",
    mode: "standard",
    question:
      "I'm a UK expat working in Tokyo sending ¥250,000 JPY back to my Barclays UK account (GBP) every month. Compare Wise, Revolut, Western Union, OFX, and Japanese bank wires — exact JPY/GBP rates (not rounded to 0.0048), hidden lifting fees, and whether Japan requires My Number or reporting.",
    workspace: JP_EXPAT_WS,
    expectAgents: ["railor", "web"],
    expectSignals: [
      "wise",
      "0\\.004\\d{2,}|0\\.00\\d{4}",
      "my\\s*number|individual\\s*number|foreign\\s*exchange|1\\s*million|1,000,000",
      "lifting|correspondent|intermediary|swift",
      "sort\\s*code|fps|faster\\s*payments|iban",
    ],
    expectOptions: true,
    expectWarnings: true,
  },
  {
    id: "GL04",
    product: "metabolic",
    category: "global-uae-philippines",
    mode: "standard",
    question:
      "Working in Dubai and sending 5,000 AED to Manila (PHP) to my family's GCash or BDO account. Compare Al Ansari, Careem Pay, Wise, Taptap Send, and UAE bank wires — watch out for VAT on exchange house fees and InstaPay's ₱50,000 limit.",
    workspace: AE_PERSONAL_WS,
    expectAgents: ["railor", "web"],
    expectSignals: [
      "al\\s*ansari|careem",
      "wise",
      "gcash|instapay|pesonet",
      "50,000|50000",
      "5%|vat",
      "3\\.6725|peg",
    ],
    expectOptions: true,
    expectWarnings: true,
  },
  {
    id: "GL05",
    product: "metabolic",
    category: "global-sg-my",
    mode: "standard",
    question:
      "I'm in Singapore sending SGD 3,000 to my Maybank account in Malaysia (MYR). Compare PayNow-DuitNow bank transfer (DBS/OCBC/UOB) vs Wise vs SingX vs Ria — exact net MYR, daily caps, and which arrives fastest.",
    workspace: SG_PERSONAL_WS,
    expectAgents: ["railor", "web"],
    expectSignals: [
      "paynow|duitnow",
      "wise",
      "singx|ria",
      "1,000|1000|daily|limit|cap",
      "instant|seconds|minutes",
    ],
    expectOptions: true,
  },
  {
    id: "GL06",
    product: "metabolic",
    category: "global-us-brazil",
    mode: "standard",
    question:
      "My US startup is paying a contractor in São Paulo $4,000 USD (BRL), and I also want to send $1,000 personally to a friend via Pix. What Brazil IOF tax applies, how do Wise, Remitly, Sendwave, and USDC stablecoins compare, and what CPF/Pix key details do I need?",
    workspace: US_BIZ_WS,
    expectAgents: ["railor", "web"],
    expectSignals: [
      "iof",
      "pix",
      "cpf|cnpj",
      "wise",
      "usdc|stablecoin",
    ],
    expectOptions: true,
    expectWarnings: true,
  },
  {
    id: "GL07",
    product: "metabolic",
    category: "global-uk-nigeria",
    mode: "standard",
    question:
      "Sending £1,500 from Manchester to Lagos (NGN). Can I send via Binance P2P or Wise, or are LemFi, Sendwave, TapTap Send, and NALA better? Flag CBN/IMTO regulations and exact NUBAN bank details needed.",
    workspace: UK_PERSONAL_WS,
    expectAgents: ["railor", "web"],
    expectSignals: [
      "binance",
      "cbn|imto|sec",
      "lemfi|sendwave|taptap|nala",
      "nuban|10[- ]?digit",
    ],
    expectOptions: true,
    expectWarnings: true,
  },
  {
    id: "GL08",
    product: "metabolic",
    category: "global-ch-eu-timing",
    mode: "standard",
    question:
      "I earn in Zurich and want to move CHF 20,000 to my EUR bank account in France. Should I convert today based on 90-day CHF/EUR rates, and how do Wise, Revolut, Alpian/Yuh, and Swiss bank wires compare on hidden CHF→EUR spreads and SEPA fees?",
    workspace: CH_PERSONAL_WS,
    expectAgents: ["railor", "web"],
    expectSignals: [
      "percentile|90[- ]?day|high|low",
      "wise",
      "revolut",
      "sepa|iban",
      "chf|eur",
    ],
    expectOptions: true,
  },
  {
    id: "GL09",
    product: "metabolic",
    category: "global-eu-freelancer",
    mode: "standard",
    question:
      "I'm a freelance designer living in Lisbon (Portugal, EUR) with US clients paying me $6,000/month and UK clients paying £2,500/month. Compare Wise Business, Airwallex, Revolut Business, and Payoneer — exact local receiving rails (ACH/FPS/SEPA), conversion fees, and whether US clients owe the 1% remittance tax.",
    workspace: PT_FREELANCER_WS,
    expectAgents: ["railor", "web"],
    expectSignals: [
      "wise",
      "airwallex|revolut|payoneer",
      "ach|routing",
      "fps|faster\\s*payments|sort\\s*code",
      "sepa|iban",
      "1%|cash|bank.*exempt|does not apply|not apply",
    ],
    expectOptions: true,
  },
  {
    id: "GL10",
    product: "metabolic",
    category: "global-ca-au-myths",
    mode: "standard",
    question:
      "My friend in Toronto wants to send CAD 12,000 to buy a car in Sydney (AUD) by Monday morning. He thinks banks charge $0 because they advertise 'no wire fee', that FINTRAC/AUSTRAC will freeze anything over $10,000, and that buying USDT on Coinbase and sending it to Australia avoids all fees and spreads. Correct every misconception and give him the best real route.",
    workspace: CA_PERSONAL_WS,
    expectAgents: ["railor", "web"],
    expectSignals: [
      "fx\\s*(?:markup|spread|margin)|exchange\\s*rate\\s*(?:markup|spread)",
      "fintrac|austrac",
      "report|threshold|not.*freeze|doesn't\\s*freeze|automatic\\s*report|10,000",
      "usdt|coinbase|spread|fee|1:1|parity",
      "bsb|payid|osko|npp",
      "wise|ofx|remitbee",
    ],
    expectOptions: true,
    expectWarnings: true,
  },
];
