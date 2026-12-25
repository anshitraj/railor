/**
 * What a provider itself publishes about its fees, limits and tax treatment,
 * kept apart from the price check so a statement is only ever shown with the
 * page it came from. Each entry is a paraphrase of the provider's own page and
 * names it; a provider with no entry shows "not published" instead of a guess.
 * Client-safe: plain data, no server imports.
 */
export interface ProviderFact {
  /** One or more plain sentences, each of which the source page supports. */
  lines: string[];
  sources: Array<{ label: string; url: string }>;
}

export interface ProviderDeliveryFact {
  /** Short label for the hero metric ("Minutes to 2 business days"). */
  label: string;
  /** Plain explanation from the provider's own page. */
  detail: string;
  sources: Array<{ label: string; url: string }>;
}

export interface ProviderFacts {
  fees?: ProviderFact;
  limits?: ProviderFact;
  tax?: ProviderFact;
  delivery?: ProviderDeliveryFact;
  paperwork?: ProviderFact;
  /** When Railor last read the pages above. */
  reviewedAt: string;
}

const REVIEWED_AT = "2026-11-26";
const src = (label: string, url: string) => ({ label, url });

const WISE_FEES = src("Wise · Fees for sending money", "https://wise.com/help/articles/2522717/fees-for-sending-money");
const WISE_PRICING = src("Wise · Fees for sending money (US)", "https://wise.com/us/pricing/send-money");
const WISE_IN_BIZ = src("Wise Business India · Receive payments pricing", "https://wise.com/in/pricing/business/receive/");
const WISE_USD = src("Wise · Guide to USD transfers", "https://wise.com/help/articles/2932150/guide-to-usd-transfers");
const WISE_EUR = src("Wise · Guide to EUR transfers", "https://wise.com/help/articles/2932149/guide-to-eur-transfers");

/** Wise's per-currency limits, as its guides state them. Only currencies Railor has read are listed. */
const WISE_LIMITS: Record<string, { line: string; source: { label: string; url: string } }> = {
  USD: { line: "Sending US dollars: up to 1 million USD per local ACH transfer, and up to 20 million USD per local wire transfer when paid from USD in your Wise account.", source: WISE_USD },
  EUR: { line: "Sending to euros: up to 20 million EUR per transfer. Above 1.2 million EUR the money has to come from your Wise account.", source: WISE_EUR },
  GBP: { line: "British pounds: up to 20 million GBP per transfer from a Wise balance, and up to 1 million GBP via external bank pay-in.", source: src("Wise · Guide to GBP transfers", "https://wise.com/help/articles/2932148/guide-to-gbp-transfers") },
  INR: { line: "Indian rupees: sending to INR up to 100 million INR (personal-to-personal), 1.5 million INR per working day when a business is involved, 500,000 INR via IMPS and 200,000 INR via UPI; sending from INR is 5,000–375,000 INR per transfer (750,000 INR/day, 250,000 USD/FY LRS).", source: src("Wise · Guide to INR transfers", "https://wise.com/help/articles/2932151/guide-to-inr-transfers") },
  AUD: { line: "Australian dollars: up to 5 million AUD to AUD; from AUD up to 5 million AUD (Wise balance), 1.8 million AUD (bank), 50,000 AUD (PayID), 18,000 AUD (card) or unlimited via RTGS.", source: src("Wise · Guide to AUD transfers", "https://wise.com/help/articles/2932154/guide-to-aud-transfers") },
  CAD: { line: "Canadian dollars: unlimited EFT to CAD (25,000 CAD via Interac); from CAD up to 1.5 million CAD by bill pay/wire, 9,500 CAD/day direct debit and 3,000 CAD by card.", source: src("Wise · Guide to CAD transfers", "https://wise.com/help/articles/2932153/guide-to-cad-transfers") },
  SGD: { line: "Singapore dollars: up to 2 million SGD per bank transfer; Singapore personal accounts have a 100,000 SGD rolling 12-month regulatory cap.", source: src("Wise · Guide to SGD transfers", "https://wise.com/help/articles/2932159/guide-to-sgd-transfers") },
  AED: { line: "UAE dirhams: Wise sets AED limits dynamically based on verification, income and local due-diligence thresholds.", source: src("Wise · Guide to AED transfers", "https://wise.com/help/articles/2932360/guide-to-aed-transfers") },
  MXN: { line: "Mexican pesos: up to the equivalent of 1 million GBP per transfer (subject to sending-currency limits).", source: src("Wise · Guide to MXN transfers", "https://wise.com/help/articles/2932354/guide-to-mxn-transfers") },
  BRL: { line: "Brazilian reals: up to 250,000 BRL personal-to-personal, 10,000 USD equivalent to a Brazilian business, or 3,000 USD equivalent from Wise Business to a person.", source: src("Wise · Guide to BRL transfers", "https://wise.com/help/articles/2932353/guide-to-brl-transfers") },
  PHP: { line: "Philippine pesos: to PHP up to 70 million PHP to bank accounts (50,000 PHP to GCash/Maya wallets); from PHP up to 10,000 USD equiv. per transfer and 50,000 USD equiv. per month.", source: src("Wise · Guide to PHP transfers", "https://wise.com/help/articles/2932333/guide-to-php-transfers") },
  JPY: { line: "Japanese yen: up to 150 million JPY per transfer via bank pay-in (Type 1 licence), or up to 1 million JPY when funded from a Wise balance.", source: src("Wise · Guide to JPY transfers", "https://wise.com/help/articles/2932156/guide-to-jpy-transfers") },
  CHF: { line: "Swiss francs: no fixed hard cap published; transfers over 300,000 CHF process on weekdays between 05:00 and 10:00 CET.", source: src("Wise · Guide to CHF transfers", "https://wise.com/help/articles/2932338/guide-to-chf-transfers") },
};

const US_REMITTANCE_TAX = "Since January 1, 2026, a 1% US federal remittance excise tax applies only to cash, money order or cashier’s check funding; electronic bank-account and card transfers are exempt.";

function entry(
  label: string,
  url: string,
  data: {
    reviewedAt?: string;
    fees?: string[];
    limits?: string[];
    tax?: string[];
    delivery?: { label: string; detail: string };
    paperwork?: string[];
    extraSources?: Array<{ label: string; url: string }>;
    taxSources?: Array<{ label: string; url: string }>;
  },
): ProviderFacts {
  const sources = [src(label, url), ...(data.extraSources ?? [])];
  return {
    reviewedAt: data.reviewedAt ?? REVIEWED_AT,
    ...(data.fees?.length ? { fees: { lines: data.fees, sources } } : {}),
    ...(data.limits?.length ? { limits: { lines: data.limits, sources } } : {}),
    ...(data.tax?.length ? { tax: { lines: data.tax, sources: data.taxSources ? [...sources, ...data.taxSources] : sources } } : {}),
    ...(data.delivery ? { delivery: { ...data.delivery, sources } } : {}),
    ...(data.paperwork?.length ? { paperwork: { lines: data.paperwork, sources } } : {}),
  };
}

function maybankLimits(profile?: string) {
  const minimum = "Minimum transfer MYR 1 (foreign currency equivalent).";
  const personal = "Personal banking daily online limit up to MYR 49,999 across shared transfers.";
  const business = "Maybank2u Biz daily online limit up to MYR 150,000 across shared transfers.";
  if (profile === "personal") return [minimum, personal];
  if (profile === "business") return [minimum, business];
  return [minimum, personal, business];
}

/** Published fee schedules, transfer limits and tax notes read from providers' own official pages. */
const STATIC_FACTS: Record<string, ProviderFacts> = {
  // --- Global Consumer & Business Providers ---
  remitly: entry("Remitly · Large transfers & terms", "https://remitly.com/us/en/money-transfer/large-amounts", {
    fees: [
      "Remitly’s fee depends on the corridor, amount, delivery speed (Economy vs Express) and funding method, plus an exchange-rate markup.",
      "Bank-account funding is generally cheaper than card funding; first-transfer welcome offers apply once per new customer.",
    ],
    limits: [
      "No fixed global minimum transfer amount (payment-method minimums shown before transfer); Remitly uses dynamic per-user limits based on verification, corridor and history, shown in-app before you send.",
      "Published ceilings for verified accounts reach up to 300,000 USD (US), 75,000 GBP (UK), 85,000 EUR (EU), 140,000 CAD (Canada) and 45,000 AUD (Australia); destination partner caps can be lower.",
    ],
    tax: [
      "Remitly’s user agreement places any applicable taxes on the sender.",
      US_REMITTANCE_TAX,
    ],
    extraSources: [src("Remitly · Agreement", "https://remitly.com/us/en/home/agreement-business")],
  }),
  xoom: entry("Xoom · Transfer fees", "https://www.xoom.com/legal/xoom-transfer-fees", {
    fees: [
      "Xoom charges a funding- and corridor-dependent transfer fee plus an exchange-rate spread.",
      "PayPal balance or PYUSD funding often carries a zero transfer fee, linked bank accounts and debit cards carry lower fees, and credit cards cost more (and may trigger issuer cash-advance fees).",
    ],
    limits: [
      "Minimums vary by destination country and payout partner (shown on Xoom’s calculator before transfer). US sending tiers (24h / 30d / 180d): Level 1 up to 2,999 / 6,000 / 9,999 USD; Level 2 up to 10,000 / 20,000 / 30,000 USD; Level 3 up to 50,000 / 60,000 / 100,000 USD (cash pickup capped lower).",
      "UK starts at 850 GBP (Level 1) up to 21,500–42,500 GBP (Level 3); Canada 2,999 to 50,000 CAD; EEA 3,000 to 25,000–50,000 EUR per 24 hours.",
    ],
    tax: [
      "Xoom’s User Agreement states payouts exclude destination local taxes.",
      US_REMITTANCE_TAX,
    ],
    extraSources: [src("Xoom · User Agreement", "https://xoom.com/user-agreement")],
  }),
  paypal: entry("PayPal · Consumer & business fees", "https://www.paypal.com/us/digital-wallet/paypal-consumer-fees", {
    fees: [
      "Personal international transfers: 5% (0.99–4.99 USD in the US; 0.99–2.99 GBP in the UK) plus any card funding fee and currency-conversion spread.",
      "PayPal India commercial international receipts: 4.40% + fixed currency fee + currency conversion spread + 18% GST on PayPal’s fee.",
    ],
    limits: [
      "Minimum transfer 0.01 USD (1 USD for Instant Transfers); unverified accounts have low initial caps until bank/card and identity checks complete, while verified accounts typically support up to 10,000–60,000 USD per single transfer depending on region.",
      "PayPal India cross-border export receipts follow the RBI PA-CB cap of ₹25 lakh per transaction.",
    ],
    tax: ["PayPal India charges 18% GST on its service fee; exporters require FIRA/e-FIRC reconciliation."],
    extraSources: [src("PayPal India · Business fees", "https://www.paypal.com/in/business/paypal-business-fees")],
  }),
  revolut: entry("Revolut · Standard fees & transfer limits", "https://www.revolut.com/legal/standard-fees/", {
    fees: [
      "UK/EEA personal weekday FX allowance per rolling month: Standard 1,000 GBP/EUR free then 1%; Plus 3,000 GBP/EUR free then 0.5%; Premium/Metal/Ultra 0% weekday fee.",
      "Weekend FX markup (Fri 17:00 ET–Sun 18:00 ET): 1% Standard, 0.5% Plus, 0% Premium/Metal/Ultra. International bank transfer fees vary by route and plan.",
    ],
    limits: [
      "No fixed minimum transfer amount (corridor minimums may apply); up to 200 currency exchanges per rolling 24 hours.",
      "Outbound bank transfers follow local rail caps (e.g. UK Faster Payments up to 250,000 GBP per transfer, 500,000 GBP/day and 1,000,000 GBP/week); large transfers may trigger source-of-funds checks.",
    ],
    extraSources: [src("Revolut · Transfer limits", "https://help.revolut.com/help/transfers/outbound-transfers/are-there-any-transfer-limits-on-sending-money-to-a-bank-account/transfer-limits-to-send-money/")],
  }),
  "western-union": entry("Western Union · Transfer limits & terms", "https://www.westernunion.com/us/en/transfer-limits.html", {
    fees: [
      "Western Union charges a transfer fee based on origin, destination, funding method and payout method, plus an exchange-rate margin.",
      "Bank-funded transfers are generally cheaper than card or in-person cash transfers.",
    ],
    limits: [
      "Minimum 1 unit of local currency online (must cover transfer fee); US online transfers: up to 3,000 USD before ID verification and up to 50,000 USD verified for bank-to-bank (lower caps apply to cash/card routes).",
      "UK online ID verification starts at 800 GBP; EU online ID verification typically starts at 1,000 EUR.",
    ],
    tax: [
      "Western Union collects transfer fees plus applicable taxes.",
      US_REMITTANCE_TAX,
    ],
    extraSources: [src("Western Union · Terms", "https://westernunion.com/us/en/legal/terms-conditions.html")],
  }),
  moneygram: entry("MoneyGram · US remittance tax & corridors", "https://www.moneygram.com/us/en/help-center/faq/send-receive/us-federal-remittance-tax/what-is-the-u-s-federal-remittance-tax", {
    fees: [
      "MoneyGram’s fee varies by corridor, amount, funding method and payout method, plus an exchange-rate spread shown before you confirm.",
    ],
    limits: [
      "Minimum 1 unit of local currency online (varies by receive country); limits vary by country, verification level and payment method: US online transfers commonly cap at 10,000 USD per transfer/30 days; UK starts around 7,600 GBP and can reach 40,000 GBP on select destinations.",
    ],
    tax: [US_REMITTANCE_TAX],
  }),
  "world-remit": entry("WorldRemit · FAQ & corridors", "https://www.worldremit.com/en/faq", {
    fees: [
      "WorldRemit charges a flat transfer fee (varying by corridor, funding method and payout method) plus an exchange-rate margin.",
      "Cash pickup recipients pay no WorldRemit fee; mobile-money cash-out agents may charge local withdrawal fees.",
    ],
    limits: [
      "Minimums vary by corridor and payout method (shown on WorldRemit’s calculator); limits are set dynamically per corridor, funding method and payout partner (card funding typically caps around 8,000 GBP/EUR in the UK/EU, while bank funding supports higher amounts).",
    ],
    tax: ["WorldRemit notes no Indian tax is payable by recipients on personal family/friend remittances to India."],
    taxSources: [src("WorldRemit · India", "https://worldremit.com/en/India")],
  }),
  "taptap-send": entry("Taptap Send · Pricing & limits", "https://www.taptapsend.com/", {
    fees: [
      "Many corridors carry a zero transfer fee (monetized via the exchange-rate spread); other corridors carry a small upfront flat fee (commonly 1.99 USD, 0.99 GBP, 0.99–1.99 EUR or 5–7.39 AED).",
      "Taptap Send adds no card/bank funding charge on UAE transfers, though your card issuer may charge its own fee.",
    ],
    limits: [
      "No fixed global minimum transfer amount; published per-transfer sending limits: US 10,000 USD (10,000/day, 24,000/14d; NM & OK capped at 999 USD), UK 99,000 GBP, Eurozone 160,000 EUR, Canada 3,500 CAD (9,500/day, 30,000/14d), Australia 250,000 AUD and UAE 37,000 AED.",
      "Destination country and mobile-wallet partner limits can be lower.",
    ],
  }),
  sendwave: entry("Sendwave · Support", "https://www.sendwave.com/en/support", {
    fees: ["Sendwave charges zero or a nominal upfront fee on most US, UK, Canadian and European corridors, earning revenue from the exchange-rate spread shown in the app."],
    limits: [
      "No fixed minimum transfer amount (must cover applicable corridor cost); limits are dynamic per user and visible in the app under Menu → My Limits.",
      "Canada entry limits start at 999 CAD/day and 2,999 CAD/month, scaling up to 2,999 CAD/day and 12,000 CAD/month with ID verification.",
    ],
  }),
  lemfi: entry("LemFi · Fees", "https://support.lemfi.com/hc/en-us/articles/45776845553809-What-fees-will-I-pay", {
    fees: ["LemFi advertises zero transfer fees on many core corridors (including Nigeria, Ghana, Kenya, India, Bangladesh, Philippines and Brazil) and zero wallet deposit fees, earning via the exchange-rate spread."],
    limits: ["Minimums vary by corridor and payment rail; sending limits depend on your verification tier, sending country and payment rail and appear in the app under Profile Details → Account Limits."],
  }),
  aspora: entry("Aspora · Transfers", "https://www.aspora.com/help/us/transfers", {
    fees: ["Aspora advertises live mid-market exchange rates with a dynamic upfront transfer fee shown in-app (introductory zero-fee promos apply on first transfers; Aspora Plus offers fee-free credits)."],
    limits: [
      "No fixed minimum transfer amount; published single-transfer limits: up to 400,000 USD from the US, 400,000 GBP from the UK and 150,000 AED from the UAE (multiple transfers permitted; enhanced source-of-funds checks apply on large transfers).",
    ],
  }),
  xe: entry("Xe · Fees & limits", "https://help.xe.com/hc/en-gb/articles/360019908677-What-are-the-fees-for-sending-money", {
    fees: [
      "Xe often waives the transfer fee on larger transfers and most business transfers, earning via its exchange-rate margin; smaller personal transfers can carry a modest fee (e.g. US→India 1 USD below 1,000 USD, 0 USD at 1,000 USD+).",
    ],
    limits: [
      "No fixed minimum for standard online transfers (3,000 USD min wire); online single personal transfer limits: US 500,000 USD, UK 375,000 GBP, EU 375,000 EUR, Canada 600,000 CAD, Australia 750,000 AUD and New Zealand 750,000 NZD.",
      "Business accounts support US ACH up to 25,000 USD/day and wires up to 15 million USD equivalent/day subject to approval.",
    ],
    extraSources: [src("Xe · Transfer limits", "https://help.xe.com/hc/en-gb/articles/360020176218-What-are-the-limits-on-how-much-I-can-send")],
  }),
  ria: entry("Ria Money Transfer · Pricing & limits", "https://www.riamoneytransfer.com/en-us/send-money-to-india/", {
    fees: ["Ria’s fee depends on corridor, amount, funding method and payout method, plus an exchange-rate markup (bank funding is cheaper than debit/credit card or cash)."],
    limits: [
      "No fixed global minimum transfer amount; online sending limits: US 30,000 USD per 30 days (495 USD cash-funded; US→India up to 49,999 USD/day; OK/AZ/NM 999.99 USD/day), UK 8,000 GBP/transfer, Canada 3,000 CAD/day, Australia 100,000 AUD/day and Eurozone 30,000 EUR/transfer.",
    ],
    tax: [US_REMITTANCE_TAX],
  }),
  paysend: entry("Paysend · Pricing", "https://paysend.com", {
    fees: ["Paysend charges a fixed flat fee per transfer (1.99 USD in the US, 1.00 GBP in the UK, 1.50 EUR in the Eurozone; some bank transfers are free) plus an exchange-rate spread."],
    limits: ["No fixed minimum transfer amount (card-network or bank minimums may apply); sending limits are tiered by KYC level (Basic, Advance and Ultimate) and shown inside the app; initial unverified limits increase after photo ID and proof of address/source of funds."],
  }),
  instarem: entry("Instarem · Personal & business transfers", "https://www.instarem.com/", {
    fees: ["Instarem charges a transparent corridor- and method-dependent percentage or flat fee plus a near mid-market exchange rate shown upfront before confirmation."],
    limits: [
      "Minimum 1 unit of local currency. US ACH caps at 3,000 USD/transfer and 12,000 USD/month (cards 1,000 USD/transfer, 2,000 USD/month).",
      "Singapore PayNow caps at 200,000 SGD/day (cards 20,000 SGD/transfer); bank transfers from SG, AU, UK and EU carry no Instarem upper cap (cards 10,000 GBP/EUR or 20,000 AUD).",
    ],
  }),
  ofx: entry("OFX · Fee schedule", "https://ofx.com/en-us/legal/fee-schedule", {
    fees: [
      "OFX earns revenue primarily from an FX margin over the interbank rate. OFX transfer fee is 0 USD/GBP/NZD/SGD in the US, UK, NZ and Singapore.",
      "Australia charges 15 AUD below 10,000 AUD (0 AUD at 10,000 AUD+); Canada charges 15 CAD below 10,000 CAD (0 CAD at 10,000 CAD+). Intermediary bank wire fees may still apply.",
    ],
    limits: [
      "Minimum transfer amounts: 150 USD (US), 100 GBP (UK), 200 CAD (CA) and 250 AUD/NZD/SGD (AU/NZ/SG).",
      "OFX imposes no maximum transfer limit on freely traded major currencies (your bank’s outbound cap and local regulatory rules still apply).",
    ],
    tax: ["OFX’s fee schedule excludes any applicable taxes."],
  }),
  airwallex: entry("Airwallex · Fee schedule & limits", "https://www.airwallex.com/en-us/terms/fee-schedule", {
    fees: [
      "Airwallex charges a 0.50% FX margin on major currencies (0.40% for Singapore entities) and 1.00% on other currencies (0.60% for Singapore entities).",
      "Local payouts are free in EU, SG, AU and NZ; Explore plans charge $1–$2 (US), £1–£2 (UK) or C$1–C$3 (CA) for most international local payouts (waived on Grow/Accelerate); SWIFT costs $15 / €10 / £10 (SHA) or $25 / €20 / £20 (OUR).",
    ],
    limits: [
      "No cap on standard deposits/collections. FX conversions run from 10 USD minimum up to 5,000,000 USD maximum per conversion; outbound payouts are bounded by available balance and local rail caps.",
    ],
    extraSources: [src("Airwallex · Transfer limits", "https://help.airwallex.com/hc/en-gb/articles/4411130663195-What-s-the-limit-for-transfers-and-deposits-on-my-account")],
  }),
  payoneer: entry("Payoneer · Pricing", "https://www.payoneer.com/pricing/", {
    fees: [
      "Local receiving accounts are generally free (non-local ~1%, min 1 USD); cross-currency withdrawals to a local bank cost up to 2% standard (1%–4% range by corridor/volume); same-currency withdrawal 1.50 USD.",
      "An annual 29.95 USD inactivity fee applies if annual receipts fall below 2,000 USD.",
    ],
    limits: ["Minimums vary by currency and withdrawal rail; no single universal transfer cap — transaction and monthly limits are dynamic per verified account and shown in your Payoneer dashboard."],
  }),
  // --- India Export-Collection & Outward Providers ---
  skydo: entry("Skydo · Pricing & terms", "https://www.skydo.com/send-money-to-india", {
    fees: ["Flat 19 USD (up to 2,000 USD), 29 USD (2,001–10,000 USD) or 0.30% (above 10,000 USD), plus 18% GST, with 0% FX markup (mid-market rate) and free automatic FIRA."],
    limits: [
      "Minimum transfer 50 USD (confirm smaller or non-USD receipts with support).",
      "Standard RBI PA-CB rails cap at ₹25 lakh per transaction; Skydo asks exporters to confirm high-value invoices beforehand and prohibits splitting invoices.",
    ],
    tax: ["18% GST applies on Skydo’s flat/percentage fee."],
  }),
  infinity: entry("Infinity · Bank transfer charges", "https://www.infinityapp.in/faqs/articles/what-infinity-charges-for-bank-transfer-payments", {
    fees: ["0.50% all-inclusive fee on bank transfers up to 50,000 USD (GST included), 0% FX markup and free automatic FIRA; QuickLinks card payments cost 5% (5 USD min)."],
    limits: ["No fixed minimum on bank transfers (5 USD minimum fee on card QuickLinks); Infinity advertises no upper cap on standard international bank collections; transfers above 50,000 USD use custom pricing."],
    tax: ["GST is included inside the published 0.50% bank-transfer fee."],
  }),
  mulya: entry("Mulya · Fees & limits", "https://support.mulya.co/all-about-mulya-fees/355SkxzLmGBVnEpM1FjVqN/what-is-the-fees-charged-by-mulya/q7nerJsqcrvzR4ymt9ChnA", {
    fees: ["1.00% all-inclusive fee (no extra GST added), 0% FX markup advertised and free FIRS/remittance documents within 24 hours."],
    limits: ["No minimum amount; up to 1,000,000 USD per single transaction (invoices over 10,000 USD do not need splitting) and no monthly or annual cap."],
    tax: ["No additional GST is billed on top of Mulya’s 1% all-inclusive fee."],
  }),
  payglocal: entry("PayGlocal · Multi-currency accounts", "https://payglocal.in/multi-currency-accounts", {
    fees: ["Multi-Currency Account tiers: 10 USD (up to 2,000 USD), 18 USD (2,001–7,500 USD) or 0.25% (above 7,500 USD), plus 18% GST, 0% FX markup and automated FIRA after invoice upload."],
    limits: ["Minimum ₹20 on domestic rails (export collection minimums vary by account); online tiers publish up to 25,000 USD per invoice (RBI PA-CB statutory cap ₹25 lakh/transaction); enterprise volumes above 25,000 USD use custom pricing."],
    tax: ["18% GST applies on PayGlocal’s fee."],
  }),
  winvesta: entry("Winvesta · Global Collections charges", "https://www.winvesta.in/faqs/global-collections-account/what-are-the-charges-for-the-global-collections-account", {
    fees: ["Standard USD tier (up to 2,000 USD/month): 3 USD + 0.99% (+ 18% GST on non-JPMC accounts); higher volumes use custom tiers down toward 0.20%, with 0% FX markup and free e-FIRA."],
    limits: [
      "No minimum balance and no upper cap on incoming collections (local clearing caps and RBI PA-CB rules still apply).",
      "Direct outgoing payouts are not permitted (INR withdrawal only), and funds must be repatriated within 9 months under FEMA.",
    ],
    tax: ["18% GST applies on non-JPMC account fees; JPMC account fees follow separate terms."],
  }),
  xflow: entry("Xflow · Pricing & compliance", "https://www.xflowpay.com/pricing", {
    fees: ["Starter: 12 USD up to 2,000 USD, then 0.60%. Growth: 20 USD up to 5,000 USD, then 0.40%. Scale (10,000 USD+ invoices): custom pricing. Percentage fee is applied via FX markup."],
    limits: ["Minimums vary by partner bank rail; Xflow publishes no upper transaction limit and explicitly supports single export invoices above 10,000 USD (and 500,000 USD+) without splitting."],
    tax: ["Xflow US does not bill Indian GST directly; check Xflow’s compliance FAQ regarding Reverse Charge Mechanism (RCM) GST on flat fees."],
    extraSources: [src("Xflow · Compliance FAQ", "https://www.xflowpay.com/blog/faqs-on-xflow-compliance")],
  }),
  payzoll: entry("PayZoll · Pricing & FAQ", "https://payzoll.finance/payzoll-vs-skydo", {
    fees: ["Published export collection fee: 10 USD flat below 1,000 USD, or 1.00% at 1,000 USD and above; corridor, partner-bank or GST charges can still apply."],
    limits: ["No static public min/max published; limits are set dynamically by KYC tier, account type and regulated banking partners inside the dashboard."],
    extraSources: [src("PayZoll · Account FAQ", "https://payzoll.finance/docs/faq/account")],
  }),
  dashx: entry("DashX · Pricing", "https://dashx.xyz/pricing", {
    fees: ["0.35% flat fee on fiat and USDC/USDT collections, 0% FX markup (mid-market), no GST added; eFIRA is free on fiat receipts and USD 3 at confirmation on stablecoin settlements (USD 4 later; Polygon, Base, Arbitrum and Solana only)."],
    limits: ["No fixed numeric transaction cap published; governed by RBI/FEMA and AD Category-I partner-bank compliance limits."],
    tax: ["DashX states no GST is added on top of its 0.35% flat fee."],
  }),
  briskpe: entry("BRISKPE · Pricing", "https://www.briskpe.com/", {
    fees: ["16 USD (up to 2,000 USD), 25 USD (2,001–10,000 USD) or 0.25% (10,001–50,000 USD), plus applicable GST, with 0% FX markup and free e-FIRA; custom above 50,000 USD."],
    limits: ["No fixed minimum transfer amount (16 USD flat fee applies up to 2,000 USD); single export transactions are capped at ₹25 lakh equivalent under RBI PA-CB guidelines; published slabs apply up to 50,000 USD."],
    tax: ["Applicable GST (18%) is added to BRISKPE’s fee."],
  }),
  karbon: entry("Karbon · Inward remittance charges", "https://www.karboncard.com/faqs/what-are-the-charges-for-receving-an-inward-remittance", {
    fees: ["Fees depend on sender country, currency and payment rail (quoted per account; automated FIRA included)."],
    limits: ["No overall cumulative ceiling, though Karbon’s guide cites a 10,000 USD per-transaction cap under RBI’s OPGSP framework.", "Minimum claim/withdrawal 23 USD."],
  }),
  cashfree: entry("Cashfree · Global Collections", "https://cashfree.com/docs/payments/international-payments/global-collections/introduction", {
    fees: ["Global Collections bank-transfer pricing and FX are quoted per merchant account (separate from domestic gateway card fees)."],
    limits: ["Global Collections documentation specifies up to 10,000 USD per invoice/transaction across 17+ currencies, with RBI PA-CB capped at ₹25 lakh per transaction."],
  }),
  pingpong: entry("PingPong India · Charging standard", "https://in.pingpongx.com/manage-your-account/what-is-the-charging-standard", {
    fees: ["Free account opening and receiving; 1.00% standard withdrawal/supplier payment fee (regional rates vary) plus FX conversion margin."],
    limits: ["Minimums vary by marketplace and bank rail; no universal platform withdrawal cap or minimum balance published — bounded by source marketplace, payment rail and RBI PA-CB ₹25 lakh rules."],
  }),
  razorpay: entry("Razorpay · MoneySaver Export Account", "https://razorpay.com/accept-international-payments/money-saver/", {
    fees: ["MoneySaver international bank transfers: ₹1,000 flat below ₹100,000, or 1.00% at ₹100,000 and above, plus 18% GST, with zero FX markup advertised and digital FIRC within 24 hours."],
    limits: ["Minimum ₹1 on standard gateway orders; per-transaction international limits are account-specific (upgradable with sample invoices in Dashboard) up to the RBI PA-CB ceiling of ₹25 lakh per transaction."],
    tax: ["18% GST applies on Razorpay’s fee."],
  }),
  refrens: entry("Refrens · Receive international payments", "https://www.refrens.com/receive-international-payments-india", {
    fees: ["Bank/ACH/wire collections: up to 1.50%, capped at 60 USD, taxes included (separate FX conversion cost applies; card fees differ)."],
    limits: ["No standalone platform cap published; governed by the underlying payment rail, partner gateway and RBI/FEMA limits."],
    tax: ["Published bank/ACH/wire fee of up to 1.50% (max 60 USD) is stated as tax-inclusive."],
  }),
  salt: entry("Salt · International payments", "https://www.salt.pe/international-payments", {
    fees: ["Flat 1.75% fee (published as GST included), 0% FX markup advertised, zero subscription fee and free FIRA/FIRC within 24 hours."],
    limits: ["No fixed numeric transfer cap published; governed by entity type and RBI/FEMA inward remittance guidelines.", "No minimum transaction amount."],
    tax: ["Salt states GST is included in its flat 1.75% fee."],
  }),
  eximpe: entry("EximPe · Cross-border payments", "https://eximpe.com", {
    fees: ["Published pricing around 0.75% + 0.50 USD (varies by export/import volume), with transparent/near-market FX and automated e-FIRA."],
    limits: ["Governed by RBI PA-CB authorisation cap of ₹25 lakh per unit/transaction.", "No minimum transaction size."],
  }),
  "toucan-payments": entry("Toucan Payments · CrossStream", "https://toucanpay.in", {
    fees: ["CrossStream export collections: flat 24 USD up to 3,000 USD, flat 25 USD for 3,000–12,000 USD, and 0.25% above 12,000 USD with automated e-FIRA (international cards start at 2.99%)."],
    limits: ["Governed by RBI PA-CB and AD-I partner bank rules (₹25 lakh PA-CB ceiling for online rails)."],
  }),
  hiwipay: entry("HiWiPay · EXIM & student remittances", "https://hiwipay.com", {
    fees: ["Mid-market-linked FX rates; outward student fees displayed upfront (promotional ₹0–₹1,000); EXIM export collection fees quoted per account with automated FIRA/e-BRC."],
    limits: ["Outward student remittances are capped by RBI’s LRS limit of 250,000 USD per financial year."],
    tax: ["Statutory Indian LRS TCS applies on outward transfers above the exemption threshold."],
  }),
  hopremit: entry("HOPRemit · Outward LRS", "https://moneyhop.co", {
    fees: ["Near-zero FX markup (~0.25% cited) plus an upfront flat transfer fee (around ₹1,200 depending on corridor/partner)."],
    limits: ["Outward personal/student transfers from India follow the RBI LRS cap of 250,000 USD per financial year."],
    tax: ["Indian LRS TCS slabs apply based on transfer purpose and annual threshold."],
  }),
  bookmyforex: entry("BookMyForex · Money transfer", "https://www.bookmyforex.com/money-transfer/", {
    fees: ["Live interbank rate with online rate locking; published guide cites ~₹320 + GST bank transfer fee plus ₹1,000–₹1,500 Nostro charges depending on currency/bank."],
    limits: ["Outward wire transfers follow the RBI LRS cap of 250,000 USD per financial year.", "No minimum transfer amount."],
    tax: ["18% GST on bank fees, slab-based FX conversion GST, and statutory Indian LRS TCS above ₹10 lakh/FY."],
  }),
  copperx: entry("Copperx Payouts", "https://copperx.io", {
    fees: ["Stablecoin-to-fiat payouts around 0.50% (for 50,000 USD+/month volumes; custom tiers available); Indian FIRC available at 9 USD per certificate."],
    limits: ["No fixed stablecoin volume cap advertised; fiat off-ramp rails follow banking partner and local compliance limits."],
  }),
  transfi: entry("TransFi · Cross-border rails", "https://www.transfi.com", {
    fees: ["Checkout baseline 0.50%–1.00% and custom enterprise pricing; live FX returned via dashboard/API."],
    limits: ["Dynamic by KYC tier and rail; merchant bank settlement minimum threshold is 3,000 USD."],
    delivery: { label: "Minutes to 1–2 business days", detail: "TransFi settles local instant rails (UPI, PIX, SPEI, FPS) and stablecoins in minutes; standard bank settlements clear in 1–2 business days." },
  }),
  // --- UAE & GCC ---
  "careem-pay": entry("Careem Pay · Send money FAQs", "https://www.careem.com/en-AE/send-money-faqs/", {
    fees: ["First two UAE→India transfers free, then 5 AED below 1,000 AED; Careem Plus members get zero transfer fees and exclusive rates (final fee and FX shown in-app)."],
    limits: ["Minimum 5 AED from Careem Wallet; up to 25,000 AED/day (wallet) or up to 150,000 AED per transfer via card (450,000 AED/month cap; corridor caps vary)."],
  }),
  "al-ansari-exchange": entry("Al Ansari Exchange · Remittances", "https://alansariexchange.com/service/remittances/", {
    fees: ["Key Fact Statement lists 0 to 25.24 AED + 5% VAT for bank transfers to India, Pakistan, Sri Lanka, Bangladesh and Nepal; correspondent bank charges may apply on other corridors."],
    limits: ["Minimum 1 AED online; up to 150,000 AED per bank transfer depending on profile verification level, funding method and UAE AML source-of-funds documentation."],
    tax: ["5% UAE VAT applies on Al Ansari Exchange’s remittance service fee."],
  }),
  "lulu-exchange": entry("LuLu Exchange · UAE money transfer", "https://luluexchange.com/services/money-transfer/", {
    fees: ["2025 UAE Rate Board lists 19.50 AED and 26.50 AED (including 5% VAT) across India INR bank-transfer brackets; promotional zero-fee offers periodically apply."],
    limits: ["Minimum 1 AED online; up to 150,000 AED per transaction and up to 500,000 AED per month depending on KYC tier."],
    tax: ["Published 19.50 AED and 26.50 AED India bank-transfer brackets include 5% UAE VAT."],
  }),
  botim: entry("Botim Money · International transfers", "https://botim.me/international-transfer/", {
    fees: ["First eligible UAE→India transfer advertised at zero fee; subsequent transfers vary by amount, funding and payout method (typical range 4.99–15 AED) plus FX rate in-app."],
    limits: ["Transfer limits depend on KYC tier and corridor in-app; PayBy wallet balance caps around 20,000–25,000 AED.", "Minimum transfer varies by destination country and payout method."],
  }),
  "eand-money": entry("e& money · Send abroad", "https://www.eandmoney.com/en/send-abroad.html", {
    fees: ["Standard international transfer fee of 15 AED + 5% VAT (15.75 AED total) on public AED→INR examples; live FX and promotional waivers shown in-app."],
    limits: ["No minimum balance; max wallet balance 25,000 AED; single, daily and monthly international transfer limit 25,000 AED; max 5 transfers/day and 30 transfers/month."],
    tax: ["5% UAE VAT applies on the 15 AED transfer fee (15.75 AED total)."],
  }),
  globalwebpay: entry("GlobalWebPay · Fees and limits", "https://www.globalwebpay.com/faq", {
    reviewedAt: "2026-12-25",
    fees: ["The UK calculator shows the bank transfer fee and the exchange rate for the amount you send. Card costs can differ."],
    limits: ["Business Introductory allows £700 in total. Business Standard allows £75,000 a month and Business Premium £250,000 a month.",
      "For individuals the introductory limit is £600 in total. A standard account allows £10,000 a month."],
    paperwork: ["Send from your own UK business account. GlobalWebPay verifies the business before accepting a company payment."],
    extraSources: [src("GlobalWebPay · Business payments", "https://www.globalwebpay.com/international-business-payments")],
  }),
  wio: entry("Wio Business · Schedule of fees", "https://wio.io/file/business-fees.pdf", {
    reviewedAt: "2026-12-25",
    fees: ["Foreign-currency SWIFT transfers cost AED 52.50 on Essential or AED 26.25 on Grow. If you cover correspondent charges, add the charge for the currency you send. The Wise service has separate prices."],
    limits: [
      "The default Wio Business daily limit is AED 750,000. You can request a limit of up to AED 5,000,000. New beneficiaries may have a 12 or 24 hour wait.",
    ],
    delivery: { label: "1–3 business days", detail: "Foreign-currency SWIFT transfers usually take 1–3 business days and can take up to 5." },
    extraSources: [
      src("Wio Business · International payments", "https://desk.wio.io/support/solutions/articles/501000414615-wio-business-international-transfers-payments"),
      src("Wio Business · Limits", "https://desk.wio.io/support/solutions/articles/501000414617-wio-business-managing-transfers-beneficiaries-limits-payment-tracking-troubleshooting"),
    ],
  }),
  hubpay: entry("Hubpay · UAE business plans", "https://hubpay.io/pricing", {
    reviewedAt: "2026-12-25",
    fees: ["On Scale, international transfers cost AED 52.50 with shared charges or AED 65 when the sender pays all charges, before VAT. Starter does not include SWIFT."],
    tax: ["Hubpay adds 5% VAT to the listed prices. The sender-paid transfer costs AED 68.25 including VAT."],
  }),
  "stc-bank": entry("STC Bank · Western Union", "https://www.stcbank.com.sa/en/web/guest/international-transfer", {
    fees: ["Western Union transfers to Pakistan cost SAR 0 from SAR 375 and SAR 15 below it, before VAT. The Philippines fee is SAR 15 before VAT. Other destinations have their own fees. Check the payment rate in the app."],
    limits: ["International wallet transfers: up to 20,000 SAR per month on standard verified accounts."],
    tax: ["15% Saudi VAT applies on the base remittance transfer fee."],
  }),
  "ooredoo-money": entry("Ooredoo Money Qatar", "https://www.ooredoo.qa", {
    fees: ["International transfer fees start from 20 QAR depending on partner (MoneyGram, Western Union, Thunes, local exchanges) and corridor, plus partner FX rate."],
    limits: ["Full Wallet limits: 25,000 QAR daily transfer/payment, 100,000 QAR monthly transfer/deposit and 30,000 QAR max wallet balance."],
    extraSources: [src("Ooredoo Money Qatar · Transfer limits", "https://ooredoomoney.qa/")],
  }),
  "beyon-money": entry("Beyon Money Bahrain", "https://www.beyonmoney.com", {
    fees: ["Dynamic per-corridor fee and rate previewed in-app, plus optional weekly unlimited-transfer bundles for select corridors."],
    limits: ["Published limits: 2,000 BHD daily, 5,000 BHD monthly and up to 10 international transactions per month."],
    extraSources: [src("Beyon Money Bahrain · Transfer limits", "https://support.beyonmoney.com/support/solutions/articles/72000575479-what-are-the-maximum-remittance-limits-and-the-maximum-number-of-transactions-allowed-per-month-")],
  }),
  "al-mulla-exchange": entry("Al Mulla Exchange Kuwait", "https://www.almullaexchange.com", {
    fees: ["Corridor- and method-dependent flat fee (around 1.250 KWD standard bank transfer to India) plus offered exchange rate."],
    limits: ["First transfer to a newly added beneficiary is capped at 1,000 KWD; regular remittance ceilings follow Central Bank of Kuwait AML tiers."],
    extraSources: [src("Al Mulla Exchange Kuwait · Transfer limits", "https://www.almullaexchange.com/en/faqs/remittance")],
  }),
  "al-muzaini": entry("Al Muzaini Exchange Kuwait", "https://www.muzaini.com", {
    fees: ["Standard flat bank/cash remittance fee around 1.250 KWD depending on destination and rail, plus Al Muzaini's offered exchange rate."],
    limits: ["Central Bank of Kuwait cash cap is 3,000 KWD per transaction; amounts above 3,000 KWD require K-NET, local bank transfer or cheque."],
    extraSources: [src("Al Muzaini Exchange Kuwait · Transfer limits", "https://www.muzaini.com/FAQs.html")],
  }),
  walletii: entry("walletii by Ooredoo Oman", "https://www.walletii.om", {
    fees: ["Pakistan free via PRI Global at 78 OMR+; Group 2 (AE, SA, TR, EG, UK, etc.) 1.000 OMR + VAT; Group 3 (IN, BD, PH, LK, NP, ID, etc.) 2.000 OMR + VAT."],
    limits: ["Single and daily international remittance cap 1,000 OMR; monthly total outgoing cap 15,000 OMR; max wallet balance 1,000 OMR."],
    tax: ["5% Oman VAT applies on remittance transfer fees."],
    extraSources: [src("walletii by Ooredoo Oman · Transfer limits", "https://www.walletii.om/faq")],
  }),
  // --- South Asia & MENA Underdogs ---
  "elevate-pay": entry("Elevate Pay · Pricing", "https://www.elevatepay.co", {
    fees: ["Zero setup and monthly fee; free incoming US ACH from platforms; ~1.50 USD SEPA/PHP outbound fee plus competitive spot FX."],
    limits: ["SEPA outbound capped at 5,000 USD per transfer/day and 20,000 USD per month; local currency payout limits vary by country and KYC tier."],
    extraSources: [src("Elevate Pay · Transfer limits", "https://help.elevatepay.co/hc/en-us/categories/22312438105745-Transaction-Spending-limits")],
  }),
  nsave: entry("nSave · Pricing", "https://www.nsave.com", {
    fees: ["Personal Essential 0 USD/month with free incoming USD ACH, EUR SEPA and GBP FPS; Business accounts carry a 200 USD one-time compliance application fee."],
    limits: ["Limits are assigned dynamically in-app by plan tier, residence country and risk profile.", "Minimums vary by funding method, account tier, and risk profile."],
    extraSources: [src("nSave · Transfer limits", "https://www.nsave.com/terms/card-funding-terms-conditions")],
  }),
  "priyo-pay": entry("Priyo Pay · Fee schedule", "https://pay.priyo.com", {
    fees: ["0 USD/month; free incoming US ACH; 15 USD incoming domestic wire; 1.00% (min 0.99 USD) currency conversion to BDT/other currencies."],
    limits: ["USD-to-BDT withdrawals: up to 1,000 USD per transaction and 3,000 USD per day.", "Minimum withdrawal 1 USD."],
    tax: ["Priyo Pay notes Bangladesh freelancers withdrawing service earnings are not eligible for the 2.5% Wage Earner Remittance cash incentive."],
    extraSources: [src("Priyo Pay · Transfer limits", "https://help.priyo.com/en/category/withdraw-money-14o321b/")],
  }),
  cenoa: entry("Cenoa · Pricing", "https://www.cenoa.com", {
    fees: ["0 USD opening/monthly fee; blended receiving and conversion fees typically 0.50%–1.00% (~0.99% cited, with periodic zero-fee promos)."],
    limits: ["Minimum deposit 10 USD; incoming transfers up to 4,000 USD per transaction (up to 10,000 USD from matching-name accounts or verified contracts)."],
  }),
  uption: entry("UPTION · Fees", "https://www.uption.com.tr", {
    fees: ["Free account opening and European SEPA IBAN; 1 EUR SEPA transfer, 1 GBP UK transfer; 19.90 TRY/month inactivity fee only after 6 inactive months with positive balance."],
    limits: ["Verified accounts: up to 35,000 EUR per day and 350,000 EUR per month."],
    extraSources: [src("UPTION · Transfer limits", "https://www.uption.com.tr/hesap-turleri")],
  }),
  ruul: entry("Ruul · Pricing", "https://ruul.io", {
    fees: ["0 USD setup/monthly; 5.00% flat invoicing/payout commission (negotiable to 4.25%–4.50% around 25,000 USD/mo); optional +1.50% USDC payout or +3.50% Early Pay."],
    limits: ["Minimum invoice 100 USD / 100 EUR / 100 GBP; maximum payout limits scale by client payment method and compliance review."],
  }),
  clearshift: entry("Clearshift · Pricing", "https://www.clearshiftinc.com", {
    fees: ["0% FX markup using official Bank of Israel/BFIX or ECB benchmark rates; individual fee is 0.59% or 180 ILS (whichever is higher), VAT included."],
    limits: ["Individual transfers are restricted to same-owner bank accounts abroad; no low retail cap published."],
    tax: ["Individual 0.59% (min 180 ILS) fee is published as VAT-inclusive."],
    extraSources: [src("Clearshift · Transfer limits", "https://clearshiftinc.com/clearshift-fee-structure/")],
  }),
  "covercy-pay": entry("Covercy Pay · Pricing", "https://www.covercypay.com", {
    fees: ["Flat transfer fee (5 GBP, 9 EUR, 15 USD or 39 ILS) plus a 0.40%–1.00% FX markup locked for 60 seconds."],
    limits: ["Published minimums: 1,200 GBP, 1,400 EUR, 1,500 USD or 5,500 ILS per transfer; no upper transfer limit."],
    extraSources: [src("Covercy Pay · Transfer limits", "https://www.covercy.com/transfer-funds/")],
  }),
  // --- Europe, UK, CH, NA & Oceania ---
  "atlantic-money": entry("Atlantic Money · Fees & limits", "https://support.atlantic.money/en/support/solutions/articles/101000507032-what-are-the-fees-", {
    fees: ["Standard delivery costs GBP 3 or EUR 3. Outside market hours the last known rate costs 0.1% extra. You can wait for the next market rate instead. Express delivery has its own surcharge."],
    limits: [
      "No fixed minimum transfer amount (must cover the flat £3 / €3 fee); up to 1,000,000 GBP or 1,000,000 EUR per transfer (USD/PLN 1M, CAD 200k).",
      "Rolling KYC tier caps: Getting Started 850/30d & 2,500/180d; Plus 30,000/30d & 80,000/180d; Advanced custom up to 1M.",
    ],
  }),
  transfergo: entry("TransferGo · Pricing & limits", "https://www.transfergo.com/en/pricing", {
    fees: ["Bank transfers start from 0.20% (often zero on select corridors) plus a variable FX markup (~0.50%–1.50% depending on speed and route)."],
    limits: ["No minimum transfer amount; no maximum sending limit on bank transfers (subject to your bank); card payments cap at 10,000 GBP (or equivalent) per transaction."],
    extraSources: [src("TransferGo · Sending limits", "https://support.transfergo.com/hc/en-gb/articles/4410787383058-Sending-limits")],
  }),
  orbitremit: entry("OrbitRemit · Pricing", "https://support.orbitremit.com/hc/en-us/articles/360015525917-How-much-does-it-cost-to-make-a-transfer", {
    fees: ["First transfer typically fee-free; standard flat fee 0–4 AUD/NZD (0 fee on transfers of 10,000 AUD/NZD or more and on select APAC corridors) plus upfront locked FX rate with no weekend surcharge."],
    limits: ["No minimum transfer amount; no maximum OrbitRemit bank-transfer cap from Australia or New Zealand (amounts above 10,000 AUD/NZD require source-of-funds checks; wallet/cash-pickup caps apply)."],
  }),
  profee: entry("Profee · Pricing & tiers", "https://www.profee.com", {
    fees: ["0% transfer fee on first transfer; subsequent corridor fees vary with ~0.50% standard FX markup (EEA card top-ups from ~1.75% + fixed fee)."],
    limits: ["Account tiers: Basic 1,000 EUR total; Plus 30,000 EUR/year (ID + residency); Premium 100,000 EUR/year (source of wealth).", "Minimum transfer 10 EUR."],
    extraSources: [src("Profee · Transfer limits", "https://www.profee.com/send-money")],
  }),
  remitbee: entry("RemitBee · Fees & limits", "https://www.remitbee.com/our-fees", {
    fees: ["0 CAD fee on transfers of 500 CAD or more via EFT, Interac e-Transfer, Bill Pay or Balance (2.99 CAD below 500 CAD; debit card 2.99–8.99+ CAD), plus 0.30%–0.80% FX spread."],
    limits: [
      "Minimum transfer 10 CAD; personal daily / monthly caps: L1 1k/3k CAD, L2 3k/25k CAD, L3 9k/60k CAD, L4 20k/200k CAD.",
      "Business accounts: up to 250,000 CAD/day and 1,000,000 CAD/month.",
    ],
    extraSources: [src("RemitBee · Limits", "https://www.remitbee.com/help/the-limits-and-restrictions-when-sending-money-abroad")],
  }),
  "sling-money": entry("Morse (formerly Sling Money) · Help", "https://help.morsemoney.com", {
    fees: ["Free P2P and local add-money; 0.10% fee on incoming virtual-account bank deposits; 0% FX markup on Morse Visa debit card spend (emerging mobile-money rails up to 4%)."],
    limits: ["USD virtual-account deposits up to 100,000 USD per deposit; virtual card 2,000 USD/day for first 30 days then 5,000 USD/day.", "Minimums vary by currency and rail (2 USD, 0 EUR, 60 MXN, 15 BRL, 100 COP)."],
    extraSources: [src("Morse (formerly Sling Money) · Transfer limits", "https://support.morsemoney.com/en/articles/13762022-view-account-details-fees-and-limits")],
  }),
  sokin: entry("Sokin · Pricing", "https://sokin.com/pricing", {
    fees: ["0 GBP/month; Sokin Direct free; UK local 1 GBP, SEPA Instant 1 EUR, CA 2 CAD, AU 2 AUD, SWIFT up to 10 units; FX markup from 0.30% major / 0.80% minor."],
    limits: ["No hard public transfer cap (assigned post-KYB); bulk payment uploads support up to 5,000 rows per batch."],
  }),
  verto: entry("Verto · Pricing", "https://www.verto.co/pricing", {
    fees: ["0 USD/month; 0 USD local-rail payouts; wholesale/near-mid-market FX via marketplace or 24-hour rate lock."],
    limits: ["No preset system transfer cap (tailored per business KYB profile); corporate card programs scale up to 500,000 USD/month.", "Minimum transfer and withdrawal limits vary by currency, jurisdiction, and payment rail."],
    extraSources: [src("Verto · Transfer limits", "https://verto.co/about-us/legal/terms-of-service/")],
  }),
  currencyfair: entry("CurrencyFair · Transfer fees", "https://www.currencyfair.com/overseas-money-transfers", {
    fees: ["EUR 3 or the equivalent in the payout currency after exchange. The rate includes a variable margin."],
    limits: ["Check the deposit minimum and transfer limit for the currency pair before sending."],
    extraSources: [src("CurrencyFair · Supplier payments", "https://www.currencyfair.com/business/pay-international-suppliers")],
  }),
  "b-sharpe": entry("b-sharpe · Fees", "https://www.b-sharpe.com/en/compare-b-sharpe-fees/", {
    fees: ["0 CHF/month and no separate transfer fee; FX spread starts from 0.12% integrated into the exchange rate."],
    limits: ["No minimum and no structural maximum transfer limit (large transfers may require AML source-of-funds checks)."],
  }),
  alpian: entry("Alpian · Pricing", "https://www.alpian.com", {
    fees: ["0 CHF base account; 0.20% weekday FX fee (0.50% weekend) across CHF, EUR, USD and GBP, with free EUR SEPA transfers."],
    limits: ["No minimum balance on base account; transfer limits configurable in-app per client profile."],
  }),
  venn: entry("Venn · Pricing", "https://www.venn.ca/pricing", {
    fees: ["Essentials charges 0.45% for FX, CAD 2 per EFT, ACH, Faster Payments or SEPA transfer and CAD 10 per wire. Plus and Pro waive these local fees and charge 0.35% or 0.25% for FX and CAD 8 or CAD 6 per wire."],
    extraSources: [src("Venn · Transfer fees", "https://help.venn.ca/en/articles/10529777-are-there-fees-or-charges-for-sending-funds")],
    limits: ["Minimums vary by rail; daily and monthly business transfer limits depend on KYB verification tier and account profile."],
  }),
  loop: entry("Loop Financial · Pricing", "https://support.bankonloop.com/collection/plans-and-pricing", {
    fees: ["Plans: Basic 0 CAD/mo, Plus 79 CAD/mo, Power 299 CAD/mo; FX markup 0.10%–0.50% over interbank (0% when spending from matched currency balance)."],
    limits: ["No maximum cap on incoming receivables; outgoing limits scale with verification and corporate profile.", "No minimum transfer, deposit, or balance amount."],
    extraSources: [src("Loop Financial · Transfer limits", "https://support.bankonloop.com/en/articles/12636154-how-to-upgrade-to-a-cad-business-operating-account")],
  }),
  "knightsbridge-fx": entry("Knightsbridge FX", "https://www.knightsbridgefx.com", {
    fees: ["0 CAD transfer and wire fees; cost is built into a tight CAD↔USD FX spread."],
    limits: ["2,000 CAD minimum per exchange; up to 40,000,000 CAD/year."],
  }),
  "flash-payments": entry("Flash Payments", "https://www.flash-payments.com", {
    fees: ["0 AUD transaction fee; cost is built into an upfront FX margin shown before confirmation."],
    limits: ["No preset minimum or maximum transfer caps."],
  }),
  bcremit: entry("BCRemit", "https://www.bcremit.com", {
    fees: ["First transfer typically free; standard bank/e-wallet fee around 2.99 GBP/USD and cash pickup around 3.99 GBP/USD, plus offered PHP exchange rate."],
    limits: ["No fixed GBP sending maximum; Enhanced Due Diligence (source-of-funds proof) applies on cumulative transfers above ~9,000 USD equivalent.", "Minimums vary by country and corridor (some destination countries impose minimum thresholds)."],
    extraSources: [src("BCRemit · Transfer limits", "https://bcremit.com/terms-and-condition")],
  }),
  // --- APAC ---
  currenxie: entry("Currenxie · Pricing", "https://www.currenxie.com/en/pricing", {
    fees: ["0 USD/month; 8 USD one-time virtual account setup; incoming local 0.75 USD, outgoing local 3 USD, SWIFT 8 USD; FX from 0.10% (USD/HKD), 0.35% major and 0.50% INR/PHP/IDR/THB/VND."],
    limits: ["No hard transaction caps on incoming or outgoing business transfers (subject to compliance monitoring)."],
    extraSources: [src("Currenxie · Transfer limits", "https://currenxie.com/pricing")],
  }),
  statrys: entry("Statrys · Pricing", "https://statrys.com/pricing", {
    fees: ["0 monthly fee (HK accounts incur 88 HKD/month inactivity fee if under 5 qualifying outgoing payments); FX from 0.10% major currencies / 0.15% Asian currencies; SWIFT ~85 HKD / 20 SGD."],
    limits: ["No minimum initial deposit and no hard maximum transaction cap (large trades may require invoices/shipping docs)."],
  }),
  worldfirst: entry("WorldFirst · Pricing", "https://www.worldfirst.com/uk/pricing/", {
    fees: ["Free account opening, maintenance and marketplace receiving; FX markup capped at 0.50% on major pairs (0.30% intro promo); outbound fees vary by rail (~0.27–23 GBP)."],
    limits: ["No low fixed public transaction cap; high-volume B2B limits scale with business turnover and verification.", "Minimum transaction 1 GBP."],
    extraSources: [src("WorldFirst · Transfer limits", "https://www.worldfirst.com/uk/help-support/faqs/")],
  }),
  tazapay: entry("Tazapay · Transaction fees", "https://support.tazapay.com/transaction-fees", {
    fees: ["Local outbound payouts 2–5 USD; SWIFT outbound 5–35 USD; settlements 5 USD (<1,000 USD) or 0 USD (1,000 USD+); India FIRC ~4 USD; negotiated corridor FX spread."],
    limits: ["No global daily limit imposed by Tazapay; per-transaction caps depend on corridor, payment method and merchant tier.", "Minimum payout 100 USD (per-transaction collection limits vary by corridor and payment method)."],
    extraSources: [src("Tazapay · Transfer limits", "https://support.tazapay.com/when-is-the-money-released-to-the-seller")],
  }),
  straitsx: entry("StraitsX · Fee schedule", "https://support.straitsx.com/support/solutions/articles/157000365665-straitsx-personal-account-transaction-fee-schedule", {
    fees: ["Free SGD FAST and USD bank deposits/minting; XSGD withdrawal free (personal) or 1 SGD (business); personal USD bank withdrawal 40 USD."],
    limits: ["Minimum 10 SGD (XSGD) or 10 USD (XUSD); maximums follow your Singapore bank’s FAST limit and verification tier."],
    delivery: { label: "Minutes (FAST / on-chain) to 1–3 business days (USD wire)", detail: "StraitsX settles SGD FAST bank transfers and on-chain XSGD/XUSD mints within minutes; international USD wires clear in 1–3 business days." },
  }),
  aspire: entry("Aspire · Pricing", "https://aspireapp.com", {
    fees: ["Basic 0 SGD/month (FX from ~0.46%); Premium 15 SGD/month includes 0% FX on the first 13,000 SGD/month and 5 free international transfers/month."],
    limits: ["Local FAST/GIRO/ACH/SEPA transfers follow account & rail limits (Singapore FAST up to 200,000 SGD per transaction); custom multi-approver daily limits configurable per user.", "No minimum transfer limit on local FAST transfers (IDR accounts require 10,000 IDR minimum balance)."],
    extraSources: [src("Aspire · Transfer limits", "https://aspireapp.com/en-sg/blog/fast-transfers-in-singapore-for-seamless-fund-transfers")],
  }),
  "coins-ph": entry("Coins.ph · Fees", "https://coins.ph", {
    fees: ["Coins Pro trading fees 0.05%–0.15% (periodic 0% USDT/USDC–PHP promos); PESONet bank payouts 0 PHP (personal) / 5 PHP (business); InstaPay 5–10 PHP."],
    limits: ["Minimum withdrawal 100 PHP; Level 2 verified cash-out caps up to 500,000 PHP/day via InstaPay/PESONet (up to 1,000,000 PHP/day on enhanced KYC)."],
    delivery: { label: "Instant (InstaPay) to 1 business day (PESONet)", detail: "Coins.ph InstaPay transfers arrive instantly 24/7; PESONet bank payouts clear same or next banking day." },
  }),
  flip: entry("Flip Globe", "https://flip.id", {
    fees: ["Powered by Wise Platform: real mid-market exchange rate with zero hidden FX markup; upfront transfer fees start from 20,000 IDR (first transfer often free)."],
    limits: ["Daily outbound cap up to 500,000,000 IDR (personal) and 10,000,000,000 IDR (Flip for Business).", "Minimum domestic transfer 10,000 IDR (Flip Globe international minimums vary by destination country)."],
    extraSources: [src("Flip Globe · Transfer limits", "https://help.flip.id/article/7305-jumlah-minimal-dan-maksimal-transfer-flip-for-business")],
  }),
  topremit: entry("Topremit", "https://topremit.com", {
    fees: ["Bank Indonesia licensed flat-fee transfers starting around 75,000 IDR on common international corridors, plus live rate shown upfront."],
    limits: ["Up to 250,000,000 IDR per recipient bank transfer and 500,000,000–1,000,000,000 IDR per month by verification tier.", "Minimum transfer varies by destination country and channel."],
    extraSources: [src("Topremit · Transfer limits", "https://help.topremit.com/en/category/send-money-payment-1cr8byp/")],
  }),
  "sunway-money": entry("Sunway Money", "https://sunwaymoney.com", {
    fees: ["Flat 8 MYR standard remittance fee across 60+ countries (promotional 1 MYR fees on qualifying JPY/THB bands), plus live exchange rate."],
    limits: ["Personal accounts: up to 50,000 MYR per day; business accounts up to 5,000,000 MYR per day.", "No fixed minimum for standard transfers (3,000 MYR minimum for special daily promotional rates; destination banks may vary)."],
    extraSources: [src("Sunway Money · Transfer limits", "https://sunwaymoney.com/faq")],
  }),
  pandaremit: entry("PandaRemit", "https://www.pandaremit.com", {
    fees: ["Corridor flat fees (e.g. ~5.99 AUD from Australia, ~9.99 SGD from Singapore; first transfer often fee-free) plus exchange rate shown upfront."],
    limits: ["Per-transfer limits: US 100 USD minimum up to 2,999 USD maximum; Europe 10 EUR minimum up to 3,000 EUR / 3,000 GBP; Australia 100 AUD to 4,999 AUD; Canada 100 CAD to 2,990 CAD; Singapore 100 SGD to 6,000 SGD (higher via Large Transfers with income proof)."],
  }),
  sentbe: entry("SentBe", "https://www.sentbe.com", {
    fees: ["Base South Korea outbound transfer fee around 5,000 KRW plus corridor FX spread shown before sending."],
    limits: ["South Korea statutory small-sum overseas remittance caps: 5,000 USD per transfer, 50,000 USD/year for foreign residents and 100,000 USD/year for Korean nationals.", "Minimum transfer 1,000 KRW (excluding fees)."],
    extraSources: [src("SentBe · Transfer limits", "https://help.sentbe.com/en/support/solutions/articles/67000749009-what-are-the-transfer-limits-")],
  }),
  wirebarley: entry("WireBarley", "https://www.wirebarley.com", {
    fees: ["Corridor- and method-dependent flat fees (US Business 0 USD at 5,000 USD+ / 4.99 USD below 5,000 USD; KR SWIFT 15,000 KRW below 5M KRW) plus offered FX rate."],
    limits: ["Per-transfer limits: Australia 100 AUD minimum up to 500,000 AUD maximum; South Korea 100,000 KRW to 1,000,000,000 KRW; Hong Kong 1,000 HKD to 1,000,000 HKD; Canada up to 15,000 CAD/day and 30,000 CAD/month."],
  }),
  deemoney: entry("DeeMoney Thailand", "https://www.deemoney.com", {
    fees: ["Personal outbound flat fee 125 THB + 7% VAT (133.75 THB; up to 150 THB on select routes); DeeBusiness 449 THB + 7% VAT."],
    limits: ["Personal outbound transfers: 1,000 THB minimum up to 500,000 THB per transaction and 800,000 THB per day."],
    tax: ["7% Thailand VAT applies on DeeMoney’s transfer fee."],
  }),
  // --- Africa ---
  nala: entry("NALA · US Terms", "https://www.nala.com/terms-of-service-usa", {
    fees: ["Corridor-dependent upfront fee (often zero above threshold promos such as >20 GBP in the UK) plus FX margin displayed before confirming."],
    limits: ["Up to 5,000 USD / 5,000 GBP / 5,000 EUR daily send limit (regional rolling caps e.g. 15,000 EUR/30d in EU, 200,000 GBP/year in UK); exact limits shown in-app.", "Minimum send 1 USD / 1 GBP / 1 EUR (small-transfer fee applies after 3 free/month below 40 USD / 30 GBP / 30 EUR)."],
    extraSources: [src("NALA · Transfer limits", "https://help.nala.money/en/articles/12459594-why-is-there-a-fee-when-sending-small-transfers")],
  }),
  flutterwave: entry("Flutterwave · Transfers & payouts pricing", "https://flutterwave.com/ng/support/pricing/pricing-for-transfers-and-payouts", {
    fees: ["Business local payouts follow country-specific rail tariffs (e.g. Ghana bank 10 GHS, mobile money 1.50%); Send App consumer transfers show corridor flat/promo fees plus FX margin upfront."],
    limits: ["Send App verified tiers reach up to 20,000 USD upper cap (subject to local wallet caps); Business API limits depend on merchant KYB tier.", "Minimums vary by corridor, currency, and payout rail (e.g., 100 NGN, 30 KES, 10 USD bulk payout; dynamic on Send App)."],
    extraSources: [src("Flutterwave · Transfer limits", "https://flutterwave.com/za/support/payments/flutterwave-limits")],
  }),
  singx: entry("SingX · Personal & business international transfers", "https://www.singx.co/", {
    fees: [
      "SingX publishes live interbank-linked exchange rates with a transparent upfront transfer fee (e.g. SGD 0–4 or AUD 0–4.50 depending on corridor and amount).",
      "Supports both Personal and SingX Business transfers from Singapore, Australia and Hong Kong to 40+ destination currencies.",
    ],
    limits: ["Per-transaction and annual limits depend on sender country (MAS, AUSTRAC, HK Customs) and verification tier.", "Minimum transfer varies by sending market, currency, and destination country on the quote calculator."],
    paperwork: ["Downloadable payment confirmation and remittance advice available for business and personal transfers."],
    extraSources: [src("SingX · Transfer limits", "https://www.singx.co/terms-of-use")],
  }),
  "yellow-card": entry("Yellow Card · B2B API", "https://help.yellowcard.io/articles/8999093541-api-documentation", {
    fees: ["B2B only (retail app shut down Dec 31, 2025). Zero API setup fee; per-corridor collection, payout and stablecoin/FX pricing is custom-quoted via API."],
    limits: ["Minimums and maximums vary by African local rail and corporate KYB verification tier."],
  }),
  raenest: entry("Raenest · Fees & limits", "https://help.raenest.com", {
    fees: ["USD ACH deposits 2 USD (<500 USD) / 4 USD (500 USD+); USD Wire 12 USD; USDT/USDC 1 USD (2 USD TRON); EUR/GBP 0.80% (min 3, max 10); conversion ~0.70% capped at 2.70 USD; local NGN payout free."],
    limits: ["Daily inflow / outflow caps by KYC tier: L1 10k/1.6k USD, L2 10k/2.8k, L3 10k/4k, L4 10k/8k, L5 20k/16k, L6 50k/40k USD; card spend up to 20,000 USD/day and 60,000 USD/month."],
    extraSources: [src("Raenest · Transfer limits", "https://help.raenest.com/en/articles/9229531-our-supported-payout-countries-currency-and-fees")],
  }),
  grey: entry("Grey · Fees & limits", "https://support.grey.co", {
    fees: ["0 USD monthly fee. Personal deposits: USD ACH/FedNow, EUR SEPA and GBP FPS 0.80% (min 2, max 10); USD Wire 20 USD; USDC BEP-20/Solana free. Business ACH 2 USD flat, Wire 15 USD."],
    limits: ["Personal limits are tiered in-app by country and KYC level; Grey Business supports up to 100,000 USD/transfer, 100,000 USD/day and 1,000,000 USD/month.", "Minimum withdrawal varies by currency and rail (10 USD ACH/FedNow, 50 USD Wire, 20 GBP, 1,000 NGN)."],
    extraSources: [src("Grey · Transfer limits", "https://support.grey.co/en/articles/10130381-withdrawal-limit-for-usd-payout")],
  }),
  cleva: entry("Cleva · Pricing", "https://www.getcleva.com/pricing", {
    fees: ["0 USD monthly fee, 0 USD Upwork deposits and 0% FX conversion markup; USD ACH/FedNow 0.80% (min 2 USD, max 5 USD); Wire 10 USD; USDT/USDC 2 USD; GBP/EUR 0.80% (min 2, max 10)."],
    limits: [
      "Individual outbound cap: 3,000 USD per transfer; Tier 1 5k/day & 12k/month, Tier 2 8k/day & 20k/month, Tier 3 10k/day & 50k/month (Kenya is explicitly excluded).",
    ],
    extraSources: [src("Cleva · Transfer limits", "https://help.getcleva.com/en/articles/10088988-transfer-limits-and-account-tiers")],
  }),
  afriex: entry("Afriex · Pricing", "https://www.afriex.com", {
    fees: ["Many standard transfers carry zero fee; a 1 USD flat fee applies on UK/EU-originated transfers and select US debit-card funding, plus live market FX rate."],
    limits: ["Standard verified personal daily limit is typically around 3,000 USD (higher limits available on request).", "Minimums vary by country, payment method, and verification level."],
    extraSources: [src("Afriex · Transfer limits", "https://afriex.freshdesk.com/support/solutions/articles/69000843769-send-")],
  }),
  eversend: entry("Eversend · Pricing", "https://eversend.co/pricing", {
    fees: ["FX conversion margin starts from 0.90%; outbound USD/EUR/GBP bank transfers 0.49% + flat (0.49 USD ACH, 0.99 EUR/GBP, 10 USD wire); local African payouts carry small flat rail fees."],
    limits: ["Virtual bank accounts carry a 50,000 USD / 50,000 EUR monthly transaction limit (higher via compliance review); virtual cards cap at 2,500 USD per transaction.", "Minimums vary by country and payment method (virtual card initial load 1 USD)."],
    extraSources: [src("Eversend · Transfer limits", "https://help.eversend.co/en/articles/4416650-what-s-the-limit-on-money-i-can-add-or-send")],
  }),
  shyft: entry("Shyft · Fees", "https://www.shyft.co.za/fees", {
    fees: ["0 ZAR monthly fee (open to clients of any South African bank); outward SWIFT 14 USD / 10 GBP / 12 EUR / 18 AUD (lower to Standard Bank offshore); FX spread ~0.50%–0.60%."],
    limits: ["No minimum forex purchase or transfer amount; per-transfer outward SWIFT caps 75,000 USD, 55,000 GBP, 60,000 EUR or 90,000 AUD; annual SARB limits 2,000,000 ZAR Single Discretionary Allowance (SDA) or up to 10,000,000 ZAR Foreign Investment Allowance (FIA) with SARS clearance."],
    extraSources: [src("Shyft · Transfer limits", "https://www.shyft.co.za/en-ZA/your-2026-sda-clocks-off-on-31-december")],
  }),
  futureforex: entry("Future Forex · FAQs", "https://futureforex.co.za/faqs", {
    fees: ["Transparent volume-tiered FX spread disclosed upfront (typically 30%–50% below traditional SA banks), with free SARS AIT tax clearance handling included."],
    limits: ["Minimum transfer typically 100,000 ZAR; South African personal allowances up to 2,000,000 ZAR/year (SARB SDA) plus 10,000,000 ZAR/year (FIA with SARS clearance), totaling 12,000,000 ZAR/year (higher with SARB approval)."],
    extraSources: [src("Future Forex · Transfer limits", "https://futureforex.co.za/news-and-resources/forex/news/sending-money-abroad-from-south-africa-allowances-aits-and-sarb-regulations")],
  }),
  "mama-money": entry("Mama Money · FAQ & limits", "https://www.mamamoney.co.za/blog-posts/mama-money-limits-how-much-you-can-send", {
    fees: ["International transfer fees up to 5% or less (as low as 1% on select corridors) plus live exchange rate shown before sending."],
    limits: ["Standard: 25,000 ZAR/day and 25,000 ZAR/month. Upgraded SA ID: 50,000 ZAR/day and 100,000 ZAR/month. Upgraded non-SA ID: 25,000 ZAR/day and up to 75% of verified monthly income.", "No minimum transfer amount for standard money transfers (100 ZAR minimum for stablecoin buys)."],
    extraSources: [src("Mama Money · Transfer limits", "https://www.mamamoney.co.za/blog/wire-transfer-vs-bank-transfer-whats-the-difference")],
  }),
  // --- LatAm ---
  global66: entry("Global66", "https://www.global66.com/enviar-dinero/MX/US/", {
    fees: ["0 monthly fee and free Global66-to-Global66 P2P; international transfers combine a volume-tiered FX spread and corridor fee shown upfront; Smart Card non-held FX ~2%."],
    limits: ["Up to 500,000 USD equivalent per transfer in Chile, Colombia, Peru and Mexico (~30,000 USD in Argentina); volumes over 20,000 USD trigger Source of Funds review.", "Minimum transfer 20 USD (or origin-currency equivalent)."],
    extraSources: [src("Global66 · Transfer limits", "https://ayuda.global66.com/docs/transferencias/limites-permitidos/")],
  }),
  arq: entry("ARQ · Costs & fees", "https://www.arqfinance.com/en-MX/help/articles/arq-costs-and-fees-mexico", {
    fees: ["Free local rails (SPEI, Pix, CO/AR bank transfers); standard US ACH route 3 USDc, EUR SEPA route 3 EURc, US Wire ~10 USD (waived on qualifying paid plans), plus in-app USDc/local FX rate."],
    limits: ["Limits are assigned dynamically in-app by country, verification level and risk profile.", "Minimums vary by rail (no minimum P2P; 1 USD ACH/Wire, 1 EUR SEPA, 0.01 BRL Pix, 50 MXN SPEI, 5 USDC crypto)."],
    extraSources: [src("ARQ · Transfer limits", "https://www.arqfinance.com/en-AR/help/articles/how-to-send-a-bank-transfer")],
  }),
  "felix-pago": entry("Félix Pago", "https://www.felixpago.com", {
    fees: ["First transfer typically 0 USD promo; standard bank-deposit fee typically 2.99 USD flat plus exchange-rate markup shown in WhatsApp before confirmation."],
    limits: ["Mandatory photo ID verification at 3,000 USD or more; federal CTR reporting at 10,000 USD/day; bill payments capped around 200 USD per bill.", "Minimum transfer 1 USD (20 USD for in-store barcode cash deposits)."],
    extraSources: [src("Félix Pago · Transfer limits", "https://www.felixpago.com/ayuda/cual-es-el-monto-minimo-de-envio")],
  }),
  bitso: entry("Bitso · Fees", "https://bitso.com/fees", {
    fees: ["Volume-tiered maker/taker exchange fees; MXN SPEI deposits and withdrawals are free; crypto withdrawal fees depend on blockchain network; Bitso Business FX uses custom terms."],
    limits: ["Monthly fiat and crypto deposit/withdrawal limits depend on country (MX, AR, CO) and KYC tier (Levels 1–3) shown in-app.", "Minimums vary by currency and rail (3 USD USD withdrawals, 10,000 COP deposits; no fixed minimum on internal Bitso Transfers)."],
    extraSources: [src("Bitso · Transfer limits", "https://support.bitso.com/hc/en-us/articles/33725509351316-Frequently-asked-questions-about-your-USD-account-on-Bitso")],
  }),
  blindpay: entry("BlindPay · Pricing & limits", "https://blindpay.com/pricing", {
    fees: ["Monthly platform subscription plans plus per-transaction rail fees and FX spread locked for 5 minutes via live API quotes."],
    limits: ["Default per-tier caps: KYC Standard 10,000 USD/tx; KYC Enhanced 50,000 USD/tx & 500,000 USD/month; KYB Standard 30,000 USD/tx (higher with documentation).", "Minimums vary by rail (0.10 USD USD/BRL, 1 USD MXN/COP/ARS, 40 EUR SEPA, 50 GBP Faster Payments, 100 USD SWIFT)."],
    delivery: { label: "Minutes (PIX/SPEI/stablecoins) to 1–2 business days (ACH/wire)", detail: "BlindPay settles PIX, SPEI and on-chain legs in minutes; US ACH, wire and SEPA bank payouts clear in 1–2 business days." },
    extraSources: [src("BlindPay · Compliance & limits", "https://docs.blindpay.com/docs/compliance-faq-kyc-kyb-limits-and-rfis")],
  }),
  "mural-pay": entry("Mural Pay · Payout fees", "https://developers.muralpay.com/docs/get-payout-fees", {
    fees: ["Quote-driven via payout simulation API (~0.40% baseline configurable exchange fee plus custom partner/rail payout fees)."],
    limits: ["Custom-assigned per organization during sales-gated KYB onboarding."],
    delivery: { label: "Minutes to 1–2 business days", detail: "Mural Pay settles stablecoin-to-local-rail payouts (PIX, SPEI, PSE, SEPA, ACH) within minutes to 1–2 business days." },
  }),
  dlocal: entry("dLocal Go · Costs", "https://helpcenter.dlocalgo.com/en/articles/7229153-what-costs-do-i-have", {
    fees: ["0 USD setup/monthly on dLocal Go; per-country merchant processing fees vary by local rail; settlement withdrawal 0 USD at 10 USD+ (1 USD below 10 USD). Enterprise payouts are custom."],
    limits: ["Governed by local central bank and payment-method caps (Pix, SPEI, PSE, OXXO, Rapipago) plus compliance checks.", "Minimums vary by rail and product (no minimum withdrawal on dLocal Go; local-rail minimums such as 1 BRL, 1 MXN, 1 INR, 51 NGN on enterprise dLocal)."],
    extraSources: [src("dLocal Go · Transfer limits", "https://helpcenter.dlocalgo.com/en/articles/7846598-is-there-any-cost-to-withdraw-the-money-from-my-sales")],
  }),
  higlobe: entry("Higlobe · Pricing", "https://www.higlobe.com/pricing", {
    fees: ["0 USD account, incoming ACH and local bank withdrawal fees (incoming US Wire 20 USD). Published FX spread: 0.00% MX (SPEI) and AR, 0.20% BR (Pix), 0.60% PH."],
    limits: ["No monthly volume cap on incoming business payments or local withdrawals; single withdrawal cap is 25,000 USD (15,000 USD in PH; >10,000 USD may hold up to 24h).", "No minimum withdrawal amount."],
    extraSources: [src("Higlobe · Transfer limits", "https://higlobe.com/withdraw")],
  }),
  grabrfi: entry("GrabrFi · Full schedule of fees", "https://helpcenter.grabrfi.com/en/support/solutions/articles/103000216668-full-schedule-of-fees", {
    fees: ["0 USD monthly, incoming ACH/RTP/FedNow and incoming USDC/USDT; US Wire 15 USD in / 0.50% (15–30 USD) out; SWIFT 20 USD; local currency bank withdrawals ~2–5 USD."],
    limits: ["Local currency withdrawals: 5,000 USD/tx & daily, 20,000 USD/month, 180,000 USD/year; local top-ups 2,000 USD/day, 15,000 USD/month; card up to 5,000 USD/day.", "No minimum on global receiving transfers (local-currency top-up and withdrawal minimums vary by rail)."],
    extraSources: [src("GrabrFi · Limits", "https://helpcenter.grabrfi.com/en/support/solutions/folders/103000078170")],
  }),
  husky: entry("Husky · Prices", "https://help.husky.io/hc/en-us/articles/360053702513-What-are-the-prices-at-Husky", {
    fees: ["Receive-and-convert SWIFT/Wire into BRL at commercial exchange rate: flat 10 USD up to 1,000 USD, or up to 1.00% above 1,000 USD (0 monthly fee)."],
    limits: ["Baseline initial limits expand via in-app request with service contracts or trade confirmations (commonly above 100,000 BRL/year).", "No minimum transfer amount (payments below 1,000 USD incur a flat 10 USD fee)."],
    tax: ["0% Brazilian IOF applies to eligible PJ service exports; statutory IOF applies to personal/same-holder inflows."],
    extraSources: [src("Husky · Transfer limits", "https://husky.io/")],
  }),
  "remessa-online": entry("Remessa Online · Costs & rates", "https://ajuda.remessaonline.com.br/hc/pt-br/articles/360019629454-Entenda-os-custos-e-taxas-da-sua-transfer%C3%AAncia-internacional-com-a-Remessa-Online", {
    fees: ["Commercial exchange rate plus regressive spread: personal (PF) typically 0.70%–1.20%, business (PJ) 0.50%–1.55%; external bank tariff waived for PJ transfers of 15,000 BRL or more."],
    limits: ["PF Simple registration sets rolling caps (commonly up to 180k BRL/day & 360k BRL/year); PF Complete expands with IRPF tax return; PJ limits match company revenue.", "No minimum international transfer amount."],
    tax: ["Statutory Brazilian IOF applies by nature (0% for export of services; 0.38%–1.10% on other categories); full VET shown before confirmation."],
    extraSources: [src("Remessa Online · Transfer limits", "https://www.remessaonline.com.br/blog/levar-dinheiro-para-o-exterior/")],
  }),
  techfx: entry("TechFX · Rates", "https://www.techfx.com.br/taxas-de-cambio-para-receber-do-exterior/", {
    fees: ["Flat 0.50% spread over commercial USD/EUR exchange rate for Brazilian PJ service exporters, with no fixed wire fees."],
    limits: ["Flexible PJ export limits matched to documented international service contracts and revenue."],
    tax: ["0% Brazilian IOF for qualifying PJ export-of-services inflows."],
    extraSources: [src("TechFX · Transfer limits", "https://www.techfx.com.br/termos-de-uso")],
  }),
  takenos: entry("Takenos · Fees", "https://help.takenos.com/es/articles/8904589-cuanto-cuesta-usar-takenos", {
    fees: ["0 USD incoming US ACH, EU SEPA, crypto and local Pix; US Wire 25 USD, SWIFT 35 USD; local ARS bank withdrawal 0%, USDT withdrawal 1%, USD bank withdrawal 3%."],
    limits: ["Default receiving cap 10,000 USD/month across currencies (expandable in-app with proof of funds); TakeCard spend up to 20,000 USD/week.", "Minimum withdrawal 1 USD (USDT, SEPA, local payouts); SWIFT deposits 100 USD."],
    extraSources: [src("Takenos · Transfer limits", "https://help.takenos.com/en/articles/9714067-como-puedo-enviar-usdt-desde-takenos-a-mi-billetera-cripto")],
  }),
  wallbit: entry("Wallbit · Fees & commissions", "https://www.wallbit.io/pricing", {
    fees: ["0 USD deposits (USD, EUR, USDC/USDT, SWIFT); outgoing ACH 1% (min 5 USD), Wire 1% (min 25 USD), SEPA 0.50% (min 10 USD), USDC 1% (min 10 USD); 2 USD/month inactivity fee after 3 inactive months if balance <500 USD."],
    limits: ["Classic tier starts conservatively (~500 USD/day, 1,000 USD/month) and expands with Pro/Max plans or income verification.", "Minimum withdrawal 10 USD (crypto and SEPA Instant) or 2 USD (local currency)."],
    extraSources: [src("Wallbit · Transfer limits", "https://help.wallbit.io/en/articles/9089359-accepted-sources-for-deposits-and-withdrawals")],
  }),
  "vita-wallet": entry("Vita Wallet · Fees", "https://vitawallet.io/blog/finanzas/conoce-mas-sobre-las-comisiones-en-vita/", {
    fees: ["0% Vita-to-Vita P2P; international bank transfers 0.40%–4.00% reflected in the quote; local bank withdrawals ~1%."],
    limits: ["Default personal monthly outbound/withdrawal cap: 5,000 USD/month in CL, CO, MX and PE, or 2,500 USD/month in Argentina (expandable with source-of-funds documents).", "Minimums vary by corridor and network (1 USD swap, 1 EUR / 1 CLP top-up)."],
    extraSources: [src("Vita Wallet · Transfer limits", "https://vitawallet.io/limites-y-comisiones")],
  }),
  belo: entry("Belo · Help", "https://help.belo.app/", {
    fees: ["0 monthly fee and free $belotag P2P; direct Payoneer→Belo USDC transfer carries a 4.00% flat fee; crypto withdrawals pay dynamic network gas."],
    limits: ["Payoneer→Belo capped at 5,000 USD/day and 20,000 USD/month (max 5/day, 30/month); standard crypto swaps/withdrawals up to 5,000 USDT/day and 100,000 USDT/month.", "Minimum withdrawal 5 USD (Payoneer to belo), 5 BRL (Pix), or 1 ARS (ARS deposit); crypto varies by network."],
    extraSources: [src("Belo · Transfer limits", "https://help.belo.app/es/articles/7545909-como-retirar-saldo-de-payoneer-con-belo")],
  }),
  // --- Indian Banks ---
  "hdfc-bank": entry("HDFC Bank · RemitNow & Foreign Remittances", "https://www.hdfc.bank.in", {
    fees: ["RemitNow outward LRS: ₹500 + GST (up to 500 USD) or ₹1,000 + GST (above 500 USD), plus SWIFT charges and card/FX conversion GST; retail inward remittances carry Nil base fee (FX GST applies)."],
    limits: ["RemitNow online outward transfers: 100 USD minimum up to 25,000 USD/day; overall personal outward remittances capped at RBI’s LRS ceiling of 250,000 USD per financial year."],
    tax: ["18% GST on bank transfer fees, slab-based GST on currency conversion, and statutory Indian LRS TCS on outward transfers above the annual exemption threshold."],
    delivery: { label: "Same working day (before 2:00 PM IST)", detail: "HDFC Bank says RemitNow outward transfers submitted before 2:00 PM IST are processed the same working day; requests after 2:00 PM IST process on the next working day." },
    paperwork: ["FEMA / LRS declaration, PAN and purpose-specific proof for outward transfers; e-FIRA / FIRC available on request for inward export receipts."],
  }),
  "icici-bank": entry("ICICI Bank · Money2India & Money2World", "https://www.icici.bank.in", {
    fees: ["Money2India US→India: 0 USD fee at 1,000 USD+ (4 USD below 1,000 USD) plus FX spread. Money2World outward LRS: ₹1,000 + GST + FX conversion GST + applicable TCS."],
    limits: ["No minimum on inward remittances (no RBI upper cap on inward credits); outward LRS capped at 250,000 USD per financial year (online Money2World up to 100,000 USD/tx; NRO repatriation up to 1,000,000 USD/FY)."],
    tax: ["18% GST on transfer fees, slab-based FX GST, and statutory Indian LRS TCS on outward remittances."],
    delivery: { label: "Hours to 2 working days", detail: "ICICI Bank says Money2India inward transfers arrive in hours to 2 business days depending on rail, and Money2World outward wires settle in 1–2 working days." },
    paperwork: ["Form A2 / LRS declaration and PAN for outward transfers; inward commercial export receipts support FIRC issuance via ICICI branch/trade desk."],
  }),
  "state-bank-of-india": entry("State Bank of India · FxOut & Foreign Remittances", "https://sbi.co.in", {
    fees: ["Outward FxOut / SWIFT wire: ~₹250–₹500 + GST plus SWIFT correspondent charges; inward personal remittance handling around ₹50–₹100 + GST plus FX margin."],
    limits: ["No minimum on inward remittances (no RBI upper cap on inward credits); RBI LRS cap of 250,000 USD per financial year at branches; online YONO / Internet Banking outward transfers cap at 40,000 USD per transaction and per day."],
    tax: ["18% GST on bank charges, slab-based FX conversion GST, and statutory Indian LRS TCS on outward transfers."],
    delivery: { label: "1–2 business days (inward)", detail: "SBI says inward foreign remittances typically credit within 1–2 business days once SWIFT funds and purpose details clear." },
    paperwork: ["Form A2 and PAN required for outward LRS remittances; branch/trade desk issues FIRC for inward export remittances."],
  }),
  "idfc-first-bank": entry("IDFC FIRST Bank · Pay Abroad & Inward Remittance", "https://www.idfcfirst.bank.in", {
    fees: ["Online Pay Abroad outward transfers and inward SWIFT credits carry Nil IDFC FIRST Bank base transfer fee (FX markup, slab GST, LRS TCS and intermediary SWIFT deductions still apply)."],
    limits: ["No minimum on inward remittances (no RBI upper cap on inward credits); outward personal remittances follow RBI’s LRS cap of 250,000 USD per financial year."],
    tax: ["Slab-based FX conversion GST and statutory Indian LRS TCS apply on outward transfers."],
    delivery: { label: "1–3 working days", detail: "IDFC FIRST Bank says Pay Abroad outward international wire transfers typically settle in 1–3 working days." },
    paperwork: ["Digital Form A2 and PAN for outward transfers; inward disposal instructions and purpose code required to credit inward SWIFT receipts."],
  }),
  "canara-bank": entry("Canara Bank · Foreign Exchange & Remittances", "https://www.canarabank.bank.in", {
    fees: ["Inward remittances: Nil (personal) or ₹300 (corporate); outward SWIFT wire: ~₹1,000 (personal) or ₹2,000 (corporate) plus ₹500 SWIFT charge, FX margin, GST and TCS."],
    limits: ["No minimum on inward remittances (no RBI upper cap on inward credits); outward personal remittances follow RBI’s LRS cap of 250,000 USD per financial year."],
    tax: ["18% GST on service/SWIFT charges, slab-based FX GST, and statutory Indian LRS TCS on outward transfers."],
    paperwork: ["Form A2 / FEMA declaration and PAN for outward transfers; purpose proof for commercial inward receipts."],
  }),
  // --- Core On/Off-Ramps, Stablecoin & B2B Payment Infrastructure ---
  transak: entry("Transak · Pricing & Limits", "https://transak.com", {
    fees: ["0%–2.5% spread plus payment-method processing fee and blockchain gas fee displayed before confirmation."],
    limits: ["Tiered limits: Lite KYC 10–200 USD, Standard KYC up to 20,000–25,000 USD, Enhanced KYC 75,000 USD+."],
    delivery: { label: "Minutes to 1–2 business days", detail: "Transak says card and instant-bank crypto orders settle in minutes, while standard bank transfers settle in 1–2 business days." },
  }),
  moonpay: entry("MoonPay · Fees & Delivery", "https://www.moonpay.com", {
    fees: ["Dynamic processing fee by card/bank rail plus blockchain network gas fee shown upfront before purchase."],
    limits: ["Dynamic per-user limits by KYC tier and jurisdiction (e.g. Maine capped at 2,999 USD).", "Minimum purchase 20 EUR (or equivalent; varies slightly with network fees)."],
    delivery: { label: "Minutes to 5 business days", detail: "MoonPay says card orders arrive in minutes, UK Faster Payments / Brazil Pix within 1 business day, SEPA in 1–3 business days and US ACH in 4–5 business days." },
    extraSources: [src("MoonPay · Transfer limits", "https://support.moonpay.com/en/articles/380500-how-do-i-buy-cryptocurrency-with-moonpay")],
  }),
  "ramp-network": entry("Ramp Network · Fees & Limits", "https://rampnetwork.com", {
    fees: ["On-ramp: up to 3.9% by card or up to 1.4% by bank transfer. Off-ramp: ~4.5% card, ~2% US bank/SEPA and ~1% select local rails."],
    limits: ["Dynamic regional limits; US compliance thresholds require proof of address above 5,000 USD, source of wealth above 10,000 USD and source of funds above 20,000 USD.", "Minimums vary by asset, payment method, and location (from 10 EUR on supported assets)."],
    delivery: { label: "2–5 minutes to 3 business days", detail: "Ramp Network says card and instant bank transfers settle in 2–5 minutes, while standard bank settlements take up to 3 business days." },
    extraSources: [src("Ramp Network · Transfer limits", "https://support.rampnetwork.com/en/articles/892116-understand-verification-requirements-and-transaction-limits")],
  }),
  banxa: entry("Banxa · Fiat-to-Crypto Ramp", "https://banxa.com", {
    fees: ["Bank transfers start around 1%+ with higher processing fees for credit/debit cards, shown upfront in the quote."],
    limits: ["Dynamic transaction and cumulative caps based on KYC tier and payment rail.", "Minimum order 10 USD / 10 EUR / 10 GBP (20 AUD / 20 CAD; varies by rail and partner)."],
    delivery: { label: "Minutes to 3 business days", detail: "Banxa says instant payment methods settle in minutes, whereas standard bank transfers take 1–3 business days." },
    extraSources: [src("Banxa · Transfer limits", "https://support.banxa.com/en/support/solutions/articles/44002625875-transaction-limits-for-individuals")],
  }),
  mercuryo: entry("Mercuryo · Fees & Limits", "https://mercuryo.io", {
    fees: ["Buy fee up to 5.5% (minimum 1 EUR), sell fee up to 3.95% (minimum 3 EUR); optional Fast Track adds 2%."],
    limits: ["Fast Track no-KYC cap 700 EUR (unavailable in the US); verified accounts up to 2,000 EUR via Apple/Google Pay and 15,000 EUR via bank card.", "Minimum buy/sell 25 EUR (or fiat equivalent; varies with network/volatility)."],
    delivery: { label: "Minutes to 60 minutes", detail: "Mercuryo says verified card and wallet conversions typically settle within minutes and up to 60 minutes." },
    extraSources: [src("Mercuryo · Transfer limits", "https://help.mercuryo.io/hc/en-gb/articles/14495520616093-What-is-the-minimum-amount-I-can-buy-or-sell-with-Mercuryo")],
  }),
  "alchemy-pay": entry("Alchemy Pay · On/Off-Ramp", "https://alchemypay.org", {
    fees: ["Dynamic processing fee by payment method plus blockchain network gas fee shown in the checkout widget."],
    limits: ["Daily and monthly caps scale with personal KYC or corporate KYB tier.", "Minimum order 15 USD standard (from 1 USD on SUI/BEP20 micropayments)."],
    delivery: { label: "Within 1 business day", detail: "Alchemy Pay says card and local-wallet transactions typically complete within minutes and standard bank rails within 1 business day." },
    extraSources: [src("Alchemy Pay · Transfer limits", "https://support.alchemypay.org/hc/en-us/articles/23558646220187-Is-there-any-amount-limit-for-purchases-of-crypto-currency")],
  }),
  guardarian: entry("Guardarian · Pricing", "https://guardarian.com", {
    fees: ["Upfront service fee, FX rate and blockchain network fee quoted with no hidden charges."],
    limits: ["Tiered limits from low-KYC starter thresholds up to higher verified bank-transfer volumes.", "Minimum transaction 15 EUR (buy, sell, and swap)."],
    delivery: { label: "Within 20 minutes", detail: "Guardarian says standard crypto purchases and off-ramp conversions typically complete within 20 minutes." },
    extraSources: [src("Guardarian · Transfer limits", "https://guardarian.freshdesk.com/support/solutions/articles/80001151818-what-are-guardarian-transaction-limits-")],
  }),
  stripe: entry("Stripe · Pricing & Payouts", "https://stripe.com", {
    fees: ["US standard online card pricing: 2.9% + 0.30 USD (international cards add 1.5% and currency conversion adds 1%); custom volume rates available."],
    limits: ["Minimum charge 0.50 USD / 0.50 GBP / ₹1; no fixed global maximum (UK API charge limit up to 999,999.99 GBP; India export PA-CB cap ₹25 lakh/tx; reserve and risk limits underwritten per merchant)."],
    delivery: { label: "T+2 business days (US standard)", detail: "Stripe says standard US payouts settle on a 2-business-day rolling schedule (first payout carries a 7–14 day risk hold)." },
  }),
  coinbase: entry("Coinbase · Fees & Limits", "https://www.coinbase.com", {
    fees: ["Simple trades carry a variable fee plus spread; Coinbase Advanced starts at 0.40% maker / 0.60% taker (volume-tiered downward); USDC conversions carry reduced/zero fees on select pairs."],
    limits: ["Minimum fiat withdrawal 1 USD / 1 EUR / 1 GBP / 10 CAD; dynamic deposit, trade and withdrawal caps based on account verification level, payment rail and history."],
    delivery: { label: "Instant (debit) to 1–3 business days", detail: "Coinbase says debit card purchases and instant cashouts settle immediately, while ACH and SEPA bank transfers settle in 1–3 business days." },
  }),
  bridge: entry("Bridge · Stablecoin APIs", "https://www.bridge.xyz", {
    fees: ["Fiat-to-fiat orchestration up to 1% FX plus network gas (enterprise volume pricing available)."],
    limits: ["US database-only KYC cap: 10,000 USD/tx and 100,000 USD lifetime; third-party virtual accounts 4,000 USD/tx; Same-Day ACH up to 1,000,000 USD; SEPA Instant up to 1,000,000 EUR.", "Minimums vary by currency and rail (1 USD ACH/stablecoins, 1 EUR SEPA, 10 BRL Pix)."],
    delivery: { label: "20 seconds to 1–2 banking days", detail: "Bridge says on-chain stablecoin legs settle in ~20 seconds and fiat legs settle same-day to 1–2 banking days depending on rail." },
    extraSources: [src("Bridge · Transfer limits", "https://apidocs.bridge.xyz/platform/orchestration/fees-and-mins/mins")],
  }),
  nium: entry("Nium · Global Payouts", "https://www.nium.com", {
    fees: ["Custom enterprise B2B corridor payout fees and FX spreads negotiated per contract."],
    limits: ["Dynamic wallet, virtual-card and payout limits configured per KYB entity and local rail.", "Minimums vary by corridor and payout rail (1 SGD FAST, 1 INR IMPS, 0.01 AUD BPAY, 0.01 PHP local)."],
    delivery: { label: "Real-time to local banking hours", detail: "Nium says payouts settle in real time across 100+ real-time markets and within standard local clearing hours elsewhere." },
    extraSources: [src("Nium · Transfer limits", "https://preview.docs.nium.com/docs/payouts/transfer-money/payout-validation-schema")],
  }),
  thunes: entry("Thunes · Direct Global Network", "https://www.thunes.com", {
    fees: ["Custom corridor B2B pricing and locked FX quotes delivered via Thunes API."],
    limits: ["Dynamic per-corridor and per-receiving-partner transaction limits.", "Minimum transaction amount varies by corridor and receiving payer."],
    delivery: { label: "Real-time / near-instant", detail: "Thunes says payouts across its 140+ country Direct Global Network settle in real time or near-instant." },
    extraSources: [src("Thunes · Transfer limits", "https://docs.thunes.com/money-transfer/v2/")],
  }),
  rapyd: entry("Rapyd · Global Fintech Platform", "https://www.rapyd.net", {
    fees: ["Interchange++ acquiring plus negotiated markup, payout rail fee and FX spread."],
    limits: ["Risk-based underwritten merchant limits; minimum settlement payout balance is 100 USD."],
    delivery: { label: "2–10 business days", detail: "Rapyd says standard merchant bank settlements typically clear in 2–10 business days depending on country and risk tier." },
  }),
  bvnk: entry("BVNK · Stablecoin & Fiat Rails", "https://bvnk.com", {
    fees: ["Typically ~0.5%–1.0% processing plus FX spread and blockchain network fee (custom enterprise tiers)."],
    limits: ["No fixed API minimum/maximum; OTC desk trades start at 100,000 USD minimum."],
    delivery: { label: "Instant / T+0 to 1–3 business days", detail: "BVNK says stablecoin and local instant rails settle immediately (T+0), while international wires settle in 1–3 business days." },
  }),
  conduit: entry("Conduit · B2B FX & Stablecoins", "https://www.conduit.financial", {
    fees: ["Volume-based wholesale FX (around 10 bps on select ramps; 35 USD fixed fee on transfers under 10,000 USD)."],
    limits: ["Standard minimum 10,000 USD per transfer; transfers above 100,000 USD trigger enhanced compliance review."],
    delivery: { label: "2–8 hours (T+1 after hours)", detail: "Conduit says business cross-border transfers typically settle in 2–8 hours during banking hours, or T+1 after cut-off." },
  }),
  currencycloud: entry("Currencycloud · Wholesale B2B FX", "https://www.currencycloud.com", {
    fees: ["Negotiated wholesale B2B FX spreads and per-rail local/SWIFT payout fees."],
    limits: ["Default 500,000 GBP spot/forward limit per trade (expandable by credit/compliance approval).", "Minimum default trade 1 GBP (or equivalent)."],
    delivery: { label: "Corridor-dependent (Local vs. SWIFT)", detail: "Currencycloud says local rail payouts settle same-day to next business day, while SWIFT wires settle in 1–3 business days." },
    extraSources: [src("Currencycloud · Transfer limits", "https://support.currencycloud.com/hc/en-gb/articles/12826604968092-How-to-Request-a-Limit-Increase")],
  }),
  "checkout-com": entry("Checkout.com · Enterprise Payments", "https://www.checkout.com", {
    fees: ["Custom enterprise Interchange++ acquiring and push-to-card payout pricing."],
    limits: ["Underwritten per enterprise merchant agreement.", "Minimum transaction and payout amounts vary by payment method and rail (custom settlement balance minimum optional)."],
    delivery: { label: "30 min–48h (card) / T+3 (acquiring)", detail: "Checkout.com says card payouts settle in 30 minutes to 48 hours and standard acquiring settlements clear around T+3 business days." },
    extraSources: [src("Checkout.com · Transfer limits", "https://www.checkout.com/docs/payments/request-payouts/bank-payouts/bank-account-field-formatting")],
  }),
  paxos: entry("Paxos · Regulated Settlement", "https://www.paxos.com", {
    fees: ["Custom institutional mint, burn and custody pricing."],
    limits: ["Dynamic limits based on institutional KYC/KYB onboarding tier.", "Minimum fiat purchase/redemption tied to bank wire fee; crypto withdrawals enforce asset-specific minimums (e.g. 0.03 PAXG purchase)."],
    delivery: { label: "Instant (internal ledger)", detail: "Paxos says internal ledger and stablecoin mint/burn settlements execute instantly 24/7; external bank wires follow banking hours." },
    extraSources: [src("Paxos · Transfer limits", "https://www.paxos.com/terms-and-conditions/stablecoin-terms-conditions")],
  }),
  "mastercard-move": entry("Mastercard Move", "https://www.mastercard.com", {
    fees: ["Network-level negotiated institutional fees passed through participating financial institutions."],
    limits: ["Minimums vary by participating institution; standard network guideline cap up to 50,000 USD per transaction depending on region and rail."],
    delivery: { label: "Near real-time (seconds)", detail: "Mastercard Move says eligible card and account payouts deliver in near real-time (seconds to minutes)." },
  }),
  "visa-direct": entry("Visa Direct", "https://www.visa.com", {
    fees: ["Visa scheme/interchange fee plus participating acquirer or fintech markup."],
    limits: ["Minimum 1 USD equivalent; standard US P2P cap 2,500 USD per transaction (up to 10,000 USD+ for approved business disbursement programs)."],
    delivery: { label: "Within 30 minutes (Fast Funds)", detail: "Visa Direct says Fast Funds-enabled card payouts make funds available within 30 minutes; non-Fast Funds cards settle in 1–2 business days." },
  }),
  ripple: entry("Ripple Payments", "https://ripple.com", {
    fees: ["Custom enterprise software and liquidity contract pricing."],
    limits: ["Minimums and maximums depend on connected liquidity partners and local payout rails (such as BI-FAST or PromptPay)."],
    delivery: { label: "3–5 seconds (XRPL) / Same-day fiat", detail: "Ripple says XRPL ledger settlement takes 3–5 seconds and fiat last-mile payouts settle same-day to next business day." },
  }),
  dtcpay: entry("dtcpay · Fiat & Stablecoin Accounts", "https://dtcpay.com", {
    fees: ["0% card FX fee when settling via stablecoins; SGD virtual-account fee waived at 100,000 SGD+ monthly volume (otherwise 100 SGD)."],
    limits: ["Monthly volume tiers assigned per KYC/KYB verification level.", "Minimum Stored Fiat Value purchase 50 SGD (or USD equivalent)."],
    delivery: { label: "Near-instant (deposits & swaps)", detail: "dtcpay says supported stablecoin swaps and local SGD deposits settle near-instantly." },
    extraSources: [src("dtcpay · Transfer limits", "https://dtcpay.com/terms-of-business")],
  }),
  "fomo-pay": entry("FOMO Pay · B2B Treasury", "https://www.fomopay.com", {
    fees: ["Custom B2B digital payment and FX settlement pricing."],
    limits: ["Minimums vary by rail (stablecoins from 0.50 USD); corporate volume limits governed by MAS MPI license tiers and KYB profile."],
    delivery: { label: "24/7 USD Book Transfers", detail: "FOMO Pay supports 24/7 USD internal book transfers; external local and SWIFT wires follow correspondent banking hours." },
  }),
  "triple-a": entry("Triple-A · Crypto-to-Fiat", "https://triple-a.io", {
    fees: ["Custom merchant settlement fee with locked exchange rates and zero chargeback risk."],
    limits: ["Minimum fiat bank withdrawal is 3,000 USD."],
    delivery: { label: "Same-day or next business day", detail: "Triple-A says merchant fiat bank settlements typically clear same-day or on the next business day." },
    extraSources: [src("Triple-A · Transfer limits", "https://support.triple-a.io/knowledge/i-have-successful-payments-in-my-account-how-can-i-withdraw-the-funds")],
  }),
  clickpesa: entry("ClickPesa · East Africa B2B", "https://clickpesa.com", {
    fees: ["Free signup and 0 monthly fee; channel-specific local mobile-money, ACH and RTGS payout fees."],
    limits: ["Pre-KYC cap 100,000 TZS; verified ACH 2,500–20,000,000 TZS; verified RTGS 11,900–1,000,000,000 TZS."],
    delivery: { label: "Same day to 1 working day", detail: "ClickPesa says local mobile-money and RTGS payouts settle same day and ACH payouts within 1 working day." },
  }),
  fonbnk: entry("Fonbnk · Emerging Market Rails", "https://fonbnk.com", {
    fees: ["Quote-driven API processing fee plus local mobile-money/bank rail fee and network gas."],
    limits: ["Minimum order amount varies by corridor and channel (~1 USD equivalent); maximum order limits scale by corridor and KYC tier via /api/v2/order-limits (verified corridors typically ~500 USD/order, higher with Advanced KYC; 1 USD unverified lifetime allowance, 2 USD in Côte d’Ivoire)."],
    delivery: { label: "Near-real-time (crypto leg)", detail: "Fonbnk says verified mobile-money and stablecoin legs typically settle in near-real-time." },
    extraSources: [src("Fonbnk · Transfer limits", "https://docs.fonbnk.com/server-to-server/api-endpoints/get-order-limits")],
  }),
  koywe: entry("Koywe · LatAm FX & Stablecoins", "https://www.koywe.com", {
    fees: ["Mid-market-linked FX for LatAm fiat↔stablecoin rails with zero SWIFT fees."],
    limits: ["Unverified cap 300 USD; verified accounts have no preset upper cap.", "Minimum payout varies by corridor and currency (e.g. 1 ARS in Argentina, 1 PEN in Peru, 1 USD equivalent in Bolivia)."],
    delivery: { label: "Instant to 2 hours", detail: "Koywe says Pix and SPEI transfers settle instantly and other LatAm bank payouts settle within 2 hours." },
    extraSources: [src("Koywe · Transfer limits", "https://docs.koywe.com/en/paying-providers")],
  }),
  onafriq: entry("Onafriq · Pan-African Network", "https://onafriq.com", {
    fees: ["Custom B2B hub pricing negotiated per corridor and partner."],
    limits: ["Minimums vary by mobile-money partner (around 0.50 USD equiv.); maximums governed by local central-bank and telco KYC tiers."],
    delivery: { label: "Real-time / near-real-time", detail: "Onafriq connects African mobile-money wallets and banks for real-time or near-real-time disbursements." },
  }),
  openpayd: entry("OpenPayd · Embedded Finance", "https://www.openpayd.com", {
    fees: ["Bespoke B2B pricing for virtual IBANs, FX and global payout rails."],
    limits: ["Minimums configured per client onboarding; rail caps follow SEPA Instant up to 100,000 EUR and UK Faster Payments up to 1,000,000 GBP per transfer."],
    delivery: { label: "Seconds to 5 business days", detail: "OpenPayd says UK FPS, SEPA Instant and Brazil Pix settle in seconds, while international SWIFT wires take 1–5 business days." },
  }),
  "banking-circle": entry("Banking Circle · Institutional Clearing", "https://www.bankingcircle.com", {
    fees: ["Custom institutional Master Services Agreement (~20 EUR OUR cross-border benchmark; 35 EUR / 30 GBP / 40 USD investigation queries)."],
    limits: ["Minimums vary by institutional agreement; local instant schemes follow rail caps (SEPA Instant up to 100,000 EUR) with high-value RTGS/SWIFT clearing tailored per client."],
    delivery: { label: "Under 10 seconds (SEPA Instant)", detail: "Banking Circle says SEPA Instant and internal clearing settle in under 10 seconds; SWIFT follows standard banking cut-offs." },
  }),
  unlimit: entry("Unlimit · Global Acquiring & Payouts", "https://www.unlimit.com", {
    fees: ["Custom acquiring and payout tariffs (select EU business accounts publish 9.50 EUR/month maintenance)."],
    limits: ["Minimums vary by acquiring rail; India cross-border PA-CB capped at ₹25 lakh per transaction, with corporate SWIFT/SEPA limits tailored per merchant."],
    delivery: { label: "1–3 business days", detail: "Unlimit says standard business settlements and international payouts typically clear in 1–3 business days." },
  }),
  "zero-hash": entry("Zero Hash · Stablecoin Infrastructure", "https://zerohash.com", {
    fees: ["Configurable RFQ bps spread plus network gas; USDC burn 5 bps (USDC mint, USDT, PYUSD and DAI mint/burn 0 bps)."],
    limits: ["Deposits above 500,000 USD trigger relationship-manager review.", "Default minimum deposit 1 USD (configurable per platform; crypto withdrawals enforce network minimums)."],
    delivery: { label: "Instant (stablecoins) / T+1 (fiat)", detail: "Zero Hash says on-chain stablecoin settlement is instant and fiat bank settlement clears T+1 by 12:00 PM EST." },
    extraSources: [src("Zero Hash · Transfer limits", "https://docs.zerohash.com/docs/fund-overview")],
  }),
  "1money": entry("1Money · Enterprise Stablecoin Rails", "https://www.1money.com", {
    fees: ["0 USD platform, setup and gas fee; fiat ramps 0–15 bps, stablecoin swaps from 10 bps, US ACH 0.55 USD, SWIFT 10–25 USD."],
    limits: ["No minimum balance required; enterprise limits configured per KYB onboarding."],
    delivery: { label: "24/7/365 real-time", detail: "1Money operates 24/7/365 real-time stablecoin settlement with same-day to next-day local bank payouts." },
  }),
  sphere: entry("Sphere · Stablecoin Treasury", "https://spherepay.co", {
    fees: ["Usage-based or enterprise API pricing for fiat↔USDC/USDT/EURC rails."],
    limits: ["Corridor limits depend on rail and tier (e.g. MXN SPEI→USD supports 50 USD to 1,000,000 USD per transaction).", "Minimum transfer varies by currency corridor and rail (e.g. 50 USD for MXN SPEI, 1 BRL for BRL PIX)."],
    delivery: { label: "Under 30 minutes", detail: "Sphere says automated fiat-to-stablecoin and cross-border payouts typically settle in under 30 minutes." },
    extraSources: [src("Sphere · Transfer limits", "https://docs.spherepay.co/changelog")],
  }),
  brale: entry("Brale · Stablecoin Issuance & Treasury", "https://brale.xyz", {
    fees: ["0 USD/month platform fee (custom stablecoin issuance 1,000 USD/month); 0 bps USD ACH/Wire mint and burn."],
    limits: ["Entry limits start around 50,000 USD per transaction (expandable with institutional review).", "No minimum issuance, mint, or redemption amount."],
    delivery: { label: "24/7 real-time (Instant Treasury)", detail: "Brale Instant Treasury supports 24/7 real-time stablecoin minting/redemption; external bank wires follow Fedwire/ACH schedules." },
    extraSources: [src("Brale · Transfer limits", "https://brale.xyz/issuance")],
  }),
  // --- Established FX Brokers & Remitters ---
  "currencies-direct": entry("Currencies Direct · Transfers & Limits", "https://www.currenciesdirect.com", {
    fees: ["0 GBP transfer fee on standard personal transfers (revenue via FX spread; specialist business services like Batchpay may carry agreed fees)."],
    limits: ["Online transfers 10 GBP minimum to 500,000 GBP maximum; larger transfers arranged by phone with no strict platform cap."],
    delivery: { label: "Seconds to 3 working days", detail: "Currencies Direct says GBP and major European transfers can arrive same-day/hours, most major corridors within 24–48 hours, and up to 3 working days overall." },
  }),
  torfx: entry("TorFX · Transfers & Limits", "https://www.torfx.com", {
    fees: ["No upfront transfer fees or commissions on standard personal or regular overseas transfers (revenue via FX margin; SWIFT intermediary fees may apply)."],
    limits: ["Online minimum 100 GBP (Regular Overseas Payments 500–10,000 GBP/month); no maximum transfer limit (large transfers booked by phone)."],
    delivery: { label: "Same day to 2 working days", detail: "TorFX says most major-currency transfers arrive the same working day, and other currencies typically settle in 1–2 working days." },
  }),
  moneycorp: entry("Moneycorp · International Payments", "https://www.moneycorp.com", {
    fees: ["0 GBP online transfer fee on international payments accounts (revenue via FX spread; phone or regular payment plans may vary)."],
    limits: ["Online minimum 50 GBP / 50 USD / 50 EUR; no fixed maximum cap published (transfers of 10,000 GBP+ require source-of-funds checks)."],
    delivery: { label: "Same day to 2 working days", detail: "Moneycorp says local UK Faster Payments/SEPA can clear same day, major corridors in 1–2 working days and SWIFT in 1–5 business days." },
  }),
  transfermate: entry("TransferMate · Global Payments", "https://www.transfermate.com", {
    fees: ["0 USD fee for registered businesses on transfers above 5,000; individuals typically pay 10 EUR (or equivalent) plus FX margin."],
    limits: ["Standard minimum 1,000 EUR (or 1,000 USD / 1,000 GBP equivalent); no hard maximum transfer limit (compliance review on large wires)."],
    delivery: { label: "1–5 business days", detail: "TransferMate says local inbound clearing takes 24–48 hours followed by same-day to 1–2 business days payout (3–5 business days for APMs)." },
  }),
  "equals-money": entry("Equals Money · Business Accounts", "https://equalsmoney.com", {
    fees: ["Tiered business plans with volume-based FX pricing; 0% card spend fee in 21 supported currencies (1.5% out-of-currency), 10 GBP+VAT physical card, 1.50 GBP ATM."],
    limits: ["Supports bulk uploads up to 10,000 payments per batch and customizable account/card limits by corporate tier."],
    delivery: { label: "Same day to 3 working days", detail: "Equals Money aims for same-day processing once funds arrive, delivering same-day to 3 working days via FPS, SEPA or SWIFT." },
    extraSources: [src("Equals Money · Transfer limits", "https://www.equalsmoney.com/terms-and-conditions")],
  }),
  caxton: entry("Caxton · International Transfers", "https://www.caxton.io", {
    fees: ["Fee-free or low-cost international transfers priced via FX spread (0% spend fee on loaded card currencies; intermediary SWIFT fees may apply)."],
    limits: ["Online transfers 100 GBP to 100,000 GBP (larger by phone); personal travel card 10,000–12,000 GBP single load and 50,000 GBP/year cap."],
    delivery: { label: "2–3 working days", detail: "Caxton says standard international bank transfers settle in 2–3 working days; card loads arrive within minutes." },
  }),
  fairfx: entry("FairFX · Multi-Currency Accounts", "https://www.fairfx.com", {
    fees: ["0 GBP monthly fee, first card free, 0% spend fee in loaded currencies (2.25% on unsupported currencies), 1 GBP ATM withdrawal, 5 GBP refund fee."],
    limits: ["Custom daily, weekly, monthly and per-transaction limits configurable in-app."],
    delivery: { label: "Same to next working day", detail: "FairFX says international bank transfers across 140+ currencies support same-day and next-working-day delivery." },
  }),
  dahabshiil: entry("Dahabshiil · Money Transfers", "https://www.dahabshiil.com", {
    fees: ["Corridor-, amount- and payout-method-dependent fee shown upfront before confirming (introductory zero-fee promos frequently available)."],
    limits: ["Online daily sending limits typically run up to 950–7,500 USD equivalent depending on origin country and verification tier."],
    delivery: { label: "Immediate (cash) to 3 business days", detail: "Dahabshiil says over-the-counter cash pickups are usually immediate while mobile-wallet and bank payouts take up to 3 business days." },
    extraSources: [src("Dahabshiil · Transfer limits", "https://www.dahabshiil.com/us/terms-and-conditions/")],
  }),
  pangea: entry("Pangea Money Transfer", "https://pangeamoneytransfer.com", {
    fees: ["Fixed low corridor transfer fee displayed upfront plus FX margin (credit card funding carries extra fees; first transfer often fee-free)."],
    limits: ["Tiered limits: L1 1k/day (2k/30d, 12k/180d USD); L2 3k/day (10k/30d, 36k/180d USD); L3 6k/day (30k/30d, 60k/180d USD).", "Minimum transfer 20 USD."],
    delivery: { label: "Minutes (card) to 3–4 business days (bank)", detail: "Pangea says card-funded cash pickups, wallets and debit deposits arrive in minutes; bank-funded transfers take 3–4 business days." },
    tax: [US_REMITTANCE_TAX],
    extraSources: [src("Pangea Money Transfer · Transfer limits", "https://www.pangeamoneytransfer.com/legal/terms")],
  }),
  "boss-money": entry("BOSS Money · Transfers", "https://www.bossrevolution.com/en-us/services/money-transfer", {
    fees: ["Corridor- and payment-method-dependent fee shown upfront in-app (new users often receive 0 USD fee on initial transfers; debit/ACH cheaper than credit card)."],
    limits: ["10 USD minimum to 5,000 USD maximum per transaction (lower caps may apply by country or cash pickup partner)."],
    delivery: { label: "Minutes to 1 business day", detail: "BOSS Money says most transfers arrive within minutes to 1 business day depending on payout rail and compliance checks." },
    tax: [US_REMITTANCE_TAX],
  }),
  talkremit: entry("TalkRemit · Transfers", "https://www.talkremit.com", {
    fees: ["Corridor-, amount- and payment-method-dependent fee and FX rate shown upfront via Quick Quote."],
    limits: ["Dynamic limits by destination country, payment rail and payout method (source-of-funds unlocks higher caps)."],
    delivery: { label: "Instant (5 min) to 3 business days", detail: "TalkRemit says mobile wallets and cash pickups arrive instantly (up to 5 minutes) and bank deposits arrive instant to 3 business days." },
    extraSources: [src("TalkRemit · Transfer limits", "https://help.talkremit.com/support/solutions/articles/80001199807-what-is-the-maximum-i-can-remit-in-one-transfer-")],
  }),
  "kabayan-remit": entry("Kabayan Remit · Philippines Transfers", "https://www.kabayanremit.com", {
    fees: ["Flat transfer fees starting from 2.99 GBP (UK), 2.99 USD (US) or 3.99 CAD (Canada) plus upfront PHP exchange rate."],
    limits: ["Single-transfer max: UK 5,000 GBP, Canada 3,000 CAD (e-Transfer), US 300 USD starter (scales with verification)."],
    delivery: { label: "Within 1 hour to 2 banking days", detail: "Kabayan Remit says transfers up to 50,000 PHP (and major wallets/cash pickup) arrive within 1 hour; transfers over 50,000 PHP take 1–2 banking days." },
    extraSources: [src("Kabayan Remit · Transfer limits", "https://kabayanremit.com/help-center/how-much-money-can-i-send/")],
  }),
  "opal-transfer": entry("Opal Transfer · Pricing & Limits", "https://www.opaltransfer.com", {
    fees: ["Low upfront transfer fees shown on the calculator before sending (starting from 0.50 GBP on select routes)."],
    limits: ["Rolling 90-day UK/EU KYC tiers: ID up to 1,500 GBP; ID + address up to 5,000 GBP; ID + address + source of funds above 5,000 GBP."],
    delivery: { label: "Same to next business day", detail: "Opal Transfer says orders funded before daily cut-off process same business day and arrive same day or next business day across EEA/UK." },
    extraSources: [src("Opal Transfer · Transfer limits", "https://opaltransfer.com/en/frequently-asked-questions")],
  }),
  passto: entry("Passto · UK Remittances", "https://www.passto.co.uk", {
    fees: ["1.40 GBP to 15 GBP depending on destination and payout method (everyday transfers typically 1.40–2.50 GBP) shown upfront."],
    limits: ["Standard personal limits: 5,000 GBP daily, 10,000 GBP monthly and 50,000 GBP yearly."],
    delivery: { label: "Minutes to next working day", detail: "Passto says ~90% of transfers arrive instantly or within minutes (up to 1 hour), with remaining routes settling same or next working day." },
    extraSources: [src("Passto · Transfer limits", "https://www.passto.co.uk/international-transfers")],
  }),
  paga: entry("Paga · Nigeria Wallets", "https://www.mypaga.com", {
    fees: ["Paga-to-Paga wallet transfers are free; Nigerian bank transfers cost 10–50 NGN (150 NGN from the 31st transfer in a calendar month); agent cash withdrawals ~100 NGN + VAT."],
    limits: ["Nigeria CBN wallet tiers: Level 1 50,000 NGN/day (300,000 NGN balance); Level 2 200,000 NGN/day (500,000 NGN balance); Level 3 up to 5,000,000 NGN/day.", "Minimum transfer and bank withdrawal 1 NGN (4 USD for PayPal USD withdrawals)."],
    extraSources: [src("Paga · Transfer limits", "https://mypaga.freshdesk.com/support/solutions/articles/35000085190-customer-price-list")],
  }),
  bancoli: entry("Bancoli · Business Accounts", "https://bancoli.com", {
    fees: ["Free 0 USD/mo, Plus 29 USD/mo (waived at 20k USD stablecoins), Premium 199 USD/mo (waived at 250k USD), Enterprise custom; 0% FX markup on eligible 25+ currency payouts."],
    limits: ["Minimums vary by rail; B2B invoice and cross-border payout limits scale with corporate KYB tier."],
    delivery: { label: "Near-instant to local clearing", detail: "Bancoli supports US ACH/RTP and stablecoin receipts plus local-rail payouts in 40+ currencies avoiding SWIFT delays." },
  }),
  multipass: entry("MultiPass · Corporate Accounts", "https://multipass.co", {
    fees: ["Tailored corporate pricing based on entity jurisdiction and turnover (optional priority onboarding available for an extra fee)."],
    limits: ["Customized during KYB onboarding based on business turnover and risk profile."],
    extraSources: [src("MultiPass · Transfer limits", "https://multipass.co/cards-pricing")],
  }),
  "ifx-payments": entry("IFX Payments · Corporate FX", "https://www.ifxpayments.com", {
    fees: ["Tailored volume-based corporate transfer fees and FX spreads negotiated per client."],
    limits: ["No batch size limits on mass payments; overall corporate limits tailored during onboarding."],
    extraSources: [src("IFX Payments · Transfer limits", "https://www.ifxpayments.com/customer-terms/")],
  }),
  lumon: entry("Lumon · Currency Transfers", "https://www.lumonpay.com", {
    fees: ["No upfront transfer fees on standard online or dealer transfers (revenue via FX margin; intermediary SWIFT fees may apply)."],
    limits: ["No rigid retail maximum transfer cap (designed for property and corporate transfers; large amounts require source-of-funds checks)."],
    delivery: { label: "1–3 business days", detail: "Lumon says international SWIFT bank transfers typically settle in 1–3 business days." },
    extraSources: [src("Lumon · Transfer limits", "https://www.lumonpay.com/articles/how-can-i-transfer-a-large-amount-of-money-internationally/")],
  }),
  "sterling-fx": entry("Sterling FX · UK Currency", "https://www.sterlingfx.co.uk", {
    fees: ["Commission-free travel money pricing paid via UK debit card or open-banking bank transfer."],
    limits: ["Minimum 100 GBP online; travel-money orders up to 7,500 GBP (debit card capped at 2,500 GBP per 14 days; larger bank transfers handled individually)."],
    delivery: { label: "Next-day option (UK delivery)", detail: "Sterling FX offers insured next-day UK Royal Mail Special Delivery or London branch Click & Collect." },
  }),
  "key-currency": entry("Key Currency · International Transfers", "https://www.keycurrency.co.uk", {
    fees: ["No transfer fees on international money transfers (revenue via FX spread)."],
    limits: ["No upper maximum limit on how much you can send internationally."],
    delivery: { label: "1–3 business days", detail: "Key Currency says most international bank transfers arrive in 1–3 business days depending on currency and banking rails." },
    extraSources: [src("Key Currency · Transfer limits", "https://www.keycurrency.co.uk/how-much-money-can-i-transfer-abroad-from-uk/")],
  }),
  "smart-currency-exchange": entry("Smart Currency Exchange", "https://www.smartcurrencyexchange.com", {
    fees: ["No upfront transfer fees on standard or online portal transactions (revenue via transparent FX margin)."],
    limits: ["Online portal transfers typically from 1,000 GBP minimum; phone-dealt FX transfers have no upper maximum cap."],
    delivery: { label: "Same day to 2 working days", detail: "Smart Currency Exchange says most transfers arrive in 1–2 working days, with same-day settlement often available before cut-offs." },
  }),
  "regency-fx": entry("Regency FX · Currency Transfers", "https://www.regencyfx.com", {
    fees: ["0 GBP structural transfer or commission fee on standard bank-to-bank transfers (revenue via tight wholesale FX spread)."],
    limits: ["No hard minimum transfer amount and no upper maximum limit (tailored for large bank-to-bank transfers)."],
    delivery: { label: "Same day to 2 business days", detail: "Regency FX says GBP→EUR and GBP→USD sent before 2:00–2:30 PM arrive same day; AUD, CAD and NZD typically take 1–2 business days." },
  }),
  // --- Regional Underdogs ---
  easebuzz: entry("Easebuzz · Atlas Cross-Border", "https://easebuzz.in", {
    fees: ["PA-CB (Atlas) export collection pricing combines processing fee + upfront FX markup (~0.5%–3% indicative range by merchant agreement)."],
    limits: ["Minimum ₹1 on standard gateway orders; no arbitrary platform cap (UPI capped at ₹1,00,000/tx; cross-border PA-CB capped at ₹25 lakh/tx)."],
    delivery: { label: "Next business day (T+1)", detail: "Easebuzz says local-rail export collections convert and settle into Indian INR bank accounts typically by T+1." },
  }),
  pay10: entry("Pay10 · PA-CB Export Collections", "https://pay10.in", {
    fees: ["Zero setup fee; indicative platform fees start around 0.95% (customized international rates from 0.65%) + 18% GST."],
    limits: ["Up to ₹25 lakh per transaction under RBI PA-CB-E export rules; daily/monthly limits set post-onboarding."],
    tax: ["18% GST applies on Pay10’s platform fee."],
    delivery: { label: "AD-I bank clearing cycle", detail: "Pay10 provides real-time payment notifications and settles INR via AD Category-I bank InCA/OCA clearing after FEMA purpose-code matching." },
    extraSources: [src("Pay10 · Transfer limits", "https://www.pay10.in/products/upi-for-global-merchants")],
  }),
  "onramp-money": entry("Onramp.money · Fiat-Crypto Ramp", "https://onramp.money", {
    fees: ["Variable conversion and blockchain network fees by region and payment rail, displayed upfront before confirming."],
    limits: ["Minimums and maximums are dynamic by KYC tier and local payment rail (such as UPI in India; corporate limits tailored on onboarding)."],
    delivery: { label: "Within minutes", detail: "Onramp.money says crypto dispatches within minutes after fiat payment confirmation." },
  }),
  onmeta: entry("Onmeta · Fiat-Crypto Ramp", "https://onmeta.in", {
    fees: ["Upfront breakdown of Onmeta processing fee, network gas fee and statutory 1% Indian TDS where applicable."],
    limits: ["Basic KYC default cap ₹20,000/day; higher limits unlocked via Enhanced Due Diligence.", "Minimum order size varies by blockchain network and token (queried via Chain-wise Limits API)."],
    tax: ["Statutory 1% Indian VDA TDS applies where required by law."],
    delivery: { label: "Under 60 seconds", detail: "Onmeta says UPI and local-rail ramp orders typically settle in under 60 seconds once fiat payment registers." },
    extraSources: [src("Onmeta · Transfer limits", "https://docs.onmeta.in/docs/widget/faq/")],
  }),
  abound: entry("Abound · US to India", "https://www.joinabound.com", {
    fees: ["Standard free tier (often 0 USD fee promos on first transfer) or Abound Elite at 9.99 USD/month, with upfront USD→INR rate shown."],
    limits: ["Minimum 10 USD (Elite) to 30 USD; up to 9,500 USD per transaction (standard daily 5,000 USD, monthly 10,000 USD, yearly 30,000 USD depending on KYC tier)."],
    tax: [US_REMITTANCE_TAX],
  }),
  rupeeflo: entry("Rupeeflo · NRI Banking & Transfers", "https://www.rupeeflo.com", {
    fees: ["Promotional first transfer advertised at mid-market rate without hidden FX markups; full corridor schedule shown in-app."],
    limits: ["Minimums vary by corridor; transfer caps follow FEMA/RBI inward and NRI account rules per verification tier."],
    delivery: { label: "1–2 business days (transfers)", detail: "Transfers settle within 1–2 business days once onboarded; notarised NRI onboarding documents ship to India in ~5 days." },
  }),
  payhere: entry("PayHere · Sri Lanka Payments", "https://www.payhere.lk", {
    fees: ["LITE 0/mo + 3.30%/tx; PLUS 3,990 LKR/mo + 2.99%/tx; PREMIUM 9,990 LKR/mo + 2.69%/tx (+1.0% cross-border FX; HelaPay 1.99%)."],
    limits: ["LITE 50k LKR/tx (200k/mo); PLUS 250k LKR/tx (3M/mo); PREMIUM 1M LKR/tx (unlimited/mo)."],
    extraSources: [src("PayHere · Transfer limits", "https://support.payhere.lk/limits-and-fees")],
  }),
  urpay: entry("urpay · Saudi International Transfers", "https://urpay.com.sa", {
    fees: ["Standard international transfer fee around 8 SAR (+ 15% VAT) with frequent zero-fee corridor promos; urpay Premium offers fee cashback."],
    limits: ["International wallet transfers: up to 20,000 SAR per month."],
    tax: ["15% Saudi VAT applies on transfer fees."],
  }),
  tiqmo: entry("Tiqmo · GCC International Transfers", "https://tiqmo.com", {
    fees: ["Variable by corridor, payout method and active promotions, shown upfront in-app across 200+ countries."],
    limits: ["Dynamic wallet and remittance caps under SAMA/CBK EMI rules visible in-app."],
    extraSources: [src("Tiqmo · Transfer limits", "https://tiqmo.com/terms-of-use")],
  }),
  "mobily-pay": entry("Mobily Pay · Saudi Remittances", "https://mobilypay.sa", {
    fees: ["Promotional 0 SAR fee on transfers of 1,000 SAR+; ~9 SAR (excl. 15% VAT) below 1,000 SAR via MoneyGram."],
    limits: ["Daily cap 30,000 SAR, monthly cap 100,000 SAR; monthly top-ups up to 20,000 SAR (cards) or 100,000 SAR (personal IBAN)."],
    tax: ["15% Saudi VAT applies on transfer fees."],
    delivery: { label: "Instant (cash) to 1–2 business days", detail: "Mobily Pay says MoneyGram cash pickup is available almost immediately; bank/wallet arrival depends on corridor." },
    extraSources: [src("Mobily Pay · Transfer limits", "https://mobilypay.sa/en/transfer-limits-fees.html")],
  }),
  veem: entry("Veem · International wire fees and timing", "https://help.veem.com/hc/en-us/articles/360033371254-veem-fees-and-timelines", {
    reviewedAt: "2026-12-25",
    fees: ["Veem lists no transaction fee for a bank-funded international wire in the recipient’s local currency. Its exchange rate depends on market conditions and payment volume. USD sent abroad and card payments have separate fees."],
    limits: ["International transfers start at USD 50, or USD 10 to the Philippines. Veem can request more information for large payments."],
    delivery: { label: "1–6 business days", detail: "The bank-funded local-currency wire window depends on the destination. Verification can extend it." },
    extraSources: [src("Veem · Transfer limits", "https://help.veem.com/hc/en-us/articles/360060221253-are-there-limits-to-the-amount-of-money-i-can-send-with-veem-"),
      src("Veem · Receiving currencies and bank details", "https://help.veem.com/hc/en-us/articles/4417628700179-country-iso-code-and-bank-requirements-"),
      src("Veem · Currency restrictions", "https://help.veem.com/hc/en-us/articles/4853645907987-temporarily-disabled-currencies")],
  }),
  telexoo: entry("Telexoo · Exchange margins and bank fees", "https://www.telexoo.com/marges-et-tarifications", {
    reviewedAt: "2026-12-25",
    fees: ["With shared charges, the margin on CHF 1,000 to CHF 49,999.99 is 0.42% of the interbank rate. Banks in the payment chain can charge separately."],
    limits: ["Request a price from Telexoo at CHF 500,000 or more."],
    extraSources: [src("Telexoo · CHF to USD payments", "https://www.telexoo.com/convertisseur-franc-suisse-dollar")],
  }),
  ibani: entry("ibani · Exchange margins", "https://www.ibani.com/en/rates", {
    reviewedAt: "2026-12-25",
    fees: ["The margin on CHF transfers starts at 0.40% below CHF 10,000 and decreases with size. Personal and business accounts use the same schedule. There is no separate ibani transfer fee."],
    limits: ["Fund the dedicated IBAN in CHF. Check any bank fees and the final exchange rate. Get a tailored quote from CHF 1 million."],
    extraSources: [src("ibani · International business payments", "https://www.ibani.com/en/businesses/international-payments"),
      src("ibani · Bank and intermediary charges", "https://www.ibani.com/en/terms-conditions")],
  }),
  easner: entry("Easner · Business pricing", "https://www.easner.com/pricing", {
    fees: ["Ease charges 1% of each supplier payment from the existing balance. Deposit costs, taxes and paid plan terms are separate."],
    limits: ["Verify the company and check destination and payout method availability."],
    extraSources: [src("Easner · Paying suppliers from the US", "https://www.easner.com/blog/pay-overseas-suppliers-from-the-us")],
  }),
  alaan: entry("Alaan · SuperPay", "https://www.alaan.com/superpay", {
    fees: ["The public supplier payment includes the FX margin. Alaan lists no additional transfer fee for these AED payments."],
    limits: ["A UAE company needs an existing AED balance, a verified beneficiary and an approved invoice. Check the rate at approval."],
  }),
  d360: entry("D360 Bank · Personal transfers", "https://d360.com/en/personal/international-transfers", {
    fees: ["Personal app transfers of SAR 200 or more have no transfer fee on listed routes including Pakistan and the Philippines. Check the conversion rate before confirming."],
    limits: ["The waiver excludes bank transfers to Bahrain, Oman, Qatar and the UAE. Check the app for account limits."],
  }),
  "rakuten-bank": entry("Rakuten Bank · Business wire", "https://www.rakuten-bank.co.jp/business/gpa/remittance/charge/", {
    fees: ["JPY 1,000 per foreign currency wire from a corporate yen account. Having the sender cover intermediary charges adds JPY 1,000. Additional bank charges may apply."],
    limits: ["Account limits include the transfer fee. Confirm the exchange rate at approval."],
  }),
  "bfc-pay": entry("BFC Pay · Bahrain & Forex", "https://bfcpay.com", {
    fees: ["Corridor- and payout-method-dependent service charges and live FX rates shown in-app before confirming."],
    limits: ["Bahrain wallet caps follow CBB tiered KYC rules in-app; India outward LRS via BFC Forex capped at 250,000 USD/FY."],
  }),
  thawani: entry("Thawani Pay · Oman", "https://thawani.om", {
    fees: ["Competitive upfront transfer fees and FX conversions displayed in-app before confirming."],
    limits: ["Tiered app limits (999 OMR referenced for card/wallet transfer caps; exact remittance caps shown in-app)."],
    delivery: { label: "Up to 2 working days (local)", detail: "Thawani says local Oman transfers take up to 2 working days; international delivery windows display per partner in-app." },
    extraSources: [src("Thawani Pay · Transfer limits", "https://thawani.om/remittance-terms-and-conditions")],
  }),
  okoora: entry("Okoora · Multi-Currency FX", "https://www.okoora.com", {
    fees: ["Custom business subscription plans (initial multi-currency accounts included up to tier quota) plus plan-based FX and transfer fees."],
    limits: ["Minimums vary by rail; corporate FX and payout limits scale with business subscription tier and trade documentation."],
    delivery: { label: "Near real-time to 3 business days", detail: "Okoora says local clearing rails settle near real-time and standard cross-border payouts settle within 3 business days." },
  }),
  mukuru: entry("Mukuru · Transfers & Limits", "https://www.mukuru.com", {
    fees: ["Corridor-, country- and payout-method-dependent fee and FX rate shown upfront on app, web or WhatsApp."],
    limits: ["South Africa tiers: Lite 2,000 ZAR/mo, Core 25,000 ZAR/mo, Max up to 1,000,000 ZAR/year; UK Core 4,000 GBP/mo.", "Minimum transfer amount varies by sending/receiving corridor and currency."],
    delivery: { label: "Instant to 1 hour", detail: "Mukuru says cash pickup, Mukuru Card and mobile-wallet payouts are instant once paid; bank transfers take instant to 1 hour." },
    extraSources: [src("Mukuru · Transfer limits", "https://www.mukuru.com/sa/news/mukuru-vs-bank-transfer-the-best-way-to-send-money-to-africa/")],
  }),
  accrue: entry("Accrue · African Payments", "https://useaccrue.com", {
    fees: ["Accrue-to-Accrue P2P free; Accrue Business ACH & international wires 1%; Cashramp local payouts 1.5% (capped at 2.00 USD)."],
    limits: ["Minimums vary by local rail; daily and monthly send/withdrawal caps scale with KYC verification tier."],
    delivery: { label: "Instant to 2 business days", detail: "Accrue says P2P/wallet transfers are instant, local bank/MoMo withdrawals take under 5 minutes and US ACH takes 1–2 business days." },
  }),
  valr: entry("VALR · Fees & Limits", "https://www.valr.com", {
    fees: ["Free crypto and ZAR EFT deposits (card 3.9%); first 30 standard ZAR withdrawals/mo free then 8.50 ZAR (Fast 30 ZAR); USD wire 0.10% (min 5 USD); EUR SEPA/wire 0.10% (min 3 EUR)."],
    limits: ["Semi-Verified & Fully-Verified: 0.01 BTC/day equivalent; Fully-Verified PLUS (with 2FA): 100 BTC/day equivalent.", "No minimum for fiat ZAR withdrawals (crypto withdrawal minimum is 3x coin network fee)."],
    delivery: { label: "Near-instant to same business day (ZAR)", detail: "VALR says Fast RTC ZAR withdrawals under 250k ZAR clear near-instantly (before 15:50 weekdays) and RTGS settles same business day." },
    extraSources: [src("VALR · Transfer limits", "https://support.valr.com/hc/en-us/articles/360016231112-Is-there-a-minimum-withdrawal-amount")],
  }),
  fincra: entry("Fincra · B2B Global Payments", "https://fincra.com", {
    fees: ["Volume-dependent corporate pricing (framework examples cite ~0.5% + 45 USD SWIFT, 0.5% + 10 EUR SEPA, 0.5% + 10 GBP FPS)."],
    limits: ["No hard cap on compliant virtual-account balances; payout limits follow destination rails and merchant risk tier.", "Minimums vary by currency and payment rail (e.g., 2.00 CAD Interac collections; 1 NGN/KES local collections; payout floors set per rail and merchant tier)."],
    delivery: { label: "Instant to 3 business days", detail: "Fincra says local African bank and mobile-money payouts settle 24/7 instantly; SWIFT/SEPA settle T+1 to 3 business days." },
    extraSources: [src("Fincra · Transfer limits", "https://docs.fincra.com/docs/cad-collections-interac-e-transfer")],
  }),
  leatherback: entry("Leatherback · Global Accounts", "https://leatherback.co", {
    fees: ["Free personal and business account setup; live transfer fees and FX spreads shown in-app before confirming."],
    limits: ["Minimums and maximums depend on personal KYC or corporate Micro/Prime account tier and corridor."],
    delivery: { label: "Instant/same-day to 3 business days", detail: "Leatherback says domestic transfers settle instant or same-day and international cross-border wires settle in 1–3 business days." },
  }),
  nomad: entry("Nomad · Brazil USD Account", "https://www.nomadglobal.com", {
    fees: ["0 USD maintenance; BRL→USD commercial rate + conversion fee from 1% (+3.5% checking / +1.1% investment IOF/op); USD→BRL 8 USD fixed + from 1% + 0.38% op fee."],
    limits: ["BRL→USD 50–200,000 BRL/tx (checking) or 300–500,000 BRL/tx (investment); USD→BRL up to 100,000 USD/tx.", "Minimum transfer 1 USD Nomad-to-Nomad (8 USD USD→BRL or 50 BRL BRL→USD conversion)."],
    delivery: { label: "Same day to 3 US business days", detail: "Nomad says Fast ACH clears same US business day before 4:00 PM BRT; standard US ACH/Wire takes up to 3 US business days." },
    extraSources: [src("Nomad · Transfer limits", "https://benomad.zendesk.com/hc/pt-br/articles/4413618675607-Qual-o-valor-m%C3%ADnimo-e-m%C3%A1ximo-para-converter-para-reais")],
  }),
  meru: entry("Meru · Fees", "https://getmeru.com", {
    fees: ["0 USD maintenance; LatAm local rails ~1% + 1–1.50 USD (Pix 0%); US/EU wires ~1.5% + 2–4 USD; stablecoins ~1% + 1 USD."],
    limits: ["Minimums vary by local rail; monthly deposit and withdrawal caps scale with KYC verification tier."],
  }),
  littio: entry("Littio · Global Account", "https://www.littio.co", {
    fees: ["0 USD maintenance/card fee and 0 USD conversion between USDc/EURc/COPm/MXNb; Global Account ACH/IBAN 2.99 USDc (0.6% above 4,999 USDc; waived on Pro); PSE/Nequi/Bre-B top-ups free."],
    limits: ["Minimums vary by rail; account deposit and payout caps scale with KYC tier and Littio Pro plan."],
    delivery: { label: "Instant to 1–3 business days", detail: "Littio says internal transfers are instant while ACH and IBAN transfers follow standard 1–3 business day bank clearing." },
  }),
  "el-dorado": entry("El Dorado · Digital Dollar & P2P", "https://eldorado.io", {
    fees: ["El Dorado Pay internal free; Arbitrum deposit free (other chains 0.25%); USD ACH/Wire deposit 1.49%; ACH send 1.99 USD + 0.99%; Wire send 19.99 USD + 0.99%."],
    limits: ["Monthly KYC tiers: L2 10,000 USDT/mo, L3 250,000 USDT/mo, L4 1,000,000 USDT/mo.", "Minimum send 5 USD (1 USDT P2P trades; 10 USDT crypto withdrawal)."],
    delivery: { label: "Minutes (P2P/crypto) to 3 business days (ACH)", detail: "El Dorado says P2P escrow and TRC-20/Arbitrum settle in minutes, US wires in ~1 business day and US ACH in 1–3 business days." },
    extraSources: [src("El Dorado · Transfer limits", "https://eldorado.io/en/blog/fees-el-dorado-p2p")],
  }),
  utoppia: entry("Utoppia · USD Account Fees", "https://www.utoppia.com", {
    fees: ["0 USD/mo; free incoming ACH & USD card spend; incoming domestic wire 5 USD, SWIFT 32 USD; outgoing ACH 1 USD (Same-Day 3 USD); non-USD FX 1.49%; 3 USD/mo inactivity after 6 months if balance <500 USD."],
    limits: ["Minimums vary by rail; daily ACH, wire and card limits depend on account verification and compliance tier."],
    delivery: { label: "24–48 hours (1–2 business days)", detail: "Utoppia says US ACH and platform payouts (Deel/Upwork/Payoneer) settle in 1–2 business days (Same-Day ACH under 24 hours)." },
  }),
  airtm: entry("Airtm · Digital Dollar Account", "https://www.airtm.com", {
    fees: ["0% fee on direct/manual crypto deposits, 0.5% crypto withdrawal fee; P2P and direct bank fees/FX shown upfront before confirming."],
    limits: ["New accounts (first 90 days): 2,500 USDC/day and 10,000 USDC/month; Enterprise API payouts have no upper per-tx cap.", "Minimum P2P add-funds 1 USDC (5 USDC auto-withdrawal; enterprise direct USDC deposit 0.01 USD)."],
    delivery: { label: "Instant (API) to 3 business days", detail: "Airtm says API payouts are instant, direct crypto/P2P settle in minutes to hours, direct bank in 2–3 business days (intl wires up to 9 BD)." },
    extraSources: [src("Airtm · Transfer limits", "https://www.airtm.com/en/solutions/add-funds/")],
  }),
  astropay: entry("AstroPay · Wallet & Fees", "https://www.astropay.com", {
    fees: ["Corridor- and payment-method-dependent fees displayed inside the in-app Fees Schedule."],
    limits: ["Default loading, spending and transfer caps expand once full KYC completes (shown in-app).", "Minimums vary by country, currency, payment method, and verification tier."],
    extraSources: [src("AstroPay · Transfer limits", "https://www.astropay.com/united-kingdom/t-c-agreement-for-individuals")],
  }),
  prex: entry("Prex · LatAm Cross-Border", "https://www.prexcard.com", {
    fees: ["0 USD issuance/maintenance; local Prex-to-Prex free; international Prex-to-Prex ~0.82–0.99 USD + taxes; international ATM ~3–5 USD + VAT."],
    limits: ["Argentina bank transfers ~3,000 USD/day & 4,000 USD/month; Uruguay intl Prex-to-Prex 1,000 USD/day & 3,000 USD/month.", "Minimum international transfer 5 USD (10 EUR Europe; 10 USD Payoneer withdrawal)."],
    delivery: { label: "Instant (Prex) to 48 business hours (bank)", detail: "Prex-to-Prex local and international transfers arrive instantly; external international bank transfers take ~48 business hours." },
    extraSources: [src("Prex · Transfer limits", "https://www.prexcard.com.ar/transferencias-internacionales")],
  }),
  rextie: entry("Rextie · Peru USD↔PEN Exchange", "https://www.rextie.com", {
    fees: ["0 USD fixed service commission (revenue via real-time USD/PEN FX spread; interbank fees may apply outside same-bank transfers)."],
    limits: ["Minimum 1 USD (direct partner banks: BCP, Interbank, Pichincha, BanBif) or 20 USD (interbank); no Rextie upper maximum limit (bounded by your bank’s daily cap)."],
    delivery: { label: "10–15 minutes (same bank) to 24h", detail: "Rextie says direct same-bank USD↔PEN exchanges complete in 10–15 minutes and interbank transfers in up to 24 business hours." },
  }),
  moneymatch: entry("MoneyMatch · Malaysia FX", "https://moneymatch.co", {
    fees: ["Transparent corridor flat transfer fees and competitive FX spreads shown upfront in the MoneyMatch calculator."],
    limits: ["Corridor-specific minimum and maximum transaction caps displayed in the MoneyMatch order screen.", "Minimum transfer 50 MYR (Malaysia standard; corridor minimums vary by currency and account type)."],
    delivery: { label: "1–2 working days", detail: "MoneyMatch says international bank and supported wallet (Alipay/GrabPay) transfers typically settle within 1–2 working days." },
    extraSources: [src("MoneyMatch · Transfer limits", "https://support.moneymatch.co/hc/en-us/articles/64059298671513-What-are-the-minimum-and-maximum-amount-that-can-be-remitted")],
  }),
  merchantrade: entry("Merchantrade Money · Malaysia", "https://www.merchantrademoney.com", {
    fees: ["Card issuance 10 MYR, annual 10 MYR yr1 / 12 MYR yr2+; 0% spend fee in 20 currencies (1.75% otherwise); FPX/branch reload free (credit card 0.85%)."],
    limits: ["Standard Merchantrade Money e-wallet balance limit up to 30,000 MYR.", "Minimum overseas remittance 50 MYR (domestic transfers from 0.01 MYR)."],
    delivery: { label: "Almost immediate to 3 working days", detail: "Merchantrade says DuitNow is instant and overseas bank/e-wallet remittances are designed to arrive almost immediately (up to 3 working days)." },
    extraSources: [src("Merchantrade Money · Transfer limits", "https://merchantrademoney.com/fees/")],
  }),
  transfez: entry("Transfez · Indonesia Remittances", "https://transfez.com", {
    fees: ["Transparent fixed transfer fees per corridor displayed upfront in the Transfez app calculator across 70+ countries."],
    limits: ["Verified personal accounts support up to 100,000,000 IDR+ per transaction depending on corridor.", "No fixed global IDR minimum (destination rail minimums apply by corridor, e.g., 50 PHP for PH e-wallets)."],
    delivery: { label: "Same day (D+0) to 2 business days", detail: "Transfez says transfers funded before 4:00 PM GMT+7 often arrive same banking day (D+0) or within 1–2 business days." },
    extraSources: [src("Transfez · Transfer limits", "https://blog.transfez.com/en/send-money-to-philippines-e-wallets/")],
  }),
  wallex: entry("Wallex · APAC Business FX", "https://www.wallex.asia", {
    fees: ["Pay-as-you-go with 0 monthly subscription; near mid-market FX rates and volume-discounted transfer fees."],
    limits: ["Minimums vary by corridor; business transfer limits scale with KYB verification and local clearing caps."],
    delivery: { label: "Same day (local) to multi-day (SWIFT)", detail: "Wallex delivers same-day across 20+ currencies via local rails before daily cut-off (ID, MY, PH, TH, VN); SWIFT takes multiple business days." },
  }),
  transwap: entry("TranSwap · Cross-Border FX", "https://www.transwap.com", {
    fees: ["Upfront exchange rate and transfer fee shown in each quote before confirmation (intermediary bank fees may apply)."],
    limits: ["Default rolling 12-month e-money limit of 30,000 SGD (or equivalent) unless higher institutional limits are agreed."],
  }),
  youtrip: entry("YouTrip · Multi-Currency Wallet", "https://www.you.co", {
    fees: ["0 SGD sign-up/annual fee and 0% overseas FX fee; PayNow/bank/debit/MC top-up free (Visa credit 1.5%); ATM free first 400 SGD/mo then 2%."],
    limits: ["Wallet balance cap 20,000 SGD; annual spend/top-up cap 100,000 SGD/365 days; overseas ATM cap 5,000 SGD/day.", "Minimum top-up 1 SGD via PayNow (20 SGD card/eGIRO; no minimum on YouTrip Send P2P)."],
    delivery: { label: "Instant / same-day (YouTrip Send)", detail: "YouTrip Send payouts (such as DuitNow, GCash and UPI) typically arrive instantly or same-day." },
    extraSources: [src("YouTrip · Transfer limits", "https://support.you.co/hc/en-us/articles/360000597453-What-is-the-minimum-and-maximum-top-up-for-my-YouTrip-account")],
  }),
  xtransfer: entry("XTransfer · B2B Trade Collections", "https://www.xtransfer.com", {
    fees: ["0 USD account opening and 0 monthly maintenance fee; wholesale-linked FX rates and low settlement fees."],
    limits: ["Dynamic B2B trade limits scaled to verified commercial invoices and shipping documents.", "No minimum transfer amount on standard B2B/X2X payouts (minimum currency exchange 10 USD or equivalent)."],
    delivery: { label: "1 second to 24 hours", detail: "XTransfer says local collection accounts and X-Net clearing settle as fast as 1 second and up to 24 hours." },
    extraSources: [src("XTransfer · Transfer limits", "https://www.xtransfer.com/help/menu/faq00400003")],
  }),
  "lianlian-global": entry("LianLian Global · Cross-Border Collections", "https://www.lianlianglobal.com", {
    fees: ["Volume-gradient collection fees and real-time FX quotes displayed in the merchant dashboard."],
    limits: ["Dynamic withdrawal minimums and transfer ceilings adjusted by verification tier and volume.", "Minimum withdrawal/transfer amounts vary by service type, verification tier, and dashboard settings."],
    delivery: { label: "Same day to next business day", detail: "LianLian Global says local-currency withdrawals to same-name bank accounts process same day during working hours or next business day." },
    extraSources: [src("LianLian Global · Transfer limits", "https://global.lianlianpay.com/agreement/hk")],
  }),
  hanpass: entry("Hanpass · Overseas Remittance", "https://www.hanpass.com", {
    fees: ["Corridor- and method-dependent fees shown upfront (0 fee on select China Alipay/WeChat routes); pre-funded rails avoid intermediary bank charges."],
    limits: ["South Korea annual cap without supporting docs: 100,000 USD/year (Korean nationals) or 50,000 USD/year (foreign nationals)."],
    delivery: { label: "~3 minutes average", detail: "Hanpass says transfers arrive in ~3 minutes on average depending on destination bank/wallet and local banking hours." },
    extraSources: [src("Hanpass · Transfer limits", "https://hanpasssupport.zendesk.com/hc/en-us/articles/40432786973719-What-are-the-wallet-usage-limits-Limit-Table")],
  }),
  moin: entry("MOIN · Korea Remittances", "https://www.themoin.com", {
    fees: ["Upfront low transfer fees bypassing SWIFT cable/intermediary fees, live FX refreshed every 10 minutes, plus student discounts."],
    limits: ["South Korea small-sum overseas remittance caps: 5,000 USD maximum per transfer and 50,000 USD/year (foreign residents) or 100,000 USD/year (Korean nationals)."],
    delivery: { label: "Real-time to 1 business day", detail: "MOIN says major corridors (JP, EU, UK, SG) average ~30 minutes during banking hours and 1 business day overall." },
    extraSources: [src("MOIN · Transfer limits", "https://www.themoin.com/blog/%EB%AA%A8%EC%9D%B8-%ED%95%B4%EC%99%B8%EC%86%A1%EA%B8%88-faq-%EB%AA%A8%EC%9D%B8-%EC%9E%90%EC%A3%BC-%EB%AC%BB%EB%8A%94-%EC%A7%88%EB%AC%B8-7%EA%B0%80%EC%A7%80-%EC%B4%9D%EB%A6%AC/")],
  }),
  "sbi-remit": entry("SBI Remit · Bank deposit fees", "https://www.remit.co.jp/en/kaigaisoukin/exchangeratecommission/commission/", {
    reviewedAt: "2026-12-25",
    fees: ["The bank-deposit fee depends on the amount, country and payout currency. Your bank may charge to fund the transfer. On shared-charge routes, banks can deduct additional fees."],
    limits: ["Maximum JPY 1,000,000 per transfer. Country and partner limits can be lower.", "Minimum deposit JPY 881 for online remittance."],
    delivery: { label: "1–2 business days", detail: "SBI Remit says bank deposits usually take 1–2 business days after it accepts the transfer." },
    extraSources: [
      src("SBI Remit · Corporate bank transfers", "https://www.remit.co.jp/en/kaigaisoukin/faq/faq72/"),
      src("SBI Remit · Deposit fees", "https://www.remit.co.jp/en/kaigaisoukin/exchangeratecommission/deposit/"),
      src("SBI Remit · Minimum deposit", "https://www.remit.co.jp/en/kaigaisoukin/faq/faq08/"),
      src("SBI Remit · Transfer limits", "https://www.remit.co.jp/en/kaigaisoukin/faq/faq12/"),
      src("SBI Remit · Bank delivery times", "https://www.remit.co.jp/kaigaisoukin/faq/faq17-2/"),
    ],
  }),
  "smiles-remit": entry("Smiles Mobile Remittance", "https://www.smileswallet.com", {
    fees: ["Corridor- and method-dependent fees discountable with Smiles Points (periodic zero-fee promos)."],
    limits: ["Japan Type 2 caps: 1,000,000 JPY/tx, 2,000,000 JPY/90d, 5,000,000 JPY/365d (max 25 tx/30d)."],
    delivery: { label: "Real-time / within minutes", detail: "Smiles Mobile Remittance processes transfers in real time/minutes once wallet funds clear." },
    extraSources: [src("Smiles Mobile Remittance · Transfer limits", "https://www.smileswallet.com/japan/notice-of-remittance-limits-and-frequency-restrictions/")],
  }),
  "kyodai-remittance": entry("Kyodai Remittance · Japan", "https://kyodairemittance.com", {
    fees: ["Corridor- and method-dependent remittance fees (Kyodai Remittance Plus transfers above 1M JPY carry a flat ~5,000 JPY fee)."],
    limits: ["Standard cap 1,000,000 JPY per transaction; Kyodai Remittance Plus allows up to 10,000,000 JPY for pre-approved purposes."],
    delivery: { label: "Same day / real-time", detail: "Kyodai Remittance processes verified funded transfers same day or real-time depending on destination partner." },
    extraSources: [src("Kyodai Remittance · Transfer limits", "https://www.riamoneytransfer.com/id-jp/international-remittance-transaction-terms/")],
  }),
  yuh: entry("Yuh · Swiss Multi-Currency Account", "https://www.yuh.com", {
    fees: ["Free EUR SEPA and Swiss/Liechtenstein transfers; 4 CHF non-EUR SEPA; flat 0.95% FX markup across 13 currencies (intermediary fees may apply)."],
    limits: ["Card and ATM withdrawal limits: 1,000 CHF/day and 10,000 CHF/month."],
    delivery: { label: "1–3 business days (funding)", detail: "Yuh bank top-ups take 1–3 business days; SEPA and international transfers follow standard banking clearing windows." },
    extraSources: [src("Yuh · Transfer limits", "https://www.yuh.com/en/pricing/")],
  }),
  "neon-ch": entry("neon · Swiss Bank (Wise-Powered)", "https://www.neon-free.ch", {
    fees: ["Built-in Wise integration at mid-market rate + transparent Wise fee (20% discount on neon global, 40% discount on neon metal)."],
    limits: ["Outgoing bank transfers up to 50,000 CHF/day; Instant Payments 10,000 CHF/tx and 30,000 CHF/day."],
    delivery: { label: "Hours to 1 business day", detail: "neon’s Wise-powered international transfers bypass intermediary banks and typically settle in hours to 1 business day." },
    extraSources: [src("neon · Transfer limits", "https://www.neon-free.ch/en/faq/what-fees-are-there-for-payments")],
  }),
  qonto: entry("Qonto · European Business Account", "https://qonto.com", {
    fees: ["International local-rail FX transfers from 5 EUR minimum (or % fee, with 10%–50% discounts above 50,000 EUR) at mid-market FX via Wise/SWIFT."],
    limits: ["SEPA Instant and standard SEPA up to 100,000 EUR depending on plan configuration.", "No minimum amount limit for outgoing SEPA transfers (Standard or Instant)."],
    delivery: { label: "Under 10 seconds (SEPA) to 5 business days", detail: "Qonto says SEPA Instant clears in under 10 seconds, local-rail FX ~90% within 24 hours (up to 3 BD) and SWIFT up to 5 business days." },
    extraSources: [src("Qonto · Transfer limits", "https://support-fr.qonto.com/hc/en-us/articles/23947595952529-What-is-my-Transfer-limit")],
  }),
  finom: entry("Finom · European Business Account", "https://finom.co", {
    fees: ["Incoming international ~5 EUR; local USD FedACH / GBP FPS ~5 EUR; outgoing SWIFT fixed + % by plan (OUR option ~35 EUR)."],
    limits: ["No arbitrary FX cap (subject to AML); US FedACH local transfers support up to 1,000,000 USD per transaction."],
    delivery: { label: "Same day to 5 business days", detail: "Finom says SEPA clears same-day/Instant, local USD/GBP same or next business day and SWIFT in hours to 5 business days." },
    extraSources: [src("Finom · Transfer limits", "https://help.finom.co/en/articles/12674913-how-to-set-up-limits-for-sepa-instant-payments-with-your-finom-account")],
  }),
  "zen-com": entry("ZEN.COM · Multi-Currency Accounts", "https://www.zen.com", {
    fees: ["Tiered personal and business plans with free top-up/SEPA/SWIFT allowances followed by flat per-rail transfer fees."],
    limits: ["Card transfers: Mastercard up to 25,000 USD/tx & 50,000 USD/mo; Visa up to 25,000 USD/tx, 50,000 USD/day & 200,000 USD/30d.", "Minimum transfer amount varies by transfer rail and currency."],
    delivery: { label: "Instant to 5 working days", detail: "ZEN.COM says SEPA Express clears in <=5 min, GBP FPS <=2h, PLN/RON Express 5–20 min, SWIFT 1–3 working days and non-EEA cards <=5 working days." },
    extraSources: [src("ZEN.COM · Transfer limits", "https://ask.zen.com/hc/en-us/articles/15923585843228-What-is-the-minimum-transfer-amount")],
  }),
  walutomat: entry("Walutomat · Poland FX Exchange", "https://www.walutomat.pl", {
    fees: ["Transparent % FX commission; up to 5 free PLN/EUR SEPA transfers/month then 1 PLN; non-SEPA/USD/GBP 9 PLN; non-IBAN countries 100 PLN."],
    limits: ["PayPal deposits capped at 10,000 EUR/tx and 100,000 EUR/month; bank limits follow verification and AML tiers.", "No minimum withdrawal amount (minimum currency exchange is 2 units)."],
    delivery: { label: "Immediate to 3 business days", detail: "Walutomat says BLIK/PLN is immediate, SEPA Express same/next BD, standard SEPA 1–2 BD and USD/GBP/CHF 1–3 business days." },
    extraSources: [src("Walutomat · Transfer limits", "https://www.walutomat.pl/temat-pomocy/jaka-jest-minimalna-kwota-wyplaty-z-walutomatu/")],
  }),
  "fin-do": entry("Fin.do · Card-to-Card Transfers", "https://www.fin.do", {
    fees: ["Upfront transfer fee plus direct multi-currency conversion rate shown on the calculation screen before confirming."],
    limits: ["Unverified: 1,500 USD/card/day, 7k/card/mo, 35k/mo total; Verified: 2,500 USD/card/day, 10k/card/mo, 50k/mo total (receiving unlimited).", "No minimum transfer amount."],
    delivery: { label: "Seconds to a few minutes", detail: "Fin.do says >90% of card-to-card transfers arrive in seconds to minutes (occasionally 1–2 business days depending on card issuer)." },
    extraSources: [src("Fin.do · Transfer limits", "https://fin.do/blog/u2kb0zybwej447kyvo4wlht6_how-to-send-money-to-yourself")],
  }),
  mercury: entry("Mercury · US Business Banking", "https://mercury.com", {
    fees: ["0 USD/month standard plan (35 USD/mo optional paid tier), 0 minimum balance, free domestic ACH, free domestic wires and free USD international wires (FX fee applies on non-USD wires)."],
    limits: ["Dynamic ACH and wire limits shown in dashboard (Same-Day ACH eligible under 1,000,000 USD)."],
    delivery: { label: "Seconds (RTP) to 5 business days (intl wire)", detail: "Mercury says RTP settles in seconds, domestic wire same day, ACH 0–1 business day and international wires 1–5 business days." },
    extraSources: [src("Mercury · Transfer limits", "https://support.mercury.com/hc/en-us/articles/28772859696148-Requesting-higher-payment-limits")],
  }),
  relay: entry("Relay · US Business Banking", "https://relayfi.com", {
    fees: ["0 USD/month standard plan; ~5 USD domestic/incoming wires; invoice payments 2.9% + 0.30 USD (card) or 0.50%–1.00% max 10 USD (Plaid)."],
    limits: ["Up to 50 debit cards with customizable spend limits; dynamic ACH/wire caps visible in dashboard."],
    delivery: { label: "Immediate (internal) to 3+ business days", detail: "Relay says internal transfers are immediate, domestic wires same day, ACH 1–3 business days and international wires same-day (SEPA/FPS) to multi-day (SWIFT)." },
    extraSources: [src("Relay · Transfer limits", "https://support.relayfi.com/hc/en-us/articles/23725455325591-How-to-Request-Transaction-Limits-on-Relay")],
  }),
  // --- Final Universe Infrastructure, Stablecoin & Regional Broker Providers ---
  circle: entry("Circle · Circle Mint Pricing & Settlement", "https://www.circle.com", {
    fees: ["0 USD fee on standard USDC minting and standard redemptions; 5 bps (0.05%) fee on Express redemptions (CPN participants exempt)."],
    limits: ["Custom institutional minting and redemption limits configured per Circle Mint account.", "No minimum USD deposit amount for Circle Mint."],
    delivery: { label: "Near-instant (Express) to 1–3 business days", detail: "Circle says Express USDC redemptions settle near-instantly, domestic wires same day, standard redemptions >=2 business days and international SWIFT wires 1–3 business days." },
    extraSources: [src("Circle · Transfer limits", "https://support.usdc.circle.com/hc/en-us/articles/360001551383-USDC-deposit-FAQs")],
  }),
  alfred: entry("Alfred Pay · LatAm Stablecoin API", "https://alfredpay.io", {
    fees: ["Custom B2B API pricing for LatAm fiat-to-stablecoin collections and payouts."],
    limits: ["Minimums and maximums configured per API partner and local LatAm rail compliance tier."],
    delivery: { label: "Under 72 seconds (PIX / stablecoins)", detail: "Alfred Pay says local Pix and stablecoin transfers settle in sub-minute windows (under 72 seconds)." },
  }),
  anchorage: entry("Anchorage Digital · Institutional Custody", "https://www.anchorage.com", {
    fees: ["Custom institutional custody, settlement and stablecoin issuance fee schedules."],
    limits: ["Institutional / Eligible Contract Participant limits tailored per mandate."],
    delivery: { label: "Off-chain instant (Atlas)", detail: "Anchorage Digital settles institutional trades off-chain via its internal ledger and Atlas settlement network." },
    extraSources: [src("Anchorage Digital · Transfer limits", "https://anchorage.com/docs/any-destination-bank-transfers")],
  }),
  anclap: entry("Anclap · Stellar LatAm Anchor", "https://www.anclap.com", {
    fees: ["Quote-based anchor conversion and local rail settlement fees shown per transaction."],
    limits: ["Minimums and maximums depend on KYC tier and local ARS/PEN banking rail caps."],
    delivery: { label: "Stellar local fiat-to-stablecoin rails", detail: "Anclap bridges local LatAm bank rails (ARS/PEN) with Stellar stablecoins once local deposit clears." },
  }),
  b2c2: entry("B2C2 · Institutional OTC & PENNY", "https://www.b2c2.com", {
    fees: ["Spread-based streaming OTC quotes with 0 USD execution/settlement fees and 0 fee on PENNY stablecoin swaps."],
    limits: ["Minimum trade 0.0005 BTC; supports institutional block sizes up to multi-million-dollar trades configured per client account."],
    delivery: { label: "24/7/365 instant (NDFs T+0/T+2)", detail: "B2C2 offers 24/7/365 instant spot and stablecoin settlement, with USD NDFs settling T+0 or T+2." },
    extraSources: [src("B2C2 · Transfer limits", "https://www.b2c2.com/faqs")],
  }),
  baanx: entry("Baanx · Web3 Card Issuing", "https://www.baanx.com", {
    fees: ["Card and conversion fee schedules set per partner program."],
    limits: ["Card spend and conversion caps configured per partner issuing program and KYC tier."],
    delivery: { label: "Real-time POS authorisation", detail: "Baanx settles crypto-to-fiat Mastercard/Visa card spending in real time at point of sale." },
    extraSources: [src("Baanx · Transfer limits", "https://baanx.com/")],
  }),
  bitgo: entry("BitGo · Custody & Go Network", "https://www.bitgo.com", {
    fees: ["Custom institutional AUC storage bps plus blockchain network gas fees (incoming crypto deposits free)."],
    limits: ["API compliance rate limits: 20/min KYC and 100/min KYB; institutional wallet velocity policies customizable.", "Minimum withdrawal varies by blockchain asset (e.g., 1 ADA on Cardano, 1 CANTON on Canton)."],
    delivery: { label: "Instant (Go Network) / 24/7 on-chain", detail: "BitGo Go Network settles institutional fiat and digital-asset trades off-chain instantly; on-chain withdrawals follow blockchain finality." },
    extraSources: [src("BitGo · Transfer limits", "https://developers.bitgo.com/docs/cardano")],
  }),
  "bitso-juno": entry("Bitso / Juno · LatAm Digital Dollars", "https://bitso.com", {
    fees: ["Free crypto deposits; USD ACH 2.99 USD; USD Wire 11.99 USD + 0.17%; transparent orderbook spreads."],
    limits: ["Minimum transaction 3 USD equivalent; higher fiat caps unlock with proof of address and income."],
    delivery: { label: "Instant (SPEI / PIX)", detail: "Bitso and Juno settle MXN via SPEI and BRL via PIX instantly 24/7." },
  }),
  "cbw-bank": entry("CBW Bank · US BaaS & Payment Rails", "https://www.cbwbank.com", {
    fees: ["Tiered Essential, Pro and Enterprise banking/BaaS program pricing."],
    limits: ["Role-specific transaction limits and maker/checker approval controls configured per client."],
    delivery: { label: "Instant (RTP/FedNow) to ACH/Fedwire", detail: "CBW Bank supports instant 24/7 RTP and FedNow alongside Same-Day ACH, standard ACH and Fedwire." },
  }),
  cowrie: entry("Cowrie · Cross-Border FX Liquidity", "https://cowriesys.com", {
    fees: ["Custom two-way institutional FX and stablecoin liquidity desk quotes."],
    limits: ["Institutional FX liquidity limits configured per onboarded corporate counterparty."],
    delivery: { label: "Same-day to T+1 business day", detail: "Cowrie settles cross-border FX and Nigeria/Ghana liquidity corridors same-day or T+1 business day." },
    extraSources: [src("Cowrie · Transfer limits", "https://www.cowriesys.com/solutions")],
  }),
  "cross-river": entry("Cross River · US BaaS Payment Rails", "https://www.crossriver.com", {
    fees: ["Program-level BaaS and payment-rail pricing agreed per fintech partner."],
    limits: ["Limits configured per productId; CRNow internal instant ledger carries no inherent transaction cap.", "Minimums depend on the clearing system and agreed per-product limits."],
    delivery: { label: "Instant 24/7/365 (RTP/FedNow/CRNow)", detail: "Cross River delivers instant 24/7/365 settlement via RTP, FedNow and CRNow, plus Same-Day and standard ACH." },
    extraSources: [src("Cross River · Transfer limits", "https://docs.crossriver.com/docs/error-codes-instant-payments")],
  }),
  crossmint: entry("Crossmint · Wallets & Stablecoin API", "https://www.crossmint.com", {
    fees: ["Wallets free up to 5,000 MAWs then from 0.01 USD/MAW; Agent Checkout first 1,000 free then 0.05 USD; dynamic network gas."],
    limits: ["Progressive KYC tiers: Tier 1 below 1,000 USD per 12 months; Tier 2 unlocks 1,000 USD and above.", "Minimums vary by country, currency, and bank payout rail (Cash App onramp minimum 1 USDC)."],
    delivery: { label: "Instant to 1–3 business days", detail: "Crossmint settles on-chain/RTP/SPEI/PIX rails near-instantly and ACH/SEPA bank rails in 1–3 business days." },
    extraSources: [src("Crossmint · Transfer limits", "https://docs.crossmint.com/offramp/embedded-offramp/handle-events-and-errors")],
  }),
  eco: entry("Eco · Cross-Chain Stablecoin Routing", "https://eco.com", {
    fees: ["Dynamic solver-competed spreads (low basis points) quoted per intent."],
    limits: ["Configurable API transfer caps set per enterprise integrator.", "Minimum executable transfer depends on asset pair, route, and solver liquidity."],
    delivery: { label: "Intent-based cross-chain finality", detail: "Eco Routes settles cross-chain stablecoin transfers via competing liquidity solvers in seconds." },
    extraSources: [src("Eco · Transfer limits", "https://docs.eco.com/routes/resources/faq")],
  }),
  "episode-six": entry("Episode Six · Issuer Processing", "https://episodesix.com", {
    fees: ["Enterprise platform licensing; end-user card and transfer fees are set by the deploying bank or fintech."],
    limits: ["Program-configurable card and ledger limits managed by the issuing client."],
    delivery: { label: "Real-time ledger authorisation", detail: "Episode Six processes multi-currency ledger entries and card authorisations in real time via cloud-native APIs." },
    extraSources: [src("Episode Six · Transfer limits", "https://episodesix.com/ledger")],
  }),
  ethena: entry("Ethena · Institutional Mint & Redeem", "https://ethena.fi", {
    fees: ["0 bps (0% protocol fee) for whitelisted non-US Mint Users converting USDe with USDC/USDT, plus Ethereum network gas."],
    limits: ["Smart-contract per-block and rolling velocity mint/redeem caps enforced on-chain."],
    delivery: { label: "Atomic on-chain settlement", detail: "Ethena executes whitelisted USDe minting and redemption atomically on-chain alongside OES custody." },
    extraSources: [src("Ethena · Transfer limits", "https://docs.ethena.fi/technical-design/minting-usde/mint-and-redeem-key-functions")],
  }),
  fireblocks: entry("Fireblocks · Custody & Settlement", "https://www.fireblocks.com", {
    fees: ["Essentials plan 999 USD/month + 0.20% volume overage; Pro and Enterprise custom institutional pricing plus network gas."],
    limits: ["Essentials plan includes 1,000,000 USD/quarter outbound volume, 2 workspaces, 5 users and 5,000 embedded wallets.", "Minimums depend on blockchain protocol reserves/dust limits and connected provider rules."],
    delivery: { label: "24/7 on-chain settlement", detail: "Fireblocks executes MPC-signed on-chain transfers and Fireblocks Network settlements 24/7." },
    extraSources: [src("Fireblocks · Transfer limits", "https://developers.fireblocks.com/reference/sub-statuses")],
  }),
  fuze: entry("Fuze · MENA Digital Asset Infrastructure", "https://fuze.finance", {
    fees: ["Upfront pre-confirmation FX spread and network fee quoted per transaction."],
    limits: ["Custom corporate allowlists and role-based transaction limits configured in admin portal."],
    delivery: { label: "Same-day & 24/7 stablecoin settlement", detail: "Fuze offers 24/7 stablecoin settlement and same-day local MENA rails alongside ACH, Fedwire and SWIFT." },
    extraSources: [src("Fuze · Transfer limits", "https://docs.fuze.finance/payment-apis")],
  }),
  highnote: entry("Highnote · US Card Issuing & Ledger", "https://highnote.com", {
    fees: ["Pay-as-you-go and custom enterprise issuing/processing schedules."],
    limits: ["Programmable real-time spend, velocity and MCC card controls per cardholder.", "Minimum reload and transfer amounts configured per issuing program."],
    delivery: { label: "Near real-time (push-to-card) to 1–3 business days", detail: "Highnote says push-to-card payouts settle near real-time while ACH and wire payouts take 1–3 business days." },
    extraSources: [src("Highnote · Transfer limits", "https://docs.highnote.com/docs/api-reference/enum")],
  }),
  immersve: entry("Immersve · Mastercard Stablecoin Issuing", "https://immersve.com", {
    fees: ["0 USD card issuance fee charged by Immersve (card network FX conversion fees may apply on non-USD spend)."],
    limits: ["Card spend and funding limits configured per issuing partner program and KYC level."],
    delivery: { label: "Real-time Mastercard authorisation", detail: "Immersve authorises USDC/USDT-backed Mastercard spending in real time via just-in-time funding." },
    extraSources: [src("Immersve · Transfer limits", "https://immersve.com/terms-and-conditions/eea/card-terms-of-use/")],
  }),
  lirium: entry("Lirium · Crypto-as-a-Service", "https://lirium.com", {
    fees: ["Institutional fee schedules governed by separate Master Terms & Conditions."],
    limits: ["Risk-based transaction and volume limits managed per partner program.", "Minimum operation amounts vary by asset and partner program."],
    delivery: { label: "Real-time internal ledger / on-chain", detail: "Lirium executes embedded crypto buy/sell/transfer flows in real time on its institutional ledger with on-chain settlement." },
    extraSources: [src("Lirium · Transfer limits", "https://lirium.readme.io/docs/error-codes")],
  }),
  mesh: entry("Mesh · Crypto Transfer & Payment Network", "https://www.meshconnect.com", {
    fees: ["Enterprise platform agreements; exchange and blockchain gas fees shown upfront in transfer preview."],
    limits: ["Session maxAmount caps and upstream exchange withdrawal limits apply.", "Minimum transfer amounts vary by asset, network, and upstream exchange."],
    delivery: { label: "Instant / on-chain settlement", detail: "Mesh executes direct exchange-to-wallet and stablecoin transfers at underlying on-chain settlement speed." },
    extraSources: [src("Mesh · Transfer limits", "https://mesh-40-znvb3h142as.mintlify.app/api-reference/transfers/get-details-of-asset")],
  }),
  mobee: entry("Mobee · Indonesia Fiat-Crypto Exchange", "https://mobee.io", {
    fees: ["IDR fiat bank withdrawal fee 8,000 IDR per transaction; crypto withdrawals carry dynamic blockchain gas."],
    limits: ["Minimum IDR withdrawal 28,000 IDR; maximum daily IDR withdrawal 330,000,000 IDR across all supported banks combined."],
    delivery: { label: "Local Indonesian bank clearing", detail: "Mobee settles IDR withdrawals to local Indonesian banks including BCA, Mandiri, BRI, Permata, CIMB and Bank Sahabat Sampoerna." },
    extraSources: [src("Mobee · Transfer limits", "https://mobee.com/en/app/help-center/withdraw/withdraw-fiat")],
  }),
  monavate: entry("Monavate · UK/EU EMI & BIN Sponsorship", "https://www.monavate.com", {
    fees: ["Bespoke EMI, vIBAN and Visa/Mastercard BIN sponsorship contracts."],
    limits: ["Transaction and card velocity limits configured per issuing program contract.", "Minimum load amount configured per issuing program."],
    delivery: { label: "Multi-currency FPS / SEPA / card rails", detail: "Monavate supports UK Faster Payments, SEPA, card settlement and stablecoin treasury rails." },
    extraSources: [src("Monavate · Transfer limits", "https://platform.sandbox.monavate.com/api-documentation/overview")],
  }),
  moorwand: entry("Moorwand · UK/EEA Issuing & Banking", "https://www.moorwand.com", {
    fees: ["Program-specific Fees & Limits Schedule agreed per fintech client."],
    limits: ["Card and IBAN velocity limits defined in each program's Fees & Limits Schedule."],
    delivery: { label: "Instant (FPS/SEPA Instant) to 1–2 business days", detail: "Moorwand settles UK Faster Payments and SEPA Instant in seconds and standard bank clearing in 1–2 business days." },
    extraSources: [src("Moorwand · Transfer limits", "https://moorwand.com/terms-and-conditions/")],
  }),
  "n-exchange": entry("N.exchange · Non-Custodial Swaps", "https://n.exchange", {
    fees: ["2%–3% service fee built into standard swap quotes (0 bps promotional/tier rate on select stablecoin-to-stablecoin pairs)."],
    limits: ["Live per-pair minimum and maximum swap amounts shown upfront on the quote screen.", "Minimum swap size varies by asset pair and network on the quote screen."],
    delivery: { label: "Minutes (on-chain swap)", detail: "N.exchange dispatches swapped digital assets directly to the destination wallet within minutes after deposit confirmation." },
    extraSources: [src("N.exchange · Transfer limits", "https://n.exchange/centralized-exchange")],
  }),
  opendue: entry("Due (OpenDue) · Global Stablecoin & Fiat Rails", "https://due.network", {
    fees: ["0 USD platform access fee; quote-based FX and transfer fees shown upfront with a 2-minute rate lock."],
    limits: ["Dynamic transaction caps based on verification tier and payment rail.", "Minimums and limits vary by corridor, payment rail, and verification tier."],
    delivery: { label: "Near-instant (local/stablecoins) to 1–5 business days (SWIFT)", detail: "Due says SEPA, ACH, FPS, SPEI, PIX and stablecoins clear near-instantly to same day, while SWIFT takes 1–5 business days." },
    extraSources: [src("Due (OpenDue) · Transfer limits", "https://www.opendue.com/legal/t-n-c-due-network-sl")],
  }),
  parfin: entry("Parfin · Institutional Custody & Web3", "https://www.parfin.io", {
    fees: ["Custom enterprise custody and Rayls institutional infrastructure agreements."],
    limits: ["Institutional custody and settlement limits configured per enterprise mandate."],
    delivery: { label: "Real-time institutional settlement", detail: "Parfin and Rayls execute institutional digital-asset transfers and liquidity settlements in real time." },
  }),
  paycaddy: entry("PayCaddy · LatAm BaaS & Issuing", "https://www.paycaddy.com", {
    fees: ["Custom LatAm BaaS and card-issuing enterprise quotes."],
    limits: ["Card and transfer velocity limits configured per LatAm BaaS partner program."],
    delivery: { label: "Instant (cards/local rails) to 1–2 business days", detail: "PayCaddy processes card authorisations in real time and settles LatAm local bank transfers within 1–2 business days." },
    extraSources: [src("PayCaddy · Transfer limits", "https://paycaddy.com/en/products/bespoke.html")],
  }),
  "peoples-group": entry("Peoples Group · Canadian Banking & BaaS", "https://www.peoplesgroup.com", {
    fees: ["Product-specific fee schedules published per personal account or BaaS program."],
    limits: ["Discretionary EFT transfer limits configured per account profile."],
    delivery: { label: "1–3 business days (EFT)", detail: "Peoples Group says Canadian Electronic Funds Transfers (EFT) typically settle within 1–3 business days." },
    extraSources: [src("Peoples Group · Transfer limits", "https://www.peoplesgroup.com/assets/documents/Accounts-Terms-Conditions/PBC-Account-Terms-and-Conditions-Jan-11-2027-Revisions-EN-REV.pdf")],
  }),
  "pomelo-la": entry("Pomelo · LatAm Card Issuing", "https://pomelo.la", {
    fees: ["Negotiated LatAm card issuing, processing and BIN sponsorship contracts."],
    limits: ["Programmable per-card and program-level spending caps."],
    delivery: { label: "Automated daily settlement", detail: "Pomelo runs automated daily clearing and settlement across its LatAm issuing programs." },
    extraSources: [src("Pomelo · Transfer limits", "https://developers.pomelo.la/guides/card-product-core/core-de-credito/limit-and-available-balance")],
  }),
  scrypt: entry("Scrypt · Swiss Institutional OTC & Custody", "https://www.scrypt.swiss", {
    fees: ["Spread-based OTC/spot pricing with no hidden commissions, plus tiered AUC custody fees."],
    limits: ["Institutional block-trade limits tailored per VQF/FINMA-onboarded counterparty."],
    delivery: { label: "T+0 minutes (stablecoins) / local fiat & SWIFT", detail: "Scrypt settles stablecoins in T+0 minutes alongside local fiat and SWIFT bank rails." },
    extraSources: [src("Scrypt · Transfer limits", "https://scrypt.swiss/custody")],
  }),
  stablecore: entry("Stablecore · Bank Digital Asset Platform", "https://www.stablecore.com", {
    fees: ["Enterprise bank and credit-union platform agreements."],
    limits: ["Transaction and custody limits configured per participating bank program."],
    delivery: { label: "Real-time core reconciliation", detail: "Stablecore reconciles digital asset and fiat positions directly into participating bank core ledgers in real time." },
    extraSources: [src("Stablecore · Transfer limits", "https://stablecore.com/products/stablecoins")],
  }),
  tether: entry("Tether · Direct USDt Issuance & Redemption", "https://tether.to", {
    fees: ["150 USDt non-refundable verification fee; 0.1% direct acquisition fee; redemption fee is the greater of 1,000 USD or 0.1%."],
    limits: ["100,000 USD minimum transaction size for direct USDt acquisition or redemption via tether.to."],
    delivery: { label: "Several days (wire settlement)", detail: "Tether says direct fiat wire settlements for minting and redemption typically take several business days." },
    extraSources: [src("Tether · Transfer limits", "https://tether.to/fees/")],
  }),
  thredd: entry("Thredd · Global Issuer Processing", "https://www.thredd.com", {
    fees: ["Setup fee, monthly minimum and per-account issuer processing program fees."],
    limits: ["Programmable real-time authorisation and spend rules configured per issuing program.", "Minimum transaction limits configured per issuing program and card limit group."],
    delivery: { label: "Real-time card authorisation", detail: "Thredd processes Visa and Mastercard card authorisations and tokenised payments in real time globally." },
    extraSources: [src("Thredd · Transfer limits", "https://cardsapidocs.thredd.com/v2/docs/introduction-to-card-limits")],
  }),
  webbank: entry("WebBank · US Banking & Partner Programs", "https://www.webbank.com", {
    fees: ["Free ACH direct deposits, ~25 USD outgoing domestic wires and 5 USD paper statements (partner fintech product schedules vary)."],
    limits: ["ACH and wire transfer limits configured per partner fintech banking program."],
    delivery: { label: "Same day (Fedwire) to 1–3 business days (ACH)", detail: "WebBank settles US Fedwire transfers same business day before cut-off and standard ACH transfers in 1–3 business days." },
    extraSources: [src("WebBank · Transfer limits", "https://www.webbank.com/rates-fees")],
  }),
  "a-place-in-the-sun-currency": entry("A Place in the Sun Currency · Overseas FX", "https://www.aplaceinthesun.com/currency", {
    fees: ["0 GBP commission; 0 GBP transfer fee above 30,000 GBP (5–10 GBP below 30,000 GBP; waived on Regular Payment Plans except 5 GBP under 300 GBP)."],
    limits: ["Handles transfers from under 2,000 GBP to 250,000 GBP+ with no rigid upper cap."],
    delivery: { label: "Same-day to 1–4 working days", detail: "A Place in the Sun Currency says EUR before midday, USD before 5 PM and GBP over 30,000 GBP settle same day; other currencies take 1–4 working days." },
  }),
  "cambridge-currencies": entry("Cambridge Currencies · Personal & Business FX", "https://cambridgecurrencies.com", {
    fees: ["0 GBP transfer, account setup, inactivity and receiving fees (revenue via FX spread margin)."],
    limits: ["No upper maximum transfer limit.", "Minimum transfer 5,000 GBP."],
    delivery: { label: "Same-day (major/SEPA) to 1–2 business days", detail: "Cambridge Currencies says major currencies and SEPA often settle same day, with standard international transfers taking 1–2 business days." },
  }),
  "caribe-express": entry("Caribe Express · Dominican Republic Transfers", "https://www.caribeexpress.com.do", {
    fees: ["6% commission on international transfers and 5% on national transfers; home delivery carries no extra delivery charge."],
    limits: ["No fixed standard send cap published (third-party pickup capped under 150 USD equivalent)."],
    delivery: { label: "Immediate (minutes)", detail: "Caribe Express says counter pickup and bank deposits in the Dominican Republic are available within minutes." },
    extraSources: [src("Caribe Express · Transfer limits", "https://caribeexpress.com.do/ayuda")],
  }),
  "cedar-money": entry("Cedar Money · B2B Emerging-Market FX", "https://cedar.money", {
    fees: ["All-inclusive guaranteed exchange-rate quotes with no hidden intermediary deductions."],
    limits: ["Minimums vary by corridor; B2B settlement caps scale with corporate KYB compliance profile."],
    delivery: { label: "Same or next business day (T+0 / T+1)", detail: "Cedar Money says cross-border B2B settlements complete same business day (T+0) or next business day (T+1)." },
  }),
  "currency-solutions": entry("Currency Solutions · Personal & Corporate FX", "https://www.currencysolutions.co.uk", {
    fees: ["Personal online: 10 GBP under 3,000 GBP and 0 GBP at 3,000 GBP+; Business standard transfers: 0 GBP fee (revenue via FX spread)."],
    limits: ["Online limits: 20,000 GBP/tx personal and 50,000 GBP/tx business (max 3/day); telephone dealer trades have no upper cap.", "Minimum transfer 1,000 GBP."],
    delivery: { label: "3–48 hours (SWIFT) / next-day (SEPA)", detail: "Currency Solutions says SEPA clears next day before 15:00 GMT and SWIFT transfers arrive in 3–48 hours." },
    extraSources: [src("Currency Solutions · Transfer limits", "https://www.currencysolutions.com/gbp/send-money-to-united-kingdom/")],
  }),
  "currency-transfer": entry("CurrencyTransfer · FX Marketplace", "https://www.currencytransfer.com", {
    fees: ["0 GBP platform or transfer fees (revenue via FCA-regulated partner FX spread)."],
    limits: ["5,000 GBP minimum transfer size with no upper maximum cap."],
  }),
  currencyflow: entry("CurrencyFlow · Transparent FX Transfers", "https://www.currencyflow.com", {
    fees: ["0 GBP transfer fees with a transparent 0.25%–0.40% FX margin (~0.25% at 200,000 GBP+)."],
    limits: ["No upper maximum transfer limit.", "No minimum transfer amount."],
    delivery: { label: "Same-day to 1–2 working days", detail: "CurrencyFlow says major-currency bank transfers typically settle same day or within 1–2 working days." },
    extraSources: [src("CurrencyFlow · Transfer limits", "https://www.currencyflow.com/business/international-supplier-payments")],
  }),
  fiberpay: entry("FiberPay · Polish Business Payments", "https://fiberpay.pl", {
    fees: ["Custom merchant pricing defined under each business Framework Agreement."],
    limits: ["Subject to Polish MIP statutory average monthly volume cap of 3,000,000 EUR."],
    delivery: { label: "Up to 2nd business day (D+2)", detail: "FiberPay says payment payouts settle up to the second business day (D+2)." },
  }),
  honeycoin: entry("HoneyCoin · Africa & Global B2B Payments", "https://honeycoin.app", {
    fees: ["Dynamic per-rail B2B fees, 0.5% flat stablecoin minting fee; virtual cards 0% on USD spend and up to 3% on non-USD FX."],
    limits: ["Virtual cards up to 10,000 USD/day; institutional OTC desk up to 5,000,000 USD/day.", "Minimums vary by country, currency, and payout method (e.g., 1 USD, 5 GHS, 10 KES, 100 NGN, 500 XOF)."],
    delivery: { label: "Real-time to T+1 business day", detail: "HoneyCoin says OTC settles same-day (T+0) and bank/mobile-money payouts settle real-time to T+1." },
    extraSources: [src("HoneyCoin · Transfer limits", "https://docs.honeycoin.app/docs/supported-countries-limits")],
  }),
  juicyway: entry("Juicyway · Multi-Currency Accounts", "https://juicyway.com", {
    fees: ["Flat per-transaction fees shown upfront with 0 USD monthly maintenance and 0 USD virtual card creation."],
    limits: ["Bank payouts up to 10,000,000 NGN (99.9M NGN upgraded), 50,000 CAD or 1,000,000 GBP FPS; stablecoins 100k/tx and 500k/day.", "Minimum transfer 100 NGN, 5 CAD (Interac), or 10 USDT/USDC."],
    delivery: { label: "Near-instant (NGN/Interac) to 1–30 min (crypto)", detail: "Juicyway says Nigerian NGN and Canadian Interac rails settle near-instantly and stablecoin transfers settle in 1–30 minutes." },
    extraSources: [src("Juicyway · Transfer limits", "https://docs.juicyway.com/transfers/overview")],
  }),
  kora: entry("Kora · Pan-African Payments API", "https://korahq.com", {
    fees: ["Per-merchant transaction fee schedule across African collection/payout rails plus flat Identity API check fees."],
    limits: ["Minimums vary by local African rail; merchant collection and payout caps scale from Tier 1 to Tier 3/Corporate under local central bank rules."],
    delivery: { label: "Instant or scheduled batch / T+1", detail: "Kora says local bank and mobile-money payouts execute instantly or on scheduled batch, with local card settlements at T+1." },
  }),
  "vfx-financial": entry("VFX Financial · Corporate & Personal FX", "https://www.vfxfinancial.com", {
    fees: ["0 GBP e-money redemption fee with transparent FX spreads quoted before execution."],
    limits: ["SEPA Instant up to 100,000 EUR per transfer; UK CHAPS uncapped.", "Minimum trade size 500 GBP."],
    delivery: { label: "Same business day (before 12:00 PM) or next day", detail: "VFX Financial says funded orders instructed before 12:00 PM settle same business day, otherwise on the next business day." },
    extraSources: [src("VFX Financial · Transfer limits", "https://vfxfinancial.com/support/faq")],
  }),
  // --- Global B2B Treasury, Regional Remittance & India LRS Leaders ---
  brex: entry("Brex · Business Accounts & Pricing", "https://www.brex.com/pricing", {
    fees: ["$0 outgoing domestic and international wire fees across 60+ currencies; FX conversion spread disclosed prior to confirmation."],
    limits: ["High corporate daily wire limits tailored to verified US business account balances and underwriting."],
    delivery: { label: "Same day to 2 business days", detail: "Local-rail payouts often arrive same day or next business day; international SWIFT wires take 1–3 business days." },
    extraSources: [src("Brex · Transfer limits", "https://www.brex.com/support/manage-business-account-balance")],
  }),
  ramp: entry("Ramp · Global Bill Pay", "https://ramp.com/bill-pay", {
    fees: ["$0 transfer fee on local-currency international vendor payments in 40+ currencies; USD SWIFT wires carry a flat $20 fee where applicable."],
    limits: ["Enterprise invoice payment limits configured by account administrators and balance availability."],
    delivery: { label: "1–3 business days", detail: "Local-rail vendor payouts typically arrive in 1–2 business days; SWIFT wires settle in 1–3 business days." },
    extraSources: [src("Ramp · Transfer limits", "https://support.ramp.com/bill-payment-methods-and-timelines/")],
  }),
  rho: entry("Rho · Pricing", "https://www.rho.co/pricing", {
    fees: ["$0 international wire fee with a published 1.00% FX conversion fee on non-USD wires."],
    limits: ["Corporate treasury wire limits set per US business account."],
    delivery: { label: "1–3 business days", detail: "International FX wires typically settle within 1–3 business days." },
    extraSources: [src("Rho · Transfer limits", "https://www.rho.co/help-center/payments/transfer-limits")],
  }),
  corpay: entry("Corpay Cross-Border · Solutions", "https://www.corpay.com/cross-border", {
    fees: ["Zero platform wire fee on standard corporate tiers with negotiated bespoke FX spreads across 145+ currencies."],
    limits: ["Built for mid-market and enterprise cross-border payment volumes with no rigid retail cap."],
    delivery: { label: "Same day to 2 business days", detail: "Local clearing rail payments settle same day to 1 business day; SWIFT payouts settle in 1–2 business days." },
  }),
  convera: entry("Convera · Global Business Payments", "https://convera.com/", {
    fees: ["B2B cross-border payouts across 140+ currencies and 200+ countries; pricing combines local/SWIFT rail fee and contracted FX spread."],
    limits: ["Supports commercial, payroll, supplier and institutional tuition transfers."],
    delivery: { label: "Same day to 2 business days", detail: "Local-rail payouts clear same day to 1 business day; SWIFT wires settle in 1–3 business days." },
  }),
  ebury: entry("Ebury · Business FX & Trade", "https://ebury.com/", {
    fees: ["0 standard online local payout fee; negotiated B2B FX spread across 130+ currencies including emerging markets."],
    limits: ["High corporate payment limits subject to KYB and credit/compliance review.", "Minimums vary by currency and corridor (25 USD to 1,000 USD equivalent on selected rails; none listed for major currencies)."],
    delivery: { label: "Same day to 2 business days", detail: "Local clearing payouts settle same day to 1 business day; emerging-market wires take 1–3 business days." },
    extraSources: [src("Ebury · Transfer limits", "https://ebury.com/digital-guides/mass-payments-client-cut-off-times")],
  }),
  ibanfirst: entry("iBanFirst · Pricing", "https://www.ibanfirst.com/pricing", {
    fees: ["Free SEPA EUR transfers; non-SEPA international wires typically carry a fixed wire fee plus a transparent FX spread."],
    limits: ["Designed for European SME cross-border trade with multi-currency IBANs."],
    delivery: { label: "Same day to 2 business days", detail: "SEPA transfers settle same day; international SWIFT payments with Payment Tracker typically arrive in 1–2 business days." },
    extraSources: [src("iBanFirst · Transfer limits", "https://info.ibanfirst.com/hubfs/Fees/iBanFirst_LTD_Pricing_Conditions_2026_12_UK.pdf")],
  }),
  sunrate: entry("Sunrate · Global B2B Payments", "https://www.sunrate.com/", {
    fees: ["Transparent B2B FX markups across 130+ currencies with local-rail payout options across APAC, Europe, UK and Americas."],
    limits: ["Commercial payment volumes subject to KYB underwriting."],
    delivery: { label: "Same day to 1–2 business days", detail: "Local-rail payouts settle within minutes to 1 business day; SWIFT wires take 1–2 business days." },
    extraSources: [src("Sunrate · Transfer limits", "https://help.sunrate.com/docs/how-do-i-withdraw-funds-to-my-bank-account-general")],
  }),
  starling: entry("Starling Bank · Send Money Abroad", "https://www.starlingbank.com/send-money-abroad/", {
    fees: ["0.40% published FX conversion fee plus £0.30 local delivery fee (or £5.50 for SWIFT transfers)."],
    limits: ["Available to UK personal and business GBP account holders across 35+ countries."],
    delivery: { label: "Same day to 3 business days", detail: "Local-network payouts typically arrive same day or next business day; SWIFT transfers take 1–3 business days." },
  }),
  tide: entry("Tide · International Payments", "https://www.tide.co/features/international-payments/", {
    fees: ["Transparent FX margin plus plan-dependent transfer fee for UK small businesses paying 150+ countries."],
    limits: ["Subject to Tide UK business account verification and daily Faster Payments / international limits."],
    delivery: { label: "Same day to 2 business days", detail: "Major-currency local payouts settle same day to 1 business day; SWIFT payouts take 1–3 business days." },
  }),
  paysera: entry("Paysera · Transfer Fees", "https://www.paysera.com/v2/en-GB/fees/transfer-fees", {
    fees: ["Free SEPA Instant EUR transfers for personal accounts; international non-SEPA transfers start from €7 plus FX conversion spread."],
    limits: ["Tiered limits based on KYC level across 30+ currencies in Europe, Baltics and CEE.", "No minimum payment transfer amount."],
    delivery: { label: "Seconds (SEPA Instant) to 1–3 business days", detail: "SEPA Instant settles in seconds; non-SEPA international transfers take 1–3 business days." },
    extraSources: [src("Paysera · Transfer limits", "https://www.paysera.com/v2/en/legal/app-terms")],
  }),
  koronapay: entry("KoronaPay Europe · Tariffs", "https://koronapay.com/transfers/europe/en/", {
    fees: ["Low fixed card/cash transfer commission (often €0.95 / £0.95 or zero-fee promotional corridors) plus live exchange-rate spread."],
    limits: ["Limit tiers expand after mobile photo-ID verification (up to €5,000–€15,000 per period depending on country)."],
    delivery: { label: "Instant to minutes", detail: "Card deposits and cash pickup across Europe, Turkey, CIS and Asia typically arrive within minutes." },
    extraSources: [src("KoronaPay Europe · Transfer limits", "https://koronapay.com/static/transfers/europe/documents/Terms_and_Conditions.pdf")],
  }),
  kambista: entry("Kambista · Peru FX", "https://kambista.com/", {
    fees: ["$0 platform transfer fee; revenue is built into the live USD↔PEN bid/ask spread (SBS-registered in Peru)."],
    limits: ["Supports both personal and RUC business transfers between Peruvian bank accounts (BCP, Interbank, BBVA, Scotiabank, BanBif).", "Minimum transaction 1 PEN / 1 USD."],
    delivery: { label: "15–25 minutes (BCP/Interbank)", detail: "Transfers via BCP and Interbank typically credit in 15–25 minutes; other Peruvian banks settle via interbank CCI within 1 business day." },
    extraSources: [src("Kambista · Transfer limits", "https://kambista.com/ayuda/")],
  }),
  enjaz: entry("Enjaz · Transfer fees", "https://www.enjaz.com/en/fees-and-charges", {
    fees: ["Enjaz Instant to Pakistan has no transfer fee in the Albilad app. Other app transfers range from SAR 0 to SAR 50 before VAT, depending on the destination and method."],
    extraSources: [src("Albilad · Enjaz Instant to Pakistan", "https://www.bankalbilad.com.sa/en/personal/enjaz/Pages/api-pakistan.aspx")],
    limits: ["Digital channels: up to 20,000 SAR per day and 100,000 SAR per month by KYC tier (kiosks up to 11,000 SAR/transfer)."],
    tax: ["15% Saudi VAT applies to the remittance transfer fee."],
    delivery: { label: "Minutes to 1 business day", detail: "Direct bank deposits and Western Union cash pickup from Saudi Arabia typically arrive within minutes to 1 business day." },
  }),
  "al-fardan-exchange": entry("Al Fardan Exchange · AlfaPay", "https://alfardanexchange.com/", {
    fees: ["AED 15 + 5% VAT standard AlfaPay app transfer fee in the UAE (QAR 15 in Qatar) plus exchange-rate spread."],
    limits: ["Online transfers: up to 100,000 AED per transaction (Aani instant rail 5,000–50,000 AED/day)."],
    tax: ["5% UAE VAT applies to the transfer service fee."],
    delivery: { label: "Minutes to 1–2 business days", detail: "Instant corridors credit within minutes; standard international bank deposits settle in 1–2 business days." },
    extraSources: [src("Al Fardan Exchange · Transfer limits", "https://alfardanexchange.com/faqs")],
  }),
  "gme-remit": entry("GME Remittance · Korea", "https://www.gmeremit.com/", {
    fees: ["From KRW 5,000 flat transfer fee plus KRW exchange-rate spread across 200+ destination countries."],
    limits: ["Follows South Korean MOEF small-sum overseas remittance caps (up to USD 5,000 per transfer / USD 50,000 per year per provider)."],
    delivery: { label: "Minutes to 1 business day", detail: "Most Asian bank and cash-pickup corridors credit within minutes to same day." },
  }),
  bigpay: entry("BigPay · International Transfers", "https://www.bigpayme.com/", {
    fees: ["Corridor flat fee starting from MYR 5 (Malaysia) or SGD 3 (Singapore) plus live exchange-rate spread."],
    limits: ["Subject to BNM/MAS e-wallet daily and monthly remittance caps."],
    delivery: { label: "Minutes to 1 business day", detail: "Major Asian corridors (INR, IDR, PHP, BDT, NPR, SGD) often arrive within minutes to same day." },
    extraSources: [src("BigPay · Transfer limits", "https://bigpaysupport.zendesk.com/hc/en-us/articles/6866123437709--Account-What-Are-My-BigPay-Account-Limits")],
  }),
  pesa: entry("Pesa · Zero-Fee Transfers", "https://www.pesa.co/", {
    fees: ["0 upfront transfer fee across supported Canada, UK, US and European corridors; margin is built into the live exchange rate."],
    limits: ["Verification tiers unlock higher daily and monthly remittance limits."],
    delivery: { label: "Minutes", detail: "Pesa says transfers to Nigeria, Kenya, Ghana, India, Pakistan and major banks typically settle within minutes." },
    extraSources: [src("Pesa · Transfer limits", "https://www.pesa.co/our-terms-and-conditions")],
  }),
  deel: entry("Deel · Pricing", "https://www.deel.com/pricing/", {
    fees: ["Monthly seat fee per contractor/EOR employee plus FX conversion spread (~1.5% typical) when withdrawing in local currency."],
    limits: ["Designed for global company payroll and contractor payouts across 150+ countries.", "Minimum withdrawal varies by payout method (10 USD local bank, 50 USD Payoneer, 100 USD SWIFT)."],
    delivery: { label: "Instant to 1–2 business days", detail: "Withdrawals to Wise, Revolut or local instant rails settle quickly; standard local bank payouts take 1–2 business days." },
    extraSources: [src("Deel · Transfer limits", "https://help.letsdeel.com/hc/en-gb/articles/14391381019537-About-Withdrawal-Fees-and-Withdrawal-Minimums")],
  }),
  barq: entry("barq · Saudi Remittance", "https://barq.com/", {
    fees: ["Promotional SAR 0 transfer fee on select major corridors plus SAR exchange-rate spread."],
    limits: ["Minimums vary by corridor; Saudi digital wallet international transfer caps scale by SAMA KYC tier in-app."],
    tax: ["15% Saudi VAT applies whenever a remittance fee is charged."],
    delivery: { label: "Minutes to 1 business day", detail: "Instant partner bank and wallet corridors settle in minutes." },
  }),
  "chipper-cash": entry("Chipper Cash · Transfers", "https://chippercash.com/", {
    fees: ["0 upfront transfer fee on standard peer/cross-border transfers; exchange-rate spread applies on currency conversion."],
    limits: ["Verification tiers determine daily/monthly send and receive caps across Africa, US and UK.", "Minimums vary by country and rail (e.g., 1,000 UGX Uganda withdrawal, 101 RWF Rwanda cash-out; 5 USD minimum on USD/GHS card funding)."],
    delivery: { label: "Instant to minutes", detail: "Wallet transfers settle instantly; local bank and mobile-money cash-outs arrive within minutes." },
    extraSources: [src("Chipper Cash · Transfer limits", "https://support.chippercash.com/en/articles/7320809-uganda-tariffs")],
  }),
  extravelmoney: entry("ExTravelMoney · Send Money Abroad", "https://www.extravelmoney.com/send-money-abroad/", {
    fees: ["From INR 500 + 18% GST bank/wire transfer fee; aggregates competing live quotes from RBI-authorised banks and AD-II exchange houses."],
    limits: ["Subject to India’s RBI Liberalised Remittance Scheme (LRS) cap of USD 250,000 per financial year per resident individual.", "Minimum transfer 250 USD."],
    tax: ["GST on currency conversion (RBI slab) and LRS Tax Collected at Source (TCS: 0% up to ₹10 lakh; 5%/20% above depending on purpose) apply."],
    delivery: { label: "12–48 working hours", detail: "SWIFT outward remittances typically credit overseas bank accounts within 1–2 business days." },
    extraSources: [src("ExTravelMoney · Transfer limits", "https://www.extravelmoney.com/wire-transfer/india-to-usa/")],
  }),
  "orient-exchange": entry("Orient Exchange · Outward Remittance", "https://www.orientexchange.in/send-money-abroad", {
    fees: ["INR 500 + 18% GST flat outward wire fee plus wholesale TT selling margin."],
    limits: ["Up to USD 250,000 per financial year under RBI LRS."],
    tax: ["Indian GST on forex conversion and applicable LRS TCS apply."],
    delivery: { label: "1–2 business days", detail: "Verified outward SWIFT transfers typically settle within 24–48 working hours." },
  }),
  "thomas-cook-india": entry("Thomas Cook India · Send Money Abroad", "https://www.thomascook.in/foreign-exchange/send-money-abroad", {
    fees: ["From INR 750 + 18% GST outward wire fee plus Thomas Cook TT selling exchange rate."],
    limits: ["Up to USD 250,000 per financial year under RBI LRS."],
    tax: ["Indian GST on forex conversion and applicable LRS TCS apply."],
    delivery: { label: "1–3 business days", detail: "International wire transfers settle in 1–3 business days after KYC and funding." },
  }),
  "unimoni-india": entry("Unimoni India · Send Money Abroad", "https://www.unimoni.in/send-money-abroad.php", {
    fees: ["From INR 500 + 18% GST outward wire fee plus Unimoni TT selling exchange rate."],
    limits: ["Up to USD 250,000 per financial year under RBI LRS."],
    tax: ["Indian GST on forex conversion and applicable LRS TCS apply."],
    delivery: { label: "1–2 business days", detail: "Outward wire remittances typically settle within 1–2 business days." },
  }),
  "axis-bank": entry("Axis Bank · Outward Remittance", "https://www.axisbank.com/retail/forex/outward-remittance", {
    fees: ["From INR 500 + 18% GST online outward SWIFT wire fee plus Axis Bank TT selling rate and optional OUR correspondent fee."],
    limits: ["No minimum on inward remittances (no RBI upper cap on inward credits); outward personal transfers up to USD 250,000 per financial year under RBI LRS (online daily cap varies by account tier)."],
    tax: ["Indian GST on forex conversion and applicable LRS TCS apply."],
    delivery: { label: "1–3 business days", detail: "International SWIFT remittances settle within 1–3 business days." },
  }),
  "indusind-bank": entry("IndusInd Bank · IndusFastRemit", "https://www.indusind.com/in/en/personal/remittances/indus-fast-remit.html", {
    fees: ["From INR 500 + 18% GST outward wire fee plus IndusFastRemit FX rate."],
    limits: ["No minimum on inward remittances; outward transfers open to resident individuals from any Indian bank under RBI LRS (up to USD 250,000/FY)."],
    tax: ["Indian GST on forex conversion and applicable LRS TCS apply."],
    delivery: { label: "1–2 business days", detail: "Verified outward wire transfers settle within 1–2 business days." },
  }),
  flywire: entry("Flywire · Global Payments", "https://www.flywire.com/", {
    fees: ["0 Flywire transfer fee on local-currency bank transfers; FX margin is embedded in the guaranteed institutional rate."],
    limits: ["Supports full university tuition, healthcare and B2B invoice amounts across 240+ countries.", "Minimum payment 50 USD (or equivalent; may vary by institution, country, and payment method)."],
    tax: ["For Indian LRS education senders, applicable TCS (0% up to ₹10 lakh; 0.5% education loan / 5% self-funded above) is collected via the Indian partner bank."],
    delivery: { label: "2–3 business days", detail: "Funds are tracked end-to-end and typically delivered to the receiving institution within 2–3 business days." },
    extraSources: [src("Flywire · Transfer limits", "https://help.flywire.com/hc/en-us/articles/360012918174-Is-there-a-limit-on-how-much-money-I-can-send")],
  }),
  remit2any: entry("Remit2Any (Xpat) · US to India", "https://www.remit2any.com/", {
    fees: ["$0 transfer fee on standard US ACH transfers to India; pricing is reflected in the live USD/INR rate."],
    limits: ["Tiered US sending limits after identity and bank verification."],
    delivery: { label: "1–3 business days", detail: "US ACH transfers typically credit Indian bank accounts within 1–3 business days." },
    extraSources: [src("Remit2Any (Xpat) · Transfer limits", "https://xpat.money/help")],
  }),
  "ace-money-transfer": entry("ACE Money Transfer · International Remittance", "https://acemoneytransfer.com/", {
    fees: ["Often £0/€0 on eligible Pakistan transfers (and first-transfer promos); standard corridors start from £1.99/€1.99 plus FX spread."],
    limits: ["FCA-regulated limits expand with ID and source-of-funds verification."],
    delivery: { label: "Minutes to 1 business day", detail: "Bank deposits and cash pickups to Pakistan, India, Nigeria, Bangladesh, Ghana and Philippines often arrive within minutes." },
    extraSources: [src("ACE Money Transfer · Transfer limits", "https://acemoneytransfer.com/files/Fees_and_Commissions_-_Transparancy_ACE.pdf")],
  }),
  zendt: entry("Zendt · Global accounts", "https://www.zendtpayments.com/pricing", {
    fees: ["0.5% including GST on supported local and SWIFT deposits. No FX markup. FIRA is free."],
    limits: ["Minimums vary by account; single export collections governed by RBI PA-CB ceiling of ₹25 lakh per transaction and partner bank KYB limits."],
    tax: ["Zendt includes GST in the 0.5% global account fee. The 2.9% fee for international card payment links excludes GST."],
    delivery: { label: "Next working day", detail: "Incoming business export payments settle into your Indian bank account by the next working day with free e-FIRA." },
  }),
  "dodo-payments": entry("Dodo Payments · Pricing", "https://dodopayments.com/", {
    fees: ["Merchant-of-Record transaction fee + international payout settlement fee."],
    limits: ["Minimum checkout 0.50 USD (1 USD subscriptions, ₹5 INR); minimum merchant payout threshold 50 USD (default 100 USD); custom maximum cart limits configurable per merchant."],
    delivery: { label: "Scheduled payouts (1–3 business days)", detail: "Merchant payouts settle to local bank accounts on scheduled payout cycles." },
  }),
  // --- Global Stablecoin Cash-Out Exchanges ---
  kraken: entry("Kraken Pro · Fees & Cash Withdrawals", "https://www.kraken.com/pro/fees", {
    fees: ["Entry-level Kraken Pro spot taker fee 0.20% (volume-tiered lower); local bank withdrawals: $0 ACH, €1 SEPA, £1.95 FPS, A$0 NPP, CHF 1 SIC, 0.35% CAD EFT."],
    limits: ["Minimums: 1 USD (ACH), 2 EUR (SEPA), 5 GBP (FPS), 50 CAD (EFT), 5 AUD, 2 CHF, 1,000 JPY; Intermediate/Pro verification supports up to $100,000–$10,000,000/day in fiat withdrawals."],
    delivery: { label: "Minutes (FPS/SEPA Instant) to 1–3 business days", detail: "UK Faster Payments and AUD transfers settle quickly; SEPA/ACH/EFT take 0–5 business days." },
  }),
  bitvavo: entry("Bitvavo · Fees", "https://bitvavo.com/en/fees", {
    fees: ["Entry-level spot taker fee 0.25% (maker 0.15%, volume-tiered lower); €0 SEPA EUR bank withdrawal fee."],
    limits: ["Minimum EUR withdrawal 1 EUR (5 EUR min spot trade); daily SEPA withdrawal limits scale by verified EEA KYC tier."],
    delivery: { label: "Minutes (SEPA Instant) to 1 business day", detail: "EUR withdrawals to SEPA Instant banks arrive in minutes; standard SEPA arrives within 1 business day." },
  }),
  gemini: entry("Gemini ActiveTrader · Fees", "https://www.gemini.com/fees/activetrader-fee-schedule", {
    fees: ["ActiveTrader entry-level taker fee 0.40% (maker 0.20%); $0 standard US ACH bank withdrawal fee."],
    limits: ["Minimum USD withdrawal 1 USD (no wire minimum on verified accounts); high verified ACH/wire caps across all 50 US states (including New York)."],
    delivery: { label: "1–3 business days (ACH)", detail: "US ACH withdrawals settle in 1–3 business days; US domestic wires settle same/next business day." },
  }),
  binance: entry("Binance · Spot Trading & Fiat Fees", "https://www.binance.com/en/fee/trading", {
    fees: ["0.10% standard spot taker fee (lower with BNB/VIP tiers); local fiat rail fees vary (€1 SEPA, R$3.50 PIX, 0 TRY/MXN/COP/ARS)."],
    limits: ["Minimums vary by fiat rail (e.g. 2 EUR SEPA, 100 TRY, 1,000 ARS); high global fiat withdrawal caps scale with KYC/VIP tier."],
    delivery: { label: "Minutes (PIX/SPEI/FAST) to 1–2 business days", detail: "PIX, SPEI, TRY FAST and ARS CVU withdrawals typically arrive in minutes." },
  }),
  buda: entry("Buda.com · Commissions", "https://www.buda.com/comisiones", {
    fees: ["0.80% entry-level taker fee (0.40% maker, tiered lower by 30-day volume); 0 local bank withdrawal fee in CLP, COP and PEN."],
    limits: ["Minimum withdrawal 5,000 CLP / 20 PEN / 1,000 ARS; monthly fiat withdrawal caps scale by verified KYC level across Chile, Colombia, Peru and Argentina."],
    delivery: { label: "Minutes to 1 business day", detail: "Local bank withdrawals settle same day or within 1 business day." },
  }),
  luno: entry("Luno · Fees & Markets", "https://www.luno.com/en/countries", {
    fees: ["0.60% entry-level Exchange taker fee (volume-tiered down to 0.03%); R0 ZAR EFT withdrawal, NGN 200 Nigerian bank withdrawal."],
    limits: ["Minimum withdrawal 50 ZAR / 1,000 NGN; FSCA-licensed tiered KYC levels determine fiat withdrawal caps."],
    delivery: { label: "Minutes to 1 business day", detail: "South African EFT and Nigerian local bank payouts settle same day to 1 business day." },
  }),
  indodax: entry("Indodax · Fees", "https://indodax.com/fees", {
    fees: ["~0.31% all-in spot taker fee (includes Indonesian crypto VAT/PPh taxes) plus IDR 12,500–25,000 local bank withdrawal fee."],
    tax: ["Indonesian final crypto income tax (PPh) and VAT are collected directly on Indodax trades."],
    delivery: { label: "Minutes to same day", detail: "BI-FAST / local Indonesian bank withdrawals typically arrive within minutes to same day." },
    limits: ["Minimum IDR withdrawal 100,000 IDR; up to 1,000,000,000 IDR/day for verified Indonesian citizens (250,000,000 IDR/day for expatriates)."],
  }),
  bitkub: entry("Bitkub · Trading & Withdrawal Fees", "https://www.bitkub.com/fee/cryptocurrency", {
    fees: ["0.25% flat spot trading fee plus THB 20 flat local Thai bank withdrawal fee."],
    limits: ["Minimum THB withdrawal 20 THB; Thai SEC-licensed KYC tiers up to THB 2,000,000+ per day."],
    delivery: { label: "Minutes to same day", detail: "Withdrawals to linked Thai bank accounts typically arrive within minutes." },
  }),
  "independent-reserve": entry("Independent Reserve · Fees", "https://www.independentreserve.com/fees", {
    fees: ["0.50% entry-level brokerage fee (tiered down to 0.02%); $0 AUD NPP, $0 SGD FAST, $0 NZD bank withdrawal."],
    limits: ["Minimum withdrawal 5 AUD / 10 SGD / 10 NZD; MAS/AUSTRAC-verified personal & institutional withdrawal limits scale by tier."],
    delivery: { label: "Minutes (NPP/FAST) to 1–2 business days", detail: "AUD NPP and SGD FAST withdrawals typically arrive within minutes to 1 business day." },
  }),
  "btc-markets": entry("BTC Markets · Fees", "https://www.btcmarkets.net/fees", {
    fees: ["0.85% entry-level spot taker fee (volume-tiered down to 0.10%); A$0 Osko/NPP bank withdrawal fee."],
    limits: ["Minimum AUD withdrawal 5 AUD; daily Osko/NPP and bank withdrawal limits scale by AUSTRAC verification tier."],
    delivery: { label: "Minutes (Osko/NPP) to 1 business day", detail: "Osko/NPP withdrawals to Australian banks settle in minutes to 1 business day." },
  }),
  coinjar: entry("CoinJar Exchange · Fees", "https://support.coinjar.com/hc/en-us/articles/202964015-CoinJar-Exchange-Fees", {
    fees: ["0.10% entry-level Exchange taker fee (0.00% maker); A$0 NPP and £0 UK Faster Payments withdrawal."],
    limits: ["Minimum withdrawal 5 AUD / 5 GBP; FCA/AUSTRAC daily withdrawal limits scale by account verification tier."],
    delivery: { label: "Minutes", detail: "AUD NPP and UK Faster Payments withdrawals typically arrive within minutes." },
  }),
  upbit: entry("Upbit · Fee Guide", "https://upbit.com/service_center/guide", {
    fees: ["0.05% KRW market spot trading fee plus KRW 1,000 flat Kbank withdrawal fee."],
    limits: ["Minimum KRW withdrawal 5,000 KRW; requires a Korean real-name Kbank account with high verified daily KRW withdrawal limits."],
    delivery: { label: "Minutes", detail: "KRW withdrawals to linked Kbank accounts typically arrive within minutes." },
  }),
  bithumb: entry("Bithumb · Fee Information", "https://www.bithumb.com/react/info/fee-info", {
    fees: ["0.04% KRW market spot trading fee plus KRW 1,000 flat bank withdrawal fee."],
    limits: ["Minimum KRW withdrawal 5,000 KRW; daily KRW withdrawal caps scale by verified Korean real-name bank account tier."],
    delivery: { label: "Minutes", detail: "KRW withdrawals to linked Korean bank accounts typically arrive within minutes." },
  }),
  coinone: entry("Coinone · Fees", "https://coinone.co.kr/info/fee", {
    fees: ["0.20% KRW market spot trading fee plus KRW 1,000 flat KakaoBank withdrawal fee."],
    limits: ["Minimum KRW withdrawal 5,000 KRW; daily KRW withdrawal limits scale by verified Korean real-name KakaoBank account tier."],
    delivery: { label: "Minutes", detail: "KRW withdrawals to KakaoBank typically arrive within minutes." },
  }),
  bitoasis: entry("BitOasis · Fees", "https://bitoasis.net/en/fees", {
    fees: ["0.50% Pro entry-level taker fee (0.25% maker, volume-tiered lower); AED 0 / SAR 0 bank withdrawal on eligible tiers."],
    limits: ["Minimum withdrawal 100 AED / 100 SAR; VARA-licensed daily and weekly fiat limits scale with MENA KYC verification tier."],
    delivery: { label: "1–2 business days", detail: "AED and SAR local bank withdrawals typically settle in 1–2 business days." },
  }),
  neema: entry("Neema · Israel International Transfers", "https://www.getneema.com", {
    fees: ["Flat ILS transfer fee starting around 20 ILS (~0–25 ILS by corridor) plus upfront FX rate locked in-app before sending."],
    limits: ["Israeli fintech regulated by the Capital Market Authority; per-transfer and monthly caps depend on passport/ID verification tier.", "Minimums vary by destination country and payout method (e.g., 10 USD Nigeria/Georgia, 1 USD Ukraine, 10 BRL Brazil bank / 1,000 BRL PIX)."],
    delivery: { label: "Minutes to 1 business day", detail: "Transfers from Israel to Philippines, India, Thailand, Sri Lanka and 100+ destinations typically arrive within minutes to 1 business day." },
    extraSources: [src("Neema · Transfer limits", "https://help.getneema.com/en/articles/8282163-what-are-the-general-limits-for-international-transfers-via-neema")],
  }),
  "max-maicoin": entry("MAX Exchange (MaiCoin) · Fees", "https://max.maicoin.com/docs/fees", {
    fees: ["0.15% entry-level spot taker fee (0.05% maker, lower with MAX token / volume tiers); NT$15 flat TWD bank withdrawal."],
    limits: ["Minimum TWD withdrawal 100 TWD; daily TWD withdrawal caps scale with Taiwan FSC AML Level 2 bank-bound verification."],
    delivery: { label: "Minutes to 1 business day", detail: "TWD withdrawals to bound local Taiwanese bank accounts settle within minutes to 1 business day." },
  }),
  quidax: entry("Quidax · Fees", "https://support.quidax.com/hc/en-us/articles/360004386614-Quidax-Fees", {
    fees: ["0.10% order-book spot taker fee (0.00% maker on select pairs); ~NGN 100 flat local Nigerian bank withdrawal fee."],
    limits: ["Minimum NGN withdrawal 1,000 NGN; SEC Nigeria provisionally licensed daily NGN withdrawal caps scale with KYC tier."],
    delivery: { label: "Minutes to same day", detail: "NGN bank payouts to Nigerian accounts typically settle within minutes to same day." },
  }),
  bybit: entry("Bybit · Spot Trading Fees", "https://www.bybit.com/en/help-center/article/Trading-Fee-Structure", {
    fees: ["0.10% entry-level spot maker/taker fee (lower on VIP tiers); EUR SEPA €1, BRL PIX R$0, PLN bank withdrawal 0–low flat fee."],
    limits: ["Minimums vary by fiat rail (e.g. 2 EUR SEPA, 50 PLN); daily fiat withdrawal caps scale with KYC/VIP verification tier."],
    delivery: { label: "Minutes to 1 business day", detail: "PIX and SEPA Instant / ZEN payouts typically arrive within minutes to 1 business day." },
  }),
  foxbit: entry("Foxbit · Taxas", "https://foxbit.com.br/taxas/", {
    fees: ["0.50% entry-level spot taker fee (0.25% maker); R$0 PIX deposit and withdrawal fee."],
    limits: ["Minimums vary by rail; BRL PIX daily and monthly withdrawal limits scale with verified CPF KYC tier."],
    delivery: { label: "Seconds to minutes", detail: "BRL PIX withdrawals settle 24/7 within seconds to minutes." },
  }),
  ndax: entry("NDAX · Fees", "https://ndax.io/en/fees", {
    fees: ["0.20% flat spot buy/sell trading fee; CAD 1.50 Interac e-Transfer / CAD 4.99 EFT withdrawal fee."],
    limits: ["Minimum CAD withdrawal 50 CAD; daily Interac and EFT withdrawal limits scale with FINTRAC verification tier."],
    delivery: { label: "Minutes (Interac) to 1–2 business days", detail: "Interac e-Transfer withdrawals arrive in minutes; EFT settles in 1–2 business days." },
  }),
  "ctbc-bank": entry("CTBC Bank Taiwan · Outward Remittance", "https://www.ctbcbank.com/", {
    fees: ["From TWD 600 online outward wire + telegraph fee (discounted vs branch); CTBC FX selling rate applies."],
    limits: ["Individual annual TWD FX settlement quota USD 5,000,000 under Central Bank of China (Taiwan) rules; declarations apply ≥ TWD 500,000."],
    delivery: { label: "1–3 business days (SWIFT)", detail: "International SWIFT wires from Taiwan typically credit beneficiary banks in 1–3 business days." },
    extraSources: [src("CTBC Bank Taiwan · Transfer limits", "https://service.ctbcbank.com/FAQ/Page01?kmid=4709")],
  }),
  "esun-bank": entry("E.SUN Bank Taiwan · Outward FX", "https://www.esunbank.com/", {
    fees: ["From TWD 500 online outward SWIFT wire fee plus E.SUN spot selling rate."],
    limits: ["Follows Taiwan CBC FX settlement caps; supports digital outward wires and PayPal Taiwan withdrawals.", "Minimums vary by rail and currency: PayPal withdrawals 100 TWD / 300 JPY / 3 USD eq. to E.SUN (500 TWD / 50 USD eq. to other banks); digital FX buy/sell 1,000 TWD eq."],
    delivery: { label: "1–3 business days (SWIFT)", detail: "Outward SWIFT transfers settle in 1–3 business days." },
    extraSources: [src("E.SUN Bank Taiwan · Transfer limits", "https://www.esunbank.com/zh-tw/about/faq/content?q=paypal/026")],
  }),
  "cathay-united-bank": entry("Cathay United Bank · Outward FX", "https://www.cathaybk.com.tw/", {
    fees: ["From TWD 600 online outward wire + cable charge plus Cathay FX board selling rate."],
    limits: ["CBC FX reporting applies for daily FX settlements ≥ TWD 500,000.", "Minimums vary by rail: 10 USD equivalent for online FX outward wire; 3,000 TWD for CUBE App Visa cross-border remittance."],
    delivery: { label: "1–3 business days (SWIFT)", detail: "International SWIFT wires typically settle within 1–3 business days." },
    extraSources: [src("Cathay United Bank · Transfer limits", "https://www.cathaybk.com.tw/cathaybk/promo/event/exchange/product/cub_vda/index.html")],
  }),
  "bank-of-taiwan": entry("Bank of Taiwan · Outward FX", "https://www.bot.com.tw/", {
    fees: ["From TWD 400 online outward wire + telegraph charge at Bank of Taiwan benchmark spot selling rates."],
    limits: ["CBC FX settlement quota USD 5,000,000/yr for Taiwan resident individuals."],
    delivery: { label: "1–3 business days (SWIFT)", detail: "Outward SWIFT wire remittances typically arrive in 1–3 business days." },
    extraSources: [src("Bank of Taiwan · Transfer limits", "https://www.bot.com.tw/Images/File/GetFileId/1016a861-8946-424e-b3a4-d319906baaaf")],
  }),
  "cib-egypt": entry("CIB Egypt · Outward SWIFT", "https://www.cibeg.com/", {
    fees: ["0.20%–0.30% outward transfer commission (min ~$15–$20 eq.) + SWIFT cable charge."],
    limits: ["Subject to Central Bank of Egypt outward FX rules and supporting purpose documents."],
    delivery: { label: "2–4 business days (SWIFT)", detail: "CBE-approved international SWIFT transfers settle in 2–4 business days." },
    extraSources: [src("CIB Egypt · Transfer limits", "https://www.cibeg.com/-/media/project/downloads/fees-and-charges/business-english/transfer---remittance.pdf")],
  }),
  "nbe-egypt": entry("National Bank of Egypt · Outward SWIFT", "https://www.nbe.com.eg/", {
    fees: ["0.15%–0.25% transfer commission + SWIFT cable charge; NBE daily FX selling rate applies."],
    limits: ["Outward transfers require CBE-compliant purpose proof (tuition, medical, trade)."],
    delivery: { label: "2–5 business days (SWIFT)", detail: "International SWIFT wires typically settle within 2–5 business days." },
    extraSources: [src("National Bank of Egypt · Transfer limits", "https://www.nbe.com.eg/AssetsManager/63b689d2-0d75-4d08-a9fe-23fe5cba4660.pdf")],
  }),
  "banque-misr": entry("Banque Misr · Outward Wire", "https://www.banquemisr.com/", {
    fees: ["0.20% outward wire commission + SWIFT cable fee plus Banque Misr FX selling rate."],
    limits: ["Subject to Central Bank of Egypt outward remittance eligibility and documentation."],
    delivery: { label: "2–5 business days (SWIFT)", detail: "International SWIFT transfers settle within 2–5 business days." },
    extraSources: [src("Banque Misr · Transfer limits", "https://www.banquemisr.com/-/media/BM-Online/BM-Online-banking-transfer-limits-for-individuals-EN.ashx")],
  }),
  "attijariwafa-bank": entry("Attijariwafa Bank · Morocco Outward Transfer", "https://www.attijariwafabank.com/", {
    fees: ["From MAD 150 + VAT outward wire and SWIFT commission plus BAM-referenced FX selling rate."],
    limits: ["Governed by Morocco Office des Changes outward dotation and tuition/family assistance caps."],
    delivery: { label: "1–4 business days (SWIFT)", detail: "Outward international wires to Europe and global banks settle in 1–4 business days." },
    extraSources: [src("Attijariwafa Bank · Transfer limits", "https://publications.attijariwafabank.com/vd/selfcare/tarifs_vf.pdf")],
  }),
  "cih-bank": entry("CIH Bank · Morocco Outward FX", "https://www.cihbank.ma/", {
    fees: ["From MAD 120 + VAT international transfer commission plus CIH FX selling rate."],
    limits: ["Follows Office des Changes personal dotation and student/family transfer caps."],
    delivery: { label: "1–3 business days (SWIFT)", detail: "Outward international wires settle within 1–3 business days." },
    extraSources: [src("CIH Bank · Transfer limits", "https://www.cihbank.ma/themes/ciht/pdf/Tarification_particuliers_VF.pdf")],
  }),
  wafacash: entry("Wafacash · Morocco Remittance", "https://www.wafacash.com/", {
    fees: ["From MAD 80 tiered money-transfer fee plus corridor FX spread."],
    limits: ["Subject to Office des Changes outward personal transfer caps."],
    delivery: { label: "Minutes to 1 business day", detail: "Cash pickup and wallet remittances arrive in minutes; bank deposits in 1 business day." },
  }),
  "cash-plus-ma": entry("Cash Plus · Morocco Remittance", "https://www.cashplus.ma/", {
    fees: ["From MAD 80 tiered transfer fee plus corridor FX spread."],
    limits: ["Bank Al-Maghrib licensed payment institution; Office des Changes outward limits apply."],
    delivery: { label: "Minutes to 1 business day", detail: "Partner cash pickup and wallet payouts settle within minutes." },
    extraSources: [src("Cash Plus · Transfer limits", "https://www.cashplus.ma/services/transfert-argent-international")],
  }),
  vietcombank: entry("Vietcombank · Outward Wire", "https://www.vietcombank.com.vn/", {
    fees: ["0.20% outward SWIFT commission (min ~$5 eq.) + cable fee; Vietcombank FX selling rate applies."],
    limits: ["Subject to State Bank of Vietnam (SBV) outward remittance purpose rules."],
    delivery: { label: "1–3 business days (SWIFT)", detail: "SWIFT outward wires settle within 1–3 business days once SBV documents are verified." },
    extraSources: [src("Vietcombank · Transfer limits", "https://www.vietcombank.com.vn/-/media/Project/VCB-Sites/VCB/KHCN/Bieu-mau-Bieu-phi-KHCN/Bieu-phi/Chuyen-tien/Chuyen-tien-nuoc-ngoai/20240524-PL03-Bieu-phi-DV-chuyen-tien-di-NNg-Vn.pdf?ts=00010101000000")],
  }),
  techcombank: entry("Techcombank · Outward Wire", "https://techcombank.com/", {
    fees: ["0.15%–0.20% outward wire fee (waived on Priority tiers) plus Techcombank selling rate."],
    limits: ["SBV-approved purposes (tuition, medical, family support, trade) apply."],
    delivery: { label: "1–3 business days (SWIFT)", detail: "SWIFT outward wires settle within 1–3 business days." },
    extraSources: [src("Techcombank · Transfer limits", "https://techcombank.com/thong-tin/thong-bao/mien-phi-chuyen-tien-quoc-te-va-uu-dai-ty-gia-giao-dich-ngoai-te")],
  }),
  "bank-of-china": entry("Bank of China · Cross-Border Wire", "https://www.boc.cn/en/", {
    fees: ["0.10% (CNY 50–260) wire commission + CNY 150 cable fee plus BOC selling rate."],
    limits: ["SAFE individual annual FX conversion quota of USD 50,000 equivalent."],
    delivery: { label: "1–3 business days (SWIFT)", detail: "Outward international SWIFT wires typically credit in 1–3 business days." },
    extraSources: [src("Bank of China · Transfer limits", "https://www.boc.cn/en/custserv/bocnet/200905/t20090506_691101.html")],
  }),
  "icbc-china": entry("ICBC · China Outward SWIFT", "https://www.icbc.com.cn/en/", {
    fees: ["0.10% (CNY 50–260) wire commission + CNY 150 cable fee plus ICBC selling rate."],
    limits: ["SAFE individual annual FX quota of USD 50,000 equivalent."],
    delivery: { label: "1–3 business days (SWIFT)", detail: "Mobile and branch SWIFT transfers typically settle in 1–3 business days." },
    extraSources: [src("ICBC · Transfer limits", "https://www.icbc.com.cn/en/column/1438058479398305840.html")],
  }),
  "alipay-cn": entry("Alipay · Shangyin Cross-Border Remit", "https://global.alipay.com/", {
    fees: ["CNY 50 flat per-transfer remittance fee plus partner-bank FX selling rate."],
    limits: ["Mainland Chinese residents within SAFE USD 50,000 annual FX quota; per-transfer caps apply."],
    delivery: { label: "1–3 business days", detail: "Overseas bank deposits typically arrive within 1–3 business days." },
  }),
  "bdo-unibank": entry("BDO Unibank · Outward Wire", "https://www.bdo.com.ph/", {
    fees: ["From USD 15 (~PHP 850) outward SWIFT wire fee + Philippine Documentary Stamp Tax (DST)."],
    limits: ["BSP FX rules allow up to USD 500,000/day without supporting docs for non-trade personal transfers."],
    delivery: { label: "1–3 business days (SWIFT)", detail: "Outward telegraphic transfers typically arrive in 1–3 business days." },
    extraSources: [src("BDO Unibank · Transfer limits", "https://www.bdo.com.ph/personal/digital/limits-and-fees")],
  }),
  "bpi-ph": entry("BPI · Outward Wire", "https://www.bpi.com.ph/", {
    fees: ["From USD 15 (~PHP 850) outward SWIFT wire fee + DST; BPI FX selling rate applies."],
    limits: ["Subject to Bangko Sentral ng Pilipinas (BSP) outward FX guidelines."],
    delivery: { label: "1–3 business days (SWIFT)", detail: "Outward SWIFT wires typically credit within 1–3 business days." },
    extraSources: [src("BPI · Transfer limits", "https://www.bpi.com.ph/personal/bank/remit-and-transfer/send-money")],
  }),
  papara: entry("Papara · International Transfers", "https://www.papara.com/", {
    fees: ["From EUR 1 / ~TRY 35 flat international transfer fee plus upfront FX spread."],
    limits: ["CBRT-licensed Turkish e-money institution; monthly limits scale with verified NFC ID tier."],
    delivery: { label: "Minutes to 1 business day", detail: "European SEPA and UK FPS payouts typically settle within minutes to 1 business day." },
    extraSources: [src("Papara · Transfer limits", "https://www.papara.com/en/fees-and-limits")],
  }),
  "garanti-bbva": entry("Garanti BBVA · Turkey SWIFT", "https://www.garantibbva.com.tr/", {
    fees: ["From ~EUR/USD 18 mobile SWIFT fee + BSMV banking tax plus Garanti BBVA FX selling rate."],
    limits: ["Daily online SWIFT transfer caps configurable in Garanti BBVA Mobile.", "Minimum SWIFT transfer 0.01 USD (or 0.01 FX unit)."],
    delivery: { label: "1–3 business days (SWIFT)", detail: "Outward SWIFT wires settle within 1–3 business days." },
    extraSources: [src("Garanti BBVA · Transfer limits", "https://www.garantibbva.com.tr/en/digital-banking/transaction-limits-and-hours")],
  }),
  "kbank-th": entry("Kasikornbank K PLUS · International Transfer", "https://www.kasikornbank.com/", {
    fees: ["THB 250 flat K PLUS international transfer fee (frequent promotional discounts) plus KBank selling rate."],
    limits: ["Up to USD 49,999 equivalent per transaction/day on K PLUS for eligible BoT purposes."],
    delivery: { label: "Minutes to 1 business day", detail: "Most K PLUS international transfers arrive within minutes to 1 business day." },
    extraSources: [src("Kasikornbank K PLUS · Transfer limits", "https://www.kasikornbank.com/en/international-business/global-money-transfer/pages/international-transferviakplus.aspx")],
  }),
  kakaobank: entry("KakaoBank · Overseas Remittance", "https://www.kakaobank.com/", {
    fees: ["KRW 5,000 up to USD 5,000 eq. (KRW 10,000 above) with zero telegraph/intermediary fee on supported corridors."],
    limits: ["Subject to Korean Foreign Exchange Transactions Act annual USD 100,000 undocumented remittance cap.", "Minimums vary by destination country and currency (e.g., 50 EUR for 11 European countries)."],
    delivery: { label: "1–3 business days (minutes via WU)", detail: "Bank transfers settle in 1–3 business days; WU Fast Remittance arrives in minutes." },
    extraSources: [src("KakaoBank · Transfer limits", "https://m.kakaobank.com/Notices/view/19308")],
  }),
  landsbankinn: entry("Landsbankinn · International Transfer", "https://www.landsbankinn.is/en", {
    fees: ["From ISK 1,000 online foreign payment tariff (ISK) or ~EUR/USD 8 incoming/cross-border tariff plus Landsbankinn FX spread."],
    limits: ["Online daily foreign payment caps apply by verified Icelandic Kennitala customer tier."],
    delivery: { label: "1–3 business days", detail: "SEPA and international SWIFT payments typically settle in 1–3 business days." },
    extraSources: [src("Landsbankinn · Transfer limits", "https://www.landsbankinn.is/en/interest-rates-and-fees?tab=fees")],
  }),
  "arion-banki": entry("Arion Bank · Foreign Payments", "https://www.arionbanki.is/english/", {
    fees: ["From ISK 950 digital foreign payment tariff plus Arion Bank ISK exchange-rate margin."],
    limits: ["Configurable daily online transfer limits in Arion App / online banking."],
    delivery: { label: "1–3 business days", detail: "SEPA/SWIFT payments typically credit in 1–3 business days." },
    extraSources: [src("Arion Bank · Transfer limits", "https://www.arionbanki.is/en/individuals/individuals-cards/swift")],
  }),
  "bank-of-georgia": entry("Bank of Georgia · International & SWIFT", "https://bankofgeorgia.ge/en", {
    fees: ["0.2% (min ~USD/EUR 12 / GEL 35) outward SWIFT tariff; instant inbound remittance credits via partners."],
    limits: ["Standard National Bank of Georgia FX and daily mBank digital caps apply."],
    delivery: { label: "Minutes (remit) to 1–3 days (SWIFT)", detail: "Partner remittances credit instantly in mBank; SWIFT wires take 1–3 business days." },
  }),
  "tbc-bank": entry("TBC Bank · Georgia SWIFT & Remit", "https://www.tbcbank.ge/web/en", {
    fees: ["0.2% (min ~USD/EUR 12 / GEL 35) outward SWIFT tariff plus TBC GEL FX rate."],
    limits: ["Per-transaction and daily limits configurable in TBC Mobile Bank."],
    delivery: { label: "Minutes (remit) to 1–3 days (SWIFT)", detail: "Inbound remittance codes convert instantly in app; SWIFT settles in 1–3 business days." },
    extraSources: [src("TBC Bank · Transfer limits", "https://tbcbank.ge/en/transfers")],
  }),
  "rico-express": entry("Rico Express · Caucasus Remittances", "https://www.rico.ge/en", {
    fees: ["From ~0.5%–1.0% Ricogram transfer tariff across Georgia, Armenia and Azerbaijan."],
    limits: ["Branch and corridor remittance limits apply per National Bank rules.", "No minimum transfer amount on RicoGram (service does not limit transfer amount)."],
    delivery: { label: "Instant to same day", detail: "Cash pickup and wallet/bank credits across Rico Express branches are typically available within minutes." },
    extraSources: [src("Rico Express · Transfer limits", "https://www.rico.ge/en/money-transfers/")],
  }),
  inecobank: entry("Inecobank · Armenia International Transfers", "https://www.inecobank.am/en", {
    fees: ["From ~AMD 5,000 (~USD 12) InecoMobile SWIFT transfer tariff plus AMD FX conversion rate."],
    limits: ["Account-tier limits apply under Central Bank of Armenia regulations."],
    delivery: { label: "1–3 business days (SWIFT)", detail: "International SWIFT wires settle in 1–3 business days; partner remittances faster." },
    extraSources: [src("Inecobank · Transfer limits", "https://www.inecobank.am/en/Individual/accounts/start/terms")],
  }),
  idram: entry("Idram · Armenia Wallet & Remit Payout", "https://www.idram.am/en/", {
    fees: ["0 AMD incoming wallet credit fee; partner sender charges and AMD FX conversion apply."],
    limits: ["Wallet tier caps scale with Bank of Armenia / Idram linked bank verification.", "Minimum transfer 100 AMD (1,000 AMD to Armenian bank cards/accounts)."],
    delivery: { label: "Instant", detail: "Credited instantly into verified Armenian Idram wallets." },
    extraSources: [src("Idram · Transfer limits", "https://www.idram.am/page/96?l=en")],
  }),
  "kapital-bank": entry("Kapital Bank · Birbank International", "https://www.kapitalbank.az/en", {
    fees: ["From ~0.3% (min ~AZN 25 / USD 15) Birbank international transfer fee plus AZN FX rate."],
    limits: ["Subject to Central Bank of Azerbaijan personal outward FX ceilings."],
    delivery: { label: "1–3 business days (minutes card-to-card)", detail: "Card-to-card remittances settle in minutes; SWIFT wires take 1–3 business days." },
    extraSources: [src("Kapital Bank · Transfer limits", "https://www.kapitalbank.az/en/money-transfers")],
  }),
  privatbank: entry("PrivatBank · Privat24 Remittances", "https://privatbank.ua/en", {
    fees: ["From 0.5%–1.0% Privat24 international card/remittance tariff plus UAH FX rate."],
    limits: ["Subject to NBU wartime/currency control caps on UAH outward vs unrestricted inbound credits.", "Minimum urgent transfer 1 USD / 1 EUR / 1 UAH (Western Union 4 USD / 4 EUR)."],
    delivery: { label: "Minutes to 1–2 business days", detail: "Inbound SWIFT/SEPA and instant remittance partners credit rapidly in Privat24." },
    extraSources: [src("PrivatBank · Transfer limits", "https://privatbank.ua/systemy-groshovyh-perekaziv")],
  }),
  monobank: entry("monobank · SEPA, SWIFT & Card", "https://www.monobank.ua", {
    fees: ["0 UAH incoming SEPA/SWIFT credit tariff; card P2P and UAH conversion spreads vary by rail."],
    limits: ["Inbound transfers supported across USD/EUR/PLN/UAH accounts under NBU regulations.", "Minimum foreign card transfer 1.01 USD / 1.01 EUR / 1.01 UAH."],
    delivery: { label: "Minutes to 2 business days", detail: "Card P2P and partner remittances arrive in minutes; SEPA/SWIFT takes 1–2 business days." },
    extraSources: [src("monobank · Transfer limits", "https://monobank.ua/pdf/taryfy-2026-02-09.pdf")],
  }),
  "easypay-bg": entry("EasyPay Bulgaria · Money Transfers", "https://www.easypay.bg/site/?lang=en", {
    fees: ["From ~BGN 2–1% international partner transfer fee plus BGN FX conversion rate."],
    limits: ["Per-transaction cash and ePay digital limits apply.", "Minimum international transfer 0.01 EUR."],
    delivery: { label: "Minutes to 1 business day", detail: "Counter cash pickups and partner transfers complete within minutes to 1 business day." },
    extraSources: [src("EasyPay Bulgaria · Transfer limits", "https://www.easypay.bg/site/files/EASYPAY_Tarifa_platejni_uslugi_09062025.pdf")],
  }),
  "bkt-albania": entry("BKT Albania · International Wires", "https://www.bkt.com.al/en", {
    fees: ["From ~ALL 1,200 / EUR 12 online international wire tariff plus BKT ALL FX spread."],
    limits: ["Bank of Albania FX reporting applies to large transfers.", "Minimum online international transfer 50 EUR."],
    delivery: { label: "1–3 business days (SWIFT)", detail: "Outward and inward SWIFT transfers typically settle in 1–3 business days." },
    extraSources: [src("BKT Albania · Transfer limits", "https://www.bkt.com.al/en/daily-banking/money-transfer/faqs")],
  }),
  "otp-banka-rs": entry("OTP banka Serbia · m-bank FX Transfers", "https://www.otpbanka.rs/en/", {
    fees: ["From ~0.4% (min RSD 1,500 / EUR 12) m-bank international transfer tariff plus OTP RSD FX rate."],
    limits: ["National Bank of Serbia supporting-document rules apply by transfer purpose."],
    delivery: { label: "1–3 business days (SWIFT)", detail: "International FX wires settle within 1–3 business days." },
    extraSources: [src("OTP banka Serbia · Transfer limits", "https://www.otpbanka.rs/stanovnistvo/tarife/")],
  }),
  kaspi: entry("Kaspi.kz · Kazakhstan Transfers", "https://kaspi.kz", {
    fees: ["0.95% (min KZT 200) Kaspi international transfer fee plus in-app KZT conversion rate."],
    limits: ["Daily/monthly Kaspi Gold card and National Bank of Kazakhstan limits apply.", "Minimum transfer 100 KZT (international: 50 KGS Elcart, 5,000 UZS Uzcard/Humo)."],
    delivery: { label: "Instant to minutes", detail: "Most Kaspi international card/partner transfers settle in minutes." },
    extraSources: [src("Kaspi.kz · Transfer limits", "https://guide.kaspi.kz/client/ru/transfers/conditions/q2149")],
  }),
  "freedom-bank-kz": entry("Freedom Bank KZ · Multi-Currency FX", "https://bankffin.kz/en", {
    fees: ["0%–0.3% SWIFT or instant card transfer fee plus Freedom Bank app FX spread."],
    limits: ["Multi-currency caps follow Kazakhstan AML/FX reporting tiers.", "Minimum transfer 100 KZT (1 USD / 1 EUR on supported cross-border rails)."],
    delivery: { label: "Minutes (card) to 1–3 days (SWIFT)", detail: "Instant card/CIS transfers settle in minutes; SWIFT wires take 1–3 business days." },
    extraSources: [src("Freedom Bank KZ · Transfer limits", "https://support.bankffin.kz/ru/fiz-litsam/glavnoe-o-deposit-card-premium-i-supercard-premium")],
  }),
  "payme-uz": entry("Payme Uzbekistan · Card & Wallet Payout", "https://payme.uz", {
    fees: ["0 UZS incoming credit tariff on Payme; partner sender fee and UZS FX conversion apply."],
    limits: ["Linked Uzcard/Humo and MyID KYC tier limits apply.", "Minimum and maximum transfer limits are set by the card-issuing bank."],
    delivery: { label: "Instant", detail: "Inbound partner transfers credit to linked Uzcard/Humo cards within minutes." },
    extraSources: [src("Payme Uzbekistan · Transfer limits", "https://help.payme.uz/chavo/kto-ustanavlivaet-limity-na-perevody-i-zaprosy/")],
  }),
  "uzum-bank": entry("Uzum Bank · International Transfers", "https://uzumbank.uz/en", {
    fees: ["0%–1.0% international card/remittance fee plus Uzum Bank UZS conversion rate."],
    limits: ["Central Bank of Uzbekistan card/FX limits apply by verification tier.", "Minimum transfer 0.01 UZS (1 tiyin)."],
    delivery: { label: "Minutes to 1 business day", detail: "Visa/Mastercard and remittance partner payouts arrive within minutes to 1 business day." },
    extraSources: [src("Uzum Bank · Transfer limits", "https://developer.uzumbank.uz/crossborder/")],
  }),
  "aba-bank": entry("ABA Bank · Cambodia Remittance & SWIFT", "https://www.ababank.com", {
    fees: ["0 KHR inbound Ria/MoneyGram/partner credit or ~USD 10–15 outward SWIFT/RIA tariff (FX spread additional)."],
    limits: ["Per-transaction caps vary by RIA, MoneyGram and SWIFT channels in ABA Mobile.", "Minimums vary by channel (10 USD Ria, 100 USD SWIFT Mobile)."],
    delivery: { label: "Instant (remit) to 1–3 days (SWIFT)", detail: "Ria, MoneyGram and MoneyGram-partner credits arrive in minutes; SWIFT takes 1–3 business days." },
    extraSources: [src("ABA Bank · Transfer limits", "https://www.ababank.com/aba-mobile-app/transfers/aba-swift-mobile-transfers/")],
  }),
  "wing-bank": entry("Wing Bank · Cambodia Remittances", "https://www.wingbank.com.kh/en/", {
    fees: ["From USD 5 / KHR 20,000 ASEAN/global remittance tariff plus Wing FX conversion rate."],
    limits: ["Account and Wing agent cash-pickup ceilings apply per NBC KYC tier.", "No minimum transfer amount on SWIFT transfers."],
    delivery: { label: "Minutes", detail: "Inbound/outbound Wing Money and ASEAN partner transfers typically arrive in minutes." },
    extraSources: [src("Wing Bank · Transfer limits", "https://www.wingbank.com.kh/en/news/send-more-receive-more-and-pay-less-with-international-transfers")],
  }),
  flouci: entry("Flouci · Tunisia Mobile Remittance", "https://flouci.com", {
    fees: ["0 TND wallet credit on partner remittances; sender transfer fee and TND conversion rate apply."],
    limits: ["Subject to Central Bank of Tunisia wallet balance and monthly limits."],
    delivery: { label: "Instant to minutes", detail: "Remittances settle instantly into verified Flouci mobile wallets." },
    extraSources: [src("Flouci · Transfer limits", "https://flouci.com/fr/pricing/sending-money")],
  }),
  "whish-money": entry("Whish Money · Lebanon Transfers", "https://whish.money", {
    fees: ["Indicative ~1%–2% payout/service tariff depending on sender corridor and cash vs wallet collection."],
    limits: ["Transaction and monthly limits apply at Whish mobile app and 1,000+ outlets."],
    delivery: { label: "Minutes", detail: "Digital wallet credits and cash pickup across Lebanon are available within minutes." },
    extraSources: [src("Whish Money · Transfer limits", "https://www.whish.money/fees-commissions")],
  }),
  "omt-lebanon": entry("OMT Lebanon · Remittance Payouts", "https://www.omt.com.lb", {
    fees: ["0 OMT collection fee; sender pays Western Union / partner transfer tariff and exchange spread."],
    limits: ["BDL cash payout caps apply per sender ID and transaction.", "Minimum domestic transfer 1 USD (OMT Intra); international minimums vary by partner corridor."],
    delivery: { label: "Minutes", detail: "Cash pickup is typically ready in minutes across 1,400+ OMT branches." },
    extraSources: [src("OMT Lebanon · Transfer limits", "https://www.omt.com.lb/en/news/send-money-across-lebanon-starting-at-usd-1-only")],
  }),
  "arab-bank": entry("Arab Bank · MENA Cross-Border", "https://www.arabbank.com", {
    fees: ["From JOD 5 / USD 10 Arabi Cross-Border transfer tariff plus Arab Bank FX selling rate."],
    limits: ["Digital online limits vary by Arab Bank country entity (Jordan, UAE, Egypt, KSA, Qatar)."],
    delivery: { label: "Instant (intragroup) to 1–2 days (SWIFT)", detail: "Intragroup Arab Bank transfers often settle same day; SWIFT wires take 1–2 business days." },
    extraSources: [src("Arab Bank · Transfer limits", "https://www.arabbank.com/footer-navigation/faq")],
  }),
  "sg-algerie": entry("Société Générale Algérie · DZD Wires", "https://particuliers.societegenerale.dz", {
    fees: ["Published bank SWIFT transfer commission (Bank of Algeria FX rate and correspondent fees apply)."],
    limits: ["Requires Bank of Algeria FX allocation and justification documents for outward wires."],
    delivery: { label: "2–5 business days (SWIFT)", detail: "International SWIFT wires settle within 2–5 business days subject to FX clearance." },
    extraSources: [src("Société Générale Algérie · Transfer limits", "https://particuliers.societegenerale.dz/fileadmin/user_upload/SG_Algerie/PDF/brochure_tarifaire/Brochure_tarifaire_Particulier_Septembre_2026____SL.pdf")],
  }),
  "mcb-mauritius": entry("MCB Mauritius · Juice & SWIFT FX", "https://mcb.mu", {
    fees: ["From MUR 200 online/Juice SWIFT transfer fee plus MCB Mauritius FX conversion rate."],
    limits: ["Daily MCB Juice and Internet Banking limits scale by account verification."],
    delivery: { label: "1–3 business days", detail: "International SWIFT wires typically settle within 1–3 business days." },
    extraSources: [src("MCB Mauritius · Transfer limits", "https://mcb.mu/docs/mcb/rates-fees/fees-charges/individual.pdf?sfvrsn=23bafdac_26")],
  }),
  "hello-paisa": entry("Hello Paisa · South Africa Remittance", "https://www.hellopaisa.co.za", {
    fees: ["Indicative ~4.5% ZAR outbound corridor service fee (cash, wallet and bank payout; FX spread additional)."],
    limits: ["SARB FICA single-transaction (ZAR 5,000–25,000+) and monthly caps apply.", "Minimum transfer 150 ZAR (150–500 ZAR depending on destination country)."],
    delivery: { label: "Minutes to 1 business day", detail: "Mobile wallets and cash pickup settle in minutes; bank deposits take up to 1 business day." },
    extraSources: [src("Hello Paisa · Transfer limits", "https://hellopaisa.co.za/frequently-asked-questions/")],
  }),
  ecocash: entry("EcoCash · Zimbabwe Wallet Payout", "https://www.ecocash.co.zw", {
    fees: ["0 EcoCash inbound credit fee; standard cash-out (~1.7%–2%) and sender partner fees apply."],
    limits: ["RBZ mobile money wallet and cash-out daily/monthly limits apply."],
    delivery: { label: "Instant", detail: "International partner remittances arrive instantly into Zimbabwe EcoCash USD wallets." },
    extraSources: [src("EcoCash · Transfer limits", "https://ecocash.co.zw/tarriff-calculator/")],
  }),
  "dashen-bank": entry("Dashen Bank · Ethiopia Remittance & SWIFT", "https://dashenbanksc.com", {
    fees: ["0 ETB inward credit fee via Dashen/Amole partners; published SWIFT/cable tariff + VAT for NBE-approved outward transfers (FX rate applies)."],
    limits: ["National Bank of Ethiopia inward remittance rules apply."],
    delivery: { label: "Minutes (inward) to 2–5 days (SWIFT)", detail: "Partner MTO payouts credit to Dashen accounts or Amole wallets within minutes; outward SWIFT wires take 2–5 business days." },
    extraSources: [src("Dashen Bank · Transfer limits", "https://dashenbanksc.com/how-to-transfer-money-from-abroad/")],
  }),
  "biat-tunisia": entry("BIAT Tunisia · International SWIFT Wires", "https://www.biat.com.tn", {
    fees: ["Published 0.15% (1.5‰, indicative min TND 50 / max TND 300) outward SWIFT commission + cable fee; ~TND 3.750 incoming credit fee (often 0 for TRE accounts)."],
    limits: ["Outward transfers require Banque Centrale de Tunisie (BCT) exchange-control authorization and supporting documentation."],
    delivery: { label: "2–4 business days (SWIFT)", detail: "International SWIFT wires via BIATTNTT typically settle within 2–4 business days after BCT clearance." },
  }),
  "nbm-malawi": entry("National Bank of Malawi · Outward & Inward SWIFT", "https://www.natbank.co.mw", {
    fees: ["Published ~1.0%–1.5% outward foreign transfer commission plus SWIFT messaging fee, 17.5% VAT and 0.05% MRA levy; NBM TT selling/buying rate separate."],
    limits: ["Reserve Bank of Malawi exchange-control documentation (invoices, tuition, medical) required for outward SWIFT transfers."],
    delivery: { label: "2–4 business days (SWIFT)", detail: "International telegraphic transfers settle within 2–4 business days subject to FX clearance." },
  }),
  "millennium-bim": entry("Millennium bim · Mozambique SWIFT Transfers", "https://www.millenniumbim.co.mz", {
    fees: ["Published 0.25% outward SWIFT commission (min MZN 1,000, max MZN 22,400) under SHA/OUR/BEN rules plus IVA and MZN conversion spread."],
    limits: ["Outward transfers are subject to Banco de Moçambique foreign-exchange regulations and supporting documentation."],
    delivery: { label: "1–3 business days (SWIFT)", detail: "SWIFT wires via BIMOMZMXXXX typically settle within 1–3 business days." },
  }),
  rawbank: entry("Rawbank · DR Congo International SWIFT", "https://rawbank.com", {
    fees: ["Published ~1.0% outward SWIFT transfer commission (min USD 50 eq.) plus SWIFT MT103 message and ~0.2% RSC fees; FX spread separate."],
    limits: ["Subject to Banque Centrale du Congo (BCC) cross-border limits and supporting commercial/personal documentation."],
    delivery: { label: "1–3 business days (SWIFT)", detail: "Rawbank Online and branch SWIFT transfers via RAWBCDKI typically settle within 1–3 business days." },
  }),
  "afriland-first-bank": entry("Afriland First Bank · Cameroon SWIFT Transfers", "https://www.afrilandfirstbank.com", {
    fees: ["Indicative 0.5%–1.0% outward SWIFT commission plus fixed SWIFT cable fee and FX conversion (SHA/OUR/BEN rules apply)."],
    limits: ["Outward transfers outside CEMAC require BEAC exchange-control justification documents (invoices, tuition, medical or family support)."],
    delivery: { label: "3–5 business days (SWIFT)", detail: "Outward SWIFT transfers via CCEICMCX typically settle within 3–5 business days following BEAC compliance clearance." },
  }),
  "chapa-et": entry("Chapa · Ethiopia Diaspora Payout", "https://chapa.co", {
    fees: ["Indicative 2.5%–3.5% international card/checkout tariff plus ETB FX settlement rate."],
    limits: ["Merchant/verified diaspora corridor caps apply under NBE rules.", "Minimum payout/transfer 1 ETB (10–20 ETB payin for cards/PayPal/M-Pesa; 1 USD for USD-ETB swap)."],
    delivery: { label: "Instant to 1 business day", detail: "Local Ethiopian bank and wallet payouts settle within hours to 1 business day." },
    extraSources: [src("Chapa · Transfer limits", "https://developer.chapa.co/payment-methods")],
  }),
  "airtel-money": entry("Airtel Money Africa · Mobile Wallet", "https://www.airtel.africa", {
    fees: ["0 inbound credit fee; partner sender fee, FX margin and cash-out withdrawal fees apply."],
    limits: ["Country mobile-money regulator limits apply (MWK, ZMW, CDF, UGX, TZS, KES, RWF, XAF, NGN).", "Minimums vary by country market and mobile-money rail (e.g., MWK 50 in Malawi, TZS 100 in Tanzania, UGX 500 in Uganda)."],
    delivery: { label: "Instant", detail: "International wallet transfers credit instantly to verified Airtel Money numbers." },
    extraSources: [src("Airtel Money Africa · Transfer limits", "https://www.airtel.mw/airtelmoney/transaction_fees")],
  }),
  "jn-money": entry("JN Money · Jamaica & Caribbean Transfers", "https://www.jnmoneyonline.com", {
    fees: ["From USD/CAD 4.99 (GBP 3) online transfer fee plus JN Money exchange-rate spread."],
    limits: ["Per-transaction and 30-day online tiers scale after full ID verification."],
    delivery: { label: "Minutes to 1–2 business days", detail: "JN Bank direct credits and cash pickups arrive within minutes; other banks take 1–2 days." },
    extraSources: [src("JN Money · Transfer limits", "https://www.jnmoneyonline.com/terms-of-services/")],
  }),
  "bac-credomatic": entry("BAC Credomatic · Central America FX", "https://www.baccredomatic.com", {
    fees: ["From ~USD 15–30 AmeriTransfer / SWIFT tariff plus country BAC exchange rate."],
    limits: ["Online regional limits vary by Costa Rica, Guatemala, Honduras and Panama banking tier.", "Minimums vary by rail (10.01 USD Mi Remesa BAC; no published principal minimum on standard SWIFT wires)."],
    delivery: { label: "Same day (AmeriTransfer) to 2–3 days (SWIFT)", detail: "Regional BAC transfers arrive same day; external SWIFT wires take 1–3 business days." },
    extraSources: [src("BAC Credomatic · Transfer limits", "https://www.baccredomatic.com/es-ni/personas/landing/remesas")],
  }),
  "banesco-panama": entry("Banesco Panamá · International Wire", "https://www.banesco.com.pa", {
    fees: ["From ~USD 25–35 outward SWIFT wire fee + ITBMS plus FX conversion if non-USD/PAB."],
    limits: ["Online token transfer limits configurable per Banesco Panamá customer segment."],
    delivery: { label: "1–3 business days (SWIFT)", detail: "Domestic ACH settles same/next business day; SWIFT wires settle in 1–3 business days." },
    extraSources: [src("Banesco Panamá · Transfer limits", "https://media.banesco.com.pa/docs/descargas/tarifario-internacional.pdf")],
  }),
  "banco-popular-do": entry("Banco Popular Dominicano · International SWIFT", "https://popularenlinea.com", {
    fees: ["Published USD 60 digital outward SWIFT fee (USD 100 branch; USD 5 Central America regional); USD 12 / EUR 12 incoming SWIFT fee."],
    limits: ["Minimum international digital transfer 8 USD (or equivalent) via App Popular; online maximums depend on user profile, account type, and KYC/AML verification."],
    delivery: { label: "1–3 business days (SWIFT)", detail: "International SWIFT wires via BPDODOSXXXX typically settle within 1–3 business days." },
  }),
  "ncb-jamaica": entry("NCB Jamaica · International Wire Transfers", "https://www.jncb.com", {
    fees: ["Published JMD 3,000 online outward wire fee (incl. GCT); USD 25 inward international wire fee; NCB FX spread and intermediary charges separate."],
    limits: ["Default online international wire limit 150,000 JMD/day and 500,000 JMD/month (expandable via limit adjustment/indemnity form); no fixed principal minimum on in-branch wires (must cover wire fee)."],
    delivery: { label: "1–3 business days (SWIFT)", detail: "Outward and inward SWIFT wires settle within 1–3 business days depending on correspondent routing." },
  }),
  "banco-bisa": entry("Banco BISA · Bolivia International SWIFT", "https://www.bisa.com", {
    fees: ["Published e-BISA outward and inward SWIFT wire commissions plus correspondent bank charges; BOB/USD FX spread and ASFI/BCB rules apply."],
    limits: ["Outward foreign-currency wires are subject to Banco Central de Bolivia (BCB) and ASFI FX availability rules."],
    delivery: { label: "2–4 business days (SWIFT)", detail: "SWIFT wires via BANIBOLX settle within 2–4 business days with correspondent tracking via Rastreo Bisa." },
  }),
  "itau-paraguay": entry("Banco Itaú Paraguay · International SWIFT", "https://www.itau.com.py", {
    fees: ["Indicative USD 33 outward commission + USD 22 SWIFT fee; ~USD 38.50 incoming SWIFT fee per Tasas y Tarifas (PYG FX spread separate)."],
    limits: ["No fixed published minimum transfer amount; transfer ceilings depend on Banco Itaú Paraguay retail/corporate KYC profile, channel security caps, and SEPRELAD documentation."],
    delivery: { label: "1–3 business days (SWIFT)", detail: "International SWIFT wires via UBBRPYPXXXX typically settle within 1–3 business days." },
  }),
  "interactive-brokers": entry("Interactive Brokers · Spot FX Commissions", "https://www.interactivebrokers.com/en/pricing/commissions-spot-currencies.php", {
    fees: ["0.002% (0.2 bps) manual spot FX commission, minimum USD 2 eq. at institutional interbank spreads; 0.03% automated conversion; 1 free monthly withdrawal."],
    limits: ["No fixed cap on spot FX conversions within funded brokerage margin/cash balances.", "No published principal minimum on odd-lot spot FX conversions (25,000 USD minimum for IdealPro interbank quotes)."],
    delivery: { label: "1–2 business days (bank withdrawal)", detail: "Spot FX trades settle T+1/T+2 before free monthly bank withdrawal via ACH/SEPA/FPS/wire." },
  }),
  "hsbc-global-money": entry("HSBC Global Money · Multi-Currency Transfers", "https://www.hsbc.com", {
    fees: ["0 HSBC Global Money transfer fee across 20+ currencies; HSBC incorporates its retail FX spread in the quoted rate."],
    limits: ["Daily and per-transfer limits depend on your local HSBC market and security-token tier.", "Minimums vary by destination corridor and wallet provider (no minimum on most routes; e.g., 50 BRL, 50 THB, 50,000 IDR)."],
    delivery: { label: "Instant (HSBC) to 1–2 business days", detail: "HSBC-to-HSBC Global Transfers arrive within minutes; external international banks settle in 1–2 business days." },
    extraSources: [src("HSBC Global Money · Transfer limits", "https://www.hsbc.com.sg/accounts/products/global-money-transfers/faq/")],
  }),
  "dbs-remit": entry("DBS Remit · Overseas Transfers", "https://www.dbs.com.sg/personal/deposits/pay-with-ease/international-transfers", {
    fees: ["SGD 0 DBS Remit transfer fee to 50+ destinations on eligible digital corridors; DBS's live FX conversion rate applies."],
    limits: ["Up to daily digibank fund-transfer limit (typically configurable up to SGD 200,000 depending on local rules).", "No blanket minimum on most DBS Remit corridors (selected Malaysian recipient banks require transfers above 10,000 MYR)."],
    delivery: { label: "Same day to 1–2 business days", detail: "DBS Remit says eligible transfers submitted before cut-off arrive same day in 50+ markets." },
    extraSources: [src("DBS Remit · Transfer limits", "https://www.dbs.com.sg/personal/support/bank-overseas-funds-transfer-countries.html")],
  }),
  ocbc: entry("OCBC · Digital Overseas Funds Transfer", "https://www.ocbc.com/personal-banking/digital-banking/overseas-funds-transfer", {
    fees: ["SGD 0 online commission & cable charge via OCBC Digital (branch/phone: 1/8% min SGD 10 + SGD 20 cable; OCBC FX spread separate)."],
    limits: ["Up to configured OCBC Digital daily overseas limit (up to SGD 200,000 for verified accounts).", "Minimum transfer SGD 100 (for SGD transfers) or USD 100 (for non-SGD transfers)."],
    delivery: { label: "Same day to 2 business days", detail: "Selected instant corridors settle same day; standard SWIFT wires take 1–2 business days." },
    extraSources: [src("OCBC · Transfer limits", "https://www.ocbc.com/personal-banking/help-and-support/payments-and-transactions/telegraphic-transfer")],
  }),
  uob: entry("UOB · Overseas Telegraphic Transfers", "https://www.uob.com.sg/personal/digital-banking/payments/overseas-funds-transfer.page", {
    fees: ["From SGD 20 outward TT handling fee plus agent/SWIFT charges and UOB's live FX rate."],
    limits: ["Governed by UOB TMRW / Internet Banking daily outward remittance limits.", "Minimums vary by transfer rail and currency (10 MYR DuitNow, 100 THB PromptPay, 200 SGD for INR/PHP telegraphic transfers)."],
    delivery: { label: "1–3 business days", detail: "Standard UOB outward telegraphic transfers settle within 1–3 business days." },
    extraSources: [src("UOB · Transfer limits", "https://www.uob.com.sg/personal/digital-banking/overseas-payments/transfer-money.page")],
  }),
  "cibc-global-money": entry("CIBC Global Money Transfer · CAD Overseas", "https://www.cibc.com/en/personal-banking/ways-to-bank/sending-receiving-wire-transfers/global-money-transfer.html", {
    fees: ["CAD 0 CIBC Global Money transfer fee online across 130+ countries; CIBC applies its retail exchange-rate spread."],
    limits: ["Minimum CAD 100; daily online limit typically up to CAD 30,000–50,000 depending on CIBC account profile."],
    delivery: { label: "1–3 business days", detail: "CIBC Global Money Transfers typically deposit within 1–3 business days (faster on Visa/digital corridors)." },
  }),
  "td-global-transfer": entry("TD Global Transfer · Canada International Transfers", "https://www.td.com/ca/en/personal-banking/solutions/ways-to-pay-and-send-money/td-global-transfer", {
    fees: ["CAD 0 TD Global Transfer fee on eligible online international bank deposits and Visa Direct transfers; TD FX rate applies."],
    limits: ["Up to CAD 6,500–25,000 per day depending on payout method (bank deposit, Visa Direct or Western Union).", "Minimum transfer CAD 10 (or 10 USD in funding account currency; higher for some destinations)."],
    delivery: { label: "Minutes (Visa/WU) to 2–4 business days", detail: "Visa Direct and Western Union payouts post in minutes; direct bank transfers take 2–4 business days." },
    extraSources: [src("TD Global Transfer · Transfer limits", "https://www.td.com/ca/en/personal-banking/ways-to-bank/ways-to-send/international-money-transfer/td-global-transfer")],
  }),
  commbank: entry("CommBank · International Money Transfers", "https://www.commbank.com.au/international/international-money-transfers.html", {
    fees: ["AUD 0 NetBank/App fee for foreign-currency transfers from AUD (AUD 30 when transferring AUD without FX or at branches); CommBank FX spread separate."],
    limits: ["Up to configured daily NetBank international payment limit.", "No published online minimum via NetBank or CommBank app (5,000 AUD minimum for in-branch international transfers)."],
    delivery: { label: "1–3 business days", detail: "Standard CommBank online international transfers typically arrive within 1–3 business days." },
    extraSources: [src("CommBank · Transfer limits", "https://www.commbank.com.au/support.imt.transfer-money-overseas.html")],
  }),
  anz: entry("ANZ · International Money Transfers", "https://www.anz.com.au/personal/bank-accounts/international-services/send-money-overseas/", {
    fees: ["AUD 0 ANZ online fee for foreign-currency transfers via ANZ App / Internet Banking (up to AUD 18 in AUD; ANZ FX rate & correspondent fees separate)."],
    limits: ["Subject to ANZ Internet Banking / ANZ Plus daily Pay Anyone & international transfer limits.", "No minimum transfer amount."],
    delivery: { label: "1–3 business days", detail: "ANZ online international transfers typically credit overseas accounts within 1–3 business days." },
    extraSources: [src("ANZ · Transfer limits", "https://www.anz.com.au/personal/travel-international/international-payments/")],
  }),
  maybank: entry("Maybank · Business telegraphic transfers", "https://www.maybank2u.com.my/maybank2u/malaysia/en/business/services/foreign-telegraphic-transfer.page", {
    reviewedAt: "2026-12-25",
    fees: ["The online transfer fee is MYR 10 before service tax. Agent or beneficiary bank charges may also apply."],
    limits: maybankLimits(),
    tax: ["Maybank charges 8% service tax on the service fee and applicable agent or beneficiary bank fees."],
    delivery: { label: "1–3 working days", detail: "Foreign telegraphic transfers generally take 1–3 working days. The receiving bank and local holidays can affect the deposit." },
    extraSources: [
      src("Maybank · Fees and agent charges", "https://www.maybank2u.com.my/maybank2u/malaysia/en/personal/services/funds_transfer/overseas/foreign_telegrapic_transfer.page"),
      src("Maybank · Transfer times", "https://www.maybank2u.com.my/maybank2u/malaysia/en/personal/faq/accounts_and_banking/foreign_telegraphic_transfer.page"),
    ],
  }),
  "standard-chartered": entry("Standard Chartered · SC Remit", "https://www.sc.com", {
    fees: ["0 online SC Remit transfer fee on eligible markets and priority tiers; standard wire fees and Standard Chartered retail FX spread apply elsewhere."],
    limits: ["Daily SC Mobile remittance limits vary by originating market and account tier.", "Minimums vary by originating market and service (e.g., 10 SGD / 10 USD / 10 GBP via SC Remit to India)."],
    delivery: { label: "Same day to 2 business days", detail: "SC Remit transfers to major Asian, UK and US corridors settle same day to 2 business days." },
    extraSources: [src("Standard Chartered · Transfer limits", "https://www.sc.com/in/forex/send-money-to-india-online/")],
  }),
  intermex: entry("Intermex · US Remittance Fees", "https://www.intermexonline.com", {
    fees: ["From USD 2.99 online transfer fee ($0 first-transfer promos frequently available) plus Intermex corridor FX margin."],
    limits: ["Transaction limits scale by funding method (ACH bank, debit card, credit card) and US state compliance tiers."],
    delivery: { label: "Minutes (cash) to 1–2 business days", detail: "Intermex cash pickup and wallet payouts are available within minutes; bank deposits take 1–2 business days." },
    extraSources: [src("Intermex · Transfer limits", "https://www.intermexonline.com/faq")],
  }),
  viamericas: entry("Viamericas · US Remittance Service", "https://www.viamericas.com", {
    fees: ["From USD 3.99 standard online fee depending on funding and payout rail plus Viamericas corridor FX spread."],
    limits: ["US send limits vary by funding method and KYC verification tier."],
    delivery: { label: "Minutes to 2 business days", detail: "Viamericas cash pickup arrives in minutes; bank-account deposits settle in 1–2 business days." },
    extraSources: [src("Viamericas · Transfer limits", "https://corporate.viamericas.com/wp-content/uploads/2025/03/Terms-and-Conditions.pdf")],
  }),
  sharemoney: entry("Sharemoney · Online Remittance Fees", "https://www.sharemoney.com", {
    fees: ["From USD 2.99 online transfer fee ($0 first transfer on eligible corridors; ~3% credit-card surcharge) plus FX conversion spread."],
    limits: ["Online send limits scale with verification tier up to USD 2,999–9,999 per rolling window."],
    delivery: { label: "Minutes to 2 business days", detail: "Sharemoney cash pickup and debit-funded payouts deliver within minutes; bank ACH takes 1–3 business days." },
    extraSources: [src("Sharemoney · Transfer limits", "https://www.sharemoney.com/us/en/faqs")],
  }),
  placid: entry("Placid Express · South Asia Remittances", "https://www.placid.net", {
    fees: ["USD 0 ACH bank-funded transfer fee on eligible South Asia corridors (card fee & corridor FX rate additional)."],
    limits: ["Standard ACH and Express transfer limits apply per US verification level."],
    delivery: { label: "Minutes (Express) to 2–3 business days (ACH)", detail: "Placid debit/express payouts credit quickly; bank ACH transfers clear in 2–3 business days." },
    extraSources: [src("Placid Express · Transfer limits", "https://www.placid.net/send-money-to-india.php")],
  }),
  skrill: entry("Skrill · Money Transfer & FX Fees", "https://www.skrill.com/en/siteinformation/fees/", {
    fees: ["0% bank-funded Skrill Money Transfer send fee with up to 3.99% currency conversion markup (card funding up to 4.99%)."],
    limits: ["Unverified wallets have strict caps; full KYC unlocks high multi-thousand transfers.", "Minimums vary by country, verification status, and payment or withdrawal method."],
    delivery: { label: "Instant (wallet) to 1–3 business days (bank)", detail: "Wallet transfers post immediately; international bank payouts take 1–3 business days." },
    extraSources: [src("Skrill · Transfer limits", "https://www.skrill.com/en/support/question/182/what-are-my-account-limits/")],
  }),
  n26: entry("N26 · International Transfers (Wise)", "https://n26.com/en-eu/international-money-transfers", {
    fees: ["Routed inside N26 via Wise at the mid-market exchange rate with Wise's transparent fixed + variable fee (indicative ~0.5% + EUR 0.50)."],
    limits: ["Subject to N26 daily SEPA / international payment limits configurable in-app.", "Minimums vary by currency pair and Wise corridor rules."],
    delivery: { label: "Seconds to 2 business days", detail: "Most N26/Wise international transfers settle within hours and major corridors arrive in seconds to 1 day." },
  }),
  monzo: entry("Monzo · International Transfers (Wise)", "https://monzo.com/features/international-money-transfers/", {
    fees: ["Powered inside Monzo by Wise at the mid-market exchange rate plus Wise's variable percentage & small fixed fee."],
    limits: ["Monzo app daily outbound transfer limits up to £10,000 standard (higher temporary limits on request).", "Minimums vary by destination country and currency."],
    delivery: { label: "Seconds to 2 business days", detail: "Monzo international transfers via Wise deliver within minutes to 2 business days depending on currency." },
    extraSources: [src("Monzo · Transfer limits", "https://monzo.com/features/send-money-abroad")],
  }),
  "wave-africa": entry("Wave Mobile Money · WAEMU & Uganda Wallet", "https://www.wave.com", {
    fees: ["Flat 1.00% transfer fee with 0% cash deposits and 0% cash withdrawals across Senegal, Côte d'Ivoire, Mali, Burkina Faso and Uganda."],
    limits: ["Central-bank mobile-money caps scale from basic to full-KYC limits."],
    delivery: { label: "Instant", detail: "Wave Mobile Money transfers credit recipient wallets and agents instantly." },
    extraSources: [src("Wave Mobile Money · Transfer limits", "https://www.wave.com/en/terms_uba_senegal/")],
  }),
  "orange-money": entry("Orange Money Europe · Send to Africa", "https://orangemoney.fr", {
    fees: ["EUR 1.99 up to EUR 100 and EUR 2.99 above EUR 100 on Orange Money Europe (EUR 3.79 withdrawal-included tier in Senegal; FX spread separate)."],
    limits: ["Monthly Orange Money Europe transfer limits scale after full ID verification.", "Minimum transfer 0.01 EUR (1 EUR for in-store top-ups)."],
    delivery: { label: "Instant to minutes", detail: "Transfers sent from Europe credit Orange Money mobile wallets in Africa within seconds to minutes." },
    extraSources: [src("Orange Money Europe · Transfer limits", "https://orangemoney.fr/documents/Fiche%20Tarifaire%20Orange%20Money%20Europe_FR.pdf")],
  }),
  "mpesa-global": entry("M-Pesa Global · Safaricom Cross-Border", "https://www.safaricom.co.ke/personal/m-pesa/do-more-with-m-pesa/m-pesa-global", {
    fees: ["0 Safaricom transfer fee on eligible M-Pesa Global wallet transfers (live M-Pesa FX spread & partner fees separate; 3.5% FX markup on GlobalPay virtual card)."],
    limits: ["Up to KES 500,000 per day under Safaricom M-Pesa Global mobile-money transaction caps.", "Minimum transfer 101 KES."],
    delivery: { label: "Instant to minutes", detail: "M-Pesa Global wallet transfers across East Africa and global partners credit in minutes." },
    extraSources: [src("M-Pesa Global · Transfer limits", "https://www.safaricom.co.ke/media-center-landing/frequently-asked-questions/m-pesa-global")],
  }),
  bkash: entry("bKash · Bangladesh Inbound Remittance", "https://www.bkash.com/en/products-services/remittance", {
    fees: ["0% bKash fee to receive international remittances into BDT wallets (0.7% / BDT 7 per 1,000 partner ATM cash-out; originating sender fees separate)."],
    limits: ["Subject to Bangladesh Bank mobile-wallet inward remittance and daily cash-out caps.", "Minimum remittance 50 BDT (1,000 BDT for Payoneer withdrawals)."],
    delivery: { label: "Instant", detail: "Disbursed remittances from partner MTOs credit directly into bKash wallets in seconds." },
    extraSources: [src("bKash · Transfer limits", "https://www.bkash.com/en/customer-service/limits")],
  }),
  gcash: entry("GCash · Philippines Remittance Receive", "https://www.gcash.com", {
    fees: ["0% GCash fee to claim partner international remittances directly into verified PHP wallets (sender MTO fees & PHP FX rate separate)."],
    limits: ["Up to verified GCash wallet monthly incoming limit (PHP 100,000–500,000 by tier).", "Minimum international transfer 500 PHP (no minimum for local InstaPay bank transfers)."],
    delivery: { label: "Instant", detail: "International transfers routed to GCash mobile numbers credit PHP balances immediately." },
    extraSources: [src("GCash · Transfer limits", "https://help.gcash.com/hc/en-us/articles/48045978319385-How-to-transfer-to-an-international-bank-or-e-wallet")],
  }),
  easypaisa: entry("easypaisa · Pakistan Home Remittance Receive", "https://easypaisa.com.pk", {
    fees: ["0% easypaisa fee to receive international home remittances directly in PKR wallets (sender MTO fees & PKR exchange rate separate)."],
    limits: ["Monthly and annual SBP / Asaan Digital Account wallet limits apply by verification tier."],
    delivery: { label: "Instant", detail: "Home remittances through global PRI/MTO partners settle into easypaisa PKR wallets within minutes." },
    extraSources: [src("easypaisa · Transfer limits", "https://easypaisa.com.pk/public-information/Schedule-of-Bank-Charges/Schedule-of-Bank-Charges-Branchless-Banking-English.pdf")],
  }),
  zoltmoney: entry("ZoltMoney · NRI Personal Remittance", "https://zoltmoney.com/", {
    fees: ["0 upfront platform transfer fee on eligible US, UK and European corridors to India, Vietnam and the Philippines; ZoltMoney quotes live FX rates in-app."],
    limits: ["Per-transfer and rolling compliance caps scale after ID verification."],
    delivery: { label: "Minutes to 1 business day", detail: "Instant-rail payouts post within minutes; standard bank transfers clear in 1 business day." },
    extraSources: [src("ZoltMoney · Transfer limits", "https://zoltmoney.com/blogs/transfer-limits-india-from-europe/")],
  }),
  "aussie-forex": entry("Aussie Forex · AUD Overseas Remittances", "https://aussieforex.com.au/", {
    fees: ["AUD 0 online transfer fee on major South/SE Asia corridors with indicative ~0.8%–1.1% FX margin; free 48h rate-lock on transfers of AUD 10,000+."],
    limits: ["Minimums start low; full AUSTRAC KYC unlocks higher corporate and personal transfers."],
    delivery: { label: "Same day to 2 business days", detail: "Major bank deposits to India, Philippines, Vietnam and Sri Lanka settle within 24–48 hours." },
  }),
  "pouch-ph": entry("Pouch · USD ↔ PHP Instant Transfers", "https://pouch.ph/", {
    fees: ["0 Pouch transfer fee on USD ↔ PHP transfers; live market/Lightning conversion spread applies."],
    limits: ["Tiered limits scale after Philippine KYC ID verification."],
    delivery: { label: "Instant to minutes", detail: "PHP credits via GCash, Maya and InstaPay settle in minutes; US ACH bank payouts take 1–2 business days." },
  }),
  xerof: entry("XEROF · Swiss Stablecoin Payouts", "https://xerof.com/payouts/india", {
    fees: ["Entry-tier brokerage fee 1.00% up to USD 250k/month (0.85% up to USD 1M; 0.65% up to USD 2M), plus 0.25% for third-party beneficiaries. Tier-1 digital asset liquidity at cost; INR local corridor leg quoted per payment."],
    limits: ["India trade payments up to INR 1,500,000 per invoice; non-trade C2C payouts up to INR 500,000,000. Funded with USDT or USDC on Ethereum (ERC-20) only.", "No minimum ticket size for payouts."],
    delivery: { label: "Local INR bank rail", detail: "Pays INR directly to an Indian bank account once ERC-20 funding clears and trade/purpose checks complete." },
  }),
  ledgerpe: entry("SETTLE by LedgerPe · Wallet-to-INR", "https://settle.ledgerpe.com/", {
    fees: ["Public calculator models a 0.50% illustrative fee; final rate and charges are confirmed in the live 30-second wallet quote. Wallet network gas is separate."],
    tax: ["Indian VDA 1% TDS and 30% + cess gain tax apply separately from the quote."],
    delivery: { label: "Minutes (IMPS/UPI)", detail: "Settles INR to a linked Indian bank account via IMPS or UPI after wallet confirmation." },
    limits: ["Minimum and maximum order ranges are dynamic by KYC/KYB tier, network and liquidity provider and shown upfront on the quote."],
  }),
  disburz: entry("Disburz · TRC20 USDT to INR", "https://disburz.money/usdt-to-inr-calculator", {
    fees: ["Published calculator deducts 3 USDT on TRC20 and a ₹50 fixed INR payout fee (excludes sending wallet gas)."],
    limits: ["Live calculator lists a 13.95 USDT minimum (₹1,001 min payout) and up to 100,000 USDT on TRC20."],
    tax: ["Displayed payout is before applicable Indian 1% TDS and 30% + cess VDA income tax."],
    delivery: { label: "Minutes (IMPS) – few hours", detail: "Disburz estimates IMPS within minutes or NEFT within a few hours via Trans Ramp after on-chain confirmation." },
  }),
  coindcx: entry("CoinDCX · India Spot Exchange", "https://coindcx.com/fees", {
    fees: ["Regular 1 INR spot taker fee 0.50% (< ₹2 lakh 30-day volume; drops to 0.42% / 0.17% at higher volume) plus 18% GST on fees; ₹0 bank withdrawal."],
    limits: ["Minimum INR withdrawal ₹100; standard withdrawal limits scale by KYC tier (under ₹5 lakh clears within 6 hours)."],
    tax: ["18% GST on trading fees; 1% VDA TDS withheld on sales."],
    delivery: { label: "Within 6 hours (< ₹5L)", detail: "Standard INR withdrawals under ₹5 lakh settle to a linked Indian bank account within 6 hours." },
  }),
  wazirx: entry("WazirX · India Spot Exchange", "https://wazirx.com/blog/revised-fee-structure-december-2025/", {
    fees: ["Pay Per Trade INR spot fee 0.40% (< ₹5 lakh 30-day volume) plus 18% GST, or WazirX ZERO (₹99/month + GST) for 0% spot fee; ₹10 standard INR withdrawal (banner notes current waiver)."],
    limits: ["INR withdrawal ₹500 to ₹2,00,000 per request."],
    tax: ["18% GST on trading fees; 1% VDA TDS withheld on sales."],
    delivery: { label: "Instant (IMPS) to 72 hours", detail: "IMPS bank withdrawals can clear instantly; standard bank transfers take up to 72 hours." },
  }),
  giottus: entry("Giottus · India Spot Exchange", "https://www.giottus.com/docs/fees.html", {
    fees: ["0.40% spot fee under ₹5 lakh 30-day volume plus 18% GST; ₹0 bank withdrawal."],
    limits: ["INR withdrawal ₹500 to ₹50,00,000."],
    tax: ["18% GST on trading fees; 1% VDA TDS withheld on sales."],
  }),
  flitpay: entry("Flitpay · India Spot Exchange", "https://www.flitpay.com/fees", {
    fees: ["0.50% spot fee under ₹1 lakh (GST included); INR withdrawal ₹10 standard or ₹20 instant."],
    limits: ["Standard INR withdrawal ₹100 to ₹5,00,000; instant up to ₹50,000."],
    tax: ["18% GST included in published trading fee; 1% VDA TDS withheld on sales."],
  }),
  zebpay: entry("ZebPay · India Spot Exchange", "https://zebpay.com/in/features/pricing", {
    fees: ["0.45% spot fee plus 18% GST; ₹15 bank withdrawal."],
    limits: ["INR withdrawal ₹100 to ₹70,00,000."],
    tax: ["18% GST on trading fees; 1% VDA TDS withheld on sales."],
  }),
  suncrypto: entry("SunCrypto · India Spot Exchange", "https://suncrypto.in/fee-structure", {
    fees: ["0.40% INR pair trading fee plus 18% GST; ₹10 withdrawal fee."],
    tax: ["18% GST on trading fees; 1% VDA TDS withheld on sales."],
    limits: ["Minimum INR withdrawal ₹100; up to ₹5,00,000 per transaction and ₹25,00,000 per day."],
  }),
  mudrex: entry("Mudrex · India Exchange", "https://mudrex.com/fee", {
    fees: ["1.00% fee on USDT sales plus 18% GST; ₹0 bank withdrawal."],
    tax: ["18% GST on trading fees; 1% VDA TDS withheld on sales."],
    limits: ["Minimum crypto-to-INR sell 5 USDT equivalent; INR withdrawal limits scale by KYC and Enhanced Due Diligence tier."],
  }),
  koinbx: entry("KoinBX · India Spot Exchange", "https://koinbx.com/fees", {
    fees: ["Published spot fee 0.47% on USDT pairs; confirm INR withdrawal fee and GST treatment in the KoinBX app."],
    tax: ["1% VDA TDS applies on INR crypto sales."],
    limits: ["Minimum INR deposit/withdrawal ₹100; standard INR withdrawals capped up to ₹5,00,000 per day."],
  }),
  coinswitch: entry("CoinSwitch PRO · India Exchange", "https://coinswitch.co/", {
    fees: ["Spot order-book taker fee varies by tier on CoinSwitch PRO; exact trading, GST and INR withdrawal fees display in-app."],
    limits: ["INR withdrawal ₹100 minimum up to ₹5,00,000 per day."],
    tax: ["1% VDA TDS applies on INR crypto sales."],
  }),
  // --- Newly Priced Live & Regional/Bank/Corporate Providers ---
  internetowykantor: entry("InternetowyKantor.pl · Pricing & Limits", "https://internetowykantor.pl/jak-to-dziala/oplaty-rozliczenia/", {
    fees: ["0 PLN commission on live PLN ↔ EUR/USD/GBP/CHF exchanges (revenue via tight live bid/ask spread); PLN Elixir transfers to partner Polish banks and EUR SEPA transfers are free (non-partner SWIFT carries flat bank fee)."],
    limits: ["No fixed minimum transfer amount; no rigid maximum exchange ceiling (large volumes eligible for negotiated rates under Polish AML rules)."],
  }),
  dcom: entry("DCOM Money Express · Japan Remittance Fees & Limits", "https://sendmoney.co.jp/en/fee-rate", {
    fees: ["Published live JPY exchange rates plus tiered flat remittance fees starting from 500–1,000 JPY depending on destination country, amount bracket and payout rail."],
    limits: ["Minimum deposit 2,000 JPY; single-transaction/deposit caps typically 500,000–1,000,000 JPY depending on deposit card and destination rail."],
  }),
  africhange: entry("Africhange · Fees & Limits", "https://africhange.com/", {
    fees: ["0 upfront transfer fee on standard Canada, UK and Australia outbound corridors to Africa, India and major currencies (revenue via live FX spread; small local wallet withdrawal fees may apply)."],
    limits: ["Minimum transfer 10 CAD / 10 USD; daily/monthly caps scale by KYC tier (up to 10,000 USD/GBP per day and 30,000 CAD per month)."],
  }),
  sendsprint: entry("SendSprint · Fees & Limits", "https://sendsprint.com/", {
    fees: ["Published flat 5 USD/GBP/CAD transfer fee on standard transfers to Nigeria, Ghana, Kenya and South Africa (periodic zero-fee promos), plus live exchange-rate spread."],
    limits: ["No strict minimum transfer amount; Tier 1 up to 1,000 USD/GBP/EUR per month, Tier 2 up to 10,000 USD/day and 100,000 USD/month."],
  }),
  moneytrans: entry("Moneytrans · Fees & Limits", "https://www.moneytrans.eu/", {
    fees: ["Corridor transfer fees typically start from 3.99 EUR/GBP depending on destination, funding method and cash-pickup vs bank/wallet payout, plus offered FX rate."],
    limits: ["Minimums vary by sending and receiving country; no hard global ceiling once AML source-of-funds checks complete."],
  }),
  "send-payments": entry("Send Payments · Australia & NZ FX", "https://www.sendpayments.com/", {
    fees: ["0 AUD/NZD Send Payments transfer fee on personal and business online transfers; cost is built into the live broker FX margin (recipient/intermediary bank fees may apply)."],
    limits: ["Minimums vary by currency rail; supports high-value personal and business AUD/NZD transfers with no low fixed cap once KYC/source-of-funds clears."],
  }),
  e9pay: entry("E9pay · South Korea Remittance", "https://www.e9pay.co.kr/", {
    fees: ["Published KRW 5,000 standard corridor flat remittance fee (varies by destination payout rail and promos) plus E9pay's live KRW exchange rate."],
    limits: ["Minimum transfer 1 KRW; up to 6,500,000 KRW per transfer and 50,000–100,000 USD equivalent per year under South Korea small-sum remittance rules."],
  }),
  "seven-bank": entry("Seven Bank · International Money Transfer", "https://www.sevenbank.co.jp/soukin/en/", {
    fees: ["Tiered JPY transfer fees: 400 JPY up to 10,000 JPY; 750 JPY up to 50,000 JPY; 890 JPY up to 100,000 JPY; 990 JPY up to 250,000 JPY; 1,500 JPY up to 1,000,000 JPY, plus partner FX margin."],
    limits: ["Minimums vary by destination partner; per-transaction caps depend on receive country (e.g. up to 500,000 JPY per transfer to partner banks)."],
  }),
  remitguru: entry("RemitGuru · UK/EU/SG to India", "https://www.remitguru.com/", {
    fees: ["0 transfer fee above qualifying minimum transfer amounts from the UK, Eurozone and Singapore to India (small-transfer fee and INR exchange-rate spread apply)."],
    limits: ["Minimums: 50 GBP, 50 EUR, 50 CAD; up to 8,000 GBP or 8,000 EUR per transaction depending on corridor and KYC tier."],
  }),
  dolex: entry("DolEx Dollar Express · US Remittance", "https://www.dolex.com/", {
    fees: ["Indicative corridor transfer fee around 4.99 USD depending on state, funding source (debit/bank/agent) and payout rail, plus live FX spread."],
    limits: ["Minimum 50 USD on digital app promos (smaller counter transfers vary); daily and monthly AML caps scale after ID verification."],
    tax: [US_REMITTANCE_TAX],
  }),
  "maxi-transfers": entry("Maxi Transfers · US to LatAm", "https://www.maxitransfers.com/", {
    fees: ["Indicative corridor transfer fee around 4.99 USD depending on destination country and cash-pickup vs bank deposit, plus offered FX rate."],
    limits: ["Minimums vary by corridor; standard daily compliance tiers cap at 2,999–9,999 USD/day depending on verification and destination rules."],
    tax: [US_REMITTANCE_TAX],
  }),
  barri: entry("Barri Financial Group · US to Mexico & LatAm", "https://www.barri.com/", {
    fees: ["Indicative corridor transfer fee around 3.99 USD (promotional tiers vary by funding and payout method) plus live corridor FX margin."],
    limits: ["Minimum 50 USD on digital app transfers; daily and monthly sending caps scale with ID verification and AML rules."],
    tax: [US_REMITTANCE_TAX],
  }),
  kantox: entry("Kantox · Automated Corporate FX", "https://www.kantox.com/", {
    fees: ["Enterprise SaaS subscription and bespoke corporate FX spread contracted per business volume under BNP Paribas / Kantox agreements."],
    limits: ["Minimum transfer 500 GBP (250 GBP on automated slices); online self-service up to 250,000 GBP per transfer, phone/API has no maximum limit."],
  }),
  argentex: entry("Argentex · Corporate FX & Payments", "https://www.argentex.com/", {
    fees: ["0 standard payment fee on corporate spot and forward trades; cost is embedded in bespoke dealer FX spreads tailored to client volume."],
    limits: ["Argentex LLP entered special administration and ceased trading; active international transfer limits are unavailable."],
  }),
  "3s-money": entry("3S Money · Corporate Multi-Currency Accounts", "https://3s.money/", {
    fees: ["Indicative ~0.50% B2B FX/transfer schedule alongside entity-specific monthly account and SWIFT/local wire tariffs."],
    limits: ["No fixed minimum transfer amount and no payment limits on corporate SWIFT/SEPA/local payouts (subject to compliance checks)."],
  }),
  tipalti: entry("Tipalti · Global AP & Mass Payouts", "https://tipalti.com/", {
    fees: ["Monthly platform subscription plus per-payout rail fee (ACH, SEPA, local bank, wire) and contracted FX conversion spread."],
    limits: ["Minimum payout threshold typically 50 USD (configurable per payee); enterprise batch payouts have no rigid upper cap."],
  }),
  "papaya-global": entry("Papaya Global · Workforce Payments", "https://www.papayaglobal.com/", {
    fees: ["Per-worker payroll/EOR platform subscription plus contracted cross-border FX spread on local-rail disbursements."],
    limits: ["Minimums vary by local payroll rail; enterprise payouts support up to 10,000 batch items with custom authorization limits."],
  }),
  remote: entry("Remote · Global Payroll & Contractor Payouts", "https://remote.com/pricing", {
    fees: ["Employer of Record starts from 599 USD/employee/month, Global Payroll from 29 USD/employee/month, and Contractor Management from 29 USD/contractor/month; local-currency FX conversion spread applies on cross-currency payouts."],
    limits: ["Minimum payout threshold typically 50 USD by payment method; supports recurring company payroll and contractor invoices across 190+ countries with no rigid enterprise upper cap."],
  }),
  monex: entry("Monex USA · Corporate FX & Wires", "https://www.monexusa.com/", {
    fees: ["0 USD standard wire fee on qualified corporate FX trades; revenue is built into the dealer-quoted FX spread across 130+ currencies."],
    limits: ["Minimum transfer 5,000 USD; no fixed maximum limit (large corporate trades confirmed with a dealer)."],
  }),
  stonex: entry("StoneX Payments · Global Institutional FX", "https://www.stonex.com/", {
    fees: ["Institutional wholesale FX spread and corridor wire/local-rail tariff scheduled per corporate or NGO account."],
    limits: ["No minimum on commercial bank wire transfers (incoming ACH capped around 10,000 USD); no structural upper cap on approved corporate wires."],
  }),
  "halo-financial": entry("Halo Financial · UK Currency Broker", "https://www.halofinancial.com/", {
    fees: ["Historical schedule charged 0 GBP fee on qualifying trades (15 GBP below 5,000 GBP) plus broker FX margin. Note: Halo Financial entered UK FCA Payment Institution Special Administration — check current operational availability before transacting."],
    limits: ["Minimum transfer 250 GBP online (1,000 GBP by phone); no maximum transfer limit."],
  }),
  "spartan-fx": entry("Spartan FX · UK Currency Specialist", "https://www.spartanfx.co.uk/", {
    fees: ["0 GBP transfer fee on standard UK personal and business FX transfers; cost is embedded in the live dealer FX spread."],
    limits: ["Minimums vary by account; no set maximum limit on personal or business currency transfers."],
  }),
  "clear-currency": entry("Clear Currency · UK FCA Currency Broker", "https://www.clearcurrency.co.uk/", {
    fees: ["0 GBP transfer fee on standard transfers across 35+ currencies; revenue is built into the live broker FX spread."],
    limits: ["Minimum transfer 5,000 GBP; no maximum transfer amount."],
  }),
  "rbc-international": entry("RBC · International Money Transfer", "https://www.rbcroyalbank.com/banking-services/international-money-transfer/", {
    fees: ["0 CAD online RBC transfer fee to 130+ countries; cost is built into RBC's retail exchange-rate markup (~2%–3%+) plus any intermediary/receiving bank fees."],
    limits: ["Minimum transfer 100 CAD equivalent; up to 50,000 CAD per day via online/mobile International Money Transfer (higher amounts via branch wire)."],
  }),
  "scotiabank-international": entry("Scotiabank · International Money Transfer", "https://www.scotiabank.com/ca/en/personal/bank-accounts/international-money-transfer.html", {
    fees: ["Standard 1.99 CAD online transfer fee (frequently waived on promotions) plus Scotiabank's retail FX spread and any receiving-bank charges."],
    limits: ["Minimum transfer 100 CAD (75 CAD business); up to 15,000 CAD/day and 25,000 CAD/week online (ScotiaConnect business up to 50,000 CAD/tx)."],
  }),
  "bmo-global": entry("BMO · Global Money Transfer", "https://www.bmo.com/main/personal/bank-accounts/global-money-transfer/", {
    fees: ["0 CAD online fee to the US and on eligible Performance/Premium chequing plans (5 CAD standard online fee on other plans/corridors), plus BMO's retail FX markup."],
    limits: ["Minimum transfer 1 CAD to 5 CAD by product; BMO Global Money Transfer / Global Pay supports up to 100,000 CAD online to eligible destinations."],
  }),
  westpac: entry("Westpac · International Money Transfers", "https://www.westpac.com.au/personal-banking/services/international-transfers/", {
    fees: ["0 AUD online fee when sending in a foreign currency (20 AUD if sent in AUD; 32 AUD in-branch), plus Westpac's retail FX spread (~3%–4%) and correspondent bank fees."],
    limits: ["No structural minimum transfer amount; up to 2,000,000 AUD per day with a security device (configurable daily limits in-app)."],
  }),
  nab: entry("NAB · International Money Transfers", "https://www.nab.com.au/personal/international-banking/transfer-money-overseas", {
    fees: ["0 AUD online fee when sending in a foreign currency (30 AUD if sent in AUD or in-branch), plus NAB's retail FX markup (~3%–4%) and correspondent bank deductions."],
    limits: ["Minimum 1,000 AUD on select online transfers; NAB App up to 20,000 AUD/day and NAB Internet Banking default 5,000 AUD/day (upgradable up to 300,000 AUD/day)."],
  }),
  "enbd-directremit": entry("Emirates NBD · DirectRemit", "https://www.emiratesnbd.com/en/personal-banking/ways-of-banking/directremit", {
    fees: ["0 AED transfer and correspondent fees via ENBD X / Online Banking to India, Pakistan, Philippines, Sri Lanka, Egypt and the UK, plus Emirates NBD's retail FX spread."],
    limits: ["Minimum 100 AED / 100 SAR; per-transfer caps: up to 1,000,000 INR (India), 1,000,000 PKR (Pakistan), 500,000 PHP, 250,000 EGP, 25,000 GBP, 15,000 EUR/AUD/SGD/HKD."],
  }),
  vibrant: entry("Vibrant · Stellar USDC Wallet", "https://vibrantapp.com", {
    fees: ["0% Vibrant app transfer fee (Stellar base network transaction fee sponsored by Vibrant); partner fiat on/off-ramps including MoneyGram apply partner fees and FX spreads."],
    limits: ["Self-custody Stellar USDC transfers have no platform cap; MoneyGram cash-in/cash-out ramps typically start around 15 USDC minimum and cap around 950–2,500 USD per transaction subject to partner KYC."],
    delivery: { label: "Seconds (Stellar USDC) / Minutes (MoneyGram cash)", detail: "Stellar USDC transfers settle in ~5 seconds 24/7; MoneyGram cash pickup is typically ready within minutes." },
  }),
  "bank-of-baroda": entry("Bank of Baroda · Foreign Remittances", "https://www.bankofbaroda.bank.in", {
    limits: ["No minimum on inward remittances (no RBI upper cap on inward credits); outward personal transfers capped at RBI’s LRS limit of 250,000 USD per financial year."],
    tax: ["18% GST on service charges, slab-based FX GST and statutory Indian LRS TCS on outward transfers."],
  }),
  "indian-overseas-bank": entry("Indian Overseas Bank · Foreign Remittances", "https://www.iob.bank.in", {
    limits: ["No minimum on inward remittances (no RBI upper cap on inward credits); outward personal transfers capped at RBI’s LRS limit of 250,000 USD per financial year."],
    tax: ["18% GST on service charges, slab-based FX GST and statutory Indian LRS TCS on outward transfers."],
  }),
  oyster: entry("Oyster HR · Global Payroll & EOR Pricing", "https://www.oysterhr.com/pricing", {
    fees: ["Employer of Record starts from 599 USD/employee/month (billed annually) and Global Contractors at 29 USD/contractor/month; local-currency payout FX spread applies on cross-currency disbursements."],
    limits: ["No contractor withdrawal minimum (automated push payouts matching approved payroll and invoice amounts); employer funding limits follow corporate KYB underwriting and institutional bank rails across 180+ countries."],
  }),
  multiplier: entry("Multiplier · Global EOR & Payroll Pricing", "https://www.usemultiplier.com/pricing", {
    fees: ["Employer of Record starts from 459–499 USD/employee/month, Global Payroll from 20 USD/employee/month, and Contractor Management from 40 USD/contractor/month; cross-currency FX conversion spread applies separately."],
    limits: ["No contractor withdrawal minimum (automated push disbursements matching approved invoices); per-transfer caps follow local ACH, SEPA, or SWIFT banking rails and corporate KYB underwriting across 150+ countries."],
  }),
  gusto: entry("Gusto · Pricing & International Contractors", "https://gusto.com/product/pricing", {
    fees: ["Contractor Only plan starts at 35 USD/month base plus 6 USD/contractor/month; international contractor payouts convert USD into local currency with Gusto's FX spread."],
    limits: ["Up to 100,000 USD pending-payment maximum for international contractor disbursements across 120+ countries (subject to employer KYB and funding-account limits; minimum payout thresholds vary by local banking rail)."],
  }),
  ontop: entry("Ontop · Global Contractor & EOR Pricing", "https://www.getontop.com/pricing", {
    fees: ["Contractor Pro starts from 49 USD/contractor/month and Employer of Record from 499 USD/employee/month; worker withdrawal rail fees and FX conversion spreads apply separately."],
    limits: ["Minimum withdrawal varies by payout method; standard bank and digital/crypto wallet withdrawals cap at 10,000 USD per transfer and 30,000 USD per day (subject to identity verification tier)."],
  }),
  rippling: entry("Rippling · Global Payroll & EOR", "https://www.rippling.com/pricing", {
    fees: ["Modular per-seat pricing quoted per company for Global Payroll, Employer of Record, and Global Contractors across 185+ countries; cross-currency payout FX spreads apply separately."],
    limits: ["Minimums and maximums vary by contractor payout rail (local clearing, partner network, or SWIFT) and corporate KYB/MSA underwriting across 185+ countries."],
  }),
  "stc-pay": entry("stc pay · Saudi International Remittances", "https://stcpay.com.sa/", {
    fees: ["Saudi Arabia personal wallet (transitioned to STC Bank) offering Western Union international remittances from SAR 15–25 + 15% Saudi VAT (SAR 0 fee promo to Pakistan at SAR 375+) plus live SAR FX spread."],
    limits: ["Standard wallet cap 20,000 SAR/month under SAMA EMI rules; international remittance ceilings follow SAMA regulations and Nafath identity verification tiers."],
  }),
  sadapay: entry("SadaPay · Pakistan Freelancer & Wallet Receiving", "https://sadapay.pk/", {
    fees: ["0 PKR SadaPay personal IBAN/Raast incoming credit fee; SadaBiz international card payment links carry a published percentage processing fee and Payoneer/sender FX spreads apply separately."],
    limits: ["Biometrically verified personal SBP EMI limit: 400,000 PKR per transaction, per day, and per month incoming (combined local and international); SadaBiz business accounts up to 2,000,000 PKR/month."],
  }),
  nayapay: entry("NayaPay · Pakistan Digital Wallet & Remittances", "https://www.nayapay.com/", {
    fees: ["0 PKR NayaPay incoming IBAN/home-remittance credit fee; direct Payoneer withdrawals and originating remittance partners apply their own transfer fee and PKR conversion rate."],
    limits: ["Upgraded personal SBP EMI limits: 400,000 PKR/month local incoming and up to 1,500,000 PKR/month for international foreign remittances (initial tier 50,000 PKR/month); NayaPay Business default 2,000,000 PKR/month."],
  }),
  polar: entry("Polar · Merchant of Record Pricing", "https://polar.sh", {
    fees: ["Published Merchant of Record fee of 4% + 0.40 USD per transaction, covering global sales tax / VAT remittance; additional fees apply for international cards, subscriptions, and Stripe Express payouts."],
    limits: ["Minimum payout threshold 10 USD (13 EUR, 15 USD eq. GBP/CHF via Stripe Express; minimum checkout 1 USD); no fixed maximum order or balance payout cap published."],
  }),
  mollie: entry("Mollie · European Payment Gateway Pricing", "https://www.mollie.com", {
    fees: ["Pay-per-successful-transaction pricing with no monthly minimum: published rates vary by payment method (EEA consumer cards, iDEAL, Bancontact, SEPA, Klarna, Apple Pay) and currency conversion."],
    limits: ["Minimum bank payout threshold 5 EUR (balances below 5 EUR roll over to the next cycle); no fixed maximum bank payout cap (per-method transaction caps depend on payment rail and KYB risk tier)."],
  }),
  square: entry("Square · Payment Processing & POS", "https://squareup.com", {
    fees: ["Published flat-rate card processing fees vary by country and channel (in-person tap/chip vs online checkout/invoices), with no monthly subscription on standard plans."],
    limits: ["Minimum transfer 1 USD for standard and same-day payouts (25 USD for instant transfers); same-day transfers cap at 10,000 USD per transfer, instant transfers 500–5,000 USD/day, and standard next-business-day payouts have no strict upper cap."],
  }),
  hitpay: entry("HitPay · SME Payment Gateway", "https://www.hitpayapp.com", {
    fees: ["Pay-per-transaction pricing across PayNow, DuitNow, QRPh, GrabPay, and Visa/Mastercard with no mandatory monthly fee on standard plans; FX/cross-border card fees apply separately."],
    limits: ["Payout limits by market rail: Singapore FAST/PayNow 1–200,000 SGD per transfer, Indonesia BI-FAST 10,000–250,000,000 IDR, Philippines InstaPay up to 50,000 PHP per transfer (larger balances auto-split across payouts)."],
  }),
  "mercado-pago": entry("Mercado Pago · Latin America Payment Gateway", "https://www.mercadopago.com", {
    fees: ["Country- and rail-specific merchant processing fees across Pix, SPEI, PSE, debit/credit cards, and local installments, with lower fees for longer settlement windows."],
    limits: ["Minimums vary by country and payment method (typically ~1 BRL in Brazil, 5–10 MXN in Mexico); batch payouts support up to 1,000 transfers per request and maximum amounts scale by KYC tier and Pix/SPEI bank caps."],
  }),
  paymongo: entry("PayMongo · Philippines Online Payment Gateway", "https://www.paymongo.com", {
    fees: ["Published per-transaction fees across GCash, Maya, QR Ph, online banking (BPI/UBP), and Visa/Mastercard with zero setup or monthly minimum fee."],
    limits: ["Minimum transaction 100 PHP (cards and e-wallets); InstaPay payouts up to 50,000 PHP/tx and PESONet up to 10,000,000 PHP/tx; business wallet daily outward limit 1,000,000 PHP (up to 3,000,000 PHP/day verified corporate)."],
  }),
  xendit: entry("Xendit · Southeast Asia Payment Infrastructure", "https://www.xendit.co", {
    fees: ["Published per-transaction pricing by local rail across Virtual Accounts, QRIS, e-wallets (OVO, DANA, GCash, GrabPay), DuitNow, PromptPay, and cards, with no monthly minimum on standard tiers."],
    limits: ["Minimums and maximums vary by bank and e-wallet channel across Indonesia, Philippines, Malaysia, Thailand, Vietnam, and Singapore (e.g., 100 PHP cards / 1–100 PHP PH e-wallets; secondary ID channels up to 100,000,000 IDR, Tier-1 banks higher)."],
  }),
  "tap-payments": entry("Tap Payments · MENA & GCC Payment Gateway", "https://www.tap.company", {
    fees: ["Published local-scheme and international card processing rates across mada, KNET, Benefit, Apple Pay, Visa, and Mastercard in GCC and MENA markets."],
    limits: ["Minimum and maximum transaction and payout limits are configured dynamically per merchant during KYB onboarding based on acquiring bank and GCC/MENA central-bank rules."],
  }),
  ziina: entry("Ziina · UAE Payment Gateway & Business Checkout", "https://ziina.com", {
    fees: ["Published per-transaction UAE card and Apple Pay / Google Pay processing fees (domestic vs international cards) with no monthly minimum on standard plans."],
    limits: ["Minimum transfer/payment 2 AED (10 AED minimum bank withdrawal); personal/professional max 50,000 AED per transaction and per month; verified UAE business accounts up to 90,000 AED per transaction and 2,000,000 AED per month."],
  }),
  paddle: entry("Paddle · Merchant of Record Pricing", "https://www.paddle.com/pricing", {
    fees: ["Published standard Merchant of Record fee of 5% + 0.50 USD per checkout transaction (covering global sales tax/VAT, billing, and payment processing); custom enterprise pricing available."],
    limits: ["Minimum payout threshold 100 USD (or currency equivalent) for bank wire / ACH / SEPA / Payoneer disbursements; no fixed maximum seller payout cap published."],
    delivery: { label: "1–5 business days (payouts)", detail: "Paddle settles verified software seller balances via ACH, SEPA, local wire, or Payoneer on scheduled payout cycles." },
    extraSources: [src("Paddle · Local currency payouts", "https://www.paddle.com/help/manage/get-paid/can-i-be-paid-in-my-local-currency")],
  }),
  innbucks: entry("InnBucks · Published Fees & Limits", "https://innbucks.co.zw/index.php/home/retail_banking", {
    fees: ["$0 opening fee and $0 monthly service fee on Access/Access Plus accounts; e-Wallet transfer and cash-out fees plus statutory Intermediated Money Transfer Tax (IMTT) are deducted per transaction as published in-app and via USSD *569#."],
    limits: ["No published minimum balance on Access/Access Plus accounts; daily cash withdrawal caps of USD 1,000/day (Access low-KYC) and USD 10,000/day (Access Plus full-KYC), with e-Wallet limits governed by RBZ tier caps shown in-app / *569#."],
    delivery: { label: "Instant (local) to 1–3 business days", detail: "Instant (seconds) for mobile wallet and InnBucks Direct transfers; branch/agent cash-out available during operating hours (Mon-Fri 08:00-15:30, Sat 08:00-11:30)." },
    extraSources: [src("InnBucks · Coverage & terms", "https://innbucks.co.zw/tc.html")],
  }),
  "cbz-bank": entry("CBZ Bank · Published Fees & Limits", "https://www.cbz.co.zw/sending-and-receiving-money-internationally-what-are-your-options/", {
    fees: ["Exact USD/ZWG Telegraphic Transfer and CBZ Remit fees are not published on public web pages and are supplied inside CBZ Touch, OBDX Internet Banking, or branches; Simplesaver/ChurchSaver accounts carry $0 monthly fee and statutory IMTT levies apply."],
    limits: ["CBZ Remit: up to USD 500 per transaction / USD 2,000 per month (or ZAR equiv.) for account holders, and up to USD 250 per transaction / USD 1,000 per month (or ZAR equiv.) for non-account holders (no published minimum); international TTs follow RBZ Exchange Control caps."],
    delivery: { label: "1–3 business days", detail: "CBZ Remit funds are redeemable via branch cash pickup or CBZ Touch account credit; international Outgoing/Incoming Telegraphic Transfers clear via SWIFT subject to RBZ Exchange Control and correspondent bank processing (exact wire turnaround not published on cbz.co.zw)." },
    extraSources: [src("CBZ Bank · Coverage & terms", "https://www.cbz.co.zw/cbz-remit/")],
  }),
  "banco-agricola": entry("Banco Agrícola · Published Fees & Limits", "https://www.bancoagricola.com/servicios-internacionales-empresas", {
    fees: ["International wire transfers: USD 25.00 + IVA via e-banca Personas/Empresas or USD 45.00 + IVA in branch (plus intermediary bank fees). Wompi gateway has $0 monthly fee and charges per transaction (published in merchant onboarding)."],
    limits: ["Digital third-party/transfer limits in e-banca Personas: up to USD 4,000/week for Classic profiles and up to USD 8,000/week for Preferential profiles (no published minimum; higher limits available upon branch request)."],
    delivery: { label: "Next business day (T+1 to T+2)", detail: "Requests submitted after 12:00 p.m. process the next business day; international SWIFT transfers take up to 3 business days to credit depending on intermediary banks." },
    extraSources: [src("Banco Agrícola · Coverage & terms", "https://www.bancoagricola.com/tasas-de-interes")],
  }),
  "banco-cuscatlan": entry("Banco Cuscatlán · Published Fees & Limits", "https://www.bancocuscatlan.com/assets/v1/banca-de-empresas/servicios-empresariales/soluciones-de-pago/transferencias-internacionales", {
    fees: ["USD 35.00 for electronic international transfers (includes SWIFT message) or USD 24.00–25.00 in branch plus SWIFT message fees (USD 11.00 short / USD 33.00 long), before IVA and intermediary bank charges; Cuenta YA digital accounts have $0 minimum balance fees."],
    limits: ["$0 minimum opening deposit for Cuenta YA; international digital transfer limits are not published as a fixed global cap and are governed by AML/risk controls and NetBanking corporate token profiles."],
    delivery: { label: "Same day to 1–3 business days", detail: "Same-day SWIFT processing via digital banking when submitted 07:00-13:00 (digital banking transaction hours 07:00-22:00); NetBanking international wires transmit automatically upon order." },
    extraSources: [src("Banco Cuscatlán · Coverage & terms", "https://multimedia.bancocuscatlan.com/strapi-media/1_Tasas_de_Interes_en_las_operaciones_activas_y_pasivas_comisiones_y_recargos_9d0ed8e4ba.pdf")],
  }),
  "banco-pichincha": entry("Banco Pichincha · Published Fees & Limits", "https://www.pichincha.com/transparencia", {
    fees: ["$0 for internal Pichincha transfers and USD 0.41 for domestic interbank transfers; international transfers use OUR (sender pays) in Banca Móvil or SHA in branches, with exact fee, FX rate, and Ecuador ISD tax quoted in-app before sending and published in Transparencia PDFs."],
    limits: ["International Banca Móvil transfers: Min USD 5 / Max up to USD 25,000 per transaction and day (US, CA, DE, ES, IT, SG), USD 13,000 (MX), or USD 8,000 (BR, CO, PE). Domestic digital transfers: Min USD 0.01 / Max USD 15,000/day (user-configurable)."],
    delivery: { label: "Instant (local) to 1–3 business days", detail: "Instant for domestic Pichincha transfers; minutes to next business day for international digital transfers depending on destination country and cutoff time." },
    extraSources: [src("Banco Pichincha · Coverage & terms", "https://www.pichincha.com/transferencias-internacionales")],
  }),
  produbanco: entry("Produbanco · Published Fees & Limits", "https://www.produbanco.com.ec/media/712864/transferenciasalexterior2023.pdf", {
    fees: ["Published outgoing international wire base fees: USD 49.54 (<= $1,000), USD 66.36 ($1,000.01–$5,000), USD 85.18 ($5,000.01–$10,000), and USD 100.00 (> $10,000.01), plus applicable IVA and optional OUR/BEN correspondent bank fees."],
    limits: ["Published international wire pricing tiers span <= USD 1,000 up to > USD 10,000.01 with no fixed global cap published; daily digital transfer limits are user-configurable via the mobile app with digital token 2FA."],
    delivery: { label: "1–3 business days", detail: "Beneficiary approval usually under 5 minutes (up to 24 business hours); once sent, international wire transfers arrive within up to 72 business hours." },
    extraSources: [src("Produbanco · Coverage & terms", "https://www.produbanco.com.ec/media/d21nary2/tarifario-tc-y-tarifas-may-2025-g-r-h.pdf")],
  }),
  kushki: entry("Kushki · Published Fees & Limits", "https://www.kushkipagos.com/payouts-solution", {
    fees: ["Custom commercial pricing per country, payment method, and volume (no public flat rate card), typically paired with a contract minimum monthly fee and chargeback fees; includes tokenization and anti-fraud tooling."],
    limits: ["No fixed global transaction limit published; per-transaction min/max caps (including cash-in/local bank methods) and risk thresholds are configured per country regulation and merchant risk profile during onboarding."],
    delivery: { label: "Instant to minutes", detail: "Settlement and payout timelines follow local rails (24/7 real-time rails in Mexico and Chile, ACH cycles in Colombia, local schedules in Peru) and contracted merchant settlement terms (daily/weekly)." },
    extraSources: [src("Kushki · Coverage & terms", "https://soporte.kushkipagos.com/hc/en-us/articles/4402925307411-Processing-Fees")],
  }),
  "banco-general": entry("Banco General / Yappy · Published Fees & Limits", "https://www.bgeneral.com/personas/transferencias-internacionales/", {
    fees: ["Online outgoing international USD wire: 1.00% (min US$26.75, max US$64.20 incl. SWIFT & 7% ITBMS) plus correspondent fee tiers (US$0 for <$1,000; US$16.05 for $1,000–$4,999.99; US$26.75 for $5,000–$24,999.99; US$32.10 for >=$25,000); incoming US$37.45. Yappy Personal: $0; Yappy Comercial: 1% + ITBMS (min US$0.02)."],
    limits: ["Same-day online international USD transfer cap of US$10,000/transaction (Mon–Fri until 15:00; no published minimum). Yappy Personal accounts receiving >=50 payments totaling >=US$10,000/month across 2 months transition to Yappy Comercial rules."],
    delivery: { label: "Instant to 1 business day", detail: "Yappy transfers are instant 24/7; online international USD wires up to USD 10,000 submitted Mon-Fri before 15:00 process same day (otherwise next business day via SWIFT)." },
    extraSources: [src("Banco General / Yappy · Coverage & terms", "https://www.bgeneral.com/tasas-comisiones-recargos/")],
  }),
  banistmo: entry("Banistmo · Published Fees & Limits", "https://www.banistmo.com/personas/transferencias/internacionales", {
    fees: ["Published in Banistmo's official Tarifario (subject to 7% ITBMS): online/branch international transfers incur percentage/minimum/maximum fees plus optional correspondent bank charges and amendment/return fees (detailed in the Cuentas de Depósitos tariff PDF linked on banistmo.com/acerca-de/tarifario)."],
    limits: ["Cuenta Express simplified digital account: USD 10 minimum opening deposit and up to USD 7,500/month savings & transaction cap; standard international wire limits vary by channel and customer profile."],
    delivery: { label: "1–3 business days", detail: "Multi-business-day SWIFT processing depending on intermediary correspondent banks, destination country, and submission cutoff time." },
    extraSources: [src("Banistmo · Coverage & terms", "https://www.banistmo.com/acerca-de/tarifario")],
  }),
  banreservas: entry("Banreservas · Published Fees & Limits", "https://www.banreservas.com/empresarial/negocios-internacionales/transferencias-internacionales/", {
    fees: ["Outgoing international wires: USD 45.00 / EUR 45.00 via TuBanco digital channels or USD 70.00 / EUR 70.00 in branch (correspondent bank fees may apply). Incoming international wires: USD 7.00 / EUR 7.00; amendments/tracers USD 25.00 / EUR 25.00."],
    limits: ["Banreservas explicitly publishes no preset minimum or maximum transfer amount for international wires (subject to digital channel limits and customer KYC risk profile)."],
    delivery: { label: "Same day to 1–3 business days", detail: "Digital banking (TuBanco/App) operates 24/7; international wire and remittance settlement depends on correspondent banking cutoffs (same-day within cutoff up to multi-day SWIFT clearing)." },
  }),
  "banco-bhd": entry("Banco BHD · Published Fees & Limits", "https://bhd.com.do/homepage-empresarial/servicios-internacionales/transferencias-internacionales", {
    fees: ["Outgoing international wires (USD/EUR): US$60.00 / EU$60.00 via Internet Banking or US$75.00 / EU$75.00 representative-assisted (plus correspondent fees); incoming wires US$7.00 / EU$7.00; returns US$20.00; amendments US$60.00. Cuenta Móvil BHD has $0 opening/monthly fees."],
    limits: ["Cuenta Móvil BHD has no minimum balance requirement; outgoing international wires have no published hard cap and are governed by Internet Banking limits and customer KYC financial profile."],
    delivery: { label: "Same day to 1–3 business days", detail: "Same-day SWIFT processing within Mon-Fri 08:00-14:30 cutoff window on business days; direct USD/EUR wires process automatically via SWIFT correspondent network." },
  }),
  "tigo-money": entry("Tigo Money · Published Fees & Limits", "https://ayuda.tigo.com.bo/hc/centro-de-ayuda/articles/1745382834-montos-minimos-y-maximos-por-transaccion-y-nivel-tigo-money", {
    fees: ["Country-specific schedules: Bolivia charges 0 Bs for wallet loads and Tigo QR, ~3% for interoperable bank QR, and 6% for ID cash-out sends; Paraguay charges 0% for app P2P/SIPAP bank transfers and 1% for cash withdrawals (4% merchant MDR)."],
    limits: ["Tiered by country and KYC level: Bolivia minimum 1 BOB–10 BOB, up to 1,000 BOB per transaction (Level 1) and up to 5,905 BOB per transaction (Level 2/3); Paraguay SIPAP bank transfer up to 1,000,000 PYG; El Salvador regulated e-money caps per central bank tiers."],
    delivery: { label: "Instant to minutes", detail: "Instant mobile wallet transfers, bill payments, and bank SIPAP transfers (in PY); cash pickup available immediately at nationwide Tigo Money agents." },
    extraSources: [src("Tigo Money · Coverage & terms", "https://ayuda.tigo.com.bo/hc/centro-de-ayuda/articles/1745382813-tarifario-tigo-money")],
  }),
  tilopay: entry("Tilopay · Published Fees & Limits", "https://tilopay.com/terminos-condiciones", {
    fees: ["$0 setup, monthly, or annual fee; per-transaction card fees ~3.75%–4.25% + USD 0.35–0.50 (+ local VAT/ITBMS, e.g., Panama 3.75% + $0.50 + ITBMS); local rails ~1% + tax (Yappy PA) and ~2% + $0.35 (SINPE Móvil CR)."],
    limits: ["No published fixed global min/max transaction amount; per-merchant transaction limits and risk thresholds depend on acquirer underwriting and industry risk (>20% rejection or excessive chargeback rates may trigger holds)."],
    delivery: { label: "1–3 business days", detail: "Periodic bank settlement directly to the merchant's local bank account per contract schedule (e.g., next_settlement visible in dashboard/API); merchant affiliation reviews complete within up to 48 business hours." },
    extraSources: [src("Tilopay · Coverage & terms", "https://tilopay.com/tarifas")],
  }),
  "bank-audi": entry("Bank Audi · Published Fees & Limits", "https://www.bankaudi.com.lb/customer-protection", {
    fees: ["Outgoing international wire (External Account via Audi Online / Mobile App): USD 15 + 2‰ (0.2%), minimum USD 30, maximum USD 500, plus correspondent bank charges (OUR/BEN/SHA). Digital neo accounts receive a 50% reduction on traditional monthly branch account fees."],
    limits: ["Online/mobile international transfers are bounded by preset daily and monthly digital limits (higher limits require home branch coordination); PinPay mobile P2P/recharge limit is USD 500 per day (no published global wire minimum)."],
    delivery: { label: "Same day to 1–3 business days", detail: "Same working day (0 working days) value processing for eligible branch/electronic requests; SWIFT international settlement depends on correspondent and beneficiary banks (typically 1–4 business days)." },
    extraSources: [src("Bank Audi · Coverage & terms", "https://www.bankaudi.com.lb/lebanon/adc/bank-audi-mobile-application")],
  }),
  "bob-finance": entry("BOB Finance · Published Fees & Limits", "https://www.bob-finance.com/help/faqs", {
    fees: ["Destination- and amount-dependent transfer fees shown in the BOB App fee calculator and at BOB Finance counters before sending (Western Union also earns from currency exchange spreads); domestic iTransfer and BOB App cash withdrawals carry schedule fees."],
    limits: ["Personal Western Union transfers: no minimum / up to USD 5,000 per transaction; BOB App wallet minimum transaction is LBP 20,000; B2B corporate international transfers up to USD 100,000 per transfer."],
    delivery: { label: "Instant to minutes", detail: "Instant payout on receipt: seconds in-app for wallet transfers, and immediate USD/LBP cash pickup once the 10-digit MTCN (or domestic iTransfer TN) receipt is issued (pending compliance reviews can hold transfers up to 90 days)." },
    extraSources: [src("BOB Finance · Coverage & terms", "https://www.bob-finance.com/transfers")],
  }),
  purpl: entry("Purpl · Published Fees & Limits", "https://purplme.com/terms-conditions/", {
    fees: ["0% / zero receiving fee and zero USD ATM cash-out fee on Purpl; sending fees are charged on the sender side by partner platforms (Paysend or Remitly)."],
    limits: ["Up to USD 2,000 per incoming transaction and USD 10,000 monthly wallet limit (no published minimum transfer amount on Purpl)."],
    delivery: { label: "Instant to minutes", detail: "Instant receipt in the Purpl wallet once the sender initiates via Paysend or Remitly; cardless USD ATM cash-out in under 15–43 seconds." },
    extraSources: [src("Purpl · Coverage & terms", "https://purplme.com/receiving-money-in-lebanon/")],
  }),
  "banca-intesa-rs": entry("Banca Intesa Beograd · Published Fees & Limits", "https://www.bancaintesa.rs/en/stanovnistvo/obavestenje-o-primeni-SEPA-placanja.html", {
    fees: ["Online/mobile outgoing EUR/FCY wire: 0.5% (min 700 RSD, max 30,000 RSD); Online SEPA EUR: 0.04% (min 150 RSD, max 2,750 RSD); Branch outgoing: 0.7% (min 1,000 RSD, max 40,000 RSD); Branch SEPA: 0.08% (min 300 RSD, max 5,500 RSD); OUR fee tiers 1,150–4,000 RSD (EUR) or 1,800 RSD (other). Incoming FCY: 0.35% (min 300 RSD, max 60,000 RSD) or SEPA 0.06% (min 100 RSD, max 15,000 RSD). Intesa Magnifica holders get 50% off."],
    limits: ["No published global wire minimum or cap in the retail tariff (individual digital channel limits apply; OUR fee tiers scale above 6,000,000 RSD; domestic IPS instant transfers capped at 300,000 RSD; cash payouts >600,000 RSD require 24h notice)."],
    delivery: { label: "Next business day (T+1 to T+2)", detail: "SEPA EUR transfers settle T+0 or T+1 business day; SWIFT international wires typically execute in 2–4 working days depending on currency and correspondent banks." },
    extraSources: [src("Banca Intesa Beograd · Coverage & terms", "https://www.bancaintesa.rs/document/termsConditions/documents/BIB/Documents/Naknade/Fizi%C4%8Dka-lica/Tarifa_naknada_za_usluge_Banca_Intesa_ad_Beograd_za_fizicka_lica/Tarifa_naknada_za_usluge_Banca_Intesa_ad_Beograd_za_fizicka_lica.pdf")],
  }),
  "raiffeisen-rs": entry("Raiffeisen Banka Serbia · Published Fees & Limits", "https://www.raiffeisenbank.rs/sr/stanovnistvo/digitalne-usluge/sepa-placanje-u-evrima.html", {
    fees: ["Outgoing SWIFT FCY: 0.80% (min 1,000 RSD, max 40,000 RSD) + OUR fee (EUR 12.50 <=12,500; EUR 16.50 <=25,000; EUR 21.50 <=50,000; EUR 28.50 >50,000). Outgoing SEPA EUR: 0.20% (min 750 RSD, max 10,000 RSD). Incoming SWIFT: 0.40% (<=10k EUR, min 300 RSD), 0.30% (10k–50k EUR), 0.20% (>50k EUR, max 50,000 RSD); Incoming SEPA: 0.35% (<=10k EUR, min 250 RSD), 0.25% (10k–50k EUR), 0.15% (>50k EUR, max 15,000 RSD)."],
    limits: ["No published fixed minimum or ceiling for SWIFT/SEPA wires (OUR fee tiers scale above EUR 50,000; domestic IPS instant transfers capped at 300,000 RSD; daily FX cut-off 13:00 CET)."],
    delivery: { label: "Next business day (T+1 to T+2)", detail: "Up to 1 business day to the first participating bank for SEPA EUR/clearing payments; up to 2 working days to the first bank for SWIFT payments (orders after 13:00 CET processed next business day)." },
    extraSources: [src("Raiffeisen Banka Serbia · Coverage & terms", "https://www.raiffeisenbank.rs/content/dam/rbi/retail/eu/rs/common/tarife-i-pregled-usluga/tarife/stanovnistvo/tarife-naknada-i-tro%C5%A1kova-banke-za-usluge-fizi%C4%8Dkim-licima-standard/tarife-stanovnistvo-standard-15.pdf.coredownload.pdf")],
  }),
  "yettel-bank": entry("Yettel Bank · Published Fees & Limits", "https://www.yettelbank.rs/stanovnistvo/usluge/slanje-novca-u-inostranstvo/", {
    fees: ["Individuals outgoing: SWIFT 0.7% (min 2,700 RSD, max 40,000 RSD); SEPA abroad 0.4% (min 600 RSD, max 4,000 RSD). Incoming: free for salaries/pensions/humanitarian aid; other SWIFT 0.50% (min 300 RSD, max 10,000 RSD); other SEPA 0.40% (min 240 RSD, max 6,000 RSD). Legal entities outgoing: 0.3% (min 800 RSD, max 40,000 RSD) + SWIFT costs."],
    limits: ["Default digital payment limit 150,000 RSD/day, adjustable in-app up to 400,000 RSD/day (higher limits via support chat; no published minimum; domestic IPS instant up to 300,000 RSD; gift payments up to EUR 10,000/month under NBS rules)."],
    delivery: { label: "Instant (local) to 1–3 business days", detail: "1 to 3 business days for international transfers (orders after 14:00 CET processed next business day); instant for domestic IPS up to 300,000 RSD." },
    extraSources: [src("Yettel Bank · Coverage & terms", "https://www.yettelbank.rs/wp-content/uploads/2026/08/TARIFF-OF-FEES-FOR-PRIVATE-INDIVIDUALS-IN-YETTEL-BANK-01.11.2026.pdf")],
  }),
  "bna-algerie": entry("Banque Nationale d'Algérie (BNA) · Published Fees & Limits", "https://www.bna.dz/wp-content/uploads/2024/06/CGB-web-entreprise.pdf", {
    fees: ["Domestic transfers: free intra-bank/Wimpay-BNA; 10 DA online (BNA.NET); 30 DA ordinary interbank; 1,500–10,000 DA RTGS. Incoming non-RTGS credits: free (individual tariff); FX manual sale 2‰ (min 300 DA). Corporate free transfers outside COMEX: 1.50‰ (min 2,500 DA) + 2,500 DA SWIFT (+ 1‰ Bank of Algeria FX commission if debited in DZD)."],
    limits: ["CIB Classique daily withdrawal/payment limit 100,000 DA; CIB Gold 150,000 DA; Wimpay-BNA bill payment cap 50,000 DA/day; corporate Pro Gold payment cap up to 15,000,000 DA/month (350,000 DA/tx). Cross-border FX transfers are capped/governed by Bank of Algeria exchange controls (no published fixed retail max)."],
    delivery: { label: "Same day to 2 business days", detail: "Same day (J+0) for domestic ordinary and RTGS outgoing transfers; J+1 for incoming non-RTGS credits; cross-border SWIFT wires subject to correspondent clearing and Bank of Algeria compliance." },
    extraSources: [src("Banque Nationale d'Algérie (BNA) · Coverage & terms", "https://www.bna.dz/wp-content/uploads/2023/01/CGB-WEB-Particulier-24.06.21.pdf")],
  }),
  "raiffeisen-al": entry("Raiffeisen Bank Albania · Published Fees & Limits", "https://www.raiffeisen.al/en/individuals/ways-to-bank/banking-accross-borders.html", {
    fees: ["Branch outgoing international SWIFT: 0.17% (EUR min €10–max €150; USD min $14–max $195; GBP min £9–max £125; CHF min CHF 14–max CHF 185); digital Raiffeisen ON transfers carry discounted minimum commissions; standard account maintenance starts from 150 ALL/month."],
    limits: ["No fixed global transfer minimum or ceiling published in the basic tariff (digital channel limits apply per profile in Raiffeisen ON; high-value corporate orders require DigiHub/branch authorization)."],
    delivery: { label: "Same day to 1–3 business days", detail: "1 to 3 business days for international SWIFT wire transfers; same day or next business day for SEPA EUR transfers." },
    extraSources: [src("Raiffeisen Bank Albania · Coverage & terms", "https://www.raiffeisen.al/content/dam/rbi/retail/eu/al/terms-and-conditions-consent-forms/Terms%20of%20Service%20-%20Payment%20Account%20with%20Basic%20Services.pdf.coredownload.inline.pdf")],
  }),
  "credins-bank": entry("Credins Bank · Published Fees & Limits", "https://www.bankacredins.com/personal/everyday-banking/payment-and-transfers", {
    fees: ["Online SEPA outgoing: 0.01% (min €2) up to €100,000, €25 flat above €100,000; Incoming SEPA-CT: €3. Online SWIFT outgoing: 0.12% (min €5, max €100) + €10 SWIFT (2-day value) or 0.18% (min €10, max €200) + €15 SWIFT (1-day value); Branch SWIFT: 0.15%–0.25% + €10 SWIFT. Incoming SWIFT: 0.1% (min €10, max €100) + €10 SWIFT. Domestic online IPSA/AECH <=40,000 ALL: 0 ALL."],
    limits: ["Domestic instant IPSA transfers capped at 500,000 ALL or 5,000 EUR; SEPA online fee tiers split at 100,000 EUR (no published global SWIFT maximum)."],
    delivery: { label: "Instant (local) to 1–5 business days", detail: "Instant (24/7) for domestic IPSA up to 5,000 EUR / 500,000 ALL; same-day, 1-day, or 2-day value options for international SWIFT wires (1–5 business days end-to-end)." },
    extraSources: [src("Credins Bank · Coverage & terms", "https://www.bankacredins.com/documents")],
  }),
  "easypay-al": entry("EasyPay Albania · Published Fees & Limits", "https://easypay.al/en/llogaria-easypay/", {
    fees: ["Top-up via Open Banking, card, bank transfer, or agent: 0 ALL; Wallet-to-wallet P2P transfer: 0 ALL; Cash-out at EasyPay agent: 60 ALL for 200–2,000 ALL, or 3% for 2,001+ ALL."],
    limits: ["Min top-up 100 ALL / min agent cash-out 200 ALL. Level 1: max 35,000 ALL single/daily, 100,000 ALL/year; Level 2: max 40,000 ALL single top-up, 20,000 ALL transfer, 150,000 ALL daily/balance, 500,000 ALL/year; Level 3: max 50,000 ALL single top-up, 35,000 ALL transfer, 250,000 ALL daily, 200,000 ALL balance, 1,000,000 ALL/year."],
    delivery: { label: "Instant to minutes", detail: "Instant / real-time for wallet-to-wallet EasyTransfer and cash pickup across 600+ agents in Albania." },
    extraSources: [src("EasyPay Albania · Coverage & terms", "https://easypay.al/limitet-per-kryerjen-e-transaksioneve-nepermjet-sherbimit-easypay/")],
  }),
  islandsbanki: entry("Íslandsbanki · Published Fees & Limits", "https://www.islandsbanki.is/en/article/price-and-interest", {
    fees: ["Self-service EEA EUR transfers (in & out): 0 ISK; Other self-service outgoing foreign transfers: 900 ISK; Staff-assisted outgoing: 2,790 ISK; Incoming non-EEA foreign transfer: 680 ISK (1,500 ISK if paid to another bank); Express surcharge (up to 2,000,000 ISK): 3,500 ISK; FX conversion spread (special rate above 2,000,000 ISK)."],
    limits: ["No published hard minimum or maximum wire cap on Netbanki (bounded by account balance and Central Bank of Iceland rules); transfers over 2,000,000 ISK trigger a special FX rate; express surcharge applies up to 2,000,000 ISK."],
    delivery: { label: "Same day to 1–3 business days", detail: "Same day for express payments entered before 14:00 (Europe) or 17:00 (US/Canada); outside FX desk hours (09:15–15:30) queued for 09:25 next business day; standard international wires take 1–5 business days." },
    extraSources: [src("Íslandsbanki · Coverage & terms", "https://www.islandsbanki.is/en/article/instructions-foreign-transfers")],
  }),
  teya: entry("Teya · Published Fees & Limits", "https://www.teya.com/legal/services", {
    fees: ["Blended or IC++ card acquiring rates (UK Start plans from 1.59% on consumer cards up to £7,500/month, £29.99 minimum volume fee below £2,500/month); external bank payout +0.10%; instant settlement +0.2%; Teya Business Account free monthly fee and free local bank transfers (fair use)."],
    limits: ["UK Business Account transfer limits scale by annual turnover: <£60k turnover (£16,000 single / £20,000 daily / £60,000 monthly); £60k–£130k (£24k / £30k / £90k); >£130k (£40k / £50k / £150k); ATM £1,500/day (expandable to £1,600); cash deposit £500 single (no published minimum)."],
    delivery: { label: "Instant (local) to 1–3 business days", detail: "Instant settlement (seconds into a Teya Business Account), Everyday/Next-Day payouts (including weekends and bank holidays), Business Day (Mon–Fri), or custom 3/7/15/30-day scheduled settlements." },
    extraSources: [src("Teya · Coverage & terms", "https://www.teya.com/legal/fees")],
  }),
  ecobank: entry("Ecobank (Rapidtransfer) · Published Fees & Limits", "https://ecobank.com/personal-banking/payments-transfers/rapidtransfer", {
    fees: ["Receiver pays zero fee. Rapidtransfer International (from Europe) offers first transfer free with promo code FREE and caps subsequent fees at up to 1.5%; intra-Africa fees vary by corridor and channel and are shown in-app before confirmation."],
    limits: ["Up to USD 10,000 (or local currency equivalent) per transaction; lower country-specific, channel, and KYC-tier caps apply (no global minimum published)."],
    delivery: { label: "Instant to minutes", detail: "Instant or 1 to 3 days depending on corridor, payout mode, and delivery option selected in-app" },
    extraSources: [src("Ecobank (Rapidtransfer) · Coverage & terms", "https://ecobank.com/group/about-us/pan-african-presence")],
  }),
  "standard-bank": entry("Standard Bank / Stanbic Bank · Published Fees & Limits", "https://www.standardbank.co.za/south-africa/personal/ways-to-bank/pricing-and-fees", {
    fees: ["Fees vary by subsidiary and annual pricing guide. In South Africa, outward telegraphic transfers via digital channels carry a percentage commission (with published minimum and maximum Rand caps per annual Trade & Forex schedule) plus SWIFT communication fees, while CFC inter-account digital transfers and modular business account fees apply per tariff guide."],
    limits: ["South African individuals aged 18+ are subject to the SARB Single Discretionary Allowance cap of R2,000,000 per calendar year (2026 update; R400,000 for minors) without a SARS AIT PIN; subsidiary local limits and custom Business Online authorization limits apply (no global minimum published)."],
    delivery: { label: "1–2 business days", detail: "2 business days for outward international telegraphic transfers (inward transfers require online acceptance within 30 calendar days)" },
    extraSources: [src("Standard Bank / Stanbic Bank · Coverage & terms", "https://www.standardbank.co.za/southafrica/personal/about-us")],
  }),
  absa: entry("Absa Group · Published Fees & Limits", "https://www.absa.co.za/personal/bank/rates-and-fees/", {
    fees: ["Country-specific tariff guides apply. In South Africa, accounts follow bundled monthly plans or pay-as-you-transact pricing, and outward/inward SWIFT transfers carry percentage-based commissions (with published minimums and maximums) plus electronic/correspondent fees per Absa's Rates and Fees schedule."],
    limits: ["Customers configure custom daily payment and transfer limits in Absa Online/App up to profile ceilings; cross-border flows from South Africa are bounded by SARB Exchange Control limits, and regional mobile wallets like Timiza (Kenya) follow CBK limits of KES 250,000 per transaction / KES 500,000 daily (no global minimum published)."],
    delivery: { label: "Instant (local) to 1–5 business days", detail: "1 to 5 business days for international SWIFT transfers; digital self-service local EFTs process same-day or instantaneously" },
    extraSources: [src("Absa Group · Coverage & terms", "https://www.absa.co.za/personal/bank/forex/")],
  }),
  "mtn-momo": entry("MTN MoMo · Published Fees & Limits", "https://momo.mtn.com/pricing/", {
    fees: ["No monthly wallet maintenance fee; registration and cash-in deposits are generally free. P2P transfers and cash-outs use country-specific tiered tariffs (e.g. Rwanda P2P 20–5,000 RWF and cash-out 50–35,000+ RWF; receiving money in Rwanda is free) plus applicable statutory levies/taxes."],
    limits: ["Market- and KYC-tier-specific caps: Uganda Min UGX 500 / Max UGX 5,000,000 per transaction and UGX 20,000,000 max balance; Ghana Min KYC GH¢3,000 daily / GH¢5,000 balance, Medium KYC GH¢15,000 daily / GH¢40,000 balance / GH¢150,000 monthly, Enhanced KYC GH¢25,000 daily / GH¢75,000 balance / GH¢300,000 monthly; Rwanda up to 10,000,000 RWF cash-out brackets; Nigeria Tier 1 NGN 50,000 daily limit."],
    delivery: { label: "Instant to minutes", detail: "Instant / real-time wallet transfers and bill payments" },
    extraSources: [src("MTN MoMo · Coverage & terms", "https://momo.mtn.com/")],
  }),
  cinetpay: entry("CinetPay · Published Fees & Limits", "https://cinetpay.com/tarifs", {
    fees: ["No setup or monthly subscription fees. Standard local Mobile Money collections start around 2% per transaction, international Visa/Mastercard card payments are 3.5% per transaction, and Mass Payout transfers are 1.5% per transfer."],
    limits: ["No universal fixed maximum transaction cap published on cinetpay.com (limits depend on each underlying local Mobile Money operator or card issuer and merchant verification tier; API payment requests commonly enforce a technical minimum around 100 XOF depending on currency)."],
    delivery: { label: "Instant to minutes", detail: "~10 seconds for card/mobile money collections; ~5 seconds for mass payouts; 24 hours for merchant bank settlement payouts" },
    extraSources: [src("CinetPay · Coverage & terms", "https://cinetpay.com/")],
  }),
  pesapal: entry("Pesapal · Published Fees & Limits", "https://www.pesapal.com/blog/pesapal-payments-page", {
    fees: ["No setup or monthly maintenance fees for business accounts; standard online payment checkout carries a 3.5% per-transaction fee (custom volume/product rates vary). Consumer personal app payments carry zero transaction fee."],
    limits: ["New unverified business accounts carry a USD 10 (or KES 1,000) provisional transaction limit until KYC documents and the signed merchant contract are submitted; mobile money transactions remain subject to local telco/central bank caps (no published maximum ceiling once verified)."],
    delivery: { label: "Instant to 3 working days", detail: "Up to 72 working hours (maximum 3 working days) for bank settlements; instant settlement available via Pesapal Openfloat e-wallet" },
    extraSources: [src("Pesapal · Coverage & terms", "https://www.pesapal.com/")],
  }),
  "equity-bcdc": entry("EquityBCDC · Published Fees & Limits", "https://equitygroupholdings.com/cd/en/pay-send-money/local-current-and-savings-cards-usd-cdf", {
    fees: ["Zero payment fees on EquityBCDC EFTPOS terminals using local cards; Youth/Masta accounts carry zero maintenance fees with a USD 10 minimum opening deposit (current/wire tariff details are branch/product specific)."],
    limits: ["Local debit/savings cards: ATM withdrawal limit up to USD 1,000/day (or 1,350,000 CDF/day; specific deposit cards up to USD 9,999/day), merchant/MSE payment limit up to USD 1,500/day, maximum 10 card transactions per day (no published global transfer minimum)."],
    delivery: { label: "Instant to minutes", detail: "24/7 real-time internal/mobile wallet transfers via EquityBCDC Online & Mobile; SWIFT transfers follow standard correspondent bank clearing windows" },
    extraSources: [src("EquityBCDC · Coverage & terms", "https://equitygroupholdings.com/cd/en/open-an-account")],
  }),
  "tmb-drc": entry("Trust Merchant Bank (TMB / Pepele Mobile) · Published Fees & Limits", "https://www.tmb.cd/en/terms-and-conditions/", {
    fees: ["Pepele Money Transfer across TMB branches carries an all-in commission of 930 CDF + 1% (excluding tax). Personal Current and Savings accounts require no minimum opening deposit and offer free cash withdrawals at TMB branches and ATMs; Pepele Mobile account opening is free with 100 CDF/month maintenance."],
    limits: ["Personal accounts have no minimum opening deposit and no minimum or maximum cash withdrawal limits at official TMB bank channels (subject to liquidity and verification); Pepele Mobile wallet caps follow Congolese banking tier regulations."],
    delivery: { label: "Instant to 1 business day", detail: "Instant 24/7 transfers via Pepele Mobile; domestic/international bank wires via TMB branch IBAN/SWIFT network" },
    extraSources: [src("Trust Merchant Bank (TMB / Pepele Mobile) · Coverage & terms", "https://www.tmb.cd/en/transfers/")],
  }),
  "mpesa-mz": entry("Vodacom M-Pesa Mozambique · Published Fees & Limits", "https://www.vm.co.mz/M-Pesa/Tarifario", {
    fees: ["P2P transfers between M-Pesa accounts via *150# or Meu M-Pesa app are free; cash-out and service payments follow published tiered tariffs (e.g. 2% for LAM ticket payments) calculated via Vodacom's online M-Pesa Tariff Simulator and debited directly from the wallet."],
    limits: ["Minimum 20 MZN (partner bank transfers 20 MZN–25,000 MZN per operation, up to 125,000 MZN/day) and maximum 75,000 MZN per M-Pesa transaction. Under Bank of Mozambique Aviso 7/GBM/2024: Level 1 up to 40,000 MZN/tx and 200,000 MZN daily; Level 2 up to 75,000 MZN/tx and 500,000 MZN daily; Level 3 SMEs up to 3,000,000 MZN."],
    delivery: { label: "Instant to minutes", detail: "Instant mobile wallet transfers and bill payments via *150# USSD and Meu M-Pesa app" },
  }),
  emola: entry("Movitel e-Mola · Published Fees & Limits", "https://www.movitel.co.mz/digital-services/1503630144128", {
    fees: ["Account opening, monthly maintenance, agent deposits, Credelec purchases, and Xitique savings groups are 0 MT (free); P2P transfers and cash withdrawals follow tiered fees published in Movitel's official Guia de Tarifas PDF linked from its e-Mola portal (VAT/taxes may apply additionally)."],
    limits: ["Regulated under Bank of Mozambique Aviso n.º 7/GBM/2024: Level 1 (simplified) up to 40,000 MT/tx, 200,000 MT daily/max balance, 500,000 MT annual; Level 2 (full KYC) up to 75,000 MT/tx and 500,000 MT daily/max balance; Level 3 SMEs up to 3,000,000 MT (no minimum published on movitel.co.mz)."],
    delivery: { label: "Instant to minutes", detail: "Instant mobile wallet activation and transactions via *898# USSD and e-Mola app" },
  }),
  "bci-mz": entry("BCI Mozambique · Published Fees & Limits", "https://www.bci.co.mz/precario/", {
    fees: ["Digital interbank transfers: ~120 MZN (intrabank ~25 MZN); digital transfers to M-Pesa: 20 MZN (100–2,000 MZN), 40 MZN (2,001–5,000 MZN), 80 MZN (5,001–10,000 MZN), 100 MZN (10,001–15,000 MZN), 120 MZN (15,001–20,000 MZN), 150 MZN (20,001–25,000 MZN); outward SWIFT transfers: ~0.09% commission (subject to tariff min/max) plus SWIFT/correspondent charges. Simplified accounts have free opening and maintenance."],
    limits: ["Standard personal account minimum opening deposit: 1,000 MZN / 300 USD / 300 EUR / 2,000 ZAR; Basic/Simplified account max balance/transaction cap: 53,943 MZN; eBanking/App Daki daily limits: up to 1,000,000 MZN intrabank, 500,000 MZN interbank, and 25,000 MZN to mobile wallets."],
    delivery: { label: "Instant to minutes", detail: "Real-time intrabank transfers; local interbank clearing on business days; D+2 business days for international SWIFT transfers" },
    extraSources: [src("BCI Mozambique · Coverage & terms", "https://www.bci.co.mz/abrir-uma-conta/")],
  }),
  djamo: entry("Djamo · Published Fees & Limits", "https://www.djamo.com/fr-ci/conditions-generales", {
    fees: ["Free plan: 0 FCFA/month; Premium plan: 2,000 FCFA/month. ATM withdrawals and POS payments inside UEMOA are free; payments/withdrawals outside UEMOA incur 200 FCFA per operation plus Visa FX rate; mobile money top-up/transfer fees are displayed in-app before confirmation."],
    limits: ["No published minimum transfer amount; Physical Visa card balance cap 4,000,000 XOF, POS/online up to 2,000,000 XOF per transaction and 15,000,000 XOF per month (ATM up to 500,000 XOF/tx); Virtual card up to 200,000 XOF; Djamo Business Level 2 up to 100,000,000 XOF."],
    delivery: { label: "Instant to minutes", detail: "Instant transfers to local bank accounts and mobile money wallets; digital app onboarding in minutes" },
  }),
  "bk-rwanda": entry("Bank of Kigali · Published Fees & Limits", "https://bk.rw/bk-tariffs", {
    fees: ["Internal BK-to-BK transfers, inward local transfers, balance checks, and digital utility/Irembo payments are free. Digital transfers to other local banks cost 1,000 RWF (3,000 RWF manual/OTC; 1,500 RWF bulk). Local USD transfers cost USD 5 up to USD 100,000, or 0.5% (Min USD 32 / Max USD 200) above USD 100,000."],
    limits: ["BK Yacu agency cash deposit limits range from Min 500 RWF to Max 5,000,000 RWF per transaction category; institutional accounts require ~10,000 RWF minimum opening/operating deposit (no universal digital transfer ceiling published on bk.rw)."],
    delivery: { label: "Instant (local) to 1–3 business days", detail: "Instant internal BK-to-BK and mobile app transfers; standard interbank/SWIFT clearing windows apply" },
  }),
  "crdb-bank": entry("CRDB Bank · Published Fees & Limits", "https://crdbbank.co.tz/en/rates-and-charges", {
    fees: ["Internal standing orders and CRDB Wakala deposits are free; external standing orders cost TZS 17,700 / USD 17.7 / GBP 11.8; TemboCard Fahari debit issuance ~TZS 5,900; CRDB ATM balance inquiry TZS 450 / USD 0.18; TISS/SWIFT and DRC subsidiary charges follow published tariff schedules."],
    limits: ["Minimum opening balance: TZS 100,000 / USD 100 (Current) or TZS 20,000 / USD 100 (Savings). Internet Banking daily limits: up to TZS 20,000,000 / USD 20,000 (Retail) and TZS 200,000,000 / USD 200,000 (Corporate). Walk-in remittance payouts via partner networks are capped at USD 7,500 equivalent per transaction."],
    delivery: { label: "Instant to minutes", detail: "Real-time SimBanking/TISS domestic transfers (TISS credited within ~2 hours); real-time/same-day partner remittances; 1 to 5 business days for SWIFT wires" },
    extraSources: [src("CRDB Bank · Coverage & terms", "https://crdbbank.co.tz/en/about-us/our-group")],
  }),
  benefitpay: entry("BENEFIT / BenefitPay · Published Fees & Limits", "https://benefit.bh/others/fawri/", {
    fees: ["Fawri+: Free up to BHD 100; up to 100 fils (BHD 0.100) per transfer above BHD 100. Fawri: up to 5 fils per salary credit; up to 100 fils for other transfers."],
    limits: ["Fawri+: Up to BHD 3,000 per account per day (no published minimum). Fawri: No system-level maximum transaction ceiling (subject to bank channel limits)."],
    delivery: { label: "Instant to minutes", detail: "Fawri+: under 30 seconds (24/7/365); Fawri: same business day across scheduled clearing sessions" },
    extraSources: [src("BENEFIT / BenefitPay · Coverage & terms", "https://benefit.bh/others/fawri-plus/")],
  }),
  nbk: entry("National Bank of Kuwait (NBK) · Published Fees & Limits", "https://www.nbk.com/kuwait/services-and-support/learning-center/Banking-Awareness/Fee-and-Charges.html", {
    fees: ["Internal NBK transfer: KD 1. Local SWIFT: KD 5 (+ KD 4 FX cover). International SWIFT: KD 11 (+ KD 4 FX cover) plus OUR correspondent charges (Middle East KD 5, Europe KD 6, America KD 10, East Asia KD 11). Incoming wire: 0.1% (min KD 2, max KD 5)."],
    limits: ["No published minimum transfer amount; default digital monthly transfer limit starts at 2,000 KWD and scales up to 25,000 KWD–30,000 KWD per month by account tier (basic e-payment tier capped at 500 KWD/day and 1,000 KWD/month)."],
    delivery: { label: "Instant (local) to 1–3 business days", detail: "Local transfers: instant to same business day; International SWIFT wires: 1–3 business days depending on correspondent banks" },
    extraSources: [src("National Bank of Kuwait (NBK) · Coverage & terms", "https://nbk.com/dam/jcr:664467c9-ee23-47e3-bd98-fc0af8c3cdae/nbk-bank-tariff-list-consumers-e.pdf")],
  }),
  kfh: entry("Kuwait Finance House (KFH) · Published Fees & Limits", "https://www.kfh.com/en/home/Personal/Ways-to-bank/KFH-online-user-guide.html", {
    fees: ["KFHOnline internal, local, WAMD, and standard international bank transfers: KD 0 KFH fee (correspondent/intermediary bank charges may apply). Branch/paper overseas SWIFT: KD 11 plus correspondent fees (KFH Bahrain TT: BHD 5 + VAT)."],
    limits: ["KFHOnline international bank transfers: Min KD 30 / Max KD 20,000 per transaction; overall daily KFHOnline transfer cap is KD 20,000 (KFH Bahrain Fawri+: up to BHD 3,000/day)."],
    delivery: { label: "Instant (local) to 1–3 business days", detail: "Local, WAMD, and Kuveyt Turk (TR) transfers: instant to same business day; Western Union via KFHOnline: minutes to same day; SWIFT wires: 1–3 business days" },
    extraSources: [src("Kuwait Finance House (KFH) · Coverage & terms", "https://www.kfh.com/en/home/Personal/faq.html")],
  }),
  "bank-muscat": entry("Bank Muscat · Published Fees & Limits", "https://www.bankmuscat.om/en/expatservices", {
    fees: ["Speed Transfers: OMR 1.500 + 5% VAT (OMR 1.575) per transaction (OMR 1.000–2.000 + VAT by channel). Standard SWIFT: OMR 5.000 + 5% VAT (SHA) or OMR 15.000 + 5% VAT (OUR)."],
    limits: ["Speed Transfer caps: up to OMR 2,500 (India) or OMR 600 (PK/BD/PH/LK) via mBanking; up to OMR 10,000 via Internet Banking (OMR 1,500 for Pakistan); per-tx caps INR 200,000 (India IMPS) / PKR 500,000 (Pakistan); general digital 3rd-party limit up to OMR 15,000/day (no published minimum)."],
    delivery: { label: "Instant to 1 business day", detail: "Speed Transfers: instant 24/7 (India IMPS, Philippines) to within hours or 24 working hours (Pakistan, Bangladesh, Sri Lanka, Egypt); Standard SWIFT: up to 3 business days" },
    extraSources: [src("Bank Muscat · Coverage & terms", "https://www.bankmuscat.om/en/SiteAssets/FAQ_InternationalTransfer_EN.pdf")],
  }),
  nbo: entry("National Bank of Oman (NBO) · Published Fees & Limits", "https://www.nbo.om/en/Pages/Personal-Banking/Solutions/instant-international-transfers.aspx", {
    fees: ["Local digital transfers: OMR 0. Instant International Transfers: OMR 2.100 via Mobile Banking (up to OMR 5.250 via Internet Banking). Standard international transfers: OMR 5.250 (non-correspondent OUR up to OMR 11.950). Manual ACH (< OMR 20,000): OMR 1.050; RTGS (> OMR 20,000): OMR 4.200."],
    limits: ["Instant International Transfers capped at OMR 7,500 per day via NBO Mobile Banking App (standard mass debit card ATM limit up to OMR 2,000/day; no published minimum transfer limit)."],
    delivery: { label: "Instant (local) to 1–3 business days", detail: "Local digital transfers: instant; Instant International Transfers (AE, EG, South/SE Asia, TZ, and 30+ European countries): instant to same day; standard SWIFT: 1–3 business days" },
    extraSources: [src("National Bank of Oman (NBO) · Coverage & terms", "https://www.nbo.om/en/Download%20Documents/NBO_Digital_SOC_En.pdf")],
  }),
  myfatoorah: entry("MyFatoorah · Published Fees & Limits", "https://www.myfatoorah.com/en/terms-and-conditions/", {
    fees: ["Custom quoted per merchant by business type, transaction volume, payment methods (KNET, mada, Benefit, NAPS, Meeza, cards), and country, plus applicable local VAT (no flat public rate card)."],
    limits: ["No universal public min/max transaction cap published; per-transaction and volume limits are configured per merchant risk profile and KYC verification tier."],
    delivery: { label: "Next business day (T+1 to T+2)", detail: "Typically within 24 working hours / next business day, or merchant-configured Daily, Weekly, or Monthly settlement schedules" },
    extraSources: [src("MyFatoorah · Coverage & terms", "https://www.myfatoorah.com/en/faqs/")],
  }),
  paytabs: entry("PayTabs · Published Fees & Limits", "https://support.paytabs.com/en/support/solutions/articles/60000716345-merchant-s-onboarding-journey", {
    fees: ["Country- and plan-specific; standard online processing typically starts around 2.25% + fixed fee (KSA Paymes+ micro-merchant: SAR 49/month, ~1% mada, ~2.25% + SAR 1 credit cards; custom pricing above USD 50,000/month). Minimum balance USD 50 (SAR 188 / AED 184)."],
    limits: ["Per-transaction min/max limits are configured per merchant profile (Error 325 when exceeded); automated Monday payouts require a minimum USD 300 available balance; SMB plans may carry monthly minimum volume thresholds (e.g., USD 2,000)."],
    delivery: { label: "Next business day (T+1 to T+2)", detail: "Local debit schemes (e.g., mada, KNET) typically settle T+1; international cards (Visa/Mastercard) typically settle T+3 business days, or on automated weekly Monday schedules" },
    extraSources: [src("PayTabs · Coverage & terms", "https://paytabs.com/en/pricing/")],
  }),
  hyperpay: entry("HyperPay · Published Fees & Limits", "https://www.hyperpay.com/blog/payment-gateway/", {
    fees: ["Custom quoted per company registration country, business vertical, volume, and acquiring bank/local scheme (no flat public rate card)."],
    limits: ["No daily transaction limit enforced by the platform; customizable per-transaction value limits are configured based on business model, risk profile, and acquiring bank rules."],
    delivery: { label: "1–3 business days", detail: "Settlement timing follows the individual Merchant Agreement with HyperPay and the local acquiring bank (supports split and multi-entity payouts)" },
    extraSources: [src("HyperPay · Coverage & terms", "https://www.hyperpay.com/faq/what-is-the-cost-of-becoming-a-merchant-with-hyperpay/")],
  }),
  iyzico: entry("iyzico · Published Fees & Limits", "https://www.iyzico.com/fiyatlar", {
    fees: ["TRY 0 setup and TRY 0 monthly/annual fee for standard Virtual POS; standard commission 4.29% + TRY 0.25 per successful transaction (individual Link Payment 4.49% + TRY 0.25; subscription module TRY 199/mo after 3 months free; iyzico Start 0% up to TRY 100,000 for 6 months)."],
    limits: ["Integrated checkout shopping loans: Min TRY 500 / Max TRY 50,000 per transaction. Unverified/sandbox KYC 0 wallet flows capped at TRY 1,250; live corporate processing limits scale after full KYC/KYB verification."],
    delivery: { label: "1–3 business days", detail: "Standard merchant payouts settle to the merchant's Turkish bank account every Wednesday following the applicable block/maturity period" },
    extraSources: [src("iyzico · Coverage & terms", "https://www.iyzico.com/en/business/get-online-payment")],
  }),
  paytr: entry("PayTR · Published Fees & Limits", "https://www.paytr.com/hizmet-kosullari", {
    fees: ["TRY 0 setup, integration, and monthly/annual fees; Virtual POS commissions start from 2.19% per successful transaction (custom-quoted by monthly volume, sector, and valör term)."],
    limits: ["No fixed global transaction ceiling published; Link API supports configurable min/max payment amounts, and merchant risk/installment caps follow BDDK and bank card rules."],
    delivery: { label: "Next business day (T+1 to T+2)", detail: "Next-business-day settlement (Ertesi Gün Ödeme) available for eligible merchants, or 7-day / custom valör schedules (holidays/weekends settle next business day)" },
    extraSources: [src("PayTR · Coverage & terms", "https://www.paytr.com/blog/sanal-pos-komisyon-oranlari")],
  }),
  uala: entry("Ualá · Published Fees & Limits", "https://www.uala.com.ar/transferencias", {
    fees: ["ARS 0 / MXN 0 / COP 0 account opening, maintenance, and card issuance; domestic transfers (CBU/CVU in AR, SPEI in MX, Bre-B in CO) are free. Argentina Red Link/Banelco ATM withdrawal: ARS 4,000 (incl. VAT)."],
    limits: ["Argentina: no platform limit on incoming transfers; outgoing instant transfers follow BCRA UVA daily limits. Mexico: user-configurable MTU per-tx caps (e.g. ~MXN 11,500 standard movement cap) & CNBV levels. Colombia: low-amount deposit cap of 210.5 UVT balance and up to COP 5,000,000 per Bre-B operation."],
    delivery: { label: "Instant to minutes", detail: "Instant (24/7) for domestic CBU/CVU (AR), SPEI (MX), and Bre-B (CO) electronic transfers" },
    extraSources: [src("Ualá · Coverage & terms", "https://www.uala.com.ar/costos")],
  }),
  ripio: entry("Ripio · Published Fees & Limits", "https://docs.ripio.com/ramps-api/overview/countries/overview", {
    fees: ["Local fiat deposits & withdrawals (CBU/CVU, PIX, SPEI): 0% (credit/debit card deposits ~4%). Wallet crypto buy/sell: 0.5%; Ripio Trade exchange: 0.00%–0.50% maker/taker; crypto sends: 0% Ripio fee + blockchain gas."],
    limits: ["Argentina fiat deposits/withdrawals start from Min ARS 1; crypto purchases start from Min ARS 1,000; daily and annual maximum limits scale by KYC verification tier and source-of-funds documentation."],
    delivery: { label: "Instant (local) to 1–3 business days", detail: "Local fiat deposits (CBU/CVU, PIX, SPEI): instant to minutes; local fiat withdrawals: instant to a few business hours; crypto sends: blockchain network confirmation time" },
    extraSources: [src("Ripio · Coverage & terms", "https://help-ar.ripio.com/space/HC/1524302506/Comisiones+por+operaciones+en+Ripio")],
  }),
  "wechat-pay": entry("WeChat Pay / TenPay Global · Published Fees & Limits", "https://pay.wechat.com/en/index.shtml", {
    fees: ["Foreign cards on WeChat Pay: 0% <= RMB 200; 3% fee above RMB 200. WeChat Pay HK We Remit: HK$0 transfer fee on qualifying transfers >= HK$6,500 (FX spread applies)."],
    limits: ["Foreign cards on Weixin Pay: Max RMB 6,500 per transaction, RMB 50,000/month, RMB 65,000/year. WeChat Pay HK: up to HKD 38,000/tx and HKD 400,000/year for Mainland spending (face-verified) and up to HK$1.2M/year for We Remit (no published minimum)."],
    delivery: { label: "1–3 business days", detail: "Cross-border We Remit transfers into Weixin Wallet or linked mainland bank cards clear in as fast as 1 minute" },
    extraSources: [src("WeChat Pay / TenPay Global · Coverage & terms", "https://cs.help.wechat.com/hc/en-us/articles/11975718899087-How-to-Remove-WeChat-Pay-Restrictions-and-Complete-Real-Name-Authentication")],
  }),
  "sbm-mauritius": entry("SBM Bank (Mauritius) · Published Fees & Limits", "https://www.sbmgroup.mu/sites/default/files/2026-11/SBM%20SME%20Tariff%20Guide.pdf", {
    fees: ["Intrabank IB free (OTC MUR 25); MACSS same-day MUR 75 IB / MUR 125 OTC; IPS instant free via SBM Tag; outward SWIFT SHA MUR 500 IB / MUR 800 OTC (OUR adds correspondent charges; USD full value +USD 35; SME International 0.125% IB min USD 30–40 / max USD 75); inward remittance MUR 100 flat (Consumer) or free (Corporate International)."],
    limits: ["Minimum MUR 5,000 to open a Savings Account online; debit card ATM withdrawal capped at MUR 20,000/day (max 4 withdrawals/day); e-commerce daily limit MUR 10,000 (standard consumer) or MUR 50,000 (Visa Business); SBMNet daily transfer limits are set per customer/company profile (no single global public transfer cap published)."],
    delivery: { label: "Instant (local) to 1–3 business days", detail: "Intrabank transfers between SBM accounts are immediate; MACSS local MUR transfers before 14:00 clear same day (otherwise next working day); IPS/SBM Tag transfers are instant; international SWIFT outward remittances normally settle in 3 working days." },
    extraSources: [src("SBM Bank (Mauritius) · Coverage & terms", "https://banking.sbmgroup.mu/sites/default/files/2022-01/SBM_Consumer%20Banking.pdf")],
  }),
  "sagicor-bank": entry("Sagicor Bank Jamaica · Published Fees & Limits", "https://www.sagicor.com/-/media/jamaica-pdfs/sagicor-bank-fee-guide--effective-september-1-2026.pdf?la=en-jm&hash=D3306F962C3D5D1B243F84F85A172C160ACB1208", {
    fees: ["Outgoing overseas wire transfer: 1.30% of amount (1.50% inclusive of General Consumption Tax) plus applicable correspondent/foreign bank charges (FBC); incoming wire transfers and wire tracer/amendment requests incur GCT-inclusive fees per the published Fee Guide."],
    limits: ["No published minimum transfer amount; e-Bank digital channel and RTGS maximum wire limits are assigned per customer profile and account tier, with larger transfers processed via branch or Transact Wire Transfer Request."],
    delivery: { label: "Next business day (T+1 to T+2)", detail: "Processed on business days (Monday–Friday, excluding Jamaican public holidays); instructions submitted after daily cut-off roll over to the next business day, subject to intermediary bank and AML/compliance clearance." },
  }),
  wipay: entry("WiPay · Published Fees & Limits", "https://wipaycaribbean.com/pricing", {
    fees: ["5.00% + US$0.30 per online transaction plus 15% GCT on the processing fee; free account setup; bank payout fee JMD $130 (JMD payouts) or US$27 (USD payouts)."],
    limits: ["Minimum payout: JMD $150 (JMD) or US$100 (USD); no published maximum transaction cap (WiPay reserves the right to impose aggregate transaction count and amount limits at its discretion)."],
    delivery: { label: "Up to 7–10 working days", detail: "Local JMD bank payouts take up to 7 working days; USD bank payouts take up to 10 working days." },
    extraSources: [src("WiPay · Coverage & terms", "https://wipaycaribbean.com/jamaica")],
  }),
  esewa: entry("eSewa · Published Fees & Limits", "https://blog.esewa.com.np/esewa-tariffs", {
    fees: ["P2P Send Money: free below NPR 100, and free up to 3x/day and 30x/month above NPR 100 (then NPR 10/txn); Bank withdrawal (NPR 100–200,000): NPR 10 flat; ATM withdrawal: NPR 15 flat; KYC submission free."],
    limits: ["Unverified users barred from wallet-to-wallet and bank withdrawal (capped at NPR 2,500). Verified limits: EOD max balance NPR 50,000; P2P NPR 25,000/txn, NPR 50,000/day, NPR 500,000/month; Wallet-to-bank NPR 50,000/txn (NPR 100,000 to own linked bank), NPR 200,000/day, NPR 1,000,000/month; Cash-in agent max NPR 10,000/txn, NPR 25,000/day, NPR 100,000/month."],
    delivery: { label: "Instant to minutes", detail: "Domestic wallet-to-wallet and wallet-to-bank transfers process in real time (instantly); incoming international remittances via eSewa Money Transfer arrive within 3 to 5 minutes on average." },
    extraSources: [src("eSewa · Coverage & terms", "https://blog.esewa.com.np/revision-in-transaction-limits")],
  }),
  khalti: entry("Khalti · Published Fees & Limits", "https://khalti.com/info/charges/", {
    fees: ["P2P transfers: free below NPR 100, free up to 3x/day and 30x/month above NPR 100 (then NPR 10/txn); Bank withdraw from linked bank: first 3/month free, then NPR 10 flat (flat charge for unlinked banks); Visa/Mastercard load: 3% domestic, 5% international; Escrow: NPR 10/txn."],
    limits: ["Min NPR 10 per transfer/payment (min NPR 100 for Escrow). Unverified users capped at NPR 5,000/day and month. Verified limits: Wallet-to-Bank & Bank-to-Wallet NPR 200,000/txn & day, NPR 1,000,000/month; P2P NPR 50,000/txn & day, NPR 500,000/month; Card load NPR 100,000/txn, NPR 200,000/day, NPR 1,000,000/month (SCT NPR 500,000/mo); overnight wallet balance max NPR 50,000."],
    delivery: { label: "Instant to minutes", detail: "Khalti wallet-to-bank withdrawals and P2P transfers settle instantly (within seconds)." },
    extraSources: [src("Khalti · Coverage & terms", "https://khalti.com/info/transaction-limits/")],
  }),
  "combank-lk": entry("Commercial Bank of Ceylon · Published Fees & Limits", "https://www.combank.lk/rates-tariff", {
    fees: ["Inward RemitPlus remittances to ComBank accounts carry 0% beneficiary fee; outward SWIFT telegraphic transfers ~USD 25 from Personal Foreign Currency (PFC) accounts and ~USD 35 from Business Foreign Currency (BFC) accounts plus correspondent bank charges."],
    limits: ["ComBank Digital supports self-managed daily transfer limits by account tier; ComBank Shakthi is capped at LKR 10,000/txn & LKR 50,000/day for transfers, LKR 50,000/day for e-remittances, and LKR 50,000/txn & LKR 100,000/day for cash deposits (standard SWIFT follows Central Bank of Sri Lanka rules)."],
    delivery: { label: "1–3 business days", detail: "RemitPlus / e-Exchange inward remittances to ComBank accounts credit instantly (24/7/365); non-account cash pickups are available instantly over the counter at branches, holiday centers, and partner supermarkets." },
    extraSources: [src("Commercial Bank of Ceylon · Coverage & terms", "https://www.combank.lk/non-resident/sending-money-home/e-exchange")],
  }),
  "click-uz": entry("Click Uzbekistan · Published Fees & Limits", "https://click.uz/en/tarifs", {
    fees: ["Connecting, using, opening, and replenishing Click-Wallet is free; Click-to-Click wallet transfer 0%; merchant payments 0% (1% exceptions); card-to-card 1.1% (min 990 UZS); Click-wallet to plastic card 1.5%; PAYNET wallet top-up 3.0%."],
    limits: ["Light (unidentified) Click-Wallet: max balance 1,875,000 UZS, max monthly transfer 375,000 UZS. Premium (identified) Click-Wallet: max balance 500,000,000 UZS, max single transfer 30,000,000 UZS (up to 100 BCV). Card-to-card transfers carry a 990 UZS minimum fee floor."],
    delivery: { label: "Instant to minutes", detail: "Card-to-card, wallet-to-wallet, and virtual card top-up transfers process instantly (checkout webhooks and confirmations complete within seconds)." },
  }),
  "pasha-bank-az": entry("PASHA Bank Azerbaijan · Published Fees & Limits", "https://www.pashabank.az/en/kob-sme-tarif-paketleri", {
    fees: ["Standard SME tariff: within-bank free; domestic AZN standard 0.18% (2–200 AZN) / urgent 0.21% (3–300 AZN); Visa B2B 0.28% (30–300 USD/EUR/GBP); SWIFT 0.35% (35–400 USD/EUR/GBP); FX 0.35%. Monthly bundles (Start AZN 25/mo, Progress AZN 90/mo, Business AZN 320/mo) include 0% domestic tiers and 0.20%–0.28% FX payments."],
    limits: ["Custom business tariff plans cover AZN 0 to AZN 5,000,000+ (extendable on request); Start/Progress/Business packages include 0% domestic AZN quotas up to 9,000 / 30,000 / 60,000 AZN/month; individual premium Miles&Smiles cards cap fee-free C2C transfers at AZN 5,000–10,000/month."],
    delivery: { label: "Same day to 2 business days", detail: "Within-bank transfers are immediate; domestic AZN transfers settle same-day (or next business day after cut-off); SWIFT gpi international transfers typically deliver within 1 business day." },
    extraSources: [src("PASHA Bank Azerbaijan · Coverage & terms", "https://www.pashabank.az/en/kob-sme-tarifler")],
  }),
  "halyk-bank": entry("Halyk Bank · Published Fees & Limits", "https://halykbank.kz/en/tariffs", {
    fees: ["Halyk-to-Halyk 0 KZT; card-to-other-KZ-bank 250 KZT; Uzbekistan via app 0 KZT; foreign card transfer 0.95% (200–5,000 KZT); SWIFT OUR via SuperApp USD/EUR 0.3% (7,000–70,000 KZT); branch SWIFT USD 0.35% (BEN 25–250 USD / OUR 35–300 USD)."],
    limits: ["Deposit replenishment min KZT 50 / USD 1 / EUR 1 (max unlimited); card limits on untrusted device: min KZT 2,000/txn, daily KZT 500,000, monthly KZT 4,200,000; trusted device monthly limit KZT 10,000,000; foreign ATM withdrawal daily USD 2,000 (raisable to USD 25,000 in app)."],
    delivery: { label: "Instant (local) to 1–3 business days", detail: "Halyk-to-Halyk, local card/account transfers, and Uzbekistan transfers via Halyk app are instant; MoneyGram arrives within minutes; international SWIFT transfers take 2 to 5 business days." },
    extraSources: [src("Halyk Bank · Coverage & terms", "https://halykbank.kz/s3/media/Tarify/2026/12/ENG_%D0%9F%D1%80%D0%B8%D0%BB%D0%BE%D0%B6%D0%B5%D0%BD%D0%B8%D0%B5_2_%D0%A2%D0%B0%D1%80%D0%B8%D1%84%D1%8B%20%D0%A4%D0%9B_09.12.2026.pdf")],
  }),
  "acleda-bank": entry("ACLEDA Bank · Published Fees & Limits", "https://www.acledabank.com.kh/kh/eng/ps_ebinternetbank_fee_transfer.pdf", {
    fees: ["Outbound SWIFT USD: USD 15 (<USD 5,000), USD 16 (USD 5,000–<10,000), 0.15% max USD 100,000 + USD 15 processing fee (>=USD 10,000). EUR/GBP/THB/SGD/VND 0.15% (min 15 / max 100,000 in ccy + processing fee + 2%–4% FX commission if non-USD). Guaranteed OUR +USD 30. Inbound SWIFT free until end of 2026."],
    limits: ["ACLEDA Mobile standard bank account transfer max USD 200,000 (KHR 800M)/txn; KHQR business max USD 200,000 (VIP USD 1,000,000); Swift Go incoming max USD 10,000/txn; Thunes max USD 10,000/txn (USD 1,300 China), max 4 txns/day; branch outbound SWIFT unlimited (no published minimum)."],
    delivery: { label: "Instant (local) to 1–3 business days", detail: "Swift Go incoming transfers up to US$10,000 credit automatically within 4 hours or less during working hours; Thunes inbound/outbound transfers are instant; standard SWIFT transfers settle in 1–3 business days." },
    extraSources: [src("ACLEDA Bank · Coverage & terms", "https://www.acledabank.com.kh/kh/eng/ps_ftintltransfer_swift?id=721")],
  }),
  "ueno-bank": entry("ueno bank · Published Fees & Limits", "https://www.ueno.com.py/wp-content/uploads/2026/07/Tarifario-Agosto-2026.pdf", {
    fees: ["Savings account opening/maintenance: Gs. 0 / US$ 0. ueno-to-ueno & SIPAP interbank transfers via App/Web: free (0 PYG/USD). Outgoing SWIFT USD: SHA US$50 (0h) / US$40 (24h) / US$31 (48h); OUR US$85 / US$75 / US$66. Outgoing SWIFT EUR: SHA EUR 55/44/33; OUR EUR 90/79/68. Incoming SWIFT TT: US$33 / EUR 33 (incl. 10% IVA)."],
    limits: ["Savings opening minimum Gs. 0 / US$ 0. ueno-to-ueno transfers: unlimited. SIPAP App/Web daily cap: Gs. 150,000,000 or USD 70,000/day (individuals); Gs. 3,000,000,000 or USD 400,000/day (legal entities, up to Gs. 20B / USD 1.5M in specific cases); larger amounts require in-branch SIPAP form before 13:30."],
    delivery: { label: "Instant to 1 business day", detail: "Internal ueno-to-ueno and SIPAP interbank transfers are instant; international SWIFT outgoing wires offer 0-hour, 24-hour, and 48-hour value-date tiers." },
  }),
};

/** Published delivery windows for existing providers (each sourced from the provider's own site). */
const PROVIDER_DELIVERY: Record<string, ProviderDeliveryFact> = {
  wise: { label: "Seconds to 2 working days", detail: "Wise says over half of transfers arrive in under 20 seconds and most arrive within 24 hours; bank-funded or exotic corridors take 1–2 working days.", sources: [WISE_FEES] },
  remitly: { label: "Minutes (Express) to 3–5 business days", detail: "Remitly offers Express delivery (minutes via debit/credit card) and Economy delivery (3–5 business days via bank account).", sources: [src("Remitly · Delivery speeds", "https://remitly.com/us/en/money-transfer/large-amounts")] },
  xoom: { label: "Minutes to 1–3 business days", detail: "Xoom says card and PayPal-funded transfers to eligible banks, wallets or cash pickup arrive in minutes; bank-funded transfers can take 1–3 business days.", sources: [src("Xoom · Transfer speeds", "https://www.xoom.com/legal/xoom-transfer-fees")] },
  paypal: { label: "Minutes (wallet) to 1–3 business days", detail: "PayPal wallet-to-wallet transfers post in minutes; withdrawals to a linked bank account typically take 1–3 business days.", sources: [src("PayPal · Consumer fees", "https://www.paypal.com/us/digital-wallet/paypal-consumer-fees")] },
  revolut: { label: "Seconds to 3–5 business days", detail: "Revolut-to-Revolut and local instant transfers (FPS/SEPA Instant) arrive in seconds; international SWIFT bank transfers take 1–5 business days.", sources: [src("Revolut · Outbound transfers", "https://help.revolut.com/help/transfers/outbound-transfers/are-there-any-transfer-limits-on-sending-money-to-a-bank-account/transfer-limits-to-send-money/")] },
  "western-union": { label: "Minutes (cash/card) to 1–5 business days", detail: "Western Union cash pickup and card-funded payouts often arrive in minutes; bank-account transfers take 1–5 business days depending on destination.", sources: [src("Western Union · Terms", "https://www.westernunion.com/us/en/transfer-limits.html")] },
  moneygram: { label: "Minutes (cash/wallet) to 1–3 business days", detail: "MoneyGram cash pickup and debit-funded payouts often arrive in minutes; bank-funded transfers typically settle within 1–3 business days.", sources: [src("MoneyGram · FAQ", "https://www.moneygram.com/us/en/help-center/faq/send-receive/us-federal-remittance-tax/what-is-the-u-s-federal-remittance-tax")] },
  "world-remit": { label: "Minutes to 1–2 business days", detail: "WorldRemit mobile-money and cash-pickup transfers usually arrive within minutes; bank deposits typically settle within 1–2 business days.", sources: [src("WorldRemit · FAQ", "https://www.worldremit.com/en/faq")] },
  "taptap-send": { label: "Seconds to minutes", detail: "Taptap Send says over 90% of card-funded transfers to mobile wallets and supported banks arrive within minutes.", sources: [src("Taptap Send", "https://www.taptapsend.com/")] },
  sendwave: { label: "Seconds to minutes", detail: "Sendwave says most debit-card transfers to mobile-money wallets and partner banks arrive within seconds to minutes.", sources: [src("Sendwave · Support", "https://www.sendwave.com/en/support")] },
  lemfi: { label: "Minutes", detail: "LemFi says most transfers to supported banks and mobile wallets arrive within minutes once funded.", sources: [src("LemFi · Support", "https://support.lemfi.com/hc/en-us/articles/45776845553809-What-fees-will-I-pay")] },
  aspora: { label: "Minutes to 1 business day", detail: "Aspora says instant-funded transfers to Indian banks often arrive in minutes, while standard bank transfers settle within 1 business day.", sources: [src("Aspora · Transfers", "https://www.aspora.com/help/us/transfers")] },
  xe: { label: "Minutes to 1–4 business days", detail: "Xe says card-funded transfers often arrive within minutes and bank-funded transfers typically settle in 1–4 business days.", sources: [src("Xe · Fees & timing", "https://help.xe.com/hc/en-gb/articles/360019908677-What-are-the-fees-for-sending-money")] },
  ria: { label: "Minutes (card/cash) to 1–4 business days", detail: "Ria says debit/credit card and cash-pickup transfers typically deliver in minutes to hours, while bank-funded transfers take 1–4 business days.", sources: [src("Ria Money Transfer", "https://www.riamoneytransfer.com/en-us/send-money-to-india/")] },
  paysend: { label: "Minutes to 1–3 business days", detail: "Paysend card-to-card transfers typically arrive in minutes; bank-account transfers settle in 1–3 business days.", sources: [src("Paysend", "https://paysend.com")] },
  instarem: { label: "Instant to 1–2 business days", detail: "Instarem says many local-rail corridors settle within minutes to same day; standard international transfers take 1–2 business days.", sources: [src("Instarem", "https://www.instarem.com/")] },
  ofx: { label: "1–2 business days", detail: "OFX says major-currency bank transfers typically arrive within 1–2 business days once OFX receives your funds.", sources: [src("OFX · Fee schedule", "https://ofx.com/en-us/legal/fee-schedule")] },
  airwallex: { label: "Same day to 1–3 business days", detail: "Airwallex local-rail payouts often settle same-day or within 1 business day; SWIFT wires take 1–3 business days.", sources: [src("Airwallex · Fee schedule", "https://www.airwallex.com/en-us/terms/fee-schedule")] },
  payoneer: { label: "1–3 business days", detail: "Payoneer says local bank withdrawals typically arrive in 1–2 business days (up to 3–5 business days for select corridors).", sources: [src("Payoneer · Pricing", "https://www.payoneer.com/pricing/")] },
  skydo: { label: "Within 24–48 hours", detail: "Skydo says local-rail USD/GBP/EUR/CAD/AUD export collections typically settle into your Indian bank account within 24–48 hours with instant FIRA.", sources: [src("Skydo", "https://www.skydo.com/send-money-to-india")] },
  infinity: { label: "Within 24 hours", detail: "Infinity says verified international bank-transfer export receipts typically settle into Indian bank accounts within 24 hours with automatic FIRA.", sources: [src("Infinity", "https://www.infinityapp.in/faqs/articles/what-infinity-charges-for-bank-transfer-payments")] },
  mulya: { label: "24–48 hours", detail: "Mulya says international bank collections settle in INR within 24–48 hours and issues FIRS within 24 hours.", sources: [src("Mulya", "https://support.mulya.co/all-about-mulya-fees/355SkxzLmGBVnEpM1FjVqN/what-is-the-fees-charged-by-mulya/q7nerJsqcrvzR4ymt9ChnA")] },
  payglocal: { label: "1–2 business days", detail: "PayGlocal says multi-currency account export receipts settle in INR within 1–2 business days after invoice upload.", sources: [src("PayGlocal", "https://payglocal.in/multi-currency-accounts")] },
  winvesta: { label: "1–2 business days", detail: "Winvesta says local-rail withdrawals from Global Collections Accounts to Indian banks settle in 1–2 business days.", sources: [src("Winvesta", "https://www.winvesta.in/faqs/global-collections-account/what-are-the-charges-for-the-global-collections-account")] },
  xflow: { label: "1 business day", detail: "Xflow says USD ACH and local export collections typically settle into your Indian bank account in 1 business day.", sources: [src("Xflow", "https://www.xflowpay.com/pricing")] },
  payzoll: { label: "1–2 business days", detail: "PayZoll says verified international export collections settle to your Indian bank account within 1–2 business days.", sources: [src("PayZoll", "https://payzoll.finance/payzoll-vs-skydo")] },
  dashx: { label: "Within 24 hours", detail: "DashX says fiat and stablecoin export collections settle to Indian bank accounts within 24 hours with free eFIRA.", sources: [src("DashX", "https://dashx.xyz/pricing")] },
  briskpe: { label: "24–48 hours", detail: "BRISKPE says export collections typically settle into Indian bank accounts within 24–48 hours.", sources: [src("BRISKPE", "https://www.briskpe.com/")] },
  razorpay: { label: "1–2 business days", detail: "Razorpay MoneySaver settles inward export bank transfers within 1–2 business days and issues digital FIRC within 24 hours.", sources: [src("Razorpay MoneySaver", "https://razorpay.com/accept-international-payments/money-saver/")] },
  salt: { label: "1–2 business days", detail: "Salt says inward international business transfers settle in 1–2 business days with free FIRA/FIRC within 24 hours.", sources: [src("Salt", "https://www.salt.pe/international-payments")] },
  eximpe: { label: "1–2 business days", detail: "EximPe settles PA-CB export collections in 1–2 business days with automated e-FIRA.", sources: [src("EximPe", "https://eximpe.com")] },
  "toucan-payments": { label: "1–2 business days", detail: "Toucan CrossStream settles export collections within 1–2 business days with automated e-FIRA.", sources: [src("Toucan Payments", "https://toucanpay.in")] },
  "careem-pay": { label: "Minutes to 1 working day", detail: "Careem Pay says UAE→India transfers often arrive within minutes (up to 1 working day depending on receiving bank).", sources: [src("Careem Pay", "https://www.careem.com/en-AE/send-money-faqs/")] },
  "al-ansari-exchange": { label: "Same day to 2 working days", detail: "Al Ansari Exchange says instant corridors arrive within minutes to same day; standard international bank credits take 1–2 working days.", sources: [src("Al Ansari Exchange", "https://alansariexchange.com/service/remittances/")] },
  "lulu-exchange": { label: "Same day to 2 working days", detail: "LuLu Exchange says UAE bank transfers to South Asia commonly settle same day to 2 working days.", sources: [src("LuLu Exchange", "https://luluexchange.com/services/money-transfer/")] },
  botim: { label: "Minutes to 1 business day", detail: "Botim Money says supported bank and wallet transfers from the UAE arrive in minutes to 1 business day.", sources: [src("Botim Money", "https://botim.me/international-transfer/")] },
  "eand-money": { label: "Minutes to 2 business days", detail: "e& money says instant cash/wallet transfers arrive in minutes and bank-account credits settle within 1–2 business days.", sources: [src("e& money", "https://www.eandmoney.com/en/send-abroad.html")] },
  "stc-bank": { label: "Minutes to 2 business days", detail: "STC Bank Western Union transfers arrive in minutes for cash/wallets and 1–2 business days for bank accounts.", sources: [src("STC Bank", "https://stcbank.com.sa")] },
  "atlantic-money": { label: "2 business days (Standard)", detail: "Atlantic Money says Standard (£3 / €3) transfers settle in 2 business days; optional Express settles faster for an extra fee.", sources: [src("Atlantic Money", "https://support.atlantic.money/")] },
  transfergo: { label: "30 minutes to 1 business day", detail: "TransferGo offers 30-minute Express delivery and Standard next-business-day bank delivery.", sources: [src("TransferGo", "https://www.transfergo.com/en/pricing")] },
  orbitremit: { label: "Same day to 2 business days", detail: "OrbitRemit says once your AUD/NZD deposit clears, most APAC bank payouts arrive within 1–2 business days.", sources: [src("OrbitRemit", "https://support.orbitremit.com/hc/en-us/articles/360015525917-How-much-does-it-cost-to-make-a-transfer")] },
  remitbee: { label: "Minutes to 2 business days", detail: "RemitBee says Interac e-Transfer and Balance-funded transfers often arrive in minutes to 1 business day; EFT takes 1–3 business days.", sources: [src("RemitBee", "https://www.remitbee.com/our-fees")] },
  "b-sharpe": { label: "Same day to 1 business day", detail: "b-sharpe says CHF/EUR exchanges funded before cut-off typically settle same day or on the next business day.", sources: [src("b-sharpe", "https://www.b-sharpe.com/en/compare-b-sharpe-fees/")] },
  currenxie: { label: "Same day to 2 business days", detail: "Currenxie local-rail payouts settle same day to 1 business day; SWIFT transfers take 1–3 business days.", sources: [src("Currenxie", "https://www.currenxie.com/en/pricing")] },
  statrys: { label: "Same day to 2 business days", detail: "Statrys local HK/SG/EU payouts settle same day to 1 business day; SWIFT wires settle in 1–3 business days.", sources: [src("Statrys", "https://statrys.com/pricing")] },
  worldfirst: { label: "Same day to 2 business days", detail: "WorldFirst says same-day local payouts are available on major corridors; SWIFT payouts take 1–3 business days.", sources: [src("WorldFirst", "https://www.worldfirst.com/uk/pricing/")] },
  flip: { label: "Minutes to 1 business day", detail: "Flip Globe (powered by Wise Platform) settles most Asian and European corridors in minutes to 1 business day.", sources: [src("Flip Globe", "https://flip.id")] },
  "sunway-money": { label: "Same day to 2 business days", detail: "Sunway Money says FPX-funded transfers to major APAC corridors typically arrive same day to 2 business days.", sources: [src("Sunway Money", "https://sunwaymoney.com")] },
  sentbe: { label: "Minutes to 1 business day", detail: "SentBe says Express payouts to supported Asian banks and wallets arrive in minutes to 1 business day.", sources: [src("SentBe", "https://www.sentbe.com")] },
  deemoney: { label: "1 working day (DeeNext)", detail: "DeeMoney says its DeeNext bank-transfer service typically delivers to destination banks within 1 working day.", sources: [src("DeeMoney", "https://www.deemoney.com")] },
  nala: { label: "Seconds to minutes", detail: "NALA says transfers to African and South Asian mobile wallets and supported banks typically arrive in seconds to minutes.", sources: [src("NALA", "https://www.nala.com/terms-of-service-usa")] },
  raenest: { label: "Minutes (local) / 1–2 days (ACH)", detail: "Raenest says incoming US ACH clears in 1–2 business days and local NGN/KES/GHS payouts settle within minutes.", sources: [src("Raenest", "https://help.raenest.com")] },
  grey: { label: "Minutes (local) / 1–3 days (ACH)", detail: "Grey says incoming USD/GBP/EUR bank deposits clear in 1–3 business days and local payouts settle in minutes.", sources: [src("Grey", "https://support.grey.co")] },
  cleva: { label: "Minutes (NGN) / 1–2 days (ACH)", detail: "Cleva says incoming US ACH clears in 1–2 business days and NGN bank withdrawals settle within minutes.", sources: [src("Cleva", "https://www.getcleva.com/pricing")] },
  shyft: { label: "1–3 business days (SWIFT)", detail: "Shyft outward international SWIFT transfers typically settle in 1–3 business days.", sources: [src("Shyft", "https://www.shyft.co.za/fees")] },
  global66: { label: "Instant (P2P) to 1–2 business days", detail: "Global66-to-Global66 transfers are instant; international bank payouts settle same day to 2 business days.", sources: [src("Global66", "https://www.global66.com/enviar-dinero/MX/US/")] },
  arq: { label: "Minutes (SPEI/Pix) to 1–2 days (ACH)", detail: "ARQ local SPEI/Pix conversions settle in minutes; US ACH and EUR SEPA transfers settle in 1–2 business days.", sources: [src("ARQ", "https://www.arqfinance.com/en-MX/help/articles/arq-costs-and-fees-mexico")] },
  higlobe: { label: "Minutes (SPEI/Pix) to 1–2 days (ACH)", detail: "Higlobe says local MXN SPEI and BRL Pix withdrawals arrive in minutes (transfers >10,000 USD may hold up to 24h).", sources: [src("Higlobe", "https://www.higlobe.com/pricing")] },
  husky: { label: "1–2 business days", detail: "Husky says incoming USD/EUR/GBP transfers typically convert and settle to your Brazilian BRL bank account within 1–2 business days.", sources: [src("Husky", "https://help.husky.io/hc/en-us/articles/360053702513-What-are-the-prices-at-Husky")] },
  "remessa-online": { label: "1–2 business days", detail: "Remessa Online says verified BRL international sends and receipts typically settle within 1–2 business days.", sources: [src("Remessa Online", "https://ajuda.remessaonline.com.br/hc/pt-br/articles/360019629454-Entenda-os-custos-e-taxas-da-sua-transfer%C3%AAncia-internacional-com-a-Remessa-Online")] },
  techfx: { label: "Same day to 1 business day", detail: "TechFX says PJ export wire receipts settled before cut-off credit your Brazilian bank account same day or next business day.", sources: [src("TechFX", "https://www.techfx.com.br/taxas-de-cambio-para-receber-do-exterior/")] },
  bitso: { label: "Instant (SPEI / PIX) to 1–2 business days", detail: "Bitso settles MXN via SPEI and BRL via PIX instantly 24/7; US wire deposits and withdrawals clear in 1–2 business days.", sources: [src("Bitso", "https://bitso.com")] },
  bookmyforex: { label: "12–48 working hours (SWIFT wire)", detail: "BookMyForex says verified Indian LRS outward wire remittances typically credit overseas bank accounts within 12–48 working hours.", sources: [src("BookMyForex", "https://www.bookmyforex.com/money-transfer/")] },
  singx: { label: "Same day to 1 business day", detail: "SingX says bank-funded transfers from Singapore, Australia and Hong Kong to major Asian and global corridors typically settle same day or within 1 business day.", sources: [src("SingX", "https://www.singx.co/")] },
  flutterwave: { label: "Minutes to 1 business day", detail: "Send by Flutterwave says supported transfers to African bank accounts and mobile wallets typically arrive within minutes.", sources: [src("Send by Flutterwave", "https://send.flutterwave.com/")] },
  hiwipay: { label: "1–2 business days", detail: "HiWiPay says outward student LRS and EXIM export bank transfers typically credit within 1–2 business days.", sources: [src("HiWiPay", "https://hiwipay.com")] },
  hopremit: { label: "1–2 business days", detail: "hopRemit says digital LRS outward SWIFT wires settle to overseas beneficiaries within 1–2 business days.", sources: [src("hopRemit", "https://moneyhop.co")] },
  abound: { label: "Minutes to 1 business day", detail: "Abound says debit and Elite US-to-India transfers arrive in minutes to hours; standard ACH takes 1–3 business days.", sources: [src("Abound", "https://www.joinabound.com")] },
  "canara-bank": { label: "1–3 business days (SWIFT)", detail: "Canara Bank outward LRS SWIFT telegraphic transfers typically credit overseas accounts within 1–3 business days.", sources: [src("Canara Bank", "https://www.canarabank.bank.in")] },
  cashfree: { label: "1–2 business days", detail: "Cashfree Global Collections settles verified export proceeds into Indian bank accounts within 1–2 business days with automated e-FIRA.", sources: [src("Cashfree", "https://www.cashfree.com/global-collections/")] },
  pingpong: { label: "1–2 business days", detail: "PingPong withdraws export and marketplace collections into Indian bank accounts within 1–2 business days.", sources: [src("PingPong", "https://in.pingpongx.com/")] },
  karbon: { label: "1–2 business days", detail: "Karbon Forex settles incoming export transfers into Indian bank accounts within 24–48 hours with automated FIRA.", sources: [src("Karbon", "https://www.karboncard.com/karbon-forex")] },
  refrens: { label: "1–2 business days", detail: "Refrens Global Collections settles international invoice proceeds to Indian bank accounts within 1–2 business days.", sources: [src("Refrens", "https://www.refrens.com")] },
  "priyo-pay": { label: "1–2 business days", detail: "Priyo Pay credits local Bangladeshi bank accounts within 1–2 business days after US USD clearance.", sources: [src("Priyo Pay", "https://pay.priyo.com")] },
  clearshift: { label: "Same day to 2 business days", detail: "Clearshift settles Israeli ILS, USD and EUR FX bank transfers within 1–2 business days.", sources: [src("Clearshift", "https://www.clearshiftinc.com")] },
  walletii: { label: "Minutes to 1 business day", detail: "walletii international mobile remittances from Oman arrive in minutes for cash/wallets and up to 1 business day for banks.", sources: [src("walletii", "https://walletii.om")] },
  alpian: { label: "Same day to 2 business days", detail: "Alpian SEPA payments settle same/next day; international SWIFT wires settle in 1–2 business days.", sources: [src("Alpian", "https://www.alpian.com")] },
  "elevate-pay": { label: "1–2 business days", detail: "Elevate Pay settles US ACH receipts and local currency withdrawals within 1–2 business days.", sources: [src("Elevate Pay", "https://www.elevatepay.co")] },
  uption: { label: "Minutes to 1 business day", detail: "UPTION transfers from Turkey arrive within minutes for wallet/card payouts and up to 1 business day for bank accounts.", sources: [src("UPTION", "https://www.uption.com.tr")] },
  verto: { label: "Same day to 2 business days", detail: "Verto local-rail business payouts settle same day; cross-border SWIFT wires settle in 1–2 business days.", sources: [src("Verto", "https://www.vertofx.com")] },
  sokin: { label: "Same day to 2 business days", detail: "Sokin settles multi-currency local payouts same day to 1 business day and SWIFT wires within 2 business days.", sources: [src("Sokin", "https://sokin.com/pricing")] },
  aspire: { label: "Same day to 2 business days", detail: "Aspire business local-rail FX transfers settle same/next day; SWIFT payouts take 1–2 business days.", sources: [src("Aspire", "https://aspireapp.com")] },
  venn: { label: "Same day to 2 business days", detail: "Venn CAD/USD local business payouts settle same day to 1 business day; wires settle in 1–2 business days.", sources: [src("Venn", "https://www.venn.ca")] },
  loop: { label: "1–2 business days", detail: "Loop Canadian multi-currency business transfers via EFT/ACH settle in 1–2 business days.", sources: [src("Loop", "https://www.bankonloop.com")] },
  pandaremit: { label: "Minutes to 1 business day", detail: "Panda Remit settles transfers to Alipay/WeChat in minutes and bank cards/accounts within 1 business day.", sources: [src("Panda Remit", "https://www.pandaremit.com")] },
  afriex: { label: "Minutes", detail: "Afriex says transfers to supported African and South Asian mobile wallets and bank accounts arrive in minutes.", sources: [src("Afriex", "https://www.afriex.com")] },
  nsave: { label: "1–2 business days", detail: "nsave incoming ACH/FPS/SEPA deposits and local currency withdrawals typically clear within 1–2 business days.", sources: [src("nsave", "https://www.nsave.com/pricing")] },
  profee: { label: "Minutes", detail: "Profee says card-to-card and local European transfers arrive within minutes.", sources: [src("Profee", "https://profee.com")] },
  urpay: { label: "Minutes to 1 business day", detail: "urpay MoneyGram/Al Rajhi transfers arrive in minutes for cash/wallets and up to 1 business day for bank credits.", sources: [src("urpay", "https://urpay.com.sa")] },
  "ooredoo-money": { label: "Minutes to 1 business day", detail: "Ooredoo Money wallet and cash transfers from Qatar arrive within minutes; bank accounts settle in up to 1 day.", sources: [src("Ooredoo Money", "https://www.ooredoo.qa")] },
  "bfc-pay": { label: "Minutes to 1 business day", detail: "BFC Pay Bahrain remittances credit major corridors in minutes to 1 business day.", sources: [src("BFC Pay", "https://www.bfc.com.bh")] },
  wirebarley: { label: "Minutes to 1 business day", detail: "WireBarley APAC online transfers typically arrive in minutes to 1 business day.", sources: [src("WireBarley", "https://www.wirebarley.com")] },
  eversend: { label: "Minutes", detail: "Eversend pan-African mobile-money and local bank payouts arrive in minutes.", sources: [src("Eversend", "https://eversend.co")] },
  tiqmo: { label: "Minutes to 1 business day", detail: "tiqmo Saudi wallet international transfers post in minutes to 1 business day.", sources: [src("tiqmo", "https://tiqmo.com")] },
  futureforex: { label: "1–2 business days", detail: "Future Forex South Africa international bank wires typically settle within 1–2 business days.", sources: [src("Future Forex", "https://futureforex.co.za")] },
  "mama-money": { label: "Minutes to 1 business day", detail: "Mama Money South Africa wallet and cash-pickup transfers arrive in minutes; bank payouts take up to 1 day.", sources: [src("Mama Money", "https://www.mamamoney.co.za")] },
  "felix-pago": { label: "Minutes", detail: "Félix Pago US-to-LatAm WhatsApp transfers credit cash pickup and SPEI/bank accounts within minutes.", sources: [src("Félix Pago", "https://www.felixpago.com")] },
  "al-mulla-exchange": { label: "Minutes to 1 business day", detail: "Al Mulla Exchange Kuwait online bank transfers credit major South/SE Asian banks in minutes to 1 business day.", sources: [src("Al Mulla Exchange", "https://www.almullaexchange.com")] },
  "al-muzaini": { label: "Minutes to 1 business day", detail: "Al Muzaini Exchange Kuwait online remittances settle within minutes to 1 business day.", sources: [src("Al Muzaini Exchange", "https://www.muzaini.com")] },
  "beyon-money": { label: "Minutes to 1 business day", detail: "Beyon Money Bahrain international wallet transfers credit within minutes to 1 business day.", sources: [src("Beyon Money", "https://www.beyonmoney.com")] },
  topremit: { label: "Minutes to 1 business day", detail: "Topremit Indonesian international transfers settle within minutes to 1 business day.", sources: [src("Topremit", "https://topremit.com")] },
  "knightsbridge-fx": { label: "1–2 business days", detail: "KnightsbridgeFX CAD/USD EFT and wire conversions settle within 1–2 business days.", sources: [src("KnightsbridgeFX", "https://www.knightsbridgefx.com")] },
  "flash-payments": { label: "Same day to 1 business day", detail: "Flash Payments AUD international transfers typically settle same day or next business day.", sources: [src("Flash Payments", "https://www.flash-payments.com")] },
  bcremit: { label: "Minutes to 1 business day", detail: "BCRemit credits Philippine bank accounts, GCash and Maya wallets within minutes to 1 business day.", sources: [src("BCRemit", "https://www.bcremit.com")] },
  takenos: { label: "Minutes (local) to 1–2 days (ACH)", detail: "Takenos local LatAm withdrawals post in minutes once USD ACH clears in 1–2 business days.", sources: [src("Takenos", "https://www.takenos.com")] },
  wallbit: { label: "1–2 business days", detail: "Wallbit US ACH receipts clear in 1–2 business days before instant local LatAm withdrawals.", sources: [src("Wallbit", "https://www.wallbit.io")] },
  belo: { label: "Minutes (local) to 1–2 days (ACH)", detail: "belo instant QR/PIX/CVU payouts post in minutes; US ACH funding clears in 1–2 business days.", sources: [src("belo", "https://www.belo.app")] },
  astropay: { label: "Minutes to 1 business day", detail: "AstroPay local-rail wallet transfers via PIX, SPEI and UPI settle within minutes.", sources: [src("AstroPay", "https://www.astropay.com")] },
  "vita-wallet": { label: "Same day to 2 business days", detail: "Vita Wallet international bank transfers from LatAm typically settle same day to 2 business days.", sources: [src("Vita Wallet", "https://vitawallet.io")] },
  grabrfi: { label: "1–2 business days", detail: "GrabrFi US ACH accounts receive in 1–2 business days and credit LatAm local rails within minutes to hours.", sources: [src("GrabrFi", "https://www.grabrfi.com")] },
  "covercy-pay": { label: "1–2 business days", detail: "Covercy ILS/USD/EUR corporate wires typically settle within 1–2 business days.", sources: [src("Covercy", "https://www.covercypay.com")] },
  cenoa: { label: "Minutes to 1 business day", detail: "Cenoa instant local rails and USD conversions settle within minutes to 1 business day.", sources: [src("Cenoa", "https://www.cenoa.com")] },
  transwap: { label: "Same day to 2 business days", detail: "TranSwap APAC/global local payouts arrive same day to 1 business day; SWIFT takes 1–2 days.", sources: [src("TranSwap", "https://www.transwap.com")] },
  "sling-money": { label: "Seconds to minutes", detail: "Sling Money delivers global instant wallet and local-rail bank payouts in seconds to minutes.", sources: [src("Morse (formerly Sling Money)", "https://morsemoney.com")] },
  paga: { label: "Minutes", detail: "Paga settles Nigerian local bank and mobile-wallet payouts in minutes.", sources: [src("Paga", "https://www.mypaga.com")] },
  tazapay: { label: "1–2 business days", detail: "Tazapay cross-border B2B collections settle to local business bank accounts in 1–2 business days.", sources: [src("Tazapay", "https://tazapay.com")] },
  "yellow-card": { label: "Minutes to 1 business day", detail: "Yellow Card pan-African local bank and mobile-money settlements clear within minutes to 1 business day.", sources: [src("Yellow Card", "https://yellowcard.io")] },
  ruul: { label: "1–2 business days", detail: "Ruul invoice settlements payout to freelance local bank accounts in 1–2 business days.", sources: [src("Ruul", "https://ruul.io")] },
  meru: { label: "Minutes to 1 business day", detail: "Meru local bank withdrawals in Bolivia, Paraguay, Costa Rica and Uruguay post within minutes to 1 business day.", sources: [src("Meru", "https://www.getmeru.com")] },
  dlocal: { label: "Same day to 2 business days", detail: "dLocal emerging-market local bank, PIX, SPEI and mobile-money payouts settle same day to 2 business days.", sources: [src("dLocal", "https://www.dlocal.com")] },
  copperx: { label: "Same day to 1 business day", detail: "Copperx settles ACH, SEPA and local bank off-ramps same day to 1 business day.", sources: [src("Copperx", "https://copperx.io/pricing")] },
  multipass: { label: "Same day to 2 business days", detail: "MultiPass FPS and SEPA transfers settle same day; international SWIFT wires settle in 1–2 business days.", sources: [src("MultiPass", "https://multipass.co")] },
  "ifx-payments": { label: "Same day to 2 business days", detail: "IFX Payments corporate FX local payouts arrive same day to 1 business day; SWIFT takes 1–2 days.", sources: [src("IFX Payments", "https://www.ifxpayments.com")] },
  "currency-transfer": { label: "1–2 business days", detail: "CurrencyTransfer FCA-brokered transfers settle to overseas banks within 1–2 business days.", sources: [src("CurrencyTransfer", "https://www.currencytransfer.com")] },
  payhere: { label: "1–2 business days", detail: "PayHere settles international multi-currency merchant proceeds into Sri Lankan LKR banks within 1–2 business days.", sources: [src("PayHere", "https://www.payhere.lk/pricing/")] },
  internetowykantor: { label: "Same day to 1–2 business days", detail: "InternetowyKantor.pl PLN Elixir payouts to partner Polish banks arrive within minutes to same day; EUR SEPA arrives in 1 business day.", sources: [src("InternetowyKantor.pl", "https://internetowykantor.pl/jak-to-dziala/oplaty-rozliczenia/")] },
  dcom: { label: "Minutes to 1 business day", detail: "DCOM Money Express Japan remittances credit partner bank accounts and cash-pickup agents across Asia within minutes to 1 business day.", sources: [src("DCOM Money Express", "https://sendmoney.co.jp/en/fee-rate")] },
  africhange: { label: "Minutes to 1 business day", detail: "Africhange bank and Interac transfers to Nigeria, Ghana, Kenya and India typically arrive within minutes to 1 business day.", sources: [src("Africhange", "https://africhange.com")] },
  sendsprint: { label: "Minutes to same day", detail: "SendSprint card and bank transfers to Nigeria, Ghana, Kenya and South Africa deliver within minutes to same day.", sources: [src("SendSprint", "https://sendsprint.com")] },
  moneytrans: { label: "Minutes to 2 business days", detail: "Moneytrans cash pickup and mobile-wallet transfers arrive in minutes; international bank deposits take 1–2 business days.", sources: [src("Moneytrans", "https://www.moneytrans.eu")] },
  "send-payments": { label: "1–2 business days", detail: "Send Payments AUD and NZD transfers settle to overseas bank accounts in 1–2 business days once funds clear.", sources: [src("Send Payments", "https://www.sendpayments.com")] },
  e9pay: { label: "Minutes to 1 business day", detail: "E9pay South Korea overseas remittances credit major Asian partner banks and cash pickup rails within minutes to 1 business day.", sources: [src("E9pay", "https://www.e9pay.co.kr")] },
  "seven-bank": { label: "Minutes to 1–2 business days", detail: "Seven Bank Western Union cash pickup arrives in minutes; international bank deposits settle in 1–2 business days.", sources: [src("Seven Bank", "https://www.sevenbank.co.jp/soukin/en/")] },
  remitguru: { label: "1–3 business days", detail: "RemitGuru UK/EU/Singapore transfers settle into Indian bank accounts via NEFT/IMPS within 1–3 business days.", sources: [src("RemitGuru", "https://www.remitguru.com")] },
  dolex: { label: "Minutes to 1 business day", detail: "DolEx US-to-LatAm cash pickup is available in minutes; bank deposits credit within minutes to 1 business day.", sources: [src("DolEx", "https://www.dolex.com")] },
  "maxi-transfers": { label: "Minutes to 1 business day", detail: "Maxi Transfers US-to-Mexico and LatAm payouts arrive in minutes for cash pickup and same day to 1 business day for bank deposit.", sources: [src("Maxi Transfers", "https://www.maxitransfers.com")] },
  barri: { label: "Minutes to 1 business day", detail: "Barri Financial Group US-to-Mexico and Central America transfers credit cash pickup in minutes and bank accounts within 1 business day.", sources: [src("Barri", "https://www.barri.com")] },
  kantox: { label: "Same day to 2 business days", detail: "Kantox automated B2B FX settlements clear same day on local rails and 1–2 business days on SWIFT.", sources: [src("Kantox", "https://www.kantox.com")] },
  argentex: { label: "Same day to 2 business days", detail: "Argentex corporate FX spot trades settle same day to T+2 depending on currency cutoffs.", sources: [src("Argentex", "https://www.argentex.com")] },
  "3s-money": { label: "Same day to 2 business days", detail: "3S Money FPS/SEPA/ACH transfers clear same day to 1 business day; global SWIFT wires take 1–2 business days.", sources: [src("3S Money", "https://3s.money")] },
  tipalti: { label: "1–3 business days", detail: "Tipalti local bank/ACH/SEPA payouts settle in 1–2 business days; international wires settle in 1–3 business days.", sources: [src("Tipalti", "https://tipalti.com")] },
  "papaya-global": { label: "Same day to 2 business days", detail: "Papaya Global payroll disbursements arrive same day to 2 business days across 160+ countries via local payment rails.", sources: [src("Papaya Global", "https://www.papayaglobal.com")] },
  remote: { label: "1–3 business days", detail: "Remote contractor and global payroll transfers settle to local bank accounts within 1–3 business days.", sources: [src("Remote", "https://remote.com")] },
  monex: { label: "Same day to 2 business days", detail: "Monex USA corporate wires and local-currency payouts settle same day to 2 business days.", sources: [src("Monex USA", "https://www.monexusa.com")] },
  stonex: { label: "Same day to 2 business days", detail: "StoneX Payments local-rail institutional disbursements settle same day to 2 business days across 140+ currencies.", sources: [src("StoneX Payments", "https://www.stonex.com")] },
  "halo-financial": { label: "Same day to 2 business days", detail: "Halo Financial major currency transfers settle same day to 1–2 business days once cleared.", sources: [src("Halo Financial", "https://www.halofinancial.com")] },
  "spartan-fx": { label: "Same day to 2 business days", detail: "Spartan FX major-currency bank transfers settle same day to 2 business days.", sources: [src("Spartan FX", "https://www.spartanfx.co.uk")] },
  "clear-currency": { label: "Same day to 2 business days", detail: "Clear Currency major GBP/EUR/USD transfers settle same day to 2 business days.", sources: [src("Clear Currency", "https://www.clearcurrency.co.uk")] },
  "rbc-international": { label: "1–5 business days", detail: "RBC International Money Transfers arrive in 1–2 business days on major corridors and up to 2–5 business days on SWIFT routes.", sources: [src("RBC", "https://www.rbcroyalbank.com/banking-services/international-money-transfer/")] },
  "scotiabank-international": { label: "1–5 business days", detail: "Scotiabank International Money Transfers typically arrive in 1–5 business days depending on destination bank clearing.", sources: [src("Scotiabank", "https://www.scotiabank.com/ca/en/personal/bank-accounts/international-money-transfer.html")] },
  "bmo-global": { label: "1–5 business days", detail: "BMO Global Money Transfers typically arrive within 1–5 business days (many corridors within 2 business days).", sources: [src("BMO", "https://www.bmo.com/main/personal/bank-accounts/global-money-transfer/")] },
  westpac: { label: "1–3 business days", detail: "Westpac online international money transfers typically settle in 1–3 business days via SWIFT.", sources: [src("Westpac", "https://www.westpac.com.au/personal-banking/services/international-transfers/")] },
  nab: { label: "1–3 business days", detail: "NAB online international money transfers typically arrive within 1–3 business days.", sources: [src("NAB", "https://www.nab.com.au/personal/international-banking/transfer-money-overseas")] },
  "enbd-directremit": { label: "Instant to 1 business day", detail: "Emirates NBD DirectRemit delivers in 60 seconds to partner banks in India, Pakistan, Philippines, Sri Lanka, Egypt and UK.", sources: [src("Emirates NBD", "https://www.emiratesnbd.com/en/personal-banking/ways-of-banking/directremit")] },
  oyster: { label: "1–3 business days", detail: "Oyster HR payroll and contractor payouts settle to local bank accounts across 180+ countries in 1–3 business days.", sources: [src("Oyster HR", "https://www.oysterhr.com/pricing")] },
  multiplier: { label: "1–3 business days", detail: "Multiplier global payroll and contractor disbursements settle via local payment rails in 1–3 business days across 150+ countries.", sources: [src("Multiplier", "https://www.usemultiplier.com/pricing")] },
  gusto: { label: "2–5 business days", detail: "Gusto international contractor payouts convert USD and settle to overseas local bank accounts in 2–5 business days.", sources: [src("Gusto", "https://gusto.com/product/pricing")] },
  ontop: { label: "Instant (wallet) to 1–3 business days", detail: "Ontop credits worker USD wallets immediately after funding; local bank withdrawals typically settle in 1–3 business days.", sources: [src("Ontop", "https://www.getontop.com/pricing")] },
  rippling: { label: "1–3 business days", detail: "Rippling Global Payroll and contractor disbursements settle in local currencies across 185+ countries in 1–3 business days.", sources: [src("Rippling", "https://www.rippling.com/pricing")] },
  "stc-pay": { label: "Minutes to 2 business days", detail: "stc pay / STC Bank Western Union transfers settle in minutes for cash/wallets and 1–2 business days for bank accounts.", sources: [src("stc pay", "https://stcpay.com.sa/")] },
  sadapay: { label: "Instant (Raast) to 1–2 business days", detail: "SadaPay receives domestic Raast/IBAN transfers instantly; incoming Payoneer and international remittances settle in minutes to 1–2 business days.", sources: [src("SadaPay", "https://sadapay.pk/")] },
  nayapay: { label: "Instant (Raast) to 1–2 business days", detail: "NayaPay credits home remittances and Payoneer withdrawals into PKR wallets in minutes to 1–2 business days.", sources: [src("NayaPay", "https://www.nayapay.com/")] },
  polar: { label: "1–3 business days (payouts)", detail: "Polar settles Merchant of Record creator and SaaS balances via Stripe Express payouts within 1–3 business days.", sources: [src("Polar", "https://polar.sh")] },
  mollie: { label: "Next business day to 2 business days", detail: "Mollie settles European iDEAL, SEPA, and card collections to merchant bank accounts on daily, weekly, or custom schedules.", sources: [src("Mollie", "https://www.mollie.com")] },
  square: { label: "1–2 business days (standard)", detail: "Square settles card and POS proceeds in 1–2 business days on standard schedule (instant transfers available for an extra fee).", sources: [src("Square", "https://squareup.com")] },
  hitpay: { label: "1–3 business days", detail: "HitPay settles PayNow, DuitNow, QRPh, and card collections into local merchant bank accounts in 1–3 business days.", sources: [src("HitPay", "https://www.hitpayapp.com")] },
  "mercado-pago": { label: "Instant to 14–30 days (by plan)", detail: "Mercado Pago settlement timing varies by country, payment rail (Pix/SPEI vs card installments), and selected merchant fee tier.", sources: [src("Mercado Pago", "https://www.mercadopago.com")] },
  paymongo: { label: "1–3 business days (local banks)", detail: "PayMongo settles Philippine e-wallet, QR Ph, and card collections to merchant PHP bank accounts on its published payout schedule.", sources: [src("PayMongo", "https://www.paymongo.com")] },
  xendit: { label: "1–2 business days (local rails)", detail: "Xendit settles Southeast Asian Virtual Account, QRIS, e-wallet, and card collections to merchant balances and local banks in 1–2 business days.", sources: [src("Xendit", "https://www.xendit.co")] },
  "tap-payments": { label: "1–3 business days (GCC)", detail: "Tap Payments settles mada, KNET, Benefit, Apple Pay, and card collections to GCC/MENA merchant bank accounts in 1–3 business days.", sources: [src("Tap Payments", "https://www.tap.company")] },
  ziina: { label: "1–2 business days (UAE AED)", detail: "Ziina settles card, Apple Pay, and payment-link collections into UAE bank accounts in AED within 1–2 business days.", sources: [src("Ziina", "https://ziina.com")] },
  giottus: { label: "Within 24 hours on working days", detail: "Giottus credits INR bank withdrawals to linked Indian bank accounts within 24 hours on working days.", sources: [src("Giottus", "https://www.giottus.com")] },
  flitpay: { label: "Up to 3 working days", detail: "Flitpay settles INR bank withdrawals to verified Indian bank accounts within up to 3 working days.", sources: [src("Flitpay", "https://www.flitpay.com")] },
  zebpay: { label: "Up to 3 working days", detail: "ZebPay processes INR bank withdrawals to verified Indian bank accounts within up to 3 working days.", sources: [src("ZebPay", "https://zebpay.com")] },
  suncrypto: { label: "24–48 hours", detail: "SunCrypto processes INR bank withdrawals to linked Indian accounts within 24–48 hours.", sources: [src("SunCrypto", "https://suncrypto.in")] },
  mudrex: { label: "A few hours", detail: "Mudrex settles verified INR withdrawals to linked Indian bank accounts within a few hours.", sources: [src("Mudrex", "https://mudrex.com")] },
  koinbx: { label: "Instant (IMPS) to 1 business day", detail: "KoinBX processes verified INR bank withdrawals via IMPS/NEFT within minutes to 1 business day.", sources: [src("KoinBX", "https://www.koinbx.com")] },
  coinswitch: { label: "Hours to few business days", detail: "CoinSwitch PRO settles INR bank withdrawals within a few hours to a few business days depending on bank rails.", sources: [src("CoinSwitch", "https://coinswitch.co")] },
  "bank-of-baroda": { label: "1–3 business days (SWIFT)", detail: "Bank of Baroda inward and outward international SWIFT telegraphic transfers typically credit within 1–3 business days.", sources: [src("Bank of Baroda", "https://www.bankofbaroda.bank.in")] },
  "indian-overseas-bank": { label: "1–3 business days (SWIFT)", detail: "Indian Overseas Bank inward and outward SWIFT telegraphic transfers typically credit within 1–3 business days.", sources: [src("Indian Overseas Bank", "https://www.iob.bank.in")] },
};

const FACT_ALIASES: Record<string, string> = {
  worldremit: "world-remit",
  "xoom-paypal": "xoom",
  morse: "sling-money",
  dolarapp: "arq",
  geegpay: "raenest",
  vault: "venn",
  stcpay: "stc-bank",
  vance: "aspora",
  vertofx: "verto",
  "wise-business": "wise",
};

/** Statements for a provider on a route, or null when Railor has read none for it. */
export function providerFacts(slug: string, route: { from: string; to: string; profile?: string }): ProviderFacts | null {
  const raw = slug.replace(/^market:/, "").toLowerCase();
  const key = FACT_ALIASES[raw] ?? raw;
  // The retail IndusFastRemit limit, tax and timing do not apply to service invoices.
  // Without a customer type we cannot identify which of these two products was used.
  if (key === "indusind-bank" && route.from.toUpperCase() === "INR" && route.profile !== "personal") {
    if (route.profile !== "business" || !["USD", "GBP"].includes(route.to.toUpperCase())) return null;
    return entry("IndusInd Bank · Standard trade and remittance charges", "https://www.indusind.bank.in/content/dam/indusind-corporate/schedule-of-charges/trade-and-forex/Standard-Trade-Remittance-Pricing-SOC.pdf", {
      reviewedAt: "2026-12-25",
      fees: ["The standard Form A2 charge is ₹1,000 plus ₹500 for SWIFT. Taxes, conversion costs and other banks’ charges are extra."],
      limits: ["For Indian businesses paying service invoices. Confirm the payment purpose and your account’s tariff with the bank."],
      paperwork: ["Provide Form A2 and the service invoice. The bank may ask for the contract and other supporting documents."],
      extraSources: [src("IndusInd Bank · Service imports, section 9", "https://www.indusind.bank.in/content/dam/indusind-corporate/Other/SOP-for-Handling-International-Trade-Transactions-under-FEMA-23R.pdf")],
    });
  }
  if (key === "wise" || key === "wise-business") {
    const from = route.from.toUpperCase();
    const to = route.to.toUpperCase();
    const limitLines = [...new Set([from, to])].flatMap(code => {
      // Wise's US-to-Europe calculator publishes a lower limit than its
      // general EUR guide. Keep the more specific terms with their own link.
      if (code === "EUR" && from === "USD" && to === "EUR") return [{
        line: "Sending to euros: up to 6 million EUR per transfer. Above 1.2 million EUR the money has to come from your Wise account.",
        source: src("Wise · Send money to Europe from the US", "https://wise.com/us/send-money/send-money-to-europe"),
      }];
      return WISE_LIMITS[code] ? [WISE_LIMITS[code]!] : [];
    });
    const indiaTax = to === "INR" || from === "INR";
    return {
      reviewedAt: REVIEWED_AT,
      fees: {
        lines: [
          "Wise’s fee is worked out as a percentage of the amount you send, plus a fixed fee. The percentage varies by the currency you send, the currency the recipient gets and how you pay. Some ways to pay are free and others carry a fee.",
          "Wise publishes the percentage for each currency on its pricing page; the figure in this price is the one the quote used. Automatic high-value discounts apply above 20,000 GBP / 25,000 USD equivalent per calendar month.",
        ],
        sources: [WISE_FEES, WISE_PRICING],
      },
      limits: {
        lines: [
          "Wise has limits on how much you can send. They depend on the currencies you send to and from, and how you pay.",
          ...limitLines.map((item) => item.line),
          "No fixed minimum transfer amount (must cover the transfer fee).",
        ],
        sources: [WISE_PRICING, ...limitLines.map((item) => item.source)],
      },
      ...(indiaTax ? {
        tax: {
          lines: ["Wise Business India adds 18% GST on conversion and e-FIRC fees for Indian business collections."],
          sources: [WISE_IN_BIZ],
        },
      } : {}),
      delivery: PROVIDER_DELIVERY.wise,
    };
  }
  const base = STATIC_FACTS[key];
  // The two online channels have distinct shared daily limits. Keep the
  // general fact sheet intact when no customer profile is selected.
  if (key === "maybank" && base?.limits && (route.profile === "business" || route.profile === "personal")) {
    return { ...base, limits: { ...base.limits, lines: maybankLimits(route.profile) } };
  }
  const delivery = base?.delivery ?? PROVIDER_DELIVERY[key];
  if (!base && !delivery) return null;
  if (!base) return { reviewedAt: REVIEWED_AT, delivery };
  return delivery && !base.delivery ? { ...base, delivery } : base;
}


/** First-party pricing and limit reference pages across all documented providers. */
export function allProviderFactSources(): Array<{ slug: string; name: string; url: string }> {
  const out: Array<{ slug: string; name: string; url: string }> = [];
  const seen = new Set<string>();
  const push = (slug: string, label: string, url: string) => {
    const key = `${slug} ${url}`;
    if (seen.has(key)) return;
    seen.add(key);
    const name = label.split(" · ")[0]?.trim() || slug;
    out.push({ slug, name, url });
  };
  push("wise", WISE_PRICING.label, WISE_PRICING.url);
  push("wise", WISE_FEES.label, WISE_FEES.url);
  for (const [slug, facts] of Object.entries(STATIC_FACTS)) {
    for (const bucket of [facts.fees, facts.limits]) {
      for (const s of bucket?.sources ?? []) push(slug, s.label, s.url);
    }
  }
  return out;
}

export { isPlaceholder } from "./fact-placeholder";
