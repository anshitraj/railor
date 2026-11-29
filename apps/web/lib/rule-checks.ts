/** How a rule check and a team review are worded and coloured, everywhere they appear. */
export type Tone = "good" | "warn" | "bad" | "neutral";

export const CHECK_STATUSES = ["allow", "approval_required", "deny", "no_verified_route", "insufficient_data"] as const;
export type CheckStatus = (typeof CHECK_STATUSES)[number];

const CHECKS: Record<CheckStatus, { label: string; tone: Tone }> = {
  allow: { label: "Passed", tone: "good" },
  approval_required: { label: "Needs approval", tone: "warn" },
  deny: { label: "Blocked", tone: "bad" },
  no_verified_route: { label: "No verified route", tone: "bad" },
  insufficient_data: { label: "Not enough info", tone: "warn" },
};
const REVIEWS: Record<string, { label: string; tone: Tone }> = {
  pending: { label: "Waiting", tone: "warn" },
  approved: { label: "Approved", tone: "good" },
  rejected: { label: "Rejected", tone: "bad" },
  revoked: { label: "Withdrawn", tone: "neutral" },
  expired: { label: "Expired", tone: "neutral" },
};

const fallback = (status: string) => ({ label: status.replaceAll("_", " "), tone: "neutral" as Tone });
export const checkStatus = (status: string) => CHECKS[status as CheckStatus] ?? fallback(status);
export const reviewStatus = (status: string) => REVIEWS[status] ?? fallback(status);

/** "1,000 USDC" and "AED" from a saved payment request. */
export function intentSummary(intent: Record<string, unknown>) {
  const text = (key: string) => (typeof intent[key] === "string" && intent[key] ? intent[key] as string : "");
  const amount = Number(intent.amount);
  const unit = text("sourceCurrency") || text("sourceAsset");
  return {
    amount: `${Number.isFinite(amount) ? amount.toLocaleString("en", { maximumFractionDigits: 6 }) : "—"}${unit ? ` ${unit}` : ""}`,
    to: text("destinationCurrency") || text("destinationCountry") || "—",
  };
}

/** "5 min", "3 hr", "2 days": the gap between two moments, rounded down. */
export function span(ms: number) {
  const minutes = Math.max(0, Math.floor(ms / 60_000));
  if (minutes < 1) return "under a minute";
  if (minutes < 60) return `${minutes} min`;
  if (minutes < 48 * 60) return `${Math.floor(minutes / 60)} hr`;
  return `${Math.floor(minutes / 1440)} days`;
}
