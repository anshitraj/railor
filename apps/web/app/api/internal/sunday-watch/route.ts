import { NextResponse } from "next/server";
import { ensureMigrated } from "@railor/database";
import { cronGuard } from "../../../../lib/cron";
import { createSundayAlertsEmail } from "../../../../lib/emails/sunday-alerts";
import { sendMail } from "../../../../lib/mail";
import { appOrigin } from "../../../../lib/security";
import { runAllWatches } from "../../../../lib/sunday-watch";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 300;

/**
 * Daily, after the quote snapshots: every Sunday watch compares today's prices
 * with the day before, stores what moved, and emails the company once.
 */
export async function POST(request: Request) {
  const denied = cronGuard(request);
  if (denied) return denied;
  await ensureMigrated();
  const summary = await runAllWatches(async (watch, to, alerts, standing) => {
    const mail = createSundayAlertsEmail({
      to,
      companyName: watch.companyName,
      alerts: alerts.map((a) => ({ kind: a.kind, headline: a.headline, detail: a.detail, deltaBps: a.deltaBps })),
      standing,
      appUrl: appOrigin(),
    });
    const result = await sendMail(mail);
    return result.sent;
  });
  return NextResponse.json({ ok: true, ...summary });
}

// Cloud Scheduler calls this with GET and the same bearer secret.
export { POST as GET };
