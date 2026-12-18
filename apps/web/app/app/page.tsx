import type { Viewport } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { and, eq, isNull, sql } from "drizzle-orm";
import { getDefaultActivePolicy, listPolicies } from "@railor/core";
import { apiKeys, getDb } from "@railor/database";
import { ChevronRight } from "lucide-react";
import { getSession } from "../../lib/auth";
import { getOrgAlerts } from "../../lib/org";
import { listSavedPairsWithAlerts } from "../../lib/rate-alerts";
import { resolvePriceInput } from "../../lib/pricing";
import { onboardingPriceProfile } from "../../lib/onboarding";
import { loadDashboard } from "../../lib/dashboard";
import { greeting, summaryLine } from "../../lib/dashboard-metrics";
import { shellWalletBalance } from "../../lib/wallet";
import { getWorkspaceApiUsage } from "../../lib/entitlements";
import { planName } from "../../lib/plans";
import { hasCompanyAccess } from "../../lib/workspace-profile";
import { SavedPairsList } from "../../components/app/saved-pairs-list";
import { ActivityCards } from "../../components/app/activity-cards";
import { DesktopQuote } from "../../components/app/dashboard/desktop-quote";
import { RateWidget } from "../../components/app/dashboard/rate-widget";
import { MobileHome } from "../../components/app/dashboard/mobile-home";
import { ShareDonut } from "../../components/app/dashboard/share-donut";
import { NeedsYou, Overview, RecentPayments, Timeline, Tools, providerLabel, type NeedItem } from "../../components/app/dashboard/widgets";
import styles from "../../components/app/dashboard/dashboard.module.css";
import { COMING_SOON } from "../../lib/coming-soon";

export const dynamic = "force-dynamic";

// Keep dashboard controls at native size even on wider phones.
export const viewport: Viewport = { initialScale: 1, themeColor: "#ffffff" };
export const metadata = { title: "Home" };

/** Where the workspace is registered decides the clock its greeting reads; anywhere else reads UTC. */
const TIME_ZONE: Record<string, string> = {
  IN: "Asia/Kolkata", US: "America/New_York", GB: "Europe/London", AE: "Asia/Dubai", SG: "Asia/Singapore",
  AU: "Australia/Sydney", CA: "America/Toronto", DE: "Europe/Berlin", FR: "Europe/Paris", NL: "Europe/Amsterdam",
};

