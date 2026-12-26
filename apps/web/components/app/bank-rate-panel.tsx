"use client";

import { ChevronDown } from "lucide-react";
import type { EstimateRequest } from "../../lib/business-estimates";
import { BusinessEstimates } from "./business-estimates";
import { useEffect, useState } from "react";
import { transendUnits } from "../../lib/transend";
import { ringgitSupported, type RinggitObservation } from "../../lib/ringgit";
import type { SheetBase } from "../../lib/public-rate-sheets";
import { ColombiaRatePanel } from "./colombia-rate-panel";
import { useBankSheets } from "../price/use-bank-wires";
import { bankExchangeRates, ttCurrencies } from "../../lib/bank-tt";
import { formatCurrencyRate } from "../../lib/format-provider-facts";
import s from "./bank-rate-panel.module.css";

type BankRates = (ReturnType<typeof bankExchangeRates>[number] & { limit?: string })[];
type BankPair = { base: SheetBase | "BDT"; currency: string; selling: boolean; compact?: boolean; estimate?: EstimateRequest };

export function BankRatePanel({ from, to, compact, business, estimate }: {
  from: string; to: string; compact?: boolean; business?: boolean; estimate?: EstimateRequest;
}) {
  // Incoming wires are already in the Prices list. Outgoing INR needs
  // the bank's independently published selling rate on either surface.
  const india = from === "INR" || (to === "INR" && !compact);
  const base = [from, to].find(code => code === "PHP" || code === "BDT" || code === "PKR" || code === "LKR" || code === "GHS" || code === "DOP");
  const emirates = business && from === "AED" && ["USD", "EUR", "GBP", "SAR", "INR"].includes(to);
  const myr = from === "MYR" ? to : to === "MYR" ? from : "";
  const ringgit = ringgitSupported(myr);
  const serviceWire = business && from === "INR" && (to === "USD" || to === "GBP");
  const estimates = business && estimate && !emirates && !serviceWire ? <BusinessEstimates request={estimate} /> : null;
  if ((from === "USD" && to === "COP") || (from === "COP" && to === "USD")) {
    return <>{estimates}<ColombiaRatePanel compact={compact} /></>;
  }
  const singapore = from === "SGD" && transendUnits.has(to);
  if (from === to || (!base && !india && !emirates && !ringgit && !singapore)) return estimates;
  const currency = base === from ? to : from;
  return <>
    {estimates}
    {singapore && <PublicBankRates key={"SGD-out-" + to} base="SGD" currency={to} selling compact={compact} />}
    {ringgit && <MalaysiaRates key={myr} currency={myr} compact={compact} />}
    {emirates && <PublicBankRates key={from + to} base="AED" currency={to} selling compact={compact} estimate={estimate} />}
    {india && <IndianBankRates from={from} to={to} compact={compact} estimate={serviceWire ? estimate : undefined} />}
    {base && <PublicBankRates key={from + to} base={base} currency={currency} selling={base === from} compact={compact} />}
  </>;
}

function MalaysiaRates({ currency, compact }: { currency: string; compact?: boolean }) {
  const [points, setPoints] = useState<RinggitObservation[]>([]);
  useEffect(() => {
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 8_000);
    async function load() {
      try {
        const response = await fetch("/api/prices/ringgit?currency=" + currency, { signal: controller.signal });
        if (!response.ok) return;
        const result = await response.json();
        if (!controller.signal.aborted && result.currency === currency && result.base === "MYR" &&
            result.indicative === true && Array.isArray(result.observations)) setPoints(result.observations);
      } catch { /* Optional context. Never suppress a provider if this feed is down. */ }
      finally { window.clearTimeout(timer); }
    }
    void load();
    return () => { controller.abort(); window.clearTimeout(timer); };
  }, [currency]);
  return <RinggitRateRows points={points} currency={currency} compact={compact} />;
}

export function RinggitRateRows({ points, currency, compact }: {
  points: RinggitObservation[]; currency: string; compact?: boolean;
}) {
  const date = points[0]?.date;
  if (!date) return null;
  return <details className={s.bankRates} data-compact={compact || undefined}>
    <summary>Ringgit market rates<ChevronDown size={16} aria-hidden /></summary>
    <p>MYR per 1 {currency} on <time dateTime={date}>{date}</time>. Rates exclude transfer fees. Times are in Malaysia.</p>
    <table className={s.ringgit} aria-label={"Ringgit per " + currency}>
      <thead><tr><th scope="col">Time</th><th scope="col">Buy</th><th scope="col">Sell</th></tr></thead>
      <tbody>{points.map(({ time, buying, selling }) => {
        const label = time.slice(0, 2) + ":" + time.slice(2);
        return <tr key={time}>
          <th scope="row"><a href={"https://data.gov.my/data-catalogue/exchangerates_daily_" + time} target="_blank"
            rel="noreferrer" aria-label={"Bank Negara Malaysia at " + label}>{label} ↗</a></th>
          <td>{buying}</td><td>{selling}</td>
        </tr>;
      })}</tbody>
    </table>
    {points.some(p => p.time === "1130") && <p>11:30 shows the best counter rates from selected banks.</p>}
    <small>Bank Negara Malaysia via data.gov.my · <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noreferrer">CC BY 4.0</a></small>
  </details>;
}

