"use client";

import { useActionState, useMemo, useRef, useState } from "react";
import { ArrowUpRight, ChevronDown, Download, Search, Users, X } from "lucide-react";
import { sendContactMessage, type ContactState } from "../../app/(public)/contact/actions";
import modal from "./market.module.css";
import type { Ticket } from "../../lib/collection-plan";
import type { QualityReport, RouteQuality } from "../../lib/intraday-quality";
import type { SourceItem, SourceReport } from "../../lib/intel-sources";
import { extractTransferLimits } from "../../lib/format-provider-facts";
import { providerFacts } from "../../lib/provider-facts";
import { ProviderLogo } from "../app/provider-logo";
import s from "./fx.module.css";
import m from "./intelligence-research.module.css";

type Result<T>={data?:T;error?:boolean}|undefined;
const date=(v:string)=>new Date(v).toLocaleString("en-GB",{timeZone:"UTC",day:"numeric",month:"short",hour:"2-digit",minute:"2-digit"})+" UTC";
const display=(t:Ticket)=>t.amount.toLocaleString("en-US")+" "+t.from+" → "+t.to+" · "+(t.profile==="personal"?"Consumer":"Business");
function matches(tags:string[],term:string) {
  const all=tags.join(" ").replace(/,/g,"").toLowerCase();
  return term.toLowerCase().replace(/,/g,"").split(/\s+/).every(t=>all.includes(t));
}
function Loading({error}:{error?:boolean}) {
  return <section className={s.panel}>{error?<p role="alert">Couldn’t load this report. Try Refresh.</p>:<p role="status">Loading report…</p>}</section>;
}
function PilotRequest({suggestion}:{suggestion:string}) {
  const dialog=useRef<HTMLDialogElement>(null);
  const [draft,setDraft]=useState("");
  const [email,setEmail]=useState("");
  const [state,submit,pending]=useActionState<ContactState,FormData>(async(previous,form)=>{
    const scope=String(form.get("scope")??"").trim();
    if(scope.length<10)return {sent:false,error:"Include your route and the providers you want to track."};
    const message=new FormData();
    message.set("topic","enterprise");
    message.set("email",String(form.get("email")??""));
    message.set("website",String(form.get("website")??""));
    message.set("message",["Pricing intelligence · Request for a paid pilot quote",scope,
      "Delivery · "+String(form.get("delivery"))].join("\n"));
    try {return await sendContactMessage(previous,message);}
    catch {return {sent:false,error:"Couldn’t send your request. Please try again."};}
  },{sent:false});
  return <>
    <button className={s.chip} onClick={()=>{setDraft(suggestion);dialog.current?.showModal();}}>Request a pilot quote</button>
    <dialog className={modal.dialog} ref={dialog} aria-label="Pricing pilot">
      <div className={s.between}><h2>Request a pilot quote</h2>
        <button type="button" aria-label="Close pilot" className={s.icon} onClick={()=>dialog.current?.close()}><X size={16}/></button>
      </div>
      {state.sent?<p role="status">Request sent to Railor. We’ll reply by email.</p>:
        <form action={submit} className={m.pilot}>
          <label>Routes, amounts and competitors
            <textarea name="scope" minLength={10} maxLength={1800} required value={draft} onChange={e=>setDraft(e.target.value)}
              placeholder="1,000 USD to INR, two providers, hourly checks" rows={4}/>
          </label>
          <label>Delivery<select className={s.control} name="delivery">
            <option>Dashboard</option><option>Daily data files</option><option>API</option>
          </select></label>
          <label>Work email<input type="email" name="email" autoComplete="email" maxLength={200} required
            className={s.control} value={email} onChange={e=>setEmail(e.target.value)}/></label>
          <input type="hidden" name="website" value=""/>
          <small>Railor will review coverage, usage rights and pricing. Requesting a quote creates no charge.</small>
          {state.error && <p role="alert">{state.error} {state.fallback}</p>}
          <button className={s.primary} disabled={pending}>{pending?"Sending…":"Send request to Railor"}</button>
        </form>}
    </dialog>
  </>;
}
function download(name:string,body:unknown) {
  const url=URL.createObjectURL(new Blob([JSON.stringify(body,null,2)],{type:"application/json"}));
  const el=document.createElement("a");
  el.href=url;el.download=name;el.click();window.setTimeout(()=>URL.revokeObjectURL(url),1000);
}
export function QualityDesk({result,open,query,change}:{
  result:Result<QualityReport>;open:(t:Ticket,pair:RouteQuality["pair"])=>void;query:string;change:(q:string)=>void;
}) {
  const [term,setTerm]=useState("");
  const [filter,setFilter]=useState("all");
  const [choosing,setChoosing]=useState(false);
  const params=new URLSearchParams(query);
  const [left,chooseLeft]=useState(params.get("left")??"");
  const [right,chooseRight]=useState(params.get("right")??"");
  const report=result?.data;
  if(!report)return <Loading error={result?.error}/>;
  const peers=[...new Map(report.routes.flatMap(r=>r.providers.map(p=>[p.slug,p.name] as const)))].sort((a,b)=>a[1].localeCompare(b[1]));
  const fixed=params.has("left");
  const rank=(r:QualityReport["routes"][number])=>r.expected?(r.pair?.matched??0)/r.expected:0;
  const routes=report.routes.filter(r=>matches([display(r.ticket),r.ticket.from+r.ticket.to,...r.providers.map(p=>p.name)],term));
  const visible=routes.filter(r=>filter==="all" || (filter==="matched"?!!r.pair:filter==="strong"?rank(r)>=.8:rank(r)<.8))
    .sort((a,b)=>rank(b)-rank(a)||b.matched/b.expected-a.matched/a.expected);
  const counts: [string,string,number][]=[
    ["all","All routes",routes.length],
    ["matched","With matches",routes.filter(r=>r.pair).length],
    ["strong","80% or better",routes.filter(r=>rank(r)>=.8).length],
    ["weak","Under 80%",routes.filter(r=>rank(r)<.8).length],
  ];
  const options=peers.map(([slug,name])=><option key={slug} value={slug}>{name}</option>);
  return <section className={s.panel+" "+m.report}>
    <div className={s.between}>
      <h2>Competitor coverage</h2>
      <div className={s.row}>
        <PilotRequest suggestion={[term.trim(),...["left","right"].map(k=>peers.find(p=>p[0]===params.get(k))?.[1])].filter(Boolean).join(" · ")}/>
        <div className={s.range}>{[7,28].map(d=><button key={d} aria-pressed={d===report.days} onClick={()=>{params.set("days",String(d));change(params.toString());}}>{d}D</button>)}</div>
      </div>
    </div>
    <div className={m.tools}>
      <label className={m.search}><Search size={15} aria-hidden/>
        <input type="search" className={s.control} placeholder="Route or provider" aria-label="Search coverage" value={term} onChange={e=>setTerm(e.target.value)}/>
      </label>
      <button className={s.chip} aria-expanded={choosing} onClick={()=>setChoosing(v=>!v)}>
        <Users size={15}/>{fixed?"Change pair":"Compare a pair"}<ChevronDown size={14}/>
      </button>
      <button className={s.chip} disabled={!visible.length} onClick={()=>download("railor-coverage-"+report.end.slice(0,10)+".json",{
        start:report.start,exclusiveEnd:report.end,peerSelection:fixed?[params.get("left"),params.get("right")]:"most frequent pair per transaction",
        methodology:"Complete UTC days. Matches for two fixed products and methods divided by scheduled checks. Includes missed checks.",
        routes:visible,
      })}><Download size={14}/>Export report</button>
    </div>
    {choosing && <div className={m.tools+" "+m.pick}>
      <select className={s.control} aria-label="First competitor" value={left} onChange={e=>chooseLeft(e.target.value)}><option value="">First competitor</option>{options}</select>
      <select className={s.control} aria-label="Second competitor" value={right} onChange={e=>chooseRight(e.target.value)}><option value="">Second competitor</option>{options}</select>
      <button className={s.primary} disabled={!left||!right||left===right} onClick={()=>{change(new URLSearchParams({days:String(report.days),left,right}).toString());setChoosing(false);}}>Check pair</button>
      {left && left===right && <small role="alert">Choose two different providers.</small>}
    </div>}
    <div className={m.filters} role="group" aria-label="Filter by coverage">
      {counts.map(([value,label,n])=><button key={value} aria-pressed={filter===value} onClick={()=>setFilter(value)}>{label}<b>{n}</b></button>)}
    </div>
    <div className={s.between}>
      <small>{fixed?["left","right"].map(k=>peers.find(p=>p[0]===params.get(k))?.[1]??params.get(k)).join(" vs "):"Most frequent pair per transfer"} · {report.days} complete days through {new Date(Date.parse(report.end)-1).toISOString().slice(0,10)} UTC</small>
      {fixed && <button className={s.textLink} onClick={()=>{chooseLeft("");chooseRight("");change("days="+report.days);setChoosing(false);}}>Reset pair</button>}
    </div>
    {visible.length===0 && <p className={m.empty}>No matching routes.</p>}
    <div className={m.list}>{visible.map(r=><details key={r.key}>
      <summary>
        <div className={m.provider}>
          <span className={m.marks} aria-hidden>
            {r.pair?<><ProviderLogo localOnly size={28} slug={r.pair.leftSlug} name={r.pair.left}/>
              <ProviderLogo localOnly size={28} slug={r.pair.rightSlug} name={r.pair.right}/></>:<Users size={18}/>}
          </span>
          <span><b>{display(r.ticket)}</b><small>{r.pair?r.pair.left+" vs "+r.pair.right:r.captured?"No comparable pair":"No checks saved"}</small></span>
        </div>
        <div><progress value={rank(r)} max={1} aria-label="Share of scheduled checks with a match"/><small>{r.pair?.matched??0} / {r.expected} scheduled</small></div>
        <strong data-strong={rank(r)>=.8}>{Math.floor(rank(r)*1000)/10}%</strong><ChevronDown size={16}/>
      </summary>
      <div className={m.detail}>
        <div className={s.between}><span>{r.captured} saved · {r.matched} with any match</span><button className={s.textLink} onClick={()=>open(r.ticket,r.pair)}>{r.pair?"View pair":"Recent checks"} ↗</button></div>
        {r.pair && <div>{r.pair.origin} → {r.pair.destination} · {r.pair.payIn} → {r.pair.payOut} · {r.pair.offer==="unmarked"?"No promo shown":r.pair.offer==="intro"?"First transfer":"Discount"} · {r.pair.benchmark}
          <small>{r.pair.leftProduct||r.pair.left} / {r.pair.rightProduct||r.pair.right}</small></div>}
        {r.providers.map(p=><div className={s.between} key={p.slug}><span className={m.provider}><ProviderLogo localOnly size={23} slug={p.slug} name={p.name}/><b>{p.name}</b></span><span>{p.observed} observed · {p.matched} with peers</span></div>)}
        {r.lastObserved && <small>Last quote {date(r.lastObserved)}</small>}
      </div>
    </details>)}</div>
    <small>Coverage counts matches against all scheduled checks, including misses.</small>
  </section>;
}

