/**
 * Railor's Global Corridor Intelligence Atlas — verified, first-party primary
 * regulatory, local-rail, tax, bank-code, reporting, crypto, and operational
 * intelligence across 30 major economies worldwide.
 *
 * Every rule carries primary regulator / central-bank / statutory citations so
 * Metabolic has the same institutional depth across UK, EU, US, Japan, UAE,
 * Saudi Arabia, Singapore, Malaysia, Philippines, Brazil, Mexico, Nigeria,
 * Switzerland, Canada, Australia, New Zealand, Poland, Kenya, Ghana, South
 * Africa, Pakistan, China, Hong Kong, Indonesia, Vietnam, Thailand, South
 * Korea, Colombia, Turkey, and India.
 */

export const GLOBAL_CORRIDORS_REVIEWED_AT = "2026-12-07";

export interface CorridorSource {
  label: string;
  url: string;
}

export interface CountryCorridorPlaybook {
  code: string;
  name: string;
  currency: string;
  regulator: string;
  domestic_rails: Array<{
    name: string;
    speed: string;
    hours: string;
    limits: string;
    notes: string;
  }>;
  bank_codes_required: string[];
  taxes_and_duties: string[];
  reporting_and_compliance: string[];
  crypto_and_stablecoin_rules: string[];
  hidden_traps: string[];
  key_specialists: string[];
  sources: CorridorSource[];
}

const EU_MEMBER_COUNTRIES = new Set([
  "DE", "FR", "NL", "IE", "ES", "IT", "PT", "BE", "AT", "FI", "GR", "LU",
  "SK", "SI", "EE", "LV", "LT", "CY", "MT", "HR",
]);

const CURRENCY_TO_PLAYBOOK_CODE: Record<string, string> = {
  USD: "US",
  GBP: "GB",
  EUR: "EU",
  JPY: "JP",
  AED: "AE",
  PHP: "PH",
  SGD: "SG",
  MYR: "MY",
  BRL: "BR",
  MXN: "MX",
  NGN: "NG",
  CHF: "CH",
  CAD: "CA",
  AUD: "AU",
  PLN: "PL",
  KES: "KE",
  ZAR: "ZA",
  PKR: "PK",
  IDR: "ID",
  KRW: "KR",
  HKD: "HK",
  SAR: "SA",
  CNY: "CN",
  RMB: "CN",
  VND: "VN",
  THB: "TH",
  COP: "CO",
  GHS: "GH",
  TRY: "TR",
  NZD: "NZ",
  INR: "IN",
};

