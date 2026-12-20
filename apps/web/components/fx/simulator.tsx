"use client";

import { useId, useRef, useState } from "react";
import { ArrowDown, ArrowRight, Calculator, ChevronDown, RotateCcw } from "lucide-react";
import type { ProviderHistory } from "../../lib/provider-history";
import { fmt, type Insights } from "../../lib/fx-insights";
import type { Snapshot } from "../../lib/market-benchmark";
import { comparableFee, comparableRate, simulatePricing, type PriceTarget, type PricingInput } from "../../lib/pricing-scenario";
import { amountLabel, dateLabel } from "./plot";
import { FxOutlook } from "./fx-outlook";
import { ProviderLogo } from "../app/provider-logo";
import { QuotePicker } from "./quote-picker";
import { ScenarioResult } from "./scenario-result";
import c from "./simulator.module.css";

type Props = {
  mode?:Mode; onMode?:(mode:Mode)=>void; active?:boolean; history: ProviderHistory; market: Snapshot; report: Insights; focus: string; canExport: boolean; sheet: string;
};
type Mode = "price"|"stress"|"forecast";
type Choice = PriceTarget["kind"] | "same";
type Response = "fixed" | "follow" | "first" | "third" | "affordable";
const blankCosts = {volume:"",margin:"",minimum:"",funding:""};
const blankShock = {fx:"",forecastPct:undefined as number|undefined, rival:"all", change:"", metric:"payout" as "payout"|"fee", demand:"", response:"fixed" as Response};
const precision=(n:number)=>String(Number(n.toPrecision(6)));

function read(text:string,decimals=2,signed=false) {
  if (!text.trim()) return undefined;
  const n=Number(text);
  return /^-?(?:\d+\.?\d*|\.\d+)$/.test(text) && (text.split(".")[1]?.length??0)<=decimals &&
    (signed||n>=0) && Math.abs(n)<=1e12 ? n : NaN;
}

function Entry({label,value,set,placeholder,signed=false,unit}:{
  label:string;value:string;set:(value:string)=>void;placeholder?:string;signed?:boolean;unit?:string;
}) {
  return <label className={c.field}>{label}
    <span><input inputMode={signed?"text":"decimal"} autoComplete="off" placeholder={placeholder} value={value} onChange={e=>set(e.target.value.trim())}/>
    {unit && <em>{unit}</em>}</span>
  </label>;
}

export function Simulator(props:Props) {
  const [version,reset]=useState(0);
  return <Workbench key={version} {...props} reset={()=>reset(n=>n+1)}/>;
}

