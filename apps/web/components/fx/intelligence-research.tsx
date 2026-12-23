"use client";

import { useActionState, useMemo, useRef, useState } from "react";
import { ArrowUpRight, ChevronDown, Download, Search, SlidersHorizontal, Users, X } from "lucide-react";
import { sendContactMessage, type ContactState } from "../../app/(public)/contact/actions";
import modal from "./market.module.css";
import type { Ticket } from "../../lib/collection-plan";
import type { GapCause, QualityReport, RouteQuality } from "../../lib/intraday-quality";
import type { SourceItem, SourceReport } from "../../lib/intel-sources";
import { extractTransferLimits } from "../../lib/format-provider-facts";
import { providerFacts } from "../../lib/provider-facts";
import { ProviderLogo } from "../app/provider-logo";
import s from "./fx.module.css";
import m from "./intelligence-research.module.css";
import depth from "./coverage-depth.module.css";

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
    <button className={s.chip+" "+m.quoteRequest} aria-label="Request a pilot quote" onClick={()=>{setDraft(suggestion);dialog.current?.showModal();}}>
      <span>Request a pilot quote</span><span>Pilot quote</span>
    </button>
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
const gapLabels:Record<GapCause,string>={
  missed:"No check saved",
  empty:"No usable quotes",
  missingReference:"Missing reference rate",
  unknownMethod:"Payment method unknown",
  incomplete:"Incomplete or conflicting quote",
  ambiguous:"Multiple products from one provider",
  noPeer:"Only one provider",
  unconfirmed:"Profile eligibility unconfirmed",
  differentTerms:"Different methods or offers",
  otherPair:"Other pairs or terms only",
};
const pairCount=(route:RouteQuality)=>route.pair?.matched??0;
const fullPeriod=(route:RouteQuality)=>route.expected>0 && route.activeExpected===route.expected;
const matchRate=(route:RouteQuality)=>route.activeExpected?pairCount(route)/route.activeExpected:0;
const grade=(route:RouteQuality,target:number)=>!route.activeExpected?"waiting":
  !fullPeriod(route)?"partial":pairCount(route)*100>=target*route.activeExpected?"strong":"weak";

const depthMethod="Market depth requires at least three distinct providers with documented customer eligibility, no detected promotion and consistent fee and payout amounts. Payment methods and the benchmark stay fixed. Providers can change. The target is 95% of scheduled checks over 30 complete UTC days.";

function MarketDepth({routes,filter,select}:{routes:RouteQuality[];filter:string;select:(value:string)=>void}){
  const n=(status:RouteQuality["readiness"])=>routes.filter(r=>r.readiness===status).length;
  const qualifying=n("ready"), partial=n("partial"), waiting=n("no_history"), below=n("below_target");
  const total=(field:"comparable"|"documented"|"captured"|"activeExpected")=>
    routes.reduce((sum,r)=>sum+r[field],0).toLocaleString("en-US");
  return <section className={depth.overview} aria-label="30-day market depth">
    <div className={depth.headline}>
      <div><strong>{qualifying} of {routes.length}</strong> meet the 30-day depth target
        <small>3+ documented providers in 95% of scheduled checks</small>
      </div>
      <div className={depth.breakdown}>
        {partial>0 && <span>{partial} partial</span>}
        {waiting>0 && <span>{waiting} not started</span>}
        {below>0 && <span>{below} below target</span>}
        {(qualifying>0 || filter==="ready") && <button className={s.chip} aria-pressed={filter==="ready"}
          onClick={()=>select(filter==="ready"?"all":"ready")}>{filter==="ready"?"Show all":"View qualifying"}</button>}
      </div>
    </div>
    <details className={depth.funnel}>
      <summary>How many checks had comparable quotes?</summary>
      <div className={depth.steps}>
        <span>Scheduled checks <b>{total("activeExpected")}</b></span>
        <span>Checks saved <b>{total("captured")}</b></span>
        <span>2+ comparable providers <b>{total("comparable")}</b></span>
        <span>2+ documented providers <b>{total("documented")}</b></span>
      </div>
      <p>Intraday counts comparable providers even if customer eligibility is unknown. The pair report below lets you include those checks.</p>
      <p>{depthMethod} This measures historical coverage. Pricing proposals also require current quotes.</p>
    </details>
  </section>;
}

