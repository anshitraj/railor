import type { BillingPlan } from "./schema.js";

export type PlanCurrency = "USD" | "INR";
/** Given once to each new account. 100 credits = US$1. */
export const STARTER_CREDITS = 200;
export const OFFERS = {
  USD: {
    plus: { amount: 299, credits: 200, reference: "$9.999", discount: 70 },
    freelancer: { amount: 699, credits: 500, reference: "$20", discount: 65 },
    business: { amount: 4900, credits: 900 },
    pro: { amount: 999, credits: 0 },
    scale: { amount: 9900, credits: 0 },
  },
  INR: {
    plus: { amount: 9900, credits: 90, reference: "₹999", discount: 90 },
    freelancer: { amount: 29900, credits: 300, reference: "₹1,499", discount: 80 },
  },
} as const;

export function offerFor(plan: BillingPlan, currency: PlanCurrency) {
  if (currency === "INR" && (plan === "plus" || plan === "freelancer")) {
    return { ...OFFERS.INR[plan], currency };
  }
  return { ...OFFERS.USD[plan], currency: "USD" as const };
}
