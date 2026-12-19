"use client";

import { useEffect, useRef, useState } from "react";
import { ArrowUpRight, Bookmark, RefreshCw, Trash2, X } from "lucide-react";
import { fmt, summarize, validRoute, type Route, type Segment } from "../../lib/fx-insights";
import { marketSnapshot, type Source } from "../../lib/market-benchmark";
import type { ProviderHistory } from "../../lib/provider-history";
import { dateLabel } from "./plot";
import s from "./fx.module.css";
import m from "./market.module.css";

type Watch = Route & { basis: Source; profile: Segment };
type Item = { route: Watch; date?: string; name?: string; delta?: number; message?: string; failed?: boolean };
const key = (r: Watch)=>[r.from,r.to,r.amount,r.profile,r.basis].join("-");
const limit = 8;
const label = (r:Watch)=>fmt(r.amount)+" "+r.from+" → "+r.to;

async function readMove(route:Watch, signal:AbortSignal):Promise<Item> {
  const query=new URLSearchParams({from:route.from,to:route.to,amount:String(route.amount),profile:route.profile,days:"7"});
  try {
    const response=await fetch("/api/prices/provider-history?"+query,{signal,cache:"no-store"});
    if (!response.ok) throw new Error();
    const data:ProviderHistory=await response.json();
    const market=data.amount===route.amount ? marketSnapshot(summarize(data,route.basis)) : null;
    if (!market) return {route,message:"No exact observations this week"};
    const date=market.date;
    if (market.missingDays>0) return {route,date,message:"Last seen "+dateLabel(date)};
    const top=market.rows.filter(q=>q.move).sort((a,b)=>Math.abs(b.move!.changeBps)-Math.abs(a.move!.changeBps))[0];
    return top ? {route,date,name:top.name,delta:top.move!.changeBps} :
      {route,date,message:"No matched daily change"};
  } catch {
    return {route,failed:true,message:"Couldn’t check this route"};
  }
}

export function MarketWatchlist({ scope, current, onSelect, ready }: {
  scope:string; current:Watch; onSelect:(item:Watch)=>void; ready:boolean;
}) {
  const storageKey="railor:pricing-watch:v1:"+scope;
  const dialog=useRef<HTMLDialogElement>(null);
  const [saved,setSaved]=useState<Watch[]>([]);
  const [open,setOpen]=useState(false);
  const [threshold,setThreshold]=useState(10);
  const [reload,setReload]=useState(0);
  const [localOnly,setLocalOnly]=useState(false);
  const [moves,setMoves]=useState<Item[]>();
  const pinned=saved.some(r=>key(r)===key(current));

  useEffect(()=>{
    function read() {
    try {
      const raw:unknown=JSON.parse(localStorage.getItem(storageKey)??"[]");
      if (Array.isArray(raw)) setSaved(raw.filter(r=>r && validRoute(r) && typeof r.amount==="number" &&
        ["personal","business","freelancer"].includes(r.profile) && ["live_public","published"].includes(r.basis)).slice(0,limit));
    } catch { setLocalOnly(true); }
    }
    read();
    const sync=(event:StorageEvent)=>{if(event.key===storageKey || event.key===null)read();};
    window.addEventListener("storage",sync);
    return ()=>window.removeEventListener("storage",sync);
  },[storageKey]);

  useEffect(()=>{
    if (!open) return;
    const controller=new AbortController();
    const timer=window.setTimeout(()=>controller.abort("timeout"),20000);
    let active=true;
    setMoves(undefined);
    Promise.all(saved.map(r=>readMove(r,controller.signal))).then(items=>{
      window.clearTimeout(timer);
      if (active) setMoves(items.sort((a,b)=>Math.abs(b.delta??0)-Math.abs(a.delta??0)));
    });
    return ()=>{ active=false; window.clearTimeout(timer); controller.abort(); };
  },[saved,open,reload]);

  function update(next:Watch[]) {
    setSaved(next);
    try { localStorage.setItem(storageKey,JSON.stringify(next)); } catch { setLocalOnly(true); }
  }
  const failures=moves?.filter(item=>item.failed).length??0;
  const alerts=moves?.filter(row=>row.delta!=null && Math.abs(row.delta)>=threshold).length;
  return <>
    <button className={s.chip} onClick={()=>{setOpen(true);dialog.current?.showModal();}}>
      <Bookmark size={15} fill={pinned?"currentColor":"none"}/>Watchlist{saved.length?" ("+saved.length+")":""}
    </button>
    <dialog ref={dialog} className={m.dialog+" "+m.watch} onClose={()=>setOpen(false)} aria-label="Pricing watchlist">
      <div className={s.between}><h2>Pricing watchlist</h2><button aria-label="Close" className={s.icon} onClick={()=>dialog.current?.close()}><X size={17}/></button></div>
      <div className={s.between}>
        <button className={s.chip} onClick={()=>update(pinned?saved.filter(r=>key(r)!==key(current)):[...saved,current])}
          disabled={!pinned && (!ready || saved.length>=limit)}>
          <Bookmark size={14}/>{pinned?"Remove ":"Watch "}{label(current)}
        </button>
        <small>{saved.length} of {limit} · {localOnly?"This tab only":"This browser"}</small>
      </div>
      {saved.length ? <>
        <div className={s.between}>
          <b role="status">{alerts===undefined?"Checking daily moves…":failures && failures===moves?.length?"Couldn’t check routes":alerts+" to review"+(failures?" · "+failures+" failed":"")}</b>
          <div className={s.row}>
            <select className={s.control} aria-label="Daily cost change threshold" value={threshold} onChange={e=>setThreshold(Number(e.target.value))}>
              {[5,10,25,50].map(n=><option key={n} value={n}>±{n} bp or more</option>)}
            </select>
            <button disabled={!moves} className={s.icon} aria-label="Refresh watchlist" onClick={()=>setReload(n=>n+1)}><RefreshCw size={15}/></button>
          </div>
        </div>
        <div className={m.queue}>{moves?.map(({route:r,name,delta,date,message})=>
          <div key={key(r)} data-alert={delta!=null && Math.abs(delta)>=threshold}>
            <button onClick={()=>{onSelect(r);dialog.current?.close();}}><span>{label(r)}
              <small>{r.profile==="personal"?"Consumer":r.profile==="business"?"Business":"Freelancer"} · {r.basis==="published"?"Published fees":"Public quotes"}</small></span>
              <span>{delta==null ? message : (delta>0?"+":"")+delta+" bp"}
                {name && date && <small>{name} · {dateLabel(date)}</small>}</span>
              <ArrowUpRight size={15}/>
            </button>
            <button aria-label={"Remove "+label(r)} onClick={()=>update(saved.filter(item=>key(item)!==key(r)))}><Trash2 size={15}/></button>
          </div>)}</div>
        <small>Largest daily cost move across all matched providers. +10 bp means the quoted cost rose 0.10 percentage points against mid-market.</small>
      </> : <p>Add a route to check competitor moves across markets each time you open your watchlist.</p>}
    </dialog>
  </>;
}
