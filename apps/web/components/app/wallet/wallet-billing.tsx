import Link from "next/link";
import { ArrowRight, CreditCard } from "lucide-react";
import type { BillingSubscription } from "@railor/database";
import { planName, type Plan } from "../../../lib/plans";
import styles from "./wallet.module.css";

type Subscription = Pick<BillingSubscription, "plan" | "status" | "currentPeriodEnd" | "cancelAtPeriodEnd" | "testMode">;
type Props = { plan: Plan; validUntil: Date | null; subscription: Subscription | null; canManage: boolean };
const date = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });

export function billingStatus(plan: Plan, until: Date | null, subscription: Subscription | null) {
  if (subscription) {
    const end = subscription.currentPeriodEnd;
    if (subscription.status === "paused") return "Subscription paused";
    if (subscription.status !== "active") return "Payment needs attention";
    if (subscription.cancelAtPeriodEnd) return end ? "Renewal off · Ends " + date.format(end) : "Renewal off";
    return end ? "Renews " + date.format(end) : "Automatic renewal on";
  }
  if (plan === "free") return "No subscription charge";
  return until ? "Access until " + date.format(until) : "No scheduled renewal";
}

export function WalletBilling({ plan, validUntil, subscription, canManage }: Props) {
  const action = !canManage ? "View plans" : plan === "free" && !subscription ? "Compare plans" : "Manage plan";
  return <section id="billing" className={`${styles.card} ${styles.billing}`} aria-labelledby="billing-heading">
    <div className={styles.titleRow}>
      <span className={styles.cardIcon}><CreditCard size={18} aria-hidden /></span>
      <div>
        <h2 id="billing-heading">Payments &amp; billing</h2>
        <p>{canManage ? "Workspace subscription" : "Only owners and admins can change the plan."}</p>
      </div>
    </div>
    <dl>
      <div><dt>Current plan</dt><dd>{planName(plan)}</dd></div>
      <div>
        <dt>{subscription ? (subscription.plan !== plan ? planName(subscription.plan) + " · " : "") + "Card subscription" : "Billing status"}{subscription?.testMode && " · Test"}</dt>
        <dd>{billingStatus(plan, validUntil, subscription)}</dd>
      </div>
    </dl>
    <Link href="/app/upgrade" prefetch={false}>{action}<ArrowRight size={15} aria-hidden /></Link>
  </section>;
}
