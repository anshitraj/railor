"use client";

import Link from "next/link";
import { useId, useRef, useState } from "react";
import { ArrowUpRight, Calculator, ChartNoAxesColumn, ChartSpline, Check, ChevronDown, ChevronRight,
  Download, History, Info, SlidersHorizontal, X } from "lucide-react";
import { motion, useReducedMotion } from "motion/react";
import { fmt, summarize, type Insights, type WindowDays } from "../../lib/fx-insights";
import { frequentPeers, marketSnapshot, type Source, type Snapshot } from "../../lib/market-benchmark";
import type { ProviderHistory } from "../../lib/provider-history";
import { extractTransferLimits } from "../../lib/format-provider-facts";
import { providerFacts } from "../../lib/provider-facts";
import { ProviderLogo } from "../app/provider-logo";
import { amountLabel, dateLabel } from "./plot";
import { Report } from "./report";
import { Simulator } from "./simulator";
import { ForecastOnly } from "./fx-outlook";
import { saveSheet, snapshotRows } from "./market-export";
import { priceFlag, sourcePage } from "../../lib/quote-evidence";
import { DailyReceipt } from "./quote-receipt";
import { CostBreakdown } from "./cost-breakdown";
import s from "./fx.module.css";
import m from "./market.module.css";

type Row = Snapshot["rows"][number];
type Props = {
  view: PricingView; setView: (view:PricingView)=>void;
  history: ProviderHistory; basis: Source; onBasis: (s: Source)=>void; canExport: boolean;
  days: WindowDays; onDays: (days: WindowDays)=>void; onAmount: (n:number)=>void;
};
const signed = (n: number) => Math.abs(n)<0.005 ? "0" : (n>0 ? "+" : "") + fmt(n);
const cost = (n: number | null) => n === null ? "—" : (n/100).toFixed(2) + "%";
const tone = (n: number) => Math.abs(n)<0.005 ? "flat" : n>0 ? "up" : "down";

