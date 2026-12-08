/**
 * What each plan includes. Price checks are free on every plan, signed in or
 * not; plans add saved state, alerts, monitoring and API volume.
 *
 * "founding" is the original $29 plan. It keeps working with Business limits
 * and its original 100,000 API calls, so nobody who paid early loses anything.
 */
export const PLAN_LIMITS = {
  free: { savedCorridors: 3, savedPairs: 12, rateAlerts: 1, monitors: 1, apiRequests: 100, emailAlerts: false, messageAlerts: false, comparisonExports: false, providerConnections: false },
  plus: { savedCorridors: 25, savedPairs: 50, rateAlerts: 25, monitors: 10, apiRequests: 600, emailAlerts: true, messageAlerts: true, comparisonExports: true, providerConnections: true },
  pro: { savedCorridors: 25, savedPairs: 50, rateAlerts: 25, monitors: 10, apiRequests: 3_000, emailAlerts: true, messageAlerts: true, comparisonExports: true, providerConnections: true },
  business: { savedCorridors: 50, savedPairs: 200, rateAlerts: 100, monitors: 25, apiRequests: 10_000, emailAlerts: true, messageAlerts: true, comparisonExports: true, providerConnections: true },
  scale: { savedCorridors: 100, savedPairs: 400, rateAlerts: 200, monitors: 50, apiRequests: 50_000, emailAlerts: true, messageAlerts: true, comparisonExports: true, providerConnections: true },
  founding: { savedCorridors: 50, savedPairs: 200, rateAlerts: 100, monitors: 25, apiRequests: 100_000, emailAlerts: true, messageAlerts: true, comparisonExports: true, providerConnections: true },
} as const;
export type Plan = keyof typeof PLAN_LIMITS;
export type PaidPlan = Exclude<Plan, "free" | "founding">;

/** The plans anyone can buy. "pro" and "scale" are no longer sold; their limits stay for a workspace that holds one. */
export const PAID_PLANS: PaidPlan[] = ["plus", "business"];

/** One comparison of every provider for a transfer, in US dollars, once the plan's comparisons are used. */
export const COMPARISON_PRICE_USD = 0.005;
/** The wallet holds whole cents, so one cent buys this many comparisons. */
export const COMPARISONS_PER_CENT = 2;
/** The regular price of a comparison, struck through beside the launch price. */
export const COMPARISON_LIST_PRICE_USD = 0.01;
/** Free per account each day: catalog lookups, and one-provider price checks. */
export const FREE_LOOKUPS_PER_DAY = 1_000;
export const FREE_PROVIDER_CHECKS_PER_DAY = 100;

/**
 * Public name and price of each plan, in US dollars a month. `listUsd` is the
 * regular price, struck through beside the launch price: keep one only while
 * Railor means to charge it once the launch offer ends.
 */
export const PLAN_PRICES: Record<PaidPlan, { name: string; monthlyUsd: number; listUsd?: number }> = {
  plus: { name: "Personal", monthlyUsd: 2.99, listUsd: 9.99 },
  pro: { name: "Pro", monthlyUsd: 9.99 },
  business: { name: "Business", monthlyUsd: 49, listUsd: 149 },
  scale: { name: "Scale", monthlyUsd: 99 },
};

export function percentOff(listUsd: number, priceUsd: number): number {
  return Math.round((1 - priceUsd / listUsd) * 100);
}

export function planName(plan: Plan): string {
  return plan === "free" ? "Free" : plan === "founding" ? "Founding" : PLAN_PRICES[plan].name;
}

/** The cheapest plan that raises a limit above what this plan has, for upgrade prompts. */
export function nextPlanFor(plan: Plan, limit: "rateAlerts" | "savedPairs" | "monitors"): PaidPlan | null {
  return PAID_PLANS.find((candidate) => PLAN_LIMITS[candidate][limit] > PLAN_LIMITS[plan][limit]) ?? null;
}

/** The provider directory comes with every paid plan, from Personal up. Operators always have it. */
export function canUseDirectory(plan: Plan, isAdmin: boolean): boolean {
  return isAdmin || plan !== "free";
}

export function effectivePlan(row: { plan: string; status: string; validFrom: Date; validUntil: Date | null } | null | undefined, now = new Date()): Plan {
  if (!row || row.plan === "free" || !(row.plan in PLAN_LIMITS)) return "free";
  return row.status === "active" && row.validFrom <= now && row.validUntil !== null && row.validUntil > now ? row.plan as Plan : "free";
}

/**
 * Rate updates by email, and how often. Weekly is for everyone. Smart (an email
 * only when the best price moves) and daily need Personal. A rate target emails
 * on every plan; `messageAlerts` (Personal and above) also sends it to Telegram
 * (free) or WhatsApp (paid per message from the wallet, see lib/wallet).
 */
export type AlertFrequency = "daily" | "weekly" | "smart";
export const ALERT_FREQUENCIES: readonly AlertFrequency[] = ["daily", "weekly", "smart"];
export const FREQUENCY_LABEL: Record<AlertFrequency, string> = { daily: "Daily", weekly: "Weekly", smart: "Smart" };
/** The cheapest plan that unlocks each frequency; null when every plan has it. */
export const FREQUENCY_PLAN: Record<AlertFrequency, PaidPlan | null> = { weekly: null, smart: "plus", daily: "plus" };

export function allowedFrequencies(plan: Plan): AlertFrequency[] {
  return ALERT_FREQUENCIES.filter((frequency) => {
    const needs = FREQUENCY_PLAN[frequency];
    return !needs || PLAN_LIMITS[plan].rateAlerts >= PLAN_LIMITS[needs].rateAlerts;
  });
}
