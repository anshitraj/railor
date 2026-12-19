"use client";

import Link from "next/link";
import { useId, useRef, useState } from "react";
import { ArrowUpRight, Check, ChevronRight, Download, Info, SlidersHorizontal, X } from "lucide-react";
import { fmt, summarize, type Insights, type WindowDays } from "../../lib/fx-insights";
import { frequentPeers, marketSnapshot, type Source, type Snapshot } from "../../lib/market-benchmark";
import type { ProviderHistory } from "../../lib/provider-history";
import { extractTransferLimits } from "../../lib/format-provider-facts";
import { providerFacts } from "../../lib/provider-facts";
import { ProviderLogo } from "../app/provider-logo";
import { amountLabel, dateLabel } from "./plot";
import { Report } from "./report";
import { Simulator } from "./simulator";
import { saveSheet, snapshotRows } from "./market-export";
import s from "./fx.module.css";
import m from "./market.module.css";

type Row = Snapshot["rows"][number];
type Props = {
  history: ProviderHistory; basis: Source; onBasis: (s: Source)=>void; canExport: boolean;
  days: WindowDays; onDays: (days: WindowDays)=>void; onAmount: (n:number)=>void;
};
const signed = (n: number) => (n>0 ? "+" : "") + fmt(n);
const cost = (n: number | null) => n === null ? "—" : (n/100).toFixed(2) + "%";
const tone = (n: number) => n>0 ? "up" : n<0 ? "down" : "flat";
const safe = (url: string | null) => url && /^https?:\/\//i.test(url) ? url : null;

function providerLimitsFor(slug: string, from: string, to: string, amount: number) {
  const facts = providerFacts(slug, { from, to });
  const lines = facts?.limits?.lines ?? [];
  const summary = lines.length ? extractTransferLimits(lines, { from, to, amount }) : null;
  const parts: string[] = [];
  if (summary?.min) parts.push("Min " + summary.min.formatted);
  if (summary?.max) parts.push("Max " + summary.max.formatted + (summary.max.qualifier ? " " + summary.max.qualifier : ""));
  return {
    text: parts.length ? parts.join(" · ") : null,
    status: summary?.status ?? null,
    delivery: facts?.delivery?.label ?? null,
    feeNote: facts?.fees?.lines[0] ?? null,
  };
}

