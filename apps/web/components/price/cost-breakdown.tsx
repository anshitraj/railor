"use client";

import { motion, useReducedMotion } from "motion/react";
import {
  ArrowRight,
  Banknote,
  CheckCircle2,
  Compass,
  Gauge,
  Info,
  Landmark,
  Send,
  Smartphone,
  Wallet,
} from "lucide-react";
import { Flag, currencyFlagCode } from "@railor/ui";
import { FEE_GAUGE_MAX_BPS, FEE_LOW_BPS, FEE_MODERATE_BPS } from "../../lib/fee-level";
import { RichFactText, type ExtractedLimitsSummary } from "../../lib/format-provider-facts";
import type { OverviewJourney, OverviewStepIcon } from "../../lib/overview-journey";
import { ProviderLogo } from "../app/provider-logo";
import { RollingPrice } from "./animated-amount";
import styles from "./cost-breakdown.module.css";

const EASE = [0.22, 1, 0.36, 1] as const;

function fmt(value: number, digits = 2) {
  return value.toLocaleString("en-US", { minimumFractionDigits: digits, maximumFractionDigits: digits });
}

function CurrencyFlag({ code }: { code: string }) {
  const flag = currencyFlagCode(code);
  return flag ? <Flag code={flag} size={20} round /> : null;
}

/** Polar to SVG cartesian where -180deg is far left, -90deg is straight up, 0deg is far right. */
function polar(cx: number, cy: number, r: number, deg: number): [number, number] {
  const rad = (deg * Math.PI) / 180;
  return [cx + r * Math.cos(rad), cy + r * Math.sin(rad)];
}

function arcPath(cx: number, cy: number, r: number, startDeg: number, endDeg: number): string {
  const [x1, y1] = polar(cx, cy, r, startDeg);
  const [x2, y2] = polar(cx, cy, r, endDeg);
  const largeArc = Math.abs(endDeg - startDeg) > 180 ? 1 : 0;
  return `M ${x1.toFixed(2)} ${y1.toFixed(2)} A ${r} ${r} 0 ${largeArc} 1 ${x2.toFixed(2)} ${y2.toFixed(2)}`;
}

/** 5 crisp pill segments mirroring the Crypto Fear & Greed / Speedometer gauge aesthetic. */
const GAUGE_SEGMENTS = [
  { id: "ultra", start: -176, end: -152, color: "#15803d" },
  { id: "low", start: -139, end: -115, color: "#22a35a" },
  { id: "moderate", start: -102, end: -78, color: "#eab308" },
  { id: "elevated", start: -65, end: -41, color: "#f97316" },
  { id: "high", start: -28, end: -4, color: "#dc2626" },
] as const;

const COMPASS_TICKS = Array.from({ length: 19 }, (_, idx) => {
  const deg = -180 + idx * 10;
  const major = idx % 4 === 0 || idx === 9 || idx === 18;
  return { deg, major };
});

