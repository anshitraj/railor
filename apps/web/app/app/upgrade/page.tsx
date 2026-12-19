import Link from "next/link";
import { redirect } from "next/navigation";
import { CircleCheck, CircleDollarSign, CreditCard, Wallet } from "lucide-react";
import { offerFor } from "@railor/database/catalog";
import { billingRegion } from "../../../lib/billing/region";
import { currentBillingSubscription, getDb } from "@railor/database";
import { getSession } from "../../../lib/auth";
import { getEntitlement } from "../../../lib/entitlements";
import { availableMethods } from "../../../lib/billing/config";
import { billingErrorText } from "../../../lib/billing/errors";
import { PLAN_PRICES, planName, type PaidPlan, PAID_PLANS } from "../../../lib/plans";
import { PlanCards } from "../../../components/plans/plan-cards";
import styles from "../../../components/plans/billing.module.css";

export const dynamic = "force-dynamic";
export const metadata = { title: "Plans" };

const day = (date: Date) => date.toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });

const DONE: Record<string, string> = {
  changed: "Plan changed. The difference is charged or credited on your card today.",
  cancelled: "Renewal is off. You keep your plan until the end of the period you paid for.",
  resumed: "Renewal is back on.",
};

export default async function UpgradePage({ searchParams }: { searchParams: Promise<{ billing?: string; billing_error?: string; code?: string }> }) {
  const session = await getSession();
  if (!session?.organization) redirect("/login");
  const params = await searchParams;
  const db = await getDb();
  const [region, entitlement, subscription] = await Promise.all([
    billingRegion(), getEntitlement(session.organization.id, db), currentBillingSubscription(db, session.organization.id),
  ]);
  const renewing = subscription?.status === "active" ? subscription : null;
  const canBuy = session.user.email !== "demo@railor.dev" && (session.role === "owner" || session.role === "admin");
  const error = billingErrorText(params.billing_error);
  const done = entitlement.trial && params.billing === "cancelled" && subscription?.cancelAtPeriodEnd
    ? "Trial renewal is off."
    : params.billing && Object.hasOwn(DONE, params.billing) ? DONE[params.billing] : null;
  // A code that was refused comes back so it can be corrected rather than retyped.
  const returnedCode = /^[A-Z0-9_-]{3,16}$/.test(params.code ?? "") ? params.code! : "";

  const payButtons = (tier: PaidPlan) => {
    const { currency } = offerFor(tier, region);
    const methods = availableMethods("plan", tier, currency);
    if (entitlement.trial) return <span>Manage your trial above before changing plans.</span>;
    if (renewing && renewing.currency !== currency) return <Link href="/contact?topic=billing">Contact us to switch currencies</Link>;
    if (renewing) {
      // One card subscription per workspace: other plans are a switch, not a second subscription.
      return methods.card
        ? <form action="/api/billing/checkout" method="post"><input type="hidden" name="purpose" value="plan" /><input type="hidden" name="plan" value={tier} /><input type="hidden" name="currency" value={currency} /><button type="submit" name="method" value="card">Switch to {planName(tier)}</button><span className="muted">Prorated on your card today</span></form>
        : <span className="muted">Card payments are paused. Write to us to switch plans.</span>;
    }
    const cardName = methods.cardProvider === "creem" ? "card" : "Dodo Payments";
    return (
      <form action="/api/billing/checkout" method="post" className={styles.payForm}>
        <input type="hidden" name="purpose" value="plan" />
        <input type="hidden" name="plan" value={tier} /><input type="hidden" name="currency" value={currency} />
        {methods.card
          ? <button type="submit" name="method" value="card" aria-label={`Pay for ${planName(tier)} with ${cardName}`}><CreditCard size={15} aria-hidden />Pay with {cardName}{methods.cardTest ? <small className={styles.test}>Test</small> : null}</button>
          : <button type="button" disabled><CreditCard size={15} aria-hidden />{cardName}<small className={styles.test}>Coming soon</small></button>}
        {methods.usdc ? <button type="submit" name="method" value="usdc" data-quiet={methods.card || undefined} aria-label={`Pay $${PLAN_PRICES[tier].monthlyUsd} for ${planName(tier)} in USDC`}><CircleDollarSign size={15} aria-hidden />USDC{methods.usdcTest ? <small className={styles.test}>Test</small> : null}</button> : null}
        <button type="button" disabled data-quiet><Wallet size={15} aria-hidden />Railor Pay<small className={styles.test}>Coming soon</small></button>
        <span className="muted">{[methods.card ? "Pay today, renew monthly" : null, methods.usdc ? "USDC pays one month" : null].filter(Boolean).join(" · ")}</span>
        {currency === "USD" && <details className={styles.codeField} open={Boolean(returnedCode) || undefined}>
          <summary>Have a discount code?</summary>
          <label><span className="sr-only">Discount code for {planName(tier)}</span><input name="code" defaultValue={returnedCode} placeholder="Code" maxLength={16} autoComplete="off" autoCapitalize="characters" spellCheck={false} /></label>
        </details>}
      </form>
    );
  };

  return <div className="max-w-[1200px] space-y-6">
    <header className="flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 className="text-4xl font-bold tracking-tight sm:text-5xl">Choose your plan</h1>
        <p className="mt-2 text-[var(--color-muted)]">Price comparisons and basic Metabolic queries are free on every plan.</p>
      </div>
      <div className="flex items-center gap-3 text-sm">
        <span>{planName(entitlement.plan)} {entitlement.trial ? "trial" : "plan"}</span>
        <Link className="inline-flex items-center gap-2 rounded-full border border-[var(--color-line)] px-4 py-2" href="/app/wallet"><Wallet size={16} />Wallet</Link>
      </div>
    </header>
    {error ? <p role="alert" className={styles.notice} data-tone="bad">{error}</p> : null}
    {done ? <p role="status" className={styles.notice} data-tone="ok"><CircleCheck size={16} aria-hidden />{done}</p> : null}
    {subscription ? (
      <section className={styles.panel} aria-labelledby="billing-title">
        <div>
          <h2 id="billing-title">{planName(subscription.plan)} {entitlement.trial ? "trial · card on file" : "plan, paid by card"}{subscription.testMode ? <small className={styles.test}>Test</small> : null}</h2>
          <p>
            {entitlement.trial && subscription.trialEndsAt
              ? `Trial ends ${subscription.trialEndsAt.toUTCString()}. ${subscription.cancelAtPeriodEnd ? "Renewal is off. You won’t be charged." : "Cancel before then to avoid the first monthly payment."}`
              : subscription.status === "active"
              ? subscription.cancelAtPeriodEnd
                ? `Renewal is off. Your plan ends on ${subscription.currentPeriodEnd ? day(subscription.currentPeriodEnd) : "the last day you paid for"}.`
                : `Renews on ${subscription.currentPeriodEnd ? day(subscription.currentPeriodEnd) : "the same day next month"}. Cancel any time; you keep what you paid for.`
              : `The last renewal payment didn’t go through, so ${subscription.provider === "dodo" ? "Dodo Payments" : "Creem"} will try again.${entitlement.validUntil ? ` Your plan stays on until ${day(entitlement.validUntil)}.` : ""}`}
          </p>
        </div>
        {canBuy && subscription.status === "active" ? (
          <form action="/api/billing/subscription" method="post">
            <input type="hidden" name="action" value={subscription.cancelAtPeriodEnd ? "resume" : "cancel"} />
            <button type="submit" className={styles.panelButton}>{subscription.cancelAtPeriodEnd ? "Turn renewal back on" : entitlement.trial ? "Cancel trial renewal" : "Cancel renewal"}</button>
          </form>
        ) : null}
      </section>
    ) : null}
    <PlanCards region={region} current={entitlement.plan} forSale={PAID_PLANS.filter((tier) => { const methods = availableMethods("plan", tier, offerFor(tier, region).currency); return methods.card || methods.usdc; })} action={(tier) => {
      if (tier === "free") return <span className="muted">Always free</span>;
      if (tier === "founding") return null;
      if (tier === "developer") return <Link href="/app/developers">Open Developers</Link>;
      if (tier === "enterprise") return <Link href="/contact?topic=enterprise">Contact sales ↗</Link>;
      if (entitlement.plan === "founding") return <span className="muted">Included in your Founding plan</span>;
      if (!canBuy) return <span className="muted">Ask a workspace owner or admin to upgrade.</span>;
      return (
        <details open={Boolean(returnedCode) || undefined}>
          <summary>{renewing ? "Review" : "Choose"} {planName(tier)}</summary>
          {payButtons(tier)}
        </details>
      );
    }} />
    <p className="text-sm text-[var(--color-muted)]">
      {(() => {
        const plusMethods = availableMethods("plan", "plus", region);
        if (!plusMethods.card) return "Paid plan checkouts are coming soon, and so is Railor Pay.";
        return plusMethods.cardProvider === "dodo"
          ? "Card and UPI payments are handled by Dodo Payments, which adds any tax at checkout."
          : "Card payments are handled by Creem, which adds any tax at checkout.";
      })()} <Link href="/legal/refunds" className="underline">Refund policy</Link>.
      {entitlement.validUntil && entitlement.plan !== "free" && !subscription ? <> Your {planName(entitlement.plan)} plan runs until {day(entitlement.validUntil)}.</> : null}
    </p>
  </div>;
}
