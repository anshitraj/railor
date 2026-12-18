"use client";

import { useEffect, useMemo, useState } from "react";
import { ArrowDownRight, ArrowUpRight, ChevronLeft, ChevronRight, RefreshCw } from "lucide-react";
import type { ProviderHistory, ProviderHistoryDay } from "../../lib/provider-history";
import { providerIdentity } from "../../lib/price-display";
import { formatCurrencyMoney } from "../../lib/format-provider-facts";
import { ChartSkeleton } from "../loaders";
import { ProviderLogo } from "../app/provider-logo";
import { dateLabel, formatRate, ProviderHistoryPlot } from "./provider-history-chart";
import s from "./provider-history.module.css";

const ranges = [1, 7, 30] as const;
type Range = (typeof ranges)[number];
type Metric = "Payout" | "FX rate";
type Provider = { providerSlug: string; providerName: string };
type Props = Provider & { from: string; to: string; amount: number; profile?: string };

export function PriceHistoryTabs({ from, to, amount, profile = "personal", ...provider }: Props) {
  // One set of daily observations keeps the recorded amount consistent across ranges.
  const query = new URLSearchParams({ from, to, amount: String(amount), profile, days: "30" }).toString();
  const [response, setResponse] = useState<{ query: string; data?: ProviderHistory; error?: string }>();
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    void fetch("/api/prices/provider-history?" + query, { signal: controller.signal }).then(async res => {
      const body = await res.json();
      if (!res.ok || !Array.isArray(body.days)) throw new Error(body.error ?? "Couldn’t load recorded prices.");
      if (!controller.signal.aborted) setResponse({ query, data: body });
    }).catch(error => {
      if (!controller.signal.aborted) setResponse({ query, error: error.message });
    });
    return () => controller.abort();
  }, [query, retry]);

  if (response?.query !== query) return <ChartSkeleton label="Loading provider history" />;
  if (!response.data) return <div className={s.empty} role="status">{response.error}
    <button type="button" onClick={() => { setResponse(undefined); setRetry(n => n + 1); }}><RefreshCw size={14} />Try again</button>
  </div>;
  return <HistoryView key={query} data={response.data} {...provider} />;
}

export function recordedQuote(day: ProviderHistoryDay, slug: string) {
  return day.quotes.find(q => q.providerSlug === slug) ??
    day.quotes.find(q => providerIdentity(q.providerSlug) === providerIdentity(slug));
}

export function historySeries(data: ProviderHistory, slug: string, metric: Metric, range: Range) {
  // Compare adjacent UTC snapshots for 1D. Never fill a gap with another provider's quote.
  const days = data.days.slice(range === 1 ? -2 : -range);
  const quotes = days.map(day => recordedQuote(day, slug));
  const values = quotes.map(q => {
    const value = metric === "Payout" ? q?.recipientAmount : q?.rate;
    return value != null && Number.isFinite(value) && value > 0 ? value : null;
  });
  const recorded = values.filter((v): v is number => v != null);
  return {
    dates: days.map(d => d.date), quotes, values,
    first: values.findIndex(v => v != null),
    last: values.reduce<number>((prev, v, i) => v == null ? prev : i, -1),
    stats: recorded.length > 1 ? {
      Low: Math.min(...recorded),
      Average: recorded.reduce((sum, v) => sum + v, 0) / recorded.length,
      High: Math.max(...recorded),
    } : null,
  };
}

