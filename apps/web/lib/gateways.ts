/**
 * What payment gateways charge a merchant to accept a payment, and when the
 * money arrives.
 *
 * Every figure was read from the company's own pages on `GATEWAYS_CHECKED`.
 * A rate a company does not publish is left out, never estimated. Rates are
 * list prices: offers, volume discounts and contracts change them.
 *
 * Nobody pays to appear or to rank higher: the order is the fee, then the name.
 */

export const GATEWAYS_CHECKED = "2026-12-11";

export type GatewayMarket = "IN" | "GB" | "NG" | "KE" | "GH" | "ZA" | "GLOBAL";
export type GatewayMethod = "upi" | "mobile_money" | "card" | "bank" | "international_card";

export const GATEWAY_MARKETS: Record<GatewayMarket, { label: string; currency: string; methods: GatewayMethod[]; amounts: number[] }> = {
  IN: { label: "India", currency: "INR", methods: ["upi", "card", "bank", "international_card"], amounts: [500, 2000, 10000, 100000] },
  GB: { label: "UK", currency: "GBP", methods: ["card", "international_card"], amounts: [10, 50, 200, 1000] },
  NG: { label: "Nigeria", currency: "NGN", methods: ["card", "bank", "international_card"], amounts: [2000, 10000, 100000, 500000] },
  KE: { label: "Kenya", currency: "KES", methods: ["mobile_money", "card", "international_card"], amounts: [500, 2000, 10000, 100000] },
  GH: { label: "Ghana", currency: "GHS", methods: ["mobile_money", "card", "international_card"], amounts: [50, 200, 1000, 10000] },
  ZA: { label: "South Africa", currency: "ZAR", methods: ["card", "bank", "international_card"], amounts: [100, 500, 2000, 10000] },
  GLOBAL: { label: "Sell worldwide", currency: "USD", methods: ["card", "international_card"], amounts: [10, 50, 200, 1000] },
};

export function methodLabel(method: GatewayMethod, market: GatewayMarket): string {
  if (method === "upi") return "UPI";
  if (method === "mobile_money") return market === "KE" ? "M-Pesa" : "Mobile money";
  if (method === "card") return market === "GLOBAL" ? "US card" : market === "GB" ? "UK card" : "Local card";
  if (method === "bank") return market === "IN" ? "Netbanking" : "Bank transfer";
  return market === "GLOBAL" ? "Card from outside the US" : market === "GB" ? "EU card" : "Foreign card";
}

export interface GatewayRate {
  /** Percent of the payment. */
  pct: number;
  /** Fixed part in the market's currency. */
  fixed?: number;
  /** The fixed part is not charged below this amount. */
  fixedFrom?: number;
  /** Most the fee can be, in the market's currency. */
  cap?: number;
  /** A charge this table cannot add, such as one set in another currency. */
  plus?: string;
  /** A fixed part set in US dollars, which the calculator converts; `plus` words it for the tables that cannot. */
  fixedUsd?: number;
  /** A fixed part set in the currency the customer pays in. */
  fixedPaid?: number;
}

/** How money paid in another currency reaches the merchant in their own. */
export type Conversion =
  /** The gateway converts at a published margin over the market rate; `ceiling` when it is the most it can be. */
  | { kind: "published"; pct: number; ceiling?: boolean }
  /** Priced in the merchant's currency: the customer's bank converts, at no cost to the merchant. */
  | { kind: "customer" }
  /** Someone converts at a rate that is not published, so a figure is the most the merchant could receive. */
  | { kind: "unpublished"; by: string };

/** A customer paying in a currency that is not the merchant's. */
export interface Abroad {
  /** The fee on such a payment; `by` replaces it for one currency of the customer's. */
  rate?: GatewayRate;
  by?: Partial<Record<string, GatewayRate>>;
  conversion: Conversion;
  /** Merchant countries paid out differently. */
  conversionIn?: Partial<Record<GatewayMarket, Conversion>>;
  /** What each payout also takes, as a share of it. */
  payoutPct?: number;
  /** Concise published wire / minimum payout fee schedule for international settlements. */
  payoutFeeLabel?: string;
  note?: string;
}

export interface Gateway {
  id: string;
  name: string;
  market: GatewayMarket;
  website: string;
  kind: "gateway" | "merchant_of_record";
  rates: Partial<Record<GatewayMethod, GatewayRate>>;
  /** Tax charged on top of the fee, only where the company says its price excludes it. */
  taxPct: number;
  taxName?: string;
  settlement: string;
  /** Absent where no fee is published for a payment from abroad. */
  abroad?: Abroad;
  /** What happens to a payment in the market's own currency that is not paid out in it. */
  homeConversion?: Conversion;
  /** Merchant countries a worldwide seller of record signs up. Absent: all of them here. */
  sellers?: GatewayMarket[];
  /** What sending money out costs, only where read on the company's page. */
  payout?: string;
  offer?: string;
  note?: string;
  /** What its published rules say about trading, forex or crypto businesses. */
  restriction?: { level: "banned" | "conditions"; text: string; url: string };
  /** Published minimum / maximum transaction and settlement limits from the gateway’s own docs. */
  limits?: string[];
  sources: string[];
}

