"use client";

import { useEffect, useId, useRef, useState } from "react";
import { Building2, Check, ChevronDown, Layers, Search } from "lucide-react";
import { ProviderLogo } from "../app/provider-logo";
import type { Quote } from "../../lib/market-benchmark";
import { amountLabel } from "./plot";
import c from "./simulator.module.css";

export function QuotePicker({label,rows,currency,selected,onSelect,all=false}:{
  label:string; rows:Quote[]; currency:string; selected:string; onSelect:(slug:string)=>void; all?:boolean;
}) {
  const menu=useRef<HTMLDetailsElement>(null);
  const id=useId();
  const [term,setTerm]=useState("");
  const current=rows.find(q=>q.slug===selected);
  const special=all?"all":"";
  const option=all?"All competitors":"My own payout";
  const Icon=all?Layers:Building2;
  useEffect(()=>{
    const dismiss=(e:PointerEvent)=>{
      const el=menu.current;
      if(el?.open && e.target instanceof Node && !el.contains(e.target)) el.open=false;
    };
    document.addEventListener("pointerdown",dismiss);
    return ()=>document.removeEventListener("pointerdown",dismiss);
  },[]);
  function close() {
    if(menu.current){menu.current.open=false;menu.current.querySelector("summary")?.focus();}
  }
  function pick(slug:string){close();onSelect(slug);}
  const filtered=rows.filter(q=>q.name.toLowerCase().includes(term.trim().toLowerCase()));
  return <div className={c.picker}>
    <span id={id}>{label}</span>
    <details ref={menu} onToggle={e=>{if(e.currentTarget.open) setTerm("");}}
      onBlur={e=>{if(e.relatedTarget && !e.currentTarget.contains(e.relatedTarget)) e.currentTarget.open=false;}}
      onKeyDown={e=>{
        if(e.key==="Escape"){e.preventDefault();close();return;}
        if(!["ArrowDown","ArrowUp"].includes(e.key))return;
        e.preventDefault();e.currentTarget.open=true;
        const options=Array.from(e.currentTarget.querySelectorAll("button"));
        const i=options.indexOf(e.target as HTMLButtonElement);
        options[e.key==="ArrowDown"?(i+1)%options.length:i<=0?options.length-1:i-1]?.focus();
      }}>
      <summary aria-labelledby={id+" "+id+"-name"}>
        {current?<ProviderLogo key={current.slug} loading="eager" slug={current.slug} name={current.name} size={30}/>:<Icon size={19}/>}
        <b id={id+"-name"}>{current?.name??option}</b>
        {current && <span>{amountLabel(current.payout)} {currency}</span>}<ChevronDown size={16}/>
      </summary>
      <div className={c.list}>
        {rows.length>6 && <label><Search size={16}/><input placeholder="Search providers" aria-label="Search providers" value={term} onChange={e=>setTerm(e.target.value)}/></label>}
        <button type="button" aria-pressed={selected===special} onClick={()=>pick(special)}><Icon size={19}/>{option}{selected===special && <Check size={14}/>}</button>
        {filtered.map(q=><button type="button" key={q.slug} aria-pressed={q.slug===selected} onClick={()=>pick(q.slug)}>
          <ProviderLogo slug={q.slug} name={q.name} size={25} localOnly={rows.length>12}/>{q.name}
          <span>{amountLabel(q.payout)} {currency}</span>
        </button>)}
        {!filtered.length && <small>No matching providers</small>}
      </div>
    </details>
  </div>;
}
