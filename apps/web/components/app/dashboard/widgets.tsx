import Link from "next/link";
import { ArrowRight, ArrowUpRight, Bookmark, ChevronRight } from "lucide-react";
import { Freshness } from "@railor/ui";
import type { DashboardData, RecentPayment, TimelineItem } from "../../../lib/dashboard";
import { providerWordmark } from "../../../lib/provider-wordmarks";
import { isApprovedBusinessPath, isCompanyPath } from "../../../lib/workspace-profile";
import { RailorMark } from "../../brand";
import { ProviderLogo } from "../provider-logo";
import { ActivityChart } from "./activity-chart";
import styles from "./dashboard.module.css";
import { COMING_SOON } from "../../../lib/coming-soon";

const money = (value: number, currency: string, digits = 2) => `${value.toLocaleString("en-US", { maximumFractionDigits: digits })} ${currency}`;
const titleCase = (slug: string) => slug.split(/[-_]/).map((part) => part.charAt(0).toUpperCase() + part.slice(1)).join(" ");
export const providerLabel = (slug: string | null) => (slug ? providerWordmark(slug)?.name ?? titleCase(slug) : null);

function Delta({ change, suffix = "" }: { change: number | null; suffix?: string }) {
  if (change === null) return null;
  const dir = change > 0 ? "up" : change < 0 ? "down" : "flat";
  return <span className={styles.delta} data-dir={dir}>{change > 0 ? "+" : ""}{change}%{suffix}</span>;
}

/**
 * The top of the dashboard: the one number that matters most over the last 7 days,
 * four quieter ones beside it, and the day-by-day activity under them, in one card.
 */
export function Overview({ data, savedCount }: { data: DashboardData; savedCount: number }) {
  const topRoute = data.routes.find((share) => share.key !== "other");
  const topProvider = data.providers.find((share) => share.key !== "other");
  const waiting = data.stuckPayments.length;
  return (
    <section className={`${styles.card} ${styles.overview}`} aria-labelledby="overview-title">
      <div className={styles.overviewTop}>
        <div>
          <h2 id="overview-title" className={styles.bigLabel}>Price checks, last {data.days} days</h2>
          <p className={styles.big}>{data.checks.value.toLocaleString("en-US")}<small>{data.checks.value === 1 ? "check" : "checks"}</small></p>
          <p className={styles.bigFoot}><Delta change={data.checks.change} />{data.checks.change !== null ? `vs prior week` : null}{topRoute ? <span>Mostly {topRoute.label}</span> : <span><Link href="/app/prices">Compare your first transfer</Link></span>}</p>
        </div>
        <div className={styles.stats}>
          <div className={styles.stat}>
            <span className={styles.statLabel}>Extra found</span>
            <span className={styles.statValue}>{data.extra ? <>+{Math.round(data.extra.amount).toLocaleString("en-US")}<small>{data.extra.currency}</small></> : "—"}</span>
            <span className={styles.statFoot}>{data.extra ? `vs median · ${data.extra.checks} checks` : "Needs 2+ priced options"}</span>
          </div>
          <div className={styles.stat}>
            <span className={styles.statLabel}>Provider visits</span>
            <span className={styles.statValue}>{data.visits.value.toLocaleString("en-US")}</span>
            <span className={styles.statFoot}>{data.visits.value && topProvider ? `Top: ${topProvider.label}` : "From your comparisons"}</span>
          </div>
          <Link href="/app/payments" prefetch={false} className={styles.stat}>
            <span className={styles.statLabel}>Payments</span>
            <span className={styles.statValue}>{data.payments.value.toLocaleString("en-US")}</span>
            <span className={styles.statFoot}>{data.payments.completed} completed{waiting ? ` · ${waiting} waiting` : ""}</span>
          </Link>
          <Link href="/app/saved" prefetch={false} className={styles.stat}>
            <span className={styles.statLabel}>Saved routes</span>
            <span className={styles.statValue}>{savedCount.toLocaleString("en-US")}</span>
            <span className={styles.statFoot}>Manage rate alerts</span>
          </Link>
        </div>
      </div>
      <ActivityChart points={data.daily} />
    </section>
  );
}

export interface NeedItem { id: string; title: string; detail: string; href: string; action: string; tone: "warn" | "info" }

/** Everything waiting on the person, most urgent first. An empty list is good news and says so. */
export function NeedsYou({ items, setup }: { items: NeedItem[]; setup: { done: number; total: number } }) {
  return (
    <section className={styles.card} aria-labelledby="needs-title">
      <header className={styles.cardHead}>
        <h2 id="needs-title">Next steps</h2>
        <span className={styles.sub}>Setup {setup.done} of {setup.total}</span>
      </header>
      {items.length ? (
        <div className={styles.list}>
          {items.map((item) => (
            <Link key={item.id} href={item.href} className={styles.row}>
              <span className={styles.dot} data-tone={item.tone} aria-hidden />
              <span><span className={styles.rowTitle}>{item.title}</span><span className={styles.rowDetail}>{item.detail}</span></span>
              <span className={styles.go}>{item.action}<ArrowRight size={14} aria-hidden /></span>
            </Link>
          ))}
        </div>
      ) : <p className={styles.allClear}>Nothing needs you right now.</p>}
    </section>
  );
}

const STATUS_TONE: Record<string, "ok" | "info" | "warn" | "bad"> = {
  completed: "ok", processing: "info", submitting: "info", ready: "info",
  requires_approval: "warn", awaiting_funds: "warn", blocked: "warn",
  failed: "bad", returned: "bad", cancelled: "bad",
};