const NOT_PUBLISHED = "Not stated on the pages read";
const razorpayTerms = "https://razorpay.com/terms/";
const payuBanned = "https://devguide.payu.in/website-assets/uploads/2026/02/Clean-040226_Banned-Restricted-Businesses.pdf";
const dodoPolicy = "https://docs.dodopayments.com/miscellaneous/merchant-acceptance";
const dodoPayouts = "https://docs.dodopayments.com/features/payouts/payout-structure";
const paystackPricing = "https://support.paystack.com/en/articles/2130306";
const flutterwavePricing = "https://flutterwave.com/ng/support/pricing/pricing-for-receiving-payment";

const toInr: Conversion = { kind: "unpublished", by: "The bank that settles into rupees" };
const stripeInSupport = "https://support.stripe.com/questions/additional-pricing-information-for-indian-cross-border-sellers";
const creemPayouts = "https://docs.creem.io/merchant-of-record/supported-countries";
const dodoCountries = "https://docs.dodopayments.com/miscellaneous/accepted-countries-and-territories";
const paddlePayouts = "https://www.paddle.com/help/manage/get-paid/can-i-be-paid-in-my-local-currency";

/** A card from abroad, priced in the merchant's own currency. */
const converted = (rate: GatewayRate): Abroad => ({ rate, conversion: { kind: "customer" } });

const paypalFee = (fixedPaid: number): GatewayRate => ({ pct: 4.4, fixedPaid });

const dodoRestriction = { level: "banned", text: "Does not support unlicensed financial tools, investment strategies, banking services or managing funds.", url: dodoPolicy } as const;

