import { Activity, Bell, ChartNoAxesCombined, ClipboardCheck, Database, Globe2, RefreshCw } from "lucide-react";
import r from "./research-header.module.css";

const views={
  Daily:[ChartNoAxesCombined,"Track payouts and see what changed since the previous day."],
  Intraday:[Activity,"Compare quotes with the same payment methods and offer terms."],
  Alerts:[Bell,"Review price moves and estimate the cost of matching them."],
  Coverage:[Globe2,"Check how often two providers quoted the same transaction."],
  Sources:[Database,"Verify fee changes against the provider’s own terms."],
  Reviews:[ClipboardCheck,"Review proposed prices, margins and team decisions."],
} as const;
export type Mode=keyof typeof views;

function Network(){
  return <svg className={r.network} viewBox="0 0 420 128" aria-hidden="true">
    <image href="/brand/compare-map.svg" width="420" height="176" y="-15"/>
    {["M87 54 Q148 -18 202 33","M202 33 Q264 -1 303 67","M87 54 Q204 -46 303 67","M87 54 Q141 49 150 107","M303 67 Q344 53 367 109"].map((d,i)=>
      <path d={d} key={i} fill="none" pathLength={1}/>)}
    {[[87,54],[202,33],[303,67],[150,107],[367,109]].map(([cx,cy])=>
      <g key={cx}><circle cx={cx} cy={cy} r="7" opacity=".24"/><circle cx={cx} cy={cy} r="3"/></g>)}
  </svg>;
}

export function ResearchHeader({mode="Daily",select,pending=0,refresh,busy,canEdit}:{
  mode?:Mode;select?:(v:Mode)=>void;pending?:number;refresh?:()=>void;busy?:boolean;canEdit?:boolean;
}) {
  return <header className={r.header}>
    <div className={r.mast}>
      <Network/>
      <div><h1>Pricing intelligence</h1><p key={mode}>{views[mode][1]}</p></div>
    </div>
    {select && <nav aria-label="Pricing intelligence views" className={r.nav}>
      <div className={r.modes}>{(Object.keys(views) as Mode[]).map(v=>{
        if(v==="Reviews"&&!canEdit)return null;
        const Icon=views[v][0];
        return <button key={v} aria-pressed={v===mode} onClick={()=>select(v)}>
          <Icon size={16} aria-hidden="true"/>{v}
          {v==="Alerts" && pending>0 && <b role="img" aria-label={pending+" unread alerts"}>{pending>99?"99+":pending}</b>}
        </button>;
      })}</div>
      {refresh && <button className={r.refresh} aria-label="Refresh" title="Refresh" disabled={busy} onClick={refresh}>
        <RefreshCw size={16} aria-hidden="true"/><span>{busy?"Refreshing…":"Refresh"}</span>
      </button>}
    </nav>}
  </header>;
}