export const GLOBAL_PLAYBOOKS: Record<string, CountryCorridorPlaybook> = {
  US: {
    code: "US",
    name: "United States",
    currency: "USD",
    regulator: "FinCEN / CFPB / IRS / State MTL",
    domestic_rails: [
      {
        name: "ACH (Standard & Same-Day)",
        speed: "Same day to 1–3 business days",
        hours: "US banking days (Mon–Fri)",
        limits: "Same-Day ACH capped at $1,000,000/tx; bank retail limits vary",
        notes: "Lowest-cost US domestic funding & receiving rail; exempt from the 2026 US 1% cash remittance tax.",
      },
      {
        name: "Fedwire / Domestic Wire",
        speed: "Same business day (minutes to hours)",
        hours: "Mon–Fri business hours (Fedwire cutoffs ~5:00–6:00 PM ET)",
        limits: "High value (no scheme cap)",
        notes: "US banks typically charge $15–$35 for outgoing domestic/international wires plus 2–4% FX markup.",
      },
      {
        name: "FedNow / RTP",
        speed: "Instant (seconds)",
        hours: "24/7/365",
        limits: "Up to $500k–$1M depending on bank",
        notes: "Growing instant domestic USD rail across participating US banks.",
      },
    ],
    bank_codes_required: [
      "9-digit ABA Routing Number (note: some US banks use DIFFERENT routing numbers for ACH vs Fedwire!)",
      "Account number + account type (Checking / Savings)",
      "Recipient legal name and US address; SWIFT/BIC only needed for international SWIFT wires",
    ],
    taxes_and_duties: [
      "2026 US 1% Federal Remittance Excise Tax (IRC § 4475, effective Jan 1, 2026): Applies ONLY to outbound remittance transfers paid with physical CASH, money orders, or cashier's checks.",
      "Transfers funded from a US bank account (ACH, wire, debit card) or credit card are EXEMPT (0% remittance excise tax).",
    ],
    reporting_and_compliance: [
      "FinCEN Bank Secrecy Act (BSA): Currency Transaction Reports (CTR) apply to physical cash over $10,000; Funds Transfer Travel Rule requires originator/beneficiary info at $3,000+. Routine statutory reporting does NOT freeze legitimate bank transfers.",
      "CFPB Remittance Transfer Rule (Reg E Subpart B): Providers sending >$15 internationally must show exact fees, exchange rate, and net payout upfront and grant a 30-minute cancellation window.",
    ],
    crypto_and_stablecoin_rules: [
      "IRS treats selling or swapping stablecoins/crypto as a reportable digital asset disposition (Form 1099-DA / capital gains rules); never assume 1:1 USD parity without checking live orderbook + withdrawal fees.",
      "Coinbase USD ACH cash-out is $0 fee for verified US accounts; Kraken USD ACH is $0 fee outside NY/ME.",
    ],
    hidden_traps: [
      "Mixing up ACH routing vs Wire routing numbers causes rejected/returned US wires ($15–$35 return fee).",
      "Paying a transfer with a US credit card frequently triggers a 3%–5% cash-advance fee + immediate ~25%–30% APR interest with no grace period.",
      "US big-bank 'no wire fee' international wires typically embed a 3%–5% hidden FX spread.",
    ],
    key_specialists: ["wise", "remitly", "sendwave", "xoom", "ria", "ofx", "airwallex", "mercury", "payoneer"],
    sources: [
      { label: "IRS: Remittance transfer tax (IRC § 4475)", url: "https://www.irs.gov/newsroom/treasury-irs-issue-proposed-regulations-on-the-new-remittance-transfer-tax-established-under-the-one-big-beautiful-bill" },
      { label: "CFPB: Remittance Transfer Rule", url: "https://www.consumerfinance.gov/rules-policy/final-rules/remittance-transfers-under-electronic-fund-transfer-act-regulation-e/" },
      { label: "FinCEN: BSA Funds Travel Rule & MSB guidance", url: "https://www.fincen.gov/msb-state-selector" },
    ],
  },

  GB: {
    code: "GB",
    name: "United Kingdom",
    currency: "GBP",
    regulator: "Financial Conduct Authority (FCA)",
    domestic_rails: [
      {
        name: "Faster Payments Service (FPS)",
        speed: "Instant (seconds to minutes)",
        hours: "24/7/365",
        limits: "£1,000,000 scheme limit; retail bank daily caps typically £10,000–£50,000 (Barclays £50k, HSBC £25k, Monzo £10k)",
        notes: "Primary rail for funding and receiving GBP in the UK with £0 domestic bank fee.",
      },
      {
        name: "CHAPS",
        speed: "Same business day",
        hours: "Mon–Fri UK business days",
        limits: "No upper limit (used for property/high-value transfers)",
        notes: "UK banks typically charge £20–£35 for CHAPS.",
      },
    ],
    bank_codes_required: [
      "6-digit Sort Code (XX-XX-XX) + 8-digit Account Number for UK Faster Payments",
      "22-character GB IBAN + SWIFT/BIC only when receiving international SWIFT wires",
      "Exact account holder name (checked automatically by UK Confirmation of Payee — CoP)",
    ],
    taxes_and_duties: [
      "No UK remittance transfer tax or VAT on standard currency transfers.",
      "UK banks and e-money providers must disclose FX markups against ECB/interbank reference rates for EEA-currency transfers.",
    ],
    reporting_and_compliance: [
      "FCA Payment Services Regulations 2017 & Electronic Money Regulations: Authorized PIs/EMIs safeguard customer funds in ring-fenced accounts (note: EMIs like Wise/Revolut/Atlantic Money are safeguarded, NOT FSCS £85,000 deposit-insured).",
      "Large one-off transfers (e.g., £10,000+) may trigger routine Source of Funds (SoF) checks (payslips, bank statements, invoice, sale contract) under UK AML rules.",
    ],
    crypto_and_stablecoin_rules: [
      "UK FCA restricts retail crypto promotions and several UK high-street banks cap or block card/FPS payments to certain crypto exchanges.",
      "Kraken UK Faster Payments GBP withdrawal fee is £1.95; Coinbase UK Faster Payments GBP withdrawal is £1.00.",
    ],
    hidden_traps: [
      "Atlantic Money charges a flat £3 fee at 0% FX margin (up to £1M) — on large UK→EU/US/AU/CA transfers (e.g., £5,000–£50,000+), flat £3 beats Wise's ~0.33%–0.45% fee by £30–£200+, though standard delivery takes 2 business days (Express adds 0.1%).",
      "Revolut UK Standard plan adds a 1% fair-usage fee above £1,000/month AND a 1% weekend FX markup (Fri 5pm ET to Sun 6pm ET; 0.5% on Plus; 0% on Premium/Metal/Ultra).",
      "UK high-street banks (Barclays, HSBC, Lloyds, NatWest) typically embed 2.5%–3.5% FX markups on international GBP→EUR/USD wires.",
    ],
    key_specialists: ["atlantic-money", "wise", "revolut", "transfergo", "paysend", "lemfi", "sendwave", "ofx", "airwallex"],
    sources: [
      { label: "UK FCA Financial Services Register", url: "https://register.fca.org.uk/" },
      { label: "Pay.UK Faster Payments System", url: "https://www.wearepay.uk/what-we-do/payment-systems/faster-payment-system/" },
      { label: "HMRC Cryptoassets Manual", url: "https://www.gov.uk/guidance/check-if-you-need-to-pay-tax-when-you-sell-cryptoassets" },
    ],
  },

  EU: {
    code: "EU",
    name: "European Union / Eurozone (SEPA)",
    currency: "EUR",
    regulator: "ECB / EBA / National Central Banks (BaFin, ACPR, DNB, CBI, BdP)",
    domestic_rails: [
      {
        name: "SEPA Instant Credit Transfer (SCT Inst)",
        speed: "Under 10 seconds",
        hours: "24/7/365 (including weekends and bank holidays)",
        limits: "Regulation (EU) 2024/886 removed the old €100,000 scheme cap; individual bank risk limits may still apply",
        notes: "Since Oct 2025, Eurozone banks MUST support sending & receiving SEPA Instant at the SAME price (fee parity — usually €0) as standard SEPA, with free Verification of Payee (VoP).",
      },
      {
        name: "Standard SEPA Credit Transfer (SCT)",
        speed: "1 business day",
        hours: "TARGET2 banking days",
        limits: "Up to €999,999,999.99",
        notes: "Covers all 36 SEPA countries (including non-EU SEPA members UK, Switzerland, Norway, Iceland, Liechtenstein).",
      },
    ],
    bank_codes_required: [
      "Recipient IBAN (country-specific length: DE 22, FR 27, ES 24, IT 27, NL 18, PT 25, IE 22)",
      "Exact recipient legal name (checked automatically via mandatory free Verification of Payee since Oct 2025)",
      "BIC/SWIFT optional within SEPA, required for non-SEPA international wires",
    ],
    taxes_and_duties: [
      "Zero cross-border remittance tax on EUR SEPA transfers; mandatory fee parity prohibits banks from charging extra for cross-border EUR SEPA vs domestic EUR transfers.",
      "EU freelancers/businesses billing non-EU clients (e.g., US/UK) generally treat B2B services as outside EU VAT scope (reverse charge / export of services — check local national filings).",
    ],
    reporting_and_compliance: [
      "EU Instant Payments Regulation (EU) 2024/886: Eurozone banks achieved full send+receive + VoP parity by Oct 2025; non-euro EU member states by Jan 2027; EMIs/PIs by Apr 2027.",
      "Individual countries have statistical reporting thresholds (e.g., Germany AWV-Meldepflicht >€50,000 since 2025 — statistical Bundesbank declaration, not a tax or block).",
    ],
    crypto_and_stablecoin_rules: [
      "EU MiCA (Markets in Crypto-Assets Regulation): Regulated EEA exchanges (Kraken, Coinbase, Bitvavo, Binance EEA) DELISTED or restricted USDT spot pairs for EEA residents — use MiCA-compliant USDC or EURC for EUR SEPA off-ramps!",
      "Bitvavo offers €0 SEPA Instant EUR withdrawals on USDC; Coinbase SEPA is €0.15; Kraken SEPA is €1.00.",
    ],
    hidden_traps: [
      "Sending USD or GBP directly to a Eurozone EUR IBAN via SWIFT causes the receiving EU bank to apply a 1.5%–3.5% inbound FX markup plus €10–€25 lifting fees — freelancers should use local USD ACH / GBP FPS receiving accounts (Wise Business, Airwallex, Revolut Business) instead.",
      "Revolut Personal/Business plans charge 0.6%–1% above monthly FX allowance and a 1% weekend markup on lower tiers.",
    ],
    key_specialists: ["atlantic-money", "wise", "revolut", "airwallex", "transfergo", "paysend", "walutomat", "payoneer"],
    sources: [
      { label: "Regulation (EU) 2024/886 (EU Instant Payments Regulation)", url: "https://eur-lex.europa.eu/eli/reg/2024/886/oj" },
      { label: "ECB: SEPA Instant Payments", url: "https://www.ecb.europa.eu/paym/integration/retail/instant_payments/html/index.en.html" },
      { label: "EBA EUCLID Payment Register", url: "https://euclid.eba.europa.eu/" },
    ],
  },

  JP: {
    code: "JP",
    name: "Japan",
    currency: "JPY",
    regulator: "Financial Services Agency (FSA Japan) / NTA / Bank of Japan (BOJ)",
    domestic_rails: [
      {
        name: "Zengin System (Domestic Furikomi)",
        speed: "Near real-time (24/7 for most banks via More Time system)",
        hours: "24/7 (some banks have weekend maintenance cutoffs)",
        limits: "Individual bank online transfer limits typically ¥500,000–¥10,000,000/day",
        notes: "Used to fund Wise Japan / Revolut Japan / Smiles Remit locally in JPY to skip bank SWIFT wires.",
      },
    ],
    bank_codes_required: [
      "4-digit Bank Code (金融機関コード) + 3-digit Branch Code (支店コード) + Account Type (Futsu/Toza) + 7-digit Account Number",
      "Recipient name in Katakana (for domestic Zengin) or exact Romanized name matching bank records (for SWIFT)",
      "Note: Japan does NOT use IBANs.",
    ],
    taxes_and_duties: [
      "No Japanese remittance tax on outbound personal/salary transfers; consumption tax does not apply to FX transfers.",
      "Large gifts or overseas inheritances may trigger Japanese Gift/Inheritance Tax review by the NTA.",
    ],
    reporting_and_compliance: [
      "Mandatory My Number (Individual Number / マイナンバー): Under Japan's My Number Act, banks and licensed Funds Transfer Service Providers MUST collect and verify a Japanese resident's My Number for ALL international remittances regardless of amount.",
      "¥1,000,000 NTA Reporting Threshold: Any single outbound or inbound overseas remittance EXCEEDING ¥1,000,000 triggers an automatic Overseas Remittance Report (国外送金等調書 / Kogai Sokin-to Chosho) from the bank/provider to Japan's National Tax Agency (NTA). This is routine tax reporting, NOT a block or freeze.",
      "¥30,000,000 FEFTA / BOJ Threshold: Cross-border payments exceeding ¥30,000,000 require an ex-post report under Article 55 of the Foreign Exchange and Foreign Trade Act (FEFTA).",
      "FSA Licensing Tiers: Type 2 Funds Transfer Service Providers are capped at ¥1,000,000 per transaction; Type 1 providers (e.g., Wise Payments Japan Type 1 license) and banks can process larger single transfers.",
    ],
    crypto_and_stablecoin_rules: [
      "FSA-regulated Japanese crypto exchanges enforce strict Travel Rule checks and tax crypto gains as miscellaneous income (up to 55% progressive rate).",
      "JPY is a 0-decimal ISO 4217 currency; always inspect JPY→GBP / JPY→USD rates to 5–6 decimal places (e.g., 0.004791, never rounded to 0.0048!).",
    ],
    hidden_traps: [
      "Japanese megabanks (MUFG, SMBC, Mizuho) charge ¥3,000–¥7,500 outgoing wire fee + TTS FX spread (~¥1–¥4 per USD/GBP) + ¥1,500–¥3,000 lifting charge (リフティングチャージ) + intermediary SWIFT deductions ($15–$30) — total cost frequently hits 3.3%–5% on ¥250,000 transfers.",
      "Sony Bank and SBI Shinsei offer cleaner published FX spreads (e.g., ¥0.15–¥0.45/unit depending on status tier) than megabanks, but still charge SWIFT outgoing/paying-bank fees vs Wise's local UK Faster Payments payout.",
    ],
    key_specialists: ["wise", "revolut", "smiles-remit", "western-union", "ofx", "pandaremit", "airwallex"],
    sources: [
      { label: "FSA Japan: Payment Services Act & Funds Transfer Providers", url: "https://www.fsa.go.jp/en/regulated/licensed/index.html" },
      { label: "Bank of Japan: FEFTA Overseas Payment Reporting", url: "https://www.boj.or.jp/en/about/services/tame/index.htm" },
      { label: "National Tax Agency Japan (NTA)", url: "https://www.nta.go.jp/english/" },
    ],
  },

  AE: {
    code: "AE",
    name: "United Arab Emirates",
    currency: "AED",
    regulator: "Central Bank of the UAE (CBUAE) / Federal Tax Authority (FTA)",
    domestic_rails: [
      {
        name: "UAEFTS & Aani Instant Payments",
        speed: "Seconds (Aani) to same business day (UAEFTS)",
        hours: "24/7 (Aani) / UAE banking hours (UAEFTS)",
        limits: "Aani retail up to AED 50,000/tx; UAEFTS higher",
        notes: "Domestic AED rail used to fund exchange houses and transfer apps locally.",
      },
    ],
    bank_codes_required: [
      "23-character AE IBAN (starts with AE + 2 check digits + 3-digit bank code + 16-digit account number)",
      "SWIFT/BIC for international wires",
      "Emirates ID (mandatory KYC for all UAE residents sending through CBUAE-licensed exchange houses or apps)",
    ],
    taxes_and_duties: [
      "5% UAE VAT applies to remittance transfer fees and exchange-house service charges (Federal Tax Authority — e.g., AED 15 base fee = AED 15.75 with 5% VAT; AED 20 fee = AED 21.00 with 5% VAT). VAT does NOT apply to the principal amount transferred.",
      "AED is officially pegged to the US Dollar at 1 USD = 3.6725 AED by the CBUAE.",
    ],
    reporting_and_compliance: [
      "CBUAE regulates all UAE exchange houses (Al Ansari, LuLu, Al Fardan) and payment apps (Careem Pay, e& money, Botim). Valid Emirates ID is required for resident remittances.",
      "UAE banks may apply WPS (Wage Protection System) or salary-source verification on large outbound transfers.",
    ],
    crypto_and_stablecoin_rules: [
      "Dubai VARA and Abu Dhabi ADGM/FSRA license compliant exchanges (e.g., BitOasis, Kraken MENA, Rain); verify bank AED withdrawal acceptance.",
    ],
    hidden_traps: [
      "Exchange house headline fees (AED 15–AED 25) exclude 5% UAE VAT and hide a 0.3%–1.5% FX margin — always compare net destination payout after VAT + FX spread.",
      "UAE banks advertising 'zero fee' Direct Remit (ENBD, ADCB, FAB, HSBC UAE) typically monetize via a 1%–2.5% FX spread on PHP/INR/PKR/GBP/EUR, and Emirates NBD DirectRemit to the Philippines caps single instant transfers at ₱50,000 (forcing split transfers or a SWIFT/PESONet wire for larger amounts).",
      "Wise UAE outbound AED transfers ARE supported for verified personal UAE residents (Emirates ID + UAE residential profile; fundable via UAE bank transfer, debit/credit card, or Apple/Google Pay), whereas Wise Business accounts do not currently support outbound transfers from AED (ignore older pre-2025 help articles claiming Wise blocks all outbound AED).",
    ],
    key_specialists: ["al-ansari-exchange", "careem-pay", "wise", "eand-money", "taptap-send", "pandaremit", "ofx", "revolut"],
    sources: [
      { label: "Central Bank of the UAE (CBUAE) Exchange Rate & Licensing", url: "https://www.centralbank.ae/en/" },
      { label: "UAE Federal Tax Authority (FTA) — 5% VAT", url: "https://tax.gov.ae/en/" },
    ],
  },

  PH: {
    code: "PH",
    name: "Philippines",
    currency: "PHP",
    regulator: "Bangko Sentral ng Pilipinas (BSP)",
    domestic_rails: [
      {
        name: "InstaPay",
        speed: "Instant (real-time, seconds)",
        hours: "24/7/365",
        limits: "STRICT ₱50,000 PHP per-transaction retail cap (BSP-regulated; higher transfers must split into multiple InstaPay transfers or route via PESONet)",
        notes: "Connects Philippine banks (BDO, BPI, Metrobank, UnionBank) AND mobile wallets (GCash, Maya).",
      },
      {
        name: "PESONet",
        speed: "Same banking day (for morning/early-afternoon cutoffs) or next banking day",
        hours: "Mon–Fri Philippine banking days (batch clearing)",
        limits: "No ₱50,000 cap (handles high-value transfers, business invoices, and payroll)",
        notes: "Preferred rail for payouts above ₱50,000 PHP to bank accounts.",
      },
    ],
    bank_codes_required: [
      "Bank name (BDO, BPI, Metrobank, UnionBank, Landbank) + 10-to-12-digit Account Number + recipient full name",
      "For GCash or Maya e-wallets: registered Philippine mobile number (+63 9XX...) and verified account holder name",
      "Note: Philippines does NOT use IBANs.",
    ],
    taxes_and_duties: [
      "No Philippine inward remittance tax on family/OFW remittances.",
      "Freelancers/contractors receiving USD/EUR/AED income are subject to BIR income tax reporting, not an automatic remittance withholding tax.",
    ],
    reporting_and_compliance: [
      "AMLA (Anti-Money Laundering Council) threshold reporting applies to covered transactions above ₱500,000 PHP in a single banking day.",
      "GCash / Maya incoming monthly wallet limits depend on KYC tier (Fully Verified GCash: ₱100,000/month incoming limit, upgradeable to ₱500,000 with GCash Plus / linked bank — transfers exceeding wallet cap bounce!).",
    ],
    crypto_and_stablecoin_rules: [
      "Coins.ph and PDAX are BSP-licensed Virtual Asset Service Providers (VASPs) offering direct USDC/USDT → PHP cash-out via InstaPay (≤₱50k) and PESONet (>₱50k).",
    ],
    hidden_traps: [
      "Sending >₱50,000 PHP (e.g., 5,000 AED ≈ ₱87,000 PHP) hits InstaPay's ₱50,000 single-transaction ceiling — either route to a bank account via PESONet (next-day batch) or check whether the provider splits InstaPay payouts / supports GCash Plus limits.",
      "GCash basic/standard wallet caps (₱100k/mo) cause incoming remittance rejections if the recipient already used part of their monthly wallet limit.",
    ],
    key_specialists: ["wise", "remitly", "al-ansari-exchange", "careem-pay", "taptap-send", "sendwave", "ria", "xoom", "coins-ph"],
    sources: [
      { label: "Bangko Sentral ng Pilipinas (BSP): InstaPay & PESONet", url: "https://www.bsp.gov.ph/Pages/PAYMENTS%20AND%20SETTLEMENTS/National%20Retail%20Payment%20System/InstaPay.aspx" },
      { label: "BSP PESONet Overview", url: "https://www.bsp.gov.ph/Pages/PAYMENTS%20AND%20SETTLEMENTS/National%20Retail%20Payment%20System/PESONet.aspx" },
    ],
  },

  SG: {
    code: "SG",
    name: "Singapore",
    currency: "SGD",
    regulator: "Monetary Authority of Singapore (MAS)",
    domestic_rails: [
      {
        name: "FAST / PayNow",
        speed: "Instant (seconds)",
        hours: "24/7/365",
        limits: "FAST up to S$200,000/tx (bank daily caps apply)",
        notes: "Zero-fee domestic SGD rail used to fund Wise, SingX, Instarem, and Ria instantaneously.",
      },
      {
        name: "PayNow–DuitNow (Singapore ↔ Malaysia)",
        speed: "Instant (seconds)",
        hours: "24/7/365",
        limits: "STRICT SGD 1,000 per day outbound from Singapore (RM3,000/day from Malaysia)",
        notes: "MAS–BNM official linkage via DBS, OCBC, UOB, Liquid Group. SGD 0 transfer fee, but capped at S$1,000/day and uses bank-set FX rates!",
      },
      {
        name: "PayNow–UPI (Singapore ↔ India) & PayNow–PromptPay (Thailand)",
        speed: "Instant (seconds)",
        hours: "24/7/365",
        limits: "SGD 1,000 per day",
        notes: "Retail instant linkages regulated by MAS.",
      },
    ],
    bank_codes_required: [
      "Bank name (DBS/POSB, OCBC, UOB) + Account Number (7–10 digits) + 4-digit Bank Code / 3-digit Branch Code if asked",
      "Or PayNow proxy (NRIC/FIN, Singapore mobile number, or corporate UEN)",
    ],
    taxes_and_duties: [
      "No remittance tax on outbound transfers from Singapore; GST does not apply to exempt financial FX conversion.",
    ],
    reporting_and_compliance: [
      "MAS Payment Services Act 2019: Major Payment Institutions (MPIs) like Wise Asia-Pacific, SingX, Instarem, Airwallex, Revolut Singapore safeguard customer money and enforce Singpass/MyInfo KYC.",
    ],
    crypto_and_stablecoin_rules: [
      "MAS-licensed Digital Payment Token (DPT) providers (Coinbase SG, Independent Reserve, StraitsX) support SGD FAST on/off-ramps.",
    ],
    hidden_traps: [
      "PayNow–DuitNow is strictly capped at SGD 1,000/day — a SGD 3,000 transfer CANNOT go in one PayNow–DuitNow payment (would require 3 separate days), AND DBS/OCBC/UOB retail FX spreads on PayNow–DuitNow can be wider than Wise or SingX.",
      "UOB/OCBC/DBS traditional international telegraphic transfers charge S$10–S$30 + agent charges + 0.5%–2% FX spread unless using their specialized zero-fee remit corridors (still check the FX rate!).",
    ],
    key_specialists: ["wise", "singx", "ria", "instarem", "western-union", "airwallex", "revolut", "pandaremit"],
    sources: [
      { label: "MAS–BNM Official PayNow–DuitNow Linkage", url: "https://www.mas.gov.sg/news/media-releases/2023/launch-of-cross-border-real-time-payment-systems-connectivity-between-singapore-and-malaysia" },
      { label: "MAS Financial Institutions Directory", url: "https://eservices.mas.gov.sg/fid" },
    ],
  },

  MY: {
    code: "MY",
    name: "Malaysia",
    currency: "MYR",
    regulator: "Bank Negara Malaysia (BNM)",
    domestic_rails: [
      {
        name: "DuitNow Transfer",
        speed: "Instant (seconds)",
        hours: "24/7/365",
        limits: "Domestic up to RM50,000–RM100,000/day (bank-specific); cross-border DuitNow–PayNow outbound capped at MYR 3,000/day",
        notes: "Primary instant Malaysian rail (Maybank, CIMB, Public Bank, RHB, Hong Leong).",
      },
    ],
    bank_codes_required: [
      "Bank name (e.g., Maybank, CIMB, Public Bank) + Account Number (10–16 digits depending on bank) + recipient full legal name",
      "For DuitNow proxy transfers: Malaysian mobile number (+60...) or MyKad/Passport ID",
    ],
    taxes_and_duties: [
      "No Malaysian remittance tax on inbound MYR transfers.",
    ],
    reporting_and_compliance: [
      "BNM Money Services Business Act 2011 & Foreign Exchange Policy (FEP) Rules govern licensed remitters (MoneyMatch, Wise Malaysia, Merchantrade, Sunway Money).",
    ],
    crypto_and_stablecoin_rules: [
      "Securities Commission Malaysia (SC) licenses regulated DAX exchanges (Luno Malaysia, Tokenize, HATA); unregistered overseas crypto exchanges are blocked.",
    ],
    hidden_traps: [
      "DuitNow–PayNow outbound from Malaysia is capped at MYR 3,000/day.",
      "Malaysian bank SWIFT wires carry RM10–RM30 cable fee + hidden FX spread; specialists like MoneyMatch, Wise, and SingX (inbound) give tight MYR pricing.",
    ],
    key_specialists: ["wise", "moneymatch", "singx", "ria", "western-union", "instarem", "pandaremit"],
    sources: [
      { label: "Bank Negara Malaysia (BNM): Foreign Exchange Policy & DuitNow", url: "https://www.bnm.gov.my/fep" },
    ],
  },

  BR: {
    code: "BR",
    name: "Brazil",
    currency: "BRL",
    regulator: "Banco Central do Brasil (BCB) / Receita Federal (RFB)",
    domestic_rails: [
      {
        name: "Pix",
        speed: "Instant (seconds)",
        hours: "24/7/365",
        limits: "No BCB upper limit (banks enforce customizable daytime/nighttime security limits, e.g., R$1,000 at night unless raised)",
        notes: "Universal instant Brazilian rail via CPF, CNPJ, email, phone, or random EVP key.",
      },
      {
        name: "TED",
        speed: "Same business day",
        hours: "Mon–Fri Brazilian banking hours (cutoffs ~5:00 PM BRT)",
        limits: "High value (used for formal FX contracts)",
        notes: "Still used by some legacy banks/correspondents for high-value FX settlements.",
      },
    ],
    bank_codes_required: [
      "Recipient CPF (11-digit individual tax ID) or CNPJ (14-digit business tax ID) — MANDATORY for Brazilian FX contracts (Contrato de Câmbio)",
      "Pix Key (CPF/CNPJ, phone, email, or EVP) OR 3-digit Bank Code (ISPB/COMPE) + 4-digit Agência (Branch) + Account Number + Type (Corrente/Poupança)",
    ],
    taxes_and_duties: [
      "BRAZIL IOF-FX TAX (Decree No. 6,306/2007 as amended by Decree No. 12,499/2025, upheld by STF ADC 96) — DEPENDS STRICTLY ON TRANSACTION NATURE (Natureza da Operação):",
      "• Export of Services / Goods Revenue INFLOW into Brazil (e.g., US startup paying a Brazilian contractor/CNPJ invoicing foreign software/design services): **0% IOF (ZERO-RATED)** under Art. 15-B, I of Decree 6,306/2007 when settled under the proper export FX contract!",
      "• General Personal / Non-Export INBOUND Remittance into Brazil (e.g., sending $1,000 USD to a friend/family via Pix or consumer remittance app): **0.38% IOF**.",
      "• General OUTBOUND Remittances & International Cards from Brazil: **3.5% IOF** under mid-2025 Decree 12,499 (replaced the old phase-down schedule).",
      "• Resident Outbound Investment Transfers from Brazil: **1.1% IOF** (0% for authorized CVM investment funds).",
    ],
    reporting_and_compliance: [
      "Every cross-border BRL conversion settles through a BCB-regulated FX contract (Contrato de Câmbio) tied to the recipient's CPF or CNPJ.",
      "Wise Business caps USD→BRL transfers to an individual (CPF) at $3,000 USD per transfer; paying a Brazilian contractor $4,000+ via Wise requires them to receive as a registered business (CNPJ, up to $10,000 USD) or use a B2B Brazilian FX/export platform (Husky, Remessa Online, Higlobe, TechFX) that applies the 0% export IOF code!",
    ],
    crypto_and_stablecoin_rules: [
      "Brazil regulates crypto under Law 14,478/2022 (BCB supervision). Regulated exchanges (Binance Brazil, Foxbit, Mercado Bitcoin) offer live USDC/USDT → BRL orderbooks with instant Pix settlement (Binance Pix withdrawal fee R$3.50, 0.1% taker fee).",
      "Receita Federal requires monthly reporting for crypto transactions above R$30,000 on foreign exchanges; capital gains tax applies above exemptions.",
    ],
    hidden_traps: [
      "Misclassifying a B2B software/consulting contractor payment as a generic personal remittance causes the platform to withhold 0.38% IOF unnecessarily instead of 0% export IOF — AND can create Brazilian tax/accounting headaches vs issuing a Nota Fiscal (NF-e) under a CNPJ!",
      "Sending $4,000 to a Brazilian individual CPF via Wise Business hits Wise's $3,000 B2P cap — split or pay their CNPJ business account.",
    ],
    key_specialists: ["wise", "lemfi", "remitly", "taptap-send", "sendwave", "ria", "xoom", "western-union", "remessa-online", "husky", "higlobe", "binance"],
    sources: [
      { label: "Decree No. 6,306/2007 (RIOF — Art. 15-B I 0% Export Inflows)", url: "https://www.planalto.gov.br/ccivil_03/_ato2007-2010/2007/decreto/d6306.htm" },
      { label: "Banco Central do Brasil (BCB): Pix & FX Regulation", url: "https://www.bcb.gov.br/en/financialstability/pix_en" },
      { label: "Receita Federal do Brasil (IOF)", url: "https://www.gov.br/receitafederal/pt-br" },
    ],
  },

  MX: {
    code: "MX",
    name: "Mexico",
    currency: "MXN",
    regulator: "Banco de México (Banxico) / CNBV",
    domestic_rails: [
      {
        name: "SPEI (Sistema de Pagos Electrónicos Interbancarios)",
        speed: "Instant (seconds to minutes)",
        hours: "24/7/365",
        limits: "No Banxico scheme cap (individual bank limits apply)",
        notes: "Gold-standard Mexican bank rail — always cheaper and faster than cash pickup.",
      },
      {
        name: "Cash Pickup (OXXO, Elektra/Banco Azteca, BanCoppel, Walmart Mexico)",
        speed: "Minutes",
        hours: "Agent store hours",
        limits: "Agent cash-on-hand limits (~$500–$2,500 USD per pickup)",
        notes: "Convenient for unbanked recipients, but typically carries wider FX spreads or extra fees vs SPEI CLABE bank deposit.",
      },
    ],
    bank_codes_required: [
      "18-digit CLABE (Clave Bancaria Estandarizada) for instant SPEI bank deposit",
      "Recipient full legal name matching Mexican bank / INE ID (and debit card 16 digits for card-deposit apps)",
    ],
    taxes_and_duties: [
      "No Mexican tax on incoming personal remittances from family abroad.",
      "From the US: Electronic transfers funded by US bank account (ACH) or debit/credit card are EXEMPT (0%) from the 2026 US 1% cash remittance excise tax (IRC § 4475); ONLY physical cash / money order / cashier's check funding in the US incurs the 1% tax.",
    ],
    reporting_and_compliance: [
      "Banxico oversees SPEI; Mexican banks track large cash deposits under SAT/AML rules, whereas electronic SPEI remittances from regulated US MSBs arrive cleanly with full audit trails.",
    ],
    crypto_and_stablecoin_rules: [
      "Bitso and Binance Mexico offer live USDT/USDC → MXN spot books with $0-fee instant SPEI MXN withdrawals.",
    ],
    hidden_traps: [
      "Many US→MXN apps (Sendwave, Xoom, Ria, Remitly) advertise aggressive FIRST-TRANSFER teaser rates (sometimes above mid-market!) that drop by 0.5%–2% on transfer #2 — returning monthly senders must compare standard returning-user rates.",
      "Funding cash pickup at a physical US store with cash triggers the 2026 US 1% federal remittance tax — funding the exact same cash pickup online from a US bank account or debit card avoids the 1% tax!",
    ],
    key_specialists: ["sendwave", "xoom", "ria", "wise", "remitly", "western-union", "world-remit", "bitso", "ofx"],
    sources: [
      { label: "Banco de México (Banxico): SPEI", url: "https://www.banxico.org.mx/services/spei-electronic-payment-sys.html" },
      { label: "IRS: 2026 US 1% Cash Remittance Excise Tax", url: "https://www.irs.gov/newsroom/treasury-irs-issue-proposed-regulations-on-the-new-remittance-transfer-tax-established-under-the-one-big-beautiful-bill" },
    ],
  },

  NG: {
    code: "NG",
    name: "Nigeria",
    currency: "NGN",
    regulator: "Central Bank of Nigeria (CBN) / SEC Nigeria",
    domestic_rails: [
      {
        name: "NIBSS Instant Payments (NIP)",
        speed: "Instant (seconds to minutes)",
        hours: "24/7/365",
        limits: "Tiered by recipient BVN/NIN KYC tier (Tier 3 unlimited/high; Tier 1 capped)",
        notes: "Connects all Nigerian commercial banks (GTBank, Access, Zenith, UBA, FirstBank) and digital banks (Kuda, OPay, PalmPay).",
      },
    ],
    bank_codes_required: [
      "10-digit NUBAN (Nigeria Uniform Bank Account Number)",
      "Exact Nigerian bank name / NIBSS bank code",
      "Recipient exact legal name matching their BVN/NIN-linked bank account",
    ],
    taxes_and_duties: [
      "CBN Revised IMTO Guidelines (Jan 2024+): Licensed International Money Transfer Operators (IMTOs) settle inbound diaspora remittances strictly in Naira (NGN) via Authorised Dealer Banks at official Nigerian Foreign Exchange Market (NFEM) rates.",
    ],
    reporting_and_compliance: [
      "IMTOs are restricted to INBOUND transfers into Nigeria (P2P, B2P, B2B) and cannot process outbound transfers or buy FX in the domestic market.",
      "Recipient Nigerian bank account must be BVN/NIN-verified (Tier 2/3) to receive larger NGN payouts without hitting Tier 1 balance caps.",
    ],
    crypto_and_stablecoin_rules: [
      "CRITICAL COMPLIANCE ALERT: Binance halted ALL Nigerian Naira (NGN) deposits, withdrawals, and P2P pairs in March 2024 following CBN and SEC Nigeria enforcement actions.",
      "Avoid informal/unlicensed P2P crypto-to-NGN trades: Nigerian banks and EFCC routinely freeze accounts receiving inflows linked to flagged P2P merchant accounts.",
      "SEC Nigeria oversees licensed VASPs under its Accelerated Regulatory Incubation Program (ARIP, e.g., Quidax, Busha).",
    ],
    hidden_traps: [
      "Using informal P2P / Binance workarounds risks permanent Nigerian bank account PND (Post No Debit) freezes under EFCC/CBN scrutiny.",
      "Check both upfront fee AND NGN FX rate: several '£0 fee' UK→Nigeria apps embed a 0.5%–2.5% FX margin below NFEM/mid-market, while Ria, Wise, Flutterwave Send, LemFi, Sendwave, NALA, and TapTap Send compete tightly on net NGN landed.",
    ],
    key_specialists: ["ria", "wise", "flutterwave", "lemfi", "sendwave", "nala", "taptap-send", "world-remit", "paysend", "transfergo", "western-union"],
    sources: [
      { label: "Central Bank of Nigeria (CBN) Revised IMTO Guidelines", url: "https://www.cbn.gov.ng/" },
      { label: "SEC Nigeria Digital Assets / ARIP", url: "https://sec.gov.ng/" },
    ],
  },

  CH: {
    code: "CH",
    name: "Switzerland",
    currency: "CHF",
    regulator: "Swiss Financial Market Supervisory Authority (FINMA)",
    domestic_rails: [
      {
        name: "SIC (Swiss Interbank Clearing) / SIC5 Instant",
        speed: "Instant (SIC5) to same business day",
        hours: "24/7 (SIC5 Instant) / Swiss banking days",
        limits: "SIC5 instant up to CHF 20,000/tx (expanding)",
        notes: "Domestic CHF rail used to fund Wise, Revolut CH, Alpian, and Yuh locally at CHF 0.",
      },
      {
        name: "EUR SEPA (Switzerland is IN SEPA for EUR!)",
        speed: "Same day to 1 business day",
        hours: "SEPA banking days",
        limits: "High value",
        notes: "Outgoing EUR SEPA from Swiss accounts is typically CHF 0–CHF 2, PROVIDED you convert CHF→EUR cheaply BEFORE sending!",
      },
    ],
    bank_codes_required: [
      "21-character CH IBAN (starts with CH + 2 check digits + 5-digit IID bank clearing number + 12-digit account)",
      "BIC/SWIFT for non-SEPA international wires",
    ],
    taxes_and_duties: [
      "No Swiss remittance tax or VAT on FX transfers.",
    ],
    reporting_and_compliance: [
      "FINMA Anti-Money Laundering Act (AMLA): Transfers above CHF 1,000–CHF 15,000 may prompt standard Source of Funds documentation (Swiss Lohnausweis / payslips, bank statement) on fintech platforms.",
    ],
    crypto_and_stablecoin_rules: [
      "Kraken supports CHF SIC withdrawals via Bank Frick (CHF 1 flat fee, same business day). Swiss crypto capital gains for private individuals are generally tax-free (wealth tax applies).",
    ],
    hidden_traps: [
      "Traditional Swiss banks (UBS, PostFinance, ZKB, Raiffeisen) advertise 'CHF 0 EUR SEPA transfer fee' while hiding a massive 1.5%–3.5% CHF→EUR conversion markup (CHF 300–CHF 700 lost on CHF 20,000!).",
      "Yuh charges a 0.95% FX markup (CHF 190 on CHF 20k); Revolut Switzerland Standard adds a 1% fair-usage fee above CHF 1,250/month (+ 1% weekend markup); Alpian (~0.20% weekday FX, free EUR SEPA), Wise (~0.24%–0.35% with volume discounts >CHF 20k), Walutomat (~0.20%), and Revolut Premium+ (0% weekday FX) save hundreds of francs.",
    ],
    key_specialists: ["wise", "walutomat", "alpian", "revolut", "yuh", "ofx", "paysend", "western-union"],
    sources: [
      { label: "FINMA: Authorised Institutions", url: "https://www.finma.ch/en/authorisation/" },
      { label: "SIX Interbank Clearing (SIC / SEPA Switzerland)", url: "https://www.six-group.com/en/products-services/banking-services/interbank-clearing.html" },
    ],
  },

  CA: {
    code: "CA",
    name: "Canada",
    currency: "CAD",
    regulator: "FINTRAC / FCAC / Canada Revenue Agency (CRA)",
    domestic_rails: [
      {
        name: "Interac e-Transfer",
        speed: "Instant (seconds to minutes)",
        hours: "24/7/365",
        limits: "Bank-specific daily caps typically CAD 3,000–CAD 10,000/day",
        notes: "Fastest retail CAD funding rail for Wise/RemitBee, though CAD 12,000 exceeds most single-day Interac caps (requires EFT/Bill Payment or bank wire).",
      },
      {
        name: "EFT (Electronic Funds Transfer) / Online Bill Payment",
        speed: "1–3 business days",
        hours: "Mon–Fri Canadian banking days",
        limits: "Higher limits (CAD 10,000–CAD 50,000+ depending on bank)",
        notes: "Cheapest rail for funding CAD 10,000+ transfers to Wise or OFX.",
      },
    ],
    bank_codes_required: [
      "3-digit Institution Number + 5-digit Transit (Branch) Number + 7-to-12-digit Account Number",
      "Note: Canada does NOT use IBANs.",
    ],
    taxes_and_duties: [
      "No Canadian outbound remittance tax.",
    ],
    reporting_and_compliance: [
      "FINTRAC EFTR (Electronic Funds Transfer Report): Under the PCMLTFA, banks and MSBs MUST report international EFTs of **CAD 10,000 or more** (single transfer OR multiple transfers within 24 hours totaling ≥CAD 10,000) to FINTRAC within 5 business days (simultaneously shared with CRA).",
      "MYTH BUSTED: Crossing CAD 10,000 does **NOT** freeze or block your money! It is purely routine back-office institution reporting. Deliberately splitting a transfer into <$10k chunks to evade reporting ('structuring') IS illegal and far more likely to trigger an actual AML freeze!",
    ],
    crypto_and_stablecoin_rules: [
      "CRITICAL CANADA CRYPTO RESTRICTION: Under CSA (Canadian Securities Administrators) rules, **Coinbase Canada and Kraken Canada SUSPENDED USDT (Tether) trading/deposits for Canadian users!** Canadians cannot legally buy USDT on Coinbase Canada — use regulated **USDC** instead (and expect CAD trading spread + network/off-ramp fees + CRA capital gains reporting).",
    ],
    hidden_traps: [
      "Canadian Big-5 banks (RBC, TD, BMO, Scotiabank, CIBC) advertise '$0 international transfer' (e.g., RBC International Money Transfer, TD Global Transfer) while embedding a 2.5%–3.5% hidden FX markup (CAD 300–CAD 420 lost on CAD 12,000!).",
      "A CAD 12,000 transfer initiated on a weekend will NOT arrive in Australia by Monday morning via standard bank EFT/wire because both Canadian EFT clearing and FX markets are closed over the weekend.",
    ],
    key_specialists: ["wise", "ofx", "remitly", "remitbee", "xoom", "paysend", "ria", "western-union"],
    sources: [
      { label: "FINTRAC: Reporting Electronic Funds Transfers ($10,000 CAD)", url: "https://fintrac-canafe.canada.ca/reporting-declaration/rpt-eng" },
      { label: "CRA: Electronic Funds Transfer Reporting & Crypto Guide", url: "https://www.canada.ca/en/revenue-agency/programs/compliance-enforcement/electronic-funds-transfer-reporting.html" },
      { label: "Kraken Canada USDT Suspension Notice", url: "https://support.kraken.com/articles/trading-suspension-in-canada-for-usdt-dai-weth-wbtc-and-waxl" },
    ],
  },

  AU: {
    code: "AU",
    name: "Australia",
    currency: "AUD",
    regulator: "AUSTRAC / ASIC / Reserve Bank of Australia (RBA)",
    domestic_rails: [
      {
        name: "NPP / Osko / PayID",
        speed: "Instant (seconds to minutes)",
        hours: "24/7/365",
        limits: "Bank-specific daily limits (typically AUD 5,000–AUD 20,000/day; first-time PayID transfers to new payees may be held 24 hours by Big-4 banks for scam prevention)",
        notes: "Used by Wise and specialists for near-instant AUD domestic settlement.",
      },
      {
        name: "BECS Direct Entry",
        speed: "1–2 business days",
        hours: "Mon–Fri Australian banking days",
        limits: "High value",
        notes: "Standard clearing rail via BSB + Account Number.",
      },
    ],
    bank_codes_required: [
      "6-digit BSB (Bank-State-Branch) code + 6-to-9-digit Account Number",
      "Or PayID (email/mobile/ABN) for domestic NPP/Osko transfers",
      "Note: Australia does NOT use IBANs.",
    ],
    taxes_and_duties: [
      "No Australian remittance tax on personal or car-purchase transfers.",
    ],
    reporting_and_compliance: [
      "AUSTRAC IFTI (International Funds Transfer Instruction): Under the AML/CTF Act 2006, Australian banks and remitters report international electronic transfers to AUSTRAC within 10 business days — **there is NO $10,000 floor on electronic IFTI-E reports** (the $10,000 AUD threshold specifically applies to physical cash Threshold Transaction Reports / TTRs!).",
      "MYTH BUSTED: Neither AUSTRAC IFTI nor the $10,000 threshold causes automatic freezes on legitimate international bank transfers!",
    ],
    crypto_and_stablecoin_rules: [
      "Australian Big-4 banks (CBA, NAB, Westpac, ANZ) impose strict anti-scam blocks, 24-hour holds, or AUD 10,000/month caps on transfers to/from crypto exchanges — using crypto to pay a car seller in Australia is slow, costly (buy spread + withdrawal + AUD sell spread + CGT taxable event under ATO rules), and risks bank friction.",
      "Licensed Australian exchanges (Kraken AU, Independent Reserve, BTC Markets) support AUD bank withdrawals ($0 fee on Kraken AU).",
    ],
    hidden_traps: [
      "Australian Big-4 banks (CBA, ANZ, Westpac, NAB) typically embed 3%–4.5% FX markups on international transfers.",
      "First-time high-value NPP/Osko payments (e.g., buying a car from a new payee) may be held up to 24 hours by Australian banks for scam protection — send early, never rely on weekend-to-Monday-morning settlement.",
    ],
    key_specialists: ["wise", "ofx", "remitly", "singx", "paysend", "ria", "western-union", "airwallex"],
    sources: [
      { label: "AUSTRAC: International Funds Transfer Instructions (IFTI)", url: "https://www.austrac.gov.au/business/core-guidance/reporting/international-funds-transfer-instruction-ifti-reports" },
      { label: "ATO: Crypto Asset Capital Gains Guidance", url: "https://www.ato.gov.au/individuals-and-families/investments-and-assets/crypto-asset-investments/how-to-work-out-and-report-cgt-on-crypto" },
    ],
  },

  PL: {
    code: "PL",
    name: "Poland",
    currency: "PLN",
    regulator: "KNF (Polish Financial Supervision Authority) / NBP",
    domestic_rails: [
      { name: "ELIXIR / Express ELIXIR / BLIK", speed: "Instant (Express ELIXIR) to same day (ELIXIR)", hours: "24/7 (Express) / banking sessions", limits: "Bank-specific", notes: "Domestic PLN clearing rails." },
    ],
    bank_codes_required: ["28-character PL IBAN (PL + 26-digit NRB account number)"],
    taxes_and_duties: ["No remittance tax on cross-border PLN transfers; EU Instant Payments parity applies to non-euro EU states by Jan 2027."],
    reporting_and_compliance: [
      "CRITICAL ENFORCEMENT ALERT (KNF, Oct 2, 2024): Poland’s KNF REVOKED the national payment institution license of Conotoxia sp. z o.o. (the payment backbone of Cinkciarz.pl) with immediate effect over customer-fund safeguarding violations, freezing operations; the Warsaw Administrative Court (WSA) dismissed Conotoxia’s appeal, and Poznań prosecutors opened criminal fraud proceedings alongside Cinkciarz.pl insolvency/bankruptcy. DO NOT use Cinkciarz / Conotoxia.",
      "Licensed alternatives serving Poland include KNF-supervised Walutomat plus EU-passported / UK FCA-authorized Atlantic Money, Wise, Revolut, and TransferGo.",
    ],
    crypto_and_stablecoin_rules: ["MiCA EEA rules apply; avoid USDT on EEA-regulated exchanges, use USDC."],
    hidden_traps: [
      "NEVER send money through Cinkciarz.pl / Conotoxia despite outdated referrals — KNF revoked its license on Oct 2, 2024 and customer funds were frozen.",
      "Polish banks charge 2%–5% FX spreads on EUR↔PLN; Atlantic Money (€3/£3 flat), Walutomat (0.20% commission), Wise, and TransferGo are dramatically cheaper.",
    ],
    key_specialists: ["atlantic-money", "walutomat", "wise", "transfergo", "revolut", "paysend"],
    sources: [{ label: "KNF (Polish Financial Supervision Authority)", url: "https://www.knf.gov.pl/en/" }],
  },

  KE: {
    code: "KE",
    name: "Kenya",
    currency: "KES",
    regulator: "Central Bank of Kenya (CBK)",
    domestic_rails: [
      {
        name: "M-Pesa (Safaricom) & PesaLink",
        speed: "Instant (seconds)",
        hours: "24/7/365",
        limits: "M-Pesa strict CBK caps: KES 250,000 per single transaction, KES 500,000 daily transaction limit, and KES 500,000 maximum wallet balance (existing balance + incoming transfer CANNOT exceed KES 500,000!). PesaLink bank-to-bank: up to KES 999,999/tx; RTGS for higher.",
        notes: "M-Pesa is instant to mobile numbers under KES 250k/tx and 500k total balance; route larger transfers directly to a Kenyan bank account via PesaLink/RTGS.",
      },
    ],
    bank_codes_required: ["M-Pesa registered mobile number (+254 7XX/1XX...) OR Kenyan Bank Name + Branch Code + Account Number"],
    taxes_and_duties: ["No inbound remittance tax on KES diaspora transfers; mobile-money cash-out fees apply when withdrawing physical cash from M-Pesa agents."],
    reporting_and_compliance: ["CBK Money Remittance Regulations license remittance operators partnering with Safaricom M-Pesa and Kenyan commercial banks."],
    crypto_and_stablecoin_rules: ["Kenya levies digital asset tax considerations; regulated IMTOs to M-Pesa or bank accounts are far simpler and faster."],
    hidden_traps: [
      "M-Pesa rejects transfers exceeding KES 250,000 per transaction OR pushing the recipient’s cumulative M-Pesa wallet balance past KES 500,000 (e.g., if they already hold KES 150,000, maximum remaining headroom is KES 350,000). Use a Kenyan bank account (PesaLink/RTGS) or clear wallet balance + split below KES 250k/tx.",
    ],
    key_specialists: ["lemfi", "sendwave", "nala", "taptap-send", "wise", "ria", "remitly", "flutterwave", "world-remit"],
    sources: [
      { label: "Central Bank of Kenya (CBK): National Payments", url: "https://www.centralbank.go.ke/national-payments-system/" },
      { label: "Safaricom M-Pesa Transaction & Wallet Limits", url: "https://www.safaricom.co.ke/personal/m-pesa" },
    ],
  },

  ZA: {
    code: "ZA",
    name: "South Africa",
    currency: "ZAR",
    regulator: "South African Reserve Bank (SARB) / SARS / FSCA",
    domestic_rails: [
      { name: "EFT / RTC / PayShap", speed: "Seconds (PayShap/RTC) to 1 business day (EFT)", hours: "24/7 (PayShap/RTC)", limits: "PayShap up to R3,000/tx; EFT higher", notes: "Domestic ZAR bank rails." },
    ],
    bank_codes_required: ["Bank name + 6-digit Universal Branch Code + Account Number + recipient/sender South African ID/passport (mandatory for SARB BoP reporting)"],
    taxes_and_duties: ["No remittance tax, but SARB Exchange Control strictly regulates outbound transfers by South African residents."],
    reporting_and_compliance: [
      "SARB Exchange Control Circular No. 6/2026 (effective April 2026): South Africa DOUBLED the resident Single Discretionary Allowance (SDA) from R1,000,000 to **R2,000,000 per calendar year** for tax-resident individuals aged 18+ (minors: R400,000/yr) — **NO SARS Approval for International Transfer (AIT) / TCS PIN is required within the R2,000,000 SDA**!",
      "Foreign Investment Allowance (FIA): Up to **R10,000,000 per calendar year** ABOVE the R2M SDA (R12,000,000/yr combined) — requires explicit **SARS AIT / Tax Compliance Status (TCS) PIN** via SARS eFiling (3-year asset/liability statement + source of funds). Taxpayers who have ceased SA tax residency need an AIT PIN for any SA-sourced capital export regardless of amount.",
      "Mandatory Balance of Payments (BoP) category code declaration is required via a SARB Authorised Dealer (bank) or ADLA (e.g., Shyft, Future Forex, Currencies Direct, OFX) for both inbound and outbound ZAR cross-border transfers.",
    ],
    crypto_and_stablecoin_rules: [
      "SARB Exchange Control prohibits exporting crypto assets offshore to bypass exchange-control allowances; FSCA licenses local CASPs (VALR, Luno) for domestic ZAR trading.",
    ],
    hidden_traps: [
      "Wise does NOT support outbound ZAR transfers from South Africa (verified live HTTP 422 on Wise quote API).",
      "South African Big-4 banks (FNB, Standard Bank, Nedbank, ABSA) embed 1.5%–3.5% FX board spreads on top of 0.50%–0.63% commission + R100–R150 SWIFT telecom fees — compare OFX, Shyft, Future Forex, or Currencies Direct.",
    ],
    key_specialists: ["ofx", "shyft", "futureforex", "currencies-direct", "wise", "world-remit", "valr", "luno"],
    sources: [
      { label: "SARB Exchange Control Circular No. 6/2026 (R2M SDA)", url: "https://www.resbank.co.za/en/home/what-we-do/financial-surveillance" },
      { label: "SARS: Approval for International Transfer (AIT / TCS PIN)", url: "https://www.sars.gov.za/individuals/manage-your-tax-compliance-status/approval-international-transfer/" },
    ],
  },

  PK: {
    code: "PK",
    name: "Pakistan",
    currency: "PKR",
    regulator: "State Bank of Pakistan (SBP)",
    domestic_rails: [
      { name: "RAAST / IBFT & JazzCash / Easypaisa", speed: "Instant (seconds to minutes)", hours: "24/7/365", limits: "RAAST bank limits vary; mobile wallet limits depend on biometric KYC", notes: "SBP Raast instant payment rail and PRI formal banking channels." },
    ],
    bank_codes_required: ["24-character PK IBAN (preferred for all SBP/RAAST bank deposits) OR mobile number for JazzCash/Easypaisa"],
    taxes_and_duties: ["Formal home remittances routed through SBP-regulated banking/PRI channels are exempt from Pakistani withholding tax."],
    reporting_and_compliance: [
      "SBP EPD Policy Update (effective July 1, 2025): The minimum transaction size under Pakistan’s PRI Telegraphic Transfer Charges Incentive Scheme (TTCIS) was raised from USD 100 to **USD 200**. In **September 2026**, SBP and PBA launched the **Pasban Remittance Reward Scheme** (qualifying beneficiaries receiving ≥USD 100/month for 3 consecutive months via formal bank, wallet, or RDA channels).",
      "Roshan Digital Account (RDA) Eligibility: RDAs are strictly for **Non-Resident Pakistanis (NRPs)**, Pakistan Origin Card (POC) holders, and resident Pakistanis who hold FBR-declared foreign assets abroad — normal resident family members in Pakistan (e.g., parents in Lahore) cannot open an RDA and should receive into a standard 24-character **PK IBAN**.",
      "Hundi / Hawala is strictly ILLEGAL under Pakistan’s Foreign Exchange Regulation Act (FERA 1947 — up to 5 years imprisonment) and UK Payment Services Regulations 2017 (unlicensed money transmission — up to 2 years imprisonment), and carries severe bank-account freeze & total loss risk with zero legal recourse.",
    ],
    crypto_and_stablecoin_rules: ["SBP restricts banks from servicing unregulated crypto transactions — avoid P2P crypto-to-PKR due to bank account freeze risk."],
    hidden_traps: ["Always verify whether a '0 fee' PKR app embeds a 1%–3% FX spread below the SBP interbank rate, and never trust informal WhatsApp/Hawala brokers."],
    key_specialists: ["world-remit", "ria", "lemfi", "taptap-send", "remitly", "sendwave", "wise", "transfergo", "al-ansari-exchange"],
    sources: [
      { label: "State Bank of Pakistan: Pakistan Remittance Initiative (PRI) & RDA", url: "https://www.sbp.org.pk/pri/" },
      { label: "Pakistan Banks Association: Pasban Remittance Reward Scheme (2026)", url: "https://pakistanbanks.org.pk/" },
    ],
  },

  HK: {
    code: "HK",
    name: "Hong Kong",
    currency: "HKD",
    regulator: "Hong Kong Monetary Authority (HKMA) / Customs (MSO)",
    domestic_rails: [
      { name: "FPS (Faster Payment System)", speed: "Instant (seconds)", hours: "24/7/365", limits: "Bank-specific daily caps (typically HK$10k–HK$1M)", notes: "Zero-fee domestic HKD/CNY real-time rail." },
    ],
    bank_codes_required: ["3-digit Bank Code + 3-digit Branch Code + Account Number (or FPS ID/phone/email)"],
    taxes_and_duties: ["Zero remittance tax; HKD is linked to USD inside the HKMA 7.75–7.85 convertibility band."],
    reporting_and_compliance: ["HKMA regulates banks; Hong Kong Customs licenses Money Service Operators (MSOs) including Wise HK, Airwallex HK, SingX HK, Statrys, Currenxie."],
    crypto_and_stablecoin_rules: ["SFC licenses regulated VATPs in Hong Kong; verify bank acceptance."],
    hidden_traps: ["Hong Kong bank SWIFT TT wires charge HK$50–HK$250 + correspondent fees + FX spreads; Western Union, Wise, SingX, Airwallex, and IBKR offer much tighter FX."],
    key_specialists: ["western-union", "wise", "singx", "airwallex", "ofx", "pandaremit"],
    sources: [{ label: "HKMA Faster Payment System (FPS)", url: "https://www.hkma.gov.hk/eng/key-functions/international-financial-centre/financial-market-infrastructure/faster-payment-system-fps/" }],
  },

  CN: {
    code: "CN",
    name: "China (Mainland)",
    currency: "CNY",
    regulator: "People's Bank of China (PBOC) / State Administration of Foreign Exchange (SAFE)",
    domestic_rails: [
      {
        name: "Alipay / WeChat Pay (Weixin) Inbound & CNAPS / UnionPay",
        speed: "Minutes (Alipay/WeChat Pay) to 1–2 business days (UnionPay/CNAPS)",
        hours: "24/7 (Alipay/WeChat Pay) / PBOC hours (CNAPS)",
        limits: "Alipay & WeChat Pay inbound personal remittance cap: **CNY 50,000 per single transaction**; cumulative recipient annual cap up to **CNY 800,000/yr** (family support/salary), **CNY 600,000/yr** (savings/goods), or **CNY 300,000/yr** (services), with monthly frequency caps (5–15 transfers/month across providers).",
        notes: "Any transfer converting to >CNY 50,000 (e.g., HK$60,000 ≈ CNY 51,000+) must be split into two transfers for Alipay/WeChat Pay or routed to a Chinese bank account.",
      },
    ],
    bank_codes_required: ["Alipay ID (registered phone/email) or WeChat Pay ID + recipient full legal name in Pinyin matching Mainland China National ID (Shenfenzheng)", "Or UnionPay 16–19 digit bank card number / CNAPS + SWIFT for bank wires (China does NOT use IBANs)"],
    taxes_and_duties: ["No inbound personal remittance tax; foreign cards linked to Alipay/WeChat Pay for domestic merchant spend waive fees under CNY 200 and charge a 3% fee at ≥CNY 200."],
    reporting_and_compliance: [
      "SAFE USD 50,000 Annual Personal FX Quota: Every Chinese citizen has a USD 50,000/calendar year quota for personal foreign-currency conversion (buying/selling FX at Chinese banks). **Inbound remittances already converted offshore and received in CNY directly into Alipay/WeChat Pay do NOT consume the recipient’s USD 50,000 SAFE FX conversion quota**, though they DO count toward Alipay/WeChat’s cumulative CNY 300k–800k/year inbound remittance limits and AML checks.",
      "Recipient must be a Chinese Mainland citizen with real-name verified Alipay/WeChat Pay (linked to a Mainland bank card) to receive inbound cross-border wallet remittances.",
    ],
    crypto_and_stablecoin_rules: ["Mainland China strictly bans crypto trading and P2P USDT/CNY off-ramping — P2P crypto inflows trigger immediate bank card freezes ('Dongka' / police judicial holds)."],
    hidden_traps: [
      "Sending >CNY 50,000 in a single transfer to Alipay or WeChat Pay will fail — split into ≤CNY 50,000 tranches (e.g., HK$60,000 exceeds CNY 50,000).",
      "Sending USD/HKD via SWIFT to a Chinese bank forces the recipient to convert FX inside China, which DOES count against their USD 50,000 SAFE annual quota (unlike direct offshore-converted CNY payout into Alipay).",
    ],
    key_specialists: ["western-union", "wise", "singx", "remitly", "pandaremit", "ofx", "xoom"],
    sources: [
      { label: "SAFE: Individual Foreign Exchange Administration", url: "https://www.safe.gov.cn/en/" },
      { label: "Wise: Sending Money to China (Alipay & WeChat Pay Limits)", url: "https://wise.com/help/articles/2955298/guide-to-cny-transfers" },
    ],
  },

  ID: {
    code: "ID",
    name: "Indonesia",
    currency: "IDR",
    regulator: "Bank Indonesia (BI) / OJK",
    domestic_rails: [
      { name: "BI-FAST / Online Transfer", speed: "Instant (seconds)", hours: "24/7/365", limits: "BI-FAST up to IDR 250,000,000 per transaction", notes: "Low-cost instant Indonesian bank rail (BCA, Mandiri, BRI, BNI) plus e-wallets (GoPay, OVO, DANA)." },
    ],
    bank_codes_required: ["Indonesian Bank Name (BCA, Mandiri, BRI, BNI) + Account Number + recipient full name"],
    taxes_and_duties: ["No inbound remittance tax on personal family remittances."],
    reporting_and_compliance: ["Bank Indonesia licenses remittance operators (Flip, Topremit, Transfez) alongside global providers."],
    crypto_and_stablecoin_rules: ["OJK/Bappebti-registered exchanges (Indodax, Luno ID) offer live USDT/IDR orderbooks with BI-FAST bank withdrawal."],
    hidden_traps: ["IDR is a high-unit currency (~16,000 IDR/USD, ~12,000 IDR/AUD) — always check exact net IDR received and compare live complete quotes (WorldRemit, Wise, Western Union, SingX, Ria) against traditional bank spreads."],
    key_specialists: ["world-remit", "wise", "western-union", "singx", "ria", "remitly", "sendwave", "pandaremit", "smiles-remit"],
    sources: [{ label: "Bank Indonesia: BI-FAST", url: "https://www.bi.go.id/en/fungsi-utama/sistem-pembayaran/ritel/infrastruktur/Default.aspx" }],
  },

  KR: {
    code: "KR",
    name: "South Korea",
    currency: "KRW",
    regulator: "Ministry of Economy and Finance (MOEF) / FSS / Bank of Korea",
    domestic_rails: [
      { name: "KFTC Electronic Banking / Open Banking", speed: "Instant (seconds)", hours: "24/7", limits: "Real-name bank account limits apply", notes: "Domestic KRW rail." },
    ],
    bank_codes_required: ["Korean Bank Name + Account Number + recipient Korean real name (strict Real-Name Financial Transactions Act)"],
    taxes_and_duties: ["No remittance tax; Foreign Exchange Transactions Act strictly tracks outbound limits in real time via ORIS."],
    reporting_and_compliance: [
      "MOEF 2025/2026 Foreign Exchange Overhaul & ORIS (Overseas Remittance Integration System): MOEF **abolished the 26-year-old mandatory Designated Transaction Bank (지정거래외국환은행) lock-in** for Korean residents and launched real-time cross-institution tracking via **ORIS** (shared with NTS and Korea Customs Service).",
      "No-Documentation Annual Remittance Limit ($100,000 vs $50,000): Korean nationals/residents enjoy an integrated **USD 100,000/calendar year** no-document limit across banks and non-bank remittance apps. **Foreign residents / expats in Korea (e.g., E-7 visa holders)** generally remain subject to a **USD 50,000/calendar year** cumulative no-document ceiling (sending above USD 50,000 requires submitting Korean income-source proof such as NTS tax certificates/pay slips under Foreign Exchange Transaction Regulations Art. 4-4, and some banks still request bank registration for expat salary remittances above USD 50,000).",
      "Single-Transaction Thresholds: Small-sum overseas remittance fintechs (SentBe, WireBarley, Hanpass, Moin) enforce a **USD 5,000 per-transaction cap**; sending >USD 5,000 in one payment (e.g., ₩15,000,000 ≈ USD 10,000–11,500) requires a Korean bank wire (KakaoBank, Hana, Shinhan, Woori, KB), OFX, or splitting transactions (note: splitting solely to evade reporting is monitored by ORIS).",
    ],
    crypto_and_stablecoin_rules: ["FSC/FIU enforces real-name Korean bank-linked accounts (Upbit, Bithumb, Coinone); cross-border crypto arbitrage faces strict FX Act enforcement."],
    hidden_traps: [
      "Wise does NOT support outbound KRW transfers funded from a South Korean bank account (verified live HTTP 422 on Wise quote API — you can only convert KRW already held in a Wise balance).",
      "Do not assume E-7 expats automatically get the Korean-national USD 100,000 no-doc cap without income documentation — confirm bank vs fintech rules above USD 50,000/year.",
    ],
    key_specialists: ["sentbe", "wirebarley", "hanpass", "moin", "ofx", "kakaobank", "pandaremit"],
    sources: [
      { label: "MOEF Korea: Foreign Exchange Transactions Reform & ORIS", url: "https://english.moef.go.kr/" },
      { label: "Bank of Korea: Foreign Exchange System", url: "https://www.bok.or.kr/eng/main/main.do" },
    ],
  },

  SA: {
    code: "SA",
    name: "Saudi Arabia",
    currency: "SAR",
    regulator: "Saudi Central Bank (SAMA) / ZATCA",
    domestic_rails: [
      {
        name: "SARIE Instant Payment System",
        speed: "Instant (seconds)",
        hours: "24/7/365",
        limits: "SAR 20,000 per single instant transaction (Quick Transfer via mobile/Iqama/email alias capped at SAR 2,500); standard domestic transfers above SAR 20,000 clear via regular batch rails.",
        notes: "SAMA/Saudi Payments domestic rail (~SAR 0.50–SAR 1.00 + 15% VAT).",
      },
    ],
    bank_codes_required: ["24-character SA IBAN (SA + 2 check digits + 2-digit bank code + 18-digit account number)", "Valid Saudi National ID or Iqama (mandatory KYC for all resident remittances)"],
    taxes_and_duties: [
      "15% Saudi VAT (ZATCA) applies STRICTLY to the remittance transfer service fee (NOT the principal sent and NOT FX spreads — e.g., SAR 10 base fee = SAR 11.50 total; SAR 15 base fee = SAR 17.25 total; 3x UAE’s 5% VAT!).",
      "SAR is officially pegged to the US Dollar at **1 USD = 3.75 SAR** by SAMA.",
    ],
    reporting_and_compliance: [
      "SAMA licenses Saudi digital wallets and bank remittance arms (STC Bank / stc pay, urpay, Tahweel Al Rajhi, Enjaz / Bank Albilad, barq, Mobily Pay, D360 Bank) under strict Iqama/Absher/Nafath KYC.",
    ],
    crypto_and_stablecoin_rules: ["SAMA prohibits Saudi banks from servicing unlicensed crypto trading — avoid crypto P2P with Saudi bank accounts to prevent immediate freezes."],
    hidden_traps: [
      "Wise does NOT support outbound SAR transfers from Saudi Arabia (verified live HTTP 422 on Wise quote API).",
      "Always check BOTH the explicit fee + 15% ZATCA VAT AND the embedded SAR FX spread on stc pay, urpay, barq, and Tahweel Al Rajhi — promotional SAR 0 fee offers often hide a 1%–2% FX spread.",
    ],
    key_specialists: ["stc-bank", "urpay", "tahweel-al-rajhi", "enjaz", "barq", "paysend"],
    sources: [
      { label: "Saudi Central Bank (SAMA): Payment Systems & SARIE", url: "https://www.sama.gov.sa/en-US/Pages/default.aspx" },
      { label: "ZATCA: Saudi 15% VAT Regulations", url: "https://zatca.gov.sa/en/Pages/default.aspx" },
    ],
  },

  VN: {
    code: "VN",
    name: "Vietnam",
    currency: "VND",
    regulator: "State Bank of Vietnam (SBV)",
    domestic_rails: [
      { name: "NAPAS 247 & VietQR", speed: "Instant (seconds)", hours: "24/7/365", limits: "Up to VND 500,000,000 (~USD 20,000) per retail transaction", notes: "24/7 instant interbank settlement into Vietcombank, Techcombank, BIDV, VietinBank, MB Bank." },
    ],
    bank_codes_required: ["Vietnamese Bank Name + Account Number + recipient full name (no IBAN)"],
    taxes_and_duties: ["Inbound diaspora personal remittances to Vietnam are tax-exempt for recipients; outbound FX transfers from Vietnam are strictly controlled by SBV."],
    reporting_and_compliance: ["SBV regulates inbound remittance companies and commercial banks; personal inflows require lawful purpose declaration for large sums."],
    crypto_and_stablecoin_rules: ["Crypto is not legal tender in Vietnam; use licensed remittance rails (LemFi, Wise, Western Union, WorldRemit, Remitly) directly to VND bank accounts."],
    hidden_traps: ["VND is a very high-unit currency (~25,000+ VND/USD) — compare net VND received across LemFi, Wise, Western Union, WorldRemit, and Remitly rather than headline fee alone."],
    key_specialists: ["lemfi", "wise", "western-union", "world-remit", "remitly", "sendwave", "ria", "xoom"],
    sources: [{ label: "State Bank of Vietnam (SBV)", url: "https://www.sbv.gov.vn/webcenter/portal/en/home" }],
  },

  TH: {
    code: "TH",
    name: "Thailand",
    currency: "THB",
    regulator: "Bank of Thailand (BOT)",
    domestic_rails: [
      { name: "PromptPay", speed: "Instant (seconds)", hours: "24/7/365", limits: "Bank risk-tier mobile caps often start at THB 30,000–50,000/day (up to THB 500,000+ verified); Wise outbound PromptPay capped at THB 10,000/tx; direct bank account transfers support much larger amounts.", notes: "Uses Thai mobile number, National ID, or bank account number (Kasikornbank, Bangkok Bank, SCB, Krungsri)." },
    ],
    bank_codes_required: ["Thai Bank Name + 10-digit Account Number + recipient full legal name (or PromptPay ID for small sums; no IBAN)"],
    taxes_and_duties: ["Inbound foreign-sourced income remitted into Thailand by Thai tax residents (≥180 days/yr) may be assessable under Revenue Department Order Por.161/2566 — consult a Thai tax advisor for large personal income inflows."],
    reporting_and_compliance: ["BOT requires a Foreign Exchange Transaction (FET) form for inbound foreign-currency transfers ≥USD 50,000 (critical when purchasing a Thai condo as a foreigner — funds must arrive in foreign currency via SWIFT and be converted in Thailand to obtain an FET certificate!)."],
    crypto_and_stablecoin_rules: ["Thai SEC licenses local exchanges (Bitkub, Orbix) for THB bank withdrawals."],
    hidden_traps: ["Never use Wise/TapTap Send local THB payouts for a Thai condo purchase requiring a Bank of Thailand FET form — local THB disbursement does not generate a foreign-currency FET certificate!"],
    key_specialists: ["taptap-send", "sendwave", "wise", "world-remit", "western-union", "ofx", "ria"],
    sources: [{ label: "Bank of Thailand: Payment Systems & FX Regulations", url: "https://www.bot.or.th/en/home.html" }],
  },

  CO: {
    code: "CO",
    name: "Colombia",
    currency: "COP",
    regulator: "Banco de la República / Superintendencia Financiera de Colombia (SFC)",
    domestic_rails: [
      { name: "Bre-B & PSE / ACH Colombia", speed: "Instant (Bre-B, launched Oct 2025) to same/next day (ACH)", hours: "24/7 (Bre-B)", limits: "Bre-B capped at **1,000 UVB (~COP 12.1 million)** per transaction via interoperable aliases (llaves)", notes: "Covers Bancolombia, Davivienda, Nequi, Daviplata." },
    ],
    bank_codes_required: ["Colombian Bank Name + Account Type (Ahorros/Corriente) + Account Number + recipient Cédula de Ciudadanía (ID) (no IBAN)"],
    taxes_and_duties: ["Colombia’s 4x1000 (GMF 0.4%) financial transactions tax applies to domestic bank debits above exempt thresholds (one designated account exempt up to 350 UVT/month)."],
    reporting_and_compliance: ["Inbound international transfers above bank thresholds require a Formulario de Declaración de Cambio (FX declaration) with the receiving Colombian bank (e.g., Bancolombia Abono Automático)."],
    crypto_and_stablecoin_rules: ["Bitso & Binance offer live USDC/USDT → COP orderbooks; verify bank compliance policies."],
    hidden_traps: ["Colombian banks charge wide FX spreads + incoming SWIFT fees ($20–$35); Sendwave, WorldRemit, Wise, Western Union, and Xoom deliver much higher net COP."],
    key_specialists: ["sendwave", "world-remit", "wise", "western-union", "xoom", "ria", "bitso"],
    sources: [{ label: "Banco de la República: Bre-B Instant Payment System", url: "https://www.banrep.gov.co/en" }],
  },

  GH: {
    code: "GH",
    name: "Ghana",
    currency: "GHS",
    regulator: "Bank of Ghana (BoG)",
    domestic_rails: [
      { name: "GIP (GhIPSS Instant Pay) & Mobile Money Interoperability (MTN MoMo)", speed: "Instant (seconds)", hours: "24/7/365", limits: "GIP clearing benchmark ~GHS 50,000/tx; MTN MoMo wallet/daily limits vary by Ghana Card KYC tier", notes: "MTN MoMo is the dominant retail payout rail alongside Ghanaian commercial banks." },
    ],
    bank_codes_required: ["MTN MoMo / Telecel Cash / AT Money mobile number (+233...) OR Ghanaian Bank Name + Branch + Account Number (no IBAN)"],
    taxes_and_duties: ["Ghana’s Electronic Transfer Levy (E-Levy) rules apply to domestic electronic transfers where applicable; check current BoG/GRA exemptions on formal inbound remittances."],
    reporting_and_compliance: ["Bank of Ghana licenses Dedicated Electronic Money Issuers (DEMIs) and remittance partners; Ghana Card KYC is required for higher wallet limits."],
    crypto_and_stablecoin_rules: ["Bank of Ghana has drafted VASP regulatory frameworks; licensed diaspora remitters directly to MTN MoMo or bank accounts are safest."],
    hidden_traps: ["Always check MTN MoMo wallet balance & daily cash-out limits before sending large GBP/USD sums — route larger payouts to a Ghanaian bank account."],
    key_specialists: ["sendwave", "world-remit", "ria", "western-union", "wise", "lemfi", "taptap-send", "nala"],
    sources: [{ label: "Bank of Ghana & GhIPSS Instant Pay", url: "https://www.bog.gov.gh/" }],
  },

  TR: {
    code: "TR",
    name: "Turkey",
    currency: "TRY",
    regulator: "Central Bank of the Republic of Turkey (CBRT / TCMB) / BDDK",
    domestic_rails: [
      { name: "FAST (Instant and Continuous Transfer of Funds) & EFT", speed: "Instant (FAST, 24/7) / banking hours (EFT)", hours: "24/7 (FAST)", limits: "CBRT raised FAST single-transaction limit to **TRY 300,000** in August 2026; EFT for higher amounts", notes: "Universal instant TRY interbank rail." },
    ],
    bank_codes_required: ["26-character TR IBAN (TR + 24 digits) + recipient full legal name matching Turkish ID (TCKN)"],
    taxes_and_duties: ["0.2% BSMV (Banking and Insurance Transactions Tax) applies on local Turkish bank FX purchases; no inbound TRY remittance tax on personal transfers."],
    reporting_and_compliance: ["CBRT supervises payment institutions; Turkish banks enforce strict IBAN-name matching and MASAK AML checks."],
    crypto_and_stablecoin_rules: ["CMB (SPK) regulates Turkish crypto exchanges (BTCTurk, Paribu, Binance TR); TRY bank rails work smoothly with licensed local exchanges."],
    hidden_traps: ["Sending EUR via SWIFT to a Turkish EUR IBAN frequently incurs €15–€35 correspondent lifting fees; Wise, Walutomat, Western Union, and TransferGo settle locally into TR IBANs with much lower all-in cost."],
    key_specialists: ["wise", "walutomat", "western-union", "transfergo", "ofx", "koronapay"],
    sources: [{ label: "CBRT (TCMB): FAST Instant Payment System", url: "https://www.tcmb.gov.tr/wps/wcm/connect/en/tcmb+en" }],
  },

  NZ: {
    code: "NZ",
    name: "New Zealand",
    currency: "NZD",
    regulator: "Reserve Bank of New Zealand (RBNZ) / FMA / DIA (AML/CFT)",
    domestic_rails: [
      { name: "Payments NZ (BECS / Open Banking & Real-Time Evolution)", speed: "Same business day (hourly settlement batches 7 days/wk since May 2023)", hours: "365 days/year (hourly SBI batches)", limits: "Bank-specific daily online transfer limits (typically NZD 10,000–20,000/day)", notes: "New Zealand banks process SBI interbank payments 365 days a year." },
    ],
    bank_codes_required: ["16-digit NZ bank account number formatted BB-bbbb-AAAAAAA-SSS (2-digit bank + 4-digit branch + 7-digit account + 2/3-digit suffix; NZ does NOT use IBANs or BSBs)"],
    taxes_and_duties: ["No New Zealand remittance tax on personal international transfers."],
    reporting_and_compliance: ["DIA / RBNZ AML/CFT Act requires Prescribed Transaction Reports (PTRs) for international wire transfers ≥NZD 1,000 (routine compliance filing by the bank/remitter, NOT a block or freeze)."],
    crypto_and_stablecoin_rules: ["FMA/DIA-registered NZ platforms (Easy Crypto, Independent Reserve) support NZD bank settlement; IRD taxes crypto disposals."],
    hidden_traps: ["NZ Big-4 banks (ANZ, ASB, BNZ, Westpac) typically hide 2.5%–4% FX markups on NZD↔AUD/GBP/USD transfers vs Wise, Western Union, Ria, WorldRemit, and OFX."],
    key_specialists: ["western-union", "wise", "ria", "world-remit", "ofx", "orbitremit"],
    sources: [{ label: "Reserve Bank of New Zealand (RBNZ)", url: "https://www.rbnz.govt.nz/" }],
  },

  IN: {
    code: "IN",
    name: "India",
    currency: "INR",
    regulator: "Reserve Bank of India (RBI) / Income Tax Dept / FIU-IND / ED",
    domestic_rails: [
      { name: "UPI / IMPS / NEFT / RTGS", speed: "Instant (UPI/IMPS) to 30 min (NEFT)", hours: "24/7/365", limits: "UPI ₹1L/tx, IMPS ₹5L/tx, RTGS ₹2L+", notes: "Universal zero-fee Indian domestic settlement rails." },
    ],
    bank_codes_required: ["11-character IFSC Code + Bank Account Number + Legal Name (or UPI VPA for personal remittances)", "RBI Purpose Code (e.g., P0802 software export, P0807 consulting) for business/freelancer inflows"],
    taxes_and_duties: [
      "Outbound FY 2026-27 LRS TCS (Section 206C(1G)): ₹10,00,000 zero-TCS threshold per PAN/FY; 0% Section 80E education loan; 2% self-funded study/medical above ₹10L; 2% overseas tour packages; 20% gifts/other LRS above ₹10L — plus CGST Rule 32(2)(b) forex GST.",
      "Inbound service exports: 0% GST under GST LUT; obtain e-FIRA/FIRC per invoice for FEMA/GST compliance.",
    ],
    reporting_and_compliance: [
      "RBI LRS ceiling is USD 250,000/FY for resident individuals ONLY (never for Pvt Ltd companies — companies use FEMA current/capital account rules).",
      "Check Railor active ED/FEMA enforcement alerts (e.g., Aspora, Dodo Payments, Mudrex, WazirX) and use calculate_india_remittance_taxes + search_railor_guides for full India rules.",
    ],
    crypto_and_stablecoin_rules: [
      "VDA tax: 30% flat tax on gains (Sec 115BBH, no loss offset) + 1% TDS on sales (Sec 194S). Use ONLY FIU-IND registered exchanges (CoinDCX, Giottus, ZebPay).",
    ],
    hidden_traps: [
      "Never use PayPal personal or Xoom for Indian business/freelancer invoices (no clean e-FIRA, ~4–5% FX markup).",
      "Informal WhatsApp/Hawala swaps violate FEMA and risk bank account freezes.",
    ],
    key_specialists: ["dashx", "skydo", "infinity", "zendt", "payglocal", "wise", "remitly", "instarem", "bookmyforex"],
    sources: [
      { label: "RBI Authorised Payment Systems & FEMA", url: "https://www.rbi.org.in/Scripts/bs_viewcontent.aspx?Id=2490" },
      { label: "Income Tax India (Section 206C(1G) & 194S)", url: "https://www.incometax.gov.in/" },
    ],
  },
};