const labels:Record<SourceItem["status"],string>={pending:"Pending",changed:"Changed",missing:"Read failed",unpriced:"No fee figures",baseline:"First reading",stable:"Unchanged"};
type SourceRoute = Pick<Ticket,"from"|"to">;
function limitBrief(slug: string, route:SourceRoute) {
  const facts = providerFacts(slug, route);
  const lines = facts?.limits?.lines ?? [];
  const summary = lines.length ? extractTransferLimits(lines, route) : null;
  const parts: string[] = [];
  if (summary?.min) parts.push("Min " + summary.min.formatted);
  if (summary?.max) parts.push("Max " + summary.max.formatted + (summary.max.qualifier ? " " + summary.max.qualifier : ""));
  return { facts, summary, text: parts.join(" · ") };
}
export function SourcesDesk({result,route}:{result:Result<SourceReport>;route:SourceRoute}) {
  const [term,setTerm]=useState("");
  const [status,setStatus]=useState("all");
  const data=result?.data;
  const {from,to}=route;
  const facts=useMemo(()=>new Map([...new Set(data?.items.map(p=>p.slug))].map(slug=>[slug,limitBrief(slug,{from,to})])),[data,from,to]);
  if(!data)return <Loading error={result?.error}/>;
  const enriched = data.items.map(p => ({ item:p, meta:facts.get(p.slug)! }));
  const withLimitsCount = [...facts.values()].filter(meta=>meta.text).length;
  const changes=data.items.filter(p=>p.status==="changed").length;
  const items = enriched.filter(({ item: p, meta }) =>
    (status==="all"||p.status===status) &&
    matches([p.name, p.url, meta.text, meta.facts?.delivery?.label ?? "", ...p.routes], term),
  );
  return <section className={s.panel+" "+m.report}>
    <div className={s.between}>
      <h2>Provider sources</h2>
      <button className={s.chip} aria-pressed={status==="changed"} onClick={()=>setStatus(status==="changed"?"all":"changed")}>
        Changes to review · {changes}
      </button>
    </div>
    <div className={m.summary}>
      <span><b>{facts.size}</b> providers</span>
      <span><b>{withLimitsCount}</b> with published limits</span>
      <span><b>{data.items.filter(p=>p.last?.state==="priced").length} / {data.items.length}</b> pages with figures</span>
    </div>
    {data.pendingRun && <p role="status">Waiting for the latest source check.</p>}
    <div className={m.tools}>
      <label className={m.search}><Search size={15} aria-hidden/>
        <input type="search" className={s.control} aria-label="Find provider sources" value={term} placeholder="Provider, website, limit or currency" onChange={e=>setTerm(e.target.value)}/>
      </label>
      <select className={s.control} aria-label="Source status" value={status} onChange={e=>setStatus(e.target.value)}>
        <option value="all">All pages</option>{Object.entries(labels).map(([k,v])=><option value={k} key={k}>{v}</option>)}
      </select>
    </div>
    <div className={s.between}>
      <small>{items.length} pages · Past 90 days · Limits shown for {from} → {to}</small>
      <small>{data.enabled?"Daily checks via Exa":"Scheduled checks off"}{data.latestRun?" · Last run "+date(data.latestRun):""}</small>
    </div>
    {!items.length && <p className={m.empty}>{status==="changed"&&!term?"No changes to review.":"No matching sources."}</p>}
    <div className={m.list}>{items.map(({ item: p, meta })=><details key={p.url}>
      <summary><div className={m.provider}><ProviderLogo localOnly size={32} slug={p.slug} name={p.name}/><span><b>{p.name}</b><small>{new URL(p.url).hostname}</small></span></div>
        <div className={m.sourceTime}>{p.last?date(p.last.checkedAt):"Not checked"}<small>{meta.text || meta.facts?.delivery?.label}</small></div>
        <strong data-status={p.status}>{labels[p.status]}</strong><ChevronDown size={16}/></summary>
      <div className={m.detail}>
        {p.last && <small>Last checked {date(p.last.checkedAt)}{p.last.topics.length?" · "+p.last.topics.join(" · "):""}</small>}
        {p.status==="changed" && <div>{!!p.added.length && <div>Now shown · {p.added.join(", ")}</div>}
          {!!p.removed.length && <div>No longer found · {p.removed.join(", ")}</div>}</div>}
        {p.last?.state==="priced" && <div>Page figures · {p.last.figures.join(", ")}</div>}
        {p.prior && <small>Earlier reading · {date(p.prior.checkedAt)} · {p.prior.figures.join(", ")}</small>}
        {meta.text && <div>Transfer limits · <b>{meta.text}</b>{meta.facts?.limits?.lines.length ? <small>{meta.facts.limits.lines.join(" ")}</small> : null}</div>}
        {meta.facts?.delivery && <div>Delivery · <b>{meta.facts.delivery.label}</b>{meta.facts.delivery.detail ? <small>{meta.facts.delivery.detail}</small> : null}</div>}
        {meta.facts?.fees?.lines.length ? <div>Published fees<small>{meta.facts.fees.lines.join(" ")}</small></div> : null}
        {meta.facts?.tax?.lines.length ? <div>Tax treatment<small>{meta.facts.tax.lines.join(" ")}</small></div> : null}
        {p.last?.digest && <small>Source record · {p.last.id}<br/>Text SHA-256 · {p.last.digest}</small>}
        {p.routes.length>0 && <div>Documented routes for this provider<small>{p.routes.join(" • ")}</small></div>}
        <a className={s.textLink} href={p.url} target="_blank" rel="noreferrer">View original page <ArrowUpRight size={14}/></a>
      </div></details>)}</div>
    <small>Documentation covers {data.documentedCountries} country pairs across Railor’s route directory. Check Coverage for actual price matches.</small>
  </section>;
}
