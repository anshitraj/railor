import Link from "next/link";
import { Check, Sparkles, Wallet } from "lucide-react";
import { channelConfigured } from "../../lib/messaging";
import { availableMethods } from "../../lib/billing/config";
import { WALLET_USAGE_PRICE_CENTS } from "../../lib/wallet";
import { agentPrice } from "../../lib/agent-pricing";
import { COMPARISON_LIST_PRICE_USD, COMPARISON_PRICE_USD, FREE_LOOKUPS_PER_DAY, FREE_PROVIDER_CHECKS_PER_DAY, PLAN_LIMITS, PLAN_PRICES, percentOff, type PaidPlan, type Plan } from "../../lib/plans";
import styles from "./plan-cards.module.css";

const n = (value: number) => value.toLocaleString("en-US");
const walletPrice = (action: "whatsapp_alert" | "daily_update") => `$${((WALLET_USAGE_PRICE_CENTS[action] ?? 0) / 100).toFixed(2)}`;

export type TierId = Plan | "enterprise" | "developer";
type Tier = { id: TierId; name: string; price: string; listPrice?: string; off?: number; per?: string; who: string; features: string[]; highlight?: boolean };
type Group = { id: string; title: string; tiers: Tier[] };

function groups(): Group[] {
  const paid = (id: PaidPlan) => {
    const { name, monthlyUsd, listUsd } = PLAN_PRICES[id];
    return { id, name, price: `$${monthlyUsd}`, per: "/ month", ...(listUsd ? { listPrice: `$${listUsd}`, off: percentOff(listUsd, monthlyUsd) } : {}) };
  };
  const { free, plus, business } = PLAN_LIMITS;
  // A chat app is promised only once it can really be sent to.
  const telegram = channelConfigured("telegram");
  const whatsapp = `WhatsApp rate alerts, ${walletPrice("whatsapp_alert")} each from your wallet${channelConfigured("whatsapp") ? "" : " (coming soon)"}`;
  return [
    { id: "personal", title: "Personal", tiers: [
      { id: "free", name: "Free", price: "$0", who: "Check any price, any time.", features: [
        "Unlimited price checks", `${n(free.savedPairs)} saved transfers`, `${free.rateAlerts} rate alert: a weekly update by email`, `${free.savedCorridors} saved routes · ${free.monitors} monitor`, `${n(free.apiRequests)} API requests a month`,
      ] },
      { ...paid("plus"), highlight: true, who: "Every personal benefit in one plan.", features: [
        "Provider directory: fees, KYC guides and sources",
        `${plus.rateAlerts} rate alerts: daily, weekly or smart`,
        ...(telegram ? ["Telegram rate alerts, free"] : []),
        whatsapp,
        `${n(plus.savedPairs)} saved transfers · ${plus.savedCorridors} routes · ${plus.monitors} monitors`,
        "Comparison exports",
        "Your own provider accounts for exact quotes",
        `${n(plus.apiRequests)} API requests a month`,
      ] },
    ] },
    { id: "business", title: "Business", tiers: [
      { ...paid("business"), highlight: true, who: "For finance teams and products built on Railor.", features: [
        "Everything in Personal",
        `${business.rateAlerts} rate alerts`,
        `${n(business.savedPairs)} saved transfers · ${business.savedCorridors} routes · ${business.monitors} monitors`,
        "Your team shares saved transfers and routes",
        "Payment audit, payroll pricing and rules (verified companies)",
        `${n(business.apiRequests)} API and MCP requests a month`,
      ] },
      { id: "enterprise", name: "Enterprise", price: "Contact us", who: "For platforms, banks and high volume.", features: [
        "Volume beyond Business", "Pricing data feeds and exports", "Uptime commitment and invoicing", "A named contact",
      ] },
    ] },
    { id: "developers", title: "Developers", tiers: [
      { id: "developer", name: "Pay per use", price: `$${COMPARISON_PRICE_USD}`, listPrice: `$${COMPARISON_LIST_PRICE_USD}`, off: percentOff(COMPARISON_LIST_PRICE_USD, COMPARISON_PRICE_USD), per: "/ comparison", who: "No subscription. One comparison of every provider is one call.", features: [
        `First ${n(free.apiRequests)} comparisons every month free`,
        `One provider’s price free, ${FREE_PROVIDER_CHECKS_PER_DAY} a day`,
        `Provider lookups free, ${n(FREE_LOOKUPS_PER_DAY)} a day`,
        "No price found, no charge",
        "REST API and MCP",
      ] },
    ] },
  ];
}

/**
 * The plans, grouped by who they are for. Checking a price is free for
 * everyone, so the free tier leads with that; paid plans add what you keep and
 * what Railor watches. `action` renders each card's button (checkout in the
 * app, sign-up in public).
 */
export function PlanCards({ current, action, forSale = [] }: {
  current?: Plan;
  action: (tier: TierId) => React.ReactNode;
  /** Paid plans that can be bought right now; the others are marked coming soon. */
  forSale?: PaidPlan[];
}) {
  const topUp = availableMethods("top_up");
  return (
    <div className={styles.wrap}>
      <p className={styles.free}><Sparkles size={15} aria-hidden />Checking what arrives is free for everyone, signed in or not. Plans add alerts, saved transfers, monitoring and API volume.</p>
      {groups().map((group) => (
        <section key={group.id} className={styles.group} aria-labelledby={`plans-${group.id}`}>
          <h2 id={`plans-${group.id}`} className={styles.groupTitle}>{group.title}</h2>
          <ul className={styles.grid} data-single={group.tiers.length === 1 || undefined}>
            {group.tiers.map((tier) => {
              const active = current === tier.id || (current === "founding" && tier.id === "business");
              const soon = !active && (tier.id === "plus" || tier.id === "business") && !forSale.includes(tier.id);
              return (
                <li key={tier.id} className={styles.card} data-highlight={tier.highlight || undefined} data-current={active || undefined}>
                  <header>
                    <div className={styles.nameRow}>
                      <h3>{tier.name}</h3>
                      <div className={styles.badges}>
                        {active ? <span className={styles.badge}>Your plan</span> : null}
                        {soon ? <span className={styles.soon}>Coming soon</span> : null}
                      </div>
                    </div>
                    {tier.listPrice ? (
                      <p className={styles.was}><s><span className="sr-only">Regular price </span>{tier.listPrice}</s><span className={styles.off}>{tier.off}% off · launch price</span></p>
                    ) : null}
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
        </section>
      ))}
      <section className={styles.usage} aria-labelledby="usage-title">
        <Wallet size={18} aria-hidden />
        <div>
          <h2 id="usage-title">Your wallet pays per use {topUp.card || topUp.usdc ? null : <span className={styles.soon}>Adding money: coming soon</span>}</h2>
          <p>Sunday answer from {agentPrice("sunday")} · Metabolic answer from {agentPrice("metabolic")} · WhatsApp alert {walletPrice("whatsapp_alert")} · daily update email {walletPrice("daily_update")} · API comparison ${COMPARISON_PRICE_USD} after your plan’s requests. An answer that fails costs nothing.</p>
        </div>
      </section>
      <p className={styles.fine}>Prices in US dollars, before any local tax. Railor gives research and comparisons; your money always stays with the provider you choose. <Link href="/legal/terms">Terms</Link></p>
    </div>
  );
}