export const GATEWAYS: Gateway[] = [
  // India
  {
    id: "razorpay", name: "Razorpay", market: "IN", website: "https://razorpay.com", kind: "gateway",
    rates: { upi: { pct: 2 }, card: { pct: 2 }, bank: { pct: 2 }, international_card: { pct: 3 } },
    taxPct: 18, taxName: "GST",
    settlement: "2 working days (T+2); foreign payments typically 7",
    abroad: { rate: { pct: 3 }, conversion: toInr },
    offer: "No platform fee for new merchants for 90 days or ₹5 lakh, domestic only.",
    note: "UPI has no bank charge, but Razorpay still charges its platform fee on it. Foreign cards are listed as up to 3%.",
    restriction: { level: "banned", text: "Terms ban crypto and virtual currency activity and prohibited investments.", url: razorpayTerms },
    limits: [
      "Minimum transaction ₹1; default per-transaction cap up to ₹5,00,000 for cards/netbanking (UPI ₹1,00,000 standard, up to ₹5,00,000 for approved categories; cross-border PA-CB up to ₹25,00,000).",
    ],
    sources: ["https://razorpay.com/blog/razorpay-payment-gateway-pricing-explained", "https://razorpay.com/docs/payments/settlements"],
  },
  {
    id: "cashfree", name: "Cashfree", market: "IN", website: "https://www.cashfree.com", kind: "gateway",
    rates: { upi: { pct: 1.95 }, card: { pct: 1.95 }, bank: { pct: 1.95 }, international_card: { pct: 2.99 } },
    taxPct: 18, taxName: "GST",
    settlement: "1 to 2 working days; foreign payments typically 2",
    abroad: { rate: { pct: 2.99 }, conversion: toInr },
    offer: "A festive offer waives the fee on a new merchant's first ₹20 lakh of domestic payments until 31 March 2027. GST is still charged.",
    restriction: { level: "conditions", text: "No crypto exchanges or trading platforms. Forex businesses must show FEMA registration.", url: "https://cashfree.com/docs/help/onboarding-related/onboarding-faqs.md" },
    limits: [
      "Minimum transaction ₹1; UPI standard limit ₹1,00,000 per transaction (up to ₹5,00,000 for approved categories; cross-border PA-CB up to ₹25,00,000; configurable Smart Rules in dashboard).",
    ],
    sources: ["https://www.cashfree.com/payment-gateway-charges/", "https://cashfree.com/docs/payments/general-faqs"],
  },
  {
    id: "phonepe", name: "PhonePe", market: "IN", website: "https://www.phonepe.com/business-solutions/payment-gateway/", kind: "gateway",
    rates: { upi: { pct: 1.99 }, card: { pct: 1.99 }, bank: { pct: 1.99 } },
    taxPct: 18, taxName: "GST",
    settlement: "Next working day (T+1)",
    offer: "Its pricing page shows the 1.99% struck out as free for now, with terms.",
    limits: [
      "Minimum transaction ₹1; standard UPI up to ₹1,00,000 per transaction (up to ₹5,00,000 per transaction for verified high-value merchant categories).",
    ],
    sources: ["https://www.phonepe.com/business-solutions/payment-gateway/pricing/", "https://developer.phonepe.com/docs/settlements"],
  },
  {
    id: "payu", name: "PayU", market: "IN", website: "https://payu.in", kind: "gateway",
    rates: { card: { pct: 2 }, bank: { pct: 2 }, international_card: { pct: 3 } },
    taxPct: 18, taxName: "GST",
    settlement: "2 working days (T+2); foreign payments 3",
    abroad: { rate: { pct: 3 }, conversion: toInr },
    note: "Its price table has no UPI rate. Pricing varies by business type and volume.",
    restriction: { level: "banned", text: "Unauthorised forex merchants are on its banned list.", url: payuBanned },
    limits: [
      "Minimum transaction ₹1; UPI capped at ₹1,00,000 per transaction; card and netbanking caps depend on issuing bank and merchant risk profile.",
    ],
    sources: ["https://payu.in/pricing/", "https://docs.payu.in/docs/faqs-for-dashboard"],
  },
  {
    id: "instamojo", name: "Instamojo", market: "IN", website: "https://www.instamojo.com", kind: "gateway",
    rates: { upi: { pct: 2, fixed: 3 }, card: { pct: 2, fixed: 3 }, bank: { pct: 2, fixed: 3 } },
    taxPct: 18, taxName: "GST",
    settlement: NOT_PUBLISHED,
    note: "Gateway and payment link rates. Corporate cards cost 3% + INR 3, foreign cards are quoted on request, and the free online store plan charges 5% + INR 3.",
    limits: [
      "Minimum transaction ₹9; default single-transaction cap up to ₹1,00,000 (basic KYC capped at ₹10,000/month until business KYC completes).",
    ],
    sources: ["https://www.instamojo.com/pricing/"],
  },
  {
    id: "easebuzz", name: "Easebuzz", market: "IN", website: "https://www.easebuzz.in", kind: "gateway",
    rates: {},
    taxPct: 18, taxName: "GST",
    settlement: "1 working day (T+1), all methods",
    note: "Publishes no rates: pricing is quoted per business.",
    limits: [
      "Minimum transaction ₹1; no arbitrary platform cap (UPI capped at ₹1,00,000 per transaction under NPCI rules).",
    ],
    sources: ["https://www.easebuzz.in/pricing/"],
  },
  {
    id: "stripe-in", name: "Stripe", market: "IN", website: "https://stripe.com/in", kind: "gateway",
    rates: { card: { pct: 2 }, international_card: { pct: 3, plus: "4.3% if charged in USD; 2% more when converting currency" } },
    taxPct: 18, taxName: "GST",
    settlement: NOT_PUBLISHED,
    abroad: { rate: { pct: 4.3 }, conversion: { kind: "published", pct: 2 } },
    note: "New Indian accounts are by invitation.",
    restriction: { level: "banned", text: "Funded prop trading is on its prohibited list.", url: "https://stripe.com/legal/restricted-businesses" },
    limits: [
      "Minimum charge 0.50 USD equivalent (₹1 for domestic INR); India cross-border export transactions capped at ₹25,00,000 per transaction under RBI rules.",
    ],
    sources: ["https://stripe.com/en-in/pricing", stripeInSupport],
  },
  {
    id: "dodo-in", name: "Dodo Payments", market: "IN", website: "https://dodopayments.com", kind: "merchant_of_record",
    rates: { upi: { pct: 4, fixedUsd: 0.15, plus: "$0.15 a payment" }, card: { pct: 4, fixedUsd: 0.15, plus: "$0.15 a payment" } },
    taxPct: 0,
    settlement: "Twice a month by default; weekly on request",
    note: "Sells on your behalf and handles sales tax. Payouts in INR have been discontinued. Its page also notes international fees under this rate.",
    homeConversion: { kind: "unpublished", by: "Your bank, which converts Dodo's dollar payout back to rupees," },
    restriction: dodoRestriction,
    limits: [
      "Minimum checkout 0.50 USD (₹5 INR, 1 USD subscriptions); minimum merchant payout threshold 50 USD (default 100 USD); custom maximum cart limits configurable in dashboard.",
    ],
    sources: ["https://dodopayments.com/pricing", dodoPayouts],
  },
  {
    id: "paypal-in", name: "PayPal", market: "IN", website: "https://www.paypal.com/in", kind: "gateway",
    rates: { international_card: { pct: 4.4, plus: "$0.30 on USD payments, and a markup on currency conversion" } },
    taxPct: 0,
    settlement: NOT_PUBLISHED,
    // No AED here: PayPal does not take it.
    abroad: {
      by: { USD: paypalFee(0.3), EUR: paypalFee(0.35), GBP: paypalFee(0.2), CAD: paypalFee(0.3), AUD: paypalFee(0.3), SGD: paypalFee(0.5) },
      conversion: { kind: "published", pct: 3 },
    },
    note: "Indian accounts receive foreign payments only.",
    limits: [
      "Minimum transaction 0.01 USD; India export receipts capped at 10,000 USD per transaction (RBI PA-CB statutory ceiling ₹25,00,000 per transaction).",
    ],
    sources: ["https://www.paypal.com/in/business/paypal-business-fees"],
  },

  // United Kingdom
  {
    id: "stripe-gb", name: "Stripe", market: "GB", website: "https://stripe.com/gb", kind: "gateway",
    rates: { card: { pct: 1.5, fixed: 0.2 }, international_card: { pct: 2.5, fixed: 0.2 } },
    taxPct: 0,
    settlement: NOT_PUBLISHED,
    // European cards pay in euros; others are charged the rate for cards from further away.
    abroad: { rate: { pct: 3.15, fixed: 0.2 }, by: { EUR: { pct: 2.5, fixed: 0.2 } }, conversion: { kind: "published", pct: 2 } },
    note: "Standard UK cards. Premium UK cards and cards from outside Europe cost more.",
    restriction: { level: "banned", text: "Funded prop trading is on its prohibited list.", url: "https://stripe.com/legal/restricted-businesses" },
    limits: [
      "Minimum charge 0.50 GBP; standard API charge maximum up to 999,999.99 GBP per single charge (subject to merchant risk profile and banking rail caps).",
    ],
    sources: ["https://stripe.com/gb/pricing"],
  },
  {
    id: "paystrax", name: "Paystrax", market: "GB", website: "https://paystrax.com", kind: "gateway",
    rates: {},
    taxPct: 0,
    settlement: NOT_PUBLISHED,
    note: "Direct Visa and Mastercard acquirer for UK and European (EEA) merchants. Quotes interchange-plus pricing to each business.",
    restriction: { level: "conditions", text: "Says forex and financial brokerage need extra checks, which affect the account and its price.", url: "https://paystrax.com/pricing/" },
    limits: [
      "Minimums and maximums are underwritten per merchant acquiring agreement and risk profile (no universal fixed cap).",
    ],
    sources: ["https://paystrax.com/pricing/", "https://paystrax.com/"],
  },

  // Nigeria
  {
    id: "paystack-ng", name: "Paystack", market: "NG", website: "https://paystack.com", kind: "gateway",
    rates: {
      card: { pct: 1.5, fixed: 100, fixedFrom: 2500, cap: 2000 },
      bank: { pct: 1.5, fixed: 100, fixedFrom: 2500, cap: 2000 },
      international_card: { pct: 3.9, fixed: 100 },
    },
    taxPct: 0,
    settlement: "Next working day (T+1)",
    abroad: converted({ pct: 3.9, fixed: 100 }),
    payout: "NGN 10, 25 or 50 a transfer, by size (up to 5,000, up to 50,000, above)",
    limits: [
      "Minimums vary by payment channel (local NGN fee capped at 2,000 NGN); transaction limits scale by Basic, Intermediate and Full KYC business tiers.",
    ],
    sources: [paystackPricing, "https://paystack.com/pricing"],
  },
  {
    id: "flutterwave-ng", name: "Flutterwave", market: "NG", website: "https://flutterwave.com", kind: "gateway",
    rates: { card: { pct: 2 }, bank: { pct: 2 }, international_card: { pct: 4.8 } },
    taxPct: 7.5, taxName: "VAT",
    settlement: "Next day for local payments",
    abroad: converted({ pct: 4.8 }),
    payout: "NGN 10, 25 or 50 a transfer, by size (up to 5,000, up to 50,000, above), plus VAT",
    limits: [
      "Minimum settlement payout 100 NGN (1,000 USD/GBP/EUR for foreign-currency settlements); per-transaction caps vary by channel and merchant KYB tier.",
    ],
    sources: ["https://flutterwave.com/ng/pricing"],
  },

  // Kenya
  {
    id: "paystack-ke", name: "Paystack", market: "KE", website: "https://paystack.com", kind: "gateway",
    rates: { mobile_money: { pct: 1.5 }, card: { pct: 2.9 }, international_card: { pct: 3.8 } },
    abroad: converted({ pct: 3.8 }),
    taxPct: 0,
    settlement: NOT_PUBLISHED,
    limits: [
      "Minimum automated payout threshold 100 KES; transaction caps scale by KYC business tier and M-Pesa/card rail limits.",
    ],
    sources: [paystackPricing],
  },
  {
    id: "flutterwave-ke", name: "Flutterwave", market: "KE", website: "https://flutterwave.com", kind: "gateway",
    rates: { mobile_money: { pct: 2.9 }, card: { pct: 3.2 }, international_card: { pct: 4.8 } },
    taxPct: 16, taxName: "VAT",
    settlement: "Next day for local payments",
    abroad: converted({ pct: 4.8 }),
    payout: "KES 100 a transfer to a bank or mobile money, plus VAT",
    limits: [
      "Minimum settlement payout 20 KES; M-Pesa and card transaction caps vary by channel (typically up to 150,000 KES per M-Pesa transaction) and KYB tier.",
    ],
    sources: ["https://flutterwave.com/ke/pricing"],
  },

  // Ghana
  {
    id: "paystack-gh", name: "Paystack", market: "GH", website: "https://paystack.com", kind: "gateway",
    rates: { mobile_money: { pct: 1.95 }, card: { pct: 1.95 }, international_card: { pct: 1.95 } },
    abroad: converted({ pct: 1.95 }),
    taxPct: 0,
    settlement: NOT_PUBLISHED,
    limits: [
      "Minimum automated payout threshold 50 GHS; transaction caps scale by KYC business tier and mobile-money/card rail limits.",
    ],
    sources: [paystackPricing],
  },
  {
    id: "flutterwave-gh", name: "Flutterwave", market: "GH", website: "https://flutterwave.com", kind: "gateway",
    rates: { mobile_money: { pct: 2 }, card: { pct: 2.6 }, international_card: { pct: 4.8 } },
    abroad: converted({ pct: 4.8 }),
    taxPct: 0,
    settlement: NOT_PUBLISHED,
    note: "Tax may be added.",
    limits: [
      "Minimums vary by mobile-money/card rail; transaction and payout caps depend on channel and merchant KYB tier.",
    ],
    sources: [flutterwavePricing],
  },

  // South Africa
  {
    id: "paystack-za", name: "Paystack", market: "ZA", website: "https://paystack.com", kind: "gateway",
    rates: { card: { pct: 2.9, fixed: 1 }, bank: { pct: 2 }, international_card: { pct: 3.1, fixed: 1 } },
    abroad: converted({ pct: 3.1, fixed: 1 }),
    taxPct: 15, taxName: "VAT",
    settlement: NOT_PUBLISHED,
    limits: [
      "Minimums vary by payment channel; card and EFT transaction caps scale by verified South African KYC business tier.",
    ],
    sources: [paystackPricing],
  },
  {
    id: "flutterwave-za", name: "Flutterwave", market: "ZA", website: "https://flutterwave.com", kind: "gateway",
    rates: { card: { pct: 2.9, fixed: 1 }, international_card: { pct: 4.8 } },
    abroad: converted({ pct: 4.8 }),
    taxPct: 15, taxName: "VAT",
    settlement: NOT_PUBLISHED,
    limits: [
      "Minimum settlement payout 20 ZAR; card transaction and payout caps depend on channel and merchant KYB tier.",
    ],
    sources: [flutterwavePricing],
  },
  {
    id: "yoco", name: "Yoco", market: "ZA", website: "https://www.yoco.com", kind: "gateway",
    rates: { card: { pct: 2.95, fixed: 2 }, international_card: { pct: 3.5, fixed: 2 } },
    abroad: converted({ pct: 3.5, fixed: 2 }),
    taxPct: 15, taxName: "VAT",
    settlement: "1 to 2 business days",
    note: "Online rate on its free plan, up to R50,000 of card sales a month. Lower above that.",
    limits: [
      "Minimum online transaction 2 ZAR; Core plan up to 50,000 ZAR/month card volume, Pro up to 200,000 ZAR/month (higher custom volumes available by risk tier).",
    ],
    sources: ["https://www.yoco.com/za/pricing/"],
  },

  // Selling worldwide, in US dollars
  {
    id: "creem", name: "Creem", market: "GLOBAL", website: "https://www.creem.io", kind: "merchant_of_record",
    rates: { card: { pct: 3.9, fixed: 0.4 }, international_card: { pct: 3.9, fixed: 0.4 } },
    taxPct: 0,
    settlement: "Paid out on the 1st and 15th",
    abroad: {
      rate: { pct: 3.9, fixedUsd: 0.4 },
      conversion: { kind: "unpublished", by: "Creem's banking partner" },
      // Selling into dollars, Creem says its fee already covers the sale's currency.
      conversionIn: { GLOBAL: { kind: "published", pct: 0 } },
      payoutPct: 1,
      payoutFeeLabel: "1% or $7 min per payout",
      note: "The payout fee is 1% or $7 a payout, whichever is higher.",
    },
    limits: [
      "No fixed maximum order cap published (subject to card-network and anti-fraud risk limits); non-SEPA bank payouts carry a 7 USD minimum payout fee.",
    ],
    sources: ["https://www.creem.io/pricing", creemPayouts],
  },
  {
    id: "dodo", name: "Dodo Payments", market: "GLOBAL", website: "https://dodopayments.com", kind: "merchant_of_record",
    rates: { card: { pct: 4, fixed: 0.4 }, international_card: { pct: 5.5, fixed: 0.4 } },
    taxPct: 0,
    settlement: "Twice a month by default; weekly on request",
    note: "Subscriptions and PayPal cost more.",
    sellers: ["IN", "GB", "GH", "ZA", "GLOBAL"],
    abroad: {
      rate: { pct: 5.5, fixedUsd: 0.4 },
      by: { USD: { pct: 4, fixedUsd: 0.4 } },
      conversion: { kind: "unpublished", by: "Your bank, which converts Dodo's dollar payout," },
      // Dodo pays pounds out itself; rupees, rand and cedis it does not.
      conversionIn: { GB: { kind: "unpublished", by: "Dodo, which pays out in pounds," }, GLOBAL: { kind: "customer" } },
      payoutFeeLabel: "$5 under $1,000 · $25 SWIFT wire",
      note: "Each payout under $1,000 also costs $5, and a SWIFT payout $25.",
    },
    restriction: dodoRestriction,
    limits: [
      "Minimum checkout 0.50 USD (1 USD subscriptions); minimum merchant payout threshold 50 USD (default 100 USD); custom maximum cart limits configurable in dashboard.",
    ],
    sources: ["https://dodopayments.com/pricing", dodoPayouts, dodoCountries],
  },
  {
    id: "paddle", name: "Paddle", market: "GLOBAL", website: "https://www.paddle.com", kind: "merchant_of_record",
    rates: { card: { pct: 5, fixed: 0.5 }, international_card: { pct: 5, fixed: 0.5 } },
    taxPct: 0,
    settlement: "Paid out monthly, 1st–15th, $100 min",
    abroad: {
      rate: { pct: 5, fixedUsd: 0.5 },
      conversion: { kind: "unpublished", by: "Your bank, which converts Paddle's dollar payout," },
      // Paddle pays out pounds and rand itself, at a margin it caps.
      conversionIn: { GB: { kind: "published", pct: 1.5, ceiling: true }, ZA: { kind: "published", pct: 1.5, ceiling: true }, GLOBAL: { kind: "unpublished", by: "Paddle" } },
      payoutFeeLabel: "$15 SWIFT wire (or Payoneer FX)",
      note: "Monthly payouts ($100 min). Non-local SWIFT wires carry a $15 fee; Payoneer payouts avoid the wire fee but carry Payoneer FX fees.",
    },
    limits: [
      "Minimum merchant payout threshold 100 USD (balances under 100 USD roll over); checkout quantity limits configurable per product with no fixed order ceiling.",
    ],
    sources: ["https://www.paddle.com/pricing", paddlePayouts, "https://www.paddle.com/help/manage/get-paid/when-will-i-be-paid"],
  },
];

