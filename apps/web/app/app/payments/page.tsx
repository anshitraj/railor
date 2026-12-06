import { redirect } from "next/navigation";
import { desc, eq } from "drizzle-orm";
import { decisions, getDb, savedCorridors, savedSearches } from "@railor/database";
import { getSession } from "../../../lib/auth";
import {
  MAX_RECENT_HISTORY,
  mergeRecentHistory,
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
  return qs ? `/app/prices?${qs}` : "/app/prices";
}

export default async function HistoryPage() {
  const session = await getSession();
  if (!session?.organization) redirect("/login");
  const organizationId = session.organization.id;

  const db = await getDb();
  const [recentSearches, recentCorridors, recentDecisions] = await Promise.all([
    db
      .select({
        id: savedSearches.id,
        input: savedSearches.input,
        query: savedSearches.query,
        createdAt: savedSearches.createdAt,
      })
      .from(savedSearches)
      .where(eq(savedSearches.organizationId, organizationId))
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
  ]);

  const serverItems: RecentHistoryItem[] = [
    ...recentSearches.map((row): RecentHistoryItem => {
      const q = (row.query ?? {}) as Record<string, unknown>;
      const from = typeof q.from === "string" ? q.from.toUpperCase() : null;
      const to = typeof q.to === "string" ? q.to.toUpperCase() : null;
      return {
        id: `search:${row.id}`,
        href: buildPriceHref(q),
        kind: "price_check",
        title: from && to ? `Price check · ${from} → ${to}` : row.input || "Saved price check",
        subtitle: row.input || "Saved currency quote comparison",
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

  return <PaymentHistory initialItems={initialItems} />;
}