function IndianBankRates({ from, to, compact, estimate }: { from: string; to: string; compact?: boolean; estimate?: EstimateRequest }) {
  const selling = from === "INR";
  const currency = ttCurrencies.find(code => code === (selling ? to : from));
  const { banks, today, unavailable } = useBankSheets(currency);
  const rates = currency && banks && today && !unavailable ? bankExchangeRates(banks, today, selling ? "sell" : "buy") : [];
  // Reuse the current outward sheet. A failed read must not hide the
  // independent fee examples or reuse a rate for the previous currency.
  const indiaSheet: EstimateRequest["indiaSheet"] = selling && banks && (currency === "GBP" || currency === "USD")
    ? { currency, banks: banks.filter(b => rates.some(r => r.slug === b.slug)) } : undefined;
  return <>
    {estimate && <BusinessEstimates request={{ ...estimate, indiaSheet }} />}
    {currency && <BankRateRows base="INR" currency={currency} selling={selling} rates={rates} compact={compact} />}
  </>;
}

function PublicBankRates({ base, currency, selling, compact, estimate }: BankPair) {
  const side = selling ? "sell" : "buy";
  const [rates, setRates] = useState<BankRates>([]);
  useEffect(() => {
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 9_000);
    async function load() {
      try {
        const params = new URLSearchParams({ base, currency, side });
        const response = await fetch("/api/prices/bank-rates?" + params, { signal: controller.signal });
        if (!response.ok) return;
        const sheet = await response.json();
        if (!controller.signal.aborted && sheet.indicative === true && sheet.base === base &&
            sheet.currency === currency && sheet.side === side && Array.isArray(sheet.rates)) {
          setRates(sheet.rates);
        }
      } catch { /* The optional daily sheet never blocks a transfer price. */ }
      finally { window.clearTimeout(timer); }
    }
    void load();
    return () => { controller.abort(); window.clearTimeout(timer); };
  }, [base, currency, side]);
  return <>
    {estimate && base === "AED" && currency === "INR" && selling && <BusinessEstimates request={estimate}
      board={rates.find(bank => bank.slug === "ruya")} />}
    <BankRateRows base={base} currency={currency} selling={selling} rates={rates} compact={compact} />
  </>;
}

export function BankRateRows({ base, currency, selling, rates, compact }: {
  base: "BDT" | SheetBase; currency: string; selling: boolean; rates: BankRates; compact?: boolean;
}) {
  if (!rates.length || (base === "SGD" && !selling)) return null;
  return <details className={s.bankRates} key={base + currency + selling} data-compact={compact || undefined}>
    <summary>{base === "SGD" ? "Singapore transfer rates" : base === "GHS" ? "Ghana interbank rates" : base === "DOP" ? "Dominican transfer rates"
      : <>Bank exchange rates <span>{rates.length}</span></>}<ChevronDown size={16} aria-hidden /></summary>
    {base === "SGD" ? <p>Indicative transfer rate in {currency} per 1 SGD. Fees are separate.</p> :
    base === "GHS" ? <p>Interbank {selling ? "selling" : "buying"} rate in GHS per 1 {currency}. Your bank sets the final rate and fees.</p> :
    base === "DOP" ? <p>Opening {selling ? "selling" : "buying"} rates in DOP per 1 {currency} for transfers. Fees are separate.</p> :
    base === "AED" && selling ? <p>Indicative business exchange rates for 1 AED. Fees and final bank deposits depend on the transfer.</p> :
    <p>Banks {selling ? "sell" : "buy"} 1 {currency} at these indicative {base === "PHP" ? "exchange" : "wire"} rates. Transfer fees and taxes are separate.</p>}
    {rates.map(bank => <div key={bank.slug}>
      <strong>{bank.name}</strong>
      <b>{(base === "AED" || base === "SGD") && selling ? formatCurrencyRate(1 / bank.rate, currency) : formatCurrencyRate(bank.rate, base)}</b>
      <small><a href={bank.source.url} target="_blank" rel="noreferrer">{bank.source.label} ↗</a>
        {" · "}<time dateTime={bank.date}>{bank.date}</time>{bank.time && " · " + bank.time + (base === "LKR" ? " SLST" : base === "INR" ? " IST" : base === "AED" ? " GST" : base === "SGD" ? " SGT" : " PHT")}
        {bank.limit && " · " + bank.limit}</small>
    </div>)}
  </details>;
}
