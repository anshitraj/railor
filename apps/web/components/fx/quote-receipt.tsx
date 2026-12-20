"use client";

import { createContext,useContext } from "react";
import { ArrowUpRight, FileText, Info } from "lucide-react";
import { planned,type Ticket } from "../../lib/collection-plan";
import { fmt } from "../../lib/fx-insights";
import type { Snapshot } from "../../lib/market-benchmark";
import type { ProviderHistory } from "../../lib/provider-history";
import { netCheck, priceFlag, sourcePage, stampUtc } from "../../lib/quote-evidence";
import { amountLabel } from "./plot";
import m from "./market.module.css";
import s from "./fx.module.css";

export const OpenChecks=createContext<((t:Ticket)=>void)|null>(null);

type Row=Snapshot["rows"][number];

export function DailyReceipt({row,history}:{row:Row;history:ProviderHistory}) {
  const open=useContext(OpenChecks);
  const {from,to,amount,profile}=history;
  const active=profile==="business" || profile==="personal" ? planned({from,to,amount,profile})?.ticket : undefined;
  const customer=profile==="business"?"Business":profile==="personal"?"Consumer":"Freelancer";
  const flag=priceFlag(row.bps);
  return <section aria-label="Daily price evidence" className={m.provenance}>
    <div className={s.between}>
      <strong><FileText size={15}/> {row.basis==="published"?"Published fees":"Public quote"} · {customer}</strong>
      <span>{fmt(amount)} {from} → {to}</span>
    </div>
    {flag && <div className={m.flag}><Info size={15}/>{flag} · {row.bps===null?
      "The cost comparison needs a reference rate.":row.bps<0?
      "Confirm offer eligibility and pricing time before matching this payout.":
      "Confirm the quoted fees and rate before matching this payout."}</div>}
    <ul className={m.receipts} aria-label="Quote evidence">
      {(row.previous?[row,row.previous]:[row]).map(q=>{
        const link=sourcePage(q.url);
        const day=history.days.find(d=>d.date===q.date);
        const snapshot=day?.quotes.find(p=>
          p.providerSlug.toLowerCase().replace(/^market:/,"")===q.slug.toLowerCase().replace(/^market:/,"") &&
          p.basis===q.basis && p.recipientAmount===q.payout && p.savedAt===q.savedAt);
        const onFile=snapshot?.midMarketRate;
        const check=netCheck(history,q);
        return <li key={q.date}>
          <div><b>{amountLabel(q.payout)} {to}</b>
            <small>{q.savedAt?"Saved "+stampUtc(q.savedAt):q.date+" UTC · Time unknown"}</small>
          </div>
          <div>Fee {q.fee==null?"unknown":fmt(q.fee)+" "+(q.feeCurrency??"")}
            <small>{!check?"Calculation unavailable":check.reconciles?"Fee and FX reconcile":"Check deductions"}</small>
          </div>
          <div>Rate {q.rate??"unknown"}
            <small>Daily reference {day?.midMarketRate??"unavailable"}</small>
            {onFile!=null && onFile>0 && onFile!==day?.midMarketRate &&
              <small>At check {onFile} · {((1-q.payout/(amount*onFile))*100).toFixed(2)}% cost</small>}
          </div>
          <div>{link?<a href={link.href} target="_blank" rel="noreferrer"
            aria-label={row.name+" "+(link.homepage?"homepage":"source page")+" for "+q.date}>
            {link.homepage?"Homepage":"Source page"} <ArrowUpRight size={13}/></a>:<span>No source link</span>}
            {link && <small>{link.host}</small>}
          </div>
        </li>;
      })}
    </ul>
    <div className={s.between}>
      <small>Daily records omit methods, offer conditions, eligibility and expiry.</small>
      {open && active && <button type="button" className={s.textLink} onClick={()=>open(active)}>
        Check intraday terms for this route →
      </button>}
    </div>
  </section>;
}