function QualityRow({route:r,fixed,target,open}:{
  route:RouteQuality;fixed:boolean;target:number;open:(t:Ticket,pair:RouteQuality["pair"])=>void;
}){
  const status=grade(r,target);
  const gaps=(Object.entries(r.gaps) as [GapCause,number][]).sort((a,b)=>b[1]-a[1]);
  const description=r.pair?r.pair.left+" vs "+r.pair.right:
    status==="waiting"?"No checks due in this period":!r.captured?"No checks saved":
    fixed?"No match for this pair":gaps[0]?gapLabels[gaps[0][0]]:"No comparable pair";
  return <details>
    <summary>
      <div className={m.provider}>
        <span className={m.marks} aria-hidden>
          {r.pair?<><ProviderLogo localOnly size={28} slug={r.pair.leftSlug} name={r.pair.left}/>
            <ProviderLogo localOnly size={28} slug={r.pair.rightSlug} name={r.pair.right}/></>:<Users size={18}/>}
        </span>
        <span><b>{display(r.ticket)}</b><small>{description}</small></span>
      </div>
      <div>{r.activeExpected>0 && <>
        <progress value={pairCount(r)} max={r.activeExpected} data-grade={status} aria-label="Checks with this pair on the same terms"/>
        <small>{pairCount(r)} / {r.activeExpected} matched{r.pair && r.pair.documented<r.pair.matched && <> · {r.pair.documented} documented</>}</small>
      </>}</div>
      <strong data-strong={status==="strong"}>
        {r.activeExpected?Math.floor(pairCount(r)*1000/r.activeExpected)/10+"%":"—"}
        {status==="partial" && <small className={m.partial}>Partial</small>}
      </strong><ChevronDown size={16}/>
    </summary>
    <div className={m.detail}>
      {status==="waiting"?<div className={s.between}>
        <small>No coverage score until the first scheduled check in a completed UTC day.</small>
        <button className={s.textLink} onClick={()=>open(r.ticket,null)}>Recent checks ↗</button>
      </div>:<>
        <div className={s.between}>
          <div className={m.summary}>
            <span><b>{r.activeExpected}</b> scheduled</span><span><b>{r.captured}</b> saved</span>
            <span><b>{r.observed}</b> with quotes</span>
            <span><b>{r.comparable}</b> comparable</span><span><b>{r.documented}</b> documented</span>
          </div>
          <button className={s.textLink} onClick={()=>open(r.ticket,r.pair)}>{r.pair?"View pair":"Recent checks"} ↗</button>
        </div>
        {status==="partial" && r.trackingSince && <small>Tracking from {date(r.trackingSince)} · {r.expected-r.activeExpected} earlier slots excluded</small>}
        <div className={depth.line}>
          <b>3+ documented providers</b>
          <span>{r.depth?.slots??0} / {r.activeExpected} checks</span>
          {r.depth && <span>{r.depth.payIn} → {r.depth.payOut} · {r.depth.benchmark} · {r.depth.days} {r.depth.days===1?"day":"days"}</span>}
          {r.readiness==="ready" && <b className={depth.pass}>30-day target met</b>}
          {r.readiness==="partial" && <span>Waiting for 30 complete days</span>}
          {r.readiness==="below_target" && <span>Below the 95% depth target</span>}
        </div>
        {r.pair && <div>{r.pair.origin} → {r.pair.destination} · {r.pair.payIn} → {r.pair.payOut} · {r.pair.offer==="unmarked"?"No promo shown":r.pair.offer==="intro"?"First transfer":"Discount"} · {r.pair.benchmark}
          <small>{r.pair.leftProduct||r.pair.left} / {r.pair.rightProduct||r.pair.right}</small>
          <small>Profile eligibility documented for both providers in {r.pair.documented} of {r.pair.matched} matches</small>
        </div>}
        {gaps.length>0 && <div className={m.gaps}>
          <b>Why {r.activeExpected-pairCount(r)} {r.activeExpected-pairCount(r)===1?"check":"checks"} didn’t match</b>
          <dl>{gaps.map(([cause,n])=><div key={cause}><dt>{gapLabels[cause]}</dt><dd>{n}</dd></div>)}</dl>
        </div>}
        {r.providers.map(p=><div className={s.between} key={p.slug}><span className={m.provider}><ProviderLogo localOnly size={23} slug={p.slug} name={p.name}/><b>{p.name}</b></span><span>{p.observed} observed · {p.matched} with peers</span></div>)}
        {r.lastObserved && <small>Last quote {date(r.lastObserved)}</small>}
      </>}
    </div>
  </details>;
}

