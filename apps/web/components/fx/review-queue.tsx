"use client";

import { useEffect, useState } from "react";
import { ClipboardCheck, FileDown, ArrowUpRight, ChevronDown } from "lucide-react";
import { loadReviews, updateReview, type ReviewItem } from "../../app/app/intelligence/reviews";
import { money } from "../../lib/price-decision";
import { ProviderLogo } from "../app/provider-logo";
import s from "./fx.module.css";
import m from "./review-queue.module.css";

function stamp(value:string){return new Date(value).toLocaleString("en-GB",{timeZone:"UTC"})+" UTC";}
function exportReview(item:ReviewItem) {
  const url=URL.createObjectURL(new Blob([JSON.stringify({version:1,...item},null,2)],{type:"application/json"}));
  const a=document.createElement("a");
  a.href=url;a.download="pricing-review-"+item.id+".json";a.click();
  window.setTimeout(()=>URL.revokeObjectURL(url),1000);
}

function ReviewRow({item,scope,canReview,done}:{item:ReviewItem;scope:string;canReview:boolean;done:()=>void}) {
  const [comment,setComment]=useState("");
  const [error,setError]=useState("");
  const [pending,setPending]=useState(false);
  const {summary:q,inputs}=item;
  const before=q.evidence?.reviewBefore;
  const [,tick]=useState(0);
  const expired=item.action==="Propose match" && (!before || !(Date.parse(before)>Date.now()));
  useEffect(()=>{
    if(expired || !before || item.outcome)return;
    const timer=window.setTimeout(()=>tick(n=>n+1),Math.max(0,Date.parse(before)-Date.now())+20);
    return ()=>window.clearTimeout(timer);
  },[before,expired,item.outcome]);
  async function review(outcome:"Approved"|"Declined") {
    if(pending || !comment.trim()) return;
    setError("");
    setPending(true);
    try {
      const res=await updateReview(scope,{kind:"review",id:item.id,comment,outcome});
      if(res.ok)done();else setError(res.message);
    } catch {setError("Couldn’t confirm the review. Refresh to check its status.");}
    finally {setPending(false);}
  }
  return <details className={m.item}>
    <summary><ProviderLogo localOnly size={34} loading="eager" slug={item.provider} name={q.name}/>
      <span><b>{item.action==="Propose match"?"Match "+q.name+"’s payout":item.action+" · "+q.name}</b><small>{q.context}</small></span>
      <span className={m.status}>
        <span data-state={item.outcome??"Pending"}>{item.outcome??(expired?"Needs fresh quote":item.mine?"Needs another reviewer":"Pending")}</span>
        <small>{stamp(item.submitted)}</small>
      </span>
      <ChevronDown size={16} aria-hidden/>
    </summary>
    <div className={m.content}>
      <div><b>Reason</b><p>{item.rationale}</p></div>
      <div className={m.terms}>
        <div>Current payout<b>{money(Number(inputs.payout),q.to)}</b></div>
        <div>Quoted payout<b>{money(q.target,q.to)}</b></div>
        <div>Funding rate<b>1 {q.from} = {inputs.funding} {q.to}</b></div>
        <div>Current margin<b>{inputs.contribution} {q.from}</b></div>
      </div>
      <p className={m.impact}>{q.result}</p>
      {!item.outcome && expired && <p>Approval needs fresh evidence. Decline this proposal and use a new check.</p>}
      {!item.outcome && !expired && before && <small>Review before {stamp(before)}</small>}
      {q.evidence && <details>
        <summary>Quote evidence · {stamp(q.evidence.observedAt)}</summary>
        <p>Saved scenario. Confirm pricing before acting.</p>
        <div className={m.terms}>
          <div>Transfer fee<b>{q.evidence.fee!==null && q.evidence.feeCurrency ? money(q.evidence.fee,q.evidence.feeCurrency,6) : "Unknown"}</b></div>
          <div>Quoted rate<b>{q.evidence.rate??"Unknown"}</b></div>
          {q.evidence.reference && <div>Reference rate<b>{q.evidence.reference.rate}</b>
            <small>{q.evidence.reference.source} · {stamp(q.evidence.reference.observedAt)}</small></div>}
        </div>
        <small>{q.evidence.expiresAt?"Quote deadline · "+stamp(q.evidence.expiresAt):"No expiry supplied"}</small>
        <small>Capture ID · {q.evidence.id}</small>
      </details>}
      <small>Submitted by {item.mine?"you":item.authorName??"member "+item.author.slice(0,8)} · Quote from {stamp(q.check.split(" · ")[0]!)}</small>
      <div className={s.row}>
        <button className={s.chip} onClick={()=>exportReview(item)}><FileDown size={15}/>Download record</button>
        {q.url.startsWith("https://") && <a className={s.textLink} href={q.url} rel="noreferrer" target="_blank">Source <ArrowUpRight size={14}/></a>}
      </div>
      {item.outcome?<div><strong>{item.outcome} · {stamp(item.reviewed!)}</strong>
        <small>Reviewed by {item.reviewerName??"member "+item.reviewer?.slice(0,8)}</small><p>{item.comment}</p></div>:
        !canReview || item.mine?<p>A different workspace owner or admin must review this decision.</p>:<>
          <label>Review note<textarea rows={2} required maxLength={300} value={comment} disabled={pending} onChange={e=>setComment(e.target.value)}/></label>
          <div className={s.row}>{(["Approved","Declined"] as const).map(action=>
            <button key={action} disabled={pending||!comment.trim()||(expired&&action==="Approved")} className={action==="Approved"?s.primary:s.chip}
              onClick={()=>void review(action)}>{action==="Approved"?"Approve decision":"Decline"}</button>)}</div>
          <small>Decisions are final. Approval records your review and leaves prices unchanged.</small>
        </>}
      {error && <p role="alert">{error}</p>}
    </div>
  </details>;
}

