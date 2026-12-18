import { activeNewsDraft, awaitingChangeReview } from "../../../lib/provider-updates";
import { headers } from "next/headers";
import { eq, sql } from "drizzle-orm";
import { changeEvents, getDb, payments, providerAlerts, providerCandidates } from "@railor/database";
import { isAdminHost, resolveMainOrigin } from "../../../lib/admin-host";
import { appOrigin } from "../../../lib/security";
import { AdminHeader } from "../../../components/admin/admin-shell";
import { ToolsDirectory } from "../../../components/admin/tools-directory";
import { isOperatorRequest } from "../../../lib/operator-page";

export const dynamic = "force-dynamic";
export const metadata = { title: "Operations · All tools" };

export default async function AdminToolsPage() {
  if (!(await isOperatorRequest())) return null;
  const h = await headers();
  const reqHost = h.get("x-forwarded-host") ?? h.get("host");
  const onAdminHost = h.get("x-railor-admin-host") === "1" || isAdminHost(reqHost);
  let mainOrigin = "https://www.railor.xyz";
  try {
    mainOrigin = resolveMainOrigin(reqHost, appOrigin());
  } catch {
    mainOrigin = resolveMainOrigin(reqHost, mainOrigin);
  }

  const db = await getDb();
  const [[unknownPayments], [pendingReview], [discoveryPending]] = await Promise.all([
    db.select({ n: sql<number>`count(*)::int` }).from(payments).where(eq(payments.status, "unknown")),
    db.select({ n: sql<number>`count(*)::int` }).from(changeEvents).where(awaitingChangeReview),
    db.select({ n: sql<number>`count(*)::int` }).from(providerCandidates).where(eq(providerCandidates.status, "pending")),
  ]);
  const newsDrafts = await db
    .select({ n: sql<number>`count(*)::int` })
    .from(providerAlerts)
    .where(activeNewsDraft)
    .then(([row]) => row?.n ?? 0, () => 0);

  return (
    <>
      <AdminHeader
        eyebrow="Railor Systems Directory"
        title="All built tools"
        description="Every operations console, intelligence pipeline, admin-only AI preview, and live customer product built on Railor — searchable and ready to launch in one click."
      />
      <ToolsDirectory
        onAdminHost={onAdminHost}
        mainOrigin={mainOrigin}
        badges={{
          unknownPayments: unknownPayments?.n ?? 0,
          pendingReview: pendingReview?.n ?? 0,
          newsDrafts,
          discoveryPending: discoveryPending?.n ?? 0,
        }}
      />
    </>
  );
}
