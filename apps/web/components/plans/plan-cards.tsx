import Link from "next/link";
import { offerFor, STARTER_CREDITS, type PlanCurrency } from "@railor/database/catalog";
import { Building2, BriefcaseBusiness, Check, ChevronDown, Code2, Compass, UserRound, Wallet } from "lucide-react";
import { channelConfigured } from "../../lib/messaging";
import { availableMethods } from "../../lib/billing/config";
import { WALLET_USAGE_PRICE_CENTS } from "../../lib/wallet";
import { agentPrice } from "../../lib/agent-pricing";
import { API_TIERS, apiTierFor, monthlyLimits, PLAN_LIMITS, planName, type PaidPlan, type Plan } from "../../lib/plans";
import styles from "./plan-cards.module.css";

const n = (value: number) => value.toLocaleString("en-US");
const walletPrice = (action: "whatsapp_alert" | "daily_update") => `$${((WALLET_USAGE_PRICE_CENTS[action] ?? 0) / 100).toFixed(2)}`;

export type TierId = Plan | "enterprise" | "developer";
const subscriptions = [
  { id: "free", icon: Compass, audience: "For occasional transfers" },
  { id: "plus", icon: UserRound, audience: "For regular transfers" },
  { id: "freelancer", icon: BriefcaseBusiness, audience: "For client payments" },
  { id: "business", icon: Building2, audience: "For finance teams" },
] as const;

function Features({ items }: { items: string[] }) {
  return <ul className={styles.features}>{items.map(item => (
    <li key={item}><Check size={16} aria-hidden />{item}</li>
  ))}</ul>;
}