export function ReviewQueue({scope,reload,open}:{scope:string;reload:number;open:()=>void}) {
  const [closed,setClosed]=useState(false);
  const [page,setPage]=useState(0);
  const [revision,update]=useState(0);
  const [result,setResult]=useState<Awaited<ReturnType<typeof loadReviews>>>();
  useEffect(()=>{
    let active=true;
    setResult(undefined);
    loadReviews(scope,closed,page).then(data=>{if(active)setResult(data);}).catch(()=>{if(active)setResult(null);});
    return ()=>{active=false;};
  },[scope,reload,closed,page,revision]);
  return <section className={s.panel+" "+m.queue}>
    <div className={s.between}><h2>Team decisions</h2>
      <div className={s.range}>{["Pending","Completed"].map((v,i)=>
        <button key={v} aria-pressed={closed===!!i} onClick={()=>{setClosed(!!i);setPage(0);}}>{v}</button>)}</div>
    </div>
    {result===undefined?<p role="status">Loading decisions…</p>:!result?<p role="alert">Couldn’t load team decisions. Check your workspace access or refresh.</p>:<>
      {!result.items.length && <div className={m.empty}>
        <ClipboardCheck size={32} aria-hidden="true"/>
        <h3>{closed?"No completed reviews":revision?"All caught up":"No pending proposals"}</h3>
        <p>{closed?"Approved and declined decisions appear here.":"Open an intraday quote to model a price change and request a review."}</p>
        {!closed && <button className={s.primary} onClick={open}>Explore intraday quotes</button>}
      </div>}
      {result.items.map(item=><ReviewRow key={item.id} item={item} scope={scope} canReview={result.canReview}
        done={()=>{setPage(0);update(n=>n+1);}}/>)}
      {(page>0 || result.more) && <div className={s.row}>
        <button className={s.chip} disabled={!page} onClick={()=>setPage(page-1)}>Previous</button>
        <span>Page {page+1}</span><button className={s.chip} disabled={!result.more} onClick={()=>setPage(page+1)}>Next</button>
      </div>}
    </>}
  </section>;
}