function resolvePlaybookKey(country?: string | null, currency?: string | null): string | null {
  const c = country?.trim().toUpperCase();
  if (c) {
    if (EU_MEMBER_COUNTRIES.has(c) || c === "EU" || c === "EEA") return "EU";
    if (GLOBAL_PLAYBOOKS[c]) return c;
    if (c === "UK") return "GB";
  }
  const cur = currency?.trim().toUpperCase();
  if (cur && CURRENCY_TO_PLAYBOOK_CODE[cur]) return CURRENCY_TO_PLAYBOOK_CODE[cur]!;
  return null;
}

/**
 * Returns deterministic, source-cited corridor intelligence for ANY global pair
 * (both origin and destination playbooks + pairwise cross-border caveats).
 */
export function getCorridorIntelligence(opts: {
  fromCountry?: string;
  toCountry?: string;
  fromCurrency?: string;
  toCurrency?: string;
}) {
  const originKey = resolvePlaybookKey(opts.fromCountry, opts.fromCurrency);
  const destKey = resolvePlaybookKey(opts.toCountry, opts.toCurrency);
  const origin = originKey ? GLOBAL_PLAYBOOKS[originKey]! : null;
  const destination = destKey && destKey !== originKey ? GLOBAL_PLAYBOOKS[destKey]! : null;

  const corridorNotes: string[] = [];
  if (originKey === "SG" && destKey === "MY") {
    corridorNotes.push("SG→MY PayNow–DuitNow linkage settles instantly 24/7 at S$0 fee via DBS/OCBC/UOB, but is strictly capped at SGD 1,000/day (cannot send SGD 3,000 in one day) and uses bank-set FX spreads.");
  }
  if (originKey === "US" && destKey === "BR") {
    corridorNotes.push("US→BR IOF split: verified B2B/freelance service export inflows into Brazil are 0% IOF (Art. 15-B, I Decree 6,306/2007 under proper export FX contract), whereas general personal inflows via Pix carry 0.38% IOF (and Brazilian outbound transfers carry 3.5% under Decree 12,499/2025).");
    corridorNotes.push("Wise Business caps US→Brazil payouts to individuals (CPF) at $3,000 USD; $4,000+ requires paying a registered Brazilian CNPJ business account (up to $10,000 USD) or using a Brazilian B2B export platform.");
  }
  if (originKey === "AE" && destKey === "PH") {
    corridorNotes.push("AE→PH key rules: AED is pegged at 3.6725 AED = 1 USD; UAE charges 5% VAT on remittance service fees (not principal); Philippines InstaPay is capped at ₱50,000/tx (5,000 AED ≈ ₱87,000 exceeds InstaPay's single-tx cap and must either split or route via PESONet/GCash Plus).");
  }
  if (originKey === "GB" && destKey === "EU") {
    corridorNotes.push("UK→EU key rules: Atlantic Money charges flat £3 at 0% FX margin (up to £1M, 2 business days standard; +0.1% weekend/express) — beating Wise's ~0.33% fee on transfers above ~£1,000. Eurozone SEPA Instant settles in <10 seconds 24/7 with mandatory fee parity under Regulation (EU) 2024/886.");
  }
  if (originKey === "JP" && (destKey === "GB" || destKey === "US" || destKey === "EU")) {
    corridorNotes.push("JP outbound key rules: My Number is mandatory for all Japanese residents regardless of amount; single transfers >¥1,000,000 trigger an automatic NTA Overseas Remittance Report (routine, not a block); >¥30,000,000 triggers FEFTA/BOJ reporting. Wise Japan pays UK via local Faster Payments with zero SWIFT lifting charges vs ¥3,000–¥7,500 + correspondent fees at MUFG/SMBC.");
  }
  if (originKey === "GB" && destKey === "NG") {
    corridorNotes.push("UK→NG key rules: CBN Revised IMTO Guidelines mandate Naira (NGN) payouts via Authorised Dealer Banks into 10-digit NUBAN accounts; Binance halted all NGN/P2P services in March 2024 under CBN/SEC action (avoid P2P due to EFCC/bank freeze risk).");
  }
  if (originKey === "CA" && destKey === "AU") {
    corridorNotes.push("CA→AU key rules: FINTRAC EFTR triggers at ≥CAD 10,000 (routine 5-day reporting shared with CRA, NOT a freeze); AUSTRAC IFTI-E covers ALL electronic international transfers regardless of amount (the AUD 10,000 threshold is for physical cash TTRs, NOT an automatic freeze). Coinbase Canada & Kraken Canada suspended USDT trading — Canadians cannot buy USDT on Coinbase Canada.");
  }
  if (originKey === "CH" && destKey === "EU") {
    corridorNotes.push("CH→EU key rules: Switzerland is inside SEPA for EUR transfers, so EUR SEPA itself is free/cheap — the real cost is the CHF→EUR FX spread (traditional Swiss banks hide 1.5%–3.5% vs Alpian 0.20%, Walutomat 0.20%, Wise ~0.24%, Revolut Premium+ 0% weekday).");
  }
  if (originKey === "US" && (destKey === "MX" || destKey === "PH" || destKey === "EU" || destKey === "IN" || destKey === "BR")) {
    corridorNotes.push("US 2026 1% Remittance Excise Tax (IRC § 4475) applies ONLY to physical cash, money orders, and cashier's checks — bank-funded (ACH/wire/debit) and credit-card transfers are 0% EXEMPT.");
  }
  if ((originKey === "EU" || originKey === "GB") && destKey === "PL") {
    corridorNotes.push("EU/UK→PL CRITICAL SAFETY ALERT: Poland's KNF REVOKED Conotoxia sp. z o.o.'s (Cinkciarz.pl) payment institution license on Oct 2, 2024 over customer-fund safeguarding violations (WSA dismissed appeal; criminal fraud probe & insolvency) — DO NOT use Cinkciarz/Conotoxia! Licensed live leaders are Atlantic Money (€3/£3 flat), Walutomat (0.20%), Wise, and TransferGo.");
  }
  if (originKey === "ZA") {
    corridorNotes.push("ZA outbound key rules (April 2026 SARB Circular No. 6/2026): Resident SDA DOUBLED from R1,000,000 to R2,000,000/calendar year (NO SARS AIT/TCS PIN required up to R2M!). Above R2M uses the R10M FIA requiring a SARS AIT/TCS PIN via eFiling. Wise does NOT support outbound ZAR transfers.");
  }
  if (originKey === "KR") {
    corridorNotes.push("KR outbound key rules: Wise does NOT support outbound KRW from Korean bank accounts. MOEF abolished the Designated Transaction Bank lock-in under ORIS: Korean nationals/residents have an integrated USD 100,000/yr no-document cap, while foreign residents (e.g., E-7 expats) remain subject to USD 50,000/yr without income-source docs; small-sum apps (SentBe/WireBarley/Hanpass) cap single transfers at USD 5,000.");
  }
  if (originKey === "SA") {
    corridorNotes.push("SA outbound key rules: Wise does NOT support outbound SAR. ZATCA levies 15% VAT STRICTLY on the remittance transfer fee (NOT the principal). SAR is pegged at 3.75 SAR/USD; SARIE instant domestic transfers cap at SAR 20,000/tx. Compare SAMA-licensed STC Bank (stc pay), urpay, Tahweel Al Rajhi, Enjaz, and barq.");
  }
  if (destKey === "KE") {
    corridorNotes.push("Kenya M-Pesa caps: KES 250,000 per single transaction, KES 500,000 daily limit, and KES 500,000 maximum wallet balance (existing balance + incoming transfer cannot exceed KES 500,000). Route larger amounts to a Kenyan bank account via PesaLink (up to KES 999,999/tx) or RTGS.");
  }
  if (destKey === "PK") {
    corridorNotes.push("Pakistan inbound rules: Hundi/Hawala is illegal under UK PSR 2017 and Pakistan FERA 1947. Resident family members in Pakistan should receive into a normal 24-character PK IBAN (Raast/PRI — zero-fee, withholding-tax exempt); Roshan Digital Accounts (RDA) are only for Non-Resident Pakistanis (NRPs), POC holders, or residents with FBR-declared foreign assets.");
  }
  if (destKey === "CN") {
    corridorNotes.push("China inbound rules: Alipay & WeChat Pay cap single inbound personal remittances at CNY 50,000/tx (split any transfer >CNY 50,000, e.g. HK$60,000). Offshore-converted CNY arriving in Alipay does NOT consume the recipient's USD 50,000 SAFE annual FX conversion quota, though it counts toward Alipay's cumulative CNY 300k–800k/year inbound limits.");
  }

  return {
    reviewed_at: GLOBAL_CORRIDORS_REVIEWED_AT,
    corridor: `${origin?.currency ?? opts.fromCurrency?.toUpperCase() ?? "?"} → ${destination?.currency ?? opts.toCurrency?.toUpperCase() ?? "?"}`,
    corridor_specific_rules: corridorNotes,
    origin,
    destination,
    recommended_specialists: [...new Set([...(origin?.key_specialists ?? []), ...(destination?.key_specialists ?? [])])].slice(0, 10),
  };
}