export interface GatewayCost {
  gateway: Gateway;
  rate: GatewayRate | null;
  /** Fee before tax, tax on the fee, and what reaches the merchant. Null when no rate is published. */
  fee: number | null;
  tax: number | null;
  net: number | null;
}

const cents = (value: number) => Math.round(value * 100) / 100;

export function gatewayCost(gateway: Gateway, method: GatewayMethod, amount: number): GatewayCost {
  const rate = gateway.rates[method] ?? null;
  if (!rate || !(amount > 0)) return { gateway, rate, fee: null, tax: null, net: null };
  const fixed = rate.fixed && (!rate.fixedFrom || amount >= rate.fixedFrom) ? rate.fixed : 0;
  const raw = (amount * rate.pct) / 100 + fixed;
  const fee = cents(Math.min(raw, rate.cap ?? raw));
  const tax = cents((fee * gateway.taxPct) / 100);
  return { gateway, rate, fee, tax, net: cents(amount - fee - tax) };
}

/**
 * Every gateway in a market for one payment, cheapest first. A rate that has a
 * charge this table cannot add sorts by what it can, and says what is missing.
 * Gateways with no published rate for the method come last.
 */
export function compareGateways(market: GatewayMarket, method: GatewayMethod, amount: number): GatewayCost[] {
  return GATEWAYS.filter((gateway) => gateway.market === market)
    .map((gateway) => gatewayCost(gateway, method, amount))
    .sort(
      (a, b) =>
        Number(a.net === null) - Number(b.net === null) ||
        Number(Boolean(a.rate?.plus)) - Number(Boolean(b.rate?.plus)) ||
        (b.net ?? 0) - (a.net ?? 0) ||
        a.gateway.name.localeCompare(b.gateway.name),
    );
}

