"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { ArrowUpRight, Bell, Loader2, RefreshCw, X } from "lucide-react";
import type { InvoiceDraft, PriceCheckResult } from "@railor/core";
import { CURRENCY_HOME_COUNTRY } from "../../lib/price-destination";
import { checkTransfer, moneyScale } from "../../lib/transfer-check";
import { goHref } from "../../lib/provider-go";
import { savePricePair } from "../../app/app/prices/actions";
import { ProviderLogo } from "./provider-logo";
import s from "./transfer-check.module.css";

type Option = {value:string;label:string};
type Props = {
  proposal: Record<string,unknown>; countries:Option[]; currencies:Option[];
} & (
  | { preview: true; invoice?: never; method?: never; review?: never; close?: never; disabled?: false }
  | { preview?: false; invoice: InvoiceDraft; method: string; review: () => void; close: () => void; disabled: boolean }
);

function validAmount(text:string, code:string) {
  if (!/^[A-Z]{3}$/.test(code) || !/^\d{1,8}(\.\d{1,4})?$/.test(text) || Number(text)<=0) return false;
  return (text.split(".")[1] ?? "").replace(/0+$/,"").length <= Math.log10(moneyScale(code));
}

export function TransferCheck({proposal,countries,currencies,invoice,method,review,close,disabled = false,preview = false}:Props) {
  const panel = useRef<HTMLElement>(null);
  const isInvoice = !!invoice && proposal.documentType !== "quote";
  const [from,setFrom] = useState(String(proposal.currency ?? ""));
  const [to,setTo] = useState(String(proposal.recipientCurrency ?? ""));
  const [total,setTotal] = useState(String(proposal.amount ?? ""));
  const [net,setNet] = useState(String(proposal.recipientAmount ?? ""));
  const [name,setName] = useState(String(proposal.providerName ?? ""));
  const [profile,setProfile] = useState("personal");
  const [origin,setOrigin] = useState(String(proposal.clientCountry ?? CURRENCY_HOME_COUNTRY[from] ?? ""));
  const [destination,setDestination] = useState(String(proposal.destinationCountry ?? CURRENCY_HOME_COUNTRY[to] ?? ""));
  const source = isInvoice ? invoice.currency : from;
  const target = isInvoice ? invoice.settlementCurrency : to;
  const amount = isInvoice ? invoice.amount : total;
  const country = isInvoice ? invoice.accountCountry : origin;
  const dest = isInvoice ? invoice.accountCountry : destination;
  const usePayout = !!net && !isInvoice;
  const valid = validAmount(amount,source) && Number(amount)>=1 && Number(amount)<=10000000 &&
    source!==target && /^[A-Z]{3}$/.test(target) && !!country && !!dest &&
    (!usePayout || validAmount(net,target));
  const query = new URLSearchParams({from:source,to:target,amount,country,destinationCountry:dest,market:"0",
    ...(isInvoice ? {profile:invoice.profile,purpose:invoice.purpose,direction:"receive",paymentMethod:method}
      : {profile,purpose:profile==="personal"?"personal":"services",direction:"send"})}).toString();
  useEffect(()=>{
    if (!preview && panel.current && panel.current.getBoundingClientRect().top>window.innerHeight*0.55)
      panel.current.scrollIntoView({block:"start"});
  },[preview]);
  const currency = (value:string,onChange:(v:string)=>void,label:string) =>
    <select value={value} aria-label={label} disabled={disabled} onChange={e=>onChange(e.target.value)}>
      <option value="">Unit</option>{currencies.map(c=><option key={c.value} value={c.value}>{c.value}</option>)}
    </select>;
  return <section ref={panel} className={s.check} aria-label="Transfer check">
    {!preview && <header><h2>{isInvoice?"Invoice payout":"Check my transfer"}</h2>
      <button type="button" disabled={disabled} aria-label="Close transfer check" onClick={close}><X size={17}/></button></header>}
    {isInvoice ? <div className={s.invoice}>
      <strong>{amount} {source} → {target}</strong>
      <button type="button" disabled={disabled} onClick={review}>Review & save invoice</button>
    </div> : <fieldset disabled={disabled} className={s.fields}>
      <label>Total you pay<span><input inputMode="decimal" aria-label="Total you pay" placeholder="Amount" value={total} onChange={e=>setTotal(e.target.value)}/>
        {currency(from,v=>{setFrom(v);setOrigin(CURRENCY_HOME_COUNTRY[v]??"")},"Send currency")}</span></label>
      <label>Recipient gets<span><input inputMode="decimal" aria-label="Recipient gets" placeholder="Payout" value={net} onChange={e=>setNet(e.target.value)}/>
        {currency(to,v=>{setTo(v);setDestination(CURRENCY_HOME_COUNTRY[v]??"");setNet("")},"Receive currency")}</span></label>
      <details className={s.more} open={!origin || !destination || undefined}>
        <summary>{name || "Your provider"} · {origin || "From"} → {destination || "To"} · {profile} · Edit</summary>
        <div className={s.fields}>
      <label>Current provider<input value={name} maxLength={80} placeholder="My bank" onChange={e=>setName(e.target.value)}/></label>
      <label>Transfer type<select value={profile} onChange={e=>setProfile(e.target.value)}>
        <option value="personal">Personal</option><option value="business">Business</option><option value="freelancer">Freelancer</option></select></label>
      <label>Sending from<select value={origin} onChange={e=>setOrigin(e.target.value)}><option value="">Country</option>{countries.map(c=><option key={c.value} value={c.value}>{c.label}</option>)}</select></label>
      <label>Receiving in<select value={destination} onChange={e=>setDestination(e.target.value)}><option value="">Country</option>{countries.map(c=><option key={c.value} value={c.value}>{c.label}</option>)}</select></label>
        </div>
      </details>
    </fieldset>}
    {!isInvoice && <small>Check the countries and include fees in your total.</small>}
    {valid ? <Payouts key={query} query={query} currency={target} baseline={usePayout ? Number(net) : null}
      name={name} disabled={disabled} invoice={isInvoice} preview={preview}/> :
      <p role="status">{isInvoice ? "Review the invoice amount and receiving setup to compare two currencies." :
        "Enter the total including fees (1 to 10,000,000), two different currencies and both countries. Check decimal places."}</p>}
    {isInvoice && <small>Save the invoice and choose a route to compare the quote with your bank receipt later.</small>}
  </section>;
}

