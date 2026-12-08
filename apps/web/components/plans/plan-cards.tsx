import Link from "next/link";
import { Check, Gauge, Sparkles } from "lucide-react";
import { CHANNELS, CHANNEL_NAME, channelConfigured } from "../../lib/messaging";
import { availableMethods } from "../../lib/billing/config";
import { COMPARISON_PRICE_USD, FREE_LOOKUPS_PER_DAY, FREE_PROVIDER_CHECKS_PER_DAY, PLAN_LIMITS, PLAN_PRICES, type PaidPlan, type Plan } from "../../lib/plans";
import styles from "./plan-cards.module.css";

const n = (value: number) => value.toLocaleString("en-US");

type Tier = { id: Plan | "enterprise"; name: string; price: string; per?: string; who: string; features: string[]; popular?: boolean };

function tiers(): Tier[] {
  const plan = (id: PaidPlan) => ({ id, name: PLAN_PRICES[id].name, price: `$${PLAN_PRICES[id].monthlyUsd}`, per: "/ month" });
  const { free, plus, pro, business, scale } = PLAN_LIMITS;
  // Listed only once the chat app can really be sent to.
  const chats = CHANNELS.filter(channelConfigured).map((channel) => CHANNEL_NAME[channel]).join(" and ");
  return [
    { id: "free", name: "Free", price: "$0", who: "Check any price, any time.", features: [
      "Unlimited price checks", `${n(free.savedPairs)} saved transfers`, `${free.rateAlerts} rate alert: a weekly update by email`, `${free.savedCorridors} saved routes · ${free.monitors} monitor`, `${n(free.apiRequests)} API requests a month`,
    ] },
    { ...plan("plus"), who: "For people who send money often.", features: [
      "Everything in Free", `${plus.rateAlerts} rate alerts: weekly or smart updates by email`, ...(chats ? [`Rate-target alerts on ${chats}`] : []), `${n(plus.savedPairs)} saved transfers`, `Email when a watched route changes (${plus.monitors} monitors)`, `${n(plus.apiRequests)} API requests a month`,
    ] },
    { ...plan("pro"), popular: true, who: "For freelancers and small teams paid from abroad.", features: [
      "Everything in Plus", `${pro.rateAlerts} rate alerts: daily, weekly or smart updates by email`, `${n(pro.savedPairs)} saved transfers · ${pro.savedCorridors} routes · ${pro.monitors} monitors`, "Connect your own provider accounts for your exact quotes", `${n(pro.apiRequests)} API and MCP requests a month`,
    ] },
    { ...plan("business"), who: "For finance teams and products built on Railor.", features: [
      "Everything in Pro", `${business.rateAlerts} rate alerts by email`, `${n(business.savedPairs)} saved transfers · ${business.savedCorridors} routes · ${business.monitors} monitors`, `${n(business.apiRequests)} API and MCP requests a month`, "Your team shares saved transfers and routes",
    ] },
    { ...plan("scale"), who: "For products that call Railor all day.", features: [
      "Everything in Business", `${n(scale.apiRequests)} API and MCP requests a month`, `${scale.rateAlerts} rate alerts by email`, `${n(scale.savedPairs)} saved transfers · ${scale.savedCorridors} routes · ${scale.monitors} monitors`,
    ] },
    { id: "enterprise", name: "Enterprise", price: "Custom", who: "For platforms, banks and high volume.", features: [
      "Volume beyond Scale", "Pricing data feeds and exports", "Uptime commitment and invoicing", "A named contact",
    ] },
  ];
}

/**
 * The plans, side by side. Checking a price is free on every plan, so the free
 * tier leads with that; paid plans add what you keep and what Railor watches.
 * `action` renders each card's button (checkout in the app, sign-up in public).
 */
export function PlanCards({ current, action, forSale = [] }: {
  current?: Plan;
  action: (tier: Plan | "enterprise") => React.ReactNode;
  /** Paid plans that can be bought right now; the others are marked coming soon. */
  forSale?: PaidPlan[];
}) {
  return (
    <div className={styles.wrap}>
      <p className={styles.free}><Sparkles size={15} aria-hidden />Checking what arrives is free on every plan, signed in or not. Plans add alerts, saved transfers, monitoring and API volume.</p>
      <ul className={styles.grid}>
        {tiers().map((tier) => {
          const active = current === tier.id || (current === "founding" && tier.id === "business");
          return (
            <li key={tier.id} className={styles.card} data-popular={tier.popular || undefined} data-current={active || undefined}>
              <header>
                <div className={styles.nameRow}>
                  <h2>{tier.name}</h2>
                  <div className={styles.badges}>
                    {active ? <span className={styles.badge}>Your plan</span> : tier.popular ? <span className={styles.badge} data-tone="accent">Most popular</span> : null}
                    {tier.id !== "free" && !active && !forSale.includes(tier.id as PaidPlan) ? <span className={styles.soon}>Coming soon</span> : null}
                  </div>
                </div>
                <p className={styles.price}>{tier.price}{tier.per ? <small>{tier.per}</small> : null}</p>
                <p className={styles.who}>{tier.who}</p>
              </header>
              <ul className={styles.features}>
                {tier.features.map((feature) => <li key={feature}><Check size={14} aria-hidden />{feature}</li>)}
              </ul>
              <div className={styles.action}>{active ? <span className={styles.currentNote}>You’re on this plan</span> : action(tier.id)}</div>
            </li>
          );
        })}
      </ul>
      <section className={styles.usage} aria-labelledby="usage-title">
        <Gauge size={18} aria-hidden />
        <div>
          <h2 id="usage-title">Pay per use: ${COMPARISON_PRICE_USD} a comparison {availableMethods("top_up").card || availableMethods("top_up").usdc ? null : <span className={styles.soon}>Adding money: coming soon</span>}</h2>
          <p>One comparison of every provider is one request. After your plan’s requests, it comes from your wallet, signup credit included. No price, no charge. Free too: one provider’s price ({FREE_PROVIDER_CHECKS_PER_DAY} a day) and provider lookups ({n(FREE_LOOKUPS_PER_DAY)} a day).</p>
        </div>
      </section>
      <p className={styles.fine}>Prices in US dollars, before any local tax. Railor gives research and comparisons; your money always stays with the provider you choose. <Link href="/legal/terms">Terms</Link></p>
    </div>
  );
}
