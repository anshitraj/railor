"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { ArrowUpRight, Check, ChevronDown, Search, X } from "lucide-react";
import { ResearchHeader,type Mode } from "./research-header";
import { ReviewQueue } from "./review-queue";
import { DailyEvidence, documented, PriorityBoard } from "./pricing-today";
import type { Brief } from "../../lib/pricing-brief";
import { PortfolioDesk } from "./portfolio-desk";
import { AlertHealth } from "./alert-health";
import type { AlertCoverage } from "../../lib/alert-coverage";
import { ProviderLogo } from "../app/provider-logo";
import { fxScenarios, type PricingWeek } from "../../lib/pricing-week";
import type { RateHistory } from "../../lib/rate-history";
import { HOUR, planned, schedule, ticketId, type Ticket } from "../../lib/collection-plan";
import { fmt, type Route, type Segment } from "../../lib/fx-insights";
import { groupKey, matchedGroups, pairHistory, type Signal, type Observation, type WindowRecord } from "../../lib/intraday";
import { amountLabel } from "./plot";
import s from "./fx.module.css";
import m from "./market.module.css";
import w from "./intraday.module.css";
import { PriceDecision } from "./price-decision";
import { QualityDesk, SourcesDesk } from "./intelligence-research";
import type { QualityReport, RouteQuality } from "../../lib/intraday-quality";
import type { SourceReport } from "../../lib/intel-sources";
import { extractTransferLimits } from "../../lib/format-provider-facts";
import { providerFacts } from "../../lib/provider-facts";
import { OpenChecks } from "./quote-receipt";
import { QuoteCrosscheck } from "./quote-crosscheck";
import { RankChanges } from "./rank-changes";
import { priceComposition } from "../../lib/price-composition";
import { priceFlag, quoteBlocker, quoteChecks, sourcePage, stampUtc } from "../../lib/quote-evidence";
import { badge, CompetitorBriefing, driver, movement, ticketLabel, time, type Notice } from "./competitor-briefing";

type PeerPair=NonNullable<RouteQuality["pair"]>;
type Selection={ticket:Ticket; id?:string; signal?:Signal; pair?:PeerPair};
const displayedFee=(q:Pick<Observation,"fee"|"feeCurrency">)=>q.fee===null?"Unknown":fmt(q.fee)+" "+(q.feeCurrency??"");
const options=[...schedule].sort((a,b)=>a.every-b.every || ticketLabel(a.ticket).localeCompare(ticketLabel(b.ticket)));

function useMonitor<T>(url:string,reload:number) {
  const [state,set]=useState<{url:string; data?:T; error?:boolean; requestedAt?:number; reload:number}>();
  useEffect(()=>{
    if(!url) return;
    let controller:AbortController|undefined;
    async function load() {
      controller?.abort();
      const requestedAt=Date.now();
      const current=new AbortController();
      controller=current;
      const timer=window.setTimeout(()=>current.abort("timeout"),20_000);
      try {
        const res=await fetch(url,{cache:"no-store",signal:current.signal});
        if(!res.ok) throw Error();
        const data=await res.json() as T;
        if(!current.signal.aborted) set({url,data,requestedAt,reload});
      } catch {
        if(!current.signal.aborted || current.signal.reason==="timeout") set({url,error:true,reload});
      } finally {window.clearTimeout(timer);}
    }
    void load();
    const poll=window.setInterval(()=>{if(!document.hidden) void load();},120_000);
    return ()=>{controller?.abort();window.clearInterval(poll);};
  },[url,reload]);
  return state?.url===url ? state : undefined;
}