export function QualityDesk({result,open,query,change}:{
  result:Result<QualityReport>;open:(t:Ticket,pair:RouteQuality["pair"])=>void;query:string;change:(q:string)=>void;
}) {
  const [term,setTerm]=useState("");
  const [filter,setFilter]=useState("all");
  const [target,setTarget]=useState(95);
  const [choosing,setChoosing]=useState(false);
  const [optionsOpen,setOptionsOpen]=useState(false);
  const params=new URLSearchParams(query);
  const [left,chooseLeft]=useState(params.get("left")??"");
  const [right,chooseRight]=useState(params.get("right")??"");
  const report=result?.data;
  if(!report)return <Loading error={result?.error}/>;
  const peers=[...new Map(report.routes.flatMap(r=>r.providers.map(p=>[p.slug,p.name] as const)))].sort((a,b)=>a[1].localeCompare(b[1]));
  const fixed=params.has("left");
  const codes=new Set(report.routes.flatMap(r=>[r.ticket.from,r.ticket.to]));
  const search=term.toUpperCase().replace(/\b([A-Z]{3})(?:\s+TO\s+|\s*[-→/]+>?\s*|\s+)([A-Z]{3})\b/g,
    (text,a,b)=>codes.has(a)&&codes.has(b)?a+b:text);
  const routes=report.routes.filter(r=>matches([display(r.ticket),r.ticket.from+r.ticket.to,...r.providers.map(p=>p.name)],search));
  const visible=routes.filter(r=>filter==="all" || (filter==="ready"?r.readiness==="ready":filter==="matched"?!!r.pair:grade(r,target)===filter))
    .sort((a,b)=>Number(fullPeriod(b))-Number(fullPeriod(a)) || matchRate(b)-matchRate(a) || pairCount(b)-pairCount(a) || b.captured-a.captured);
  const counts: [string,string,number][]=[
    ["all","All comparisons",routes.length],
    ["matched","With matches",routes.filter(r=>r.pair).length],
    ["strong","At pair target",routes.filter(r=>grade(r,target)==="strong").length],
    ["weak","Below pair target",routes.filter(r=>grade(r,target)==="weak").length],
    ["partial","Partial",routes.filter(r=>grade(r,target)==="partial").length],
    ["waiting","No history",routes.filter(r=>grade(r,target)==="waiting").length],
  ];
  const options=peers.map(([slug,name])=><option key={slug} value={slug}>{name}</option>);
  return <section className={s.panel+" "+m.report+" "+m.coverage}>
    <div className={s.between}>
      <h2>Competitor coverage</h2>
      <div className={s.row}>
        <PilotRequest suggestion={[term.trim(),...["left","right"].map(k=>peers.find(p=>p[0]===params.get(k))?.[1])].filter(Boolean).join(" · ")}/>
        <div className={s.range} role="group" aria-label="Completed days">{[7,28,30].map(d=><button key={d} aria-pressed={d===report.days} onClick={()=>{if(filter==="ready")setFilter("all");params.set("days",String(d));change(params.toString());}}>{d}D</button>)}</div>
      </div>
    </div>
    {report.days===30 && routes.length>0 && <MarketDepth routes={routes} filter={filter} select={setFilter}/>}
    <div className={m.tools+" "+m.coverageTools} data-expanded={optionsOpen}>
      <label className={m.search}><Search size={15} aria-hidden/>
        <input type="search" className={s.control} placeholder="Route or provider" aria-label="Search coverage" value={term} onChange={e=>setTerm(e.target.value)}/>
      </label>
      <button className={s.chip+" "+m.toggleOptions} aria-label="Coverage options" aria-expanded={optionsOpen}
        onClick={()=>{if(optionsOpen)setChoosing(false);setOptionsOpen(!optionsOpen);}}>
        <SlidersHorizontal size={15} aria-hidden="true"/>Options
      </button>
      <select className={s.control+" "+m.target} aria-label="Customer eligibility evidence" value={report.eligibility}
        onChange={e=>{params.set("eligibility",e.target.value);change(params.toString());}}>
        <option value="documented">Documented profiles</option>
        <option value="all">Include unconfirmed</option>
      </select>
      <select className={s.control+" "+m.target} aria-label="Pair coverage target" value={target} onChange={e=>setTarget(Number(e.target.value))}>
        {[95,90,80].map(n=><option key={n} value={n}>{n}% pair target</option>)}
      </select>
      <button className={s.chip} aria-expanded={choosing} onClick={()=>setChoosing(v=>!v)}>
        <Users size={15}/>{fixed?"Change pair":"Compare a pair"}<ChevronDown size={14}/>
      </button>
      <button className={s.chip} disabled={!visible.length} onClick={()=>download("railor-coverage-"+report.end.slice(0,10)+".json",{
        start:report.start,exclusiveEnd:report.end,peerSelection:fixed?[params.get("left"),params.get("right")]:"most frequent pair per transaction",
        targetPercent:target,eligibility:report.eligibility,gapLabels,
        ...(report.days===30?{marketDepth:{days:30,providers:3,targetPercent:95,methodology:depthMethod}}:{}),
        methodology:"Complete UTC days. Divide identical pair matches by activeExpected. This includes misses from the first saved collector slot for the plan. Only full periods qualify for the target. Documented counts when profile eligibility is known for both providers. Each gap has one primary cause.",
        routes:visible,
      })}><Download size={14}/>Export report</button>
    </div>
    {choosing && <div className={m.tools+" "+m.pick}>
      <select className={s.control} aria-label="First competitor" value={left} onChange={e=>chooseLeft(e.target.value)}><option value="">First competitor</option>{options}</select>
      <select className={s.control} aria-label="Second competitor" value={right} onChange={e=>chooseRight(e.target.value)}><option value="">Second competitor</option>{options}</select>
      <button className={s.primary} disabled={!left||!right||left===right} onClick={()=>{params.set("left",left);params.set("right",right);change(params.toString());setChoosing(false);}}>Check pair</button>
      {left && left===right && <small role="alert">Choose two different providers.</small>}
    </div>}
    <div className={m.mobileFilter}>
      <select className={s.control} aria-label="Filter by coverage" value={filter} onChange={e=>setFilter(e.target.value)}>
        {filter==="ready" && <option value="ready">30-day target met ({visible.length})</option>}
        {counts.map(([value,label,n])=><option key={value} value={value}>{label} ({n})</option>)}
      </select>
      <small>{target}% pair target · {report.eligibility==="all"?"All profiles":"Documented profiles"}</small>
    </div>
    <div className={m.filters} role="group" aria-label="Filter by coverage">
      {counts.map(([value,label,n])=><button key={value} aria-pressed={filter===value} onClick={()=>setFilter(value)}>{label}<b>{n}</b></button>)}
    </div>
    <div className={s.between}>
      <small>{fixed?["left","right"].map(k=>peers.find(p=>p[0]===params.get(k))?.[1]??params.get(k)).join(" vs "):"Most frequent pair per transfer"} · {report.days} days through {new Date(Date.parse(report.end)-1).toISOString().slice(0,10)} UTC</small>
      {fixed && <button className={s.textLink} onClick={()=>{chooseLeft("");chooseRight("");params.delete("left");params.delete("right");change(params.toString());setChoosing(false);}}>Reset pair</button>}
      <details className={m.method}><summary>How we count matches</summary>
        <p>Daily shows individual quotes. Intraday checks for equivalent payment methods, offer type and pricing terms in one check. Coverage counts completed UTC days and uses documented customer profiles by default.</p>
        <p>Each row tracks one amount and customer profile. We count the same pair of products, methods, offer type and reference source across checks. Documented matches also have evidence of profile eligibility for both providers.</p>
        <p>Tracking begins at the first saved check across the collection plan, even if it returned no quotes. Missed checks count. Partial periods are excluded from target ratings.</p>
      </details>
    </div>
    {report.eligibility==="all" && <small role="status">Includes quotes where customer eligibility is unknown. Check eligibility before using these prices.</small>}
    {visible.length===0 && <p className={m.empty}>No matching routes.</p>}
    <div className={m.list}>{visible.map(r=><QualityRow key={r.key} route={r} fixed={fixed} target={target} open={open}/>)}</div>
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
  const chunk=40;
  const [limit,setLimit]=useState(chunk);
  function filterStatus(next:string) { setStatus(next); setLimit(chunk); }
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
      <button className={s.chip} aria-pressed={status==="changed"} onClick={()=>filterStatus(status==="changed"?"all":"changed")}>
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
        <input type="search" className={s.control} aria-label="Find provider sources" value={term} placeholder="Provider, website, limit or currency" onChange={e=>{setTerm(e.target.value);setLimit(chunk);}}/>
      </label>
      <select className={s.control} aria-label="Source status" value={status} onChange={e=>filterStatus(e.target.value)}>
        <option value="all">All pages</option>{Object.entries(labels).map(([k,v])=><option value={k} key={k}>{v}</option>)}
      </select>
    </div>
    <div className={s.between}>
      <small role="status">{items.length>limit?limit+" of ":""}{items.length} {items.length===1?"page":"pages"} · Past 90 days · Limits shown for {from} → {to}</small>
      <small>{data.enabled?"Daily checks via Exa":"Scheduled checks off"}{data.latestRun?" · Last run "+date(data.latestRun):""}</small>
    </div>
    {!items.length && <p className={m.empty}>{status==="changed"&&!term?"No changes to review.":"No matching sources."}</p>}
    <div className={m.list}>{items.slice(0,limit).map(({ item: p, meta })=><details key={p.url}>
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
    {items.length>limit && <button type="button" className={s.showMore} onClick={()=>setLimit(n=>n+chunk)}>
      Show {Math.min(chunk,items.length-limit)} more sources · {items.length-limit} remaining
    </button>}
    <small>Documentation covers {data.documentedCountries} country pairs across Railor’s route directory. Check Coverage for actual price matches.</small>
  </section>;
}
