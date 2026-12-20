import { getSession } from "../../../../../lib/auth";
import { qualityPeriod, readQuality } from "../../../../../lib/intraday-quality";
import { consumeLimit, requestIdentity } from "../../../../../lib/rate-limit";
import { hasApprovedBusinessAccess } from "../../../../../lib/workspace-profile";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const slug = /^[a-z0-9][a-z0-9._-]{0,95}$/;

export async function GET(request: Request) {
  const headers = { "Cache-Control": "private, no-store" };
  const fail = (status: number, error: string) => Response.json({ error }, { status, headers });
  try {
    const session = await getSession();
    if (!session?.organization) return fail(401, "sign_in");
    if (!hasApprovedBusinessAccess(session.organization)) return fail(403, "approval_required");
    if (!await consumeLimit("intraday-quality", requestIdentity(request), 20, 60_000)) return fail(429, "slow_down");
    const params = new URL(request.url).searchParams;
    const selection = params.get("days") ?? "7";
    const days = ([7,28,30] as const).find(n=>String(n)===selection);
    if (!days || params.getAll("days").length > 1) return fail(400, "invalid_period");
    const eligibility = params.get("eligibility") ?? "documented";
    if ((eligibility !== "documented" && eligibility !== "all") || params.getAll("eligibility").length > 1)
      return fail(400, "invalid_eligibility");
    const left = params.get("left"), right = params.get("right");
    if (left !== null || right !== null) {
      if (!left || !right || !slug.test(left) || !slug.test(right) || left === right ||
          params.getAll("left").length !== 1 || params.getAll("right").length !== 1) return fail(400, "invalid_pair");
    }
    const period = qualityPeriod(days);
    return Response.json(await readQuality(period, left && right ? { left, right } : undefined, eligibility), { headers });
  } catch {
    return fail(503, "temporarily_unavailable");
  }
}
