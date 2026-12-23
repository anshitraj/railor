"use client";

import { useId, type ReactNode } from "react";
import { Activity, Bell, BriefcaseBusiness, ChartNoAxesCombined, ClipboardCheck, Database, Globe2, RefreshCw } from "lucide-react";
import { motion, useReducedMotion } from "motion/react";
import r from "./research-header.module.css";

const views={Today:BriefcaseBusiness, Daily:ChartNoAxesCombined, Intraday:Activity, Alerts:Bell, Coverage:Globe2, Sources:Database, Reviews:ClipboardCheck} as const;
export type Mode=keyof typeof views;

const descriptions: Record<Mode, string> = {
  Today: "See which routes have enough quotes and who changed prices.",
  Daily: "Compare provider costs and payouts over time.",
  Intraday: "Check how prices changed for the same transfer method.",
  Alerts: "Review price moves and promotions from the past 24 hours.",
  Coverage: "Find routes with repeat quotes from comparable providers.",
  Sources: "Check where prices come from and when they were observed.",
  Reviews: "Revisit saved comparisons and the quotes behind them.",
};

export function ResearchHeader({mode="Daily",select,pending=0,refresh,busy,canEdit,tools}:{
  mode?:Mode;select?:(v:Mode)=>void;pending?:number;refresh?:()=>void;busy?:boolean;canEdit?:boolean;tools?:ReactNode;
}) {
  const indicator=useId();
  const reduce=useReducedMotion();
  return <header className={r.header}>
    <div className={r.mast}>
      <div className={r.globe} aria-hidden="true">
        <i/><i/><i/><i/><i/>
      </div>
      <div className={r.title}>
        <h1>Pricing intelligence</h1>
        <p>{descriptions[mode]}</p>
      </div>
      {tools && <div className={r.actions}>{tools}</div>}
      {refresh && <button className={r.refresh} aria-label="Refresh" title="Refresh" disabled={busy} onClick={refresh}>
        <RefreshCw size={15} aria-hidden="true"/><span>{busy?"Refreshing…":"Refresh"}</span>
      </button>}
    </div>
    {select && <nav aria-label="Pricing intelligence views" className={r.nav} data-compact={!canEdit}>
      {(Object.keys(views) as Mode[]).map(v=>{
        if((v==="Reviews" || v==="Today")&&!canEdit)return null;
        const Icon=views[v];
        return <button key={v} aria-pressed={v===mode} onClick={e=>{
          select(v);e.currentTarget.scrollIntoView({inline:"nearest",block:"nearest",behavior:reduce?"instant":"smooth"});
        }}>
          <Icon size={16} aria-hidden="true"/>{v}
          {v==="Alerts" && pending>0 && <b role="img" aria-label={pending+" unread alerts"}>{pending>99?"99+":pending}</b>}
          {v===mode && <motion.i aria-hidden layoutId={indicator} transition={reduce?{duration:0}:{type:"spring",stiffness:490,damping:39}}/>}
        </button>;
      })}
    </nav>}
  </header>;
}
