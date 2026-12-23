"use client";

import { ArrowRight, ArrowUpRight, Bell, Check, ChevronDown, ChevronRight, Landmark, Radio, Tag, TrendingDown, TrendingUp } from "lucide-react";
import { ticketId, type Ticket } from "../../lib/collection-plan";
import { lastDueHour } from "../../lib/alert-coverage";
import type { Brief, TicketSummary } from "../../lib/pricing-brief";
import type { Signal } from "../../lib/intraday";
import { CURRENCY_HOME_COUNTRY } from "../../lib/price-destination";
import { ProviderLogo } from "../app/provider-logo";
import { badge, driver, highlights, movement, time, type Notice } from "./competitor-briefing";
import s from "./fx.module.css";
import b from "./pricing-today.module.css";

type Status={data?:Brief;error?:boolean;clock:number};
type Open=(t:Ticket,id?:string,signal?:Signal)=>void;
export const documented=(q:Signal)=>q.eligibility==="documented"&&q.previousEligibility==="documented";

export function statusLabel(row:TicketSummary,clock:number) {
  if(row.until && row.until<=clock)return "Recheck due";
  if(row.ready)return row.peers+" verified";
  if(row.peers>=2)return "Need repeat checks";
  if(row.reason==="Waiting for the latest scheduled check") {
    return row.checked && Date.parse(row.checked)>=lastDueHour(clock)?"Awaiting check":"Check overdue";
  }
  if(row.reason==="Payment method missing")return "Missing method";
  if(row.reason==="Customer eligibility unconfirmed")return "Profile unconfirmed";
  if(!row.checked)return "No checks";
  if(!row.seen)return "No quotes";
  return row.peers===1?"1 verified":"Review evidence";
}

export function DailyEvidence({row,clock,open,error,scheduled,published}:{
  row?:TicketSummary;clock:number;open:()=>void;error?:boolean;scheduled:boolean;published:boolean;
}) {
  const due=row?.until && row.until<=clock;
  const summary=!scheduled?"No scheduled checks for this selection":error?"Bank check unavailable":
    !row?"Checking bank quotes…":due?"Bank quotes due for a refresh":row.ready?
    row.peers+" verified bank quotes · "+row.repeats+" matching checks":
    row.reason==="Waiting for comparable quotes"?"Need two equivalent bank quotes":row.reason;
  return <div className={b.strip}>
    <b>{published?"Based on published fees":"Payment methods may differ"}</b>
    <small role="status">{summary}{row?.checked && <> · <time dateTime={row.checked}>{time(row.checked)} UTC</time></>}</small>
    <button className={s.textLink} onClick={open}>{scheduled?<><span>Compare bank transfers</span><span>Bank quotes</span></>:"See coverage"} <ArrowRight size={14}/></button>
  </div>;
}

const comparable=(row:TicketSummary,clock:number)=>row.ready && !!row.until && row.until>clock;
const signedBp=(n:number)=>(n<0?"−":n>0?"+":"")+Math.abs(n).toLocaleString("en-US")+" bp";

function BankRoute({row,clock,open}:{row:TicketSummary;clock:number;open:Open}) {
  const {ticket:t,checks}=row;
  const active=comparable(row,clock);
  const status=statusLabel(row,clock);
  return <button className={b.route} type="button" onClick={()=>open(t)} data-ready={active}
    title={active?row.repeats+" matching checks in 24h":status==="Recheck due"?status:row.reason}>
    <span className={b.pair}>
      <span aria-hidden className={b.flags}>{[t.from,t.to].map(code=>
        <i key={code} style={{backgroundImage:"url(/flags/"+(code==="EUR"?"EU":CURRENCY_HOME_COUNTRY[code])+".svg)"}}/>)}</span>
      <span><b>{t.from} <ArrowRight size={13} aria-hidden/><span className={b.sr}>to</span> {t.to}</b>
        <small>{t.amount.toLocaleString("en-US")} {t.from}</small></span>
    </span>
    <span className={b.checks}>
      <span>{checks}<span> / 24</span></span>
      <span className={b.meter} aria-hidden><span style={{width:Math.min(100,checks/24*100)+"%"}}/></span>
      <span className={b.sr}> hourly checks captured in the last day</span>
    </span>
    <span className={b.status}>{active&&<Check size={14} aria-hidden/>}{status}{active&&<span className={b.sr}> providers</span>}</span>
    <ChevronRight className={b.chevron} size={15} aria-hidden/>
  </button>;
}

function Move({label,notice,open}:{label:string;notice:Notice;open:Open}) {
  const {ticket:t,signal:q,captureId}=notice;
  const delta=q.kind==="cost"?q.changeBps:null;
  const Direction=delta===null?Tag:delta<0?TrendingDown:TrendingUp;
  return <button type="button" className={b.change} onClick={()=>open(t,captureId,q)}
    data-direction={delta===null?"offer":delta<0?"drop":"rise"}>
    <span className={b.identity}>
      <ProviderLogo slug={q.slug} name={q.name} size={34} className={b.logo} localOnly/>
      <span><b>{q.name}</b>
        <small className={b.terms}><span>{t.amount.toLocaleString("en-US")} {t.from} → {t.to}</span> <span>{q.payIn} → {q.payOut}</span></small></span>
    </span>
    <span className={b.delta}>
      <span>{label}</span>
      <strong><Direction size={19} aria-hidden/>{delta===null?<><span className={b.sr}>{movement(q)}</span>
        <span aria-hidden>{q.kind==="promotion_seen"?"Promo shown":"No longer shown"}</span></>:signedBp(delta)}</strong>
    </span>
    <span className={b.details}>
      {delta!==null&&q.components?<span className={b.drivers}>
        <span>Fee <b>{signedBp(q.components.feeBps)}</b></span>
        <span>FX <b>{signedBp(q.components.fxBps)}</b></span>
      </span>:<span>{driver(q)}</span>}
      {delta!==null&&<span className={q.offer==="unmarked"?b.sr:b.offer}>{badge(q)}</span>}
      {!documented(q)&&<span className={b.warning}>Profile unconfirmed</span>}
      <time dateTime={q.observedAt}>{time(q.observedAt)} UTC</time>
    </span>
  </button>;
}