export function RecentPayments({ payments }: { payments: RecentPayment[] }) {
  return (
    <section className={styles.card} aria-labelledby="payments-title">
      <header className={styles.cardHead}>
        <h2 id="payments-title">Recent payments</h2>
        <Link href="/app/payments" prefetch={false}>View all<ChevronRight size={15} aria-hidden /></Link>
      </header>
      {payments.length ? (
        <div className={styles.list}>
          {payments.slice(0, 3).map((payment) => {
            const name = providerLabel(payment.provider);
            return (
              <Link key={payment.id} href={`/app/payments/${payment.id}`} className={styles.row}>
                {payment.provider && name ? <ProviderLogo slug={payment.provider} name={name} size={30} /> : <span className={styles.dot} aria-hidden />}
                <span>
                  <span className={styles.rowTitle}>{money(payment.amount, payment.from)} → {payment.to}</span>
                  <span className={styles.rowDetail}>{[name ?? "No provider", payment.mode === "test" ? "Test" : null].filter(Boolean).join(" · ")} · <Freshness date={payment.createdAt} prefix="" /></span>
                </span>
                <span className={styles.rowEnd}>
                  {payment.recipientAmount !== null ? <strong>{money(payment.recipientAmount, payment.to)}</strong> : null}
                  <span className={styles.status} data-tone={STATUS_TONE[payment.status] ?? "info"}>{payment.status.replace(/_/g, " ")}</span>
                </span>
              </Link>
            );
          })}
        </div>
      ) : (
        <div className={styles.empty}>
          <strong>No payments yet</strong>
          <p>Your latest payments and their status will appear here.</p>
        </div>
      )}
      <div className={styles.soon}>
        <Bookmark size={18} aria-hidden />
        <strong>Saved providers</strong>
        <span>Coming soon</span>
      </div>
    </section>
  );
}

const TIMELINE_TONE: Record<TimelineItem["kind"], string> = { check: "brand", visit: "info", payment: "ok", action: "" };

/** A running record of what happened in the workspace, newest first. */
export function Timeline({ items }: { items: TimelineItem[] }) {
  return (
    <section className={styles.card} aria-labelledby="timeline-title">
      <header className={styles.cardHead}>
        <h2 id="timeline-title">History</h2>
        <Link href="/app/payments">View all<ChevronRight size={15} aria-hidden /></Link>
      </header>
      {items.length ? (
        <div className={styles.list}>
          {items.map((item) => (
            <Link key={`${item.kind}-${item.id}`} href={item.href} className={styles.row}>
              {item.providerSlug && item.providerName ? (
                <ProviderLogo slug={item.providerSlug} name={item.providerName} size={30} />
              ) : (
                <span className={styles.activityMark} data-tone={TIMELINE_TONE[item.kind] || undefined} aria-hidden>
                  <RailorMark size={16} />
                </span>
              )}
              <span><span className={styles.rowTitle}>{item.title}</span>{item.detail ? <span className={styles.rowDetail}>{item.detail}</span> : null}</span>
              <span className={styles.rowEnd}><Freshness date={item.at} prefix="" /></span>
            </Link>
          ))}
        </div>
      ) : (
        <div className={styles.empty}>
          <strong>Nothing recorded yet</strong>
          <p>Price checks, providers you open, payments and team actions appear here as they happen.</p>
        </div>
      )}
    </section>
  );
}

const shortcuts = [
  { href: "/app/prices", title: "Compare prices", body: "Fees and payouts" },
  { href: "/app/map", title: "Route map", body: "Explore transfer routes" },
  { href: "/app/freelancer", title: "Get paid", body: "Create an invoice" },
  { href: "/app/compare", title: "Compare providers", body: "Side by side" },
];

export function QuickTools() {
  return (
    <nav aria-label="Quick tools" className={styles.shortcuts}>
      {shortcuts.map(({ href, title, body }) => (
        <Link key={href} href={href} prefetch={false}>
          <i aria-hidden />
          <span><strong>{title}</strong><small>{body}</small></span>
          <ArrowUpRight size={16} aria-hidden />
        </Link>
      ))}
    </nav>
  );
}

const TOOLS = [
  { href: "/app/directory", title: "Provider directory", body: "Provider fees, supported markets and KYC guides" },
  { href: "/app/fx", title: "FX monitor", body: "Track business payouts and rate targets" },
  { href: "/app/prices?mode=gateways", title: "Payment gateways", body: "Compare processing fees" },
  { href: "/app/payroll", title: "Payroll", body: "Price a whole payroll file at once" },
  { href: "/app/audit", title: "Audit payments", body: "Provider records against the bank" },
  ...(COMING_SOON.rules ? [] : [{ href: "/app/policies", title: "Company rules", body: "Limits, providers and approvals" }]),
];

/** Everything Railor offers this workspace, one click away. Company-only tools show for companies. */
export function Tools({ company, approvedBusiness }: { company: boolean; approvedBusiness: boolean }) {
  const tools = TOOLS.filter((tool) => isApprovedBusinessPath(tool.href) ? approvedBusiness : company || !isCompanyPath(tool.href)).slice(0, 8);
  return (
    <section className={styles.card} aria-labelledby="tools-title">
      <header className={styles.cardHead}><h2 id="tools-title">More tools</h2></header>
      <nav className={styles.tools} aria-label="Railor tools">
        {tools.map(({ href, title, body }) => (
          <Link key={href} href={href} className={styles.tool}>
            <span><strong>{title}</strong><small>{body}</small></span>
            <ArrowRight size={16} aria-hidden />
          </Link>
        ))}
      </nav>
    </section>
  );
}
