"use client";

import { useState, type ReactNode } from "react";
import { Clock3, Coins, Info, Wallet } from "lucide-react";
import { NETWORKS, type Destination, type Network, type RouteCard, type Stablecoin, type StablecoinProfile } from "../../lib/stablecoin-routes";
import { ProviderLogo } from "../app/provider-logo";
import { PayoutWave } from "../app/payout-wave";
import { RateHistoryChart } from "./rate-history-chart";
import { ComparisonTabs } from "./comparison-tabs";
import { SummaryBanner, TransferLimits } from "./provider-summary";
import { extractTransferLimits } from "../../lib/format-provider-facts";
import { providerFacts } from "../../lib/provider-facts";
import ui from "./provider-summary.module.css";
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
  limits?: string[];
  warning?: string;
  action: ReactNode;
  children: ReactNode;
};

export function StablecoinDetails({
  provider, asset, network, destination, profile, buying, amount, payout, lastTrade, payoutLabel,
  placeholder, status, fee, timing, limits, warning, action, children,
}: DetailsProps) {
  const { slug, name, hint, dex, route } = provider;
  const tabs = dex ? ["Overview", "Swap details", "History"] : ["Overview", "KYC", "Fees & limits", "History"];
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
        <ProviderLogo slug={slug} name={name} size={34} loading="eager" />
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
    <ComparisonTabs tabs={tabs} tab={tab} setTab={setTab} label="Stablecoin provider information" className={styles.selectedDetails}>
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
      ) : tab === "History" ? (
        dex && destination !== "EURC" ? (
          <p className={layout.contextEmpty}>Market history is unavailable for this swap.</p>
        ) : (
          <RateHistoryChart mode="stablecoin" from={asset} to={wire ? "USD" : destination}
            provider={slug} network={network} amount={amount} inverse={buying} />
        )
      ) : dex ? children : (
        <div className={ui.wrap}>
          <SummaryBanner title="Provider fee" value={fee} art="fees">{name} · {source} → {target}</SummaryBanner>
          {(() => {
            const factLines = providerFacts(slug, { from, to })?.limits?.lines ?? [];
            const rawLines = Array.from(new Set([...(limits ?? []), ...factLines]));
            if (!rawLines.length) return null;
            const summary = extractTransferLimits(rawLines, { from, to, amount });
            return <TransferLimits limits={summary} />;
          })()}
          {children}
        </div>
      )}
    </ComparisonTabs>
  </>;
}
