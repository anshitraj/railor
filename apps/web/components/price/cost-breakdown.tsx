"use client";

import { motion, useReducedMotion } from "motion/react";
import { ArrowRight, BadgePercent, Info, Landmark, Scale, TrendingDown } from "lucide-react";
import { Flag, currencyFlagCode } from "@railor/ui";
import { FEE_GAUGE_MAX_BPS, FEE_LOW_BPS, FEE_MODERATE_BPS } from "../../lib/fee-level";
import styles from "./cost-breakdown.module.css";

const EASE = [0.23, 1, 0.32, 1] as const;

function fmt(value: number, digits = 2) {
  return value.toLocaleString("en-US", { minimumFractionDigits: digits, maximumFractionDigits: digits });
}

function CurrencyFlag({ code }: { code: string }) {
  const flag = currencyFlagCode(code);
  return flag ? <Flag code={flag} size={18} round /> : null;
}

/**
 * The Overview of one price, drawn rather than listed: what you send and what
 * arrives, the total cost against the mid-market rate on a green-to-red scale,
 * what that cost is made of (the stated fee and the exchange-rate margin), and
 * the two rates side by side.
 *
 * Every figure is arithmetic on the quote and the mid-market reference. When a
 * fee isn't published, the cost is a payout gap, labelled as such.
 */
