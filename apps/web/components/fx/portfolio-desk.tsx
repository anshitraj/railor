"use client";

import { useEffect, useState } from "react";
import { ArrowRight, ArrowUpRight, Check, ChevronDown, CircleAlert, Pencil, Plus, Search, Trash2 } from "lucide-react";
import { loadPortfolio, updatePortfolio, type Portfolio } from "../../app/app/intelligence/portfolio";
import { economics, policyKey, type Policy, type Recommendation } from "../../lib/portfolio";
import { decimals, money } from "../../lib/price-decision";
import type { Ticket } from "../../lib/collection-plan";
import { CURRENCY_HOME_COUNTRY } from "../../lib/price-destination";
import { stampUtc } from "../../lib/quote-evidence";
import { ProviderLogo } from "../app/provider-logo";
import { PortfolioInput, routeName, segment } from "./portfolio-input";
import { TrialResults } from "./portfolio-results";
import s from "./fx.module.css";
import c from "./portfolio.module.css";

type Props={briefing:React.ReactNode;scope:string;reload:number;initial?:Ticket;open:(t:Ticket,id?:string)=>void;coverage:()=>void};
type Command=Parameters<typeof updatePortfolio>[1];

function label(p:Policy) {
  return segment(p)+" · "+p.payIn+" → "+p.payOut;
}

function Mark({p}:{p:Policy}){
  return <span className={c.mark} aria-hidden="true">{[p.from,p.to].map(currency=>
    <i key={currency} style={{backgroundImage:"url(/flags/"+(currency==="EUR"?"EU":CURRENCY_HOME_COUNTRY[currency])+".svg)"}}/>)}</span>;
}

function PayoutTest({p,initial}:{p:Policy;initial:number}){
  const [input,setInput]=useState(String(initial));
  const [demand,setDemand]=useState(0);
  const amount=Number(input);
  const valid=/^\d+(\.\d+)?$/.test(input) && amount>0 && amount<=1e12 && Number(amount.toFixed(decimals(p.to)))===amount;
  const volume=Math.round(p.volume*(1+demand/100));
  const model=economics(p,valid?amount:initial,volume);
  return <details className={c.test}>
    <summary>Test your own payout · Up to {money(model.ceiling,p.to)} at your margin floor</summary>
    <div className={c.sensitivity}>
      <label>Payout · {p.to}
        <input className={s.control} type="text" inputMode="decimal" value={input} aria-invalid={!valid} onChange={ev=>setInput(ev.target.value)}/>
      </label>
      <label>Volume <b>{demand>0?"+":""}{demand}%</b>
        <input type="range" aria-label="Test volume change" min="-50" max="50" value={demand} onChange={ev=>setDemand(Number(ev.target.value))}/>
      </label>
      <span>Per transfer<b>{valid?money(model.next,p.from,4):"—"}</b></span>
      <span>30-day change<b>{valid?money(model.delta,p.from):"—"}</b></span>
    </div>
    {!valid?<p role="alert">Enter a positive payout with up to {decimals(p.to)} decimals.</p>:
      !model.safe?<p role="alert">This payout breaches your margin floor.</p>:
      <small>Cost model only · {volume.toLocaleString("en-US")} transfers using your saved funding and settlement costs.</small>}
  </details>;
}

