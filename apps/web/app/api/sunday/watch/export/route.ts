import { getSession } from "../../../../../lib/auth";
import { getSundayAccess } from "../../../../../lib/sunday-access";
import { EXPORT_KINDS, exportCsv, type ExportKind } from "../../../../../lib/sunday-export";
import { watchReport } from "../../../../../lib/sunday-watch";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** GET ?kind=alerts|standing|savings: the watch's data as a CSV download. */
export async function GET(request: Request) {
  const session = await getSession();
  const org = session?.organization;
  if (!session || !org) return new Response("Sign in first.", { status: 401 });
  if (!(await getSundayAccess(session.user, org)).allowed) return new Response("Sunday is invite only.", { status: 403 });
  const kindParam = new URL(request.url).searchParams.get("kind") ?? "alerts";
  if (!(EXPORT_KINDS as readonly string[]).includes(kindParam)) return new Response("Ask for alerts, standing or savings.", { status: 400 });
  const kind = kindParam as ExportKind;
  const report = await watchReport(org.id);
  if (!report) return new Response("Start a Sunday watch first.", { status: 404 });
  const day = new Date().toISOString().slice(0, 10);
  return new Response(exportCsv(kind, report), {
    headers: {
      "content-type": "text/csv; charset=utf-8",
      "content-disposition": `attachment; filename="sunday-${kind}-${day}.csv"`,
      "cache-control": "private, no-store",
    },
  });
}
