"use client";

import { ArrowRightLeft, Banknote, FileText, Landmark, Send, Smartphone, Wallet } from "lucide-react";
import { benchmarkPayoutDifference } from "../../lib/price-cost";
import { currencySymbol } from "../../lib/format-provider-facts";
import { Explanation, SummaryBanner } from "./provider-summary";
import { FEE_GAUGE_MAX_BPS, FEE_LOW_BPS, FEE_MODERATE_BPS } from "../../lib/fee-level";
import type { OverviewJourney, OverviewStepIcon } from "../../lib/overview-journey";
import styles from "./provider-summary.module.css";

function fmt(value: number, digits = 2) {
  return value.toLocaleString("en-US", { minimumFractionDigits: digits, maximumFractionDigits: digits });
}

/** Adaptive precision for FX rates so low-unit pairs (e.g. JPY→GBP 0.004753 vs 0.004791) never collapse to identical 4-decimal numbers. */
function fmtRate(value: number): string {
  const abs = Math.abs(value);
  const digits = abs === 0 ? 4 : abs >= 0.05 ? 4 : abs >= 0.005 ? 5 : abs >= 0.0005 ? 6 : abs >= 0.00005 ? 7 : 8;
  return fmt(value, digits);
}

export function costPosition(bps: number) {
  return Math.min(100, Math.max(0, bps * 100 / FEE_GAUGE_MAX_BPS));
}

const segments = ["#16a470", "#91c732", "#edc620", "#fb923c", "#e65547"];

function CostGauge({ bps, label, minimum, onViewFees }: {
  bps: number; label: string; minimum: boolean; onViewFees?: () => void;
}) {
  const percent = (Math.abs(bps) / 100).toFixed(2) + "%";
  const value = minimum ? percent + "+" : percent;
  // Five arcs span 0–5%. Cap only the marker for higher costs.
  return (
    <div className={styles.gauge}>
      <svg viewBox="0 0 180 108" role="img" aria-label={`${label}, ${minimum ? "at least " : ""}${percent}`}>
        {segments.map((color, index) => (
          <path key={color} d="M 12 91 A 78 78 0 0 1 168 91" fill="none" stroke={color}
            strokeWidth="9" strokeLinecap="round" pathLength="100" strokeDasharray="15 100"
            transform={`rotate(${index * 36 + 4.5} 90 91)`}/>
        ))}
        <circle cx="12" cy="91" r="7" fill="#201e1b" stroke="white" strokeWidth="3"
          transform={`rotate(${4.5 + costPosition(bps) * 1.71} 90 91)`}/>
        <text x="90" y="76" textAnchor="middle" fontSize={value.length > 6 ? 23 : 29} fontWeight="740" letterSpacing="-1.1">{value}</text>
        <text x="90" y="98" textAnchor="middle" fontSize={label.length <= 10 ? 17 : 15} fontWeight="580" fill="var(--muted)">{label}</text>
      </svg>
      {onViewFees && <button type="button" onClick={onViewFees}>View fees ›</button>}
    </div>
  );
}

function stepIcon(icon: OverviewStepIcon) {
  switch (icon) {
    case "wallet":
      return Wallet;
    case "bank":
      return Landmark;
    case "phone":
      return Smartphone;
    case "cash":
      return Banknote;
    default:
      return Send;
  }
}

export type CostBreakdownProps = {
  amount: number;
  from: string;
  to: string;
  recipient: number | null;
  rate: number | null;
  midRate: number | null;
  complete: boolean;
  unquotedFxSpread?: boolean;
  partialReference?: boolean;
  onViewFees?: () => void;
} & ({ gateway: true; journey?: OverviewJourney } | { gateway?: false; journey: OverviewJourney });