export function CostBreakdown({ amount, from, to, recipient, rate, midRate, fee, feeKnown, complete, receiveLabel }: {
  amount: number; from: string; to: string; recipient: number; rate: number | null; midRate: number;
  /** The provider's stated fee in the sending currency, when it is stated in that currency. */
  fee: number | null; feeKnown: boolean; complete: boolean; receiveLabel: string;
}) {
  const reduce = useReducedMotion();
  const mid = amount * midRate;
  const gap = mid - recipient;
  const bps = Math.round((gap / mid) * 10_000);
  const better = gap < 0;
  const feeDest = fee !== null ? fee * midRate : null;
  const margin = feeDest !== null ? Math.max(0, gap - feeDest) : null;
  const level = better || bps <= FEE_LOW_BPS ? "low" : bps <= FEE_MODERATE_BPS ? "moderate" : "high";
  const levelLabel = better ? "Better than mid-market" : complete ? { low: "Low cost", moderate: "Moderate cost", high: "High cost" }[level] : { low: "Small gap", moderate: "Moderate gap", high: "Large gap" }[level];
  const pin = Math.min(100, Math.max(0, (Math.max(0, bps) / FEE_GAUGE_MAX_BPS) * 100));
  const feeShare = feeDest !== null && gap > 0 ? Math.min(100, (feeDest / gap) * 100) : 0;
  const effective = rate ?? recipient / amount;
  // Rates differ by fractions of a percent, so the bar is zoomed: it loses 1% of its length per 5 bps of cost.
  const rateShare = Math.min(100, Math.max(8, 100 - Math.max(0, bps) / 5));

  return (
    <div className={styles.wrap}>
      {/* Send → receive */}
      <div className={styles.flow}>
        <div className={styles.side}>
          <span className={styles.sideLabel}>You send</span>
          <strong className={styles.sideAmount}><CurrencyFlag code={from} />{fmt(amount)} <small>{from}</small></strong>
        </div>
        <span className={styles.arrow} aria-hidden><i /><ArrowRight size={16} /></span>
        <div className={styles.side} data-receive>
          <span className={styles.sideLabel}>{receiveLabel}</span>
          <strong className={styles.sideAmount}><CurrencyFlag code={to} />{fmt(recipient)} <small>{to}</small></strong>
        </div>
      </div>

      {/* Total cost on a scale */}
      <section className={styles.costCard} data-level={level} data-better={better || undefined}>
        <div className={styles.costHead}>
          <span className={styles.costIcon} aria-hidden><TrendingDown size={18} /></span>
          <div>
            <span className={styles.costLabel}>{complete ? "Total cost vs mid-market" : "Payout gap vs mid-market"}</span>
            <strong className={styles.costValue}>{better ? "+" : ""}{fmt(Math.abs(gap))} <small>{to}</small></strong>
          </div>
          <span className={styles.levelPill}>{levelLabel}<b>{(Math.abs(bps) / 100).toFixed(2)}%</b></span>
        </div>
        <div className={styles.gauge} role="img" aria-label={`${levelLabel}: ${Math.abs(bps)} basis points`}>
          <span className={styles.track}>
            <motion.span className={styles.pin} initial={reduce ? false : { left: "0%" }} animate={{ left: `${pin}%` }} transition={{ duration: 0.8, ease: EASE }}><b>{Math.abs(bps)} bps</b></motion.span>
          </span>
          <span className={styles.scale} aria-hidden><span>Low</span><span>Moderate</span><span>High</span></span>
        </div>
        {!complete ? <p className={styles.note}><Info size={14} aria-hidden />Some fees aren’t published, so this is the payout gap, not the full cost.</p> : null}
      </section>

      {/* What the cost is made of */}
      {!better ? (
        <section className={styles.parts}>
          <h4><Scale size={15} aria-hidden />Where the cost comes from</h4>
          {feeKnown && feeDest !== null && margin !== null ? (
            <span className={styles.stack} aria-hidden>
              <motion.i data-part="fee" initial={reduce ? false : { width: 0 }} animate={{ width: `${feeShare}%` }} transition={{ duration: 0.7, ease: EASE }} />
              <motion.i data-part="margin" initial={reduce ? false : { width: 0 }} animate={{ width: `${100 - feeShare}%` }} transition={{ duration: 0.7, ease: EASE, delay: 0.05 }} />
            </span>
          ) : null}
          <ul>
            <li data-part="fee">
              <span className={styles.partIcon}><BadgePercent size={15} aria-hidden /></span>
              <span className={styles.partName}>Transfer fee<small>{feeKnown ? "Charged on what you send" : "Not published for this price"}</small></span>
              <span className={styles.partValue}>{fee !== null && feeKnown ? <>{fmt(fee)} {from}<small>{fee === 0 ? "No fee" : `≈ ${fmt(feeDest ?? 0)} ${to} · ${Math.round(((fee) / amount) * 10_000)} bps`}</small></> : <>—<small>Check with provider</small></>}</span>
            </li>
            <li data-part="margin">
              <span className={styles.partIcon}><Landmark size={15} aria-hidden /></span>
              <span className={styles.partName}>Exchange-rate margin<small>Gap between their rate and mid-market</small></span>
              <span className={styles.partValue}>{margin !== null ? <>{fmt(margin)} {to}<small>{Math.round((margin / mid) * 10_000)} bps</small></> : <>{fmt(Math.max(0, gap))} {to}<small>fee and margin together</small></>}</span>
            </li>
          </ul>
        </section>
      ) : null}

      {/* The two rates */}
      <section className={styles.rates}>
        <div className={styles.rateRow}>
          <span className={styles.rateName}>Mid-market rate</span>
          <span className={styles.rateBar} aria-hidden><i data-kind="mid" style={{ width: "100%" }} /></span>
          <strong>1 {from} = {fmt(midRate, 4)} {to}</strong>
        </div>
        <div className={styles.rateRow}>
          <span className={styles.rateName}>Their rate</span>
          <span className={styles.rateBar} aria-hidden><motion.i data-kind="theirs" data-level={level} initial={reduce ? false : { width: 0 }} animate={{ width: `${rateShare}%` }} transition={{ duration: 0.8, ease: EASE }} /></span>
          <strong>1 {from} = {fmt(effective, 4)} {to}</strong>
        </div>
        <p className={styles.rateNote}>{better ? "This price pays out more than the mid-market amount, usually an introductory offer." : `You get ${fmt(Math.abs(midRate - effective), 4)} ${to} less per ${from} than the mid-market rate.`}</p>
      </section>
    </div>
  );
}