export function IntradayDesk({current,scope,children,onDaily,canEdit,dailyTools,controls,startDaily,basis,showEvidence,requestDaily}:{
  controls:ReactNode;
  requestDaily:(visible:boolean)=>void;
  startDaily:boolean;basis:string;showEvidence:boolean;
  dailyTools?:ReactNode;
  canEdit:boolean;
  current:Route & {profile:Segment}; scope:string; children:React.ReactNode; onDaily:(t:Ticket)=>void;
}) {
  const [mode,setMode]=useState<Mode>(canEdit&&!startDaily?"Today":"Daily");
  useEffect(()=>{if(mode==="Daily")requestDaily(true);},[mode,requestDaily]);
  const [briefProfile,setBriefProfile]=useState<Ticket["profile"]>(current.profile==="business"?"business":"personal");
  const [alertsScope,setAlertsScope]=useState("all");
  const [last,setLast]=useState<Selection>();
  const [reload,setReload]=useState(0);
  const [threshold,setThreshold]=useState(10);
  const [monthly,setMonthly]=useState("");
  const [estimating,setEstimating]=useState(false);
  const [filter,setFilter]=useState("");
  const [unreadOnly,setUnreadOnly]=useState(false);
  const [reviewed,setReviewed]=useState<string[]>([]);
  const cacheKey="railor:pricing-reviews:"+scope;
  useEffect(()=>{
    try {
      const saved=JSON.parse(localStorage.getItem(cacheKey)??"{}");
      if([5,10,25,50].includes(saved.threshold)) setThreshold(saved.threshold);
      if(Array.isArray(saved.ids)) setReviewed(saved.ids.filter((id:unknown)=>typeof id==="string"));
    } catch { /* review still works in memory */ }
  },[cacheKey]);
  function save(ids:string[],value:number) {
    setThreshold(value);
    setReviewed(ids);
    try { localStorage.setItem(cacheKey,JSON.stringify({ids,threshold:value})); } catch { /* tab only */ }
  }
  const feed=useMonitor<Notice[]>("/api/prices/intraday?view=alerts",reload);
  const health=useMonitor<AlertCoverage>(mode==="Alerts"?"/api/prices/intraday?view=health":"",reload);
  const [qualityQuery,setQualityQuery]=useState("days=30");
  const quality=useMonitor<QualityReport>(mode==="Coverage"?"/api/prices/intraday/quality?"+qualityQuery:"",reload);
  const sources=useMonitor<SourceReport>(mode==="Sources"?"/api/prices/intraday?view=sources":"",reload);
  const relevant=feed?.data?.filter(n=>n.signal.kind!=="cost" || Math.abs(n.signal.changeBps!)>=threshold)??[];
  const words=filter.toLowerCase().replace(/,/g,"").split(/[^a-z0-9]+/).filter(Boolean);
  const shown=relevant.filter(n=>{
    if(alertsScope==="documented"&&!documented(n.signal))return false;
    if(alertsScope==="offers"&&n.signal.kind==="cost")return false;
    if(alertsScope==="standard"&&(n.signal.kind!=="cost"||n.signal.offer!=="unmarked"))return false;
    const tags=[n.signal.name,ticketLabel(n.ticket),n.ticket.from+n.ticket.to,n.signal.payIn,n.signal.payOut,
      movement(n.signal),badge(n.signal),n.signal.product].join(" ").replace(/,/g,"").toLowerCase();
    return (!unreadOnly || !reviewed.includes(n.id)) && words.every(word=>tags.includes(word));
  });
  const transfers=estimating && /^[1-9]\d{0,8}$/.test(monthly)?Number(monthly):0;
  const pending=relevant.filter(n=>!reviewed.includes(n.id));
  const scheduled=current.profile!=="freelancer"?planned(current as Ticket)?.ticket:undefined;
  const chosen=last?.ticket??scheduled;
  const dailyQuery=scheduled&&showEvidence?"/api/prices/intraday?view=summary&"+new URLSearchParams({
    from:scheduled.from,to:scheduled.to,profile:scheduled.profile,amount:String(scheduled.amount)
  }):"";
  const summary=useMonitor<Brief & {servedAt:number}>(mode==="Today"?"/api/prices/intraday?view=brief":
    mode==="Daily"?dailyQuery:"",reload);
  const [pulse,tick]=useState(0);
  useEffect(()=>{
    if(!summary?.data)return;
    const clock=summary.data.servedAt+Date.now()-(summary.requestedAt??Date.now());
    const until=Math.min(...summary.data.routes.map(r=>r.until&&r.until>clock?r.until:Infinity));
    const refresh=()=>tick(n=>n+1);
    const timer=Number.isFinite(until)?window.setTimeout(refresh,until-clock+50):undefined;
    document.addEventListener("visibilitychange",refresh);
    return ()=>{window.clearTimeout(timer);document.removeEventListener("visibilitychange",refresh);};
  },[summary,mode,scope,pulse]);
  const clock=summary?.data&&summary.requestedAt?summary.data.servedAt+Date.now()-summary.requestedAt:Infinity;
  const initialTicket=summary?.data?.routes.find(r=>r.ticket.profile===briefProfile&&r.ready&&r.until&&r.until>clock)?.ticket
    ??(chosen?.profile===briefProfile?chosen:schedule.find(r=>r.every===1&&r.ticket.profile===briefProfile)?.ticket);
  const open=(t:Ticket,id?:string,signal?:Signal)=>{setLast({ticket:t,id,signal});setMode("Intraday");};
  return <>
    <ResearchHeader mode={mode} select={v=>{if(v==="Daily"||mode==="Daily")setLast(undefined);
        if(v==="Today"&&mode==="Daily"&&current.profile!=="freelancer")setBriefProfile(current.profile);
        setMode(v);}} canEdit={canEdit} pending={pending.length} tools={mode==="Daily"?dailyTools:undefined}
      busy={feed?.reload!==reload || (mode==="Today" && summary?.reload!==reload) ||
        (mode==="Coverage" && quality?.reload!==reload) || (mode==="Sources" && sources?.reload!==reload) ||
        (mode==="Alerts" && health?.reload!==reload)}
      refresh={mode==="Daily"?undefined:()=>setReload(n=>n+1)}/>
    {mode==="Today" && canEdit && <PortfolioDesk key={scope} scope={scope} reload={reload} open={open}
      initial={initialTicket}
      briefing={<PriorityBoard profile={briefProfile} setProfile={setBriefProfile} {...summary} clock={clock} open={open} coverage={()=>setMode("Coverage")}
        alerts={()=>{setFilter(briefProfile==="personal"?"Consumer":"Business");setUnreadOnly(false);setAlertsScope("all");setMode("Alerts");}}
        threshold={threshold} notices={relevant} loading={!feed} failed={!!feed?.error}/>}
      coverage={()=>setMode("Coverage")}/>}
    {mode==="Reviews" && canEdit && <ReviewQueue scope={scope} reload={reload} open={()=>setMode("Intraday")}/>}
    <div className={w.daily+" "+s.intelligenceDaily} hidden={mode!=="Daily"}>
      {controls}
      {mode==="Daily"&&showEvidence&&<DailyEvidence scheduled={!!scheduled} published={basis==="published"}
        row={summary?.data?.routes[0]} error={summary?.error} clock={clock}
        open={()=>scheduled?open(scheduled):setMode("Coverage")}/>}
      <OpenChecks.Provider value={open}>{children}</OpenChecks.Provider>
      {mode==="Daily" && scheduled && <Week ticket={scheduled} reload={reload}/>}
    </div>
    {mode==="Sources" && <SourcesDesk result={sources} route={current}/>}
    {mode==="Coverage" && <QualityDesk result={quality} query={qualityQuery} change={setQualityQuery}
      open={(ticket,pair)=>{setLast({ticket,pair:pair??undefined});setMode("Intraday");}}/>}
    {mode==="Alerts" && <section className={s.panel+" "+w.alerts}>
      <div className={s.between}>
        <h2>Competitor alerts <span className={w.period}>Past 24 hours · UTC</span></h2>
        <div className={s.range} role="group" aria-label="Alert status">
          <button aria-pressed={!unreadOnly} onClick={()=>setUnreadOnly(false)}>All {relevant.length}</button>
          <button aria-pressed={unreadOnly} onClick={()=>setUnreadOnly(true)}>Unreviewed {pending.length}</button>
        </div>
      </div>
      <div className={w.filters}>
        <label className={w.search}><Search size={15} aria-hidden/>
          <input type="search" className={s.control} aria-label="Find an alert" value={filter} onChange={e=>setFilter(e.target.value)} placeholder="Provider or route"/>
        </label>
        <select className={s.control} aria-label="Alert type" value={alertsScope} onChange={e=>setAlertsScope(e.target.value)}>
          <option value="all">All changes</option>
          <option value="documented">Documented profiles</option>
          <option value="standard">No promo shown</option>
          <option value="offers">Offer changes</option>
        </select>
        <select className={s.control} aria-label="Cost alert threshold" value={threshold} onChange={e=>save(reviewed,Number(e.target.value))}>
          {[5,10,25,50].map(n=><option value={n} key={n}>±{n} basis points &amp; promotions</option>)}
        </select>
        <button className={s.chip} aria-expanded={estimating} onClick={()=>setEstimating(!estimating)}>
          {estimating?"Hide estimate":"Estimate monthly cost"}
        </button>
      </div>
      {estimating && <div className={w.calculator}>
        <label>Transfers per month<input className={s.control} type="text" inputMode="numeric" autoComplete="off" value={monthly} onChange={e=>setMonthly(e.target.value)} placeholder="Count at this amount"/></label>
        {!monthly || transfers?<small>Each estimate matches one price change at the mid-market rate. 10 bp means 0.10 percentage points.</small>:
          <small role="alert">Enter a whole number from 1 to 999,999,999.</small>}
      </div>}
      {health?.data?<AlertHealth data={health.data} open={()=>setMode("Coverage")}/>:
        health?.error?<p role="alert">Check status unavailable. Gaps can hide price changes.</p>:
          <small role="status">Checking quote coverage…</small>}
      <CompetitorBriefing notices={shown} open={open}/>
      {shown.length>0 && <div className={s.between}>
        <h3>Activity · {shown.length}</h3>
        <details className={w.more}>
          <summary>How the changes are measured</summary>
          <small>1 bp = 0.01 percentage points. Changes compare consecutive checks against the same reference series.
            Fee impact uses the new rate. FX includes rounding. Changes in offers stay separate.</small>
        </details>
      </div>}
      {feed?.error ? <p role="alert">Couldn’t load alerts. Try Refresh.</p> : !feed?.data ? <p role="status">Checking for changes…</p> :
        !shown.length ? <p className={w.empty}>{filter.trim()||alertsScope!=="all"?"No alerts match these filters.":unreadOnly && relevant.length?"All alerts reviewed.":health?.data?.hours.filter(h=>h.observed>0).length===1?
          "Waiting for consecutive quotes on the same terms.":feed.data.length?
          "No moves above this threshold. Lower it to see smaller changes.":health?.data && health.data.observed<health.data.planned?
          "No changes detected in available checks. Gaps may hide price moves.":"No alerts recorded at this threshold."}</p> :
        shown.sort((a,b)=>Number(reviewed.includes(a.id))-Number(reviewed.includes(b.id)) ||
          (transfers ? a.ticket.from.localeCompare(b.ticket.from) ||
            Math.abs(b.signal.changeBps??0)*b.ticket.amount-Math.abs(a.signal.changeBps??0)*a.ticket.amount:0)).map(n=>{
          const q=n.signal, read=reviewed.includes(n.id);
          return <article key={n.id} className={w.notice} data-read={read}>
            <div className={w.identity}>
              <ProviderLogo slug={q.slug} name={q.name} size={34} localOnly/>
              <div><b>{q.name}</b><small>{ticketLabel(n.ticket)}</small></div>
            </div>
            <div>
              <b data-direction={(q.changeBps??0)>0?"up":(q.changeBps??0)<0?"down":""}>{movement(q)}</b>
              <small>{driver(q)}</small>
              <small>{amountLabel(q.previousPayout)} → {amountLabel(q.payout)} {n.ticket.to}</small>
              {q.previousFee!==null && q.fee!==null && q.previousFee!==q.fee &&
                <small>Fee {fmt(q.previousFee)} → {displayedFee(q)}</small>}
              {!!transfers && q.changeBps!=null && <strong className={w.impact}>
                ≈ {amountLabel(Math.abs(q.changeBps)*transfers*n.ticket.amount/10000)} {n.ticket.from} {q.changeBps<0?"extra":"less"}/mo
              </strong>}
            </div>
            <div className={w.when}>{time(q.observedAt)}<small>{q.payIn} → {q.payOut}</small>
              {q.kind==="cost" && <small>{badge(q)}</small>}
              {!documented(q)&&<small>Profile unconfirmed</small>}
            </div>
            <div className={s.row}>
              <button className={s.textLink} onClick={()=>open(n.ticket,n.captureId,n.signal)}>Open check <ArrowUpRight size={13}/></button>
              <button className={s.chip} aria-pressed={read} onClick={()=>save(read?reviewed.filter(id=>id!==n.id):[n.id,...reviewed].slice(0,1000),threshold)}>
                <Check size={14}/>{read?"Reviewed":"Mark reviewed"}</button>
            </div>
          </article>;
        })}
    </section>}
    {mode==="Intraday" && <>
      <div className={s.between}>
        <ScheduledPicker chosen={chosen} open={open} reload={reload}/>
        {chosen && <button className={s.textLink} onClick={()=>{onDaily(chosen);setLast(undefined);setMode("Daily");}}>Open daily analysis →</button>}
      </div>
      {chosen ? <Tape key={ticketId(chosen)+(last?.id??"")+(last?.signal?.slug??"")+(last?.pair?.leftSlug??"")} pair={last?.pair} scope={scope} ticket={chosen} initial={last?.id} signal={last?.signal} reload={reload} canEdit={canEdit}/> :
        <section className={s.panel}><h2>No scheduled checks for this selection</h2><p>Choose a scheduled amount above. Daily analysis is still available.</p></section>}
    </>}
  </>;
}