export function rateText(rate: GatewayRate, currency: string, paid = currency): string {
  const money = (value: number, code = currency) => `${code} ${value.toLocaleString("en-US", Number.isInteger(value) ? {} : { minimumFractionDigits: 2 })}`;
  return [
    `${rate.pct}%`,
    rate.fixed ? ` + ${money(rate.fixed)}` : "",
    rate.fixedPaid ? ` + ${money(rate.fixedPaid, paid)}` : "",
    rate.fixedUsd && !rate.plus ? ` + ${money(rate.fixedUsd, "USD")}` : "",
    rate.fixedFrom ? ` from ${money(rate.fixedFrom)}` : "",
    rate.cap ? `, at most ${money(rate.cap)}` : "",
    rate.plus ? `, plus ${rate.plus}` : "",
  ].join("");
}

/** What a customer abroad can pay in, besides the merchant's own currency. */
export const FOREIGN_CURRENCIES = ["USD", "EUR", "GBP", "AED", "CAD", "AUD", "SGD"] as const;

export const payerCurrencies = (market: GatewayMarket): string[] => {
  const own = GATEWAY_MARKETS[market].currency;
  return [own, ...FOREIGN_CURRENCIES.filter((code) => code !== own)];
};

/** At home every local way to pay; from abroad, a card. */
export function paymentMethods(market: GatewayMarket, paid: string): GatewayMethod[] {
  const { currency, methods } = GATEWAY_MARKETS[market];
  if (paid !== currency) return ["international_card"];
  return market === "GLOBAL" ? methods : methods.filter((method) => method !== "international_card");
}

