import "server-only";
import { inArray, sql } from "drizzle-orm";
import { getDb, users } from "@railor/database";
import { isOperatorAccount, OPERATOR_FINGERPRINTS } from "./operators";
import { sendMail, smtpConfigured } from "./mail";
import { consumeLimit } from "./rate-limit";
import type { QuoteIssue } from "./quote-monitor";

const guidance: Record<QuoteIssue["problem"], string> = {
  collection_failed: "Check the quote job logs and rerun failed checks.",
  collection_skipped: "Check runtime and reduce the batch workload.",
  storage_failed: "Check snapshot persistence and retry.",
  history_unavailable: "Check database reads. Payout changes could not be evaluated.",
  payout_jump: "Verify payout, currency units and fees against the provider.",
  expired_or_stale: "Refresh the source and verify its timestamps.",
  missing_price: "Check provider availability and the calculator response.",
  missing_fee: "Verify the transfer fee. An unknown fee is not zero.",
  low_coverage: "Fewer than two complete regular prices. Check provider eligibility and coverage.",
};

/** Known gaps in what providers publish. They are the same every day, so they never trigger an email on their own. */
const STANDING_GAPS: readonly QuoteIssue["problem"][] = ["low_coverage", "missing_fee"];
const isRegression = (issue: QuoteIssue) => !STANDING_GAPS.includes(issue.problem);
const routeCount = (issues: QuoteIssue[]) => new Set(issues.map(issue => issue.route)).size;

export function digestText(tier: string, issues: QuoteIssue[]) {
  const lines = [`Railor found pricing issues in the ${tier} snapshot job. Routes show currency pair, profile and send amount.`];
  for (const problem of (Object.keys(guidance) as QuoteIssue["problem"][]).filter(name => !STANDING_GAPS.includes(name))) {
    const matches = issues.filter(issue => issue.problem === problem);
    if (!matches.length) continue;
    lines.push("", `${problem} (${matches.length}) — ${guidance[problem]}`);
    for (const issue of matches.slice(0, 5)) {
      lines.push([issue.route, issue.provider, issue.changePct === undefined ? "" : `${issue.changePct}% vs recent payout`,
        issue.complete === undefined ? "" : `${issue.complete} complete`].filter(Boolean).join(" · "));
    }
    if (matches.length > 5) lines.push(`…and ${matches.length - 5} more.`);
  }
  const gaps = STANDING_GAPS.flatMap(problem => {
    const matches = issues.filter(issue => issue.problem === problem);
    return matches.length ? [`${problem}: ${routeCount(matches)} routes. ${guidance[problem]}`] : [];
  });
  if (gaps.length) lines.push("", "Standing coverage gaps", ...gaps);
  return [...lines, "", "See quote_snapshot_issue logs for the full list. These are review signals. No providers were changed."].join("\n");
}

/** One digest per job tier per UTC day, including scheduler retries. Never email customers. */
export async function alertOperators(tier: string, issues: QuoteIssue[]) {
  const regressions = issues.filter(isRegression);
  if (!regressions.length) return "clear";
  if (!smtpConfigured()) return "mail_not_configured";
  try {
    const db = await getDb();
    const candidates = await db.select({ email: users.email, isAdmin: users.isAdmin }).from(users)
      .where(inArray(sql<string>`encode(sha256(convert_to(lower(${users.email}), 'UTF8')), 'hex')`, OPERATOR_FINGERPRINTS));
    const admins = candidates.filter(user => isOperatorAccount(user));
    if (!admins.length) return "no_operators";
    if (!await consumeLimit("quote-monitor", tier, 1, 86_400_000)) return "rate_limited";
    const subject = `Railor pricing review · ${tier} · ${routeCount(regressions)} checks need a look`;
    const text = digestText(tier, issues);
    const deliveries = await Promise.all(admins.map(user => sendMail({ to: user.email, subject, text })));
    return deliveries.every(delivery => delivery.sent) ? "sent" : "delivery_failed";
  } catch {
    return "delivery_failed";
  }
}
