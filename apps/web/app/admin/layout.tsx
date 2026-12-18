import { activeNewsDraft, awaitingChangeReview } from "../../lib/provider-updates";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { eq, sql } from "drizzle-orm";
import { getPlatformPaymentFlags } from "@railor/core";
import { changeEvents, getDb, payments, providerAlerts, providerCandidates } from "@railor/database";
import { getSession } from "../../lib/auth";
import { adminRouteHref, isAdminHost, resolveMainOrigin } from "../../lib/admin-host";
import { appOrigin } from "../../lib/security";
import { AdminShell } from "../../components/admin/admin-shell";

export const dynamic = "force-dynamic";

/** Every /admin page is operator-only; the check runs here on the server, never in the client shell. */
export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const h = await headers();
  const reqPath = h.get("x-railor-path") ?? "";
  const reqHost = h.get("x-forwarded-host") ?? h.get("host");
  const onAdminHost = h.get("x-railor-admin-host") === "1" || isAdminHost(reqHost);

  // The dedicated operator login page renders its own full-screen auth portal without the sidebar shell.
  if (reqPath === "/admin/login" || reqPath.startsWith("/admin/login/")) {
    return <>{children}</>;
  }

  const session = await getSession();
  if (!session) {
    const nextParam = reqPath && reqPath !== "/admin" ? `?next=${encodeURIComponent(reqPath)}` : "";
    redirect(adminRouteHref(`/admin/login${nextParam}`, onAdminHost));
  }
  if (!session.user.isAdmin) {
    redirect(adminRouteHref("/admin/login?error=not_operator", onAdminHost));
  }

  let mainOrigin = "https://www.railor.xyz";
  try {
    mainOrigin = resolveMainOrigin(reqHost, appOrigin());
  } catch {
    mainOrigin = resolveMainOrigin(reqHost, mainOrigin);
  }

  const db = await getDb();
  const [[unknown], [pending], [discoveryPending], flags] = await Promise.all([
    db.select({ n: sql<number>`count(*)::int` }).from(payments).where(eq(payments.status, "unknown")),
    db.select({ n: sql<number>`count(*)::int` }).from(changeEvents).where(awaitingChangeReview),
    db.select({ n: sql<number>`count(*)::int` }).from(providerCandidates).where(eq(providerCandidates.status, "pending")),
    getPlatformPaymentFlags(),
  ]);
  const newsDrafts = await db
    .select({ n: sql<number>`count(*)::int` })
    .from(providerAlerts)
    .where(activeNewsDraft)
    .then(([row]) => row?.n ?? 0, () => 0);

  return (
    <AdminShell
      email={session.user.email}
      onAdminHost={onAdminHost}
      mainOrigin={mainOrigin}
      alerts={{
        unknownPayments: unknown?.n ?? 0,
        pendingReview: pending?.n ?? 0,
        newsDrafts,
        discoveryPending: discoveryPending?.n ?? 0,
        paused: flags.paused,
      }}
    >
      {children}
    </AdminShell>
  );
}
