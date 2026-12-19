import Link from "next/link";
import { Building2, BriefcaseBusiness, Check, ChevronDown, Code2, Compass, UserRound, Wallet } from "lucide-react";
import { channelConfigured } from "../../lib/messaging";
import { availableMethods } from "../../lib/billing/config";
import { WALLET_USAGE_PRICE_CENTS } from "../../lib/wallet";
import { agentPrice } from "../../lib/agent-pricing";
import { API_TIERS, apiTierFor, PLAN_LIMITS, PLAN_PRICES, planName, type PaidPlan, type Plan } from "../../lib/plans";
import styles from "./plan-cards.module.css";

const n = (value: number) => value.toLocaleString("en-US");
const walletPrice = (action: "whatsapp_alert" | "daily_update") => `$${((WALLET_USAGE_PRICE_CENTS[action] ?? 0) / 100).toFixed(2)}`;

export type TierId = Plan | "enterprise" | "developer";
const subscriptions = [
  { id: "free", icon: Compass, audience: "For occasional transfers" },
  { id: "plus", icon: UserRound, audience: "For regular transfers" },
  { id: "business", icon: BriefcaseBusiness, audience: "For finance teams" },
] as const;

function Features({ items }: { items: string[] }) {
  return <ul className={styles.features}>{items.map(item => (
    <li key={item}><Check size={16} aria-hidden />{item}</li>
  ))}</ul>;
}

export function PlanCards({ current, action, forSale = [] }: {
  current?: Plan;
  action: (tier: TierId) => React.ReactNode;
  forSale?: PaidPlan[];
}) {
  const topUp = availableMethods("top_up");
  const comparison = [
    ["Email alerts", "Weekly", "Daily, weekly or smart", "Daily, weekly or smart"],
    ["Comparison exports", "—", "Included", "Included"],
    ["Provider accounts", "—", "Included", "Included"],
    ["Shared team routes", "—", "—", "Included"],
    ["Payment audit and payroll pricing", "—", "—", "Verified companies"],
    ["API speed", ...subscriptions.map(({ id }) => { const tier = API_TIERS[apiTierFor(id)]; return `${n(tier.perMinute)} / min · ${n(tier.perDay)} / day`; })],
    ["Google-verified prices in the API", "—", "—", "Included"],
  ];
  return (
    <div className={styles.wrap}>
      <div className={styles.grid}>
        {subscriptions.map(({ id, icon: Icon, audience }) => {
          const limits = PLAN_LIMITS[id];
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
              <p className={styles.price}>${id === "free" ? 0 : PLAN_PRICES[id].monthlyUsd}{id !== "free" && <small>/ month</small>}</p>
              <p className={styles.who}>{audience}</p>
              <div className={styles.action}>{active ? <span>Your plan</span> : action(id)}</div>
              <Features items={[
                ...(id === "business" ? ["Publish comparison widgets", "Benchmark transfer pricing by API and CSV"] : []),
                limits.rateAlerts === 1 ? "1 rate alert" : `${limits.rateAlerts} rate alerts`,
                `${limits.savedPairs} saved transfers`,
                `${limits.savedCorridors} saved routes`,
                limits.monitors === 1 ? "1 route monitor" : `${limits.monitors} route monitors`,
                `API: ${n(API_TIERS[apiTierFor(id)].perMinute)} / min, ${n(API_TIERS[apiTierFor(id)].perDay)} / day`,
              ]} />
              {id === "business" && <Link href="/app/intelligence" className="mt-3 inline-flex text-sm font-semibold text-[var(--color-orange-deep)]">Try pricing intelligence →</Link>}
            </section>
          );
        })}
        <section className={styles.card} data-plan="usage">
          <div className={styles.top}><Code2 size={26} aria-hidden /></div>
          <h2>Free API</h2>
          <p className={styles.price}>$0<small>/ forever</small></p>
          <p className={styles.who}>For apps, scripts and AI agents</p>
          <div className={styles.action}>{action("developer")}</div>
          <Features items={[
            "Every provider in one call",
            `No key: ${API_TIERS.anonymous.perMinute} / min, ${n(API_TIERS.anonymous.perDay)} / day`,
            `Free key: ${API_TIERS.free.perMinute} / min, ${n(API_TIERS.free.perDay)} / day`,
            `Business: ${API_TIERS.business.perMinute} / min, ${n(API_TIERS.business.perDay)} / day`,
            "MCP for ChatGPT, Claude and agents",
          ]} />
        </section>
      </div>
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
        <div><h2>Custom Enterprise</h2><p>{n(API_TIERS.enterprise.perMinute)}+ API requests a minute, pricing feeds, invoicing and a dedicated contact.</p></div>
        {action("enterprise")}
      </section>
      <details className={styles.usage}>
        <summary><Wallet size={18} aria-hidden />Pay per use with your wallet <ChevronDown size={16} aria-hidden /></summary>
        <p>Metabolic answers from {agentPrice("metabolic")} · Daily email updates {walletPrice("daily_update")} each. Failed answers are free.</p>
        <p>On paid plans, WhatsApp alerts cost {walletPrice("whatsapp_alert")} each{channelConfigured("whatsapp") ? "." : " (coming soon)."} {channelConfigured("telegram") && "Telegram alerts are free."}</p>
        {topUp.card || topUp.usdc ? <Link href="/app/wallet">Open wallet →</Link> : <p>Wallet top-ups are coming soon.</p>}
      </details>
      <p className={styles.fine}>Prices in USD before local taxes. Your funds stay with your chosen transfer provider. <Link href="/legal/terms">Terms</Link></p>
    </div>
  );
}
