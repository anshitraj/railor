"use client";

import { useState } from "react";
import { ArrowUpRight, ChevronLeft, ChevronRight, RotateCw } from "lucide-react";
import type { PriceRow } from "@railor/core";
import { RailorLogo } from "../brand";
import { ProviderLogo } from "../app/provider-logo";
import { RoutePicker } from "./route-picker";
import { useQuotes } from "./quotes";
import { validRoute, type Route } from "../../lib/fx-insights";
import { designs, type WidgetConfig } from "../../lib/comparison-widget";
import s from "./fx.module.css";
import w from "./widget.module.css";

function amount(n: number) {
  return n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

function provider(row: PriceRow) {
  const observed = Date.parse(row.observedAt);
  return <span className={w.provider}>
    <ProviderLogo slug={row.providerSlug} name={row.providerName} src={row.logoUrl} size={30}/>
    <span>{row.providerName.split(" · ")[0]}
      <small>{row.basis === "market_estimate" ? "Market estimate" : row.basis === "published" ? "Published fees" : "Public quote"}
        {Number.isFinite(observed) && <time dateTime={row.observedAt} title={row.observedAt}> · {new Date(observed).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" })}</time>}
      </small>
    </span>
  </span>;
}

function fee(row: PriceRow) {
  return row.feeAmount != null && row.feeCurrency ? amount(row.feeAmount) + " " + row.feeCurrency : "—";
}

function rate(row: PriceRow) {
  return row.rate == null ? "—" : row.rate.toLocaleString("en-US", { maximumSignificantDigits: 6 });
}

export function Payouts({ config, rows }: { config: WidgetConfig; rows: PriceRow[] }) {
  const [index, setIndex] = useState(0);
  const position = index % rows.length;
  const row = rows[position];
  if (!row) return null;
  if (config.layout === "spotlight") return <section className={w.hero}>
    <div className={s.between}>
      {provider(row)}
      {rows.length > 1 && <div className={w.pager}>
        <button type="button" aria-label="Previous provider" onClick={() => setIndex((position + rows.length - 1) % rows.length)}><ChevronLeft size={16}/></button>
        <span>{position+1}/{rows.length}</span>
        <button type="button" aria-label="Next provider" onClick={() => setIndex((position+1) % rows.length)}><ChevronRight size={16}/></button>
      </div>}
    </div>
    <small>Recipient gets</small>
    <strong>{amount(row.recipientAmount!)} <span>{config.to}</span></strong>
    <div className={w.facts}><span>Fee <b>{fee(row)}</b></span><span>Rate <b>{rate(row)}</b></span></div>
  </section>;

  if (config.layout === "breakdown") return <div className={w.table}>
    <div className={w.head}><span>Provider</span><span>Fee</span><span>Rate</span><span>Gets · {config.to}</span></div>
    {rows.map(r => <div className={w.detail} key={r.providerSlug}>
      {provider(r)}
      <span><small>Fee </small>{fee(r)}</span><span><small>Rate </small>{rate(r)}</span>
      <b>{amount(r.recipientAmount!)} <small>{config.to}</small></b>
    </div>)}
  </div>;
  return <div className={w.list}>
    {rows.map(r => <div key={r.providerSlug}>
      {provider(r)}<b>{amount(r.recipientAmount!)} <span>{config.to}</span></b>
    </div>)}
  </div>;
}

function Results({ config }: { config: WidgetConfig }) {
  const { rows, error, result, params, refresh } = useQuotes(config, config.profile, true);
  return <>
    <div className={w.caption}>
      <span>{config.layout === "breakdown" ? "Fees & payouts" : "Estimated payout"}</span>
      <button type="button" aria-label="Refresh prices" onClick={refresh}><RotateCw size={14}/> Refresh</button>
    </div>
    <div aria-live="polite">
      {error || !result || !rows.length ? <div className={w.empty}>
        {error ? "Prices unavailable. Try refreshing." : !result ? "Checking provider prices…" : "No comparable prices for this transfer. Try a different amount or route."}
      </div> : <Payouts config={config} rows={rows}/>}
    </div>
    <a className={w.cta} href={"/prices?" + params + "&market=1"} target="_blank" rel="noopener noreferrer">
      Compare on Railor <ArrowUpRight size={16}/>
    </a>
    <small className={w.disclaimer}>Estimates only. Confirm fees and eligibility with the provider.</small>
  </>;
}

export function ComparisonWidget({ config, onChange }: { config: WidgetConfig; onChange?: (route: Route) => void }) {
  const [local, setLocal] = useState<Route>(config);
  const route = onChange ? config : local;
  const { from, to, amount } = route;
  return <div className={s.widget + " " + w.card} style={{ maxWidth: designs[config.layout].width }} data-theme={config.theme}>
    <div className={s.between}>
      <RailorLogo height={26} tone={config.theme === "light" ? "dark" : "light"}/>
      <span className={w.tag}>{config.profile === "business" ? "Business payments" : "Personal transfers"}</span>
    </div>
    <RoutePicker value={{ from, to, amount }} onChange={onChange ?? setLocal}/>
    {validRoute(route)
      ? <Results key={[config.profile, from, to, amount].join("-")} config={{ ...config, from, to, amount }}/>
      : <p role="alert" className={s.note}>Enter 1 to 10,000,000 with up to two decimals.</p>}
  </div>;
}