function providerLimitsFor(slug: string, from: string, to: string, amount: number) {
  const facts = providerFacts(slug.replace(/^market:/i,""), { from, to });
  const lines = facts?.limits?.lines ?? [];
  const summary = lines.length ? extractTransferLimits(lines, { from, to, amount }) : null;
  const parts: string[] = [];
  for (const [label, point] of [["Min",summary?.min],["Max",summary?.max]] as const) {
    if (point) parts.push((point.amount==="none" ? "" : label+" ")+point.formatted+(point.qualifier ? " "+point.qualifier : ""));
  }
  return {
    text: parts.length ? parts.join(" · ") : null,
    status: summary?.status ?? null,
    delivery: facts?.delivery?.label ?? null,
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
    <button className={s.chip} aria-label="Choose competitors" onClick={()=>{ setDraft(excluded); setQuery(""); ref.current?.showModal(); }}>
      <SlidersHorizontal size={15}/>{excluded.size ? "Competitors ("+(report.stats.length-excluded.size)+")" : "Competitors"}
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
  if (costs.length < 2) return <p className={m.noTrend}>A trend needs two days with a reference rate.</p>;
  const low = Math.min(...costs), high = Math.max(...costs);
  const x = (i:number) => 5 + 350*i/(values.length-1);
  const y = (v:number) => high===low ? 34 : 58 - (v-low)/(high-low)*48;
  const selected = inspect ?? report.days.findIndex(d=>d.date===row.date);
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
    <div className={m.axis}><span>{dateLabel(report.days[0]!.date)}</span><strong>{label}</strong><span>{dateLabel(report.days.at(-1)!.date)}</span></div>
  </div>;
}

type Limits = ReturnType<typeof providerLimitsFor>;
const fee = (q: Pick<Row,"fee"|"feeCurrency">) =>
  q.fee == null ? "—" : amountLabel(q.fee) + (q.feeCurrency ? " " + q.feeCurrency : "");
const warning = (info: Limits) => info.status === "below_min" ? "Below minimum" : info.status === "above_max" ? "Above maximum" : null;

function PriceDetails({ row, info, history }: { row: Row; info: Limits; history:ProviderHistory }) {
  const { move } = row;
  const currency=history.to;
  return <div className={m.detailBody}>
    <CostBreakdown row={row} history={history}/>
    <DailyReceipt row={row} history={history}/>
    <dl className={m.limits}>
      <div><dt>Transfer limits</dt><dd>{info.text ?? "—"}</dd></div>
      <div><dt>Delivery</dt><dd>{info.delivery ?? "—"}</dd></div>
    </dl>
    {move ? <dl className={m.facts}>
      <div><dt>Mid-market effect · {currency}</dt><dd>{signed(move.fx)}</dd></div>
      <div><dt>Remaining change · {currency}</dt><dd>{signed(move.relative)}</dd></div>
      <div><dt>Payout change · {currency}</dt><dd data-direction={tone(move.delta)}>{signed(move.delta)}</dd></div>
      <div><dt>Previous payout · {currency}</dt><dd>{row.previous ? amountLabel(row.previous.payout) : "—"}</dd></div>
    </dl> : <p>Daily changes need two consecutive dates with rates and matching providers.</p>}
  </div>;
}

function Spotlight({ market, report, row, history, onTest }: {
  market:Snapshot; report:Insights; row:Row; history:ProviderHistory; onTest:()=>void;
}) {
  const {from, to, amount} = history;
  const info = providerLimitsFor(row.slug, from, to, amount);
  const delta = row.move?.delta;
  const page=sourcePage(row.url);
  const [open,setOpen] = useState(false);
  const id = useId();
  return <section className={m.spotlight} aria-label="Selected provider">
    <div className={m.feature}>
      <div className={m.identity}>
        <span aria-hidden><ProviderLogo slug={row.slug} name={row.name} size={44}/></span>
        <div>
          <div className={m.providerTitle}>
            <h2>{row.name}</h2>
            {page && <a href={page.href} target="_blank" rel="noreferrer" aria-label={row.name+(page.homepage?" homepage":" source page")}><ArrowUpRight size={16}/></a>}
          </div>
          <div className={m.position}>
            {row.rank ? <>#{row.rank} of {market.rows.length}</> : "Only provider"}
            {row.rankChange != null && row.rankChange !== 0 &&
              <span title={"Among "+market.matched+" providers with matching dates"} data-direction={tone(row.rankChange)}>
                {row.rankChange>0?"↑":"↓"} {Math.abs(row.rankChange)} {Math.abs(row.rankChange)===1?"place":"places"}
              </span>}
            {warning(info) && <b className={m.warning}>{warning(info)}</b>}
            {priceFlag(row.bps) && <b className={m.warning}>{priceFlag(row.bps)}</b>}
          </div>
        </div>
      </div>
      <div className={m.payout} aria-live="polite">
        <span>Payout for {fmt(amount)} {from}</span>
        <div><strong>{amountLabel(row.payout)}</strong> <em>{to}</em>
          {delta != null && market.priorDate && <span data-direction={tone(delta)}
            title={to+" change since "+market.priorDate}>{signed(delta)} · 1D</span>}</div>
      </div>
      <div className={m.actions}>
        <button className={s.primary} onClick={onTest}>Test a price <ArrowUpRight size={15}/></button>
        <button className={m.detailsLink} aria-expanded={open} aria-controls={id} onClick={()=>setOpen(!open)}>
          Price details <ChevronDown size={15}/>
        </button>
      </div>
    </div>
    <div className={m.chart}>
      <div className={m.chartHead}>
        <span>Cost vs mid-market</span>
        <strong>{cost(row.bps)}</strong>
        {row.move && <span data-tone={tone(row.move.changeBps)}>{signed(row.move.changeBps)} bp · 1D</span>}
      </div>
      <CostTrend report={report} row={row}/>
    </div>
    <div className={m.insight} id={id} hidden={!open}>
      {open && <PriceDetails row={row} info={info} history={history}/>}
    </div>
  </section>;
}

function ProviderRow({ q, history, selected, onSelect, remoteLogo }: {
  q: Row; history: ProviderHistory; selected: boolean; onSelect:()=>void; remoteLogo: boolean;
}) {
  const [open, setOpen] = useState(false);
  const id = useId();
  const info = providerLimitsFor(q.slug, history.from, history.to, history.amount);
  return <>
    <tr className={m.quote} data-selected={selected}>
      <td className={m.rank}>{q.rank??"—"}</td>
      <th scope="row" className={m.providerName}>
        <button aria-pressed={selected} onClick={onSelect}>
          <span aria-hidden><ProviderLogo localOnly={!remoteLogo} slug={q.slug} name={q.name} size={34}/></span>
          <span>{q.name}
            {warning(info) && <b className={m.warning}>{warning(info)}</b>}
            {priceFlag(q.bps) && <b className={m.warning}>{priceFlag(q.bps)}</b>}
            <span className={m.mobileCost}>{q.bps===null?"Cost unavailable":cost(q.bps)+" cost"}</span>
          </span>
        </button>
      </th>
      <td className={m.quoteValue}>
        <b>{amountLabel(q.payout)}</b>
        {q.gap!==null && (q.gap===0 ? <span className={priceFlag(q.bps)||warning(info)?m.warning:m.winner}>Highest payout</span> : <span>{amountLabel(q.gap)} less</span>)}
      </td>
      <td className={m.costCell}>{cost(q.bps)}</td>
      <td className={m.moveCell}>{q.move ? <span data-tone={tone(q.move.changeBps)}>{signed(q.move.changeBps)} bp</span> : "—"}</td>
      <td className={m.feeCell}>{fee(q)}</td>
      <td className={m.toggleCell}>
        <button aria-label={q.name+" price details"} aria-expanded={open} aria-controls={id} onClick={()=>setOpen(!open)}>
          <ChevronDown size={16}/>
        </button>
      </td>
    </tr>
    <tr id={id} className={m.detailRow} hidden={!open}>
      <td colSpan={7}>{open && <PriceDetails row={q} info={info} history={history}/>}</td>
    </tr>
  </>;
}

const views = [
  { label:"Market", icon:ChartNoAxesColumn },
  { label:"Price simulator", icon:Calculator },
  { label:"Scenarios", icon:SlidersHorizontal },
  { label:"Forecast", icon:ChartSpline },
  { label:"History", icon:History },
] as const;
export type PricingView = typeof views[number]["label"];
export function Market({ view, setView, history, basis, onBasis, canExport, days, onDays, onAmount }: Props) {
  const [excluded,setExcluded] = useState(new Set<string>());
  const selectedTab=useId();
  const reduce=useReducedMotion();
  const [focus,setFocus] = useState("");
  const nav = useRef<HTMLDivElement>(null);
  const spot = useRef<HTMLDivElement>(null);
  function openView(next:PricingView) {
    setView(next);
    requestAnimationFrame(()=>nav.current?.querySelector("button[aria-pressed=true]")?.scrollIntoView({ block:"nearest",inline:"nearest" }));
  }
  const [expanded,setExpanded] = useState(false);
  const [sort,setSort] = useState<"rank"|"moves">("rank");
  const report = summarize(history,basis);
  const market = marketSnapshot(report, excluded);
  if (!market) {
    const other = basis==="published" ? "live_public" : "published";
    const available = summarize(history,other).covered;
    return <><section className={s.panel}>
      <h2>No {basis==="published" ? "published fees" : "public quotes"} for this selection</h2>
      <p>Try a different window or browse routes with recorded prices.</p>
      {!!available && <div><button className={s.chip} onClick={()=>onBasis(other)}>
        View {other==="published" ? "published fees" : "public quotes"} · {available} days</button></div>}
    </section><ForecastOnly from={history.from} to={history.to} amount={history.amount} canExport={canExport}/></>;
  }
  const peers = market.rows;
  const movers = [...peers].sort((a,b)=>Math.abs(b.move?.changeBps??0)-Math.abs(a.move?.changeBps??0));
  const row = peers.find(q=>q.slug===focus) ?? peers[0]!;
  const excludedIds = new Set([...excluded].map(slug=>slug.toLowerCase().replace(/^market:/,"")));
  const filtered = excluded.size ? { ...history,days:history.days.map(d=>({...d,quotes:d.quotes.filter(q=>
    !excludedIds.has(q.providerSlug.toLowerCase().replace(/^market:/,"")))})) } : history;
  const visible = (sort==="rank" ? peers : movers).slice(0,expanded?undefined:8);
  const sheet = ["Railor",history.from,history.to,history.amount,history.profile,basis,market.date].join("-");
  const simulator = view==="Price simulator" || view==="Scenarios" || view==="Forecast";
  const referencePage=sourcePage(history.reference.sourceUrl);
  return <>
    <div className={m.tabs}>
      <div ref={nav} className={m.tabList} role="group" aria-label="Pricing views">
        {views.map(({label,icon:Icon})=><button key={label} aria-pressed={view===label} aria-label={label} onClick={()=>openView(label)}>
          {view===label && <motion.i className={m.cursor} aria-hidden layoutId={selectedTab}
            transition={reduce?{duration:0}:{type:"spring",stiffness:510,damping:42}}/>}
          <Icon size={16} aria-hidden/>
          {label==="Price simulator" ? <span><span className={m.longLabel}>Price </span>simulator</span> : label}
        </button>)}
      </div>
      <time dateTime={market.date}>{dateLabel(market.date)} · UTC</time>
    </div>
    {market.missingDays>0 && <div className={s.notice} role="status">Last observation {market.missingDays} {market.missingDays===1?"day":"days"} ago. All comparisons use {market.date}.</div>}
    {view==="Market" && <>
      <div ref={spot} className={m.focus}>
        <Spotlight key={row.slug} market={market} row={row} report={report} history={history} onTest={()=>openView("Price simulator")}/>
      </div>
      <section className={m.board}>
        <div className={m.boardHead}>
          <h2>Providers <span>{peers.length}</span></h2>
          <div className={m.tools}>
            <select className={s.control} aria-label="Sort providers" value={sort} onChange={e=>setSort(e.target.value as typeof sort)}>
              <option value="rank">Highest payout</option><option value="moves">Largest cost moves</option>
            </select>
            {report.stats.length>2 && <PeerPicker report={report} excluded={excluded} onChange={setExcluded}/>}
            {canExport ? <button aria-label="Export CSV" title="Export CSV" className={s.chip} onClick={()=>saveSheet(snapshotRows(history,market), sheet)}>
              <Download size={15}/><span>Export CSV</span></button> :
              <Link className={s.chip} href="/app/upgrade" aria-label="Upgrade to export" title="Upgrade to export"><Download size={15}/><span>Upgrade to export</span></Link>}
          </div>
        </div>
        <div className={m.scroll} role="region" aria-label="Latest provider positions">
          <table aria-label="Provider rankings">
            <thead><tr>
              <th scope="col" className={m.rank} aria-label="Rank">#</th>
              <th scope="col" className={m.providerName}>Provider</th>
              <th scope="col">Payout · {history.to}</th>
              <th scope="col" className={m.costCell}>Cost vs mid</th>
              <th scope="col" className={m.moveCell}>Cost change · 1D</th>
              <th scope="col" className={m.feeCell}>Fee</th>
              <th className={m.toggleCell} scope="col" aria-label="Price details"/>
            </tr></thead>
            <tbody>{visible.map((q,i)=><ProviderRow key={q.slug} q={q} history={history} remoteLogo={i<3}
              selected={row.slug===q.slug} onSelect={()=>{
                setFocus(q.slug);
                spot.current?.scrollIntoView({ block:"nearest" });
              }}/>)}</tbody>
          </table>
        </div>
        {peers.length>8 && <button aria-expanded={expanded} className={s.showMore} onClick={()=>setExpanded(!expanded)}>{expanded?"Show fewer":"Show all "+peers.length+" providers"}</button>}
        <div className={m.boardFoot}>
          {market.medianPayout!==null && <span>Median payout <b>{amountLabel(market.medianPayout)} {history.to}</b></span>}
          <button className={m.foot} onClick={()=>openView("History")}>View payout history <ChevronRight size={14}/></button>
        </div>
      </section>
    </>}
    <div hidden={!simulator}><Simulator key={row.slug+JSON.stringify([...excluded])} history={history} report={report} market={market}
      focus={row.slug} canExport={canExport} sheet={sheet} mode={view==="Scenarios"?"stress":view==="Forecast"?"forecast":"price"}
      onMode={id=>openView(id==="price"?"Price simulator":id==="stress"?"Scenarios":"Forecast")} active={simulator}/></div>
    {view==="History" && <Report key={focus} history={filtered} source={basis} focus={row.slug} status={null}
      days={days} onDays={onDays} onAmount={onAmount} canExport={canExport}/>}
    <details className={m.method}>
      <summary><Info size={15}/> Evidence & methodology · {basis==="published"?"Published fees":"Public quotes"}</summary>
      <p>{market.date} UTC · {fmt(history.amount)} {history.from} → {history.to} · {peers.length} {peers.length===1?"provider":"providers"}.</p>
      {peers.length>1 && <p>Highest payout {amountLabel(peers[0]!.payout)} {history.to} · {peers.filter(q=>q.rank===1).map(q=>q.name).join(", ")}.
        {" "}Median payout {amountLabel(market.medianPayout!)} {history.to} ({cost(market.medianGapBps)} cost vs mid-market).</p>}
      <p>{market.comparableDays} of {days} days had at least two providers.{peers.length>1 && " All selected providers appeared on "+market.fullPeerDays+" days."}</p>
      <p>Ranks share ties. Promotions, funding method, direction, eligibility and collection times can differ. Payouts are indicative.</p>
      <p>Cost is the shortfall from the daily mid-market payout. The fee is converted at the provider’s rate. FX margin includes rounding. For a daily change we revalue the fee difference at the latest rate and attribute the balance to the FX margin. We show this split only if both dates reconcile and the source host matches.</p>
      <p>One basis point (bp) is 0.01 percentage points. The mid-market effect is the payout change if the previous payout had moved in step with the reference rate. Timing, methods or offers can also affect payouts.</p>
      <p>Reference series · {referencePage ? <a href={referencePage.href} target="_blank" rel="noreferrer">{history.reference.source}</a> : history.reference.source}. Missing rates use the reference captured with a quote when available. Other gaps stay blank.</p>
    </details>
  </>;
}
