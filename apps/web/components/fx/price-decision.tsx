"use client";

import { useEffect, useState } from "react";
import { Calculator, ChevronDown, Download } from "lucide-react";
import { groupKey, type Observation, type WindowRecord } from "../../lib/intraday";
import {
  decisionKey, decisionLog, decisionSummary, decimals, modelPrice, money, recordDecision,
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
  const ready=Object.values(inputs).every(Boolean);
  const fields:[keyof Inputs,string,string][]=[
    ["payout","Your payout · "+to,"Current payout"],
    ["funding","Funding rate · "+to+" per "+from,"Your buy rate"],
    ["contribution","Contribution · "+from,"Net per transfer"],
    ["floor","Minimum contribution · "+from,"Floor per transfer"],
    ["volume","Transfers per month","At this amount"],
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
      <small>Scenario based on the saved quote from {new Date(target.observedAt).toLocaleString("en-GB",{timeZone:"UTC"})} UTC. Confirm the current price before acting.</small>
      {(targetLimitParts.length > 0 || targetFacts?.delivery?.label) && (
        <small>
          {target.name} published terms:{" "}
          {targetLimitParts.length > 0 ? <><b>{targetLimitParts.join(" · ")}</b>{targetLimits?.status === "below_min" ? " (ticket below min)" : targetLimits?.status === "above_max" ? " (ticket above max)" : ""}</> : null}
          {targetLimitParts.length > 0 && targetFacts?.delivery?.label ? " · " : null}
          {targetFacts?.delivery?.label ? <>Delivery: <b>{targetFacts.delivery.label}</b></> : null}
        </small>
      )}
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
              setInputs({...inputs,[field]:e.target.value}); setAction("Investigate"); setFeedback("");
            }}/>
        </label>)}
      </div>
      {ready && !model && <p role="alert">Use positive payout and rate, nonnegative contributions, and a whole monthly count up to 999,999,999.
        {" "}{to} payouts allow {decimals(to)} decimal places. Use up to 10 for rates and 6 for contributions.</p>}
      {model && <>
        <div className={m.result} data-warning={!model.canPropose && model.status!=="Already competitive"} aria-live="polite">
          <strong>{model.status}</strong>
          <div className={m.stats}>
            <div>Extra cost per month<b>{money(model.monthly,from)}</b></div>
            <div>Contribution per transfer<b>{money(model.remaining,from,6)}</b></div>
            <div>Max payout at floor<b>{model.limit>0?money(model.limit,to):"None"}</b></div>
          </div>
          {model.extraPayout>0 ? <p>Matching adds {money(model.extraPayout,to)} per transfer.{" "}
            {model.extraTransfers===null ? "No break-even at this contribution." :
              "Break-even requires "+model.extraTransfers+" more transfers per month."}</p> :
            <p>Your payout already meets or exceeds this quote. The model keeps your price.</p>}
          {target.offer!=="unmarked" && <p>Promotional quote. Confirm eligibility and limits before proposing a change.</p>}
        </div>
        <div className={m.record}>
          <label>Decision
            <select className={s.control} value={action} onChange={e=>{setAction(e.target.value as Action);setFeedback("");}}>
              <option>Investigate</option><option>Hold price</option>
              <option disabled={!model.canPropose}>Propose match</option>
            </select>
          </label>
          <label>Rationale<input className={s.control} type="text" value={reason} autoComplete="off" maxLength={300}
            onChange={e=>{setReason(e.target.value);setFeedback("");}} placeholder="Why this decision?"/></label>
          <button type="button" className={s.primary} disabled={!reason.trim() || (action==="Propose match"&&!model.canPropose)}
            onClick={save}>{pending?"Submitting…":sharing?"Submit for review":"Save decision"}</button>
        </div>
        {canEdit && <label className={m.share}>
          <input type="checkbox" checked={sharing} onChange={e=>{share(e.target.checked);setFeedback("");}}/>
          Share this quote, margin inputs and rationale with workspace editors for review
        </label>}
      </>}
      <small>{sharing?"A different owner or admin can approve or decline.":"The last 30 private decisions stay in this browser."} No prices change.</small>
      {feedback && <span role="status">{feedback}</span>}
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
