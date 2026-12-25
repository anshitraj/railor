/**
 * Common checkout methods documented for each gateway account, by market.
 * This is separate from Gateway.rates. A provider may offer a payment method
 * without publishing its price. These lists never determine quote eligibility.
 */
interface Policy {
  detail: string;
  url: string;
}

interface GatewayMethods {
  methods: string[];
  url: string;
  recurring?: Policy & { supported: boolean };
  refund?: Policy;
  chargeback?: Policy;
}

const paystack = "https://paystack.com/docs/v2/payments/channels";
const flutterwave = "https://developer.flutterwave.com/docs/collections-inflow/payment-methods";
const dodo = "https://dodopayments.com/pricing";
const paypalFees = "https://www.paypal.com/in/business/paypal-business-fees";
const paddleDisputes = "https://www.paddle.com/help/manage/risk-prevention/understanding-chargebacks-with-paddle";

// The comparison prices a single purchase. Keep optional and post-sale
// charges separate from the payout calculation and from the provider rank.
const dodoPolicies = {
  recurring: { supported: true, detail: "Subscriptions add 0.5% per payment", url: dodo },
  refund: { detail: "$1 per refund", url: dodo },
  chargeback: { detail: "$30 per dispute", url: dodo },
};
const paystackPolicies = {
  recurring: { supported: true, detail: "Eligible cards", url: "https://paystack.com/docs/payments/subscriptions/" },
  refund: { detail: "Original processing fee retained", url: "https://support.paystack.com/en/articles/2127106" },
};
const flutterwavePolicies = {
  recurring: { supported: true, detail: "Card payment plans", url: "https://developer.flutterwave.com/docs/recurring-payments/payment-plans" },
  chargeback: { detail: "$38 or equivalent for international disputes", url: "https://flutterwave.com/ng/support/disputes/how-we-handle-chargebacks" },
};

function stripePolicies(region: string, fee?: string) {
  const prefix = region === "us" ? "" : `/${region}`;
  const pricing = `https://stripe.com${prefix}/pricing`;
  return {
    recurring: {
      supported: true,
      detail: "Stripe Billing",
      url: region === "in" ? "https://docs.stripe.com/india-recurring-payments" : `https://stripe.com${prefix}/billing`,
    },
    refund: { detail: "No extra card refund fee. Original processing and FX fees retained.", url: pricing },
    ...(fee
      ? {
          chargeback: {
            detail: `${fee} per dispute. A manual challenge costs another ${fee}, returned if you win.`,
            url: `https://stripe.com${prefix}/payments/pricing`,
          },
        }
      : {}),
  };
}

