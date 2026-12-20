"use client";
import { useState } from "react";
import { compareCheckout } from "../../lib/quote-crosscheck";
import type { Observation, WindowRecord } from "../../lib/intraday";
import { stampUtc } from "../../lib/quote-evidence";
import { ticketLabel } from "./competitor-briefing";
import c from "./portfolio.module.css";
import s from "./fx.module.css";

const difference=(n:number)=>n.toLocaleString("en-US",{signDisplay:"exceptZero",maximumFractionDigits:10});
export function QuoteCrosscheck({q,record}:{q:Observation;record:WindowRecord}) {
  const [result,setResult]=useState<ReturnType<typeof compareCheckout>>();
  const {ticket}=record.payload;
  return <details className={c.method+" ph-no-capture"} data-sentry-block>
    <summary>Check against a provider checkout</summary>
    <form autoComplete="off" className={c.form} onChange={()=>setResult(undefined)} onSubmit={event=>{
      event.preventDefault();
      const form=new FormData(event.currentTarget);
      const read=(key:string)=>String(form.get(key)??"").trim();
      setResult(compareCheckout(record,q,{fee:read("fee"),payout:read("payout"),rate:read("rate"),
        when:read("when"),terms:form.has("terms")}));
    }}>
      <p>{q.name} · {ticketLabel(ticket)} · {q.payIn} → {q.payOut} · {stampUtc(q.observedAt)}</p>
      <div className={c.fields}>
        <label>Checkout time · UTC<input name="when" type="datetime-local" step="1" required/></label>
        <label>Fee · {q.feeCurrency}<input name="fee" inputMode="decimal" required/></label>
        <label>Rate · {ticket.to}/{ticket.from}<input name="rate" inputMode="decimal" required/></label>
        <label>Payout · {ticket.to}<input name="payout" inputMode="decimal" required/></label>
      </div>
      <label><input type="checkbox" name="terms" required/> Same product, total spend, countries, methods, customer type and offer.</label>
      <div className={s.row}><button className={s.chip} type="submit">Compare figures</button>
        <small>Local check only. No change to saved prices or verification status.</small></div>
      {result&&<div role="status">{"error" in result?result.error:result.matched?"Figures agree within half a minor currency unit.":<>
        Checkout minus saved quote · Fee {difference(result.feeGap)} {q.feeCurrency} · Rate {difference(result.rateGap)} · Payout {difference(result.payoutGap)} {ticket.to}
      </>}</div>}
    </form>
  </details>;
}
