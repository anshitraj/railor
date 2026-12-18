import type { Viewport } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getDefaultActivePolicy, listPolicies } from "@railor/core";
import { ChevronRight } from "lucide-react";
import { getSession } from "../../lib/auth";
import { dashboardUpdates, ROTATION_MS } from "../../lib/provider-updates";
import { listSavedPairsWithAlerts } from "../../lib/rate-alerts";
import { onboardingPriceProfile } from "../../lib/onboarding";
import { loadDashboard } from "../../lib/dashboard";
import { shellWalletBalance } from "../../lib/wallet";
import { hasApprovedBusinessAccess, hasCompanyAccess } from "../../lib/workspace-profile";
import { SavedPairsList } from "../../components/app/saved-pairs-list";
import { ActivityCards } from "../../components/app/activity-cards";
import { FxTicker } from "../../components/app/fx-ticker";
import { WidgetBoard } from "../../components/app/dashboard/widget-board";
import { ShareDonut } from "../../components/app/dashboard/share-donut";
import { NeedsYou, Overview, QuickTools, RecentPayments, Timeline, Tools, providerLabel, type NeedItem } from "../../components/app/dashboard/widgets";
import styles from "../../components/app/dashboard/dashboard.module.css";
import { COMING_SOON } from "../../lib/coming-soon";

export const dynamic = "force-dynamic";

// Keep dashboard controls at native size even on wider phones.
export const viewport: Viewport = { initialScale: 1, themeColor: "#ffffff" };
export const metadata = { title: "Home" };

export default async function HomePage() {
  const session = await getSession();
  if (!session?.organization) redirect("/login");
  const org = session.organization;
  const now = new Date();
  const profile = onboardingPriceProfile(org.building);
  const business = profile === "business";
  const showRules = business && !COMING_SOON.rules;
  const [savedPairs, updates, activePolicy, policies, data, walletCents] = await Promise.all([
    listSavedPairsWithAlerts(org.id, session.user.id).catch(() => []), dashboardUpdates(now),
    showRules ? getDefaultActivePolicy(org.id) : null,
    showRules ? listPolicies(org.id) : [],
    loadDashboard(org.id, now),
    shellWalletBalance(org.id, session.user.id).catch(() => null),
  ]);
  const approvedBusiness = hasApprovedBusinessAccess(org);
  const company = hasCompanyAccess(org, session.user.isAdmin);
  const savedPolicy = activePolicy?.policy ?? policies.find((policy) => policy.status === "draft" || policy.status === "active") ?? null;

  // A real checklist: each step is done only when the workspace shows it.
  const steps = [
    { done: true, title: "Create your dashboard", href: "/app/settings", action: "Settings" },
    { done: Boolean(org.onboardingCompletedAt), title: "Tell us how you use Railor", href: "/welcome", action: "Answer" },
    { done: savedPairs.length > 0, title: "Save a pair you use", href: "/app/prices", action: "Save one" },
    ...(showRules ? [{ done: Boolean(activePolicy), title: "Set your company rules", href: savedPolicy ? `/app/policies/${savedPolicy.id}` : "/app/policies", action: savedPolicy ? "Finish" : "Set rules" }] : []),
  ];
  const doneCount = steps.filter((step) => step.done).length;

  const needs: NeedItem[] = [
    ...(data.pendingApprovals && !COMING_SOON.approvals ? [{ id: "approvals", title: `Approve ${data.pendingApprovals} ${data.pendingApprovals === 1 ? "payment" : "payments"}`, detail: "Waiting for a reviewer", href: "/app/approvals", action: "Review", tone: "warn" as const }] : []),
    ...data.stuckPayments.map((payment) => ({
      id: `payment-${payment.id}`, title: `${payment.amount.toLocaleString("en-US", { maximumFractionDigits: 2 })} ${payment.from} → ${payment.to}`,
      detail: `${payment.status.replace(/_/g, " ")}${providerLabel(payment.provider) ? ` · ${providerLabel(payment.provider)}` : ""}`, href: `/app/payments/${payment.id}`, action: "Open", tone: "warn" as const,
    })),
    ...(walletCents !== null && walletCents < 200 ? [{ id: "wallet", title: "Wallet is running low", detail: `$${(walletCents / 100).toFixed(2)} left for answers and alerts`, href: "/app/wallet", action: "Add funds", tone: "warn" as const }] : []),
    ...steps.filter((step) => !step.done).map((step) => ({ id: `step-${step.title}`, title: step.title, detail: "Setup", href: step.href, action: step.action, tone: "info" as const })),
  ].slice(0, 5);

  const scope = org.id + ":" + session.user.id;
  const refreshAt = (Math.floor(now.getTime() / ROTATION_MS) + 1) * ROTATION_MS;
  return (
    <div className={styles.home}>
      <FxTicker />
      <WidgetBoard key={scope} scope={scope} wallet={walletCents} refreshAt={refreshAt}>
        {{
          activity: <Overview data={data} savedCount={savedPairs.length} />,
          shortcuts: <QuickTools />,
          saved: (
            <section className={styles.card} aria-labelledby="home-saved">
              <header className={styles.cardHead}>
                <h2 id="home-saved">Saved routes</h2>
                <Link href="/app/saved">View all<ChevronRight size={15} aria-hidden /></Link>
              </header>
              <SavedPairsList initial={savedPairs.slice(0, 4)} compact />
            </section>
          ),
          tasks: <NeedsYou items={needs} setup={{ done: doneCount, total: steps.length }} />,
          history: <Timeline items={data.timeline} />,
          updates: (
            <section className={styles.card} aria-labelledby="changes-title">
              <header className={styles.cardHead}>
                <h2 id="changes-title">Provider changes</h2>
                <Link href="/app/changes">View all<ChevronRight size={15} aria-hidden /></Link>
              </header>
              {updates.length ? <>
                <p className={styles.sub}>Updates every 6 hours</p>
                <ActivityCards items={updates} />
              </> : <div className={styles.empty}>
                <strong>No updates yet</strong>
                <p>Changes to provider terms, fees and coverage will appear here.</p>
              </div>}
            </section>
          ),
          breakdown: (
            <section className={styles.card} aria-labelledby="share-title">
              <header className={styles.cardHead}><h2 id="share-title">Activity breakdown</h2><span className={styles.sub}>Last 7 days</span></header>
              <ShareDonut views={[
                { id: "routes", label: "Routes", unit: "price checks", shares: data.routes, empty: "Compare a transfer to see your most checked routes." },
                { id: "providers", label: "Providers", unit: "visits and payments", shares: data.providers, empty: "Open a provider from a comparison to see it here." },
                { id: "currencies", label: "Payouts", unit: "payments", shares: data.currencies, empty: "See payments by the currency they arrive in." },
              ]} />
            </section>
          ),
          payments: <RecentPayments payments={data.recentPayments} />,
          tools: <Tools company={company} approvedBusiness={approvedBusiness} />,
        }}
      </WidgetBoard>
    </div>
  );
}
