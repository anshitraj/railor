"use client";

import { ArrowUpRight } from "lucide-react";
import type { Ticket } from "../../lib/collection-plan";
import { fmt } from "../../lib/fx-insights";
import type { Observation, Signal } from "../../lib/intraday";
import { ProviderLogo } from "../app/provider-logo";
import s from "./fx.module.css";
import w from "./intraday.module.css";

export type Notice={id:string; captureId:string; captured:string; ticket:Ticket; signal:Signal};
export const ticketLabel=(t:Ticket)=>fmt(t.amount)+" "+t.from+" → "+t.to+" · "+(t.profile==="personal"?"Consumer":"Business");
export const time=(stamp:string)=>new Date(stamp).toLocaleString("en-GB",{timeZone:"UTC",day:"numeric",month:"short",hour:"2-digit",minute:"2-digit"});
export const badge=(q:Pick<Observation,"offer">)=>q.offer==="intro"?"First transfer":q.offer==="discount"?"Discount":"No promo shown";
export const movement=(q:Signal)=>q.kind==="promotion_seen"?"Promotion detected":q.kind==="promotion_absent"?"Promotion no longer shown":(q.changeBps!>0?"Cost rose ":"Cost fell ")+fmt(Math.abs(q.changeBps!))+" bp";
const signed=(n:number)=>n>0?"+"+n:String(n);

export function driver(q:Signal) {
  if(q.kind!=="cost")return q.previousOffer?badge({offer:q.previousOffer})+" → "+badge(q):badge(q);
  if(!q.components)return "Fee and FX split unavailable";
  return "Fee "+signed(q.components.feeBps)+" bp · FX "+signed(q.components.fxBps)+" bp";
}

/** A snapshot of single moves. Never sum across amounts, intervals or terms. */
export function highlights(notices:Notice[]) {
  const cuts=notices.filter(n=>n.signal.kind==="cost" && n.signal.changeBps!<0);
  const rises=notices.filter(n=>n.signal.kind==="cost" && n.signal.changeBps!>0);
  const offers=notices.filter(n=>n.signal.kind!=="cost");
  const latest=(a:Notice,b:Notice)=>Date.parse(b.captured)-Date.parse(a.captured);
  const biggest=(a:Notice,b:Notice)=>Math.abs(b.signal.changeBps!)-Math.abs(a.signal.changeBps!) || latest(a,b);
  const cards=[
    {label:"Largest cost drop",notice:cuts.sort(biggest)[0]},
    {label:"Largest cost rise",notice:rises.sort(biggest)[0]},
    {label:"Latest offer change",notice:offers.sort(latest)[0]},
  ];
  return {
    counts:{drops:cuts.length,rises:rises.length,offers:offers.length},
    providers:new Set(notices.map(n=>n.signal.slug)).size,
    routes:new Set(notices.map(n=>n.ticket.from+n.ticket.to)).size,
    cards:cards.flatMap(({notice,label})=>notice?[{label,notice}]:[]),
  };
}

export function CompetitorBriefing({notices,open}:{notices:Notice[];open:(t:Ticket,id:string,q:Signal)=>void}) {
  if(!notices.length)return null;
  const {providers,routes,cards}=highlights(notices);
  return <section className={w.brief} aria-label="Daily briefing">
    <div className={s.between}>
      <h3>Daily briefing</h3>
      <small>{providers} {providers===1?"provider":"providers"} · {routes} {routes===1?"route":"routes"} · Single changes in the filtered alerts</small>
    </div>
    <div className={w.highlights}>
      {cards.map(({label,notice})=>{
        const {ticket,signal:q,captureId}=notice;
        return <button type="button" key={label} onClick={()=>open(ticket,captureId,q)}>
          <span className={s.between}>{label}<ArrowUpRight size={15} aria-hidden="true"/></span>
          <span className={w.identity}><ProviderLogo slug={q.slug} name={q.name} size={27} localOnly/>
            <b>{q.name}</b></span>
          <strong>{movement(q)}</strong>
          <span>{driver(q)}</span>
          <small>{ticketLabel(ticket)}</small>
          <small>{q.payIn} → {q.payOut}{q.kind==="cost"?" · "+badge(q):""}</small>
          <small>{time(q.observedAt)} UTC</small>
        </button>;
      })}
    </div>
  </section>;
}
