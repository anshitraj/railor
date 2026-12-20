"use client";

import Link from "next/link";
import { ProviderLogo } from "../app/provider-logo";
import { CURRENCY_HOME_COUNTRY } from "../../lib/price-destination";
import { useEffect, useId, useMemo, useState } from "react";
import { ArrowRight, ChevronDown, Download, RefreshCw } from "lucide-react";
import { FORECAST_HORIZONS, forecastFx, type ForecastHorizon, type FxForecast } from "../../lib/fx-forecast";
import type { RateHistory } from "../../lib/rate-history";
import { fmt } from "../../lib/fx-insights";
import { saveSheet } from "./market-export";
import { dateLabel, amountLabel } from "./plot";
import c from "./simulator.module.css";

type Props = {
  from: string; to: string; amount: number; canExport: boolean;
  proposal?: { payout:number; date:string; rate:number; label:string; slug?:string };
  onTest?: (pct:number)=>void;
};
const rateLabel = (rate:number) => rate.toLocaleString("en-US",{maximumSignificantDigits:5});
const stamp = (iso:string) => dateLabel(iso)+" "+iso.slice(0,4);

export function ForecastOnly(props:Props) {
  const [open,toggle]=useState(false);
  return <div className={c.shell}>
    <button className={c.preview} aria-expanded={open} onClick={()=>toggle(!open)}>
      Explore the FX forecast · {props.from} → {props.to} <ChevronDown size={16}/>
    </button>
    {open && <FxOutlook {...props}/>}
  </div>;
}

export function FxOutlook(props:Props) {
  const {from,to} = props;
  const [attempt,retry] = useState(0);
  const [series,setSeries] = useState<RateHistory|null>();
  useEffect(()=>{
    const controller = new AbortController();
    const timer = window.setTimeout(()=>controller.abort("timeout"), 22000);
    setSeries(undefined);
    const query = new URLSearchParams({mode:"bank",from,to,days:"90",resolution:"weekday"});
    fetch("/api/prices/history?"+query,{signal:controller.signal}).then(async res=>{
      if(!res.ok) throw new Error();
      const data:RateHistory=await res.json();
      if (data.from!==from || data.to!==to || !Array.isArray(data.points)) throw new Error();
      if(!controller.signal.aborted) setSeries(data);
    }).catch(()=>{if(!controller.signal.aborted || controller.signal.reason==="timeout") setSeries(null);})
      .finally(()=>window.clearTimeout(timer));
    return ()=>{window.clearTimeout(timer);controller.abort();};
  },[from,to,attempt]);
  if (!series || series.from!==from || series.to!==to) return <div className={c.empty} role="status">
    {series===null ? <>Exchange-rate history couldn’t load. <button className={c.action} onClick={()=>retry(n=>n+1)}><RefreshCw size={15}/>Try again</button></> : <>Loading 90 days of {from} to {to} rates…</>}
  </div>;
  return <ForecastReport {...props} series={series}/>;
}

