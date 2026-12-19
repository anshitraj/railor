import { Suspense } from "react";
import { loadDashboard } from "../../../lib/dashboard";
import { listSavedPairsWithAlerts } from "../../../lib/rate-alerts";
import { ShareDonut } from "../../../components/app/dashboard/share-donut";
import { Overview, RecentPayments } from "../../../components/app/dashboard/widgets";
import styles from "../../../components/app/dashboard/dashboard.module.css";
import { redirect } from "next/navigation";
import { and, desc, eq, sql } from "drizzle-orm";
import { decisions, getDb, productEvents, freelancerInvoices, savedCorridors, savedSearches } from "@railor/database";
import { hasApprovedBusinessAccess } from "../../../lib/workspace-profile";
import { getSession } from "../../../lib/auth";
import {
  MAX_RECENT_HISTORY,
  mergeRecentHistory,
  providerResult,
  type RecentHistoryItem,
} from "../../../lib/recent-views";
import { PaymentHistory } from "../../../components/app/payments/payment-history";

export const dynamic = "force-dynamic";
export const metadata = { title: "History" };

function buildPriceHref(query: Record<string, unknown>): string {
  const params = new URLSearchParams();
  if (typeof query.from === "string" && query.from) params.set("from", query.from);
  if (typeof query.to === "string" && query.to) params.set("to", query.to);
  if (typeof query.amount === "number" || typeof query.amount === "string") {
    params.set("amount", String(query.amount));
  }
  const qs = params.toString();
  if (query.fxMonitor === true) return `/app/fx?${qs}`;
  return qs ? `/app/prices?${qs}` : "/app/prices";
}

