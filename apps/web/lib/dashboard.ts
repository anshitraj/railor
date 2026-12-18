import { and, desc, eq, gte, inArray, sql } from "drizzle-orm";
import { auditLogs, decisionApprovals, getDb, payments, productEvents } from "@railor/database";
import { ACTIVITY } from "./activity";
import {
  DASHBOARD_DAYS, changePct, dailySeries, extraFound, topShares,
  type DayPoint, type PriceCheckData, type ProviderOpenData, type Share,
} from "./dashboard-metrics";
import logoManifest from "./provider-logo-manifest.json";
import { providerSite } from "./provider-sites";
import { providerWordmark } from "./provider-wordmarks";

const DAY = 86_400_000;

export interface Metric { value: number; previous: number; change: number | null }

export interface RecentPayment {
  id: string; mode: string; status: string; amount: number; from: string; to: string;
  recipientAmount: number | null; provider: string | null; createdAt: Date;
}

export interface TimelineItem {
  id: string;
  payout?: { value: number; currency: string };
  kind: "check" | "visit" | "payment" | "action";
  title: string;
  detail: string | null;
  at: Date;
  href: string;
  providerSlug: string | null;
  providerName: string | null;
}

const NAME_TO_SLUG_ALIASES: Record<string, string> = {
  "ria money transfer": "ria",
  "xe money transfer": "xe",
  "sbi": "state-bank-of-india",
  "settle by ledgerpe": "ledgerpe",
  "world remit": "worldremit",
  "taptap send": "taptap-send",
  "hdfc": "hdfc-bank",
  "icici": "icici-bank",
  "idfc first": "idfc-first-bank",
  "canara": "canara-bank",
};

/** Maps a recorded provider display name (e.g. "Wise", "DashX", "Ria Money Transfer") to its logo slug. */
export function providerSlugFromName(name: string | null | undefined): string | null {
  const raw = name?.trim();
  if (!raw) return null;
  const lower = raw.toLowerCase();
  if (Object.hasOwn(NAME_TO_SLUG_ALIASES, lower)) return NAME_TO_SLUG_ALIASES[lower]!;
  const slug = lower.replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
  if (!slug) return null;
  if (Object.hasOwn(logoManifest, slug) || providerSite(slug)) return slug;
  return slug;
}

export interface DashboardData {
  days: number;
  checks: Metric;
  visits: Metric;
  payments: Metric & { completed: number };
  extra: ReturnType<typeof extraFound>;
  daily: DayPoint[];
  routes: Share[];
  providers: Share[];
  currencies: Share[];
  topRoute: { from: string; to: string } | null;
  pendingApprovals: number;
  stuckPayments: RecentPayment[];
  recentPayments: RecentPayment[];
  timeline: TimelineItem[];
}

/** Workspace actions worth showing in the activity timeline, in plain words. Anything else stays in the audit log. */
const ACTION_TITLE: Record<string, { title: string; href: string }> = {
  save: { title: "Saved a route", href: "/app/saved" },
  decision: { title: "Evaluated a payment", href: "/app/decisions" },
  choose: { title: "Chose a provider for a payment", href: "/app/decisions" },
  approve: { title: "Approved a payment", href: "/app/approvals" },
  reject: { title: "Rejected a payment", href: "/app/approvals" },
  create_policy: { title: "Created company rules", href: "/app/policies" },
  activate_policy: { title: "Turned on company rules", href: "/app/policies" },
  version_policy: { title: "Updated company rules", href: "/app/policies" },
  agent_search: { title: "Searched for a route", href: "/app/ask" },
  route: { title: "Searched for a route", href: "/app/search" },
  register_connector: { title: "Connected a tool", href: "/app/connectors" },
};

const STUCK = new Set(["requires_approval", "blocked", "awaiting_funds", "failed", "returned"]);

const money = (value: number, currency: string) => `${value.toLocaleString("en-US", { maximumFractionDigits: 2 })} ${currency}`;