/**
 * Deterministic calculator for non-India global transfer taxes, VAT on fees,
 * weekend markups, and flat-fee vs percentage-fee break-even amounts so
 * Metabolic never performs unverified mental arithmetic.
 */
export function calculateGlobalTransferCosts(opts: {
  amount: number;
  currency: string;
  scenario: "brazil_iof" | "uae_vat_fee" | "saudi_vat_fee" | "us_cash_excise" | "flat_vs_pct_breakeven" | "weekend_markup" | "wallet_cap_check";
  brazilFlow?: "export_inflow" | "personal_inflow" | "outbound_general" | "outbound_investment";
  baseFee?: number;
  flatFee?: number;
  pctRate?: number;
  freeAllowance?: number;
  weekendPct?: number;
  existingBalance?: number;
  txCap?: number;
  walletCap?: number;
}) {
  const r2 = (n: number) => Math.round(n * 100) / 100;
  const cur = opts.currency.toUpperCase();
  const amount = Math.max(0, opts.amount);

  if (opts.scenario === "brazil_iof") {
    const flow = opts.brazilFlow ?? "personal_inflow";
    const rateMap = {
      export_inflow: { pct: 0, legal: "Decree 6,306/2007 Art. 15-B, I (0% on verified service/goods export revenue inflows)" },
      personal_inflow: { pct: 0.38, legal: "Decree 6,306/2007 & Decree 12,499/2025 (0.38% on general inbound remittances)" },
      outbound_investment: { pct: 1.1, legal: "Decree 12,499/2025 (1.1% on resident outbound investment transfers)" },
      outbound_general: { pct: 3.5, legal: "Decree 12,499/2025 upheld by STF ADC 96 (3.5% on general outbound remittances & foreign cards)" },
    } as const;
    const rule = rateMap[flow];
    return {
      scenario: "brazil_iof",
      currency: cur,
      amount: r2(amount),
      flow,
      iof_rate_pct: rule.pct,
      iof_amount: r2(amount * (rule.pct / 100)),
      net_after_iof: r2(amount * (1 - rule.pct / 100)),
      legal_basis: rule.legal,
    };
  }

  if (opts.scenario === "uae_vat_fee") {
    const baseFee = Math.max(0, opts.baseFee ?? 15);
    const vat = r2(baseFee * 0.05);
    return {
      scenario: "uae_vat_fee",
      currency: cur,
      transfer_principal: r2(amount),
      base_service_fee: r2(baseFee),
      uae_vat_5_pct_on_fee: vat,
      total_fee_incl_vat: r2(baseFee + vat),
      note: "5% UAE VAT applies ONLY to the transfer service fee, never to the transfer principal.",
    };
  }

  if (opts.scenario === "saudi_vat_fee") {
    const baseFee = Math.max(0, opts.baseFee ?? 15);
    const vat = r2(baseFee * 0.15);
    return {
      scenario: "saudi_vat_fee",
      currency: cur,
      transfer_principal: r2(amount),
      base_service_fee: r2(baseFee),
      saudi_vat_15_pct_on_fee: vat,
      total_fee_incl_vat: r2(baseFee + vat),
      note: "15% Saudi ZATCA VAT applies ONLY to the remittance transfer service fee, never to the transfer principal.",
    };
  }

  if (opts.scenario === "wallet_cap_check") {
    const existing = Math.max(0, opts.existingBalance ?? 0);
    const txCap = Math.max(0, opts.txCap ?? 0);
    const walletCap = Math.max(0, opts.walletCap ?? 0);
    const combinedBalance = r2(existing + amount);
    const remainingWalletHeadroom = walletCap > 0 ? r2(Math.max(0, walletCap - existing)) : null;
    const walletOverflow = walletCap > 0 ? r2(Math.max(0, combinedBalance - walletCap)) : null;
    const maxExistingBalanceAllowed = walletCap > 0 ? r2(Math.max(0, walletCap - amount)) : null;
    const minSplitsForTxCap = txCap > 0 ? Math.ceil(amount / txCap) : null;
    return {
      scenario: "wallet_cap_check",
      currency: cur,
      incoming_amount: r2(amount),
      existing_balance: r2(existing),
      combined_balance: combinedBalance,
      single_tx_cap: txCap || null,
      fits_single_tx: txCap > 0 ? amount <= txCap : null,
      min_splits_for_tx_cap: minSplitsForTxCap,
      wallet_balance_cap: walletCap || null,
      fits_wallet_cap: walletCap > 0 ? combinedBalance <= walletCap : null,
      remaining_wallet_headroom: remainingWalletHeadroom,
      wallet_overflow_amount: walletOverflow,
      max_existing_balance_to_fit_full_amount: maxExistingBalanceAllowed,
    };
  }

  if (opts.scenario === "us_cash_excise") {
    return {
      scenario: "us_cash_excise",
      currency: cur,
      amount: r2(amount),
      cash_or_money_order_tax_1_pct: r2(amount * 0.01),
      bank_ach_wire_or_card_tax: 0,
      legal_basis: "IRC § 4475 (effective Jan 1, 2026): 1% excise applies ONLY to cash, money orders, and cashier's checks; electronic bank accounts/cards are exempt.",
    };
  }

  if (opts.scenario === "weekend_markup") {
    const allowance = Math.max(0, opts.freeAllowance ?? 0);
    const excess = Math.max(0, amount - allowance);
    const fairUsagePct = Math.max(0, opts.pctRate ?? 0);
    const weekendPct = Math.max(0, opts.weekendPct ?? 1);
    const fairUsageFee = r2(excess * (fairUsagePct / 100));
    const weekendFee = r2(amount * (weekendPct / 100));
    return {
      scenario: "weekend_markup",
      currency: cur,
      amount: r2(amount),
      free_allowance: r2(allowance),
      amount_over_allowance: r2(excess),
      fair_usage_pct: fairUsagePct,
      fair_usage_fee: fairUsageFee,
      weekend_markup_pct: weekendPct,
      weekend_markup_fee: weekendFee,
      combined_fee: r2(fairUsageFee + weekendFee),
    };
  }

  // flat_vs_pct_breakeven
  const flatFee = Math.max(0, opts.flatFee ?? 3);
  const pctRate = Math.max(0.0001, opts.pctRate ?? 0.35);
  const breakeven = r2(flatFee / (pctRate / 100));
  const pctCostAtAmount = r2(amount * (pctRate / 100));
  return {
    scenario: "flat_vs_pct_breakeven",
    currency: cur,
    amount: r2(amount),
    flat_fee: r2(flatFee),
    pct_rate: pctRate,
    pct_fee_at_amount: pctCostAtAmount,
    breakeven_amount: breakeven,
    flat_savings_at_amount: r2(pctCostAtAmount - flatFee),
    winner_at_amount: pctCostAtAmount > flatFee ? "flat_fee" : "percentage_fee",
  };
}