export default async function HomePage() {
  const session = await getSession();
  if (!session?.organization) redirect("/login");
  const org = session.organization;
  const db = await getDb();
  const now = new Date();
  const profile = onboardingPriceProfile(org.building);
  const business = profile === "business";
  const showRules = business && !COMING_SOON.rules;
  const [savedPairs, alerts, activePolicy, policies, keys, data, walletCents, usage, quote] = await Promise.all([
    listSavedPairsWithAlerts(org.id, session.user.id).catch(() => []), getOrgAlerts(org.id, 3),
    showRules ? getDefaultActivePolicy(org.id) : null,
    showRules ? listPolicies(org.id) : [],
    db.select({ used: sql<boolean>`bool_or(${apiKeys.lastUsedAt} is not null)` })
      .from(apiKeys).where(and(eq(apiKeys.organizationId, org.id), isNull(apiKeys.revokedAt))),
    loadDashboard(org.id, now),
    shellWalletBalance(org.id, session.user.id).catch(() => null),
    getWorkspaceApiUsage(org.id),
    resolvePriceInput({}, org.entityCountry, profile),
  ]);
  // bool_or is null when there are no active keys and false for unused keys.
  const keyUsed = keys[0]?.used;
  const name = (session.user.name ?? session.user.email.split("@")[0] ?? "there").split(" ")[0];
  const company = hasCompanyAccess(org, session.user.isAdmin);
  const savedPolicy = activePolicy?.policy ?? policies.find((policy) => policy.status === "draft" || policy.status === "active") ?? null;
  const timeZone = TIME_ZONE[org.entityCountry ?? ""] ?? "UTC";

  // A real checklist: each step is done only when the workspace shows it.
  const steps = [
    { done: true, title: "Create your dashboard", href: "/app/settings", action: "Settings" },
    { done: Boolean(org.onboardingCompletedAt), title: "Tell us how you use Railor", href: "/welcome", action: "Answer" },
    { done: savedPairs.length > 0, title: "Save a pair you use", href: "/app/prices", action: "Save one" },
    ...(showRules ? [{ done: Boolean(activePolicy), title: "Set your company rules", href: savedPolicy ? `/app/policies/${savedPolicy.id}` : "/app/policies", action: savedPolicy ? "Finish" : "Set rules" }] : []),
    { done: Boolean(keyUsed), title: keyUsed != null ? "Make your first API request" : "Get your API key", href: "/app/developers", action: keyUsed != null ? "Try it" : "Get a key" },
  ];
  const doneCount = steps.filter((step) => step.done).length;

  const needs: NeedItem[] = [
    ...(data.pendingApprovals && !COMING_SOON.approvals ? [{ id: "approvals", title: `Approve ${data.pendingApprovals} ${data.pendingApprovals === 1 ? "payment" : "payments"}`, detail: "Waiting for a reviewer", href: "/app/approvals", action: "Review", tone: "warn" as const }] : []),
    ...data.stuckPayments.map((payment) => ({
      id: `payment-${payment.id}`, title: `${payment.amount.toLocaleString("en-US", { maximumFractionDigits: 2 })} ${payment.from} → ${payment.to}`,
      detail: `${payment.status.replace(/_/g, " ")}${providerLabel(payment.provider) ? ` · ${providerLabel(payment.provider)}` : ""}`, href: `/app/payments/${payment.id}`, action: "Open", tone: "warn" as const,
    })),
    ...(walletCents !== null && walletCents < 200 ? [{ id: "wallet", title: "Wallet is running low", detail: `$${(walletCents / 100).toFixed(2)} left for answers and API calls`, href: "/app/wallet", action: "Add funds", tone: "warn" as const }] : []),
    ...steps.filter((step) => !step.done).map((step) => ({ id: `step-${step.title}`, title: step.title, detail: "Setup", href: step.href, action: step.action, tone: "info" as const })),
  ].slice(0, 5);

  const topRoute = data.topRoute ?? (savedPairs[0] ? { from: savedPairs[0].from, to: savedPairs[0].to } : { from: "USD", to: "INR" });
  const pairs = [topRoute, ...savedPairs.map(({ from, to }) => ({ from, to })),
    ...["USD/INR", "EUR/INR", "GBP/INR", "USD/EUR", "GBP/USD", "USD/AED"].map(key => ({ from: key.slice(0, 3), to: key.slice(4) })),
  ].filter(({ from, to }, i, list) => /^[A-Z]{3}$/.test(from) && /^[A-Z]{3}$/.test(to) && from !== to &&
    list.findIndex(p => p.from === from && p.to === to) === i);
  const dateLine = new Intl.DateTimeFormat("en-GB", { weekday: "long", day: "numeric", month: "long", timeZone }).format(now);

  return (
    <MobileHome company={company} pairs={pairs} data={{ checks: data.checks, extra: data.extra, daily: data.daily, timeline: data.timeline.slice(0, 4) }}
      needs={needs} wallet={walletCents} api={usage.today + " / " + usage.limits.perDay}>
    <div className={styles.home}>
      <header className={styles.head}>
        <div>
          <p className={styles.eyebrow}>{dateLine}</p>
          <h1>{greeting(now, timeZone)}, {name}</h1>
          <p className={styles.summary}>{summaryLine({ needs: needs.length, checks: data.checks.value, topRoute: data.routes.find((share) => share.key !== "other")?.label ?? null, payments: data.payments.value })}</p>
        </div>
        <div className={styles.headActions}>
          <Link href="/app/wallet" className={styles.pill}>Wallet <small>{walletCents === null ? "—" : `$${(walletCents / 100).toFixed(2)}`}</small></Link>
          {COMING_SOON.agent ? null : <Link href="/app/agent" className={styles.pill}>Ask the agent</Link>}
          <Link href="/app/prices" prefetch={false} className={`${styles.pill} ${styles.pillDark}`}>Compare a transfer</Link>
        </div>
      </header>

      <div className={styles.grid}>
        <Overview data={data} api={{ used: usage.today, limit: usage.limits.perDay, plan: planName(usage.entitlement.plan) }} index={1} />

        <div className={`${styles.span7} ${styles.quote}`} style={{ "--i": 2 } as React.CSSProperties}>
          <DesktopQuote entityCountry={org.entityCountry} currencies={quote.currencies}
            initial={{ from: quote.from, to: quote.to, amount: quote.amount, context: quote.context }} />
        </div>

        <div className={`${styles.span5} ${styles.stack}`}>
          <NeedsYou items={needs} setup={{ done: doneCount, total: steps.length }} index={3} />
          <RateWidget key={topRoute.from + topRoute.to} from={topRoute.from} to={topRoute.to} />
          <section className={styles.card} style={{ "--i": 5 } as React.CSSProperties} aria-labelledby="home-saved">
            <header className={styles.cardHead}>
              <h2 id="home-saved">Saved routes</h2>
              <Link href="/app/saved">View all<ChevronRight size={15} aria-hidden /></Link>
            </header>
            <SavedPairsList initial={savedPairs.slice(0, 3)} compact />
          </section>
        </div>

        <section className={`${styles.card} ${styles.span4} ${styles.stretch}`} style={{ "--i": 6 } as React.CSSProperties} aria-labelledby="share-title">
          <header className={styles.cardHead}><h2 id="share-title">Where it goes</h2></header>
          <ShareDonut views={[
            { id: "routes", label: "Routes", unit: "price checks", shares: data.routes, empty: "Compare a transfer and the routes you check most are split out here." },
            { id: "providers", label: "Providers", unit: "visits and payments", shares: data.providers, empty: "Open a provider from a comparison, or pay through one, to see where your money goes." },
            { id: "currencies", label: "Payouts", unit: "payments", shares: data.currencies, empty: "Payments you make are split by the currency they arrive in." },
          ]} />
        </section>
        <div className={`${styles.span4} ${styles.stretch}`} style={{ display: "grid", minWidth: 0 }}><RecentPayments payments={data.recentPayments} index={7} /></div>
        <div className={`${styles.span4} ${styles.stretch}`} style={{ display: "grid", minWidth: 0 }}><Timeline items={data.timeline} index={8} /></div>

        <section className={`${styles.card} ${styles.span6} ${styles.stretch}`} style={{ "--i": 9 } as React.CSSProperties} aria-labelledby="changes-title">
          <header className={styles.cardHead}>
            <h2 id="changes-title">Provider changes</h2>
            <Link href="/app/changes">View all<ChevronRight size={15} aria-hidden /></Link>
          </header>
          {alerts.length ? <ActivityCards items={alerts.map(({ alert, change, providerName, providerSlug }) => ({ id: alert.id, providerName, providerSlug, summary: change.summary, detectedAt: change.detectedAt }))} /> : (
            <div className={styles.empty}>
              <strong>You’re all caught up</strong>
              <p>Changes to fees, limits or coverage land here.</p>
            </div>
          )}
        </section>
        <div className={`${styles.span6} ${styles.stretch}`} style={{ display: "grid", minWidth: 0 }}><Tools company={company} index={10} /></div>
      </div>
    </div>
    </MobileHome>
  );
}
