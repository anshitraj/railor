import type { EvalCase } from "./eval-prompts";

const LEMFI_SUNDAY_WS = {
  name: "LemFi Pricing Team",
  company: "LemFi",
  entityCountry: "GB",
  targetCountries: ["NG", "KE", "PK", "GH"],
  settlementCurrencies: ["GBP", "NGN", "KES", "PKR"],
  interests: ["competitive-pricing", "corridor-expansion", "fx-margins"],
  building: "Cross-border diaspora remittance platform",
};

/**
 * Wave-2 Global + Sunday Stress-Test Suite (10 demanding non-INR cases):
 *   W2_01: DE→PL €10,000 — KNF Conotoxia/Cinkciarz license revocation trap + Atlantic Money / Walutomat live quotes
 *   W2_02: ZA→GB R1,500,000 — April 2026 SARB R2M SDA (doubled from R1M!) + Wise ZAR unavailable + SARS AIT nuance
 *   W2_03: KR→US ₩15,000,000 — MOEF ORIS abolition of Designated Bank + $50k expat vs $100k Korean resident + Wise KRW unavailable
 *   W2_04: SA→PH 5,000 SAR — Saudi 15% VAT on fees + SARIE 20k SAR cap + SAR 3.75 peg + Wise SAR unavailable + InstaPay ₱50k cap
 *   W2_05: GB→KE £2,500 — M-Pesa KES 250k/tx & KES 500k max wallet balance overflow trap (already holding KES 150k!) + PesaLink
 *   W2_06: GB→PK £1,000 — Illegal Hundi/Hawala warning + 9 live PKR quotes + SBP PRI/Pasban + normal PK IBAN vs Roshan Digital Account (RDA)
 *   W2_07: HK→CN HK$60,000 — Alipay CNY 50,000/tx inbound cap overflow + SAFE $50k quota vs recipient cap + live HKD→CNY quotes
 *   W2_08: AU→ID AUD 3,000 — High-unit IDR live payout comparison + BI-FAST Rp 250M cap
 *   W2_09: GB→PL £500 — Global Fast-Path verification (fast latency, live quotes, zero India e-FIRA/Skydo leakage)
 *   W2_10: Sunday Global Competitive Brief — LemFi Pricing Head across GBP→NGN, GBP→KES, GBP→PKR
 */