/** Everything the dashboard home reads, from what this workspace recorded. One round of queries, no provider calls. */
export async function loadDashboard(organizationId: string, now = new Date()): Promise<DashboardData> {
  const db = await getDb();
  // The chart uses calendar days in UTC. Include today and the six preceding dates.
  const start = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()) - (DASHBOARD_DAYS - 1) * DAY);
  const previousStart = new Date(start.getTime() - DASHBOARD_DAYS * DAY);
  const [events, paymentRows, recentRows, approvals, actions] = await Promise.all([
    db.select({ id: productEvents.id, kind: productEvents.kind, data: productEvents.data, createdAt: productEvents.createdAt }).from(productEvents)
      .where(and(eq(productEvents.organizationId, organizationId), inArray(productEvents.kind, [ACTIVITY.priceChecked, ACTIVITY.providerOpened]), gte(productEvents.createdAt, previousStart)))
      .orderBy(desc(productEvents.createdAt)).limit(5000),
    db.select({ id: payments.id, status: payments.status, destinationCurrency: payments.destinationCurrency, selectedProvider: payments.selectedProvider, createdAt: payments.createdAt })
      .from(payments).where(and(eq(payments.organizationId, organizationId), gte(payments.createdAt, previousStart))).orderBy(desc(payments.createdAt)).limit(2000),
    db.select({
      id: payments.id, mode: payments.mode, status: payments.status, amount: payments.amount, from: payments.sourceCurrency, to: payments.destinationCurrency,
      recipientAmount: payments.recipientAmount, provider: payments.selectedProvider, createdAt: payments.createdAt,
    }).from(payments).where(eq(payments.organizationId, organizationId)).orderBy(desc(payments.createdAt)).limit(25),
    db.select({ count: sql<number>`count(*)::int` }).from(decisionApprovals).where(and(eq(decisionApprovals.organizationId, organizationId), eq(decisionApprovals.status, "pending"))),
    db.select({ id: auditLogs.id, action: auditLogs.action, createdAt: auditLogs.createdAt }).from(auditLogs)
      .where(and(eq(auditLogs.organizationId, organizationId), inArray(auditLogs.action, Object.keys(ACTION_TITLE)))).orderBy(desc(auditLogs.createdAt)).limit(10),
  ]);

  const inWindow = (at: Date) => at >= start && at <= now;
  const inPrevious = (at: Date) => at >= previousStart && at < start;
  const checks = events.filter((event) => event.kind === ACTIVITY.priceChecked);
  const visits = events.filter((event) => event.kind === ACTIVITY.providerOpened);
  const metric = (list: Array<{ createdAt: Date }>): Metric => {
    const value = list.filter((item) => inWindow(item.createdAt)).length;
    const previous = list.filter((item) => inPrevious(item.createdAt)).length;
    return { value, previous, change: changePct(value, previous) };
  };
  const checkData = checks.filter((event) => inWindow(event.createdAt)).map((event) => event.data as unknown as PriceCheckData);
  const visitData = visits.filter((event) => inWindow(event.createdAt)).map((event) => event.data as unknown as ProviderOpenData);
  const paymentsNow = paymentRows.filter((row) => inWindow(row.createdAt));

  const routes = topShares(checkData.map((check) => ({ key: `${check.from}-${check.to}`, label: `${check.from} → ${check.to}` })));
  const [topKey] = routes.filter((share) => share.key !== "other").map((share) => share.key);
  const recentPayments: RecentPayment[] = recentRows.map((row) => ({
    ...row, amount: Number(row.amount), recipientAmount: row.recipientAmount === null ? null : Number(row.recipientAmount),
  }));

  const timeline: TimelineItem[] = [
    ...checks.slice(0, 8).map((event) => {
      const data = event.data as unknown as PriceCheckData;
      const optLabel = `${data.options} ${data.options === 1 ? "option" : "options"}`;
      return {
        id: event.id, kind: "check" as const, at: event.createdAt, href: `/app/prices?from=${data.from}&to=${data.to}&amount=${data.amount}`,
        title: `Compared ${money(data.amount, data.from)} → ${data.to}`,
        detail: data.best !== null && data.bestProvider ? `Best: ${data.bestProvider}, ${money(data.best, data.to)} · ${optLabel}` : `${optLabel} priced`,
        payout: data.best != null && /^[A-Z]{3}$/.test(data.to) ? { value: data.best, currency: data.to } : undefined,
        providerSlug: providerSlugFromName(data.bestProvider),
        providerName: data.bestProvider ?? null,
      };
    }),
    ...visits.slice(0, 8).map((event) => {
      const data = event.data as unknown as ProviderOpenData;
      return {
        id: event.id, kind: "visit" as const, at: event.createdAt, href: "/app/prices",
        title: `Went to ${data.name}`,
        detail: data.from && data.to ? `${data.from} → ${data.to}` : null,
        providerSlug: data.provider || providerSlugFromName(data.name),
        providerName: data.name ?? null,
      };
    }),
    ...recentPayments.slice(0, 8).map((row) => ({
      id: row.id, kind: "payment" as const, at: row.createdAt, href: `/app/payments/${row.id}`,
      title: `Payment of ${money(row.amount, row.from)} → ${row.to}`, detail: `${row.status.replace(/_/g, " ")}${row.mode === "test" ? " · test" : ""}`,
      providerSlug: row.provider,
      providerName: row.provider ? (providerWordmark(row.provider)?.name ?? row.provider) : null,
    })),
    ...actions.map((row) => ({
      id: row.id, kind: "action" as const, at: row.createdAt, href: ACTION_TITLE[row.action]!.href,
      title: ACTION_TITLE[row.action]!.title, detail: null,
      providerSlug: null, providerName: null,
    })),
  ].sort((a, b) => b.at.getTime() - a.at.getTime()).slice(0, 6);

  return {
    days: DASHBOARD_DAYS,
    checks: metric(checks),
    visits: metric(visits),
    payments: { ...metric(paymentRows), completed: paymentsNow.filter((row) => row.status === "completed").length },
    extra: extraFound(checkData),
    daily: dailySeries({
      checks: checks.filter((event) => inWindow(event.createdAt)).map((event) => event.createdAt),
      visits: visits.filter((event) => inWindow(event.createdAt)).map((event) => event.createdAt),
      payments: paymentsNow.map((row) => row.createdAt),
    }, DASHBOARD_DAYS, now),
    routes,
    providers: topShares([
      ...visitData.map((visit) => ({ key: visit.provider, label: visit.name })),
      ...paymentsNow.filter((row) => row.selectedProvider).map((row) => ({ key: row.selectedProvider!, label: row.selectedProvider! })),
    ]),
    currencies: topShares(paymentsNow.map((row) => ({ key: row.destinationCurrency, label: row.destinationCurrency }))),
    topRoute: topKey ? { from: topKey.slice(0, 3), to: topKey.slice(4, 7) } : null,
    pendingApprovals: approvals[0]?.count ?? 0,
    stuckPayments: recentPayments.filter((row) => STUCK.has(row.status) && row.createdAt >= start).slice(0, 3),
    recentPayments: recentPayments.slice(0, 5),
    timeline,
  };
}
