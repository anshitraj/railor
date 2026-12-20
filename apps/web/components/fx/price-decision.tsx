"use client";

import { useEffect, useState } from "react";
import { Calculator, ChevronDown, Download } from "lucide-react";
import { ProviderLogo } from "../app/provider-logo";
import { groupKey, type Observation, type WindowRecord } from "../../lib/intraday";
import {
  decisionKey, decisionLog, decisionSummary, decimals, modelPrice, money, proposalGate, recordDecision,
  type Action, type Decision, type Inputs,
} from "../../lib/price-decision";
import { extractTransferLimits } from "../../lib/format-provider-facts";
import { providerFacts } from "../../lib/provider-facts";
import s from "./fx.module.css";
import m from "./price-decision.module.css";
import { updateReview } from "../../app/app/intelligence/reviews";

type Props={cohort:Observation[]; record:WindowRecord; scope:string;canEdit:boolean;onOpen:()=>void};
const empty:Inputs={payout:"",funding:"",contribution:"",floor:"",volume:""};

function download(item:Decision) {
  const url=URL.createObjectURL(new Blob([decisionSummary(item)],{type:"text/plain;charset=utf-8"}));
  const anchor=document.createElement("a");
  anchor.href=url;
  anchor.download="railor-decision-"+item.saved.slice(0,10)+".txt";
  anchor.click();
  window.setTimeout(()=>URL.revokeObjectURL(url),1000);
}

export function PriceDecision(props:Props) {
  if (props.cohort.length<2 || !props.scope) return null;
  return <DecisionPanel key={JSON.stringify([props.scope,props.record.id,groupKey(props.cohort[0]!)])} {...props}/>;
}

