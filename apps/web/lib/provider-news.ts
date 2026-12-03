import "server-only";
import { eq, inArray, or, sql } from "drizzle-orm";
import { runProviderNewsScan, type ProviderNewsScanResult } from "@railor/core";
import { getDb, users } from "@railor/database";
import { sendMail } from "./mail";
import { isOperatorAccount, OPERATOR_FINGERPRINTS } from "./operators";
import { appOrigin } from "./security";

const escapeHtml = (value: string) => value.replace(/[&<>"']/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char]!);

/**
 * Runs the provider news scan and, when it found something new, emails every
 * operator a short digest linking to the review queue. Nothing found, nothing sent.
 */
export async function scanProviderNews(): Promise<ProviderNewsScanResult & { emailed: number }> {
  const result = await runProviderNewsScan();
  if (!result.created.length) return { ...result, emailed: 0 };
  let origin = "";
  try { origin = appOrigin(); } catch { /* the email still names the alerts */ }
  const queue = `${origin}/admin/alerts`;
  const db = await getDb();
  // Only operators get the digest: the same rule that opens /admin.
  const candidates = await db.select({ email: users.email, isAdmin: users.isAdmin }).from(users)
    .where(or(eq(users.isAdmin, true), inArray(sql<string>`encode(sha256(convert_to(lower(${users.email}), 'UTF8')), 'hex')`, OPERATOR_FINGERPRINTS)));
  const admins = candidates.filter((user) => isOperatorAccount(user));
  const lines = result.created.map((alert) => `• ${alert.providerName}: ${alert.label}${alert.matched ? "" : " (not a listed provider)"}`);
  const subject = `${result.created.length} provider ${result.created.length === 1 ? "alert" : "alerts"} to review`;
  const text = [`The news scan found ${result.created.length} new ${result.created.length === 1 ? "story" : "stories"} about payment providers. None is shown on Railor until you approve it.`, "", ...lines, "", `Review: ${queue}`].join("\n");
  const html = `<p>The news scan found ${result.created.length} new ${result.created.length === 1 ? "story" : "stories"} about payment providers. None is shown on Railor until you approve it.</p><ul>${result.created.map((alert) => `<li><b>${escapeHtml(alert.providerName)}</b>: ${escapeHtml(alert.label)}${alert.matched ? "" : " <i>(not a listed provider)</i>"}</li>`).join("")}</ul><p><a href="${escapeHtml(queue)}">Open the review queue</a></p>`;
  let emailed = 0;
  for (const admin of admins) {
    const sent = await sendMail({ to: admin.email, subject, text, html });
    if (sent.sent) emailed += 1;
  }
  return { ...result, emailed };
}