function PeerPicker({ report, excluded, onChange }: {
  report: Insights; excluded: Set<string>; onChange:(next:Set<string>)=>void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const [draft,setDraft] = useState(excluded);
  const [query,setQuery] = useState("");
  const latest = report.stats[0]?.latest.date;
  const frequent = frequentPeers(report);
  const available = report.stats.filter(p=>p.latest.date===latest && !draft.has(p.latest.slug));
  return <>
    <button className={s.chip} onClick={()=>{ setDraft(excluded); setQuery(""); ref.current?.showModal(); }}>
      <SlidersHorizontal size={15}/>{excluded.size ? "Peers ("+(report.stats.length-excluded.size)+")" : "Choose competitors"}
    </button>
    <dialog ref={ref} className={m.dialog} aria-label="Choose competitors">
      <div className={s.between}><h2>Choose competitors</h2>
        <button aria-label="Close" className={s.icon} onClick={()=>ref.current?.close()}><X size={18}/></button></div>
      <input className={s.control} placeholder="Find a provider" aria-label="Search peers" value={query} onChange={e=>setQuery(e.target.value)}/>
      <div className={m.results}>
        {report.stats.filter(p=>p.latest.name.toLowerCase().includes(query.trim().toLowerCase())).map(({ latest:q,observations })=>
          <label key={q.slug}><input type="checkbox" checked={!draft.has(q.slug)} onChange={()=>{
            const next=new Set(draft);
            if (next.has(q.slug)) next.delete(q.slug); else next.add(q.slug);
            setDraft(next);
          }}/><ProviderLogo localOnly slug={q.slug} name={q.name} size={24}/>{q.name}
            <small>{observations.length}d · {q.date===latest ? "Latest" : dateLabel(q.date)}</small></label>)}
      </div>
      <div className={s.between}>
        <button className={s.textLink} onClick={()=>setDraft(new Set())}>Select all</button>
        {frequent.length===3 && report.stats.length>3 && <button className={s.textLink}
          onClick={()=>setDraft(new Set(report.stats.map(p=>p.latest.slug).filter(slug=>!frequent.includes(slug))))}>
          3 most observed</button>}
        <button className={s.primary} disabled={available.length<2} onClick={()=>{ onChange(draft); ref.current?.close(); }}>
          <Check size={15}/>{available.length<2 ? "Select at least two current peers" : "Apply selection"}</button>
      </div>
    </dialog>
  </>;
}

/** Each column represents one UTC day. Missing or unreferenced dates stay empty. */
function CostTrend({ report, row }: { report: Insights; row: Row }) {
  const fill=useId();
  const [inspect,setInspect]=useState<number>();
  const values = report.days.map(d=>d.rows.find(r=>r.slug===row.slug)?.bps ?? null);
  const costs = values.filter((v):v is number=>v!==null);
  if (costs.length < 2) return <p>Not enough daily references for a trend.</p>;
  const low = Math.min(...costs), high = Math.max(...costs);
  const x = (i:number) => 5 + 350*i/(values.length-1);
  const y = (v:number) => high===low ? 34 : 58 - (v-low)/(high-low)*48;
  const selected=inspect??values.length-1;
  const current=values[selected];
  const label=dateLabel(report.days[selected]!.date)+" · "+(current==null?"No comparable quote":cost(current));
  return <div className={m.spark}>
    <div className={m.inspector} onMouseLeave={()=>setInspect(undefined)}>
    <svg viewBox="0 0 360 68" role="img" aria-label={row.name+" daily cost, "+low+" to "+high+" basis points"}>
      <defs><linearGradient id={fill} x1="0" y1="0" x2="0" y2="1">
        <stop stopColor="currentColor" stopOpacity=".22"/><stop offset="1" stopColor="currentColor" stopOpacity=".01"/>
      </linearGradient></defs>
      {[10,34,58].map(v=><path key={v} d={"M5 "+v+"H355"} stroke="var(--rule)" strokeDasharray="3 3"/>)}
      {values.map((v,i)=>{
        if (v===null) return null;
        const prev=values[i-1];
        return <g key={i}>
          {prev!=null && <>
            <path d={`M${x(i-1)} ${y(prev)} L${x(i)} ${y(v)} V66 H${x(i-1)} Z`} fill={`url(#${fill})`}/>
            <line x1={x(i-1)} y1={y(prev)} x2={x(i)} y2={y(v)} stroke="currentColor" strokeLinecap="round" strokeWidth={1.8}/>
          </>}
          <circle cx={x(i)} cy={y(v)} r={prev==null?2:1.1} fill="currentColor"/>
        </g>;
      })}
      <line x1={x(selected)} y1={4} x2={x(selected)} y2={66} stroke="currentColor" strokeDasharray="2 3" opacity=".6"/>
      {current!=null && <circle cx={x(selected)} cy={y(current)} r="4" stroke="var(--paper)" strokeWidth="1.5" fill="currentColor"/>}
    </svg>
    <input type="range" aria-label={"Inspect daily cost for "+row.name} min={0} max={values.length-1} value={selected}
      aria-valuetext={label} onChange={e=>setInspect(Number(e.target.value))} onBlur={()=>setInspect(undefined)}
      onPointerMove={e=>{const rect=e.currentTarget.getBoundingClientRect();
        setInspect(Math.max(0,Math.min(values.length-1,Math.round((e.clientX-rect.left)*(values.length-1)/rect.width))));}}/>
    </div>
    <small>{dateLabel(report.days[0]!.date)}<span>{label}</span>{dateLabel(report.days.at(-1)!.date)}</small>
  </div>;
}

function Spotlight({ market, report, row, from, currency, amount, onTest }: {
  market:Snapshot; report:Insights; row:Row; from:string; currency:string; amount:number; onTest:()=>void;
}) {
  const change=row.move;
  const previous=row.previous;
  const sameFeeCurrency=previous?.feeCurrency && previous.feeCurrency===row.feeCurrency;
  const feeChanged=sameFeeCurrency && previous?.fee!=null && row.fee!=null && previous.fee!==row.fee;
  const info = providerLimitsFor(row.slug, from, currency, amount);
  return <div className={m.spotlight}>
    <section>
      <div className={s.row}><ProviderLogo localOnly slug={row.slug} name={row.name} size={27}/><h2>{row.name}</h2>
        {safe(row.url) && <a href={row.url!} target="_blank" rel="noreferrer" aria-label={"Source for "+row.name}><ArrowUpRight size={15}/></a>}</div>
      <div className={m.big}>{cost(row.bps)} <span>cost vs mid-market</span>
        {change && <b data-tone={tone(change.changeBps)}>{signed(change.changeBps)} bp</b>}</div>
      <CostTrend key={row.slug} report={report} row={row}/>
    </section>
    <section>
      <div className={s.between}><h3>{change ? change.delta===0 ? "Payout unchanged" :
        "Recipient gets "+amountLabel(Math.abs(change.delta))+" "+currency+(change.delta>0?" more":" less") : "Payout movement"}</h3>
        <small>{change && market.priorDate ? dateLabel(market.priorDate)+" → " : ""}{dateLabel(market.date)} · {currency}</small></div>
      {change ? <>
        <div className={m.components}>
          <span>FX effect<b>{signed(change.fx)}</b></span><i>+</i>
          <span>Other factors<b>{signed(change.relative)}</b></span><i>=</i>
          <span>Net change<b data-direction={tone(change.delta)}>{signed(change.delta)}</b></span>
        </div>
        <p>{row.rankChange ? row.name+(row.rankChange>0 ? " gained " : " lost ")+Math.abs(row.rankChange)+
          (Math.abs(row.rankChange)===1?" place":" places")+" among "+market.matched+" matched providers. " : ""}
          {feeChanged ? "Fee changed from "+fmt(previous.fee!)+" to "+fmt(row.fee!)+" "+row.feeCurrency+"." :
          change.changeBps===0 ? "Cost was steady relative to the market." :
          "After FX, cost "+(change.changeBps>0 ? "rose " : "fell ")+(Math.abs(change.changeBps)/100).toFixed(2)+" percentage points."}</p>
      </> : <p>Daily movement needs consecutive reference rates and at least two matching providers, including {row.name}.</p>}
      {(info.text || info.delivery) && <p>
        {info.text ? <>Transfer limits: <b>{info.text}</b>{info.status === "below_min" ? " (ticket below published min)" : info.status === "above_max" ? " (ticket above published max)" : ""}</> : null}
        {info.text && info.delivery ? " · " : null}
        {info.delivery ? <>Delivery: <b>{info.delivery}</b></> : null}
      </p>}
      <div className={s.row}>
        {market.rows.length>=2 && <button className={s.textLink} onClick={onTest}>Model a new price <ArrowUpRight size={15}/></button>}
        <details key={row.slug} className={m.evidence}>
          <summary>Check quotes</summary>
          <div>{(previous ? [previous,row] : [row]).map(q=>
            <div key={q.date}>
              <b>{dateLabel(q.date)}</b>
              <span>{amountLabel(q.payout)} {currency}</span>
              <span>Fee {q.fee==null?"—":fmt(q.fee)+" "+(q.feeCurrency??"")}</span>
              <span>Rate {q.rate==null?"—":Number(q.rate.toPrecision(7))}</span>
              {safe(q.url) ? <a href={q.url!} target="_blank" rel="noreferrer">Source ↗</a> : <span>No link</span>}
            </div>)}</div>
        </details>
      </div>
    </section>
  </div>;
}

type View = "Market" | "Price simulator" | "History";
export function Market({ history, basis, onBasis, canExport, days, onDays, onAmount }: Props) {
  const [excluded,setExcluded] = useState(new Set<string>());
  const [view,setView] = useState<View>("Market");
  const [focus,setFocus] = useState("");
  const nav = useRef<HTMLDivElement>(null);
  const spot = useRef<HTMLDivElement>(null);
  function openView(next:View) {
    setView(next);
    requestAnimationFrame(()=>nav.current?.scrollIntoView({block:"nearest"}));
  }
  const [expanded,setExpanded] = useState(false);
  const [sort,setSort] = useState<"rank"|"moves">("rank");
  const report = summarize(history,basis);
  const market = marketSnapshot(report, excluded);
  if (!market) {
    const other = basis==="published" ? "live_public" : "published";
    const available = summarize(history,other).covered;
    return <section className={s.panel}>
      <h2>No {basis==="published" ? "published fees" : "public quotes"} for this selection</h2>
      <p>Try a different window or browse routes with recorded prices.</p>
      {!!available && <div><button className={s.chip} onClick={()=>onBasis(other)}>
        View {other==="published" ? "published fees" : "public quotes"} · {available} days</button></div>}
    </section>;
  }
  const peers = market.rows;
  const movers = [...peers].sort((a,b)=>Math.abs(b.move?.changeBps??0)-Math.abs(a.move?.changeBps??0));
  const row = peers.find(q=>q.slug===focus) ?? movers.find(q=>q.move) ?? peers[0]!;
  const excludedIds = new Set([...excluded].map(slug=>slug.toLowerCase().replace(/^market:/,"")));
  const filtered = excluded.size ? { ...history,days:history.days.map(d=>({...d,quotes:d.quotes.filter(q=>
    !excludedIds.has(q.providerSlug.toLowerCase().replace(/^market:/,"")))})) } : history;
  const visible = (sort==="rank" ? peers : movers).slice(0,expanded?undefined:8);
  const sheet = ["Railor",history.from,history.to,history.amount,history.profile,basis,market.date].join("-");
  return <>
    <div className={m.tabs} ref={nav}>
      {(["Market","Price simulator","History"] as const).map(v=><button key={v} aria-pressed={view===v} onClick={()=>openView(v)}>{v}</button>)}
      <span>{market.date} UTC</span>
    </div>
    {market.missingDays>0 && <div className={s.notice} role="status">Last observation {market.missingDays} {market.missingDays===1?"day":"days"} ago. All comparisons use {market.date}.</div>}
    {view==="Market" && <>
    <div className={m.metrics}>
      <div><span>Highest payout · {history.to}</span><b>{peers.length>1?amountLabel(peers[0]!.payout):"—"}</b><small>{peers.length<2 ? "One provider only" : peers.filter(q=>q.rank===1).map(q=>q.name).join(" · ")}</small></div>
      <div><span>Median payout · {history.to}</span><b>{market.medianPayout===null?"—":amountLabel(market.medianPayout)}</b><small>{cost(market.medianGapBps)} vs mid-market</small></div>
      <div><span>Providers</span><b>{peers.length}</b><small>On {dateLabel(market.date)}</small></div>
      <div><span>Days with 2+ providers</span><b>{market.comparableDays} <em>/ {days}</em></b>
        <small>{peers.length>1 ? "All "+peers.length+" on "+market.fullPeerDays+" days" : "One provider on latest date"}</small></div>
    </div>
      <div ref={spot} className={m.focus}>
        <Spotlight market={market} row={row} report={report} from={history.from} currency={history.to} amount={history.amount} onTest={()=>openView("Price simulator")}/>
      </div>
      <section className={m.board}>
        <div className={s.between}>
          <h2>Provider positions</h2>
          <div className={s.row}>
            <select className={s.control} aria-label="Sort providers" value={sort} onChange={e=>setSort(e.target.value as typeof sort)}>
              <option value="rank">Highest payout</option><option value="moves">Largest cost moves</option>
            </select>
            {report.stats.length>2 && <PeerPicker report={report} excluded={excluded} onChange={setExcluded}/>}
            {canExport ? <button className={s.chip} onClick={()=>saveSheet(snapshotRows(history,market), sheet)}><Download size={15}/>Export CSV</button> :
              <Link className={s.chip} href="/app/upgrade"><Download size={15}/>Upgrade to export</Link>}
          </div>
        </div>
        <div className={m.scroll} tabIndex={0} role="region" aria-label="Latest provider positions"><table>
          <thead><tr><th>Rank</th><th>Provider</th><th>Payout · {history.to}</th><th>Cost vs mid</th><th>Cost change · 1D</th><th>Fee</th><th>Quote rate</th><th>Transfer limits</th><th>Delivery</th><th>Gap to first</th></tr></thead>
          <tbody>{visible.map(q=>{
            const info = providerLimitsFor(q.slug, history.from, history.to, history.amount);
            return <tr key={q.slug} data-selected={row.slug===q.slug}>
            <td>{q.rank??"—"}</td>
            <td><div><button aria-pressed={q.slug===row.slug} onClick={()=>{setFocus(q.slug);spot.current?.scrollIntoView({block:"nearest"});}}><ProviderLogo localOnly slug={q.slug} name={q.name} size={24}/>{q.name}</button>
              {safe(q.url) && <a aria-label={"Open "+q.name+" evidence"} href={q.url!} rel="noreferrer" target="_blank"><ArrowUpRight size={14}/></a>}</div></td>
            <td><b>{amountLabel(q.payout)}</b></td><td>{cost(q.bps)}</td>
            <td>{q.move ? <span data-tone={tone(q.move.changeBps)}>{signed(q.move.changeBps)} bp</span> : "—"}</td>
            <td>{q.fee==null?"—":fmt(q.fee)+" "+(q.feeCurrency??"")}</td>
            <td>{q.rate==null?"—":Number(q.rate.toPrecision(7))}</td>
            <td>{info.text ?? "—"}</td>
            <td>{info.delivery ?? "—"}</td>
            <td>{q.gap===null?"—":q.gap===0?"Leader":amountLabel(q.gap)}</td>
          </tr>;
          })}</tbody>
        </table></div>
        {peers.length>8 && <button className={s.showMore} onClick={()=>setExpanded(!expanded)}>{expanded?"Show fewer":"Show all "+peers.length+" providers"}</button>}
        <button className={m.foot} onClick={()=>openView("History")}>View payout history <ChevronRight size={14}/></button>
      </section>
    </>}
    <div hidden={view!=="Price simulator"}><Simulator key={row.slug+JSON.stringify([...excluded])} history={history} report={report} market={market} focus={row.slug} canExport={canExport} sheet={sheet}/></div>
    {view==="History" && <Report key={focus} history={filtered} source={basis} focus={row.slug} status={null}
      days={days} onDays={onDays} onAmount={onAmount} canExport={canExport}/>}
    <details className={m.method}>
      <summary><Info size={15}/> Evidence & methodology · {basis==="published"?"Published fees":"Public quotes"}</summary>
      <p>Daily UTC observations for {fmt(history.amount)} {history.from} → {history.to}. Ranks share ties. Promotions, funding method, direction, eligibility and collection times can differ. These are indicative payouts.</p>
      <p>Cost is the shortfall from the daily reference payout. One basis point (bp) is 0.01 percentage point. Movement uses the same providers on consecutive dates. The FX component holds the earlier payout-to-reference ratio constant. The remainder can include timing or offer differences.</p>
      <p>Reference series · {safe(history.reference.sourceUrl) ? <a href={history.reference.sourceUrl} rel="noreferrer" target="_blank">{history.reference.source} ↗</a> : history.reference.source}. Missing rates use the reference captured with a quote when available. Other gaps stay blank.</p>
    </details>
  </>;
}
