"use client";

import { ArrowRight, ArrowUpRight, Check, ChevronRight } from "lucide-react";
import { ticketId, type Ticket } from "../../lib/collection-plan";
import { lastDueHour } from "../../lib/alert-coverage";
import type { Brief, TicketSummary } from "../../lib/pricing-brief";
import type { Signal } from "../../lib/intraday";
import { CURRENCY_HOME_COUNTRY } from "../../lib/price-destination";
import { ProviderLogo } from "../app/provider-logo";
import { badge, driver, highlights, movement, ticketLabel, time, type Notice } from "./competitor-briefing";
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
    <div><b>{published?"Published fees":"Daily prices"} can include providers without matching bank terms.</b>
      <small role="status">{summary}{row?.checked?" · "+time(row.checked)+" UTC":""}</small></div>
    <button className={s.textLink} onClick={open}>{scheduled?"Inspect bank quotes":"See coverage"} <ArrowRight size={14}/></button>
  </div>;
}

export function PriorityBoard({data,clock,error,open,coverage,alerts,notices,loading,failed,threshold,profile,setProfile}:Status & {
  profile:Ticket["profile"];setProfile:(p:Ticket["profile"])=>void;
  open:Open;coverage:()=>void;alerts:()=>void;notices:Notice[];loading:boolean;failed:boolean;threshold:number;
}) {
  const rows=(data?.routes??[]).filter(r=>r.ticket.profile===profile);
  const {cards}=highlights(notices.filter(n=>n.ticket.profile===profile));
  const count=rows.filter(r=>r.ready&&r.until&&r.until>clock).length;
  return <section className={b.brief} aria-label="Pricing briefing">
    <header>
      <div className={s.range} role="group" aria-label="Customer type for briefing">
        {(["personal","business"] as const).map(key=><button key={key} aria-pressed={profile===key} onClick={()=>setProfile(key)}>
          {key==="personal"?"Consumer":"Business"}</button>)}
      </div>
      <small>{data?"As of "+time(new Date(data.asOf).toISOString())+" UTC":"Hourly routes"}</small>
    </header>
    <div className={b.spread}>
      <div className={b.routes}>
        <div className={s.between}><h2>Bank transfers</h2>
          <button className={s.textLink} onClick={coverage}>Coverage <ArrowUpRight size={14}/></button></div>
        {error?<p role="alert">Checks unavailable. Refresh to verify coverage.</p>:!data?<p role="status">Checking evidence…</p>:<>
          <small>{count} of {rows.length} hourly routes have repeat matches for pricing</small>
          {rows.map(row=>{
            const t=row.ticket;
            const active=!!row.until&&row.until>clock&&row.ready;
            const note=statusLabel(row,clock);
            return <button key={ticketId(t)} className={b.route} onClick={()=>open(t)} data-ready={active}
              title={active?row.repeats+" matching checks in 24h":note==="Recheck due"?note:row.reason}>
              <span aria-hidden className={b.flags}>{[t.from,t.to].map(code=>
                <i key={code} style={{backgroundImage:"url(/flags/"+(code==="EUR"?"EU":CURRENCY_HOME_COUNTRY[code])+".svg)"}}/>)}</span>
              <b>{t.amount.toLocaleString("en-US")} {t.from} → {t.to}</b>
              <span>{active&&<Check size={13}/>}{note}</span><ChevronRight size={14}/>
            </button>;
          })}
        </>}
      </div>
      <div className={b.moves}>
        <div className={s.between}><h2>Competitor moves</h2>
          <button className={s.textLink} onClick={alerts}>Alerts <ArrowUpRight size={14}/></button></div>
        <small>Last 24 hours · All monitored routes · ±{threshold} bp and offers</small>
        {failed?<p role="alert">Alerts unavailable. Refresh to try again.</p>:loading?<p role="status">Looking for changes…</p>:
          !cards.length?<p>No matching alerts in available checks. Gaps can hide changes.</p>:
          cards.map(({label,notice:n})=>{
            const q=n.signal;
            return <button className={b.change} key={label} onClick={()=>open(n.ticket,n.captureId,q)}>
              <ProviderLogo slug={q.slug} name={q.name} size={30} localOnly/>
              <span><small>{label} · {time(q.observedAt)} UTC</small>
                <span className={b.line}><b>{q.name}</b><strong>{movement(q)}</strong></span>
                <small>{ticketLabel(n.ticket)} · {q.payIn} → {q.payOut}</small>
                <small>{driver(q)}{q.kind==="cost"?" · "+badge(q):""}{!documented(q)?" · Profile unconfirmed":""}</small>
              </span>
            </button>;
          })}
      </div>
    </div>
  </section>;
}
