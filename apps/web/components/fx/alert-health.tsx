import { useState } from "react";
import { Activity, AlertTriangle, ArrowRight, ChevronDown } from "lucide-react";
import type { AlertCoverage } from "../../lib/alert-coverage";
import s from "./fx.module.css";
import m from "./alert-health.module.css";

const format=(slot:string)=>new Date(slot).toLocaleString("en-GB",{
  timeZone:"UTC",day:"numeric",month:"short",hour:"2-digit",minute:"2-digit",
});

export function AlertHealth({data,open}:{data:AlertCoverage;open:()=>void}) {
  const [selected,setSelected]=useState<string>();
  const latest=data.hours.at(-1);
  if(!latest) return <p role="status">Waiting for the first scheduled check.</p>;
  const hour=data.hours.find(h=>h.slot===selected)??latest;
  const gap=data.observed<data.planned || data.matched===0;
  const Icon=gap?AlertTriangle:Activity;
  const title=!data.observed?"Waiting for quotes":!latest.observed?"Latest check returned no quotes":
    latest.saved<latest.planned?"Latest checks incomplete":!data.matched?"No matching pairs":
    gap?"Partial coverage":"Quotes in every check";
  return <details className={m.health} data-warning={gap}>
    <summary>
      <Icon size={16} aria-hidden="true"/>
      <strong>{title}</strong>
      <span>{data.observed} of {data.planned} checks returned quotes in {data.hours.length}h</span>
      <ChevronDown size={15} aria-hidden="true"/>
    </summary>
    <div className={m.body}>
      <div className={s.between}>
        <small>{data.matched} matching checks including unconfirmed profiles · UTC</small>
        <button className={s.textLink} onClick={open}>View coverage <ArrowRight size={14}/></button>
      </div>
    <div className={m.timeline} role="group" aria-label="Checks returning quotes per hour, UTC">
      {data.hours.map(h=><button key={h.slot} type="button"
        aria-label={format(h.slot)+" UTC, "+h.observed+" of "+h.planned+" checks with quotes"}
        title={format(h.slot)+" UTC · "+h.observed+"/"+h.planned}
        aria-pressed={hour.slot===h.slot} onClick={()=>setSelected(h.slot)}>
        <span aria-hidden="true"><i data-empty={h.observed===0} style={{height:h.observed?100*h.observed/h.planned+"%":"2px"}}/></span>
        {h.slot.slice(11,13)}
      </button>)}
    </div>
    <div className={s.between}>
      <small aria-live="polite">{format(hour.slot)} UTC · {hour.observed} with quotes · {hour.saved-hour.observed} empty · {hour.planned-hour.saved} missing</small>
      {hour!==latest && <button className={s.textLink} onClick={()=>setSelected(undefined)}>Latest</button>}
    </div>
    {data.observed<data.planned && <small>{data.firstSaved && data.firstSaved!==data.hours[0]?.slot?
      "First saved check in this window at "+format(data.firstSaved)+" UTC. ":""}
      {!latest.observed && data.lastObserved && "Last quotes at "+format(data.lastObserved)+" UTC. "}
      Gaps can hide price changes. Alerts need consecutive observations of the same product.</small>}
    </div>
  </details>;
}
