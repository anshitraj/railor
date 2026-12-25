/** Fixed public fee pages. Add a page only after checking its URL, pricing
 * content and scope. This list never receives URLs from a visitor or model. */
export const watchedFees = [
  { slug: "worldfirst", name: "WorldFirst", url: "https://www.worldfirst.com/uk/pricing/" },
  { slug: "xflow", name: "Xflow", url: "https://www.xflowpay.com/pricing" },
  { slug: "sokin", name: "Sokin", url: "https://sokin.com/pricing" },
  { slug: "ofx", name: "OFX Business", url: "https://www.ofx.com/en-us/business/pricing/" },
  { slug: "tazapay", name: "Tazapay", url: "https://tazapay.com/pricing" },
  { slug: "mercury", name: "Mercury", url: "https://mercury.com/pricing" },
  { slug: "currenxie", name: "Currenxie", url: "https://www.currenxie.com/pricing/" },
  { slug: "rho", name: "Rho", url: "https://www.rho.co/pricing" },
  { slug: "remitbee", name: "RemitBee Business", url: "https://www.remitbee.com/business-money-transfers" },
  { slug: "remitbee", name: "RemitBee", url: "https://www.remitbee.com/our-fees" },
  { slug: "airwallex", name: "Airwallex US", url: "https://www.airwallex.com/en-us/pricing" },
  { slug: "transfergo", name: "TransferGo Business", url: "https://www.transfergo.com/business" },
  { slug: "airwallex", name: "Airwallex UK", url: "https://www.airwallex.com/uk/pricing" },
  { slug: "cashfree", name: "Cashfree", url: "https://www.cashfree.com/payment-gateway-charges/" },
  { slug: "payu", name: "PayU", url: "https://payu.in/pricing/" },
  { slug: "razorpay", name: "Razorpay", url: "https://razorpay.com/blog/razorpay-payment-gateway-pricing-explained" },
  { slug: "dodo-payments", name: "Dodo Payments", url: "https://dodopayments.com/pricing" },
  { slug: "paddle", name: "Paddle", url: "https://www.paddle.com/pricing" },
  { slug: "creem", name: "Creem", url: "https://www.creem.io/pricing" },
  { slug: "currencyfair", name: "CurrencyFair Business", url: "https://www.currencyfair.com/business/pay-international-suppliers" },
] as const;

// The two ten-page reservations are independent of the legacy daily scanner.
export const publicWatchEnabled = () => process.env.RAILOR_EXA_PUBLIC_PRICES === "true";
