"use client";

import { useId, useState, type ReactNode } from "react";
import { ArrowUpRight, Coins } from "lucide-react";
import type { TTBank, WireQuote } from "../../lib/bank-tt";
import styles from "../app/price-check.module.css";
import s from "./bank-tt.module.css";

const rupees = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR" });
const inr = (n: number) => rupees.format(n);
const day = (date: string) => new Date(date).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });

function History({ bank, currency }: { bank: TTBank; currency: string }) {
  const [range, setRange] = useState(30);
  const [cursor, setCursor] = useState<number | null>(null);
  const id = useId();
  const series = bank.history.slice(-range);
  if (series.length < 2) return null;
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

export function WireDetails({ row, from, identity, rateAlerts }: {
  row: WireQuote; from: string; identity: ReactNode; rateAlerts: ReactNode;
}) {
  const { bank } = row;
  const { latest } = bank;
  return <aside id="price-selected-provider" tabIndex={-1} className={styles.selectedPanel} data-detail="Bank" aria-label="Selected bank">
    <div className={styles.quoteHero} data-priced>
      {identity}
      <dl className={`${styles.selectedMetrics} ${s.metrics}`}>
        <div><dt>TT buying rate</dt><dd>1 {from} = ₹{latest.rate.toFixed(4)}</dd></div>
        <div><Coins size={17} aria-hidden /><dt>Inward fee</dt><dd>{bank.fee === null ? "Unknown" : inr(bank.fee)}</dd></div>
      </dl>
      <p className={s.explanation}>
        This rate applies to funds reaching {bank.name}. We can’t confirm the final payout because
        {bank.fee === null ? " sender, intermediary and receiving bank fees are unknown." : " sender and intermediary fees are unknown."}
      </p>
      {rateAlerts}
    </div>
    <div className={s.root}>
      <div className={s.flex}>
        <span data-stale={row.older}>{row.older ? "Older rate · " : ""}{day(latest.date)} {latest.date.slice(0, 4)} {latest.time && "· " + latest.time + " IST"}</span>
      </div>
      <History bank={bank} currency={from} />
      <p>Latest rate from <a href={row.source.url} target="_blank" rel="noreferrer">{row.source.label} <ArrowUpRight size={12} aria-hidden /></a>
        {latest.source && bank.history.some(point => !point.source) && <> · Earlier rates via <a href="https://ttbuyrates.rakshithnettar.com/about" target="_blank" rel="noreferrer">TTBuy Rates</a></>}
        {bank.checked && <> · Fee schedule checked {bank.checked}</>}</p>
    </div>
  </aside>;
}