function ScheduledPicker({chosen,open,reload}:{chosen?:Ticket;open:(t:Ticket)=>void;reload:number}) {
  const ref=useRef<HTMLDialogElement>(null);
  const [expanded,setExpanded]=useState(false);
  const [query,setQuery]=useState("");
  const [matchesOnly,setMatchesOnly]=useState(false);
  const res=useMonitor<{key:string;checks:number;matched:number;last:string|null}[]>(
    expanded?"/api/prices/intraday?view=coverage":"",reload);
  const counts=new Map(res?.data?.map(r=>[r.key,r]));
  const results=options.map(t=>({...t,stats:counts.get(ticketId(t.ticket))}))
    .filter(({ticket:t,stats})=>(!matchesOnly || stats?.matched) &&
      query.toLowerCase().replace(/,/g,"").split(/[^a-z0-9]+/).every(q=>
        (ticketLabel(t).replace(/,/g,"")+t.from+t.to).toLowerCase().includes(q)))
    .sort((a,b)=>((b.stats?.matched??0)*b.every-(a.stats?.matched??0)*a.every) ||
      (b.stats?.matched??0)-(a.stats?.matched??0));
  return <>
    <button className={s.chip+" "+w.ticket} aria-label="Scheduled transaction" onClick={()=>{
      setExpanded(true);setQuery("");setMatchesOnly(false);ref.current?.showModal();
    }}><Search size={15}/>{chosen?ticketLabel(chosen):"Select a scheduled transaction"}</button>
    <dialog className={m.dialog} ref={ref} onClose={()=>setExpanded(false)} aria-label="Intraday coverage">
      <div className={s.between}><h2>Intraday coverage</h2><button className={s.icon} aria-label="Close" onClick={()=>ref.current?.close()}><X size={16}/></button></div>
      <input className={s.control} value={query} onChange={e=>setQuery(e.target.value)} aria-label="Filter scheduled routes" placeholder="Try USD INR or Business"/>
      <div className={s.between}>
        <small>Matched checks · Last 24 complete UTC hours</small>
        <button className={s.chip} aria-pressed={matchesOnly} onClick={()=>setMatchesOnly(!matchesOnly)}>Matches only</button>
      </div>
      {res?.error && <p role="alert">Coverage unavailable. Showing the schedule only.</p>}
      <div className={m.results}>{results.map(({ticket:t,every,stats})=>
        <button key={ticketId(t)} onClick={()=>{open(t);ref.current?.close();}}>
          <span>{ticketLabel(t)}<small>{every===1?"Hourly":"Every 6h"}{stats?" · "+stats.checks+" saved":""}
            {stats?.last?" · Last match "+time(stats.last):""}</small></span>
          <b style={{marginLeft:"auto"}}>{res?.data?(stats?.matched??0)+" matched":"—"}</b>
        </button>)}
        {!results.length && <p>{res?"No matching checks.":"Loading…"}</p>}
      </div>
    </dialog>
  </>;
}

