import { hasSundayMember } from "../../../../lib/sunday-access";
import { ApiError } from "../../../../lib/api-auth";
import { alertRecord } from "../../../../lib/sunday-export";
import { getWatch, listAlerts } from "../../../../lib/sunday-watch";
import { v1Route } from "../../../../lib/v1";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** GET /v1/sunday/alerts?since=YYYY-MM-DD&limit=100 — what Sunday found moved, newest first. */
export const GET = v1Route("/v1/sunday/alerts", "GET", async (context, request) => {
  if (!await hasSundayMember(context.organizationId, { keyId: context.keyId })) throw new ApiError(403, "invite_required", "The key owner needs an active Sunday invitation.");
  const url = new URL(request.url);
  const since = url.searchParams.get("since");
  if (since && !/^\d{4}-\d{2}-\d{2}$/.test(since)) throw new ApiError(400, "invalid_request", "Give `since` as a date, YYYY-MM-DD.");
  const limit = Math.min(200, Math.max(1, Number(url.searchParams.get("limit") ?? 100) || 100));
  if (!(await getWatch(context.organizationId))) throw new ApiError(404, "no_sunday_watch", "This workspace has no Sunday watch. Set one up in Railor first.");
  const alerts = (await listAlerts(context.organizationId, 200)).filter((a) => !since || a.observedOn >= since).slice(0, limit);
  return { body: { object: "list", data: alerts.map((a) => ({ object: "sunday_alert", id: a.id, ...alertRecord(a) })), has_more: false } };
});
