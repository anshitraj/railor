"use client";

import { ArrowRightLeft, ChevronDown } from "lucide-react";
import { currencies, type Route } from "../../lib/fx-insights";
import { CURRENCY_HOME_COUNTRY } from "../../lib/price-destination";
import s from "./fx.module.css";

export function RoutePicker({ value, onChange }: { value: Route; onChange: (r: Route) => void }) {
  const select = (key:"from"|"to") => <label>{key==="from"?"From":"To"}
    <span className={s.currency}>
      <span aria-hidden="true" className={s.flag} style={{ backgroundImage:"url(/flags/"+(value[key]==="EUR"?"EU":CURRENCY_HOME_COUNTRY[value[key]])+".svg)" }}/>
      <select value={value[key]} onChange={e=>onChange({...value,[key]:e.target.value})}>
        {currencies.map(code=><option key={code} disabled={code===value[key==="from"?"to":"from"]}>{code}</option>)}
      </select><ChevronDown size={14}/>
    </span>
  </label>;
  return <div className={s.route}>
    <label>Send amount<input type="number" min="1" max="10000000" step="0.01" required inputMode="decimal"
      value={value.amount || ""} onChange={e=>onChange({...value,amount:Number(e.target.value)})}/></label>
    {select("from")}
    <button className={s.swap} type="button" aria-label="Swap currencies" onClick={()=>onChange({...value,from:value.to,to:value.from})}><ArrowRightLeft size={15}/></button>
    {select("to")}
  </div>;
}