export const GATEWAY_PAYMENT_METHODS: Partial<Record<string, GatewayMethods>> = {
  payglocal: {
    methods: ["Cards", "UPI", "Net banking", "Wallets"],
    refund: { detail: "No extra refund fee. The original processing fee is retained.", url: "https://payglocal.in/pricing" },
    url: "https://payglocal.in/pricing",
  },
  cashfree: {
    recurring: { supported: true, detail: "Cards, UPI AutoPay and eNACH", url: "https://www.cashfree.com/recurring-payment/" },
    refund: { detail: "Check your agreement for retained processing fees and instant refund charges.", url: "https://www.cashfree.com/blog/mdr-on-refunds-payment-gateway-refund-charges/" },
    methods: ["Cards", "UPI", "Net banking", "Wallets", "EMI", "Pay later"],
    url: "https://www.cashfree.com/payment-gateway-india/",
  },
  razorpay: {
    recurring: { supported: true, detail: "Card subscriptions", url: "https://razorpay.com/docs/payments/payment-methods/cards/faqs" },
    refund: { detail: "No extra standard refund fee. Original fee and GST retained.", url: "https://razorpay.com/docs/payments/refunds/normal/" },
    chargeback: { detail: "Varies by card network and bank", url: "https://razorpay.com/blog/payment-gateway-transparent-pricing-explained/" },
    methods: ["Cards", "UPI", "Net banking", "Wallets", "EMI", "Pay later"],
    url: "https://razorpay.com/docs/payments/payment-methods/",
  },
  payu: {
    recurring: { supported: true, detail: "Eligible cards and UPI AutoPay", url: "https://docs.payu.in/docs/faqs-recurring-payments" },
    methods: ["Cards", "UPI", "Net banking", "Wallets", "EMI"],
    url: "https://docs.payu.in/v2/docs/introduction",
  },
  phonepe: {
    recurring: { supported: true, detail: "UPI AutoPay", url: "https://www.phonepe.com/business-solutions/payment-gateway/" },
    methods: ["Cards", "UPI", "Net banking", "Wallets"],
    url: "https://www.phonepe.com/business-solutions/payment-gateway/",
  },
  instamojo: {
    recurring: { supported: false, detail: "Scheduled requests only. No automatic billing.", url: "https://www.instamojo.com/payment-gateway/" },
    methods: ["Cards", "UPI", "Net banking", "Wallets", "EMI", "Bank transfer"],
    url: "https://www.instamojo.com/features/bank-transfer/",
  },
  easebuzz: {
    recurring: { supported: true, detail: "UPI AutoPay and eNACH", url: "https://easebuzz.in/explainers/sme/payment-gateway-for-small-business/" },
    methods: ["Cards", "UPI", "Net banking", "Wallets", "EMI", "Pay later"],
    url: "https://easebuzz.in/online-payment-gateway-India/",
  },
  "stripe-in": {
    ...stripePolicies("in", "₹1,000"),
    methods: ["Indian cards", "International cards", "Apple Pay", "Google Pay (international)"],
    url: "https://support.stripe.com/questions/supported-payment-methods-currencies-and-businesses-for-stripe-accounts-in-india",
  },
  "paypal-in": {
    recurring: { supported: true, detail: "PayPal subscriptions", url: "https://www.paypal.com/in/business/accept-payments/checkout/recurring" },
    refund: { detail: "No extra refund fee. Original processing fee retained.", url: paypalFees },
    methods: ["PayPal", "Credit and debit cards"],
    url: "https://www.paypal.com/in/business/accept-payments/checkout/integration",
  },
  "dodo-in": { ...dodoPolicies, methods: ["Indian cards", "UPI"], url: dodo },
  "stripe-gb": {
    ...stripePolicies("gb", "£20"),
    methods: ["Cards", "Digital wallets", "Bacs Direct Debit", "Bank transfer"],
    url: "https://stripe.com/gb/pricing",
  },
  paystrax: {
    methods: ["Visa", "Mastercard", "Apple Pay", "Google Pay"],
    url: "https://paystrax.com/faq/online-payment-gateway/",
  },
  "paystack-ng": {
    ...paystackPolicies,
    recurring: { ...paystackPolicies.recurring, detail: "Eligible cards and direct debit" },
    methods: ["Cards", "Bank transfer", "Apple Pay", "USSD", "Direct debit"],
    url: paystack,
  },
  "paystack-ke": { ...paystackPolicies, methods: ["Cards", "M-Pesa", "Apple Pay", "PesaLink"], url: paystack },
  "paystack-gh": { ...paystackPolicies, methods: ["Cards", "Mobile money", "Bank transfer", "Apple Pay"], url: paystack },
  "paystack-za": {
    ...paystackPolicies,
    methods: ["Cards", "Instant EFT", "Apple Pay", "Capitec Pay", "QR codes"],
    url: paystack,
  },
  "flutterwave-ng": {
    ...flutterwavePolicies,
    methods: ["Cards", "Bank transfer", "USSD", "Internet banking", "OPay"],
    url: flutterwave,
  },
  "flutterwave-ke": { ...flutterwavePolicies, methods: ["Cards", "M-Pesa"], url: flutterwave },
  "flutterwave-gh": { ...flutterwavePolicies, methods: ["Cards", "Mobile money"], url: flutterwave },
  "flutterwave-za": { ...flutterwavePolicies, methods: ["Cards", "Direct debit", "1Voucher"], url: flutterwave },
  yoco: {
    recurring: { supported: false, detail: "One-time checkout only", url: "https://www.yoco.com/za/online-payments/gateway/" },
    methods: ["Cards", "Apple Pay", "Google Pay"],
    url: "https://www.yoco.com/za/online-payments/",
  },
  creem: {
    methods: ["Cards", "Apple Pay", "Google Pay"], url: "https://www.creem.io/pricing",
    recurring: { supported: true, detail: "Subscriptions", url: "https://www.creem.io/pricing" },
    chargeback: { detail: "25 USD or EUR per chargeback", url: "https://www.creem.io/blog/chargeback-fees" },
  },
  dodo: {
    ...dodoPolicies,
    methods: ["Cards", "Apple Pay", "Google Pay", "PayPal", "UPI (INR)", "Pay later"],
    url: dodo,
  },
  paddle: {
    recurring: { supported: true, detail: "Subscriptions", url: "https://developer.paddle.com/api-reference/subscriptions/" },
    refund: { detail: "Paddle may pass on refund processing costs", url: "https://www.paddle.com/legal/terms" },
    methods: ["Cards", "Apple Pay", "Google Pay", "PayPal", "UPI (INR)", "iDEAL"],
    url: "https://developer.paddle.com/concepts/payment-methods/",
  },
  polar: {
    recurring: { supported: true, detail: "Subscriptions", url: "https://polar.sh/docs/merchant-of-record/fees" },
    refund: { detail: "No extra refund fee. Original processing fee retained.", url: "https://polar.sh/docs/merchant-of-record/fees" },
    chargeback: { detail: "$15 per dispute", url: "https://polar.sh/docs/merchant-of-record/fees" },
    methods: ["Cards", "Apple Pay", "Google Pay", "Link"],
    url: "https://polar.sh/docs/merchant-of-record/fees",
  },
  "stripe-us": {
    ...stripePolicies("us", "$15"),
    methods: ["Cards", "Apple Pay", "Google Pay", "ACH Direct Debit", "Link"],
    url: "https://stripe.com/pricing",
  },
  "paypal-us": {
    recurring: { supported: true, detail: "PayPal Subscriptions", url: "https://www.paypal.com/us/business/accept-payments/checkout/subscriptions" },
    refund: { detail: "No extra refund fee. Original processing fee retained.", url: "https://www.paypal.com/us/webapps/mpp/merchant-fees" },
    methods: ["PayPal", "Venmo", "Credit and debit cards", "Pay Later"],
    url: "https://www.paypal.com/us/webapps/mpp/merchant-fees",
  },
  "square-us": {
    recurring: { supported: true, detail: "Square Subscriptions", url: "https://squareup.com/us/en/payments/our-fees" },
    methods: ["Cards", "Apple Pay", "Google Pay", "Cash App Pay", "ACH bank transfer"],
    url: "https://squareup.com/us/en/payments/our-fees",
  },
  "stripe-eu": {
    ...stripePolicies("en-de", "€15"),
    methods: ["Cards", "SEPA Direct Debit", "Apple Pay", "Google Pay", "iDEAL", "Bancontact"],
    url: "https://stripe.com/en-de/pricing",
  },
  "mollie-eu": {
    recurring: { supported: true, detail: "Mollie Recurring (SEPA and cards)", url: "https://www.mollie.com/pricing" },
    methods: ["Cards", "SEPA Bank Transfer", "SEPA Direct Debit", "iDEAL", "Bancontact", "Apple Pay"],
    url: "https://www.mollie.com/pricing",
  },
  "stripe-ca": {
    ...stripePolicies("en-ca", "CA$15"),
    methods: ["Cards", "Apple Pay", "Google Pay", "Pre-authorized debits"],
    url: "https://stripe.com/en-ca/pricing",
  },
  "square-ca": {
    recurring: { supported: true, detail: "Square Subscriptions", url: "https://squareup.com/ca/en/payments/our-fees" },
    methods: ["Cards", "Apple Pay", "Google Pay"],
    url: "https://squareup.com/ca/en/payments/our-fees",
  },
  "stripe-au": {
    ...stripePolicies("en-au", "A$25"),
    methods: ["Cards", "Apple Pay", "Google Pay", "BECS Direct Debit"],
    url: "https://stripe.com/en-au/pricing",
  },
  "square-au": {
    recurring: { supported: true, detail: "Square Subscriptions", url: "https://squareup.com/au/en/payments/our-fees" },
    methods: ["Cards", "Apple Pay", "Google Pay", "Afterpay"],
    url: "https://squareup.com/au/en/payments/our-fees",
  },
  "stripe-sg": {
    ...stripePolicies("en-sg", "S$15"),
    methods: ["Cards", "PayNow", "GrabPay", "Apple Pay", "Google Pay"],
    url: "https://stripe.com/en-sg/pricing",
  },
  "hitpay-sg": {
    recurring: { supported: true, detail: "HitPay Recurring Billing", url: "https://www.hitpayapp.com/pricing" },
    methods: ["Cards", "PayNow", "GrabPay", "Apple Pay", "Google Pay"],
    url: "https://www.hitpayapp.com/pricing",
  },
  "stripe-ae": {
    ...stripePolicies("en-ae", "AED 55"),
    methods: ["Cards", "Apple Pay", "Google Pay"],
    url: "https://stripe.com/en-ae/pricing",
  },
  "ziina-ae": {
    methods: ["Cards", "Apple Pay", "Google Pay", "Payment links", "QR codes"],
    url: "https://ziina.com/pricing",
  },
  "stripe-br": {
    ...stripePolicies("en-br"),
    methods: ["Cards", "Boleto", "Apple Pay", "Google Pay"],
    url: "https://stripe.com/en-br/pricing",
  },
  "mercado-pago-br": {
    recurring: { supported: true, detail: "Mercado Pago Subscriptions", url: "https://www.mercadopago.com.br/ajuda/custos-receber-pagamentos_220" },
    methods: ["Credit and debit cards", "Pix", "Boleto", "Mercado Pago wallet"],
    url: "https://www.mercadopago.com.br/ajuda/custos-receber-pagamentos_220",
  },
  "stripe-mx": {
    ...stripePolicies("en-mx"),
    methods: ["Cards", "OXXO", "SPEI bank transfer", "Apple Pay", "Google Pay"],
    url: "https://stripe.com/en-mx/pricing",
  },
  "mercado-pago-mx": {
    recurring: { supported: true, detail: "Mercado Pago Subscriptions", url: "https://www.mercadopago.com.mx/ayuda/costos-recibir-pagos_220" },
    methods: ["Credit and debit cards", "SPEI", "OXXO", "Mercado Pago wallet"],
    url: "https://www.mercadopago.com.mx/ayuda/costos-recibir-pagos_220",
  },
  "paymongo-ph": {
    recurring: { supported: true, detail: "PayMongo Subscriptions", url: "https://www.paymongo.com/pricing" },
    methods: ["Cards", "GCash", "Maya", "GrabPay", "QR Ph", "Online banking"],
    url: "https://www.paymongo.com/pricing",
  },
  "xendit-ph": {
    recurring: { supported: true, detail: "Xendit Recurring", url: "https://www.xendit.co/en-ph/pricing/" },
    methods: ["Cards", "GCash", "Maya", "GrabPay", "Direct debit", "QR Ph"],
    url: "https://www.xendit.co/en-ph/pricing/",
  },
};

/** Dispute fees use the original payment currency, not the payout currency. */
export function chargebackPolicy(id: string, paid: string): Policy | undefined {
  if (id === "paypal-in") {
    const fees: Record<string, number> = { USD: 8, GBP: 6, EUR: 7, CAD: 10, AUD: 12, SGD: 11 };
    const fee = fees[paid];
    return {
      detail: fee ? `${fee} ${paid} standard · ${fee * 2} ${paid} high volume` : "Check PayPal’s dispute schedule",
      url: paypalFees,
    };
  }
  if (id === "paddle") {
    const fees: Record<string, number> = { USD: 20, GBP: 20, EUR: 20, CAD: 40, AUD: 40 };
    return {
      detail: fees[paid] ? `${fees[paid]} ${paid}, even if you win` : "Check Paddle’s dispute schedule",
      url: paddleDisputes,
    };
  }
  return GATEWAY_PAYMENT_METHODS[id]?.chargeback;
}