function Opportunity({item,manager,edit,open,coverage,track,remove,pending}:{
  item:Recommendation;manager:boolean;edit:()=>void;open:Props["open"];coverage:Props["coverage"];
  track:(id:string,payout:number)=>void;remove:()=>void;pending:boolean;
}){
  const [demand,setDemand]=useState(0);
  const [confirm,setConfirm]=useState<"track"|"remove">();
  const {p,scenario:q,evidence:e,action,rank,current}=item;
  const executable=q?.safe && q.proposed!==current;
  const transfers=Math.round(p.volume*(1+demand/100));
  const estimate=economics(p,q?.proposed??current,transfers);
  const show=(n:number)=>money(n,p.from,4);
  const fmt=(n:number)=>money(n,p.to);
  const receipt=e.receipt;
  const deadline=e.checkBy && q?Math.min(e.checkBy,item.asOf+86_400_000):null;
  return <details className={c.opportunity} onToggle={ev=>{if(!ev.currentTarget.open)setConfirm(undefined);}}>
    <summary>
      <span className={c.identity}><Mark p={p}/><span><b>{routeName(p)}</b><small>{label(p)}</small></span></span>
      <span className={c.action} data-action={action}>{action}</span>
      <span className={c.metric}>{rank?"#"+rank:"—"}{q && <> → #{q.rank}</>}<small>{p.volume.toLocaleString("en-US")} transfers</small></span>
      <span className={c.delta} data-positive={!!executable && q!.delta>0}>
        {executable?(q!.delta>0?"+":"")+money(q!.delta,p.from):action==="On target"?money(0,p.from):"—"}
        <small>{executable?"30-day margin change":q?.safe?"No change":q?"Below floor":"Evidence needed"}</small></span>
      <ChevronDown size={17}/>
    </summary>
    <div className={c.details}>
      <div className={s.between}><h3>{executable?
        <>Match {q!.name} for a tie at #{q!.rank}</>:item.reason}</h3>
        {manager && <div className={s.row}><button className={s.chip} disabled={pending} onClick={edit}><Pencil size={13}/>Edit inputs</button>
          <button className={s.icon} aria-label={"Remove "+routeName(p)} disabled={pending} onClick={()=>setConfirm("remove")}><Trash2 size={15}/></button></div>}
      </div>
      {confirm==="remove" && <div className={c.confirm}>
        <span>Remove this price from the workspace? Saved outcomes will remain.</span>
        <button className={s.chip} onClick={()=>setConfirm(undefined)}>Cancel</button>
        <button className={s.primary} disabled={pending} onClick={remove}>Remove price</button>
      </div>}
      <div className={c.stats}>
        <span>Current payout<b>{fmt(current)}</b></span>
        <span>{q?.safe?"Target payout":"Payout at target rank"}<b>{q?fmt(q.proposed):"—"}</b></span>
        <span>Margin per transfer<b>{show(estimate.margin)}</b></span>
        <span>Minimum margin<b>{show(p.floor)}</b></span>
      </div>
      {q && q.proposed!==current && <p>The recipient would get <b>{fmt(Math.abs(q.proposed-current))} {q.proposed>current?"more":"less"}</b>.
        {" "}With the same {money(p.fee,p.from)} fee, a rate of <b>{Number(q.rate.toFixed(10))} {p.to}/{p.from}</b> would leave
        {" "}<b>{show(q.next)}</b> per transfer. Customer cost {q.costBps>0?"+":""}{q.costBps} bp.</p>}
      {q?.competitorChange && <p><b>{q.name}</b> · {q.competitorChange.bps===0?"Cost held steady":
        "Cost "+(q.competitorChange.bps>0?"rose ":"fell ")+Math.abs(q.competitorChange.bps)+" bp"} vs mid-market
        {" since "+stampUtc(q.competitorChange.at)}.
        {q.competitorChange.fee?.currency&&q.competitorChange.fee.from!==q.competitorChange.fee.to&&
          <> Fee {money(q.competitorChange.fee.from,q.competitorChange.fee.currency)} → {money(q.competitorChange.fee.to,q.competitorChange.fee.currency)}.</>}</p>}
      {executable && <div className={c.sensitivity}>
        <label>What if volume changes? <b>{demand>0?"+":""}{demand}%</b>
          <input type="range" aria-label="Change in transfer volume" min="-50" max="50" step="1" value={demand} onChange={ev=>setDemand(Number(ev.target.value))}/>
        </label>
        <span>30-day margin change<b>{show(estimate.delta)}</b></span>
        <span>Transfers<b>{transfers.toLocaleString("en-US")}</b></span>
        <span>To keep prior margin<b>{estimate.breakEven?.toLocaleString("en-US")??"—"}</b></span>
      </div>}
      <PayoutTest p={p} initial={q?.safe?q.proposed:current}/>
      <div className={c.evidence}>
        <div className={s.between}>
          <b>{e.peers.length===1?"Single quote · No ranking":e.peers.length+" eligible competitors · "+e.repeats+" matched checks in 24h"}</b>
          {receipt?<button className={s.textLink} onClick={()=>open({from:p.from,to:p.to,profile:p.profile,amount:p.amount},receipt.id)}>Inspect check <ArrowUpRight size={14}/></button>:
            <button className={s.textLink} onClick={coverage}>Route coverage <ArrowRight size={14}/></button>}
        </div>
        {e.peers.map(peer=><div key={peer.slug} className={c.peer}>
          <ProviderLogo localOnly slug={peer.slug} name={peer.name} size={23}/><b>{peer.name}</b>
          <small>{peer.fee} {peer.feeCurrency} fee · {peer.rate} {p.to}/{p.from}</small>
          <b>{fmt(peer.payout)}</b>
        </div>)}
        {e.peers.length===1 && <small>Relative to your saved payout, {e.peers[0]!.name} pays {fmt(current)===fmt(e.peers[0]!.payout)?"the same amount":fmt(Math.abs(current-e.peers[0]!.payout))+(current>e.peers[0]!.payout?" less":" more")}.
          {" "}A second comparable provider is needed for a recommendation.</small>}
        {e.excluded.length>0 && <small>Excluded · {e.excluded.join(" · ")}</small>}
        <small>{receipt?"Checked "+stampUtc(receipt.at)+" · ":""}Inputs confirmed {stampUtc(new Date(item.asOf).toISOString())}</small>
        {deadline && <small>Recheck by {stampUtc(new Date(deadline).toISOString())}</small>}
        <small>Target top {p.target} · Customer rate {p.rate} · Funding {p.funding} · Settlement {show(p.settlement)}
          {p.exclude?" · Excluding "+p.exclude:""}</small>
      </div>
      {manager && executable && receipt && confirm!=="remove" && (confirm!=="track"?
        <div className={s.between}><small>Track an actual price change made in your own system.</small>
          <button className={s.chip} disabled={pending} onClick={()=>setConfirm("track")}>Track outcome <ArrowRight size={15}/></button></div>:
        <div className={c.confirm}>
          <span>I applied {fmt(q!.proposed)} outside Railor. Measure the next 30 days against {p.volume.toLocaleString("en-US")} transfers at the original price.</span>
          <button className={s.chip} onClick={()=>setConfirm(undefined)}>Cancel</button>
          <button disabled={pending} className={s.primary} onClick={()=>track(receipt.id,q!.proposed)}>Confirm & track</button>
        </div>)}
    </div>
  </details>;
}

export function PortfolioDesk({scope,reload,open,coverage,initial,briefing}:Props){
  const [data,setData]=useState<Portfolio & {requestedAt:number}>();
  const [failed,setFailed]=useState(false);
  const [pending,setPending]=useState(false);
  const [message,setMessage]=useState<{ok:boolean;message:string}>();
  const [edit,setEdit]=useState<Policy|"add">();
  const [page,setPage]=useState(0);
  const [revision,refresh]=useState(0);
  const [search,setSearch]=useState("");
  const [results,setResults]=useState(false);
  const [filter,setFilter]=useState("All");
  const [expanded,setExpanded]=useState(false);
  useEffect(()=>{
    let active=true;
    async function read(){
      try{
        const requestedAt=Date.now();
        const d=await loadPortfolio(scope,page);
        if(!active)return;
        setFailed(!d);setData(d?{...d,requestedAt}:undefined);
      }catch{if(active){setFailed(true);setData(undefined);}}
    }
    if(!edit && !pending)void read();
    const timer=window.setInterval(()=>{if(!document.hidden && !edit && !pending)void read();},120000);
    return ()=>{active=false;window.clearInterval(timer);};
  },[scope,reload,page,revision,edit,pending]);
  useEffect(()=>{
    if(!data || edit || pending || results)return;
    const deadline=Math.min(...data.items.map(item=>Math.min(item.evidence.checkBy??Infinity,
      item.scenario?item.asOf+86_400_000:Infinity)));
    if(!Number.isFinite(deadline))return;
    // Use server time so a misconfigured browser clock cannot extend a quote.
    const remaining=deadline-data.checkedAt;
    const started=data.requestedAt;
    function expire(){setData(undefined);refresh(n=>n+1);}
    function resume(){if(!document.hidden && Date.now()-started>=remaining)expire();}
    const timer=window.setTimeout(expire,Math.max(0,remaining-(Date.now()-started)));
    document.addEventListener("visibilitychange",resume);
    return ()=>{window.clearTimeout(timer);document.removeEventListener("visibilitychange",resume);};
  },[data,edit,pending,results]);
  async function run(command:Command){
    if(pending)return;
    setMessage(undefined);setPending(true);
    try{
      const res=await updatePortfolio(scope,command);
      setMessage(res);
      if(res.ok){
        setData(undefined);
        setEdit(undefined);setSearch("");setFilter("All");
        if(command.kind==="track"){setPage(0);setResults(true);}
        refresh(n=>n+1);
      }
    }catch{setMessage({ok:false,message:"Couldn’t confirm the change. Refresh and check before retrying."});}
    finally{setPending(false);}
  }
  if(failed || !data)return <><section className={s.panel} role="status">{failed?
    <><p>Couldn’t load this workspace. Check your access and retry.</p><button className={s.chip} onClick={()=>refresh(n=>n+1)}>Retry</button></>:
    "Checking your portfolio…"}</section>{briefing}</>;
  if(data.demo)return <>{briefing}<section className={s.panel}>
    <h2>Keep your costs private</h2>
    <p>Use an approved Business workspace to compare your own prices. This demo is shared.</p>
    <button className={s.chip} onClick={coverage}>Explore coverage <ArrowRight size={15}/></button>
  </section></>;
  const {items,manager}=data;
  const query=search.trim().toLowerCase();
  const shown=items.filter(r=>(filter==="All" || filter===r.action) &&
    (!query || [routeName(r.p),r.p.from+r.p.to,label(r.p),...r.evidence.peers.map(q=>q.name)].join(" ").toLowerCase().includes(query)));
  const canExpand=shown.length>3 && !query && filter==="All";
  const visible=canExpand && !expanded?shown.slice(0,3):shown;
  const count=(action:string)=>items.filter(r=>r.action===action).length;
  const adjustments=count("Raise payout")+count("Recover margin");
  const add=(value:Policy|"add")=>{setEdit(value);setMessage(undefined);};
  return <div className={c.book+" ph-no-capture"} data-sentry-block>
    {(items.length>0 || data.trials.length>0 || results) && <div className={s.between+" "+c.tools}>
      <div className={s.range} role="group" aria-label="Portfolio tools">
        <button aria-pressed={!results} onClick={()=>{setResults(false);setEdit(undefined);}}>Recommendations</button>
        <button aria-pressed={results} onClick={()=>{setResults(true);setEdit(undefined);}}>Outcomes</button>
      </div>
      {manager && !!items.length && !results && !edit && <button className={s.primary} onClick={()=>add("add")}><Plus size={16}/>Add prices</button>}
    </div>}
    {message && <p className={c.message} role={message.ok?"status":"alert"}>{message.ok?<Check size={16}/>:<CircleAlert size={16}/>}{message.message}</p>}
    {!results&&!edit&&!items.length&&briefing}
    {results?<section className={s.panel}>
      <h2>30-day outcomes</h2>
      {!data.trials.length && <p>After applying a recommendation in your own system, select Track outcome to start measuring its impact.</p>}
      {data.trials.map(t=><TrialResults key={t.id} trial={t} now={data.checkedAt} pending={pending} manager={manager}
        save={values=>run({kind:"measure",id:t.id,values})}/>)}
      {(data.more||page>0) && <div className={s.between}><button className={s.chip} disabled={!page} onClick={()=>setPage(page-1)}>Newer</button>
        <button className={s.chip} disabled={!data.more} onClick={()=>setPage(page+1)}>Older</button></div>}
    </section>:edit?<PortfolioInput scope={scope} key={data.revision} rows={items.map(r=>r.p)} initial={initial}
      edit={edit==="add"?undefined:edit} pending={pending} cancel={()=>setEdit(undefined)}
      save={rows=>run({kind:"save",revision:data.revision,rows})}/>:!items.length?
      <section className={c.empty}>
        <div><h2>Price your portfolio</h2>
          <p>Add your costs to see the 30-day margin impact of matching a competitor.</p>
          {manager?<button className={s.chip} onClick={()=>add("add")}>Enter prices or import CSV <ArrowRight size={15}/></button>:
            <small>An owner or admin can add your company’s prices.</small>}
        </div>
        <div className={c.steps}><b>What you’ll need</b><span>01　Customer rate and fee</span><span>02　Funding and settlement costs</span><span>03　Volume, target rank and margin floor</span></div>
      </section>:
      <section className={c.table}>
        <header className={c.intro}>
          <h2>{adjustments?adjustments+(adjustments===1?" price change":" price changes")+" to consider":count("Protect margin")?"Review your margin limits":count("Review data")?"More evidence needed":"Your prices are on target"}</h2>
          <p>{items.length} tracked · {count("Protect margin")} below floor at target · {count("Review data")} awaiting checks · {count("On target")} on target</p>
          <div className={s.between}>
            <label className={s.search}><Search size={15}/><input aria-label="Find a price" placeholder="Find a price" value={search} onChange={e=>setSearch(e.target.value)}/></label>
            <select aria-label="Recommendation filter" className={s.control} value={filter} onChange={e=>setFilter(e.target.value)}>
              {["All","Raise payout","Recover margin","Protect margin","Review data","On target"].map(a=><option key={a}>{a}</option>)}
            </select>
          </div>
        </header>
        {visible.map(r=><Opportunity key={policyKey(r.p)+data.revision+(r.evidence.receipt?.id??"")} item={r} manager={manager} pending={pending}
          edit={()=>add(r.p)} open={open} coverage={coverage} remove={()=>run({kind:"remove",key:policyKey(r.p),revision:data.revision})}
          track={(capture,payout)=>run({kind:"track",capture,payout,key:policyKey(r.p),revision:data.revision})}/>)}
        {canExpand && <div className={c.intro}><button className={s.chip} aria-expanded={expanded} onClick={()=>setExpanded(v=>!v)}>
          {expanded?"Show first 3":"Show all "+shown.length+" prices"}</button></div>}
        {!shown.length && <p className={c.intro}>No matching prices.</p>}
        <details className={c.method}><summary>How recommendations work</summary>
          <p>Ranks include ties among eligible providers with matching methods, customer type and no promotion shown. Each needs three matching checks over 24 hours including the last two. Confirm company inputs daily.</p>
          <p>We match the payout at your target rank and hold the fee fixed. The margin estimate keeps volume constant, deducts the payout at your funding rate and subtracts settlement cost. Margin risks appear first. Changes are grouped by send currency and ranked by absolute 30-day margin impact. Railor never changes a live price.</p>
        </details>
      </section>}
    {!results&&!edit&&items.length>0&&briefing}
  </div>;
}
