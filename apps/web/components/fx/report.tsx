"use client";

import { useState, useRef, type ReactNode } from "react";
import Link from "next/link";
import { Download, Expand, X, ChevronDown, Search, ArrowUpRight, Info, Table2, ChartLine, ArrowRight } from "lucide-react";
import type { ProviderHistory } from "../../lib/provider-history";
import { fmt, summarize, observationsCsv, type BasisFilter, type Insights } from "../../lib/fx-insights";
import { extractTransferLimits } from "../../lib/format-provider-facts";
import { providerFacts } from "../../lib/provider-facts";
import { ProviderLogo } from "../app/provider-logo";
import { PayoutPlot, PayoutValues, dateLabel, amountLabel, type Compare } from "./plot";
import s from "./fx.module.css";
import h from "./history.module.css";

function download(history: ProviderHistory, report: Insights) {
  const url = URL.createObjectURL(new Blob([observationsCsv(history,report)], { type: "text/csv;charset=utf-8" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = ["Railor",history.profile,history.from,history.to,history.amount,history.days.at(-1)?.date].join("-") + ".csv";
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}


function TransferLimits({slug, history}: {slug:string; history:ProviderHistory}) {
  const lines = providerFacts(slug.replace(/^market:/i, ""), history)?.limits?.lines;
  if (!lines?.length) return <>—</>;
  const {min,max} = extractTransferLimits(lines, history);
  if (!min && !max) return <>—</>;
  const title = typeof min?.amount==="number" && typeof max?.amount==="number" && min.currency===max.currency
    ? min.formatted+" – "+max.formatted
    : max ? (typeof max.amount==="number" ? "Up to " : "")+max.formatted
    : (typeof min?.amount==="number" ? "From " : "")+min?.formatted;
  return <details>
    <summary>{title}{max?.qualifier?.startsWith("/") ? " "+max.qualifier : ""} <ChevronDown size={13}/></summary>
    {min && <div>Minimum · {min.formatted}{min.qualifier && " · "+min.qualifier}</div>}
    {max && <div>Maximum · {max.formatted}{max.qualifier && " · "+max.qualifier}</div>}
  </details>;
}

function ChartCard({ history, report, provider, onPick, days, onDays, externalRange }: {
  externalRange?: boolean;
  history: ProviderHistory; report: Insights; provider: Insights["stats"][number]; onPick: (slug:string)=>void;
  days: number; onDays: (days:7|30|90)=>void;
}) {
  const { latest } = provider;
  // A change of price source is not a price move. Keep the selector global,
  // but use one basis for the trace, its daily leader and both ends of the delta.
  const observations = provider.observations.filter(q=>q.basis===latest.basis);
  const series = {...report, days:report.days.map(d=>({
    ...d, rows:d.rows.filter(q=>q.basis===latest.basis),
  }))};
  const [compare,setCompare] = useState<Compare>("mid");
  const [table,setTable] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  const [expanded,setExpanded] = useState(false);
  const delta = observations.length > 1 ? latest.payout-observations[0]!.payout : null;
  const peak = series.days.find(d=>d.date===latest.date)!.rows;
  const leader = peak[0]!;
  const gap = leader.payout-latest.payout;
  const Plot = table ? PayoutValues : PayoutPlot;
  const plot = <Plot key={[latest.slug,compare,days,latest.date,latest.basis,history.amount].join("/")}
    report={series} slug={latest.slug} name={latest.name} currency={history.to} compare={compare}/>;
  const legend = <div className={h.legend}>
    <label className={h.picker}>
      <span aria-hidden="true" className={h.brand}><ProviderLogo localOnly slug={latest.slug} name={latest.name} size={28} loading="eager"/></span>
      <strong aria-hidden="true">{latest.name}</strong><ChevronDown size={15} aria-hidden="true"/>
      <select aria-label="Trace a provider" value={latest.slug} onChange={e=>onPick(e.target.value)}>
        {report.stats.map(p=><option key={p.latest.slug} value={p.latest.slug}>{p.latest.name}</option>)}
      </select>
    </label>
    <label className={h.picker} data-reference={compare}>
      <span aria-hidden="true">{compare==="mid"?"Mid-market":compare==="best"?"Highest payout":"No comparison"}</span>
      <ChevronDown size={14} aria-hidden="true"/>
      <select aria-label="Compare against" value={compare} onChange={e=>setCompare(e.target.value as Compare)}>
        <option value="mid">Mid-market</option><option value="best">Highest payout</option><option value="none">No comparison</option>
      </select>
    </label>
  </div>;
  const tools = (inDialog:boolean) => <div className={h.tools}>
    {!externalRange && !inDialog && <div className={s.range}>{([7,30,90] as const).map(d=>
      <button key={d} type="button" aria-label={d+" days"} aria-pressed={days===d} onClick={()=>onDays(d)}>{d}D</button>)}</div>}
    <div className={h.views} role="group" aria-label="Payout history view">
      <button type="button" aria-pressed={!table} title="Payout chart" aria-label="Payout chart" onClick={()=>setTable(false)}><ChartLine size={16}/></button>
      <button type="button" aria-pressed={table} title="Daily values" aria-label="Daily values" onClick={()=>setTable(true)}><Table2 size={16}/></button>
    </div>
    {inDialog
      ? <button className={s.icon} aria-label="Close chart" onClick={()=>dialog.current?.close()}><X size={19}/></button>
      : <button className={s.icon} aria-label="Expand chart" title="Expand chart" onClick={()=>{setExpanded(true);dialog.current?.showModal();}}><Expand size={16}/></button>}
  </div>;
  const content = (inDialog:boolean) => <>
    {!externalRange && <h2 className={h.historical}>Payout history</h2>}
    <div className={h.toolbar} data-range={!externalRange && !inDialog}>{legend}{tools(inDialog)}</div>
    <div className={h.summary} aria-live="polite" aria-atomic="true">
      <div className={h.value} key={latest.slug}>
        <strong>{amountLabel(latest.payout)}</strong> <b>{history.to}</b>
        {delta !== null && <span className={s.delta} data-down={delta<0}>{delta>0?"+":""}{amountLabel(delta)} ({(delta/observations[0]!.payout*100).toFixed(2)}%)</span>}
      </div>
      <small>{fmt(history.amount)} {history.from} sent · {delta !== null && dateLabel(observations[0]!.date)+" – "}{dateLabel(latest.date)} · {latest.basis==="published"?"Published fees":"Public quote"}</small>
    </div>
    {plot}
    <div className={h.outcome}>
      <div>
        <span aria-hidden="true" className={h.brand}><ProviderLogo localOnly slug={gap>0?leader.slug:latest.slug} name={gap>0?leader.name:latest.name} size={22}/></span>
        <span>{peak.length===1 ? <>No other {latest.basis==="published"?"fee estimates":"public quotes"} on {dateLabel(latest.date)}</> :
          gap>0 ? <><b>{leader.name}</b> offered <b>{amountLabel(gap)} {history.to} more</b> on {dateLabel(latest.date)}</> :
          <><b>{latest.name}</b> {peak[1]?.payout===latest.payout ? "tied for first" : "ranked first"} of {peak.length} on {dateLabel(latest.date)}</>}</span>
      </div>
      {gap>0 && <button className={s.textLink} onClick={()=>onPick(leader.slug)}>View {leader.name} <ArrowRight size={14}/></button>}
    </div>
  </>;
  return <section className={s.chart+" "+h.chart} aria-label="Payout history">
    {content(false)}
    <dialog className={s.expanded+" "+h.dialog} ref={dialog} onClose={()=>setExpanded(false)} aria-label="Expanded payout chart">
      {expanded && content(true)}
    </dialog>
  </section>;
}

type Props = {
  history?: ProviderHistory; status: ReactNode; canExport: boolean; onAmount: (value: number) => void; days:7|30|90; onDays:(d:7|30|90)=>void;
  side?: ReactNode; source?: BasisFilter; focus?: string;
};
export function Report({history,status,canExport,onAmount,days,onDays,side,source,focus}:Props) {
  const [filter,setFilter] = useState<BasisFilter>(source ?? "both");
  const [slug,setSlug] = useState(focus ?? "");
  const [showAll,setShowAll] = useState(false);
  const [search,setSearch] = useState("");
  const chart = useRef<HTMLDivElement>(null);
  if (!history) return <>
    <div key="comparison" className={side ? s.split : s.full} ref={chart}>
      <section className={s.loading} role="status">{status}</section>{side}
    </div>
  </>;
  const report = summarize(history,source ?? filter);
  const latest = report.stats[0]?.latest.date;
  // Prefer a well-observed provider with a price on the latest day.
  const selected = report.stats.find(p=>p.latest.slug===slug) ?? report.stats.filter(p=>p.latest.date===latest)
    .sort((a,b)=>b.observations.length-a.observations.length)[0];
  const matches = report.stats.filter(p=>p.latest.name.toLowerCase().includes(search.toLowerCase().trim()));
  const rows = showAll ? matches : matches.slice(0,6);
  return <>
    {status ? <div className={s.notice} role="status">{status} Showing {days} days.</div> : history.amount !== history.requested && <div className={s.notice}>No historical quotes for {fmt(history.requested)} {history.from}. History shows {fmt(history.amount)} {history.from}, the nearest recorded amount.
      <button onClick={()=>onAmount(history.amount)}>Use this amount</button></div>}
    <div key="comparison" className={side ? s.split : s.full} ref={chart}>
      {selected ? <ChartCard history={history} report={report} provider={selected} onPick={setSlug} days={days} onDays={onDays} externalRange={!!source}/> :
        <section className={s.panel}>
          <h2>No matching quotes</h2><p>Try another source, transfer amount or date range for {history.from} → {history.to}.</p>
          <div className={s.row}>{([7,30,90] as const).map(d=><button className={s.chip} key={d} aria-pressed={days===d} onClick={()=>onDays(d)}>{d} days</button>)}
          {!source && filter!=="both" && <button className={s.chip} onClick={()=>setFilter("both")}>All sources</button>}</div>
        </section>}
      {side}
    </div>
    <section className={s.providers+" "+h.providers}>
      <div className={s.between}>
        <div><h2>Provider history</h2><small>{report.stats.length} {report.stats.length===1?"provider":"providers"} · {report.covered} of {days} days recorded</small></div>
        <div className={s.row}>
          {(report.stats.length>5 || search) && <label className={s.search}><Search size={15}/><input type="search" aria-label="Find a provider" placeholder="Find provider" value={search} onChange={e=>setSearch(e.target.value)}/></label>}
          {!source && <select className={s.control} aria-label="Quote sources" value={filter} onChange={e=>{setSearch("");setFilter(e.target.value as BasisFilter);}}>
            <option value="both">All sources</option><option value="live_public">Public quotes</option><option value="published">Published fees</option>
          </select>}
          {!source && history.amounts.length>1 && <select className={s.control} aria-label="Recorded amounts" value={history.amount} onChange={e=>onAmount(Number(e.target.value))}>
            {[...new Set([history.amount,...history.amounts])].filter(a=>a>=1 && a<=10000000).map(a=><option key={a} value={a}>{fmt(a)} {history.from}</option>)}
          </select>}
          {canExport ? <button className={s.chip} disabled={!selected} onClick={()=>download(history,report)}><Download size={15}/>Export CSV</button> :
          <Link className={s.chip} href="/app/upgrade"><Download size={15}/>Upgrade to export</Link>}
        </div>
      </div>
      {!!rows.length && <div className={s.table} tabIndex={0} role="region" aria-label="Provider comparisons">
        <table><thead><tr><th>Provider</th><th>Payout · {history.to}</th><th>Avg. cost</th><th>Transfer limits</th><th>Days highest</th><th>Last quote</th></tr></thead>
          <tbody>{rows.map(({latest:q,mean,leads,contested})=>
            <tr key={q.slug} data-active={selected?.latest.slug===q.slug}>
              <td><button aria-pressed={selected?.latest.slug===q.slug} onClick={()=>{
                setSlug(q.slug); if ((chart.current?.getBoundingClientRect().top ?? 0)<0) chart.current?.scrollIntoView({block:"start"});
              }}><span className={h.brand} aria-hidden="true"><ProviderLogo localOnly slug={q.slug} name={q.name} size={28}/></span><span>{q.name}{!source && <small>{q.basis==="published"?"Published fees":"Public quote"}</small>}</span></button></td>
              <td><b>{amountLabel(q.payout)}</b><span className={s.mobileLabel} aria-hidden="true">{history.to}</span></td>
              <td><span className={s.mobileLabel} aria-hidden="true">Avg. cost</span>{mean===null?"—":(mean/100).toFixed(2)+"%"}</td>
              <td className={h.limits}><span className={s.mobileLabel} aria-hidden="true">Transfer limits</span><TransferLimits slug={q.slug} history={history}/></td>
              <td><span className={s.mobileLabel} aria-hidden="true">Days highest</span>{contested ? <span className={s.wins}><span><i style={{width:(100*leads/contested)+"%"}}/></span>{leads} / {contested}</span> : "—"}</td>
              <td><span className={s.mobileLabel} aria-hidden="true">Last quote</span>{dateLabel(q.date)} {q.url && /^https?:\/\//i.test(q.url) && <a href={q.url} target="_blank" rel="noopener noreferrer" aria-label={"Source for "+q.name}><ArrowUpRight size={14}/></a>}</td>
            </tr>)}</tbody>
        </table>
      </div>}
      {matches.length>6 && <button className={s.showMore} aria-expanded={showAll} onClick={()=>setShowAll(!showAll)}>
        {showAll ? "Show fewer providers" : "Show all "+matches.length+" providers"}
      </button>}
      {rows.length===0 && search && <p className={s.note}>No provider matches this name.</p>}
      <details className={s.details}><summary><Info size={14}/> How to read these prices</summary>
        <p>The chart follows the source of the latest price. It compares the first and last observations from that source and leaves gaps on missing days. Use the arrow keys or switch to Daily values to inspect a date.</p>
        <p>Average cost measures the percentage below the mid-market payout on days with a reference. Days highest includes ties and only counts days when another provider had the same type of price.</p>
        <p>Quotes are daily UTC snapshots. Offers, timing and eligibility can differ. Historical figures exclude market estimates and private receipts.</p>
      </details>
    </section>
  </>;
}
