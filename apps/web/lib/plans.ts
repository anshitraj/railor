import { OFFERS } from "@railor/database/catalog";

/**
 * What each plan includes. Price checks are free on every plan, signed in or
 * not; plans add saved state, alerts, monitoring and API speed (see API_TIERS).
 *
 * "founding" is the original $29 plan. It keeps Business limits, so nobody who
 * paid early loses anything.
 */
export const PLAN_LIMITS = {
  free: { savedCorridors: 3, savedPairs: 12, rateAlerts: 1, monitors: 1, emailAlerts: false, messageAlerts: false, comparisonExports: false, providerConnections: false },
  plus: { savedCorridors: 25, savedPairs: 50, rateAlerts: 25, monitors: 10, emailAlerts: true, messageAlerts: true, comparisonExports: true, providerConnections: true },
  freelancer: { savedCorridors: 30, savedPairs: 100, rateAlerts: 40, monitors: 15, emailAlerts: true, messageAlerts: true, comparisonExports: true, providerConnections: true },
  pro: { savedCorridors: 25, savedPairs: 50, rateAlerts: 25, monitors: 10, emailAlerts: true, messageAlerts: true, comparisonExports: true, providerConnections: true },
  business: { savedCorridors: 50, savedPairs: 200, rateAlerts: 100, monitors: 25, emailAlerts: true, messageAlerts: true, comparisonExports: true, providerConnections: true },
  scale: { savedCorridors: 100, savedPairs: 400, rateAlerts: 200, monitors: 50, emailAlerts: true, messageAlerts: true, comparisonExports: true, providerConnections: true },
  founding: { savedCorridors: 50, savedPairs: 200, rateAlerts: 100, monitors: 25, emailAlerts: true, messageAlerts: true, comparisonExports: true, providerConnections: true },
} as const;
export type Plan = keyof typeof PLAN_LIMITS;
export type PaidPlan = Exclude<Plan, "free" | "founding">;

/** The plans anyone can buy. "pro" and "scale" are no longer sold; their limits stay for a workspace that holds one. */
export const PAID_PLANS: PaidPlan[] = ["plus", "freelancer", "business"];

/**
 * The API is free. Every request counts the same; the tier only sets how fast
 * and how much. A request without a key is limited per network address, so a
 * script can price a transfer with no sign-up.
 *
 * Requests from ChatGPT and Claude arrive from a few shared addresses that
 * OpenAI and Anthropic publish (lib/agent-networks.ts). Limited per address,
 * all their users together would share 10 a minute, so each of the two gets one
 * larger "AI assistant" allowance, shared by everyone who uses it.
 *
 * The figures: a price comparison costs Railor well under $0.0001 when it starts
 * no paid Google check, which free tiers never do; the daily cap bounds that
 * cost. The per-minute cap protects the providers' own public price pages,
 * which a burst of new currency pairs calls live: 20 a minute is plenty for an
 * app. Monthly caps are shared by every key in a workspace.
 */
export type ApiTier = "anonymous" | "agent" | "free" | "business" | "enterprise";
export const API_TIERS: Record<ApiTier, { name: string; perMinute: number; perDay: number; verifiedChecks: boolean }> = {
  anonymous: { name: "No key", perMinute: 10, perDay: 200, verifiedChecks: false },
  agent: { name: "AI assistant", perMinute: 120, perDay: 20_000, verifiedChecks: false },
  free: { name: "Free", perMinute: 20, perDay: 500, verifiedChecks: false },
  business: { name: "Business", perMinute: 120, perDay: 20_000, verifiedChecks: true },
  enterprise: { name: "Enterprise", perMinute: 3_000, perDay: 500_000, verifiedChecks: true },
};

/** The API tier a plan gives its keys. Personal is for people, so it keeps the free API. */
export function apiTierFor(plan: Plan): Exclude<ApiTier, "anonymous" | "agent"> {
  if (plan === "scale") return "enterprise";
  if (plan === "business" || plan === "founding") return "business";
  return "free";
}

/** Public name and price of each plan, in US dollars a month. */
export const PLAN_PRICES: Record<PaidPlan, { name: string; monthlyUsd: number }> = {
  plus: { name: "Personal", monthlyUsd: OFFERS.USD.plus.amount / 100 },
  freelancer: { name: "Freelancer", monthlyUsd: OFFERS.USD.freelancer.amount / 100 },
  pro: { name: "Pro", monthlyUsd: 9.99 },
  business: { name: "Business", monthlyUsd: OFFERS.USD.business.amount / 100 },
  scale: { name: "Scale", monthlyUsd: 99 },
};

export function planName(plan: Plan): string {
  return plan === "free" ? "Free" : plan === "founding" ? "Founding" : PLAN_PRICES[plan].name;
}

/** The cheapest plan that raises a limit above what this plan has, for upgrade prompts. */
export function nextPlanFor(plan: Plan, limit: "rateAlerts" | "savedPairs" | "monitors"): PaidPlan | null {
  return PAID_PLANS.find((candidate) => PLAN_LIMITS[candidate][limit] > PLAN_LIMITS[plan][limit]) ?? null;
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

/** Legacy and negotiated plans retain their existing allowances. */
export function monthlyLimits(plan: Plan) {
  if (plan === "scale" || plan === "founding" || plan === "pro") {
    return { api: null, scans: null, payroll: plan === "pro" ? 0 : null };
  }
  if (plan === "business") return { api: 20_000, scans: 50, payroll: 4 };
  return { api: 500, scans: plan === "freelancer" ? 10 : 0, payroll: 0 };
}
