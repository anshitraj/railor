/**
 * Common checkout methods documented for each gateway account, by market.
 * This is separate from Gateway.rates. A provider may offer a payment method
 * without publishing its price. These lists never determine quote eligibility.
 */
interface GatewayMethods {
  methods: string[];
  url: string;
}

const paystack = "https://paystack.com/docs/v2/payments/channels";
const flutterwave = "https://developer.flutterwave.com/docs/collections-inflow/payment-methods";
const dodo = "https://dodopayments.com/pricing";

export const GATEWAY_PAYMENT_METHODS: Partial<Record<string, GatewayMethods>> = {
  cashfree: {
    methods: ["Cards", "UPI", "Net banking", "Wallets", "EMI", "Pay later"],
    url: "https://www.cashfree.com/payment-gateway-india/",
  },
  razorpay: {
    methods: ["Cards", "UPI", "Net banking", "Wallets", "EMI", "Pay later"],
    url: "https://razorpay.com/docs/payments/payment-methods/",
  },
  payu: {
    methods: ["Cards", "UPI", "Net banking", "Wallets", "EMI"],
    url: "https://docs.payu.in/v2/docs/introduction",
  },
  phonepe: {
    methods: ["Cards", "UPI", "Net banking", "Wallets"],
    url: "https://www.phonepe.com/business-solutions/payment-gateway/",
  },
  instamojo: {
    methods: ["Cards", "UPI", "Net banking", "Wallets", "EMI", "Bank transfer"],
    url: "https://www.instamojo.com/features/bank-transfer/",
  },
  easebuzz: {
    methods: ["Cards", "UPI", "Net banking", "Wallets", "EMI", "Pay later"],
    url: "https://easebuzz.in/online-payment-gateway-India/",
  },
  "stripe-in": {
    methods: ["Indian cards", "International cards", "Apple Pay", "Google Pay (international)"],
    url: "https://support.stripe.com/questions/supported-payment-methods-currencies-and-businesses-for-stripe-accounts-in-india",
  },
  "paypal-in": {
    methods: ["PayPal", "Credit and debit cards"],
    url: "https://www.paypal.com/in/business/accept-payments/checkout/integration",
  },
  "dodo-in": { methods: ["Indian cards", "UPI"], url: dodo },
  "stripe-gb": {
    methods: ["Cards", "Digital wallets", "Bacs Direct Debit", "Bank transfer"],
    url: "https://stripe.com/gb/pricing",
  },
  paystrax: {
    methods: ["Visa", "Mastercard", "Apple Pay", "Google Pay"],
    url: "https://paystrax.com/faq/online-payment-gateway/",
  },
  "paystack-ng": {
    methods: ["Cards", "Bank transfer", "Apple Pay", "USSD", "Direct debit"],
    url: paystack,
  },
  "paystack-ke": { methods: ["Cards", "M-Pesa", "Apple Pay", "PesaLink"], url: paystack },
  "paystack-gh": { methods: ["Cards", "Mobile money", "Bank transfer", "Apple Pay"], url: paystack },
  "paystack-za": {
    methods: ["Cards", "Instant EFT", "Apple Pay", "Capitec Pay", "QR codes"],
    url: paystack,
  },
  "flutterwave-ng": {
    methods: ["Cards", "Bank transfer", "USSD", "Internet banking", "OPay"],
    url: flutterwave,
  },
  "flutterwave-ke": { methods: ["Cards", "M-Pesa"], url: flutterwave },
  "flutterwave-gh": { methods: ["Cards", "Mobile money"], url: flutterwave },
  "flutterwave-za": { methods: ["Cards", "Direct debit", "1Voucher"], url: flutterwave },
  yoco: {
    methods: ["Cards", "Apple Pay", "Google Pay"],
    url: "https://www.yoco.com/za/online-payments/",
  },
  creem: { methods: ["Cards", "Apple Pay", "Google Pay"], url: "https://www.creem.io/pricing" },
  dodo: {
    methods: ["Cards", "Apple Pay", "Google Pay", "PayPal", "UPI (INR)", "Pay later"],
    url: dodo,
  },
  paddle: {
    methods: ["Cards", "Apple Pay", "Google Pay", "PayPal", "UPI (INR)", "iDEAL"],
    url: "https://developer.paddle.com/concepts/payment-methods/",
  },
};