export default async function HistoryPage() {
  const session = await getSession();
  if (!session?.organization) redirect("/login");
  const organizationId = session.organization.id;

  const db = await getDb();
  const [recentSearches, recentCorridors, recentDecisions, opened, invoices] = await Promise.all([
    db
      .select({
        id: savedSearches.id,
        input: savedSearches.input,
        query: savedSearches.query,
        createdAt: savedSearches.createdAt,
      })
      .from(savedSearches)
      .where(and(eq(savedSearches.organizationId, organizationId), sql`coalesce(${savedSearches.query}->>'kind', '') not in ('comparison_widget', 'white_label_request')`))
      .orderBy(desc(savedSearches.createdAt))
      .limit(MAX_RECENT_HISTORY)
      .catch(() => []),
    db
      .select({
        id: savedCorridors.id,
        label: savedCorridors.label,
        updatedAt: savedCorridors.updatedAt,
      })
      .from(savedCorridors)
      .where(eq(savedCorridors.organizationId, organizationId))
      .orderBy(desc(savedCorridors.updatedAt))
      .limit(MAX_RECENT_HISTORY)
      .catch(() => []),
    db
      .select({
        id: decisions.id,
        recommendedProviderSlug: decisions.recommendedProviderSlug,
        intentSnapshot: decisions.intentSnapshot,
        evaluatedAt: decisions.evaluatedAt,
      })
      .from(decisions)
      .where(eq(decisions.organizationId, organizationId))
      .orderBy(desc(decisions.evaluatedAt))
      .limit(MAX_RECENT_HISTORY)
      .catch(() => []),
    db.select().from(productEvents).where(and(
      eq(productEvents.organizationId, organizationId), eq(productEvents.actorId, session.user.id),
      eq(productEvents.kind, "provider_opened"),
    )).orderBy(desc(productEvents.createdAt)).limit(30),
    db.select().from(freelancerInvoices).where(and(
      eq(freelancerInvoices.organizationId, organizationId), eq(freelancerInvoices.createdBy, session.user.id),
    )).orderBy(desc(freelancerInvoices.createdAt)).limit(MAX_RECENT_HISTORY),
  ]);

  const serverItems: RecentHistoryItem[] = [
    ...opened.flatMap((row): RecentHistoryItem[] => {
      const { name, from, to, amount } = row.data;
      if (typeof name !== "string" || typeof from !== "string" || typeof to !== "string") return [];
      const summary = providerResult(row.targetId, name, from, to, Number(amount));
      return summary ? [{ ...summary, id: row.id, source: "workspace", viewedAt: row.createdAt.toISOString() }] : [];
    }),
    ...invoices.map((row): RecentHistoryItem => ({
      kind: "invoice", id: row.id, href: `/app/freelancer?invoice=${row.id}`,
      title: `Invoice ${row.invoiceNumber}`, subtitle: `${Number(row.amount).toLocaleString("en-US")} ${row.currency} → ${row.settlementCurrency} · Saved invoice`,
      viewedAt: row.createdAt.toISOString(), source: "workspace",
    })),
    ...recentSearches.filter(row => row.query?.fxMonitor !== true || hasApprovedBusinessAccess(session.organization)).map((row): RecentHistoryItem => {
      const q = (row.query ?? {}) as Record<string, unknown>;
      const from = typeof q.from === "string" ? q.from.toUpperCase() : null;
      const to = typeof q.to === "string" ? q.to.toUpperCase() : null;
      return {
        id: `search:${row.id}`,
        href: buildPriceHref(q),
        kind: "price_check",
        title: from && to ? `${q.fxMonitor === true ? "FX monitor" : "Price check"} · ${from} → ${to}` : row.input || "Saved price check",
        subtitle: q.fxMonitor === true ? `Watching ${Number(q.amount).toLocaleString("en-US")} ${from}` : row.input || "Saved currency quote comparison",
        viewedAt: row.createdAt.toISOString(),
        source: "workspace",
      };
    }),
    ...recentCorridors.map((row): RecentHistoryItem => ({
      id: `corridor:${row.id}`,
      href: `/app/corridors?saved=${row.id}`,
      kind: "corridor",
      title: `Why this route · ${row.label}`,
      subtitle: "Saved company corridor dossier",
      viewedAt: row.updatedAt.toISOString(),
      source: "workspace",
    })),
    ...recentDecisions.map((row): RecentHistoryItem => {
      const snap = (row.intentSnapshot ?? {}) as Record<string, unknown>;
      const src = typeof snap.sourceCurrency === "string" ? snap.sourceCurrency.toUpperCase() : "";
      const dst = typeof snap.destinationCurrency === "string" ? snap.destinationCurrency.toUpperCase() : "";
      const pair = src && dst ? `${src} → ${dst}` : "Route check";
      return {
        id: `decision:${row.id}`,
        href: `/app/decisions`,
        kind: "corridor",
        title: `Route check · ${pair}`,
        subtitle: row.recommendedProviderSlug
          ? `Top match: ${row.recommendedProviderSlug}`
          : "Evaluated corridor feasibility",
        viewedAt: row.evaluatedAt.toISOString(),
        providerSlug: row.recommendedProviderSlug ?? undefined,
        source: "workspace",
      };
    }),
  ];

  const initialItems = mergeRecentHistory([], serverItems, MAX_RECENT_HISTORY);

  return (
    <PaymentHistory initialItems={initialItems}>
      <Suspense fallback={null}>
        <HistoryAnalytics organizationId={organizationId} userId={session.user.id} />
      </Suspense>
    </PaymentHistory>
  );
}

async function HistoryAnalytics({ organizationId, userId }: { organizationId: string; userId: string }) {
  const [data, savedPairs] = await Promise.all([
    loadDashboard(organizationId, new Date()),
    listSavedPairsWithAlerts(organizationId, userId).catch(() => []),
  ]);
  return (
    <details className={styles.home}>
      <summary className="cursor-pointer font-semibold">Activity and payments</summary>
      <Overview data={data} savedCount={savedPairs.length} />
      <div className="grid gap-4 md:grid-cols-2">
        <section className={styles.card} aria-labelledby="share-title">
          <header className={styles.cardHead}><h2 id="share-title">Activity breakdown</h2><span className={styles.sub}>Last 7 days</span></header>
          <ShareDonut views={[
            { id: "routes", label: "Routes", unit: "price checks", shares: data.routes, empty: "Compare a transfer to see your most checked routes." },
            { id: "providers", label: "Providers", unit: "visits and payments", shares: data.providers, empty: "Open a provider from a comparison to see it here." },
            { id: "currencies", label: "Payouts", unit: "payments", shares: data.currencies, empty: "See payments by the currency they arrive in." },
          ]} />
        </section>
        <RecentPayments payments={data.recentPayments} />
      </div>
    </details>
  );
}