export function ForecastReport({series, from,to,amount,proposal,canExport,onTest,today=new Date().toISOString().slice(0,10)}:
  Props & {series:RateHistory; today?:string}) {
  const [horizon,setHorizon]=useState<ForecastHorizon>(7);
  const days = useMemo(()=>series.points.map(p=>({date:p.date,midMarketRate:p.rate})),[series]);
  const latest = days.slice().reverse().find(d=>d.date<=today && d.midMarketRate!==null && d.midMarketRate>0);
  // A current forecast can still be shown during a weekend or a publication delay.
  const asOf = latest && latest.date<today && new Date(today+"T00:00Z").getUTCDay()%6!==0 ? latest.date : today;
  const value = useMemo(()=>forecastFx({days,amount,asOf,today,horizon}),[days,amount,asOf,today,horizon]);
  const anchor = proposal && proposal.rate>0 && proposal.date<=today && Date.parse(today)-Date.parse(proposal.date)<=3*86400000 ? proposal : undefined;
  const units = anchor ? anchor.payout/anchor.rate : amount;
  const end = value.points.at(-1);
  const horizonLabel=horizon===1?"1 day":horizon+" days";
  function download() {
    saveSheet([
      ["Railor FX forecast",from,to,"Send amount",amount,"As of",asOf,"Reference date",value.referenceDate],
      ["Reference",series.source,series.sourceUrl,"Starting rate",value.spot],
      ["Basis",anchor?.label??"Reference value before fees","Test payout",anchor?.payout??null,"Original reference",anchor?.rate??null,"Quote date",anchor?.date??null],
      ["Horizon (calendar days)",horizon,"Simulations",value.paths,"Weekday changes",value.sample],
      ["Method","Resampled centered weekday log changes. Weekend rates held flat. Fixed payout to reference ratio. Excludes changes in fees and competitor behavior."],
      ["Earlier outcomes inside band",value.coverage?.matched??null,"Checked",value.coverage?.total??null],
      ["UTC date","Rate P10","Rate P50","Rate P90","Value P10","Value P50","Value P90"],
      ...value.points.map(p=>[p.date,p.low,p.median,p.high,p.low*units,p.median*units,p.high*units]),
      [],["Reference date","Observed rate"],...series.points.filter(p=>p.date<=asOf).map(p=>[p.date,p.rate])
    ],["Railor",from,to,asOf,horizon+"d-forecast"].join("-"));
  }
  return <section className={c.forecast}>
    <div className={c.row}>
      <div><span className={c.pair}>{[from,to].map(code=><i key={code} style={{backgroundImage:"url(/flags/"+(code==="EUR"?"EU":CURRENCY_HOME_COUNTRY[code])+".svg)"}}/>)} {from} / {to}</span>
        <h3>{end?"Range for "+stamp(end.date):"How far ahead?"}</h3></div>
      <div className={c.range} role="group" aria-label="Days ahead">
        {FORECAST_HORIZONS.map(h=><button key={h} aria-pressed={h===horizon} onClick={()=>setHorizon(h)}>{h} {h===1?"day":"days"}</button>)}
      </div>
    </div>
    {!end || !value.ok ? <div className={c.empty} role="status">
      <h3>We can’t show a reliable range for {horizonLabel}.</h3>
      <p>{value.reason} {value.sample} weekday changes available in 90 days.</p>
      {value.available.length>0 && <button className={c.action} onClick={()=>setHorizon(value.available.at(-1)!)}>Use {value.available.at(-1)}-day forecast <ArrowRight size={15}/></button>}
    </div> : <>
      <div className={c.forecastBody}>
        <div>
          <div key={end.date} className={c.band} aria-live="polite">{rateLabel(end.low)} – {rateLabel(end.high)} <span>{to}</span></div>
          <p>Middle 80% of simulations for 1 {from}. Actual rates may vary.</p>
          <FanChart key={horizon} forecast={value} series={series}/>
          <small>{value.coverage?`Historical check · ${value.coverage.matched} of ${value.coverage.total} outcomes fell inside the range. Periods may overlap.`:"Too little history to check this range against past outcomes."}</small>
        </div>
        <div className={c.summary}>
          <span className={c.pair}>{anchor?.slug && <ProviderLogo slug={anchor.slug} name={anchor.label} size={26}/>}
            {anchor?.label??"Before fees"} · {fmt(amount)} {from}</span>
          <h3>{anchor?"Possible payouts":"Transfer value"}</h3>
          {(["low","median","high"] as const).map((key,i)=>{
            const label=["Lower","Middle","Upper"][i]!;
            const amountText=amountLabel(end[key]*units)+" "+to;
            return <div className={c.level} key={end.date+key}>
              <div><b>{label}</b><span>{amountText}</span>
                <small>1 {from} = {rateLabel(end[key])} {to}</small>
              </div>
              {anchor && onTest && <button type="button" aria-label={"Test the "+label.toLowerCase()+" rate"}
                onClick={()=>onTest((end[key]/anchor.rate-1)*100)}>Test <ArrowRight size={13}/></button>}
            </div>;
          })}
          {anchor && <p>If your {amountLabel(anchor.payout)} {to} test payout tracks FX.</p>}
        </div>
      </div>
      <div className={c.foot}>
        <small>{fmt(value.paths)} simulations · {value.referenceDate && stamp(value.referenceDate)} · 1 {from} = {rateLabel(value.spot!)} {to}</small>
        {canExport ? <button className={c.action} onClick={download}><Download size={15}/>Export forecast</button> : <Link className={c.action} href="/app/upgrade">Upgrade to export <ArrowRight size={14}/></Link>}
      </div>
    </>}
    <details className={c.disclosure}>
      <summary>How is this estimated?<ChevronDown size={16}/></summary>
      <div><p>We use {value.sample} weekday changes from up to 90 days of {series.source}. The market table’s time filter does not change this forecast. Each simulation draws from past weekday percentage moves on a log scale, with the average trend removed. Weekend levels stay flat.</p>
      <p>The lower, middle and upper values are the 10th, 50th and 90th percentiles. A shock outside recent history could move the rate much further. This model cannot predict a provider’s next fee or future demand.</p>
      <p>Historical checks only use data available before each forecast. Small or overlapping samples can overstate reliability.</p>
      {/^https?:\/\//i.test(series.sourceUrl) && <a className={c.action} href={series.sourceUrl} target="_blank" rel="noreferrer">Reference source ↗</a>}</div>
    </details>
  </section>;
}

function FanChart({forecast,series}:{forecast:FxForecast;series:RateHistory}) {
  const [index,setIndex]=useState(forecast.points.length-1);
  const shade=useId();
  const picked=forecast.points[index]!;
  const past=series.points.filter(p=>p.date<forecast.referenceDate!).slice(-12);
  const yValues=past.flatMap(p=>p.rate&&p.rate>0?[p.rate]:[]).concat(forecast.points.flatMap(p=>[p.low,p.high]));
  const min=Math.min(...yValues),max=Math.max(...yValues);
  const y=(n:number)=>151-((n-min)/Math.max(1e-15,max-min))*136;
  const cut=past.length?178:0;
  const x=(i:number)=>cut+i*(590-cut)/forecast.horizon;
  const band=[...forecast.points.map((p,i)=>x(i)+","+y(p.low)),...forecast.points.map((p,i)=>x(i)+","+y(p.high)).reverse()].join(" ");
  const actual=[...past,{rate:forecast.spot}];
  return <div className={c.chart}>
    <div className={c.row}><span>Observed</span><span>Simulated range</span></div>
    <div className={c.chartFrame}>
    <div className={c.axis} aria-hidden><span>{rateLabel(max)}</span><span>{rateLabel((min+max)/2)}</span><span>{rateLabel(min)}</span></div>
    <div className={c.graph}>
      <svg viewBox="0 0 600 166" preserveAspectRatio="none" aria-hidden>
        <defs><linearGradient id={shade}><stop stopColor="var(--plot)" stopOpacity=".08"/><stop offset="1" stopColor="var(--plot)" stopOpacity=".32"/></linearGradient></defs>
        {[15,49,83,117,151].map(t=><path key={t} d={"M0 "+t+"H600"} stroke="var(--grid)"/>)}
        {actual.map(({rate},i)=>rate && <g key={i} fill="var(--benchmark)">
          <circle cx={cut*i/past.length||0} cy={y(rate)} r={2}/>
          {i>0 && actual[i-1]!.rate && <line x1={cut*(i-1)/past.length} x2={cut*i/past.length} y1={y(actual[i-1]!.rate!)} y2={y(rate)} stroke="var(--benchmark)" strokeWidth="2"/>}
        </g>)}
        <path d={"M"+cut+" 0V166"} stroke="var(--muted)" strokeDasharray="3 4"/>
        <polygon points={band} fill={"url(#"+shade+")"}/>
        {(["low","high","median"] as const).map(k=><polyline key={k} points={forecast.points.map((p,i)=>x(i)+","+y(p[k])).join(" ")}
          stroke={k==="median"?"var(--hot)":"var(--plot)"} strokeWidth={k==="median"?2:1} fill="none" strokeDasharray={k==="median"?"5 4":undefined}/>)}
        <line x1={x(index)} x2={x(index)} y1={y(picked.high)} y2={y(picked.low)} stroke="var(--hot)"/>
        <circle cx={x(index)} cy={y(picked.median)} r="4" fill="var(--hot)"/>
      </svg>
      <input type="range" min="0" max={forecast.horizon} value={index}
        style={{left:cut/6+"%",width:(600-cut)/6+"%"}} aria-label="Inspect forecast day"
        aria-valuetext={stamp(picked.date)+" from "+rateLabel(picked.low)+" to "+rateLabel(picked.high)}
        onChange={e=>setIndex(Number(e.target.value))}/>
    </div></div>
    <div className={c.row}><span>{dateLabel(past[0]?.date??forecast.asOf)}</span><span>{dateLabel(forecast.points.at(-1)!.date)}</span></div>
    <output>{dateLabel(picked.date)} · {rateLabel(picked.low)} – {rateLabel(picked.high)} · Median {rateLabel(picked.median)}</output>
  </div>;
}