function Payouts({query,currency,baseline,name,disabled,invoice,preview}:{
  query:string;currency:string;baseline:number|null;name:string;disabled:boolean;invoice:boolean;preview:boolean
}) {
  const [result,setResult] = useState<PriceCheckResult|null>(null);
  const [error,setError] = useState("");
  const [retry,setRetry] = useState(0);
  const [now,setNow] = useState(0);
  const [save,setSave] = useState("");
  const [saved,setSaved] = useState(false);
  useEffect(()=>{
    const controller = new AbortController();
    const timer = setTimeout(async()=>{
      try {
        const res = await fetch("/api/prices?"+query+"&view=quick",{signal:controller.signal,cache:"no-store"});
        const data = await res.json();
        if (controller.signal.aborted) return;
        if (!res.ok) { setError(data.error || "No prices available.");return; }
        setNow(Date.now());setResult(data);
      } catch { if(!controller.signal.aborted) setError("Couldn’t load prices. Try again."); }
    },450);
    const tick = setInterval(()=>setNow(Date.now()),15000);
    return ()=>{controller.abort();clearTimeout(timer);clearInterval(tick)};
  },[query,retry]);
  const refresh = <button type="button" disabled={disabled} onClick={()=>{setResult(null);setError("");setRetry(n=>n+1)}}><RefreshCw size={14}/>Refresh</button>;
  if(error) return <div role="alert">{error} {refresh}</div>;
  if(!result) return <p role="status"><Loader2 size={15} className="animate-spin"/> Checking payouts…</p>;
  const {rows,best,gain,annual,reference,scale} = checkTransfer(result,now,name,baseline);
  const formatter = new Intl.NumberFormat("en-US",{style:"currency",currency});
  const money = (units:number)=>formatter.format(units/scale);
  const {sourceCurrency:from,destinationCurrency:to,amount,context,destinationCountry} = result.input;
  const provider = best?.row ?? rows[0]?.row;
  const href = provider && goHref(provider.providerSlug,{from,to,amount});
  async function monitor() {
    if(!provider)return;
    setSave("Saving…");
    try {
      const response = await savePricePair({from,to,amount,context,destinationCountry,profile:context?.profile,provider:{slug:provider.providerSlug,name:provider.providerName}});
      if (response.ok) {setSaved(true);setSave("")} else setSave(response.error);
    } catch {setSave("Couldn’t save the transfer. Try again.")}
  }
  return <div className={s.result}>
    <div role="status" className={s.summary}>
      <strong>{gain ? "Up to "+money(gain)+" more could arrive" :
        !rows.length ? "No comparable payout found" : !reference ? "Estimated payouts" :
        !best ? "Check eligibility before switching" : "No higher comparable payout found"}</strong>
      {gain>0 ? <small>That’s {money(annual)} a year if you repeat this monthly and the gap stays the same.</small> :
        !reference && !invoice ? <small>Enter the recipient amount from your quote to see the difference.</small> : null}
    </div>
    {(reference!==null || rows.length>0) && <table><thead><tr><th>Provider</th><th>Recipient · {currency}</th>{reference!==null&&<th>Difference</th>}</tr></thead>
      <tbody>
        {reference!==null&&<tr><td>{name.trim()||"Current provider"}<small>Your quote</small></td><td>{money(reference)}</td><td>—</td></tr>}
        {rows.map(({row,units,delta,conditional})=><tr key={row.providerSlug} data-best={gain>0&&row===best?.row}>
          <td><div><ProviderLogo slug={row.providerSlug} name={row.providerName} size={22}/><span>{row.providerName.split(" · ")[0]}
            <small>{conditional?"Check eligibility":row.basis==="published"?"Published fees":row.basis==="exact"?"Account quote":"Public quote"}</small></span></div></td>
          <td>{money(units)}</td>
          {delta!==null&&<td>{<>{delta>0?"+":""}{money(delta)}{conditional && <small>If eligible</small>}</>}</td>}
        </tr>)}
      </tbody></table>}
    <small>Estimates for {amount.toLocaleString("en-US")} {from} → {to}. Confirm payment method, fees and eligibility at checkout.</small>
    <div className={s.actions}>
      {href && (gain>0 || !reference || !best) && <a href={href} rel="noopener noreferrer" target="_blank">Go to {provider!.providerName.split(" · ")[0]} <ArrowUpRight size={14}/></a>}
      {provider && preview && <Link href={"/login?next=" + encodeURIComponent("/app/prices?" + query)}><Bell size={14}/>Sign in to monitor</Link>}
      {provider && !preview && (saved ? <Link href="/app/saved">Saved · Set an alert →</Link> :
        <button type="button" disabled={disabled||save==="Saving…"} onClick={monitor}><Bell size={14}/>Monitor this transfer</button>)}
      <Link href={(preview ? "/prices?" : "/app/prices?")+query}>Full comparison</Link>{refresh}
    </div>
    {save && <small role="status">{save}</small>}
  </div>;
}
