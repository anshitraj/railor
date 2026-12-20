"use client";

import { useEffect, useRef, useState } from "react";
import { findComparableRoutes, previewCoverage } from "../../app/app/intelligence/portfolio";
import { ArrowRight, Check, Download, FileUp, X } from "lucide-react";
import { schedule, ticketId, type Ticket } from "../../lib/collection-plan";
import { CURRENCY_HOME_COUNTRY } from "../../lib/price-destination";
import { columns, methods, parsePrices, payout, policyKey, template, type Policy } from "../../lib/portfolio";
import { money } from "../../lib/price-decision";
import s from "./fx.module.css";
import c from "./portfolio.module.css";

export const routeName=(p:Ticket)=>p.amount.toLocaleString("en-US")+" "+p.from+" → "+p.to;
export const segment=(p:Ticket)=>p.profile==="personal"?"Consumer":"Business";
const label=(p:Ticket)=>routeName(p)+" · "+segment(p)+" · "+CURRENCY_HOME_COUNTRY[p.from]+" → "+CURRENCY_HOME_COUNTRY[p.to];
const options=schedule.map(s=>s.ticket).sort((a,b)=>label(a).localeCompare(label(b)));
const blank={payIn:"Bank",payOut:"Bank",target:1};
function RouteFinder({scope,select}:{scope:string;select:(t:Ticket)=>void}) {
  const [found,setFound]=useState<Awaited<ReturnType<typeof findComparableRoutes>>>();
  const [busy,setBusy]=useState(false);
  useEffect(()=>{
    if(!found?.matches.length)return;
    const until=Math.min(...found.matches.map(m=>m.until));
    const timer=window.setTimeout(()=>setFound(undefined),until-found.now);
    return ()=>window.clearTimeout(timer);
  },[found]);
  async function check(){
    setBusy(true);
    try{setFound(await findComparableRoutes(scope));}catch{setFound(null);}
    finally{setBusy(false);}
  }
  return <div className={c.finder}>
    <button type="button" disabled={busy} className={s.textLink} onClick={check}>
      {busy?"Checking hourly routes…":"Find routes with verified bank quotes"} <ArrowRight size={13}/>
    </button>
    {found===null?<small>Couldn’t check routes. Try again.</small>:found &&
      <div role="status">
        <small>{found.matches.length?"Bank to bank · Before excluding your own quote":"No hourly bank routes meet the evidence checks right now."}</small>
        {found.matches.map(({ticket,providers,repeats})=>
          <button key={ticketId(ticket)} className={s.chip} type="button" onClick={()=>select(ticket)}>
            {routeName(ticket)} · {segment(ticket)} · {providers} providers · {repeats} checks
          </button>)}
      </div>}
  </div>;
}
type Props={
  scope:string; rows:Policy[]; initial?:Ticket; edit?:Policy; pending:boolean; cancel:()=>void; save:(rows:Policy[])=>void;
};