export function HistoryView({ data, providerSlug, providerName }: Provider & { data: ProviderHistory }) {
  const [range, setRange] = useState<Range>(30);
  const [metric, setMetric] = useState<Metric>("Payout");
  const [inspected, setInspected] = useState<number | null>(null);
  const { dates, quotes, values, first, last, stats } = useMemo(
    () => historySeries(data, providerSlug, metric, range), [data, providerSlug, metric, range]);
  const payout = metric === "Payout";
  const format = (v: number) => payout ? formatCurrencyMoney(v, data.to) : formatRate(v);
  const index = inspected ?? last;
  const date = dates[index];
  const value = values[index];
  const start = values[first];
  const change = value != null && start != null && index > first ? (value / start - 1) * 100 : null;
  const price = value == null ? "No record" : format(value);
  const fee = (q: (typeof quotes)[number]) => q?.fee != null ? formatCurrencyMoney(q.fee, q.feeCurrency ?? data.from) : null;

  const selectedFee = payout && fee(quotes[index]);
  return <section className={s.history} aria-label="Provider price history">
    <div className={s.header}>
      <div className={s.provider}>
        <ProviderLogo slug={providerSlug} name={providerName} size={28} />
        <h2>{providerName}</h2>
      </div>
      <div role="group" className={s.metric} aria-label="History view">
        {(["Payout", "FX rate"] as const).map(m => <button key={m} type="button" aria-pressed={metric === m}
          onClick={() => { setMetric(m); setInspected(null); }}>{m}</button>)}
      </div>
    </div>
    {data.amount !== data.requested && <p className={s.notice}>Closest recorded amount to {formatCurrencyMoney(data.requested, data.from)}. Showing quotes for {formatCurrencyMoney(data.amount, data.from)}.</p>}
    {last >= 0 && <div className={s.readout}>
      <div>
        <strong>{price}</strong>
        {change != null && <span className={s.change} data-down={change < 0} title={"Since " + dateLabel(dates[first]!)}>
          {change < 0 ? <ArrowDownRight size={15}/> : change > 0 ? <ArrowUpRight size={15}/> : null}
          {change > 0 ? "+" : ""}{change.toFixed(2)}%
        </span>}
      </div>
      <p>{payout ? <>{formatCurrencyMoney(data.amount, data.from, { trimZeroCents: true })} {data.from} → {data.to} after fees</>
        : <>{data.to} per 1 {data.from}</>}
        {change != null && <> · vs {dateLabel(dates[first]!)}</>}
      </p>
    </div>}
    <div className={s.tools}>
      <div role="group" className={s.range} aria-label="History range">
        {ranges.map(n => <button key={n} type="button" aria-pressed={range === n}
          onClick={() => { setRange(n); setInspected(null); }}>{n}D</button>)}
      </div>
      {date && <div className={s.date}>
        <button type="button" aria-label="Previous day" disabled={index === 0} onClick={() => setInspected(index - 1)}><ChevronLeft size={16}/></button>
        <time dateTime={date}>{dateLabel(date)}, {date.slice(0,4)}</time>
        <button type="button" aria-label="Next day" disabled={index === dates.length - 1} onClick={() => setInspected(index + 1)}><ChevronRight size={16}/></button>
      </div>}
    </div>
    {date ? <>
      <ProviderHistoryPlot dates={dates} values={values} index={index} onSelect={setInspected}
        description={[date, providerName, price, selectedFee && selectedFee + " fee"].filter(Boolean).join(", ")} />
      {stats && <dl className={s.stats} aria-label="Selected period">
        {Object.entries(stats).map(([label, amount]) => <div key={label}><dt>{label}</dt><dd>{format(amount)}</dd></div>)}
      </dl>}
      <div className={s.footer}>
        <p>{range === 1 ? "Today and yesterday in UTC" : "Daily quotes in UTC"}{values.includes(null) && " · Gaps indicate missing quotes"}</p>
        <details className={s.records}>
          <summary>View daily prices</summary>
          <table><thead><tr><th scope="col">Date</th>{payout && <th scope="col">Fee</th>}<th scope="col">{metric} ({data.to})</th></tr></thead>
            <tbody>{dates.map((day, i) => <tr key={day}>
              <th scope="row">{dateLabel(day)}</th>
              {payout && <td>{fee(quotes[i]) ?? "—"}</td>}
              <td>{values[i] == null ? "—" : format(values[i]!)}</td>
            </tr>).reverse()}</tbody>
          </table>
        </details>
      </div>
    </> : <div className={s.empty} role="status">No {payout ? "payouts" : "exchange rates"} recorded for {providerName} in this period.</div>}
  </section>;
}
