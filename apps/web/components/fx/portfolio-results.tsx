"use client";

import { useState } from "react";
import { CalendarDays, ChevronDown } from "lucide-react";
import type { Trial } from "../../app/app/intelligence/portfolio";
import { actuals, measurements, type Measurement } from "../../lib/portfolio";
import { money } from "../../lib/price-decision";
import { stampUtc } from "../../lib/quote-evidence";
import { routeName, segment } from "./portfolio-input";
import s from "./fx.module.css";
import c from "./portfolio.module.css";

const date=(n:number)=>new Date(n).toLocaleDateString("en-GB",{day:"numeric",month:"short",year:"numeric",timeZone:"UTC"});
const delta=(value:number,unit:string)=>(value>0?"+":"")+value.toLocaleString("en-US",{maximumFractionDigits:2})+unit;
type Props={trial:Trial; now:number; pending:boolean; manager:boolean; save:(v:Measurement)=>void};
export function TrialResults({trial,now,pending,manager,save}:Props){
  const [error,setError]=useState("");
  const {baseline:b,outcome,started,due}=trial;
  const {p}=b;
  const m=outcome?.values;
  const result=m && actuals(p,b.proposed,m);
  const response=outcome?.movement;
  const ready=due<=now;
  const amount=(n:number)=>money(n,p.from,4);
  return <details className={c.trial}>
    <summary><CalendarDays size={17}/><span><b>{routeName(p)}</b><small>{segment(p)} · {p.payIn} → {p.payOut}</small></span>
      <span>{outcome?"Measured":ready?"Results due":"Tracking"}<small>{date(started)} – {date(due)}</small></span><ChevronDown size={16}/></summary>
    <div className={c.details}>
      <p>Recorded payout <b>{money(b.proposed,p.to)}</b> · {b.name} · {p.volume.toLocaleString("en-US")} transfers in the prior 30 days</p>
      <div className={c.stats}>
        <span>Baseline margin<b>{amount(b.base)}</b></span>
        <span>Modelled margin<b>{amount(b.projected)}</b></span>
        <span>Actual margin<b>{m?amount(m.contribution):"—"}</b></span>
        <span>Actual vs model<b>{result?amount(result.variance):"—"}</b></span>
      </div>
      {result && m?<><div className={c.stats}>
        <span>Transfers<b>{m.volume.toLocaleString("en-US")} ({delta(result.volume,"")})</b></span>
        <span>Revenue change<b>{result.revenue===null?"Unreported":amount(result.revenue)}</b></span>
        <span>Retention change<b>{result.retention===null?"Unreported":delta(result.retention," pp")}</b></span>
        <span>{b.name} cost change<b>{response?delta(response.change," bp"):"No matched quote"}</b></span>
      </div>
      <div className={c.stats}>
        <span>Margin vs baseline<b>{amount(result.contribution)}</b></span>
        <span>Volume effect<b>{amount(result.volumeEffect)}</b></span>
        <span>Other margin changes<b>{amount(result.unitEffect)}</b></span>
      </div>
      <small>Volume uses the prior margin per transfer. Other changes include pricing, FX, costs and mix. Demand can also change volume. These self-reported results cannot isolate the effect of pricing.</small>
      {response && <small>Competitor observed {stampUtc(response.at)} · {response.capture}</small>}</>
      :!ready?<small>Results open {stampUtc(new Date(due).toISOString())}. Track the same transfer amount and customer group.</small>
      :!manager?<small>Ask an owner or admin to enter results.</small>
      :<form className={c.form} onSubmit={e=>{
        e.preventDefault();setError("");
        const entries=Array.from(new FormData(e.currentTarget),([k,v])=>[k,v===""?null:Number(v)]);
        const parsed=measurements.safeParse(Object.fromEntries(entries));
        if(!parsed.success){setError("Check the totals. Enter optional metrics in pairs, with retention from 0 to 100.");return;}
        save(parsed.data);
      }}>
        <p>Enter totals for the 30 days after the change. Compare with the 30 days before it.</p>
        <fieldset disabled={pending} className={c.fields}>
          <label>Actual transfers<input required min={0} type="number" name="volume"/></label>
          <label>Total margin · {p.from}<input required type="number" step="0.0001" name="contribution"/></label>
          {(["priorRevenue","revenue","priorRetention","retention"] as const).map((name,i)=><label key={name}>
            {i<2?"Revenue":"Retention"} {i%2?"after":"before"} · {i<2?p.from:"%"}
            <input type="number" step={i<2?"0.0001":"0.01"} name={name} placeholder="Optional"/>
          </label>)}
        </fieldset>
        <div className={s.between}><small>Final results are locked once saved.</small>
          <button className={s.primary} disabled={pending}>Save results</button></div>
        {error && <p role="alert">{error}</p>}
      </form>}
    </div>
  </details>;
}