export function PortfolioInput({scope,rows,initial,edit,pending,cancel,save}:Props){
  const [ticket,setTicket]=useState<Ticket>(edit??initial??schedule[0]!.ticket);
  const [error,setError]=useState("");
  const [batch,setBatch]=useState<Policy[]>();
  const [busy,setBusy]=useState(false);
  const file=useRef<HTMLInputElement>(null);
  const [mode,setMode]=useState<"form"|"import">("form");
  const [terms,setTerms]=useState({payIn:edit?.payIn??"Bank",payOut:edit?.payOut??"Bank"});
  const [coverage,check]=useState<Awaited<ReturnType<typeof previewCoverage>>>();
  useEffect(()=>{
    check(undefined);
    if(mode!=="form")return;
    let active=true;
    const timer=setTimeout(()=>{
      previewCoverage(scope,ticketId(ticket),terms.payIn,terms.payOut)
        .then(r=>{if(active)check(r);}).catch(()=>{if(active)check(null);});
    },300);
    return ()=>{active=false;clearTimeout(timer);};
  },[scope,ticket,terms,mode]);
  const {from,to}=ticket;
  const keep=rows.filter(r=>!edit || policyKey(r)!==policyKey(edit));
  const source=edit??blank;
  const additions=new Set(batch?.map(policyKey));
  const remaining=rows.filter(r=>!additions.has(policyKey(r)));
  const total=remaining.length+(batch?.length??0);
  async function read(input:HTMLInputElement){
    const f=input.files?.[0];
    if(!f)return;
    input.value="";
    setError("");setBusy(true);setBatch(undefined);
    try {
      if(f.size>100000)throw Error("Choose a CSV file up to 100 KB.");
      const parsed=parsePrices(await f.text());
      setBatch(parsed);
    }catch(e){setError(e instanceof Error?e.message:"Couldn’t read CSV.");}
    finally{setBusy(false);}
  }
  const sample=template+columns.map(k=>({
    ...ticket,...blank,rate:"",fee:"",funding:"",settlement:"",volume:"",floor:"",exclude:"",
  })[k]).join(",")+"\r\n";
  return <section className={s.panel+" "+c.editor}>
    <div className={s.between}>
      <h2>{edit?"Edit pricing":!rows.length?"Add your prices":"Add a route"}</h2>
      <div className={s.row}>
        {!edit && <button className={s.chip} disabled={pending || busy} onClick={()=>{setMode(mode==="form"?"import":"form");setError("");}}>
          {mode==="form"?<><FileUp size={15}/>Import CSV</>:"Enter manually"}</button>}
        <button aria-label="Close price editor" disabled={pending} className={s.icon} onClick={cancel}><X size={17}/></button>
      </div>
    </div>
    {mode==="form"?<form className={c.form} onSubmit={e=>{
      e.preventDefault();setError("");
      const entries=new FormData(e.currentTarget);
      try{
        const values=columns.map(k=>k==="amount" || k==="from" || k==="to" || k==="profile"?ticket[k]:String(entries.get(k)??""));
        if(values.some(v=>/[\r\n,"]/.test(String(v))))throw Error("Use plain numbers without commas.");
        const p=parsePrices(template+values.join(","))[0]!;
        if(keep.some(r=>policyKey(r)===policyKey(p)))throw Error("This transfer is already in your portfolio. Edit the existing row.");
        if(keep.length>=150)throw Error("You can save up to 150 prices.");
        save([p]);
      }catch(err){setError((err as Error).message.replace(/^Row 2 · /,""));}
    }}>
      <fieldset disabled={pending} className={c.fields}>
        <label className={c.wide}>Transfer<select value={ticketId(ticket)} disabled={!!edit} onChange={e=>{
          setTicket(options.find(t=>ticketId(t)===e.target.value)!);setError("");
        }}>{options.map(t=><option key={ticketId(t)} value={ticketId(t)}>{label(t)}</option>)}</select></label>
        {(["payIn","payOut"] as const).map(key=><label key={key}>{key==="payIn"?"Funded by":"Delivered to"}
          <select name={key} value={terms[key]} onChange={e=>setTerms({...terms,[key]:e.target.value})} aria-readonly={!!edit}>
            {(edit?[edit[key]]:methods).map(v=><option key={v}>{v}</option>)}
          </select></label>)}
      </fieldset>
      <div className={c.check} role="status" data-ready={coverage && !coverage.reason}>
        {coverage===undefined?"Checking competitors…":!coverage?"Coverage check unavailable.":coverage.reason?
          <>{coverage.reason}. {coverage.excluded[0] && <>{coverage.excluded[0]}. </>}You can still model your own costs.
            {coverage.other && !edit && <button className={s.textLink} type="button"
              onClick={()=>setTerms({payIn:coverage.other!.payIn,payOut:coverage.other!.payOut})}>
              Try {coverage.other.payIn} → {coverage.other.payOut} · {coverage.other.count} providers</button>}</>:
          <>{coverage.count} eligible providers · {coverage.repeats} matched checks in 24h before exclusions</>}
      </div>
      {!edit && coverage?.reason && <RouteFinder scope={scope} select={t=>{
        setTicket(t);setTerms({payIn:"Bank",payOut:"Bank"});setError("");
      }}/>}
      <fieldset disabled={pending} key={ticketId(ticket)} className={c.fields}>
        <label>Customer rate · {to}/{from}<input name="rate" defaultValue={edit?.rate} required inputMode="decimal" placeholder={"1 "+from+" buys"}/></label>
        <label>Fee · {from}<input name="fee" defaultValue={edit?.fee} required inputMode="decimal" placeholder="Deducted from send"/></label>
        <label>Funding rate · {to}/{from}<input name="funding" defaultValue={edit?.funding} required inputMode="decimal" placeholder="Your FX cost"/></label>
        <label>Settlement cost · {from}<input name="settlement" defaultValue={edit?.settlement} required inputMode="decimal" placeholder="Per transfer"/></label>
        <label>Transfers in 30 days<input name="volume" defaultValue={edit?.volume} required inputMode="numeric" placeholder="At this amount"/></label>
        <label>Minimum margin · {from}<input name="floor" defaultValue={edit?.floor} required inputMode="decimal" placeholder="Per transfer"/></label>
        <label>Target rank<select name="target" defaultValue={source.target}>{Array.from({length:10},(_,i)=>
          <option value={i+1} key={i}>{i===0?"First or tied":"Top "+(i+1)}</option>)}</select></label>
        <label>Your provider ID, if listed<input name="exclude" defaultValue={edit?.exclude} maxLength={90} placeholder="Exclude own quote"/></label>
      </fieldset>
      <div className={s.between}>
        <small>These costs are shared with your workspace’s pricing team.</small>
        <button className={s.primary} disabled={pending}>Save & compare <ArrowRight size={15}/></button>
      </div>
    </form>:<>
      <p>One row per transfer. Start with the template for {label(ticket)}.</p>
      <div className={s.row}>
        <a className={s.chip} href={"data:text/csv;charset=utf-8,"+encodeURIComponent(sample)} download="railor-pricing.csv"><Download size={15}/>Template</a>
        <input ref={file} hidden type="file" accept=".csv,text/csv" onChange={e=>void read(e.target)}/>
        <button disabled={busy||pending} className={s.chip} onClick={()=>file.current?.click()}><FileUp size={15}/>{busy?"Reading…":"Choose CSV"}</button>
      </div>
      <details><summary>Column guide</summary>
        <p>Use the listed transfer amounts and country pairs. Profile is personal or business. Methods are {methods.join(", ")}.</p>
        <p>Rate and funding are destination units per source unit. The fee is deducted before conversion. Fee, settlement and floor are in the sending currency per transfer.</p>
        <p>Volume counts the last 30 days. Target is a rank from 1 to 10. Exclude is your provider ID, or blank. Use plain numbers without thousands separators.</p>
      </details>
      {batch && <>
        <strong>{batch.length} prices · {rows.length-remaining.length} updates · {remaining.length} unchanged</strong>
        <div className={c.preview}>{batch.map(p=><div key={policyKey(p)}><span>{label(p)} · {p.payIn} → {p.payOut}</span>
          <b>{money(payout(p),p.to)}</b><span>{p.volume} transfers · Top {p.target}</span></div>)}</div>
        {total>150?<p role="alert">Keep the combined portfolio within 150 prices.</p>:
          <div className={s.between}><small>Only these pricing rows are shared with your workspace. The file stays on this device.</small>
            <button className={s.primary} disabled={pending} onClick={()=>save(batch)}><Check size={16}/>Save {batch.length} prices</button></div>}
      </>}
    </>}
    {error && <p role="alert">{error}</p>}
  </section>;
}