function Week({ticket,reload}:{ticket:Ticket;reload:number}) {
  const [model,setModel]=useState(false);
  const history=useMonitor<RateHistory>(model?"/api/prices/history?mode=bank&days=7&from="+ticket.from+"&to="+ticket.to:"",reload);
  const url="/api/prices/intraday?"+new URLSearchParams({...ticket,amount:String(ticket.amount),view:"week"});
  const result=useMonitor<PricingWeek>(url,reload);
  const week=result?.data;
  if (!week) return result?.error ? <p role="status">Seven-day coverage is temporarily unavailable.</p> : null;
  const full=week.series.filter(p=>Object.keys(p.days).length===7).length;
  const scenarios=history?.data ? fxScenarios(ticket,week,history.data) : [];
  return <section className={s.panel+" "+w.pulse}>
    <details className={w.more}>
      <summary>Seven days of provider prices · {ticketLabel(ticket)} · {full} of {week.series.length} providers seen every day</summary>
      <p>Latest intraday payout per UTC day, with a daily snapshot where no intraday price was recorded. Amounts are in {ticket.to}. Daily snapshots match currency pair, profile and amount, but countries, methods and offers may differ. For gaps, expand earlier dates to see up to seven recorded days across the last 90 days.</p>
      {!week.dailyAvailable && <p role="status">Daily snapshots are temporarily unavailable.</p>}
      {week.series.length>0 && <div className={w.week} tabIndex={0} role="region" aria-label="Seven-day provider payouts">
        <table><thead><tr><th scope="col">Provider</th>
          {week.dates.map(date=><th key={date} scope="col">{date.slice(5)}</th>)}
        </tr></thead><tbody>
          {week.series.map(p=><tr key={p.slug}><th scope="row">{p.name}<small>{Object.keys(p.days).length}/7 days</small>
            {p.earlier.length>0 && <details><summary>{p.earlier.length} earlier</summary>
              {p.earlier.map(q=><div key={q.stamp}>{q.stamp.slice(0,10)} · {fmt(q.payout)} {ticket.to}
                {q.url && <a href={q.url} target="_blank" rel="noreferrer">Source ↗</a>}</div>)}
            </details>}
          </th>
            {week.dates.map(date=>{
              const q=p.days[date];
              return <td key={date}>{q?<details><summary>{fmt(q.payout)}<small>{q.source==="daily"?"Daily":q.stamp.slice(11,16)+" UTC"}</small></summary>
                <div>{q.method}<br/>Fee {q.fee==null?"unknown":fmt(q.fee)+" "+(q.currency??"")}<br/>Rate {q.rate??"unknown"}
                  {q.url && <a href={q.url} target="_blank" rel="noreferrer">Source ↗</a>}</div>
              </details>:<span aria-label="No observation">—</span>}</td>;
            })}
          </tr>)}
        </tbody></table>
      </div>}
      {week.evidence?.kind==="rates" && <details className={w.more}>
        <summary>Seven completed days of exchange rates · {week.evidence.rates.length} providers</summary>
        <p><a href="https://bdt-rates.com/api-docs" target="_blank" rel="noreferrer">BDT Rates</a> · BDT per {ticket.from}, last observation each UTC day. Fees, sender country and payout are unknown. Excluded from quote coverage.</p>
        <div className={w.week} role="region" aria-label="Historical Bangladesh exchange rates" tabIndex={0}><table>
          <thead><tr><th scope="col">Provider</th>{week.evidence.rates[0]?.observations.map(o=><th scope="col" key={o.date}>{o.date.slice(5)}</th>)}</tr></thead>
          <tbody>{week.evidence.rates.map(r=><tr key={r.providerSlug}><th scope="row"><a href={r.sourceUrl} target="_blank" rel="noreferrer">{r.providerName}</a></th>
            {r.observations.map(o=><td key={o.date} title={o.observedAt}>{o.rate}</td>)}</tr>)}</tbody>
        </table></div>
      </details>}
      {week.evidence?.kind==="weekly" && <details className={w.more}>
        <summary>Chicago to Mexico · weekly survey · {week.evidence.rows[0]?.observedOn}</summary>
        <p><a href="https://qqed.profeco.gob.mx/Index.php" target="_blank" rel="noreferrer">Profeco</a> surveyed a USD {week.evidence.rows[0]?.principal} transfer plus fees. These dated examples have a separate budget and are excluded from live comparisons.</p>
        <div className={w.week} role="region" aria-label="Weekly Profeco survey" tabIndex={0}><table>
          <thead><tr><th scope="col">Service</th><th scope="col">USD fee</th><th scope="col">USD total</th><th scope="col">Rate</th><th scope="col">MXN payout</th></tr></thead>
          <tbody>{week.evidence.rows.map((r,i)=><tr key={i}><th scope="row">{r.publishedName}<small>{r.service}{r.offer==="first_send"?" · First transfer":""}</small></th>
            <td>{fmt(r.fee)}</td><td>{fmt(r.senderTotal)}</td><td>{r.exchangeRate}</td><td>{fmt(r.payout)}</td></tr>)}</tbody>
        </table></div>
      </details>}
      {week.comparison && <details className={w.more}>
        <summary>Daily comparison estimates · {week.comparison.rows.length} providers</summary>
        <p>Data: <a href="https://sendmoneycompare.com/" target="_blank" rel="noreferrer">SendMoneyCompare</a> · collected {time(week.comparison.collectedAt)} UTC. Mixed sources may differ in country, method and eligibility. Excluded from direct quotes and coverage.</p>
        <div className={w.week}><table>
          <thead><tr><th scope="col">Provider</th><th scope="col">Fee ({ticket.from})</th><th scope="col">Rate</th><th scope="col">Estimated payout ({ticket.to})</th></tr></thead>
          <tbody>{week.comparison.rows.map(q=><tr key={q.slug}><th scope="row">{q.name}</th><td>{fmt(q.fee)}</td><td>{q.rate}</td><td>{fmt(q.payout)}</td></tr>)}</tbody>
        </table></div>
      </details>}
      {week.series.some(p=>Object.keys(p.days).length<7 && Object.values(p.days).some(q=>q.canModel)) &&
        <details className={w.more} onToggle={event=>setModel(event.currentTarget.open)}>
          <summary>Estimate missing days from daily exchange rates</summary>
          <p>Hypothetical payouts in {ticket.to}. Each estimate scales the dated payout by the change in daily FX, assuming the same fee and margin. Only complete prices with no promotion shown qualify. Estimates never count toward coverage.</p>
          {history?.error ? <p role="status">Daily rates unavailable.</p> : !history?.data ? <p>Loading rates…</p> :
            <div className={w.week}>
              <a href={history.data.sourceUrl} target="_blank" rel="noreferrer">{history.data.source} ↗</a>
              <table><thead><tr><th scope="col">Scenario</th>
                {week.dates.map(date=><th scope="col" key={date}>{date.slice(5)}<small>{history.data!.points.find(p=>p.date===date)?.rate??"—"}</small></th>)}
              </tr></thead><tbody>
                {scenarios.map(p=><tr key={p.slug}><th scope="row">{p.name}<small>Based on {p.anchor} · {fmt(p.base.payout)} {ticket.to}</small></th>
                  {p.estimates.map((amount,i)=><td key={week.dates[i]}>{amount==null?"—":"≈ "+fmt(amount)}</td>)}</tr>)}
              </tbody></table>
              {!scenarios.length && <p>No missing days have both a suitable quote and matching exchange rates.</p>}
            </div>}
        </details>}
    </details>
  </section>;
}