export function PlanCards({ current, action, forSale = [], region = "USD" }: {
  region?: PlanCurrency;
  current?: Plan;
  action: (tier: TierId) => React.ReactNode;
  forSale?: PaidPlan[];
}) {
  const topUp = availableMethods("top_up");
  const comparison = [
    ["Monthly API requests", ...subscriptions.map(({ id }) => n(monthlyLimits(id).api!))],
    ["Document scans per month", "—", "—", "10", "50"],
    ["Email alerts", "Weekly", "Daily, weekly or smart", "Daily, weekly or smart", "Daily, weekly or smart"],
    ["Comparison exports", "—", "Included", "Included", "Included"],
    ["Provider accounts", "—", "Included", "Included", "Included"],
    ["Shared team routes", "—", "—", "—", "Included"],
    ["Payment audit and payroll pricing", "—", "—", "—", "Verified companies"],
    ["API speed", ...subscriptions.map(({ id }) => { const tier = API_TIERS[apiTierFor(id)]; return `${n(tier.perMinute)} / min · ${n(tier.perDay)} / day`; })],
    ["Google-verified prices in the API", "—", "—", "—", "Included"],
  ];
  return (
    <div className={styles.wrap}>
      <div className={styles.grid}>
        {subscriptions.map(({ id, icon: Icon, audience }) => {
          const limits = PLAN_LIMITS[id];
          const offer = id === "free" ? null : offerFor(id, region);
          const price = offer ? (offer.currency === "INR" ? "₹" : "$") + offer.amount / 100 : region === "INR" ? "₹0" : "$0";
          const active = current === id;
          const soon = id !== "free" && !active && !forSale.includes(id);
          return (
            <section key={id} className={styles.card} data-plan={id}>
              <div className={styles.top}>
                <Icon size={25} strokeWidth={1.65} aria-hidden />
                {active && <span><Check size={14} aria-hidden />Current plan</span>}
                {soon && <small>Coming soon</small>}
              </div>
              <h2>{planName(id)}</h2>
              <div>
                {offer && "reference" in offer && process.env.BILLING_REFERENCE_PRICES_VERIFIED === "enabled" &&
                  <p className={styles.discount}><s>{offer.reference}</s> <strong>{offer.discount}% off</strong></p>}
                <p className={styles.price}>{price}{offer && <small>/ month</small>}</p>
                {offer && id !== "free" && offerFor(id, "INR").currency === "INR" && (
                  <p className="mt-1 text-sm text-[var(--color-muted)] md:hidden">{region === "INR"
                    ? `Outside India · US$${offerFor(id, "USD").amount / 100}/month`
                    : `India · ₹${offerFor(id, "INR").amount / 100}/month`}</p>
                )}
              </div>
              <p className={styles.who}>{audience}</p>
              <div className={styles.action}>{active ? <span>Your plan</span> : action(id)}</div>
              <div><Features items={[
                offer ? `${offer.credits} credits per paid month` : `${STARTER_CREDITS} signup credits, once`,
                "Free basic Metabolic queries",
                ...(id === "freelancer" ? ["10 document scans per month", "Invoice investigations and monthly settlement CSV"] : []),
                ...(id === "business" ? ["5 seats and 50 document scans per month", "4 payroll batches of up to 50 payouts", "1 comparison widget and CSV reports"] : []),
                limits.rateAlerts === 1 ? "1 rate alert" : `${limits.rateAlerts} rate alerts`,
                `${limits.savedPairs} saved routes`,
                `${limits.savedCorridors} saved corridor searches`,
                limits.monitors === 1 ? "1 route monitor" : `${limits.monitors} route monitors`,
                `API: ${n(API_TIERS[apiTierFor(id)].perMinute)} / min, ${n(monthlyLimits(id).api!)} / month`,
              ]} />
              {id === "business" && <Link href="/app/intelligence" className="mt-3 inline-flex text-sm font-semibold text-[var(--color-orange-deep)]">Try pricing intelligence →</Link>}</div>
            </section>
          );
        })}
      </div>
      <section className={styles.api}>
        <Code2 size={22} aria-hidden />
        <div><h2>Free API</h2><p>Compare providers in one call. Use a key for up to {n(API_TIERS.free.perMinute)} requests a minute, or connect via MCP.</p></div>
        {action("developer")}
      </section>
      <details className={styles.compare}>
        <summary>Compare all features <ChevronDown size={17} aria-hidden /></summary>
        <div tabIndex={0} role="region" aria-label="Subscription features">
          <table>
            <thead><tr><th>Features</th>{subscriptions.map(({id}) => <th key={id}>{planName(id)}</th>)}</tr></thead>
            <tbody>{comparison.map(([name, ...values]) => <tr key={name}><th scope="row">{name}</th>{values.map((value, index) => <td key={index}>{value}</td>)}</tr>)}</tbody>
          </table>
        </div>
      </details>
      <section className={styles.enterprise}>
        <svg aria-hidden viewBox="0 0 600 150" preserveAspectRatio="none">
          {Array.from({length: 24}, (_, i) => <path key={i} d={`M0 ${155+i*3} C220 ${155-i*6} 260 ${-55+i*10} 610 ${i*4-10}`} />)}
        </svg>
        <Building2 aria-hidden size={32} strokeWidth={1.5}/>
        <div><h2>Enterprise</h2><p>{n(API_TIERS.enterprise.perMinute)}+ API requests a minute, pricing feeds, invoicing and a dedicated contact.</p></div>
        {action("enterprise")}
      </section>
      <details className={styles.usage}>
        <summary><Wallet size={18} aria-hidden />Pay per use with your wallet <ChevronDown size={16} aria-hidden /></summary>
        <p>Basic Metabolic queries are free. Research answers start at {agentPrice("metabolic")} · Daily email updates {walletPrice("daily_update")} each. Failed answers are free.</p>
        <p>On paid plans, WhatsApp alerts cost {walletPrice("whatsapp_alert")} each{channelConfigured("whatsapp") ? "." : " (coming soon)."} {channelConfigured("telegram") && "Telegram alerts are free."}</p>
        {topUp.card || topUp.usdc ? <Link href="/app/wallet">Open wallet →</Link> : <p>Wallet top-ups are coming soon.</p>}
      </details>
      <p className={styles.fine}>Prices exclude applicable taxes. One credit equals US$0.01. Monthly credits are used first and expire at the end of each billing period. Top-ups carry over. Your funds stay with your chosen transfer provider. <Link href="/legal/terms">Terms</Link></p>
    </div>
  );
}