function zoneColor(bps: number, better: boolean): string {
  if (better || bps <= 50) return "#15803d";
  if (bps <= FEE_LOW_BPS) return "#22a35a";
  if (bps <= 200) return "#ca8a04";
  if (bps <= FEE_MODERATE_BPS) return "#ea580c";
  return "#dc2626";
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

export interface CostBreakdownProps {
  amount: number;
  from: string;
  to: string;
  recipient: number | null;
  rate: number | null;
  midRate: number | null;
  complete: boolean;
  receiveLabel: string;
  providerSlug: string;
  providerName: string;
  providerLogo?: string;
  limitsSummary?: ExtractedLimitsSummary | null;
  journey: OverviewJourney;
}

/**
 * Revamped Overview tab for a single provider:
 * 1. Animated Send → Receive hero card (no fee breakdown — Fees & limits owns that).
 * 2. Crypto Fear & Greed / Compass Speedometer gauge for basis points (bps) cost vs mid-market.
 * 3. Min & Max transfer limits summary card.
 * 4. 3-step Send / Receive flow with provider logo (adapting to crypto wallets, collection accounts, or banks).
 */
export function CostBreakdown({
  amount,
  from,
  to,
  recipient,
  rate,
  midRate,
  complete,
  receiveLabel,
  providerSlug,
  providerName,
  providerLogo,
  limitsSummary,
  journey,
}: CostBreakdownProps) {
  const reduce = useReducedMotion();
  const hasBenchmark = recipient !== null && midRate !== null && midRate > 0 && amount > 0;
  const mid = hasBenchmark ? amount * midRate : 0;
  const gap = hasBenchmark ? mid - recipient : 0;
  const bps = hasBenchmark ? Math.round((gap / mid) * 10_000) : 0;
  const better = hasBenchmark && gap < 0;
  const level = better || bps <= FEE_LOW_BPS ? "low" : bps <= FEE_MODERATE_BPS ? "moderate" : "high";
  const levelLabel = better
    ? "Better than mid-market"
    : complete
      ? { low: "Low cost", moderate: "Moderate cost", high: "High cost" }[level]
      : { low: "Small gap", moderate: "Moderate gap", high: "Large gap" }[level];
  const effective = rate ?? (recipient !== null && amount > 0 ? recipient / amount : null);

  // Speedometer needle angle: -86deg (left, 0 bps) to +86deg (right, FEE_GAUGE_MAX_BPS)
  const ratio = Math.min(1, Math.max(0, Math.max(0, bps) / FEE_GAUGE_MAX_BPS));
  const needleRotate = -86 + ratio * 172;
  const dialAccent = zoneColor(bps, better);

  const cx = 140;
  const cy = 136;
  const arcR = 104;

  const hasStructuredLimits = Boolean(limitsSummary && (limitsSummary.min || limitsSummary.max));
  const minText = limitsSummary?.min
    ? limitsSummary.min.formatted
    : limitsSummary?.max?.amount === "dynamic"
      ? "Varies by rail"
      : "No published min";
  const maxText = limitsSummary?.max ? limitsSummary.max.formatted : "Tiered by account";
  const primaryLimitNote = limitsSummary?.bullets?.[0] ?? null;
  const showLimitFootnote = Boolean(
    primaryLimitNote &&
      (!limitsSummary?.min ||
        !limitsSummary?.max ||
        limitsSummary.min.amount === "none" ||
        limitsSummary.max.amount === "none" ||
        limitsSummary.max.amount === "dynamic"),
  );

  return (
    <div className={styles.wrap}>
      {/* 1. Simple animated Send → Receive hero */}
      <motion.section
        className={styles.heroCard}
        aria-label="Transfer summary"
        initial={reduce ? false : { opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: reduce ? 0 : 0.24, ease: EASE }}
      >
        <div className={styles.heroSides}>
          <div className={styles.side}>
            <span className={styles.sideLabel}>You send</span>
            <strong className={styles.sideAmount}>
              <CurrencyFlag code={from} />
              <span>{fmt(amount)}</span>
              <small>{from}</small>
            </strong>
          </div>

          <div className={styles.bridge} aria-hidden="true">
            <span className={styles.bridgeTrack}>
              {!reduce ? (
                <motion.span
                  className={styles.bridgePulse}
                  initial={{ x: "-100%", opacity: 0 }}
                  animate={{ x: "260%", opacity: [0, 1, 1, 0] }}
                  transition={{ duration: 2.1, repeat: Infinity, ease: "easeInOut", repeatDelay: 0.4 }}
                />
              ) : null}
            </span>
            <motion.span
              className={styles.bridgeBadge}
              initial={reduce ? false : { scale: 0.85, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              transition={{ duration: reduce ? 0 : 0.28, delay: reduce ? 0 : 0.08, ease: EASE }}
            >
              <ProviderLogo slug={providerSlug} name={providerName} src={providerLogo} size={24} loading="eager" />
            </motion.span>
            <ArrowRight size={14} className={styles.bridgeArrow} />
          </div>

          <div className={styles.side} data-receive>
            <span className={styles.sideLabel}>{receiveLabel}</span>
            <strong className={styles.sideAmount}>
              <CurrencyFlag code={to} />
              <span>
                {recipient !== null ? <RollingPrice key={`${providerSlug}-${to}`} value={recipient} /> : "—"}
              </span>
              <small>{to}</small>
            </strong>
          </div>
        </div>

        {effective !== null ? (
          <div className={styles.heroRateBar}>
            <span>
              Rate: <strong>1 {from} = {fmt(effective, 4)} {to}</strong>
            </span>
            {midRate !== null ? (
              <span className={styles.heroMidHint}>
                Mid-market: {fmt(midRate, 4)} {to}
              </span>
            ) : null}
          </div>
        ) : null}
      </motion.section>

      {/* 2. Crypto Fear & Greed / Compass Speedometer Gauge for BPS */}
      {hasBenchmark ? (
        <motion.section
          className={styles.speedoCard}
          data-level={level}
          data-better={better || undefined}
          initial={reduce ? false : { opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: reduce ? 0 : 0.28, delay: reduce ? 0 : 0.06, ease: EASE }}
        >
          <div className={styles.speedoTop}>
            <div className={styles.speedoTitleGroup}>
              <span className={styles.speedoIcon} aria-hidden="true">
                <Compass size={16} />
              </span>
              <div>
                <h3>{complete ? "Cost index vs mid-market" : "Payout gap index"}</h3>
                <p>
                  {better ? "+" : ""}
                  {fmt(Math.abs(gap))} {to} {better ? "above" : "vs"} mid-market
                </p>
              </div>
            </div>
            <span className={styles.speedoBadge} style={{ backgroundColor: dialAccent }}>
              {levelLabel}
            </span>
          </div>

          <div
            className={styles.speedoDialWrap}
            role="img"
            aria-label={`${levelLabel}: ${Math.abs(bps)} basis points (${(Math.abs(bps) / 100).toFixed(2)}%)`}
          >
            <svg viewBox="0 0 280 158" className={styles.speedoSvg} aria-hidden="true">
              {/* Subtle compass inner ring */}
              <path
                d={arcPath(cx, cy, 82, -178, -2)}
                fill="none"
                stroke="rgba(21, 19, 16, 0.08)"
                strokeWidth="1"
                strokeDasharray="2 4"
              />

              {/* Compass degree ticks */}
              {COMPASS_TICKS.map(({ deg, major }) => {
                const [x1, y1] = polar(cx, cy, major ? 85 : 83, deg);
                const [x2, y2] = polar(cx, cy, major ? 76 : 78, deg);
                return (
                  <line
                    key={deg}
                    x1={x1.toFixed(1)}
                    y1={y1.toFixed(1)}
                    x2={x2.toFixed(1)}
                    y2={y2.toFixed(1)}
                    stroke={major ? "rgba(21, 19, 16, 0.28)" : "rgba(21, 19, 16, 0.12)"}
                    strokeWidth={major ? "1.4" : "1"}
                    strokeLinecap="round"
                  />
                );
              })}

              {/* 5 rounded Crypto Fear & Greed style segments */}
              {GAUGE_SEGMENTS.map((seg) => (
                <path
                  key={seg.id}
                  d={arcPath(cx, cy, arcR, seg.start, seg.end)}
                  fill="none"
                  stroke={seg.color}
                  strokeWidth="15"
                  strokeLinecap="round"
                  opacity={0.94}
                />
              ))}

              {/* Animated compass needle + arc indicator pivoting cleanly around dial center (cx, cy) */}
              <g transform={`translate(${cx}, ${cy})`}>
                <motion.g
                  initial={reduce ? { rotate: needleRotate } : { rotate: -86 }}
                  animate={{ rotate: needleRotate }}
                  transition={
                    reduce
                      ? { duration: 0 }
                      : { type: "spring", stiffness: 74, damping: 14, mass: 0.9, delay: 0.12 }
                  }
                >
                  {/* Symmetric invisible anchor circle ensures fill-box 50% 50% is always exact dial center (0, 0) */}
                  <circle cx={0} cy={0} r={arcR + 10} fill="none" stroke="transparent" strokeWidth="1" />
                  {/* Precision compass pointer triangle pointing outward to the colored segment */}
                  <polygon
                    points={`0,${-arcR + 12} -5.5,${-arcR + 24} 5.5,${-arcR + 24}`}
                    fill="#151310"
                  />
                  {/* Crisp white-ringed dial puck directly on the colored arc */}
                  <circle
                    cx={0}
                    cy={-arcR}
                    r="8.5"
                    fill="#ffffff"
                    stroke="#151310"
                    strokeWidth="2.5"
                  />
                  <circle cx={0} cy={-arcR} r="3.4" fill={dialAccent} />
                </motion.g>
              </g>

              {/* Center readout inside the speedometer pocket */}
              <text x={cx} y={102} textAnchor="middle" className={styles.speedoNumber}>
                {Math.abs(bps)} bps
              </text>
              <text x={cx} y={121} textAnchor="middle" className={styles.speedoPercent} fill={dialAccent}>
                {(Math.abs(bps) / 100).toFixed(2)}% {better ? "better" : "spread"}
              </text>

              {/* Endpoint scale labels */}
              <text x={28} y={152} textAnchor="start" className={styles.speedoScaleLabel}>
                0 bps · Low
              </text>
              <text x={cx} y={152} textAnchor="middle" className={styles.speedoScaleLabel}>
                Moderate
              </text>
              <text x={252} y={152} textAnchor="end" className={styles.speedoScaleLabel}>
                500+ · High
              </text>
            </svg>
          </div>

          {!complete ? (
            <p className={styles.note}>
              <Info size={14} aria-hidden />
              Some fees aren’t published, so this index reflects the visible payout gap.
            </p>
          ) : null}
        </motion.section>
      ) : null}

      {/* 3. Transfer Min & Max Limits Card */}
      <motion.section
        className={styles.limitsCard}
        aria-label="Transfer min and max limits"
        initial={reduce ? false : { opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: reduce ? 0 : 0.28, delay: reduce ? 0 : 0.11, ease: EASE }}
      >
        <div className={styles.limitsHead}>
          <div className={styles.limitsTitleWrap}>
            <span className={styles.limitsIcon} aria-hidden="true">
              <Gauge size={15} />
            </span>
            <h3>Transfer limits</h3>
          </div>
          {limitsSummary?.status === "within" ? (
            <span className={styles.limitPill} data-status="within">
              <CheckCircle2 size={12} aria-hidden />
              Within limit
            </span>
          ) : limitsSummary?.status === "below_min" ? (
            <span className={styles.limitPill} data-status="warn">
              Below minimum
            </span>
          ) : limitsSummary?.status === "above_max" ? (
            <span className={styles.limitPill} data-status="warn">
              Above single limit
            </span>
          ) : null}
        </div>

        {hasStructuredLimits ? (
          <>
            <div className={styles.limitsRange}>
              <div className={styles.limitBox}>
                <span>Minimum transfer</span>
                <strong>{minText}</strong>
                {limitsSummary?.min?.qualifier ? <small>{limitsSummary.min.qualifier}</small> : null}
              </div>
              <div className={styles.limitConnector} aria-hidden="true">
                <motion.i
                  initial={reduce ? false : { scaleX: 0 }}
                  animate={{ scaleX: 1 }}
                  transition={{ duration: reduce ? 0 : 0.45, delay: reduce ? 0 : 0.18, ease: EASE }}
                />
              </div>
              <div className={styles.limitBox} data-end>
                <span>Maximum transfer</span>
                <strong>{maxText}</strong>
                {limitsSummary?.max?.qualifier ? <small>{limitsSummary.max.qualifier}</small> : null}
              </div>
            </div>
            {showLimitFootnote && primaryLimitNote ? (
              <p className={styles.limitsFootnote}>
                <RichFactText text={primaryLimitNote} />
              </p>
            ) : null}
          </>
        ) : (
          <div className={styles.limitsFallback}>
            {primaryLimitNote ? (
              <p className={styles.limitsFootnote}>
                <RichFactText text={primaryLimitNote} />
              </p>
            ) : (
              <p className={styles.limitsFootnote}>
                Account-specific limits · Confirmed inside <strong>{providerName}</strong> before you fund.
              </p>
            )}
          </div>
        )}
      </motion.section>

      {/* 4. 3-Step Send / Receive Journey with Provider Logo */}
      <motion.section
        className={styles.journeyCard}
        aria-label={journey.heading}
        initial={reduce ? false : { opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: reduce ? 0 : 0.28, delay: reduce ? 0 : 0.16, ease: EASE }}
      >
        <div className={styles.journeyHead}>
          <div className={styles.journeyIdentity}>
            <ProviderLogo slug={providerSlug} name={providerName} src={providerLogo} size={32} loading="eager" />
            <div>
              <h3>{journey.heading}</h3>
              <span className={styles.journeyReq} data-kind={journey.kind}>
                {journey.kind === "crypto" ? <Wallet size={11.5} aria-hidden /> : <Landmark size={11.5} aria-hidden />}
                {journey.requirementLabel}
              </span>
            </div>
          </div>
          <span className={styles.journeyWhere} data-kind={journey.kind}>
            {journey.whereBadge}
          </span>
        </div>

        <ol className={styles.stepList}>
          {journey.steps.map((step, index) => {
            const Icon = stepIcon(step.icon);
            return (
              <motion.li
                key={step.title}
                className={styles.stepRow}
                initial={reduce ? false : { opacity: 0, x: -6 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ duration: reduce ? 0 : 0.22, delay: reduce ? 0 : 0.2 + index * 0.06, ease: EASE }}
              >
                <div className={styles.stepMarker}>
                  {step.highlightProvider ? (
                    <span className={styles.stepProviderRing}>
                      <ProviderLogo slug={providerSlug} name={providerName} src={providerLogo} size={22} loading="eager" />
                    </span>
                  ) : (
                    <span className={styles.stepIconBox} data-step={index + 1}>
                      <Icon size={14} aria-hidden />
                    </span>
                  )}
                  <span className={styles.stepNumber}>{index + 1}</span>
                </div>
                <div className={styles.stepCopy}>
                  <strong>{step.title}</strong>
                  <p>{step.detail}</p>
                </div>
              </motion.li>
            );
          })}
        </ol>
      </motion.section>
    </div>
  );
}
