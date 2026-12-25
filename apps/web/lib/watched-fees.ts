import { atlanticPages, d360Page, easnerPage, enjazPage, vennPage } from "./account-fees";
import { businessFeePages } from "./business-fees";
import { zendtPages } from "./zendt-fees";
import { sbiFeePage } from "./sbi-fees";
import { indusIndFeePage, telexooFeePage, veemFeePage } from "./wire-fees";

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
  d360Page, ...atlanticPages,
  easnerPage, enjazPage, vennPage,
  sbiFeePage, veemFeePage, telexooFeePage, ...zendtPages, indusIndFeePage,
] as const;

// Append new sources to preserve the contents of already reserved batches.
// These reservations are independent of the original daily scanner.
export const feeBatchSize = 10;
export const publicWatchEnabled = () => process.env.RAILOR_EXA_PUBLIC_PRICES === "true";
