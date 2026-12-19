"use client";

import { useId, useState, type ReactNode } from "react";
import { ArrowUpRight, Coins, Flag, Landmark } from "lucide-react";
import type { TTBank, WireQuote } from "../../lib/bank-tt";
import { PayoutWave } from "../app/payout-wave";
import { RollingPrice } from "./animated-amount";
import styles from "../app/price-check.module.css";
import s from "./bank-tt.module.css";
import { BreakdownDetails, TransferLimits } from "./provider-summary";
import { extractTransferLimits } from "../../lib/format-provider-facts";
import { providerFacts } from "../../lib/provider-facts";
import ui from "./provider-summary.module.css";

const rupees = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR" });
const inr = (n: number) => rupees.format(n);
const day = (date: string) => new Date(date).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });

function History({ bank, currency }: { bank: TTBank; currency: string }) {
  const [range, setRange] = useState(30);
  const [cursor, setCursor] = useState<number | null>(null);
  const id = useId();
  const series = bank.history.slice(-range);
  const rates = series.map(p => p.rate);
  const min = Math.min(...rates), max = Math.max(...rates);
  const x = (i: number) => 6 + 488 * i / Math.max(1, rates.length - 1);
  const y = (n: number) => max === min ? 54 : 98 - 86 * (n - min) / (max - min);
  const line = rates.map((n, i) => `${x(i)},${y(n)}`).join(" ");
  const index = cursor ?? series.length - 1;
  const point = series[index] ?? bank.latest;
  return <section className={s.history} aria-label="Historical TT buying rates">
    <div className={s.flex}>
      <strong>TT buying rate history</strong>
      <div className={s.ranges}>{[7, 30].map(n => <button key={n} aria-pressed={range === n} onClick={() => { setRange(n); setCursor(null); }}>{n} rates</button>)}</div>
    </div>
    <div className={s.readout}><strong>₹{point.rate.toFixed(4)}</strong> {day(point.date)} {point.time && `· ${point.time} IST`}</div>
    <div className={s.plot}>
      <svg viewBox="0 0 500 110" preserveAspectRatio="none" aria-hidden>
        <defs><linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
          <stop stopColor="currentColor" stopOpacity=".38" /><stop offset="1" stopColor="currentColor" stopOpacity="0" />
        </linearGradient></defs>
        {[12,55,98].map(v => <path key={v} d={`M6 ${v} H494`} stroke="var(--color-ink)" opacity=".2" strokeDasharray="3 5" />)}
        <polygon points={`6,110 ${line} ${x(series.length-1)},110`} fill={`url(#${id})`} />
        <polyline points={line} stroke="currentColor" strokeWidth="2.5" vectorEffect="non-scaling-stroke" fill="none" strokeLinejoin="round"/>
        <path d={`M${x(index)} ${y(point.rate)} V110`} stroke="currentColor" strokeDasharray="3 3"/>
        <circle cx={x(index)} cy={y(point.rate)} r="4" fill="var(--color-on-dark)" stroke="currentColor" strokeWidth="3"/>
      </svg>
      <input type="range" min={0} max={series.length - 1} value={index}
        aria-label="Explore published rates" aria-valuetext={`${point.date}, ₹${point.rate}`}
        onChange={e => setCursor(Number(e.target.value))}
        onPointerMove={e => {
          if (e.pointerType !== "mouse") return;
          const bounds = e.currentTarget.getBoundingClientRect();
          setCursor(Math.round((e.clientX - bounds.left) / bounds.width * (series.length - 1)));
        }} onPointerLeave={() => setCursor(null)} />
    </div>
    <div className={s.flex}><span>{day(series[0]!.date)}</span><span>{currency}/INR · ₹{min} – ₹{max}</span><span>{day(bank.latest.date)}</span></div>
  </section>;
}