/** Who can take this payment for a merchant: their country's gateways, and from abroad the worldwide sellers of record too. */
export function gatewaysFor(market: GatewayMarket, paid: string): Gateway[] {
  const local = GATEWAYS.filter((gateway) => gateway.market === market);
  if (market === "GLOBAL" || paid === GATEWAY_MARKETS[market].currency) return local;
  return [
    ...local.filter((gateway) => gateway.kind === "gateway"),
    ...GATEWAYS.filter((gateway) => gateway.market === "GLOBAL" && (!gateway.sellers || gateway.sellers.includes(market))),
  ];
}

export interface PaymentInput {
  /** The merchant's country, which sets the currency they receive. */
  market: GatewayMarket;
  /** The currency the customer pays in, and how much of it. */
  paid: string;
  amount: number;
  method: GatewayMethod;
  /** Mid-market: one unit of the paid currency, and one US dollar, in the merchant's currency. */
  midRate: number;
  usdRate: number;
}

/** One payment through one gateway. Every money figure is in the merchant's currency. */
export interface PaymentQuote {
  gateway: Gateway;
  rate: GatewayRate | null;
  /** The payment at mid-market, before anyone takes anything. */
  gross: number | null;
  fee: number | null;
  tax: number | null;
  conversionCost: number | null;
  payoutCost: number | null;
  net: number | null;
  /** Null when nothing is converted. */
  conversion: Conversion | null;
  /** False when a cost is known to exist but is not published, so `net` is the most it could be. */
  complete: boolean;
}