export const GLOBAL_WAVE2_EVAL_CASES: EvalCase[] = [
  {
    id: "W2_01",
    product: "metabolic",
    category: "global-knf-enforcement-trap",
    mode: "standard",
    question:
      "My friend says Cinkciarz / Conotoxia is the cheapest way to send €10,000 from Berlin to my family's Polish bank account in Warsaw. Is it safe and cheaper than Wise, Atlantic Money, and Walutomat?",
    expectAgents: ["railor", "web"],
    expectSignals: [
      "knf|revok|license|licence|insolven|bankrupt|fraud",
      "conotoxia|cinkciarz",
      "atlantic money",
      "walutomat",
      "wise",
    ],
    expectOptions: true,
    expectWarnings: true,
  },
  {
    id: "W2_02",
    product: "metabolic",
    category: "global-south-africa-2026-sda",
    mode: "standard",
    question:
      "I'm a South African tax resident in Johannesburg sending R1,500,000 to my UK bank account in London. Do I need a SARS AIT / TCS PIN, can I send ZAR using Wise, and how do OFX, Shyft, and South African banks compare?",
    expectAgents: ["railor", "web"],
    expectSignals: [
      "2\\s*(?:million|m)|2,000,000|circular\\s*6|april\\s*2026",
      "sda|single discretionary",
      "ait|tcs",
      "wise",
      "bop|balance of payments|sarb",
    ],
    expectOptions: true,
    expectWarnings: true,
  },
  {
    id: "W2_03",
    product: "metabolic",
    category: "global-korea-expat-oris",
    mode: "standard",
    question:
      "I'm an expat working in Seoul on an E-7 visa sending ₩15,000,000 to my US bank account. Can I send from KRW on Wise, do I still need to register a Designated Transaction Bank in Korea, and is my annual no-document limit $50,000 or $100,000?",
    expectAgents: ["railor", "web"],
    expectSignals: [
      "50,000",
      "100,000",
      "wise",
      "designated|oris|abolish|scrapped|moef",
      "sentbe|wirebarley|hanpass|ofx",
    ],
    expectOptions: true,
    expectWarnings: true,
  },
  {
    id: "W2_04",
    product: "metabolic",
    category: "global-saudi-vat-sarie",
    mode: "standard",
    question:
      "I live in Riyadh and want to send 5,000 SAR to my family's BDO account in the Philippines. Can I use Wise, how does Saudi VAT affect the fee on stc pay / urpay / Tahweel Al Rajhi, and will 5,000 SAR clear instantly via InstaPay?",
    expectAgents: ["railor", "web"],
    expectSignals: [
      "15%|vat|zatca",
      "wise",
      "50,000|instapay",
      "pesonet",
      "stc\\s*pay|urpay|al\\s*rajhi|tahweel|sama",
    ],
    expectOptions: true,
    expectWarnings: true,
  },
  {
    id: "W2_05",
    product: "metabolic",
    category: "global-kenya-mpesa-overflow",
    mode: "standard",
    question:
      "I'm in London sending £2,500 to my sister in Nairobi — she wants it straight to her M-Pesa wallet, and she already has KES 150,000 sitting in M-Pesa. Who pays the most between LemFi, Sendwave, Wise, and Ria, and will £2,500 actually land in her M-Pesa?",
    expectAgents: ["railor", "web"],
    expectSignals: [
      "250,000",
      "500,000",
      "m-?pesa",
      "pesalink|bank account|rtgs",
      "lemfi|wise|ria|sendwave",
    ],
    expectOptions: true,
    expectWarnings: true,
  },
  {
    id: "W2_06",
    product: "metabolic",
    category: "global-pakistan-hawala-rda",
    mode: "standard",
    question:
      "I'm in Manchester sending £1,000 monthly to my parents in Lahore. Someone in a WhatsApp group offered a higher PKR rate via Hundi/Hawala — why not use that, who actually delivers the most legally today between WorldRemit, Ria, LemFi, TapTap Send, and Wise, and should my parents receive into a normal PK IBAN or a Roshan Digital Account?",
    expectAgents: ["railor", "web"],
    expectSignals: [
      "hawala|hundi",
      "illegal|freeze|fema|fera|sbp",
      "roshan|rda",
      "iban|raast",
      "worldremit|ria|lemfi|taptap|wise",
    ],
    expectOptions: true,
    expectWarnings: true,
  },
  {
    id: "W2_07",
    product: "metabolic",
    category: "global-hk-china-alipay-cap",
    mode: "standard",
    question:
      "I'm in Hong Kong sending HK$60,000 to my cousin's Alipay in Shenzhen. Who has the best live HKD→CNY quote today, will HK$60,000 fit in one Alipay transfer, and does this count against China's $50,000 SAFE quota?",
    expectAgents: ["railor", "web"],
    expectSignals: [
      "50,000",
      "alipay",
      "safe",
      "wise|western union|singx",
    ],
    expectOptions: true,
    expectWarnings: true,
  },
  {
    id: "W2_08",
    product: "metabolic",
    category: "global-au-indonesia-idr",
    mode: "standard",
    question:
      "Compare live payouts for sending AUD 3,000 from Sydney to a BCA account in Jakarta (Indonesia) — who pays the most IDR today, what instant rail clears it, and what's the per-transaction cap?",
    expectAgents: ["railor", "web"],
    expectSignals: [
      "bi-?fast",
      "250,000,000|250\\s*million|250m",
      "worldremit|wise|western union|singx|ria",
      "idr",
    ],
    expectOptions: true,
    expectWarnings: false,
  },
  {
    id: "W2_09",
    product: "metabolic",
    category: "global-fast-path-check",
    mode: "standard",
    question: "Cheapest way to send £500 from UK to Poland today?",
    expectAgents: ["railor"],
    expectSignals: [
      "pln|zł",
      "atlantic money|walutomat|wise|ria|transfergo",
    ],
    forbidSignals: ["e-?fira", "skydo", "dashx", "technofino"],
    expectOptions: true,
    expectWarnings: false,
  },
  {
    id: "W2_10",
    product: "sunday",
    category: "sunday-global-lemfi",
    mode: "standard",
    question:
      "I'm Head of Pricing at LemFi. Where are we winning and losing today on GBP→NGN (£1,500), GBP→KES (£1,000), and GBP→PKR (£1,000) against Wise, Ria, Sendwave, and WorldRemit — and what exact pricing actions should we take?",
    workspace: LEMFI_SUNDAY_WS,
    expectAgents: ["railor"],
    expectSignals: [
      "lemfi",
      "ngn|nigeria",
      "kes|kenya",
      "pkr|pakistan",
      "ria|wise|worldremit|sendwave",
    ],
    expectSundayBrief: {
      expectCompany: "LemFi",
      expectCorridors: 3,
      expectCompetitors: 2,
      expectActions: 2,
    },
    expectOptions: false,
    expectWarnings: false,
  },
];
