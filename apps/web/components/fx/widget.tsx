"use client";

import { useId, useState } from "react";
import { ArrowUpRight, ArrowDownUp, ArrowLeftRight, RotateCw } from "lucide-react";
import type { PriceRow } from "@railor/core";
import { RailorLogo } from "../brand";
import { ProviderLogo } from "../app/provider-logo";
import { AmountInput, QuoteAmount } from "../price/animated-amount";
import { presetsForCurrency } from "../../lib/price-destination";
import { formatProviderFee } from "../../lib/fee-level";
import { CurrencySelect, RoutePicker, type RouteControls } from "./route-picker";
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
      <small>{source(row)}
        {Number.isFinite(observed) && <time dateTime={row.observedAt} title={row.observedAt}> · {new Date(observed).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" })}</time>}
      </small>
    </span>
  </span>;
}

function source(row: PriceRow) {
  return row.basis === "market_estimate" ? "Market estimate" : row.basis === "published" ? "Published fees" : "Public quote";
}

function rate(n: number) {
  return n.toLocaleString("en-US", { maximumSignificantDigits: 6 });
}

function Calculator({ value, onChange, row, mid, message, refresh }: RouteControls & {
  row?: PriceRow; mid?: number; message: string; refresh: () => void;
}) {
  const id = useId();
  const [inverted, setInverted] = useState(false);
  const [draft, setDraft] = useState<string | null>(null);
  const { from, to, amount: sent } = value;
  const text = draft !== null && Number(draft) === sent ? draft : sent ? String(sent) : "";
  const presets = presetsForCurrency(from).filter(p => p.value <= 10_000_000);
  const fx = row?.rate;
  const received = row?.recipientAmount;
  const payout = received != null ? amount(received) : "";
  return <>
    <div className={w.calculator}>
      <div className={w.box}>
        <div className={w.line}>
          <label htmlFor={id}>You send</label>
          <div className={w.presets}>
            {presets.map(p => <button type="button" key={p.value} aria-pressed={sent === p.value}
              onClick={() => { setDraft(null); onChange({ ...value, amount: p.value }); }}>{p.label}</button>)}
          </div>
        </div>
        <div className={w.money} data-long={sent.toLocaleString("en-US").length > 10}>
          <AmountInput id={id} value={text} className={w.amount} onChange={e => {
            const raw = e.target.value.trim();
            const next = /^\d{1,3}(,\d{3})+(\.\d{0,2})?$/.test(raw) ? raw.replaceAll(",", "") : raw.replace(",", ".");
            if (!/^\d{0,8}(\.\d{0,2})?$/.test(next)) return;
            setDraft(next);
            onChange({ ...value, amount: Number(next) || 0 });
          }}/>
          <CurrencySelect side="from" value={value} onChange={onChange}/>
        </div>
        {mid != null && <small>≈ {amount(mid * sent)} {to} at the mid-market rate</small>}
      </div>
      <div className={w.junction}>
        <button type="button" aria-label="Swap currencies" onClick={() => onChange({ from: to, to: from, amount: sent })}>
          <ArrowDownUp size={16}/>
        </button>
      </div>
      <div className={w.box}>
        <div className={w.line}>
          <span>They receive</span>
          {row && <span className={w.via}>via <ProviderLogo slug={row.providerSlug} name={row.providerName} src={row.logoUrl} size={18}/>
            <b>{row.providerName.split(" · ")[0]}</b></span>}
        </div>
        <div className={w.money} data-long={payout.length > 10}>
          <output className={w.amount} aria-label="Estimated payout">
            {payout.length > 9 ? payout : <QuoteAmount key={from+to} identity={row?.providerSlug} value={received ?? null} placeholder="—"/>}
          </output>
          <CurrencySelect side="to" value={value} onChange={onChange}/>
        </div>
        <small role="status">{row ? <>Fee {formatProviderFee(row, from) ?? "unconfirmed"} · {source(row)}</> : message}</small>
      </div>
    </div>
    <div className={w.caption}>
      {fx != null && fx > 0 ? <button type="button" title="Flip the rate" onClick={() => setInverted(v => !v)}>
        {inverted ? `1 ${to} ≈ ${rate(1 / fx)} ${from}` : `1 ${from} ≈ ${rate(fx)} ${to}`} <ArrowLeftRight size={13}/>
      </button> : <span/>}
      {refreshButton(refresh)}
    </div>
  </>;
}

function refreshButton(refresh: () => void) {
  return <button type="button" aria-label="Refresh prices" onClick={refresh}><RotateCw size={14}/> Refresh</button>;
}

export function Payouts({ config, rows }: { config: WidgetConfig; rows: PriceRow[] }) {
  const [alternative, setAlternative] = useState("");
  const first = rows[0];
  if (!first) return null;
  if (config.layout === "compare") {
    const others = rows.slice(1);
    const other = others.find(r => r.providerSlug === alternative) ?? others[0];
    const next = others.find(r => r !== other);
    const pair = other ? [first, other] : [first];
    // Subtract the two displayed payouts so half-cent rounding matches the cards.
    const cents = (r: PriceRow) => Number(amount(r.recipientAmount!).replace(/[,.]/g, ""));
    const delta = other ? cents(first) - cents(other) : 0;
    const higher = delta > 0 ? first : other;
    return <>
      <div className={w.offers}>
        {pair.map(row => <div key={row.providerSlug} className={w.offer} data-higher={higher === row && delta !== 0}>
          {provider(row)}
          <strong>{amount(row.recipientAmount!)} <span>{config.to}</span></strong>
          <div className={w.costs}>
            <span>Fee <b>{formatProviderFee(row, config.from) ?? "Unconfirmed"}</b></span>
            <span>Rate <b>{row.rate ? rate(row.rate) : "—"}</b></span>
          </div>
        </div>)}
      </div>
      <div className={w.difference}>
        <span>{!other ? "Only one comparable offer for this transfer." : !delta ? "Both offers have the same estimated payout." :
          <><b>{amount(Math.abs(delta) / 100)} {config.to} more</b> with {higher?.providerName.split(" · ")[0]}</>}</span>
        {next && <button type="button" onClick={() => setAlternative(next.providerSlug)}>
          <ArrowLeftRight size={13}/> Compare with {next.providerName.split(" · ")[0]}
        </button>}
      </div>
    </>;
  }
  return <div className={w.list}>
    {rows.map(r => <div key={r.providerSlug}>
      {provider(r)}<b>{amount(r.recipientAmount!)} <span>{config.to}</span></b>
    </div>)}
  </div>;
}

export function ComparisonWidget({ config, onChange }: { config: WidgetConfig; onChange?: (route: Route) => void }) {
  const [local, setLocal] = useState<Route>(config);
  const { from, to, amount } = onChange ? config : local;
  const route = { from, to, amount };
  const controls = { value: route, onChange: onChange ?? setLocal };
  const { rows, error, result, params, refresh } = useQuotes(route, config.profile, true);
  const valid = validRoute(route);
  const message = !valid ? "Enter 1 to 10,000,000 with up to two decimals."
    : error ? "Prices unavailable. Try refreshing." : !result ? "Checking provider prices…"
    : !rows.length ? "No comparable prices. Try a different amount or route." : "";
  const calculator = config.layout === "calculator";
  return <div className={s.widget + " " + w.card} style={{ maxWidth: designs[config.layout].width }} data-theme={config.theme}>
    <div className={s.between}>
      <RailorLogo height={26} tone={config.theme === "light" ? "dark" : "light"}/>
      <span className={w.tag}>{config.profile === "business" ? "Business payments" : "Personal transfers"}</span>
    </div>
    {calculator ? <Calculator {...controls} row={rows[0]} mid={result?.reference?.rate} message={message} refresh={refresh}/> : <>
      <RoutePicker {...controls}/>
      <div className={w.caption}>
        <span>Estimated payout</span>
        {refreshButton(refresh)}
      </div>
      <div aria-live="polite">
        {message ? <div className={w.empty}>{message}</div> : <Payouts config={{ ...config, ...route }} rows={rows}/>}
      </div>
    </>}
    {valid && <>
      <a className={w.cta} data-calc={calculator} href={"/prices?" + params + "&market=1"} target="_blank" rel="noopener noreferrer">
        Compare on Railor <ArrowUpRight size={16}/>
      </a>
      <small className={w.disclaimer}>Estimates only. Confirm fees and eligibility with the provider.</small>
    </>}
  </div>;
}