/** Corridor-aware search keywords so non-INR fast-path never injects India terms like e-FIRA/Skydo. */
export function corridorSearchContext(from: string, to: string, profile: string): {
  specialists: string[];
  railHint: string;
  region: string;
} {
  const f = from.toUpperCase();
  const t = to.toUpperCase();
  if (f === "INR" || t === "INR") {
    return {
      specialists: profile === "personal"
        ? ["wise", "remitly", "instarem", "xoom", "ria"]
        : ["dashx", "skydo", "infinity", "zendt", "wise"],
      railHint: t === "INR" && profile !== "personal" ? "e-FIRA FX margin" : f === "INR" ? "LRS TCS forex GST" : "IFSC UPI FX margin",
      region: "IN",
    };
  }
  const orig = resolvePlaybookKey(null, f);
  const dest = resolvePlaybookKey(null, t);
  const origPb = orig ? GLOBAL_PLAYBOOKS[orig] : null;
  const destPb = dest ? GLOBAL_PLAYBOOKS[dest] : null;
  const specialists = [...new Set([...(origPb?.key_specialists ?? []), ...(destPb?.key_specialists ?? [])])].slice(0, 5);
  const railBits = [origPb?.domestic_rails[0]?.name, destPb?.domestic_rails[0]?.name].filter(Boolean);
  const railHint = railBits.length ? `${railBits.join(" ")} FX margin` : "transfer fees FX margin";
  const region = orig ?? dest ?? "GLOBAL";
  return {
    specialists: specialists.length ? specialists : ["wise", "revolut", "remitly", "ofx", "western-union"],
    railHint,
    region,
  };
}
