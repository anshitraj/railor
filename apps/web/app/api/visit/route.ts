import { getSession } from "../../../lib/auth";
import { consumeLimit, requestIdentity } from "../../../lib/rate-limit";
import { countedPath, isPersonAgent, recordVisit, referrerHost } from "../../../lib/visits";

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
    const body = (await request.json()) as { path?: unknown; referrer?: unknown };
    const path = countedPath(body.path);
    if (!path) return done();
    const ip = requestIdentity(request);
    if (!(await consumeLimit("visit", ip, 60, 60_000))) return done();
    const session = await getSession().catch(() => null);
    // The operator checking their own site is not a visitor.
    if (session?.user.isAdmin) return done();
    await recordVisit({ ip, userAgent, path, referrer: referrerHost(body.referrer), signedIn: Boolean(session) });
  } catch (error) {
    console.error("visit_not_counted", error instanceof Error ? error.message : error);
  }
  return done();
}
