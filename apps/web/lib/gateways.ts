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
  /** What sending money out costs, only where read on the company's page. */
  payout?: string;
  offer?: string;
  note?: string;
  /** What its published rules say about trading, forex or crypto businesses. */
  restriction?: { level: "banned" | "conditions"; text: string; url: string };
  sources: string[];
}

const NOT_PUBLISHED = "Not stated on the pages read";
const razorpayTerms = "https://razorpay.com/terms/";
const payuBanned = "https://devguide.payu.in/website-assets/uploads/2026/02/Clean-040226_Banned-Restricted-Businesses.pdf";
const dodoPolicy = "https://docs.dodopayments.com/miscellaneous/merchant-acceptance";
const dodoPayouts = "https://docs.dodopayments.com/features/payouts/payout-structure";
const paystackPricing = "https://support.paystack.com/en/articles/2130306";
const flutterwavePricing = "https://flutterwave.com/ng/support/pricing/pricing-for-receiving-payment";

const dodoRestriction = { level: "banned", text: "Does not support unlicensed financial tools, investment strategies, banking services or managing funds.", url: dodoPolicy } as const;

export const GATEWAYS: Gateway[] = [
  // India
  {
    id: "razorpay", name: "Razorpay", market: "IN", website: "https://razorpay.com", kind: "gateway",
    rates: { upi: { pct: 2 }, card: { pct: 2 }, bank: { pct: 2 }, international_card: { pct: 3 } },
    taxPct: 18, taxName: "GST",
    settlement: "2 working days (T+2); foreign payments typically 7",
    offer: "No platform fee for new merchants for 90 days or ₹5 lakh, domestic only.",
    note: "UPI has no bank charge, but Razorpay still charges its platform fee on it. Foreign cards are listed as up to 3%.",
    restriction: { level: "banned", text: "Terms ban crypto and virtual currency activity and prohibited investments.", url: razorpayTerms },
    sources: ["https://razorpay.com/blog/razorpay-payment-gateway-pricing-explained", "https://razorpay.com/docs/payments/settlements"],
  },
  {
    id: "cashfree", name: "Cashfree", market: "IN", website: "https://www.cashfree.com", kind: "gateway",
    rates: { upi: { pct: 1.95 }, card: { pct: 1.95 }, bank: { pct: 1.95 }, international_card: { pct: 2.99 } },
    taxPct: 18, taxName: "GST",
    settlement: "1 to 2 working days",
    offer: "A festive offer waives the fee on a new merchant's first ₹20 lakh of domestic payments until 31 March 2027. GST is still charged.",
    restriction: { level: "conditions", text: "No crypto exchanges or trading platforms. Forex businesses must show FEMA registration.", url: "https://cashfree.com/docs/help/onboarding-related/onboarding-faqs.md" },
    sources: ["https://www.cashfree.com/payment-gateway-charges/", "https://cashfree.com/docs/payments/general-faqs"],
  },
  {
    id: "phonepe", name: "PhonePe", market: "IN", website: "https://www.phonepe.com/business-solutions/payment-gateway/", kind: "gateway",
    rates: { upi: { pct: 1.99 }, card: { pct: 1.99 }, bank: { pct: 1.99 } },
    taxPct: 18, taxName: "GST",
    settlement: "Next working day (T+1)",
    offer: "Its pricing page shows the 1.99% struck out as free for now, with terms.",
    sources: ["https://www.phonepe.com/business-solutions/payment-gateway/pricing/", "https://developer.phonepe.com/docs/settlements"],
  },
  {
    id: "payu", name: "PayU", market: "IN", website: "https://payu.in", kind: "gateway",
    rates: { card: { pct: 2 }, bank: { pct: 2 }, international_card: { pct: 3 } },
    taxPct: 18, taxName: "GST",
    settlement: "2 working days (T+2); foreign payments 3",
    note: "Its price table has no UPI rate. Pricing varies by business type and volume.",
    restriction: { level: "banned", text: "Unauthorised forex merchants are on its banned list.", url: payuBanned },
    sources: ["https://payu.in/pricing/", "https://docs.payu.in/docs/faqs-for-dashboard"],
  },
  {
    id: "instamojo", name: "Instamojo", market: "IN", website: "https://www.instamojo.com", kind: "gateway",
    rates: { upi: { pct: 2, fixed: 3 }, card: { pct: 2, fixed: 3 }, bank: { pct: 2, fixed: 3 } },
    taxPct: 18, taxName: "GST",
    settlement: NOT_PUBLISHED,
    note: "Gateway and payment link rates. Corporate cards cost 3% + INR 3, foreign cards are quoted on request, and the free online store plan charges 5% + INR 3.",
    sources: ["https://www.instamojo.com/pricing/"],
  },
  {
    id: "easebuzz", name: "Easebuzz", market: "IN", website: "https://www.easebuzz.in", kind: "gateway",
    rates: {},
    taxPct: 18, taxName: "GST",
    settlement: "1 working day (T+1), all methods",
    note: "Publishes no rates: pricing is quoted per business.",
    sources: ["https://www.easebuzz.in/pricing/"],
  },
  {
    id: "stripe-in", name: "Stripe", market: "IN", website: "https://stripe.com/in", kind: "gateway",
    rates: { card: { pct: 2 }, international_card: { pct: 3, plus: "4.3% if charged in USD; 2% more when converting currency" } },
    taxPct: 18, taxName: "GST",
    settlement: NOT_PUBLISHED,
    note: "New Indian accounts are by invitation.",
    restriction: { level: "banned", text: "Funded prop trading is on its prohibited list.", url: "https://stripe.com/legal/restricted-businesses" },
    sources: ["https://stripe.com/en-in/pricing"],
  },
  {
    id: "dodo-in", name: "Dodo Payments", market: "IN", website: "https://dodopayments.com", kind: "merchant_of_record",
    rates: { upi: { pct: 4, plus: "$0.15 a payment" }, card: { pct: 4, plus: "$0.15 a payment" } },
    taxPct: 0,
    settlement: "Twice a month by default; weekly on request",
    note: "Sells on your behalf and handles sales tax. Payouts in INR have been discontinued. Its page also notes international fees under this rate.",
    restriction: dodoRestriction,
    sources: ["https://dodopayments.com/pricing", dodoPayouts],
  },
  {
    id: "paypal-in", name: "PayPal", market: "IN", website: "https://www.paypal.com/in", kind: "gateway",
    rates: { international_card: { pct: 4.4, plus: "$0.30 on USD payments, and a markup on currency conversion" } },
    taxPct: 0,
    settlement: NOT_PUBLISHED,
    note: "Indian accounts receive foreign payments only.",
    sources: ["https://www.paypal.com/in/business/paypal-business-fees"],
  },

  // United Kingdom
  {
    id: "stripe-gb", name: "Stripe", market: "GB", website: "https://stripe.com/gb", kind: "gateway",
    rates: { card: { pct: 1.5, fixed: 0.2 }, international_card: { pct: 2.5, fixed: 0.2 } },
    taxPct: 0,
    settlement: NOT_PUBLISHED,
    note: "Standard UK cards. Premium UK cards and cards from outside Europe cost more.",
    restriction: { level: "banned", text: "Funded prop trading is on its prohibited list.", url: "https://stripe.com/legal/restricted-businesses" },
    sources: ["https://stripe.com/gb/pricing"],
  },
  {
    id: "paystrax", name: "Paystrax", market: "GB", website: "https://paystrax.com", kind: "gateway",
    rates: {},
    taxPct: 0,
    settlement: NOT_PUBLISHED,
    note: "Direct Visa and Mastercard acquirer for UK and European (EEA) merchants. Quotes interchange-plus pricing to each business.",
    restriction: { level: "conditions", text: "Says forex and financial brokerage need extra checks, which affect the account and its price.", url: "https://paystrax.com/pricing/" },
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
    payout: "NGN 10, 25 or 50 a transfer, by size (up to 5,000, up to 50,000, above)",
    sources: [paystackPricing, "https://paystack.com/pricing"],
  },
  {
    id: "flutterwave-ng", name: "Flutterwave", market: "NG", website: "https://flutterwave.com", kind: "gateway",
    rates: { card: { pct: 2 }, bank: { pct: 2 }, international_card: { pct: 4.8 } },
    taxPct: 7.5, taxName: "VAT",
    settlement: "Next day for local payments",
    payout: "NGN 10, 25 or 50 a transfer, by size (up to 5,000, up to 50,000, above), plus VAT",
    sources: ["https://flutterwave.com/ng/pricing"],
  },

  // Kenya
  {
    id: "paystack-ke", name: "Paystack", market: "KE", website: "https://paystack.com", kind: "gateway",
    rates: { mobile_money: { pct: 1.5 }, card: { pct: 2.9 }, international_card: { pct: 3.8 } },
    taxPct: 0,
    settlement: NOT_PUBLISHED,
    sources: [paystackPricing],
  },
  {
    id: "flutterwave-ke", name: "Flutterwave", market: "KE", website: "https://flutterwave.com", kind: "gateway",
    rates: { mobile_money: { pct: 2.9 }, card: { pct: 3.2 }, international_card: { pct: 4.8 } },
    taxPct: 16, taxName: "VAT",
    settlement: "Next day for local payments",
    payout: "KES 100 a transfer to a bank or mobile money, plus VAT",
    sources: ["https://flutterwave.com/ke/pricing"],
  },

  // Ghana
  {
    id: "paystack-gh", name: "Paystack", market: "GH", website: "https://paystack.com", kind: "gateway",
    rates: { mobile_money: { pct: 1.95 }, card: { pct: 1.95 }, international_card: { pct: 1.95 } },
    taxPct: 0,
    settlement: NOT_PUBLISHED,
    sources: [paystackPricing],
  },
  {
    id: "flutterwave-gh", name: "Flutterwave", market: "GH", website: "https://flutterwave.com", kind: "gateway",
    rates: { mobile_money: { pct: 2 }, card: { pct: 2.6 }, international_card: { pct: 4.8 } },
    taxPct: 0,
    settlement: NOT_PUBLISHED,
    note: "Tax may be added.",
    sources: [flutterwavePricing],
  },

  // South Africa
  {
    id: "paystack-za", name: "Paystack", market: "ZA", website: "https://paystack.com", kind: "gateway",
    rates: { card: { pct: 2.9, fixed: 1 }, bank: { pct: 2 }, international_card: { pct: 3.1, fixed: 1 } },
    taxPct: 15, taxName: "VAT",
    settlement: NOT_PUBLISHED,
    sources: [paystackPricing],
  },
  {
    id: "flutterwave-za", name: "Flutterwave", market: "ZA", website: "https://flutterwave.com", kind: "gateway",
    rates: { card: { pct: 2.9, fixed: 1 }, international_card: { pct: 4.8 } },
    taxPct: 15, taxName: "VAT",
    settlement: NOT_PUBLISHED,
    sources: [flutterwavePricing],
  },
  {
    id: "yoco", name: "Yoco", market: "ZA", website: "https://www.yoco.com", kind: "gateway",
    rates: { card: { pct: 2.95, fixed: 2 }, international_card: { pct: 3.5, fixed: 2 } },
    taxPct: 15, taxName: "VAT",
    settlement: "1 to 2 business days",
    note: "Online rate on its free plan, up to R50,000 of card sales a month. Lower above that.",
    sources: ["https://www.yoco.com/za/pricing/"],
  },

  // Selling worldwide, in US dollars
  {
    id: "creem", name: "Creem", market: "GLOBAL", website: "https://www.creem.io", kind: "merchant_of_record",
    rates: { card: { pct: 3.9, fixed: 0.4 }, international_card: { pct: 3.9, fixed: 0.4 } },
    taxPct: 0,
    settlement: "Paid out on the 1st and 15th",
    sources: ["https://www.creem.io/pricing"],
  },
  {
    id: "dodo", name: "Dodo Payments", market: "GLOBAL", website: "https://dodopayments.com", kind: "merchant_of_record",
    rates: { card: { pct: 4, fixed: 0.4 }, international_card: { pct: 5.5, fixed: 0.4 } },
    taxPct: 0,
    settlement: "Twice a month by default; weekly on request",
    note: "Subscriptions and PayPal cost more.",
    restriction: dodoRestriction,
    sources: ["https://dodopayments.com/pricing", dodoPayouts],
  },
  {
    id: "paddle", name: "Paddle", market: "GLOBAL", website: "https://www.paddle.com", kind: "merchant_of_record",
    rates: { card: { pct: 5, fixed: 0.5 }, international_card: { pct: 5, fixed: 0.5 } },
    taxPct: 0,
    settlement: NOT_PUBLISHED,
    sources: ["https://www.paddle.com/pricing"],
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

export function rateText(rate: GatewayRate, currency: string): string {
  const money = (value: number) => `${currency} ${value.toLocaleString("en-US", Number.isInteger(value) ? {} : { minimumFractionDigits: 2 })}`;
  return [
    `${rate.pct}%`,
    rate.fixed ? ` + ${money(rate.fixed)}` : "",
    rate.fixedFrom ? ` from ${money(rate.fixedFrom)}` : "",
    rate.cap ? `, at most ${money(rate.cap)}` : "",
    rate.plus ? `, plus ${rate.plus}` : "",
  ].join("");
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
