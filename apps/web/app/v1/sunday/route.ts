import { hasSundayMember } from "../../../lib/sunday-access";
import { ApiError } from "../../../lib/api-auth";
import { alertRecord, savingRecord, standingRecord } from "../../../lib/sunday-export";
import { watchReport } from "../../../lib/sunday-watch";
import { v1Route } from "../../../lib/v1";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * GET /v1/sunday — the workspace's Sunday watch: where it stands on each
 * corridor and send amount today, what switching payout partners would save,
 * and the latest alerts. Only a workspace with a watch (set up by an invited
 * member) gets data.
 */
export const GET = v1Route("/v1/sunday", "GET", async (context) => {
  if (!await hasSundayMember(context.organizationId, { keyId: context.keyId })) throw new ApiError(403, "invite_required", "The key owner needs an active Sunday invitation.");
  const report = await watchReport(context.organizationId);
  if (!report) throw new ApiError(404, "no_sunday_watch", "This workspace has no Sunday watch. Set one up in Railor first.");
  const { watch } = report;
  return {
    body: {
      object: "sunday_watch",
      company: { slug: watch.companySlug || null, name: watch.companyName },
      profile: watch.profile,
      threshold_bps: watch.thresholdBps,
      corridors: watch.corridors.map((c) => `${c.from}→${c.to}`),
      rivals: watch.rivals,
      standing: report.standing.map(standingRecord),
      savings: report.savings.map(savingRecord),
      alerts: report.alerts.slice(0, 50).map(alertRecord),
    },
  };
});