export function PriorityBoard({data,clock,error,open,coverage,alerts,notices,loading,failed,threshold,profile,setProfile}:Status & {
  profile:Ticket["profile"];setProfile:(p:Ticket["profile"])=>void;
  open:Open;coverage:()=>void;alerts:()=>void;notices:Notice[];loading:boolean;failed:boolean;threshold:number;
}) {
  const rows=(data?.routes??[]).filter(r=>r.ticket.profile===profile);
  const changes=notices.filter(n=>n.ticket.profile===profile);
  const {cards,providers,counts}=highlights(changes);
  const ready=rows.filter(r=>comparable(r,clock));
  const review=rows.filter(r=>!comparable(r,clock)&&(r.checks>0||r.checked));
  const unchecked=rows.filter(r=>!comparable(r,clock)&&!r.checks&&!r.checked);
  const onlyUnchecked=!ready.length&&!review.length&&unchecked.length>1;
  const route=(row:TicketSummary)=><BankRoute key={ticketId(row.ticket)} row={row} clock={clock} open={open}/>;
  return <section className={b.brief} aria-label="Pricing briefing">
    <header>
      <div className={s.range} role="group" aria-label="Customer type for briefing">
        {(["personal","business"] as const).map(key=><button key={key} aria-pressed={profile===key} onClick={()=>setProfile(key)}>
          {key==="personal"?"Consumer":"Business"}</button>)}
      </div>
      <small className={b.asOf}>{data?"As of "+time(new Date(data.asOf).toISOString())+" UTC":"Hourly routes"}</small>
    </header>
    <dl className={b.summary} aria-label="Activity in the last 24 hours">
      <div><dt>Routes with repeat quotes</dt>
        <dd>{!data||error?"—":<>{ready.length}<span> / {rows.length} hourly</span></>}</dd>
      </div>
      <div><dt>Price and offer alerts</dt>
        <dd>{loading||failed?"—":changes.length}<span> in 24h</span></dd>
      </div>
      <div><dt>Providers with changes</dt>
        <dd>{loading||failed?"—":providers}</dd>
      </div>
    </dl>
    <div className={b.spread}>
      <section className={b.routes} aria-label="Bank transfers" data-dense={ready.length+review.length>4}>
        <header className={b.panelHead}>
          <h2><Landmark size={19} aria-hidden/>Bank transfers</h2>
          <button type="button" onClick={coverage}>Coverage <ArrowUpRight size={14} aria-hidden/></button>
          <small>Bank to bank · Hourly checks · Last 24h</small>
        </header>
        {error?<p role="alert">Checks unavailable. Refresh to verify coverage.</p>:!data?<p role="status">Checking evidence…</p>:
          !rows.length?<p>No hourly routes scheduled for this customer type.</p>:<>
            {onlyUnchecked?<p>No bank checks saved in the last 24 hours. Select a route below for its history.</p>:
              <div className={b.labels} aria-hidden><span>Route</span><span>Checks</span><span>Status</span></div>}
            {ready.map(route)}
            {review.map(route)}
            {unchecked.length<=1?unchecked.map(route):
              <details className={b.unchecked} key={profile}>
                <summary>{unchecked.length} routes without checks <ChevronDown size={16} aria-hidden/></summary>
                {onlyUnchecked&&<div className={b.labels} aria-hidden><span>Route</span><span>Checks</span><span>Status</span></div>}
                {unchecked.map(route)}
              </details>}
          </>}
      </section>
      <section className={b.moves} aria-label="Competitor moves">
        <header className={b.panelHead}>
          <h2><Radio size={20} aria-hidden/>Competitor moves</h2>
          <button type="button" onClick={alerts}>Alerts <ArrowUpRight size={14} aria-hidden/></button>
          <small>All routes · ±{threshold} bp and offers · Last 24h</small>
        </header>
        {failed?<p role="alert">Alerts unavailable. Refresh to try again.</p>:loading?<p role="status">Looking for changes…</p>:
          !cards.length?<div className={b.quiet}>
            <Bell size={22} aria-hidden/><b>No matching alerts</b>
            <p>No changes met your alert settings in the available checks. Gaps can hide changes.</p>
          </div>:<>
            <div className={b.counts} role="group" aria-label="All alerts by type">
              <span><TrendingDown size={15} aria-hidden/>{counts.drops} {counts.drops===1?"drop":"drops"}</span>
              <span><TrendingUp size={15} aria-hidden/>{counts.rises} {counts.rises===1?"rise":"rises"}</span>
              <span><Tag size={13} aria-hidden/>{counts.offers} {counts.offers===1?"offer":"offers"}</span>
            </div>
            <div className={b.events}>{cards.map(card=><Move key={card.label} {...card} open={open}/>)}</div>
          </>}
      </section>
    </div>
  </section>;
}
