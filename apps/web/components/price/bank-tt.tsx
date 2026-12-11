"use client";

import { useEffect, useId, useState } from "react";
import { ArrowUpRight, ChevronDown } from "lucide-react";
import { ttAmount, ttComparison, ttCurrencies, type TTBank, type TTCurrency } from "../../lib/bank-tt";
import { ProviderLogo } from "../app/provider-logo";
import { CountryFlag } from "../marketing/country-flag";

import s from "./bank-tt.module.css";

const rupees = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR" });
const inr = (n: number) => rupees.format(n);
const day = (date: string) => new Date(date).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });
type Row = ReturnType<typeof ttComparison>[number];

function History({ bank, banks, currency, select }: { bank: TTBank; banks: TTBank[]; currency: string; select: (slug: string) => void }) {
  const [range, setRange] = useState(30);
  const [cursor, setCursor] = useState<number | null>(null);
  const id = useId();
  useEffect(() => setCursor(null), [bank.slug]);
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
      <div className={s.bankPicker}>
        <select aria-label="Bank for rate history" value={bank.slug} onChange={e => select(e.target.value)}>
          {banks.map(b => <option key={b.slug} value={b.slug}>{b.name}</option>)}
        </select>
        <ChevronDown size={14}/>
      </div>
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

function BankRow({ row, active, select }: { row: Row; active: boolean; select: () => void }) {
  return <button className={s.row} aria-pressed={active} onClick={select}>
    <span className={s.name}><ProviderLogo slug={row.slug} name={row.name} size={32} loading="eager" localOnly />
      <span>{row.name}<small>{day(row.latest.date)} {row.latest.time && `· ${row.latest.time} IST`}</small></span>
    </span>
    <span><small>TT buy </small>₹{row.latest.rate.toFixed(4)}</span>
    <span><small>Fee </small>{row.fee === null ? "Unknown" : inr(row.fee)}</span>
    <strong>{row.net !== null ? inr(row.net) : inr(row.gross)}
      {row.net === null && <small>{row.fee === null ? "Before fees" : "Fee exceeds credit"}</small>}
    </strong>
  </button>;
}

export function BankTT({ from, to, amount }: { from: string; to: string; amount: number }) {
  const currency = ttCurrencies.find(c => c === from);
  if (!currency || to !== "INR" || !ttAmount(String(amount))) return null;
  return <ReceivingBanks currency={currency} amount={amount} />;
}

function ReceivingBanks({ currency, amount }: { currency: TTCurrency; amount: number }) {
  const [expanded, setExpanded] = useState(false);
  const [selected, setSelected] = useState("");
  const [fees, setFees] = useState<Record<string,string>>({});
  const [result, setResult] = useState<{ banks: TTBank[]; today: string }>();
  const [retry, setRetry] = useState(0);
  const id = useId();
  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      try {
        const response = await fetch("/api/prices/bank-tt", { signal: controller.signal });
        if (!response.ok) throw new Error();
        const { data, today } = await response.json();
        if (!controller.signal.aborted) setResult({ banks: data[currency], today });
      } catch {
        if (!controller.signal.aborted) setResult({ banks: [], today: "" });
      }
    }
    void load();
    const timer = setInterval(load, 3600000);
    return () => { controller.abort(); clearInterval(timer); };
  }, [currency, retry]);

  const rows = ttComparison(result?.banks ?? [], amount, fees);
  const bank = rows.find(r => r.slug === selected) ?? rows[0];
  if (!result) return <p className={s.note} role="status">Checking Indian bank rates…</p>;
  if (!bank) return <p className={s.note}>Bank TT rates unavailable. <button onClick={() => { setResult(undefined); setRetry(n => n + 1); }}>Retry</button></p>;
  const latest = rows.reduce((d, r) => r.latest.date > d ? r.latest.date : d, "");
  const stale = Date.parse(result.today) - Date.parse(latest) > 3 * 86400000;
  const ranked = rows.filter(r => r.ranked);
  const preview = ranked.slice(0, 3);
  function showHistory(slug: string) {
    setSelected(slug);
    setExpanded(true);
    requestAnimationFrame(() => {
      const chart = document.getElementById(id)?.firstElementChild;
      if (chart && chart.getBoundingClientRect().top < 90) chart.scrollIntoView({ block: "start" });
    });
  }

  return <section className={s.root} aria-label="Receiving bank rates">
    <div className={s.heading}>
      <h3><CountryFlag code="IN" size={16}/>Receiving bank rates</h3>
      <span data-stale={stale}>{stale && "Older rates · "}{day(latest)} {latest.slice(0,4)}</span>
    </div>
    <p className={s.description}>If {amount.toLocaleString("en-IN", { maximumFractionDigits: 2 })} {currency} reaches your bank by wire, it converts at its TT buying rate. Sender and intermediary charges are excluded.</p>
    {expanded && <div id={id}>
      <History bank={bank} banks={result.banks} currency={currency} select={setSelected}/>
      <div className={s.fees}>
        <label htmlFor={id+"-fee"}>{bank.name} · Inward fee (INR)</label>
        <input key={bank.slug} id={id+"-fee"} inputMode="decimal" maxLength={15}
          placeholder={bank.fee === null ? "Enter fee" : String(bank.fee)}
          value={fees[bank.slug] ?? ""} onChange={e => { setSelected(bank.slug); setFees({ ...fees, [bank.slug]: e.target.value }); }}/>
        <p aria-live="polite">{fees[bank.slug] && bank.fee === null ? "Enter a valid fee." :
          bank.net === null ? "Before fees · " + inr(bank.gross) : inr(bank.gross) + " − " + inr(bank.fee!) + " = " + inr(bank.net)}</p>
        {bank.feeSource ? <a href={bank.feeSource} target="_blank" rel="noreferrer">Fee schedule · {bank.checked} <ArrowUpRight size={13}/></a> : <p>Confirm the fee with your bank.</p>}
        {fees[bank.slug] && <button onClick={() => setFees({...fees, [bank.slug]: ""})}>Reset fee</button>}
      </div>
    </div>}
    <div className={s.columns}><span>Bank</span><span>TT buy</span><span>Inward fee</span><span>Est. credit</span></div>
    {(expanded ? ranked : preview).map(row => <BankRow key={row.slug} row={row} active={expanded && row.slug === bank.slug}
      select={() => showHistory(row.slug)}/>)}
    {(expanded || !preview.length) && ranked.length < rows.length && <>
      <p className={s.note}>Unranked · Unknown fees, older rates or fees above the credit</p>
      {rows.filter(row => !row.ranked).slice(0, expanded ? rows.length : 3).map(row =>
        <BankRow key={row.slug} row={row} active={expanded && row.slug === bank.slug} select={() => showHistory(row.slug)}/>)}
    </>}
    <button className={s.expand} aria-expanded={expanded} onClick={() => expanded ? setExpanded(false) : showHistory(bank.slug)}>
      {expanded ? "Show fewer banks" : `View all ${rows.length} banks & historical rates`} <ChevronDown size={16}/>
    </button>
    <p className={s.description}>Estimates use standard personal inward fees or your edits. Taxes and account terms may vary. Source <a href="https://ttbuyrates.rakshithnettar.com/about" target="_blank" rel="noreferrer">TTBuy Rates <ArrowUpRight size={12}/></a></p>
  </section>;
}