export function quotePayment(gateway: Gateway, { market, paid, amount, method, midRate, usdRate }: PaymentInput): PaymentQuote {
  const abroad = paid === GATEWAY_MARKETS[market].currency ? undefined : gateway.abroad;
  const foreign = paid !== GATEWAY_MARKETS[market].currency;
  const rate = (foreign ? abroad?.by?.[paid] ?? abroad?.rate : gateway.rates[method]) ?? null;
  const mid = foreign ? midRate : 1;
  const conversion = foreign ? (abroad ? abroad.conversionIn?.[market] ?? abroad.conversion : null) : gateway.homeConversion ?? null;
  if (!rate || !(amount > 0) || !(mid > 0) || !(usdRate > 0)) {
    return { gateway, rate, gross: null, fee: null, tax: null, conversionCost: null, payoutCost: null, net: null, conversion, complete: false };
  }
  const gross = cents(amount * mid);
  const fixed = (rate.fixed && (!rate.fixedFrom || gross >= rate.fixedFrom) ? rate.fixed : 0) + (rate.fixedUsd ?? 0) * usdRate + (rate.fixedPaid ?? 0) * mid;
  const raw = (gross * rate.pct) / 100 + fixed;
  const fee = cents(Math.min(raw, rate.cap ?? raw));
  const tax = cents((fee * gateway.taxPct) / 100);
  const settled = gross - fee - tax;
  const conversionCost = cents(conversion?.kind === "published" ? (settled * conversion.pct) / 100 : 0);
  const payoutCost = cents(abroad?.payoutPct ? ((settled - conversionCost) * abroad.payoutPct) / 100 : 0);
  const complete = conversion?.kind !== "unpublished" && (!rate.plus || rate.fixedUsd !== undefined);
  return { gateway, rate, gross, fee, tax, conversionCost, payoutCost, net: cents(settled - conversionCost - payoutCost), conversion, complete };
}

/**
 * Every gateway for one payment, most received first and unpublished ones last.
 * So the first row is provably the cheapest only when its figure is complete:
 * an incomplete one can only turn out lower.
 */
export function quotePayments(input: PaymentInput): PaymentQuote[] {
  return gatewaysFor(input.market, input.paid)
    .map((gateway) => quotePayment(gateway, input))
    .sort(
      (a, b) =>
        Number(a.net === null) - Number(b.net === null) ||
        (b.net ?? 0) - (a.net ?? 0) ||
        Number(b.complete) - Number(a.complete) ||
        a.gateway.name.localeCompare(b.gateway.name),
    );
}