function findPair(c:WindowRecord,p:PeerPair) {
  const {origin,destination,reference,rows}=c.payload;
  if(origin!==p.origin || destination!==p.destination || reference?.source!==p.benchmark) return;
  return matchedGroups(rows).find(g=>g[0]!.payIn===p.payIn && g[0]!.payOut===p.payOut && g[0]!.offer===p.offer &&
    g.some(q=>q.slug===p.leftSlug && q.product===p.leftProduct) && g.some(q=>q.slug===p.rightSlug && q.product===p.rightProduct));
}

function Tape({ticket,initial,signal,reload,scope,pair,canEdit}:{ticket:Ticket; initial?:string; signal?:Signal; reload:number;scope:string;pair?:PeerPair;canEdit:boolean}) {
  const [hours,setHours]=useState(pair?168:initial?72:24);
  const [id,setId]=useState(initial);
  const [selected,setSelected]=useState("");
  const path="/api/prices/intraday?"+new URLSearchParams({...ticket,amount:String(ticket.amount),hours:String(hours)});
  const result=useMonitor<{captures:WindowRecord[];delivery:{id:string;quotes:number;references:number}[]}>(path,reload);
  const list=result?.data?.captures??[];
  const active=id?list.find(c=>c.id===id):pair?list.find(c=>findPair(c,pair)):list[0];
  const grant=result?.data?.delivery?.find(d=>d.id===active?.id);
  const {every,offset}=planned(ticket)!;
  const end=Math.floor(Date.now()/HOUR);
  const slots=Array.from({length:hours},(_,i)=>end-hours+1+i).filter(i=>i%every===offset);
  const bySlot=new Map(list.map(c=>[Date.parse(c.slot)/HOUR,c]));
  const strip=useRef<HTMLDivElement>(null);
  const selectedCheck=active?.id??list[0]?.id;
  // Keep the chosen hour in view when a longer date range wraps on a phone.
  useEffect(()=>{
    const grid=strip.current;
    if(!grid||!selectedCheck)return;
    const reveal=()=>{
      const cell=grid.querySelector<HTMLButtonElement>('button[tabindex="0"]');
      if(!cell)return;
      const top=cell.offsetTop-4, bottom=cell.offsetTop+cell.offsetHeight+4;
      if(top<grid.scrollTop)grid.scrollTop=top;
      if(bottom>grid.scrollTop+grid.clientHeight)grid.scrollTop=bottom-grid.clientHeight;
    };
    reveal();
    const resize=new ResizeObserver(reveal);
    resize.observe(grid);
    return ()=>resize.disconnect();
  },[selectedCheck,hours]);
  const groups=active?matchedGroups(active.payload.rows):[];
  const notice=active && active.id===initial ? signal : undefined;
  const prior=notice && list.find(c=>c.payload.rows.some(q=>q.slug===notice.slug &&
    q.product===notice.product && q.payIn===notice.payIn && q.payOut===notice.payOut &&
    q.observedAt===notice.previousAt && q.payout===notice.previousPayout));
  const comparison=notice && groups.find(g=>g.some(q=>q.slug===notice.slug && q.product===notice.product && q.offer===notice.offer &&
    q.payIn===notice.payIn && q.payOut===notice.payOut));
  const pairHit=active && pair?findPair(active,pair):undefined;
  const pairGroup=pairHit && groups.find(g=>groupKey(g[0]!)===groupKey(pairHit[0]!));
  const cohort=groups.find(g=>groupKey(g[0]!)===selected)??(notice?comparison:pair?pairGroup:groups[0]);
  const first=cohort?.[0];
  const ref=active?.payload.reference;
  return <>
    <section className={s.panel+" "+w.pulse}>
      <div className={s.between}>
        <h2>Quote checks</h2>
        <div className={s.range}>{[24,72,168].map(n=><button key={n} aria-pressed={n===hours} onClick={()=>{setHours(n);setId(undefined);}}>
          {n===24?"24H":n===72?"3D":"7D"}</button>)}</div>
      </div>
      {result?.error ? <p role="alert">Couldn’t load quote checks. Try Refresh.</p> : !result ? <p role="status">Loading checks…</p> :
        <>
          <div className={s.between}>
            <div className={w.stats}>
              <b>{list.filter(c=>matchedGroups(c.payload.rows).length>0).length} method matches · {list.length} checks saved</b>
              <small>Now {every===1?"hourly":"every 6 hours"}{list[0]?" · Last checked "+time(list[0].payload.capturedAt)+" UTC":""}</small>
            </div>
            {list.length>0 && <label className={w.timestamp}>Viewing
              <select className={s.control} aria-label="Observation time" value={active?.id??""} onChange={e=>setId(e.target.value)}>
                {!active && <option value="" disabled>Select check</option>}
                {list.map(c=><option key={c.id} value={c.id}>{time(c.payload.capturedAt)} UTC</option>)}
              </select>
            </label>}
          </div>
          <div ref={strip} className={w.strip} role="group" aria-label="Scheduled quote checks" data-count={slots.length}
            onKeyDown={event=>{
              if(!["Home","End","ArrowLeft","ArrowRight"].includes(event.key))return;
              const available=Array.from(event.currentTarget.querySelectorAll<HTMLButtonElement>("button:enabled"));
              const index=available.indexOf(event.target as HTMLButtonElement);
              if(index<0)return;
              event.preventDefault();
              const target=event.key==="Home"?0:event.key==="End"?available.length-1:index+(event.key==="ArrowLeft"?-1:1);
              available[target]?.focus();
            }}>{slots.map(slot=>{
            const win=bySlot.get(slot);
            const title=time(new Date(slot*HOUR).toISOString())+" UTC · "+(!win?"No saved check":(matchedGroups(win.payload.rows).length?"Matched":"No match")+" · "+win.payload.rows.length+" observations");
            return <button key={slot} title={title} aria-label={title} aria-pressed={!!win && win.id===active?.id}
              disabled={!win} tabIndex={win&&win.id===selectedCheck?0:-1} onClick={()=>setId(win?.id)}
              data-grade={win?(matchedGroups(win.payload.rows).length?"match":"observed"):"missing"}/>;
          })}</div>
          <small><span className={w.legend}><i/>Matched <i/>No match <i/>No saved check</span></small>
          {list.length>0&&<details className={w.more}>
            <summary>API access · {result.data?.delivery.length??0} of {list.length} checks have delivery permissions</summary>
            <small>{result.data?.delivery.reduce((sum,row)=>sum+row.quotes,0)} quote records in scope · {result.data?.delivery.reduce((sum,row)=>sum+row.references,0)} with reference rights.
              {" "}This covers saved checks in the selected period. A Business or Enterprise key and separate delivery permission are required.</small>
            <Link className={s.textLink} href="/docs/api#intraday">Review delivery requirements →</Link>
          </details>}
          {pair && <small>{pair.left} vs {pair.right} · {pairGroup?"Both products matched":"No matching pair here. Choose another time to inspect available quotes."}</small>}
          {!active && !pair && <p>{list.length?"That check is outside this window. Choose another time.":"No captures yet for this period. Daily prices are kept separately."}</p>}
        </>}
    </section>
    {active && <section className={s.panel+" "+w.pulse}>
      <div className={s.between}>
        <h2>{ticketLabel(ticket)}</h2>
        <small>{active.payload.origin} → {active.payload.destination} · {time(active.payload.capturedAt)} UTC</small>
      </div>
      {notice && <div className={s.notice}>
        <b>{notice.name} · {movement(notice)}</b>
        <span>{driver(notice)}</span>
        <span>{time(notice.previousAt)} → {time(notice.observedAt)} UTC</span>
        <span>{amountLabel(notice.previousPayout)} → {amountLabel(notice.payout)} {ticket.to}</span>
        {notice.previousFee!==null && notice.fee!==null && notice.previousFee!==notice.fee &&
          <span>Fee {fmt(notice.previousFee)} → {displayedFee(notice)}</span>}
        {notice.previousRate!=null && notice.rate!=null && notice.previousRate!==notice.rate &&
          <span>Rate {notice.previousRate} → {notice.rate}</span>}
        {(notice.eligibility!=="documented" || notice.previousEligibility!=="documented") &&
          <span>Customer eligibility unconfirmed on one or both checks.</span>}
        {prior && <button type="button" onClick={()=>setId(prior.id)}>View earlier check</button>}
        {!comparison && <span>No comparable peers for this alert.</span>}
      </div>}
      {!!groups.length && <div className={s.row}>{groups.map(g=><button className={s.chip} aria-pressed={g===cohort} key={groupKey(g[0]!)} onClick={()=>setSelected(groupKey(g[0]!))}>
        {g[0]!.payIn} → {g[0]!.payOut} · {badge(g[0]!)} ({g.length})</button>)}</div>}
      {first && cohort ? <>
        <RankChanges current={active} previous={bySlot.get(Date.parse(active.slot)/HOUR-every)} terms={first} select={setId}/>
        <MatchedTrend key={groupKey(first)} cohort={cohort} slots={slots} bySlot={bySlot} active={active} choose={setId}
          focus={comparison===cohort?notice?.slug:pairGroup===cohort?pair?.leftSlug:undefined} peer={pairGroup===cohort?pair?.rightSlug:undefined}/>
        <div className={s.between}>
          <div className={w.band}>
            <ProviderLogo slug={first.slug} name={first.name} size={30} localOnly/>
            <div><strong>{first.name} · {amountLabel(first.payout)} {ticket.to}</strong>
              <small>{first.payout===cohort.at(-1)!.payout?"All payouts tied":
                (cohort[1]?.payout===first.payout?"Tied for highest":"Highest")+" · "+amountLabel(first.payout-cohort.at(-1)!.payout)+" "+ticket.to+" above the lowest"}</small>
            </div>
          </div>
          {cohort.some(q=>q.eligibility!=="documented") && <small>Eligibility unconfirmed for some quotes.</small>}
        </div>
        {priceFlag(first.costBps) && <small className={w.caution}>
          {priceFlag(first.costBps)} · Confirm the leading quote’s terms and timestamp before repricing.
        </small>}
        <Evidence key={active.id} rows={cohort} record={active}/>
        <PriceDecision onOpen={()=>setId(active.id)} cohort={cohort} record={active} scope={scope} canEdit={canEdit}/>
      </> : <p>{groups.length?"The selected terms didn’t match. Choose a different comparison above.":
        "No two providers have equivalent methods, offer status and complete pricing in this check."}</p>}
      <details className={w.more} key={active.id} open={notice && !comparison ? true : undefined}><summary>All quotes ({active.payload.rows.length}){ref && " & reference rate"}</summary>
        {ref && <small>1 {ticket.from} = {Number(ref.rate.toPrecision(8))} {ticket.to} · {ref.source} · {time(ref.observedAt)} UTC</small>}
        <Evidence rows={active.payload.rows} record={active}/>
        <small>{active.payload.rejected} rejected observations. Missing methods and incomplete quotes stay out of comparisons. Unmarked quotes can still have conditions.</small>
      </details>
      <details className={w.more}>
        <summary>API delivery · {grant?grant.quotes+" of "+active.payload.rows.length+" observations in scope":"No delivery grant for this check"}</summary>
        <small>Capture {active.id} · {grant?.references??0} benchmark records in scope · Business or Enterprise key required.</small>
        <Link className={s.textLink} href="/docs/api#intraday">Daily files &amp; API access →</Link>
      </details>
    </section>}
  </>;
}

