"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowRight, ArrowUpRight, ChevronDown } from "lucide-react";
import { currencies, priceParams, validRoute, type Segment } from "../../lib/fx-insights";
import type { ProviderHistory, ProviderHistoryDays } from "../../lib/provider-history";
import type { Source } from "../../lib/market-benchmark";
import { providerBenchmarks } from "../../lib/provider-benchmarks";
import { ProviderLogo } from "../app/provider-logo";
import styles from "./benchmark-explorer.module.css";

const initial = { from: "USD", to: "INR", amount: 1000, profile: "personal" as Segment, days: 30 as ProviderHistoryDays };
const date = (value: string) => new Date(value + "T00:00:00Z").toLocaleDateString("en-GB", { timeZone: "UTC", day: "numeric", month: "short" });
const percent = (gap: number) => (Math.abs(gap) < .005 ? 0 : gap).toFixed(2) + "%";

export function BenchmarkExplorer() {
  const [query, setQuery] = useState(initial);
  const [basis, setBasis] = useState<Source>("live_public");
  const [error, setError] = useState("");
  const [result, setResult] = useState<{ query: typeof initial; data: ProviderHistory | null }>();
  useEffect(() => {
    const controller = new AbortController();
    const params = new URLSearchParams({ ...query, amount: String(query.amount), days: String(query.days) });
    async function read() {
      try {
        const response = await fetch("/api/prices/provider-history?" + params, { signal: controller.signal });
        if (!response.ok) throw new Error("No history");
        const data: ProviderHistory = await response.json();
        if (data.from !== query.from || data.to !== query.to || data.profile !== query.profile ||
            data.requested !== query.amount || !Array.isArray(data.days)) throw new Error("Unexpected history");
        if (!controller.signal.aborted) setResult({ query, data });
      } catch {
        if (!controller.signal.aborted) setResult({ query, data: null });
      }
    }
    void read();
    return () => controller.abort();
  }, [query]);

  return <section className={styles.explorer} aria-label="Historical payout comparison">
    <form className={styles.controls} onSubmit={event => {
      event.preventDefault();
      const form = new FormData(event.currentTarget);
      const next = { from: String(form.get("from")), to: String(form.get("to")), amount: Number(form.get("amount")),
        profile: form.get("profile") as Segment, days: Number(form.get("days")) as ProviderHistoryDays };
      if (!validRoute(next)) { setError("Choose different currencies and an amount between 1 and 10,000,000."); return; }
      setError("");
      setQuery(next);
    }}>
      {(["from","to"] as const).map(key => <label key={key}>{key === "from" ? "From" : "To"}
        <select name={key} defaultValue={query[key]}>{currencies.map(code => <option key={code}>{code}</option>)}</select>
      </label>)}
      <label>Send amount<input name="amount" type="number" inputMode="decimal" required min="1" max="10000000" step="0.01" defaultValue={query.amount} /></label>
      <label>Profile<select name="profile" defaultValue={query.profile}>
        <option value="personal">Personal</option><option value="freelancer">Freelancer</option><option value="business">Business</option>
      </select></label>
      <label>Period<select name="days" defaultValue={query.days}>{[7,30,90].map(n => <option key={n} value={n}>{n} days</option>)}</select></label>
      <button className={styles.primary}>Compare <ArrowRight size={16} aria-hidden /></button>
    </form>
    {error && <p role="alert">{error}</p>}
    <div className={styles.toolbar}>
      <div role="group" aria-label="Price source">
        {(["live_public", "published"] as const).map(value => <button key={value} type="button"
          aria-pressed={basis === value} onClick={() => setBasis(value)}>{value === "live_public" ? "Public quotes" : "Fee estimates"}</button>)}
      </div>
      <Link href={"/prices?" + priceParams(query, query.profile)}>Compare today <ArrowRight size={15} aria-hidden /></Link>
    </div>
    <div aria-live="polite" aria-busy={result?.query !== query}>
      {result?.query !== query ? <p role="status">Loading recorded prices…</p>
        : !result.data ? <p role="status">Price history is temporarily unavailable. <button className={styles.retry} onClick={() => setQuery({ ...query })}>Try again</button></p>
        : <BenchmarkResults history={result.data} basis={basis} key={basis + JSON.stringify(query)} />}
    </div>
    <details className={styles.method}>
      <summary>How to read these figures</summary>
      <p>Each gap is the daily mid-market value minus the quoted payout, divided by the mid-market value. A negative gap means the quote was higher. We show the median after two observed days.</p>
      <p>Each provider contributes at most one price per UTC day for this amount and profile. We require a recorded fee, a source link and a daily reference. We leave missing days blank and list providers with more observed days first.</p>
      <p>Public calculator quotes and estimates from published fees are separate. Methods, offers, eligibility and check times can vary. These figures describe historical prices. They cannot tell you whether a transfer arrived or how long it took.</p>
    </details>
  </section>;
}

export function BenchmarkResults({ history, basis }: { history: ProviderHistory; basis: Source }) {
  const { rows, daysObserved, exact } = providerBenchmarks(history, basis);
  const money = new Intl.NumberFormat("en-US", { style: "currency", currency: history.to, maximumFractionDigits: 2 });
  const label = history.requested.toLocaleString("en-US") + " " + history.from + " → " + history.to;
  return <>
    <header className={styles.report}>
      <h2>{label}</h2>
      <p>{history.profile} · {daysObserved} of {history.days.length} days observed</p>
    </header>
    {!rows.length ? <div className={styles.empty}>
      <strong>{!exact ? "No history for this exact amount." : basis === "live_public" ? "No public quotes meet these criteria." : "No fee estimates meet these criteria."}</strong>
      <p>{history.amounts.length > 0 ? "Amounts with recorded history in " + history.from + " include " + history.amounts.map(n => n.toLocaleString("en-US")).join(", ") + "." : "Try a longer period or another currency pair."}</p>
    </div> : <div className={styles.list}>
      {rows.map(row => {
        const seen = new Set(row.readings.map(r => r.date));
        return <details key={row.slug}>
          <summary>
            <span className={styles.provider}><ProviderLogo slug={row.slug} name={row.name} size={32} />{row.name}</span>
            <span className={styles.trend}>
              <small>{row.readings.length} of {history.days.length} days</small>
              <span aria-hidden>{history.days.map(day => <i key={day.date} data-seen={seen.has(day.date)} />)}</span>
            </span>
            <span><small>Median gap</small>{row.medianGap === null ? "—" : percent(row.medianGap)}</span>
            <span><small>Last payout · {date(row.latest.date)}</small>{money.format(row.latest.payout)}</span>
            <ChevronDown size={17} aria-hidden />
          </summary>
          <table>
            <caption className="sr-only">{row.name} daily prices in {history.to}. Dates link to provider sources.</caption>
            <thead><tr><th>Source (UTC)</th><th>Mid-market</th><th>Payout</th><th>Gap</th></tr></thead>
            <tbody>{row.readings.slice().reverse().map(r => <tr key={r.date}>
              <th scope="row"><a href={r.source} target="_blank" rel="noopener noreferrer" aria-label={row.name + " source for " + r.date}>{date(r.date)} <ArrowUpRight size={12} aria-hidden /></a></th>
              <td>{money.format(r.reference)}</td><td>{money.format(r.payout)}</td><td>{percent(r.gap)}</td>
            </tr>)}</tbody>
          </table>
        </details>;
      })}
    </div>}
  </>;
}
