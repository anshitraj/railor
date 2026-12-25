"use client";

import { ChevronDown } from "lucide-react";
import { useEffect, useState } from "react";
import type { SheetBase } from "../../lib/public-rate-sheets";
import { useBankSheets } from "../price/use-bank-wires";
import { bankExchangeRates, ttCurrencies } from "../../lib/bank-tt";
import { formatCurrencyRate } from "../../lib/format-provider-facts";
import s from "./bank-rate-panel.module.css";

type BankRates = (ReturnType<typeof bankExchangeRates>[number] & { limit?: string })[];
type BankPair = { base: SheetBase | "BDT"; currency: string; selling: boolean; compact?: boolean };

export function BankRatePanel({ from, to, compact, business }: { from: string; to: string; compact?: boolean; business?: boolean }) {
  // Incoming wires are already in the Prices list. Outgoing INR needs
  // the bank's independently published selling rate on either surface.
  const india = from === "INR" || (to === "INR" && !compact);
  const base = [from, to].find(code => code === "PHP" || code === "BDT" || code === "PKR" || code === "LKR");
  const emirates = business && from === "AED" && ["USD", "EUR", "GBP", "SAR", "INR"].includes(to);
  if (from === to || (!base && !india && !emirates)) return null;
  const currency = base === from ? to : from;
  return <>
    {emirates && <PublicBankRates key={from + to} base="AED" currency={to} selling compact={compact} />}
    {india && <IndianBankRates from={from} to={to} compact={compact} />}
    {base && <PublicBankRates key={from + to} base={base} currency={currency} selling={base === from} compact={compact} />}
  </>;
}

function IndianBankRates({ from, to, compact }: { from: string; to: string; compact?: boolean }) {
  const selling = from === "INR";
  const currency = ttCurrencies.find(code => code === (selling ? to : from));
  const { banks, today, unavailable } = useBankSheets(currency);
  if (!currency || !banks || !today || unavailable) return null;
  const rates = bankExchangeRates(banks, today, selling ? "sell" : "buy");
  return <BankRateRows base="INR" currency={currency} selling={selling} rates={rates} compact={compact} />;
}

function PublicBankRates({ base, currency, selling, compact }: BankPair) {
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
  return <BankRateRows base={base} currency={currency} selling={selling} rates={rates} compact={compact} />;
}

export function BankRateRows({ base, currency, selling, rates, compact }: {
  base: "BDT" | SheetBase; currency: string; selling: boolean; rates: BankRates; compact?: boolean;
}) {
  if (!rates.length) return null;
  return <details className={s.bankRates} key={base + currency + selling} data-compact={compact || undefined}>
    <summary>Bank exchange rates <span>{rates.length}</span><ChevronDown size={16} aria-hidden /></summary>
    {base === "AED" && selling ? <p>Indicative business exchange rates for 1 AED. Fees and final bank deposits depend on the transfer.</p> :
    <p>Banks {selling ? "sell" : "buy"} 1 {currency} at these indicative {base === "PHP" ? "exchange" : "wire"} rates. Transfer fees and taxes are separate.</p>}
    {rates.map(bank => <div key={bank.slug}>
      <strong>{bank.name}</strong>
      <b>{base === "AED" && selling ? formatCurrencyRate(1 / bank.rate, currency) : formatCurrencyRate(bank.rate, base)}</b>
      <small><a href={bank.source.url} target="_blank" rel="noreferrer">{bank.source.label} ↗</a>
        {" · "}<time dateTime={bank.date}>{bank.date}</time>{bank.time && " · " + bank.time + (base === "LKR" ? " SLST" : base === "INR" ? " IST" : base === "AED" ? " GST" : " PHT")}
        {bank.limit && " · " + bank.limit}</small>
    </div>)}
  </details>;
}