/** Same transaction, product, offer status and reference series throughout. Never connect across a gap. */
function MatchedTrend({cohort,slots,bySlot,active,choose,focus,peer}:{
  cohort:Observation[];slots:number[];bySlot:Map<number,WindowRecord>;active:WindowRecord;choose:(s:string)=>void;
  focus?:string;peer?:string;
}) {
  const [pair,setPair]=useState(()=>{
    const a=cohort.find(q=>q.slug===focus)??cohort[0]!;
    return {a,b:cohort.find(q=>q.slug===peer && q.slug!==a.slug)??cohort.find(q=>q.slug!==a.slug)!};
  });
  const find=(q:Observation)=>cohort.find(p=>p.slug===q.slug && p.product===q.product);
  const current=find(pair.a), competitor=find(pair.b);
  if(!current || !competitor) return <div className={s.between}>
    <small>{pair.a.name} and {pair.b.name} don’t have matching products at this time.</small>
    <button className={s.chip} onClick={()=>setPair({a:cohort[0]!,b:cohort[1]!})}>Use available pair</button>
  </div>;
  const {points,valid,wins,ties,losses}=pairHistory(slots,bySlot,active.payload,current,competitor);
  const values=valid.flatMap(p=>[p.left,p.right]);
  const low=Math.min(...values),high=Math.max(...values);
  const x=(i:number)=>10+i*780/(slots.length-1);
  const y=(n:number)=>high===low?60:109-98*(n-low)/(high-low);
  return <div className={w.chart}>
    <div className={s.between}><h3>Cost vs mid-market</h3><small>{valid.length} matched checks · Lower cost is better</small></div>
    <div className={w.pair}>
      {([current,competitor] as const).map((provider,i)=><label key={i}>
        <ProviderLogo slug={provider.slug} name={provider.name} size={24} localOnly/>
        <select aria-label={i===0?"Track provider cost":"Compare provider cost"} className={s.control} value={provider.slug}
          onChange={e=>{
            const next=cohort.find(q=>q.slug===e.target.value)!;
            const other=i===0?competitor:current;
            if(next.slug===other.slug) setPair({a:competitor,b:current});
            else setPair(i===0?{a:next,b:competitor}:{a:current,b:next});
          }}>
          {cohort.map(q=><option value={q.slug} key={q.slug}>{q.name}</option>)}
        </select>
        <strong>{(provider.costBps!/100).toFixed(2)}%</strong>
      </label>)}
    </div>
    {valid.length<2 ? <small>Cost history needs two checks with the same methods and providers.</small> : <>
      <small>Higher payout · {current.name} {wins} · {competitor.name} {losses}{ties?" · "+ties+" tied":""}</small>
      <div className={w.plot}>
      <svg viewBox="0 0 800 120" preserveAspectRatio="none" role="img" aria-label={"Cost against mid-market for "+current.name+" and "+competitor.name+" in basis points"}>
        {[11,60,109].map(h=><path key={h} d={"M10 "+h+"H790"} stroke="var(--rule)" strokeDasharray="3 3"/>)}
        {points.map((p,i)=>{
          if(!p) return null;
          const previous=points[i-1];
          return <g key={p.id}>
            {p.id===active.id && <line x1={x(i)} y1={0} x2={x(i)} y2={120} stroke="var(--muted)" strokeDasharray="3 3"/>}
            {(["right","left"] as const).map(k=><g key={k} color={k==="left"?"var(--hot)":"var(--peer)"}>
              {previous && <line x1={x(i-1)} y1={y(previous[k])} x2={x(i)} y2={y(p[k])} stroke="currentColor" strokeWidth="2" vectorEffect="non-scaling-stroke"/>}
              <circle cx={x(i)} cy={y(p[k])} r={active.id===p.id?4:2} fill="currentColor"/>
            </g>)}
          </g>;
        })}
      </svg>
      <div className={w.hit}>{points.map((p,i)=><button key={i} disabled={!p} tabIndex={-1} aria-hidden="true"
        title={p?time(p.stamp)+" UTC · "+current.name+" "+p.left+" bp · "+competitor.name+" "+p.right+" bp":"No matched check"}
        onClick={()=>p&&choose(p.id)}/>)}</div>
      <small><span>{(high/100).toFixed(2)}%</span><span>{(low/100).toFixed(2)}%</span></small>
    </div>
    <div className={s.between}><small>{time(new Date(slots[0]!*HOUR).toISOString())}</small>
      <small>{time(new Date(slots.at(-1)!*HOUR).toISOString())} UTC</small></div>
    </>}
  </div>;
}