/** When the money lands, for a headline. A foreign payment can take longer than a local one. */
export function settlementFor({ settlement }: Gateway, foreign: boolean): string {
  const abroadDays = settlement.match(/foreign payments (?:typically )?(\d+)/)?.[1];
  if (foreign && abroadDays) return `${abroadDays} working days`;
  // A time given for local payments only says nothing about one from abroad.
  if (settlement.startsWith("Not stated") || (foreign && settlement.includes("local payments"))) return "Not published";
  return settlement.split(/[;(]| for local payments/)[0]!.trim();
}

export const arrivesText = (when: string) =>
  when === "Not published" ? "Arrival time not published" : when.startsWith("Paid out") ? when : `${when.startsWith("Twice") ? "Paid out" : "Arrives"} ${when.toLowerCase()}`;

export type GatewayTagTone = "mor" | "gateway" | "tax" | "warn" | "neutral";

export interface GatewayTag {
  label: string;
  tone: GatewayTagTone;
  heading: string;
  detail: string;
  extra?: string;
}

/** Compact list tags highlighting MoR vs Gateway, tax burden, FX gaps, and extra payout fees. */
export function gatewayListTags(quote: PaymentQuote, market: GatewayMarket, foreign: boolean): GatewayTag[] {
  const { gateway, conversion } = quote;
  const tags: GatewayTag[] = [];

  if (gateway.kind === "merchant_of_record") {
    tags.push({
      label: "MoR",
      tone: "mor",
      heading: "Merchant of Record (MoR)",
      detail: `${gateway.name} acts as the legal reseller to your customer, handles checkout, refunds and chargebacks, and pays out your net proceeds.`,
      extra: "Usually charges ~4.5%–5% + payout fees because global tax & compliance are built in.",
    });
    tags.push({
      label: "No tax burden",
      tone: "tax",
      heading: "No global tax filing burden",
      detail: `${gateway.name} calculates, collects, files and remits VAT, GST and US state sales tax in every buyer jurisdiction as Merchant of Record.`,
      extra: market === "IN"
        ? "You only report your net payout income in India — zero foreign VAT/GST registrations needed."
        : "You only report your net payout income in your home country — zero foreign VAT/GST registrations needed.",
    });
  } else {
    tags.push({
      label: "Gateway",
      tone: "gateway",
      heading: "Payment Gateway (Aggregator)",
      detail: `${gateway.name} processes the card/wallet payment and settles to your account while you remain the legal seller of record.`,
      extra: "Lower headline processing fee (~2%–4.4%), but compliance stops at payment processing.",
    });
    if (foreign) {
      tags.push({
        label: "You handle tax",
        tone: "warn",
        heading: "You handle buyer sales tax & VAT",
        detail: "As seller of record, you are responsible for tracking thresholds, registering, filing and remitting US sales tax, EU VAT, UK VAT and local GST abroad.",
        extra: "Compare against an MoR if selling globally to consumers or small businesses.",
      });
    }
  }

  if (conversion?.kind === "unpublished") {
    tags.push({
      label: "Exchange rate extra",
      tone: "warn",
      heading: "Unpublished FX conversion margin",
      detail: market === "IN"
        ? "Neither the provider nor its settling bank publishes the live USD→INR (or foreign→local) spread beforehand, so your real cost exceeds the headline fee."
        : "Neither the provider nor its settling bank publishes the live foreign→local currency spread beforehand, so your real cost exceeds the headline fee.",
      extra: gateway.abroad?.note,
    });
  }

  if (foreign && gateway.abroad?.payoutFeeLabel) {
    tags.push({
      label: gateway.id === "creem" ? "$7 min payout" : "Payout fee extra",
      tone: "warn",
      heading: gateway.id === "creem" ? "Payout fee & $7 minimum withdrawal" : "Additional payout / wire fee",
      detail: gateway.abroad.payoutFeeLabel,
      extra: "Applied when moving settled balance out to your bank account.",
    });
  }

  if (gateway.id === "stripe-in") {
    tags.push({
      label: "Invite only",
      tone: "neutral",
      heading: "Invite-only onboarding in India",
      detail: "Stripe India requires an invite or waitlist approval before opening new merchant accounts.",
    });
  }

  return tags;
}

/** A single seller role for each list row, independent of the quote currency. */
export function gatewayRole(gateway: Gateway): GatewayTag {
  return gateway.kind === "merchant_of_record"
    ? {
        label: "MoR · Handles tax",
        tone: "mor",
        heading: "Merchant of record",
        detail: `${gateway.name} is the seller at checkout and handles applicable sales tax on the purchase.`,
      }
    : {
        label: "You handle tax",
        tone: "neutral",
        heading: "Payment gateway",
        detail: `${gateway.name} processes the payment. You remain the seller and handle applicable sales tax.`,
      };
}

/** The selected header already names the business model. Explain what it means for this sale. */
export function gatewayDetailTags(quote: PaymentQuote, market: GatewayMarket, foreign: boolean): GatewayTag[] {
  const { gateway } = quote;
  const tags: GatewayTag[] = [{
    ...gatewayRole(gateway),
    label: gateway.kind === "merchant_of_record" ? "Handles sales tax" : "You handle sales tax",
    tone: gateway.kind === "merchant_of_record" ? "tax" : "neutral",
  }];

  if (gateway.kind === "merchant_of_record") {
    if (gateway.id === "paddle") {
      tags.push({
        label: "Registered business only",
        tone: "neutral",
        heading: "Registered entity required",
        detail: "Paddle generally requires a registered business/company domain and commercial product verification during onboarding.",
      });
    } else if (gateway.id === "dodo" || gateway.id === "dodo-in" || gateway.id === "creem") {
      tags.push({
        label: "Individuals & businesses",
        tone: "neutral",
        heading: "Solo creators & companies supported",
        detail: `${gateway.name} accepts both individual freelancers/solo founders and registered businesses.`,
      });
    }
    if (market === "IN") {
      if (gateway.id === "dodo" || gateway.id === "dodo-in" || gateway.id === "paddle") {
        tags.push({
          label: "USD payout (no direct INR)",
          tone: "warn",
          heading: "Paid out in USD, not direct INR",
          detail: "Proceeds settle in USD via wire/international payout (Wise, Payoneer, USD bank, or SWIFT), where your receiving bank converts USD→INR and charges its own FX spread.",
          extra: gateway.abroad?.payoutFeeLabel,
        });
      } else if (gateway.id === "creem") {
        tags.push({
          label: "Bank / partner FX payout",
          tone: "warn",
          heading: "Payout via Wise / bank rail",
          detail: "Creem pays out via Stripe Express or Wise/international transfer with partner FX conversion applied at withdrawal.",
          extra: gateway.abroad?.payoutFeeLabel,
        });
      }
    }
  } else if (market === "IN" && gateway.id !== "paypal-in") {
    tags.push({
      label: "Direct INR settlement",
      tone: "neutral",
      heading: "Direct INR bank settlement",
      detail: foreign
        ? `${gateway.name} converts international payments through a partner bank and deposits INR into your Indian bank account.`
        : `${gateway.name} deposits INR into your Indian bank account.`,
    });
  }

  return tags;
}

/** The Reserve Bank of India's own list of forex platforms it has not authorised. */
export const RBI_ALERT_LIST = {
  url: "https://rbi.org.in/scripts/bs_viewcontent.aspx?Id=4235",
  text: "The Reserve Bank of India's Alert List of unauthorised forex platforms includes the prop trading firms FTMO, FundedNext and Smart Prop Trader. The list says a name not on it should not be assumed authorised.",
};

/** Trading, forex and prop firms meet rules most merchants never do. */
export function isTradingBusiness(text: string): boolean {
  return /\bprop(rietary)?[\s-]?(trading|firm)s?\b|\bfunded (trader|account|trading)\b|\bforex\b|\bfx (trading|broker)\b|\btrading (firm|platform|challenge)s?\b|\bbinary options?\b/i.test(text);
}
