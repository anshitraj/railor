import { activeNewsDraft, awaitingChangeReview } from "../../lib/provider-updates";
import Link from "next/link";
import { headers } from "next/headers";
import { and, desc, eq, gte, sql } from "drizzle-orm";
import {
  Activity,
  AlertTriangle,
  ArrowUpRight,
  Banknote,
  Building2,
  CheckCircle2,
  LayoutGrid,
  ScrollText,
  ShieldAlert,
  Sparkles,
  Users,
} from "lucide-react";
import {
  getAuditLog,
  getPlatformPaymentFlags,
  getPlatformUsageSummary,
  liveMoneyMovementEnabled,
  listAllPayments,
  paymentStats,
} from "@railor/core";
import {
  changeEvents,
  getDb,
  orgPaymentSettings,
  organizations,
  payments,
  providerAlerts,
  providerCandidates,
  providers,
  sourceDocuments,
  users,
} from "@railor/database";
import { adminRouteHref, isAdminHost, mainAppHref, resolveMainOrigin } from "../../lib/admin-host";
import { ADMIN_TOOLS } from "../../lib/admin-tools";
import { appOrigin } from "../../lib/security";
import { AdminHeader } from "../../components/admin/admin-shell";
import { Sparkline, dailyCounts } from "../../components/app/sparkline";
import { ModeChip, PaymentStatusBadge, formatAmount } from "../../components/app/payments/payment-status";
import { isOperatorRequest } from "../../lib/operator-page";

export const dynamic = "force-dynamic";
export const metadata = { title: "Operations · Overview" };