export function CostBreakdown({
  amount, from, to, recipient, rate, midRate, complete, unquotedFxSpread, partialReference,
  journey, gateway: gatewayFee = false, onViewFees,
}: CostBreakdownProps) {
  const comparison = benchmarkPayoutDifference(recipient, amount, midRate, to);
  const bps = comparison.kind === "cost" ? comparison.bps : 0;
  const better = bps < 0;
  const level = better || bps <= FEE_LOW_BPS ? "low" : bps <= FEE_MODERATE_BPS ? "moderate" : "high";
  const levelLabel = better
    ? "Extra payout"
    : complete || gatewayFee
      ? { low: "Low cost", moderate: "Moderate cost", high: "High cost" }[level]
      : partialReference
        ? { low: "Stated fee only", moderate: "Moderate gap", high: "Large gap" }[level]
        : { low: "Small gap", moderate: "Moderate gap", high: "Large gap" }[level];
  const showUnquotedFx = unquotedFxSpread || (partialReference && comparison.kind === "cost" && !comparison.costMinor);
  // The payout already reflects the fees. Dividing by the original amount
  // includes them once, even when the provider quotes a separate FX rate.
  const payoutRate = recipient !== null && Number.isFinite(recipient) && amount > 0 && Number.isFinite(amount) ? recipient / amount : null;
  const afterFees = complete && !showUnquotedFx && payoutRate !== null;
  const displayedRate = afterFees ? payoutRate : rate ?? payoutRate;
  const rateLabel = afterFees ? "Effective rate after fees" : showUnquotedFx || partialReference ? "Reference rate" : rate === null ? "Effective rate" : "Exchange rate";
  const showGauge = !showUnquotedFx && comparison.kind === "cost";
  if (gatewayFee || !journey) return showGauge ? (
    <CostGauge bps={bps} label={levelLabel} minimum={!complete && !better} onViewFees={onViewFees} />
  ) : null;
  const collection = journey.kind === "collection";
  const heading = collection ? "How you get paid" : journey.heading;
  return (
    <div className={styles.wrap}>
      <SummaryBanner title="Payout destination" value={journey.whereBadge} art={journey.kind === "crypto" ? "stablecoin" : to === "INR" ? "bank" : null}>
        {journey.requirementLabel}
      </SummaryBanner>
      {displayedRate !== null && (
        <div className={styles.rate}>
          <h3><ArrowRightLeft />{rateLabel}</h3>
          <strong>{currencySymbol(from)}1 = {currencySymbol(to)}{fmtRate(displayedRate)}</strong>
        </div>
      )}
      {showUnquotedFx ? (
        <section className={styles.card}>
          <div className={styles.bar}><h3>FX spread quoted by provider</h3><span className={styles.badge} data-tone="moderate">FX unquoted</span></div>
          <p className={styles.note}>The provider does not publish its live FX spread. Check the final rate before sending.</p>
        </section>
      ) : null}
      <section className={showGauge ? `${styles.timeline} ${styles.withGauge}` : styles.timeline}>
        <h2>{heading}</h2>
        {showGauge && <CostGauge bps={bps} label={levelLabel} minimum={false} onViewFees={onViewFees}/>}
        <ol>
          {journey.steps.map((step, index) => {
            const Icon = collection && !index ? FileText : step.highlightProvider ? ArrowRightLeft : stepIcon(step.icon);
            return <li key={step.title}>
              <span><Icon size={18} /></span>
              <div><strong>{step.title}</strong><p>{step.detail}</p>
                {index === 2 && journey.proof && <span className={styles.badge}><FileText />{journey.proof}
                  {journey.proof.match(/FIRA/i) && <Explanation label="About FIRA">Foreign Inward Remittance Advice records a payment received from abroad. An eFIRA is the electronic version.</Explanation>}
                </span>}
              </div>
            </li>;
          })}
        </ol>
      </section>
      {comparison.kind === "cost" && !showUnquotedFx && !complete && (
        <p className={styles.note}>
          {partialReference ? "This reflects only the stated upfront fee. The FX spread may add to the cost."
            : "Some fees are unknown. This compares the visible payout only."}
        </p>
      )}
    </div>
  );
}