function Workbench({history,market,focus,report,sheet,canExport,reset,mode:controlled,onMode,active=true}:Props & {reset:()=>void}) {
  const {amount,from,to}=history;
  const mode=controlled??"price";
  const initial=market.rows.length>1?market.rows.find(q=>q.slug===focus)??market.rows[0]:undefined;
  const [provider,setProvider]=useState(initial?.slug??"");
  const [choice,setChoice]=useState<Choice>(initial?.rank===1?"same":"first");
  const [own,setOwn]=useState("");
  const [newValue,setNewValue]=useState("");
  const [ownFee,setOwnFee]=useState("");
  const [costs,setCosts]=useState(blankCosts);
  const [shock,setShock]=useState(blankShock);
  const margin=useRef<HTMLDetailsElement>(null);
  const volumeInput=useRef<HTMLDivElement>(null);
  const top=useRef<HTMLElement>(null);
  const resultsId=useId();
  const formId=useId();

  const stress=mode==="stress";
  const selected=market.rows.find(q=>q.slug===provider);
  const peers=market.rows.filter(q=>q.slug!==provider);
  const match=choice==="first"?peers[0]:choice==="third"?peers[2]:undefined;
  const label=selected?.name??"Your business";
  const current=selected?.payout??read(own);
  const sourceRate=history.days.find(d=>d.date===market.date)?.midMarketRate??undefined;
  const fee=selected?comparableFee(selected,amount,from)??undefined:undefined;
  const rate=selected?comparableRate(selected,amount,from)??undefined:undefined;
  const customerFee=fee??(choice==="fee"?read(ownFee):undefined);
  const custom=read(newValue,choice==="rate"?10:2);
  const target:PriceTarget = choice==="same"?{kind:"payout",value:current??0}:
    choice==="payout" || choice==="rate" || choice==="fee"?{kind:choice,value:custom??NaN}:{kind:choice};
  const start:PricingInput={
    amount,from,to,current:current??0,peers,target,ownFee:customerFee,ownRate:rate,
    fundingRate:read(costs.funding,10)??sourceRate,volume:read(costs.volume,0),
    contribution:read(costs.margin,4), minimum:read(costs.minimum,4)
  };
  const tested=simulatePricing(start);
  const trial=tested.ok?tested.proposed:undefined;
  const shift=read(shock.change,4,true);
  const response:PriceTarget=shock.response==="fixed"||shock.response==="follow"
    ?{kind:"payout",value:trial??0}:{kind:shock.response};
  const input:PricingInput=stress?{
    ...start,target:response,fxPct:shock.forecastPct??read(shock.fx,4,true),demandPct:read(shock.demand,2,true),
    trackFx:shock.response!=="fixed",
    competitor:shift===undefined||shift===0?undefined:{slug:shock.rival,kind:shock.metric,pct:shift}
  }:start;
  const result=stress && tested.ok ? simulatePricing(input):tested;
  const feeSupported=peers.filter(q=>shock.rival==="all"||shock.rival===q.slug).every(q=>(comparableFee(q,amount,from)??0)>0);
  const needsCosts=choice==="affordable" || (stress && shock.response==="affordable");
  const problem=!current || current<0 ? "Enter the amount your recipient gets now." :
    (choice==="payout"||choice==="fee"||choice==="rate") && (custom===undefined || !Number.isFinite(custom)) ?
      "Enter a valid new "+choice+" to see the result." :
    costs.minimum && !costs.margin ? "Enter the current margin as well as the minimum." :
    !result.ok ? result.error : null;
  function showCosts() {
    if(margin.current) margin.current.open=true;
    requestAnimationFrame(()=>volumeInput.current?.querySelector("input")?.focus());
  }
  function setTest(kind:Choice) {
    setChoice(kind);setNewValue("");
    if(kind==="affordable") showCosts();
  }
  function show(next:Mode) {
    onMode?.(next);
    requestAnimationFrame(()=>{
      if(top.current && top.current.getBoundingClientRect().top<0) top.current.scrollIntoView({block:"start"});
    });
  }
  function preset(kind:"fx"|"fee"|"demand"|"crash") {
    if(kind==="demand") {setShock({...shock,demand:"-20"});showCosts();return;}
    if(kind==="fee") {
      const rival=peers.find(p=>(comparableFee(p,amount,from)??0)>0);
      setShock(rival?{...shock,rival:rival.slug,metric:"fee",change:"-20"}:{...shock,rival:peers[0]!.slug,metric:"payout",change:"1"});
      return;
    }
    setShock({...shock,forecastPct:undefined,fx:kind==="fx"?"-3":"-15"});
  }
  const customCosts=(key:keyof typeof costs)=>(value:string)=>setCosts({...costs,[key]:value});
  const feePreset=peers.some(p=>(comparableFee(p,amount,from)??0)>0);
  return <section className={c.shell} aria-label="Price simulator" ref={top}>
    {mode==="forecast" && active ? <FxOutlook from={from} to={to} amount={amount} canExport={canExport}
      proposal={!problem && trial && sourceRate?{date:market.date,rate:sourceRate,payout:trial,label,slug:provider}:undefined}
      onTest={pct=>{
        // Display a short percentage but retain the exact forecast until the FX field is edited.
        setShock({...blankShock,fx:String(Number(pct.toFixed(4))),forecastPct:pct,response:"follow"});
        show("stress");
      }}/> :
    <div className={c.body} key={mode}>
      <div className={c.form} id={formId} tabIndex={-1}>
        <div className={c.row}>
          <h2>{stress?"Market scenarios":"Test a price"}</h2>
          <button className={c.reset} onClick={reset} aria-label="Reset simulator"><RotateCcw size={14}/>Reset</button>
        </div>
        {!problem && result.ok && <a className={c.jump} href={"#"+resultsId}>
          <strong>#{result.afterRank} · {amountLabel(result.proposed)} {to}</strong>See result <ArrowDown size={13}/>
        </a>}
        {!stress ? <>
          {market.rows.length>1 && <QuotePicker label="Starting provider" currency={to} rows={market.rows} selected={provider}
            onSelect={slug=>{
              const row=market.rows.find(q=>q.slug===slug);
              setProvider(slug);setTest(row?.rank===1?"same":"first");setCosts(blankCosts);setOwnFee("");setShock(blankShock);
            }}/>}

          {!provider && <Entry label="Current payout" value={own} set={setOwn} unit={to} placeholder="What the recipient gets"/>}
          <label className={c.field}>What do you want to test?
            <select value={choice} onChange={e=>setTest(e.target.value as Choice)}>
              <option value="first">Match the best competitor</option>
              <option value="same">Keep the current payout</option>
              <option value="payout">Enter a new payout</option>
              <option value="fee">Change my transfer fee</option>
              <option value="rate">Change my exchange rate</option>
              <option value="affordable">Best price within my margin</option>
              {peers.length>=3 && <option value="third">Match the third competitor</option>}
              {peers.length>1 && <option value="median">Match the middle payout</option>}
              {current && peers.some(p=>p.payout<=current)?<option value="hold">Keep my rank at the lowest payout</option>:null}
            </select>
          </label>
          {match && <div className={c.match}>
            <ProviderLogo slug={match.slug} name={match.name} size={23}/>
            <b>{match.name}</b><span>#{match.rank} · {amountLabel(match.payout)} {to}</span>
          </div>}
          {choice==="same" && selected?.rank===1 && peers[0] && (
            peers[0].payout < selected.payout ?
              <button className={c.tie} onClick={()=>setTest("first")}>
                <ProviderLogo slug={peers[0].slug} name={peers[0].name} size={24}/> Test a tie with {peers[0].name} <ArrowRight size={15}/>
              </button> : <p>{label} shares first place with {peers[0].name}.</p>
          )}
          {choice==="fee" && <>
            {fee===undefined?<Entry label="Current fee deducted" unit={from} value={ownFee} set={setOwnFee} placeholder="Enter the fee you know"/>:
              <p>Current fee · {amountLabel(fee)} {from}. The exchange rate stays fixed.</p>}
            <Entry label="New fee" unit={from} value={newValue} set={setNewValue} placeholder="0 for a free transfer"/>
          </>}
          {choice==="rate" && <>
            <Entry label={"New rate for 1 "+from} unit={to} value={newValue} set={setNewValue}
              placeholder={current?"Current "+precision(rate??current/amount):undefined}/>
            <p>{fee===undefined?"Use the rate after all fees, applied to the full transfer.":"The "+amountLabel(fee)+" "+from+" fee stays fixed."}</p>
          </>}
          {choice==="payout" && <Entry label="New recipient payout" unit={to} value={newValue} set={setNewValue}/>}
        </> : <>
          <button className={c.edit} onClick={()=>show("price")}>{selected && <ProviderLogo slug={provider} name={label} size={24}/>} {label} · {trial?amountLabel(trial)+" "+to:"Finish your price"} <span>Edit</span></button>
          <div className={c.presets} role="group" aria-label="Example scenarios">
            <button aria-pressed={shock.fx==="-3"} onClick={()=>preset("fx")}>FX −3%</button>
            <button aria-pressed={shock.change===(feePreset?"-20":"1")} onClick={()=>preset("fee")}>{feePreset?"Rival fee −20%":"Rival pays +1%"}</button>
            <button aria-pressed={shock.demand==="-20"} onClick={()=>preset("demand")}>Volume −20%</button>
            <button aria-pressed={shock.fx==="-15"} onClick={()=>preset("crash")}>FX −15%</button>
          </div>
          <div className={c.fields}>
            <Entry label={shock.forecastPct===undefined?"FX change":"FX change (approx.)"} unit="%" signed value={shock.fx} set={fx=>setShock({...shock,fx,forecastPct:undefined})} placeholder="0"/>
            <Entry label="Volume change" unit="%" signed value={shock.demand} set={demand=>{setShock({...shock,demand});if(demand && margin.current) margin.current.open=true;}} placeholder="0"/>
          </div>
          <QuotePicker label="Competitor" currency={to} rows={peers} selected={shock.rival} all
            onSelect={rival=>setShock({...shock,rival,metric:"payout",change:""})}/>
          <div className={c.fields}>
            <label className={c.field}>What changes?
              <select value={shock.metric} onChange={e=>setShock({...shock,metric:e.target.value as "fee"|"payout",change:""})}>
                <option value="payout">Payout</option>
                <option value="fee" disabled={!feeSupported}>Transfer fee</option>
              </select>
            </label>
            <Entry label="Change by" unit="%" signed placeholder="0" value={shock.change} set={change=>setShock({...shock,change})}/>
          </div>
          {!feeSupported && <small>Only payout changes are available for these quotes.</small>}
          <label className={c.field}>How would you respond?
            <select value={shock.response} onChange={e=>{
              const response=e.target.value as Response;
              setShock({...shock,response});if(response==="affordable") showCosts();
            }}>
              <option value="fixed">Keep my test payout fixed</option>
              <option value="follow">Move my payout with FX</option>
              <option value="first">Match the new leader</option>
              {peers.length>=3 && <option value="third">Match the new third place</option>}
              <option value="affordable">Best rank within my margin</option>
            </select>
          </label>
          <details className={c.hint}><summary>How scenarios work</summary>
            <p>Negative FX means 1 {from} buys fewer {to}. Competitors move with FX. Volume is your demand assumption. We compare your response to {label} on {dateLabel(market.date)}.</p>
          </details>
        </>}
        <details className={c.disclosure} ref={margin} open={needsCosts||!!costs.volume||!!costs.margin||!!costs.funding||!!costs.minimum||!!(stress&&shock.demand)}>
          <summary><Calculator size={16}/> Costs & volume <ChevronDown size={16}/></summary>
          <div ref={volumeInput}>
            <div className={c.fields}>
              <Entry label="Transfers per month" placeholder="Count" value={costs.volume} set={customCosts("volume")}/>
              <Entry label="Margin per transfer" unit={from} value={costs.margin} set={customCosts("margin")}/>
              <Entry label="Minimum margin" unit={from} value={costs.minimum} set={customCosts("minimum")} placeholder="0"/>
              <Entry label={"1 "+from+" buys"} unit={to} value={costs.funding} set={customCosts("funding")} placeholder={sourceRate?precision(sourceRate):"Rate"}/>
            </div>
            <details className={c.hint}><summary>How to estimate margin</summary><p>Use what you keep after currency and other variable costs for a {fmt(amount)} {from} transfer. Count transfers of this size only. Leave the rate blank to use the daily reference.</p></details>
          </div>
        </details>
        {!stress && <button className={c.next} onClick={()=>show("stress")}>Try a market change <ArrowRight size={15}/></button>}
      </div>
      {problem || !result.ok ? <div className={c.empty} role="status"><h3>Complete your test</h3><p>{problem}</p>
        {stress && !tested.ok && <button className={c.action} onClick={()=>show("price")}>Edit your price <ArrowRight size={14}/></button>}
        {stress && !!shock.demand && !costs.volume && <button className={c.action} onClick={showCosts}>Enter monthly volume <ArrowRight size={14}/></button>}
      </div> : <ScenarioResult history={history} market={market} report={report} input={input} value={result} label={label}
        id={resultsId} formId={formId} provider={provider}
        isStress={stress} canExport={canExport} sheet={sheet} customFunding={!!costs.funding} onMargin={showCosts}
        onApply={n=>{
          if(stress) setShock({...shock,response:"affordable"});
          else {setChoice("payout");setNewValue(n.toFixed(2));}
        }}/>}
    </div>}
  </section>;
}
