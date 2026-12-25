import { attribute } from "../../../aeo/store";
import { referralSource } from "../../../aeo/metrics";
import { getSession } from "../../../lib/auth";
import { consumeLimit, requestIdentity } from "../../../lib/rate-limit";
import { countedPath, isPersonAgent, linkSource, recordVisit, referrerHost, visitorCode } from "../../../lib/visits";
import { recordComparisonEvent } from "../../../lib/comparison-report";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const done = () => new Response(null, { status: 204, headers: { "Cache-Control": "private, no-store" } });

/**
 * The visit counter's one write. Always answers 204: counting must never be able to disturb a page.
 * The middleware has already refused posts from other sites.
 */
export async function POST(request: Request) {
  try {
    const userAgent = (request.headers.get("user-agent") ?? "").slice(0, 400);
    if (!isPersonAgent(userAgent) || request.headers.get("dnt") === "1" || request.headers.get("sec-gpc") === "1") return done();
    const body = (await request.json()) as { path?: unknown; referrer?: unknown; source?: unknown; via?: unknown; comparison?: unknown };
    const comparison = body.comparison !== undefined;
    const path = countedPath(body.path);
    if (!path && !comparison) return done();
    const ip = requestIdentity(request);
    if (!(await consumeLimit(comparison ? "comparison" : "visit", ip, comparison ? 120 : 60, 60_000))) return done();
    // A failed session lookup cannot establish that a provider click was a guest.
    const session = await getSession().catch(() => undefined);
    if (session === undefined && path?.startsWith("/go/")) return done();
    // The operator checking their own site is not a visitor.
    if (session?.user.isAdmin) return done();
    if (comparison) {
      const at = new Date();
      await recordComparisonEvent(body.comparison, visitorCode(ip, userAgent, at), Boolean(session), at);
    } else if (path) {
      const engine = referralSource(typeof body.referrer === "string" ? body.referrer : "", typeof body.source === "string" ? body.source : "");
      if (engine && !session) await attribute(ip, userAgent, engine).catch(() => undefined);
      await recordVisit({ ip, userAgent, path, referrer: linkSource(path, body.via) ?? referrerHost(body.referrer), signedIn: Boolean(session) });
    }
  } catch {
    // Errors from a query can contain the visit data.
    console.error("visit_not_counted");
  }
  return done();
}
