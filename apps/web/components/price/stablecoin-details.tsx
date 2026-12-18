"use client";

import { useState, type ReactNode } from "react";
import { Clock3, Coins, Info, Wallet } from "lucide-react";
import { NETWORKS, type Destination, type Network, type RouteCard, type Stablecoin, type StablecoinProfile } from "../../lib/stablecoin-routes";
import { ProviderLogo } from "../app/provider-logo";
import { PayoutWave } from "../app/payout-wave";
import { CostBreakdown } from "./cost-breakdown";
import { StablecoinKyc } from "./stablecoin-kyc";
import layout from "../app/price-check.module.css";
import styles from "./stablecoin.module.css";

type DetailsProps = {
  provider: { slug: string; name: string; hint: string; dex: boolean; route?: RouteCard };
  asset: Stablecoin;
  network: Network;
  destination: Destination;
  profile: StablecoinProfile;
  buying: boolean;
  amount: number;
  payout: number | null;
  lastTrade: boolean;
  payoutLabel: string;
  placeholder: string;
  status: string;
  fee: string;
  timing: string;
  warning?: string;
  action: ReactNode;
  children: ReactNode;
};

export function StablecoinDetails({
  provider, asset, network, destination, profile, buying, amount, payout, lastTrade, payoutLabel,
  placeholder, status, fee, timing, warning, action, children,
}: DetailsProps) {
  const { slug, name, hint, dex, route } = provider;
  const tabs = dex ? ["Overview", "Swap details"] : ["Overview", "KYC", "Fees & limits"];
  const [tab, setTab] = useState("Overview");
  const chain = NETWORKS[network].label;
  const pickup = route?.id === "moneygram-ramps";
  const wire = destination === "INR" && (route?.id === "tether-redemption" || route?.id === "circle-mint");
  const from = buying ? destination : asset;
  const to = buying ? asset : wire ? "USD" : destination;
  const tokenOutput = buying || dex || to === "EURC";
  const target = tokenOutput ? `${to} on ${chain}` : `${to} · ${pickup ? "Cash pickup" : wire ? "Bank wire" : "Bank account"}`;
  const source = buying ? `${from} · Bank account` : `${from} on ${chain}`;

  return <>
    <div className={layout.quoteHero} data-priced>
      <header className={layout.selectedIdentity}>
        <ProviderLogo slug={slug} name={name} size={42} loading="eager" />
        <div><h2>{name}</h2><p>{hint}</p></div>
        <span className={layout.quoteStatus}>{status}</span>
      </header>
      <dl className={`${layout.selectedMetrics} ${styles.metrics}`}>
        <div>
          <PayoutWave />
          <dt>{payoutLabel}</dt>
          <dd className={payout === null ? styles.quotePlaceholder : undefined}>
            {payout === null ? placeholder : <>{payout.toLocaleString(to === "INR" ? "en-IN" : "en-US", {
              minimumFractionDigits: 2, maximumFractionDigits: buying ? 4 : 2,
            })} <small>{to}</small></>}
          </dd>
        </div>
        <div><Coins size={21} aria-hidden /><dt>Provider fee</dt><dd>{fee}</dd></div>
        <div><Clock3 size={21} aria-hidden /><dt>Delivery time</dt><dd>{timing}</dd></div>
      </dl>
      <div className={layout.selectedActions}>{action}</div>
    </div>
    <div className={layout.selectedMeta}>
      <span className={styles.routeMeta}><Wallet size={15} aria-hidden />{source} → {target}</span>
    </div>
    {warning && <p className={layout.warning}><Info size={14} aria-hidden />{warning}</p>}
    <div className={layout.detailTabs} role="tablist" aria-label="Stablecoin provider information" onKeyDown={event => {
      const index = tabs.indexOf(tab);
      const next = event.key === "Home" ? 0 : event.key === "End" ? tabs.length - 1
        : event.key === "ArrowLeft" ? (index + tabs.length - 1) % tabs.length
        : event.key === "ArrowRight" ? (index + 1) % tabs.length : null;
      if (next === null) return;
      event.preventDefault();
      setTab(tabs[next]!);
      event.currentTarget.querySelectorAll("button")[next]?.focus();
    }}>
      {tabs.map((label, index) => (
        <button key={label} type="button" role="tab" id={`stablecoin-detail-${index}`}
          aria-controls="stablecoin-detail-content" aria-selected={tab === label}
          tabIndex={tab === label ? 0 : -1} onClick={() => setTab(label)}>
          <span>{label}</span>
          {tab === label && <span className={layout.detailTabIndicator} />}
        </button>
      ))}
    </div>
    <div role="tabpanel" id="stablecoin-detail-content" aria-labelledby={`stablecoin-detail-${tabs.indexOf(tab)}`}
      className={`${layout.detailContent} ${styles.selectedDetails}`} tabIndex={0}>
      {tab === "Overview" ? (
        <CostBreakdown
          amount={amount} from={from} to={to} recipient={lastTrade ? null : payout}
          rate={null} midRate={null} complete={false}
          journey={{
            kind: "crypto",
            heading: dex ? "How the swap works" : buying ? "How you buy" : "How you get paid",
            whereBadge: target,
            requirementLabel: route?.delivers ?? (dex ? "Confirm the swap in your wallet" : hint),
            proof: route?.exportCompliant ? "e-FIRA" : null,
            steps: [
              { icon: buying ? "bank" : "wallet", title: source, detail: route?.points[0] ?? (buying ? "Check the funding method and account requirements." : "Confirm the token and network before sending.") },
              { icon: "provider", highlightProvider: true, title: name, detail: route?.priceNote ?? "Check the final rate and fees before confirming." },
              { icon: tokenOutput ? "wallet" : pickup ? "cash" : "bank", title: target, detail: timing },
            ],
          }}
        />
      ) : tab === "KYC" ? (
        <StablecoinKyc slug={slug} provider={name} profile={profile} destination={destination} />
      ) : children}
    </div>
  </>;
}