export function Evidence({rows,record,now=Date.now()}:{rows:Observation[];record:WindowRecord;now?:number}) {
  const {ticket,reference,capturedAt}=record.payload;
  return <div>{rows.map((q,i)=>{
    const {reasons,expired,source,check}=quoteChecks(record,q,now);
    const parts=!q.reason && !q.checkoutCredit && reference
      ? priceComposition(ticket, q, ticket.amount*reference.rate, q.costBps) : null;
    const scope=record.payload.profileSources?.find(item=>item.index===record.payload.rows.indexOf(q));
    const terms=sourcePage(scope?.url);
    const facts = providerFacts(q.slug, { from: ticket.from, to: ticket.to });
    const lim = facts?.limits?.lines.length
      ? extractTransferLimits(facts.limits.lines, { from: ticket.from, to: ticket.to, amount: ticket.amount })
      : null;
    const limParts: string[] = [];
    if (lim?.min) limParts.push("Min " + lim.min.formatted);
    if (lim?.max) limParts.push("Max " + lim.max.formatted + (lim.max.qualifier ? " " + lim.max.qualifier : ""));
    return <details key={q.slug+q.product+i} className={w.quote}>
    <summary><span className={w.identity}><ChevronDown size={15} aria-hidden/><ProviderLogo slug={q.slug} name={q.name} size={32} localOnly/>
      <span><b>{q.name}</b><small>{q.payIn} → {q.payOut}{lim?.status==="below_min"||lim?.status==="above_max"?" · Outside limits":""}</small>
        {(reasons.length>0 || expired) && <small className={w.caution}>{reasons[0]}{reasons.length>0 && expired?" · ":""}{expired?"Past deadline":""}</small>}
      </span></span>
      <span>{displayedFee(q)}<small>Fee</small></span>
      <span>{q.costBps===null?"—":(q.costBps/100).toFixed(2)+"%"}<small>Cost vs mid</small></span>
      <span><b>{amountLabel(q.payout)} {ticket.to}</b><small>{badge(q)}</small></span></summary>
    <div>
      <div className={s.between}>
        <b className={reasons.length?w.caution:w.matched}>{reasons.length?reasons.join(" · "):"Quote checks passed at capture"}</b>
        {source?<a href={source.href} target="_blank" rel="noreferrer">{source.homepage?"Homepage":"Provider source"} · {source.host} ↗</a>:null}
      </div>
      <dl className={w.receipt}>
        <div><dt>Observed</dt><dd>{stampUtc(q.observedAt)}</dd></div>
        <div><dt>Saved</dt><dd>{stampUtc(capturedAt)}</dd></div>
        <div><dt>{expired?"Past deadline":"Quote or display deadline"}</dt><dd>{q.expiresAt?stampUtc(q.expiresAt):"None supplied"}</dd></div>
        <div><dt>Customer profile</dt><dd>{ticket.profile==="business"?"Business":"Consumer"} · {q.eligibility==="documented"?"Documented":"Unconfirmed"}</dd></div>
        <div><dt>Payment methods</dt><dd>{q.payIn} → {q.payOut}</dd></div>
        <div><dt>Delivery</dt><dd>{q.delivery??(facts?.delivery?.label?facts.delivery.label+" (published)":"Unknown")}</dd></div>
        <div><dt>Quoted rate</dt><dd>{q.rate??"Unknown"}</dd></div>
        <div><dt>Reference</dt><dd>{reference?reference.rate+" · "+reference.source:"Unavailable"}</dd></div>
        <div><dt>Reference time</dt><dd>{stampUtc(reference?.observedAt)}</dd></div>
        {parts && <>
          <div><dt>Fee cost</dt><dd>{parts.feeBps} bp</dd></div>
          <div><dt>FX margin</dt><dd>{parts.fxBps} bp</dd></div>
          <div><dt>Total vs mid-market</dt><dd>{q.costBps} bp</dd></div>
        </>}
      </dl>
      {check?.reconciles && (q.payoutRounding
        ? <p>The provider quoted a whole-unit deposit of {amountLabel(q.payoutRounding.received)} {ticket.to} for a total debit of {amountLabel(q.payoutRounding.gross)} {ticket.from}. Railor includes the fee in your budget.</p>
        : <p>Fee and FX reconcile to the recorded payout.</p>)}
      {terms && scope && <p><a href={terms.href} target="_blank" rel="noreferrer">Product eligibility ↗</a>
        {" · Reviewed "+scope.reviewedOn+". Individual account checks still apply."}</p>}
      {q.offer==="unmarked" && <p>No promotion marked. Repeat-customer terms are unconfirmed.</p>}
      {q.offer!=="unmarked" && <p>Regular rate {q.standardRate??"unknown"} · Regular fee {q.standardFee===null?"unknown":fmt(q.standardFee)+" "+(q.feeCurrency??"")}
        {q.checkoutCredit!==null && <> · Checkout credit {fmt(q.checkoutCredit)} {ticket.from}</>}</p>}
      {limParts.length > 0 && <p>Transfer limits · <b>{limParts.join(" · ")}</b>
        {lim?.status === "below_min" ? " · Ticket below published min" : lim?.status === "above_max" ? " · Ticket above published max" : ""}</p>}
      {facts?.fees?.lines[0] && <p>Published fees · {facts.fees.lines[0]}</p>}
      {!quoteBlocker(record,q,Date.parse(record.payload.capturedAt))&&
        <QuoteCrosscheck key={record.id} q={q} record={record}/>}
      <small>Capture {record.id} · {q.slug}{q.product?" · "+q.product:""} · {badge(q)}</small>
    </div>
  </details>;
  })}</div>;
}