function DecisionPanel({cohort,record,scope,canEdit,onOpen}:Props) {
  const [sharing,share]=useState(false);
  const [pending,setPending]=useState(false);
  const [submission,setSubmission]=useState<string>();
  const {from,to,amount}=record.payload.ticket;
  const ref=record.payload.reference?.rate;
  const [slug,setSlug]=useState(cohort[0]!.slug);
  const [inputs,setInputs]=useState(empty);
  const [reason,setReason]=useState("");
  const [action,setAction]=useState<Action>("Investigate");
  const [feedback,setFeedback]=useState("");
  const [log,setLog]=useState<Decision[]>([]);
  const key=decisionKey(scope);
  const target=cohort.find(q=>q.slug===slug)!;
  const targetFacts = providerFacts(target.slug, { from, to });
  const targetLimits = targetFacts?.limits?.lines.length
    ? extractTransferLimits(targetFacts.limits.lines, { from, to, amount })
    : null;
  const targetLimitParts: string[] = [];
  if (targetLimits?.min) targetLimitParts.push("Min " + targetLimits.min.formatted);
  if (targetLimits?.max) targetLimitParts.push("Max " + targetLimits.max.formatted + (targetLimits.max.qualifier ? " " + targetLimits.max.qualifier : ""));
  const model=modelPrice(inputs,target,to);
  const gate=proposalGate(record,target);
  const canPropose=model?.canPropose && !gate.issue;
  const [,refreshGate]=useState(0);
  useEffect(()=>{
    if(!gate.reviewBefore)return;
    const timer=window.setTimeout(()=>refreshGate(n=>n+1),Math.max(0,Date.parse(gate.reviewBefore)-Date.now())+20);
    return ()=>window.clearTimeout(timer);
  },[gate.reviewBefore]);
  const ready=Object.values(inputs).every(Boolean);
  function edit(field:keyof Inputs,value:string) {
    setInputs(prev=>({...prev,[field]:value}));
    setAction("Investigate");
    setFeedback("");
  }
  const fields:[keyof Inputs,string,string][]=[
    ["payout","You pay out · "+to,"Current payout"],
    ["funding","1 "+from+" buys · "+to,"Your funding rate"],
    ["contribution","Margin per transfer · "+from,"After variable costs"],
    ["floor","Minimum margin · "+from,"Enter 0 to break even"],
    ["volume","Transfers per month","At "+money(amount,from)],
  ];
  useEffect(()=>{
    function read() {
      try { setLog(decisionLog(localStorage.getItem(key))); }
      catch { setFeedback("Browser storage is unavailable."); }
    }
    read();
    window.addEventListener("storage",read);
    return ()=>window.removeEventListener("storage",read);
  },[key]);
  async function save() {
    if(pending)return;
    if(action==="Propose match"){
      const issue=proposalGate(record,target).issue;
      if(issue){setFeedback(issue);return;}
    }
    if(canEdit && sharing){
      const id=submission??crypto.randomUUID();
      setPending(true);setSubmission(id);
      try {
        const response=await updateReview(scope,{kind:"submit",id,capture:record.id,group:groupKey(target),slug,
          inputs,action,reason});
        setFeedback(response.message);
        if(response.duplicate)setSubmission(undefined);
        if(response.ok){setReason("");share(false);setAction("Investigate");setSubmission(undefined);}
      } catch {setFeedback("Couldn’t confirm submission. Check Reviews before retrying.");}
      finally {setPending(false);}
      return;
    }
    const item=recordDecision(record,target,inputs,action,reason);
    if (!item) return;
    try {
      const updated=[item,...decisionLog(localStorage.getItem(key))].slice(0,30);
      localStorage.setItem(key,JSON.stringify(updated));
      setLog(updated);
      setFeedback("Decision saved on this device.");
      setReason("");
      setAction("Investigate");
    } catch { setFeedback("Couldn’t save. Check browser storage and try again."); }
  }
  function remove(item:Decision) {
    if (!window.confirm("Remove this decision from this browser?")) return;
    try {
      const updated=decisionLog(localStorage.getItem(key)).filter(d=>d.id!==item.id);
      if (updated.length) localStorage.setItem(key,JSON.stringify(updated));
      else localStorage.removeItem(key);
      setLog(updated);
      setFeedback("Decision removed.");
    } catch { setFeedback("Couldn’t remove this decision. Check browser storage and try again."); }
  }
  return <details className={m.panel} onToggle={event=>{if(event.currentTarget.open)onOpen();}}>
    <summary><Calculator size={17}/>Model a price change<ChevronDown size={17}/></summary>
    <fieldset className={m.body} disabled={pending}>
      <div className={m.target}>
        <ProviderLogo slug={target.slug} name={target.name} size={36} localOnly/>
        <div>
          <b>Match {target.name} at {money(target.payout,to)}</b>
          <small>Quote from {new Date(target.observedAt).toLocaleString("en-GB",{timeZone:"UTC"})} UTC · Verify before acting</small>
          {(targetLimitParts.length>0 || targetFacts?.delivery?.label) &&
            <small>{[...targetLimitParts,targetFacts?.delivery?.label].filter(Boolean).join(" · ")}</small>}
          {targetLimits?.status==="below_min" && <small role="alert">Below the published minimum.</small>}
          {targetLimits?.status==="above_max" && <small role="alert">Above the published maximum.</small>}
        </div>
      </div>
      <div className={m.fields}>
        <label>Competitor to match
          <select className={s.control} value={slug} onChange={e=>{
            setSlug(e.target.value); setReason(""); setAction("Investigate"); setFeedback("");
          }}>
            {cohort.map(q=><option value={q.slug} key={q.slug}>{q.name} · {money(q.payout,to)}</option>)}
          </select>
        </label>
        {fields.map(([field,label,placeholder])=><label key={field}>{label}
          <input className={s.control} inputMode={field==="volume"?"numeric":"decimal"} autoComplete="off"
            maxLength={24} placeholder={placeholder} value={inputs[field]} onChange={e=>{
              edit(field,e.target.value);
            }}/>
        </label>)}
      </div>
      {ref!=null && ref>0 && <button type="button" className={s.textLink+" "+m.reference}
        onClick={()=>edit("funding",ref.toFixed(10).replace(/0+$/,"").replace(/\.$/,""))}>
        Use the reference rate · 1 {from} = {Number(ref.toPrecision(8))} {to}
      </button>}
      {ready && !model && <p role="alert">Use a positive payout and rate, nonnegative margins, and a whole monthly count up to 999,999,999.
        {" "}{to} payouts allow {decimals(to)} decimal places. Use up to 10 for rates and 6 for margins.</p>}
      {model && <>
        <div className={m.result} data-warning={!canPropose && model.status!=="Already competitive"} aria-live="polite">
          <strong>{model.status==="Below floor"?"Below your minimum margin":model.status==="Meets floor"?"Meets your minimum margin":model.status}</strong>
          <div className={m.stats}>
            <div>Extra cost per month<b>{money(model.monthly,from)}</b></div>
            <div>New margin per transfer<b>{money(model.remaining,from,6)}</b></div>
            <div>Most you can pay out<b>{model.limit>0?money(model.limit,to):"None"}</b></div>
          </div>
          {model.extraPayout>0 ? <p>Matching adds {money(model.extraPayout,to)} per transfer.{" "}
            {model.extraTransfers===null ? "Extra volume can’t recover your margin at this price." :
              "To keep your monthly margin, you’d need "+model.extraTransfers+" more transfers."}</p> :
            <p>Your payout already meets or exceeds this quote. The model keeps your price.</p>}
          {gate.issue && <p>Match unavailable · {gate.issue}. You can still investigate or hold.</p>}
          {canPropose && gate.reviewBefore && <p>Review before {new Date(gate.reviewBefore).toLocaleString("en-GB",{timeZone:"UTC"})} UTC.</p>}
        </div>
        <div className={m.record}>
          <label>Decision
            <select className={s.control} value={action} onChange={e=>{setAction(e.target.value as Action);setFeedback("");}}>
              <option>Investigate</option><option>Hold price</option>
              <option disabled={!canPropose}>Propose match</option>
            </select>
          </label>
          <label>Reason<input className={s.control} type="text" value={reason} autoComplete="off" maxLength={300}
            onChange={e=>{setReason(e.target.value);setFeedback("");}} placeholder="Why this decision?"/></label>
          <button type="button" className={s.primary} disabled={!reason.trim() || (action==="Propose match"&&!canPropose)}
            onClick={save}>{pending?"Submitting…":sharing?"Submit for review":"Save decision"}</button>
        </div>
        {canEdit && <label className={m.share}>
          <input type="checkbox" checked={sharing} onChange={e=>{share(e.target.checked);setFeedback("");}}/>
          Share the quote, margin inputs and reason with workspace editors
        </label>}
      </>}
      <small>{sharing?"A different owner or admin can approve or decline.":"The last 30 private decisions stay in this browser."} No prices change.</small>
      <span role="status" className={m.feedback}>{feedback}</span>
      {log.length>0 && <details className={m.log}>
        <summary>Saved decisions · {log.length}</summary>
        {log.map(item=><article key={item.id}>
          <div className={s.between}><strong>{item.action} · {new Date(item.saved).toLocaleString()}</strong>
            <div className={s.row}>
              <button type="button" className={s.chip} onClick={()=>download(item)}><Download size={14}/>Download summary</button>
              <button type="button" className={s.textLink} onClick={()=>remove(item)}>Remove</button>
            </div></div>
          <small>{item.context}</small><p>{item.reason}</p><small>{item.result}</small>
        </article>)}
      </details>}
    </fieldset>
  </details>;
}
