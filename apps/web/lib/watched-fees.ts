import { businessFeePages } from "./business-fees";

/** Fixed public fee pages. Add a page only after checking its URL, pricing
 * content, access terms and scope. This list never receives URLs from a visitor or model. */
export const watchedFees = [
  { slug: "sokin", name: "Sokin", url: "https://sokin.com/pricing" },
  { slug: "tazapay", name: "Tazapay", url: "https://tazapay.com/pricing" },
  { slug: "currenxie", name: "Currenxie", url: "https://www.currenxie.com/pricing/" },
  { slug: "rho", name: "Rho", url: "https://www.rho.co/pricing" },
  { slug: "remitbee", name: "RemitBee Business", url: "https://www.remitbee.com/business-money-transfers" },
  { slug: "remitbee", name: "RemitBee", url: "https://www.remitbee.com/our-fees" },
  { slug: "razorpay", name: "Razorpay", url: "https://razorpay.com/blog/razorpay-payment-gateway-pricing-explained" },
  { slug: "dodo-payments", name: "Dodo Payments", url: "https://dodopayments.com/pricing" },
  { slug: "paddle", name: "Paddle", url: "https://www.paddle.com/pricing" },
  { slug: "creem", name: "Creem", url: "https://www.creem.io/pricing" },
  ...businessFeePages,
] as const;

// Up to two ten-page reservations are independent of the legacy daily scanner.
export const publicWatchEnabled = () => process.env.RAILOR_EXA_PUBLIC_PRICES === "true";