export default async function AdminOverview() {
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
  const since14 = new Date(Date.now() - 14 * 86_400_000);
  const since7 = new Date(Date.now() - 7 * 86_400_000);
  const since1 = new Date(Date.now() - 86_400_000);

  const [
    [orgCount],
    [newOrgs],
    [userCount],
    [disabledOrgs],
    [pendingReview],
    [crawlerFailures],
    [unknownPayments],
    [failed24],
    [discoveryPending],
    [providerCount],
    stats,
    flags,
    usage,
    recent,
    paymentDates,
    orgDates,
    newestOrgs,
    recentAudit,
  ] = await Promise.all([
    db.select({ n: sql<number>`count(*)::int` }).from(organizations),
    db.select({ n: sql<number>`count(*)::int` }).from(organizations).where(gte(organizations.createdAt, since7)),
    db.select({ n: sql<number>`count(*)::int` }).from(users),
    db.select({ n: sql<number>`count(*)::int` }).from(orgPaymentSettings).where(eq(orgPaymentSettings.liveEnabled, false)),
    db.select({ n: sql<number>`count(*)::int` }).from(changeEvents).where(awaitingChangeReview),
    db.select({ n: sql<number>`count(*)::int` }).from(sourceDocuments).where(sql`${sourceDocuments.failureCount} > 0`),
    db.select({ n: sql<number>`count(*)::int` }).from(payments).where(eq(payments.status, "unknown")),
    db.select({ n: sql<number>`count(*)::int` }).from(payments).where(and(eq(payments.status, "failed"), gte(payments.updatedAt, since1))),
    db.select({ n: sql<number>`count(*)::int` }).from(providerCandidates).where(eq(providerCandidates.status, "pending")),
    db.select({ n: sql<number>`count(*)::int` }).from(providers).where(eq(providers.isDemo, false)),
    paymentStats({ sinceDays: 30 }),
    getPlatformPaymentFlags(),
    getPlatformUsageSummary(30, 200),
    listAllPayments({ limit: 8 }),
    db.select({ at: payments.createdAt }).from(payments).where(gte(payments.createdAt, since14)),
    db.select({ at: organizations.createdAt }).from(organizations).where(gte(organizations.createdAt, since14)),
    db.select().from(organizations).orderBy(desc(organizations.createdAt)).limit(6),
    getAuditLog(6),
  ]);

  const newsDrafts = await db
    .select({ n: sql<number>`count(*)::int` })
    .from(providerAlerts)
    .where(activeNewsDraft)
    .then(([row]) => row?.n ?? 0, () => 0);

  const byMode = (mode: string) => stats.filter((s) => s.mode === mode);
  const volume = (mode: string) => {
    const totals = new Map<string, number>();
    for (const s of byMode(mode).filter((s) => s.status === "completed")) {
      totals.set(s.currency, (totals.get(s.currency) ?? 0) + s.volume);
    }
    return totals.size
      ? [...totals]
          .sort((a, b) => b[1] - a[1])
          .map(([currency, amount]) => formatAmount(amount, currency))
          .join(" · ")
      : "None";
  };
  const count = (mode: string) => byMode(mode).reduce((a, s) => a + s.count, 0);
  const apiRequests = usage.reduce((a, r) => a + r.count, 0);
  const apiErrors = usage.reduce((a, r) => a + r.errors, 0);
  const liveOrgs = Math.max(0, (orgCount?.n ?? 0) - (disabledOrgs?.n ?? 0));
  const liveSwitchOn = liveMoneyMovementEnabled();

  const link = (p: string) => adminRouteHref(p, onAdminHost);

  const attention = [
    flags.paused
      ? { tone: "bad", label: "Kill switch active", text: `Payments paused: ${flags.pausedReason ?? "no reason recorded"}`, href: link("/admin/payments") }
      : null,
    (unknownPayments?.n ?? 0) > 0
      ? { tone: "bad", label: "Unknown outcome", text: `${unknownPayments!.n} payment(s) require manual provider verification`, href: link("/admin/payments?status=unknown") }
      : null,
    (failed24?.n ?? 0) > 0
      ? { tone: "warn", label: "Recent failures", text: `${failed24!.n} payment(s) failed in the last 24h`, href: link("/admin/payments?status=failed") }
      : null,
    (pendingReview?.n ?? 0) > 0
      ? { tone: "warn", label: "Review queue", text: `${pendingReview!.n} detected capability change(s) awaiting review`, href: link("/admin/review") }
      : null,
    newsDrafts > 0
      ? { tone: "warn", label: "Provider news", text: `${newsDrafts} drafted news alert(s) waiting for approval`, href: link("/admin/alerts") }
      : null,
    (discoveryPending?.n ?? 0) > 0
      ? { tone: "warn", label: "Discovery", text: `${discoveryPending!.n} candidate provider(s) ready to review`, href: link("/admin/discovery") }
      : null,
    (crawlerFailures?.n ?? 0) > 0
      ? { tone: "warn", label: "Crawler health", text: `${crawlerFailures!.n} source document(s) failing to crawl`, href: link("/admin/review") }
      : null,
    !liveSwitchOn
      ? { tone: "neutral", label: "Environment", text: "Live money movement is off on this deployment (RAILOR_LIVE_PAYMENTS)", href: link("/admin/payments") }
      : null,
  ].filter((x): x is { tone: string; label: string; text: string; href: string } => Boolean(x));

  const criticalCount = attention.filter((a) => a.tone === "bad").length;
  const warnCount = attention.filter((a) => a.tone === "warn").length;

  const tiles = [
    {
      label: "Workspaces",
      value: orgCount?.n ?? 0,
      hint: `+${newOrgs?.n ?? 0} this week · ${liveOrgs} live`,
      series: dailyCounts(orgDates.map((r) => r.at), 14),
      href: link("/admin/organizations"),
      icon: Building2,
    },
    {
      label: "Registered users",
      value: userCount?.n ?? 0,
      hint: `${providerCount?.n ?? 0} providers indexed`,
      href: link("/admin/organizations"),
      icon: Users,
    },
    {
      label: "API requests · 30d",
      value: apiRequests,
      hint: `${usage.length} active orgs · ${apiErrors} errors`,
      href: link("/admin/usage"),
      icon: Activity,
    },
    {
      label: "Payments · 30d",
      value: count("live") + count("test"),
      hint: `${count("live")} live · ${count("test")} test`,
      series: dailyCounts(paymentDates.map((r) => r.at), 14),
      href: link("/admin/payments"),
      icon: Banknote,
    },
  ];

  const featuredTools = ADMIN_TOOLS.filter((t) => t.featured);

  return (
    <>
      <AdminHeader
        eyebrow="Operations Command · admin.railor.xyz"
        title="Platform overview"
        description="Real-time pulse across payments, workspaces, crawlers, and every tool built on Railor."
        action={
          <Link
            href={link("/admin/tools")}
            className="inline-flex min-h-10 items-center gap-2 rounded-full bg-[var(--color-ink)] px-4 text-[13px] font-semibold text-white transition hover:bg-[#2a2520]"
          >
            <LayoutGrid size={14} aria-hidden />
            Browse all {ADMIN_TOOLS.length} tools
          </Link>
        }
      />

      {/* Live System Health Banner */}
      <section className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-white/10 bg-[#0c111c] px-5 py-4 text-white shadow-[0_14px_34px_-22px_rgba(11,15,24,0.8)]">
        <div className="flex items-center gap-3">
          <span
            className={`grid size-10 shrink-0 place-items-center rounded-xl ${
              flags.paused || criticalCount > 0
                ? "bg-rose-500/20 text-rose-300"
                : warnCount > 0
                  ? "bg-amber-500/20 text-amber-300"
                  : "bg-emerald-500/20 text-emerald-300"
            }`}
          >
            {flags.paused || criticalCount > 0 ? (
              <ShieldAlert size={20} aria-hidden />
            ) : warnCount > 0 ? (
              <AlertTriangle size={20} aria-hidden />
            ) : (
              <CheckCircle2 size={20} aria-hidden />
            )}
          </span>
          <div>
            <p className="text-[14.5px] font-semibold text-white">
              {flags.paused
                ? "Platform kill switch is active"
                : criticalCount > 0
                  ? `${criticalCount} critical payment issue(s) need action`
                  : warnCount > 0
                    ? `${warnCount} operational queue(s) awaiting review`
                    : "All systems operational"}
            </p>
            <p className="text-[12px] text-slate-400">
              Live switch {liveSwitchOn ? "enabled" : "off"} · {flags.liveProviders.length} approved live{" "}
              {flags.liveProviders.length === 1 ? "provider" : "providers"} · {liveOrgs} of {orgCount?.n ?? 0} workspaces live
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 font-mono text-[11.5px]">
          <span
            className={`rounded-full border px-2.5 py-1 ${
              liveSwitchOn
                ? "border-emerald-400/30 bg-emerald-500/15 text-emerald-300"
                : "border-white/15 bg-white/[0.06] text-slate-300"
            }`}
          >
            LIVE_PAYMENTS: {liveSwitchOn ? "ON" : "OFF"}
          </span>
          <span className="rounded-full border border-white/15 bg-white/[0.06] px-2.5 py-1 text-slate-300">
            PROVIDERS: {flags.liveProviders.length ? flags.liveProviders.join(", ") : "none"}
          </span>
        </div>
      </section>

      {/* Executive KPI Cards */}
      <section className="grid gap-3.5 sm:grid-cols-2 lg:grid-cols-4">
        {tiles.map((t) => (
          <Link
            key={t.label}
            href={t.href}
            className="group flex flex-col justify-between gap-3 rounded-2xl border border-[#e5e0d6] bg-white p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)] transition hover:-translate-y-0.5 hover:border-[#cfc7b8] hover:shadow-[0_14px_28px_-20px_rgba(15,23,42,0.28)]"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-[12.5px] font-semibold text-[var(--color-muted)]">{t.label}</span>
              <span className="grid size-8 place-items-center rounded-xl bg-[#f5f3ee] text-[var(--color-ink-soft)] transition group-hover:bg-[#fff3ec] group-hover:text-[#c94a1f]">
                <t.icon size={15} aria-hidden />
              </span>
            </div>
            <div className="flex flex-col gap-1.5">
              <div className="flex items-end justify-between gap-2">
                <span className="font-display text-[30px] font-semibold leading-none tracking-[-0.03em] tabular">
                  {t.value.toLocaleString("en-US")}
                </span>
                {t.series ? (
                  <span className="hidden shrink-0 xl:block">
                    <Sparkline values={t.series} label={`${t.label} per day, 14 days`} width={72} height={24} />
                  </span>
                ) : null}
              </div>
              <span className="block truncate text-[12px] text-[var(--color-muted)]">{t.hint}</span>
            </div>
          </Link>
        ))}
      </section>

      {/* Priority Attention + Latest Payments */}
      <section className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.25fr)] [&>*]:min-w-0">
        <div className="flex flex-col gap-4 rounded-2xl border border-[#e5e0d6] bg-white p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
          <div className="flex items-center justify-between">
            <h2 className="text-[15.5px] font-semibold tracking-[-0.015em]">Needs attention</h2>
            <span className="rounded-full bg-[#f5f3ee] px-2.5 py-0.5 font-mono text-[11px] font-semibold text-[var(--color-muted)]">
              {attention.length} {attention.length === 1 ? "item" : "items"}
            </span>
          </div>

          {attention.length ? (
            <ul className="flex flex-col gap-2">
              {attention.map((a) => (
                <li key={a.text}>
                  <Link
                    href={a.href}
                    className="flex items-center gap-3 rounded-xl border border-[#ebe6dd] bg-[#faf8f4] px-3.5 py-2.5 text-[13px] transition hover:border-[#cfc7b8] hover:bg-white"
                  >
                    <span
                      className={`size-2 shrink-0 rounded-full ${
                        a.tone === "bad" ? "bg-rose-600" : a.tone === "warn" ? "bg-amber-500" : "bg-slate-400"
                      }`}
                    />
                    <span className="min-w-0 flex-1">
                      <span className="mr-1.5 font-mono text-[10.5px] font-bold uppercase tracking-wider text-[var(--color-muted)]">
                        {a.label}
                      </span>
                      <span className="text-[var(--color-ink)]">{a.text}</span>
                    </span>
                    <ArrowUpRight size={14} className="shrink-0 text-[var(--color-faint)]" aria-hidden />
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <div className="flex items-center gap-2.5 rounded-xl border border-emerald-200 bg-emerald-50/70 px-3.5 py-3 text-[13px] text-emerald-800">
              <CheckCircle2 size={16} aria-hidden />
              Nothing needs an operator right now.
            </div>
          )}

          <dl className="mt-auto grid grid-cols-2 gap-3 border-t border-[#ece7de] pt-4 text-[12.5px]">
            <div className="rounded-xl bg-[#f7f5f0] p-3">
              <dt className="text-[11px] font-semibold uppercase tracking-wider text-[var(--color-faint)]">
                Live settled · 30d
              </dt>
              <dd className="mt-1 font-semibold text-[var(--color-ink)] tabular">{volume("live")}</dd>
            </div>
            <div className="rounded-xl bg-[#f7f5f0] p-3">
              <dt className="text-[11px] font-semibold uppercase tracking-wider text-[var(--color-faint)]">
                Test settled · 30d
              </dt>
              <dd className="mt-1 font-semibold text-[var(--color-ink)] tabular">{volume("test")}</dd>
            </div>
          </dl>
        </div>

        <div className="flex flex-col gap-3 rounded-2xl border border-[#e5e0d6] bg-white p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-[15.5px] font-semibold tracking-[-0.015em]">Latest payments</h2>
              <p className="text-[12px] text-[var(--color-muted)]">Most recent live and sandbox transfers across every org</p>
            </div>
            <Link
              href={link("/admin/payments")}
              className="inline-flex items-center gap-1 rounded-full border border-[#e5e0d6] px-3 py-1 text-[12px] font-semibold text-[var(--color-ink-soft)] hover:border-[var(--color-ink)] hover:text-[var(--color-ink)]"
            >
              View all <ArrowUpRight size={12} aria-hidden />
            </Link>
          </div>
          {recent.length ? (
            <ul className="flex flex-col divide-y divide-[#efebe3]">
              {recent.map(({ payment, organizationName }) => (
                <li key={payment.id} className="flex flex-wrap items-center gap-2 py-2.5 text-[12.5px]">
                  <PaymentStatusBadge status={payment.status} />
                  <ModeChip mode={payment.mode} />
                  <span className="font-semibold tabular">{formatAmount(payment.amount, payment.sourceCurrency)}</span>
                  <span className="text-[var(--color-muted)]">→ {payment.destinationCurrency}</span>
                  <span className="min-w-0 flex-1 truncate text-[var(--color-muted)]">{organizationName}</span>
                  <time className="font-mono text-[11.5px] text-[var(--color-faint)]">
                    {payment.createdAt.toISOString().slice(5, 16).replace("T", " ")}
                  </time>
                </li>
              ))}
            </ul>
          ) : (
            <div className="flex flex-1 items-center justify-center rounded-xl border border-dashed border-[#e5e0d6] p-8 text-[13px] text-[var(--color-muted)]">
              No payments recorded yet on this deployment.
            </div>
          )}
        </div>
      </section>

      {/* Featured Tools Quick-Launch */}
      <section className="flex flex-col gap-3 rounded-2xl border border-[#e5e0d6] bg-white p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="flex items-center gap-2 text-[15.5px] font-semibold tracking-[-0.015em]">
              <Sparkles size={15} className="text-[#c94a1f]" aria-hidden />
              Quick-launch tools
            </h2>
            <p className="text-[12px] text-[var(--color-muted)]">
              Jump directly into internal ops consoles, admin-gated AI previews, or live customer apps.
            </p>
          </div>
          <Link
            href={link("/admin/tools")}
            className="inline-flex items-center gap-1 text-[12.5px] font-semibold text-[#c94a1f] hover:underline"
          >
            All {ADMIN_TOOLS.length} tools →
          </Link>
        </div>

        <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
          {featuredTools.map((tool) => {
            const href =
              tool.scope === "admin"
                ? adminRouteHref(tool.href, onAdminHost)
                : mainAppHref(tool.href, onAdminHost, mainOrigin);
            const external = tool.scope === "app" && onAdminHost;
            const inner = (
              <>
                <div className="flex items-center justify-between gap-2">
                  <span className="truncate text-[13.5px] font-semibold text-[var(--color-ink)] group-hover:text-[#c94a1f]">
                    {tool.name}
                  </span>
                  <ArrowUpRight size={13} className="shrink-0 text-[var(--color-faint)] group-hover:text-[#c94a1f]" aria-hidden />
                </div>
                <span className="text-[12px] text-[var(--color-muted)]">{tool.tagline}</span>
                <span className="mt-1 inline-flex w-fit rounded-full bg-white px-2 py-0.5 font-mono text-[10px] font-semibold text-[var(--color-ink-soft)] ring-1 ring-[#e5e0d6]">
                  {tool.status}
                </span>
              </>
            );
            const cls =
              "group flex flex-col gap-1 rounded-xl border border-[#ebe6dd] bg-[#faf8f4] p-3.5 transition hover:border-[#ff7a3d]/45 hover:bg-white";
            return external ? (
              <a key={tool.id} href={href} target="_blank" rel="noreferrer noopener" className={cls}>
                {inner}
              </a>
            ) : (
              <Link key={tool.id} href={href} className={cls}>
                {inner}
              </Link>
            );
          })}
        </div>
      </section>

      {/* Newest Workspaces + Recent Audit Trail */}
      <section className="grid gap-4 lg:grid-cols-2 [&>*]:min-w-0">
        <div className="rounded-2xl border border-[#e5e0d6] bg-white p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
          <div className="flex items-center justify-between">
            <h2 className="text-[15.5px] font-semibold tracking-[-0.015em]">Newest workspaces</h2>
            <Link href={link("/admin/organizations")} className="text-[12.5px] font-semibold text-[#c94a1f] hover:underline">
              All →
            </Link>
          </div>
          <ul className="mt-3 grid gap-2 sm:grid-cols-2">
            {newestOrgs.map((o) => (
              <li key={o.id} className="flex items-center gap-3 rounded-xl border border-[#ebe6dd] bg-[#faf8f4] px-3 py-2.5">
                <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-[#0b0f18] font-mono text-[12px] font-bold uppercase text-white">
                  {o.name.charAt(0)}
                </span>
                <span className="min-w-0">
                  <span className="block truncate text-[13px] font-semibold text-[var(--color-ink)]">{o.name}</span>
                  <span className="block font-mono text-[11.5px] text-[var(--color-muted)]">
                    {o.entityCountry ?? "—"} · {o.createdAt.toISOString().slice(0, 10)}
                  </span>
                </span>
              </li>
            ))}
          </ul>
        </div>

        <div className="rounded-2xl border border-[#e5e0d6] bg-white p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
          <div className="flex items-center justify-between">
            <h2 className="flex items-center gap-2 text-[15.5px] font-semibold tracking-[-0.015em]">
              <ScrollText size={15} className="text-[var(--color-muted)]" aria-hidden />
              Recent operator activity
            </h2>
            <Link href={link("/admin/audit")} className="text-[12.5px] font-semibold text-[#c94a1f] hover:underline">
              Audit log →
            </Link>
          </div>
          {recentAudit.length ? (
            <ul className="mt-3 divide-y divide-[#efebe3]">
              {recentAudit.map((entry) => (
                <li key={entry.id} className="flex items-center justify-between gap-3 py-2 text-[12.5px]">
                  <div className="min-w-0">
                    <p className="truncate font-semibold text-[var(--color-ink)]">{entry.action}</p>
                    <p className="truncate text-[11.5px] text-[var(--color-muted)]">
                      {entry.actorEmail ?? "system"}
                      {entry.target ? ` · ${entry.target}` : ""}
                    </p>
                  </div>
                  <time className="shrink-0 font-mono text-[11px] text-[var(--color-faint)]">
                    {entry.createdAt.toISOString().slice(5, 16).replace("T", " ")}
                  </time>
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-4 text-[13px] text-[var(--color-muted)]">No operator actions recorded yet.</p>
          )}
        </div>
      </section>
    </>
  );
}