export function WireDetails({ row, from, amount, fee, onFee, onReport, identity, rateAlerts }: {
  row: WireQuote; from: string; amount: number; fee: string;
  onFee: (value: string) => void; onReport: () => void; identity: ReactNode; rateAlerts: ReactNode;
}) {
  const id = useId();
  const { bank } = row;
  const { latest } = bank;
  return <aside id="price-selected-provider" tabIndex={-1} className={styles.selectedPanel} aria-label="Selected bank">
    <div className={styles.quoteHero} data-priced>
      {identity}
      <dl className={styles.selectedMetrics}>
        <div>
          <PayoutWave />
          <dt>{bank.net === null ? "Credit before fees" : "Estimated bank credit"}</dt>
          <dd><RollingPrice value={row.recipientAmount} /> <small>INR</small></dd>
        </div>
        <div><Landmark size={17} aria-hidden /><dt>TT buying rate</dt><dd>1 {from} = ₹{latest.rate.toFixed(4)}</dd></div>
        <div><Coins size={17} aria-hidden /><dt>{fee ? "Your inward fee" : "Inward fee"}</dt><dd>{bank.fee === null ? "Unknown" : inr(bank.fee)}</dd></div>
      </dl>
      {rateAlerts}
    </div>
    <div className={s.root}>
      <div className={s.flex}>
        <span data-stale={row.older}>{row.older ? "Older rate · " : ""}{day(latest.date)} {latest.date.slice(0, 4)} {latest.time && "· " + latest.time + " IST"}</span>
        <button type="button" aria-haspopup="dialog" onClick={onReport}><Flag size={14} aria-hidden /> Report discrepancy</button>
      </div>
      <section className={ui.wrap}>
        <h2>Transfer breakdown</h2>
        <BreakdownDetails bank>
          <dl className={ui.breakdown}>
            <div><dt>Amount reaching {bank.name}</dt><dd>{amount.toLocaleString("en-US")} {from}</dd></div>
            <div className={ui.supporting}><dt>Sender and intermediary fees</dt><dd>Excluded</dd></div>
            <div><dt>TT buying rate</dt><dd className={ui.multiply}>₹{latest.rate.toFixed(4)} per {from}</dd></div>
            <div className={ui.subtotal}><dt>Credit before fees</dt><dd>{inr(bank.gross)}</dd></div>
            <div><dt>{fee ? "Your inward fee" : "Inward fee"}</dt><dd>{bank.fee === null ? "Check with bank" : bank.fee > 0 ? "−" + inr(bank.fee) : inr(0)}</dd></div>
            <div className={ui.supporting}><dt>Taxes on bank fees</dt><dd>Check with bank</dd></div>
            <div className={ui.payout} aria-live="polite"><dt>Estimated bank credit</dt><dd data-unavailable={bank.net == null || undefined}>{bank.net !== null ? inr(bank.net) : "Unavailable"}</dd></div>
          </dl>
        </BreakdownDetails>
      </section>
      <div className={s.fees}>
        <label htmlFor={id}>Inward fee (INR)</label>
        <input id={id} inputMode="decimal" value={fee} onChange={e => onFee(e.target.value)}
          placeholder={bank.fee === null ? "Enter fee" : String(bank.fee)} aria-invalid={!!fee && bank.fee === null} />
        {fee && <button type="button" onClick={() => onFee("")}>Reset fee</button>}
        <p aria-live="polite">{fee && bank.fee === null ? "Enter a valid fee." :
          bank.net === null ? (bank.fee === null ? "Confirm the inward fee with your bank." : "The fee exceeds the credit.") :
          fee ? "Updated bank credit " + inr(bank.net) : "Default fees are for personal accounts. Business terms may differ."}</p>
      </div>
      {(() => {
        const lines = providerFacts(bank.slug, { from, to: "INR" })?.limits?.lines;
        if (!lines?.length) return null;
        return (
          <div className={ui.wrap}>
            <TransferLimits limits={extractTransferLimits(lines, { from, to: "INR", amount })} />
          </div>
        );
      })()}
      <History bank={bank} currency={from} />
      <p>Rates from <a href={row.source.url} target="_blank" rel="noreferrer">TTBuy Rates <ArrowUpRight size={12} aria-hidden /></a>
        {bank.checked && <> · Fee schedule checked {bank.checked}</>}</p>
    </div>
  </aside>;
}
