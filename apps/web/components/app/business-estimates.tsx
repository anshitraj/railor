"use client";

import { useEffect, useState } from "react";
import { ChevronDown } from "lucide-react";
import { boardTime, businessCalculations, type BankBoard, type EstimateRequest } from "../../lib/business-estimates";
import { nextPriceExpiry } from "../../lib/price-view";
import { formatCurrencyMoney } from "../../lib/format-provider-facts";
import s from "./business-estimates.module.css";

export function BusinessEstimates({ request, board }: { request: EstimateRequest; board?: BankBoard }) {
  const [markup, setMarkup] = useState(1);
  const [, refresh] = useState(0);
  const now = Date.now();
  const { input, result } = request;
  const { estimates, scenarios } = businessCalculations(request, now, board, markup);
  const expiry = estimates.reduce((next, item) => {
    const at = Date.parse(item.expiresAt ?? "");
    return at > now ? Math.min(at, next) : next;
  }, nextPriceExpiry(result, now));
  const boardExpiry = board && boardTime(board) + 86_400_000;
  const next = boardExpiry && boardExpiry > now ? Math.min(expiry, boardExpiry) : expiry;
  useEffect(() => {
    if (!Number.isFinite(next)) return;
    const timer = window.setTimeout(() => refresh(n => n + 1), Math.max(1, next - Date.now() + 1));
    return () => window.clearTimeout(timer);
  }, [next]);
  if (!estimates.length && !scenarios.length) return null;
  const source = (n: number) => formatCurrencyMoney(n, input.from);
  const money = new Intl.NumberFormat("en-US", { style: "currency", currency: input.to, currencyDisplay: "code" });
  const rate = (n: number) => n.toLocaleString("en-US", { maximumSignificantDigits: 10 });
  const rows = (items: typeof estimates | typeof scenarios) => items.map(item => {
    const example = "benchmark" in item ? item.benchmark : null;
    const day = item.sourceDate;
    const basis = example ? markup + "% example" : day
      ? "FX " + new Date(day).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" })
      : item.rateLabel.startsWith("Benchmark") ? "Market rate" : "Provider rate";
    return <details key={item.slug + item.plan} data-estimate={example ? undefined : item.slug}
      data-scenario={example ? item.slug : undefined}>
      <summary>
        <span>{item.name} <small>{item.plan} · {basis}</small></span>
        <b>{money.format(item.value)}</b><ChevronDown size={15} aria-hidden />
      </summary>
      <div className={s.detail}>
        <div>{item.rateLabel} · <time dateTime={item.at}>{new Date(item.at).toISOString().slice(0, 16).replace("T", " ")} UTC</time></div>
        <div>{source(Number(input.amount))} − {source(item.charge)} = {source(item.principal)}</div>
        {example && <div>{rate(example)} × (1 − {markup}%) = {rate(item.rate)}</div>}
        <div>{source(item.principal)} × {rate(item.rate)} ≈ {money.format(item.value)}</div>
        <p>{item.note}</p>
        <a href={item.feesUrl} target="_blank" rel="noreferrer">{item.name} pricing ↗</a>
        {item.routeUrl && <a href={item.routeUrl} target="_blank" rel="noreferrer">{input.from === "INR" && day ? "Bank rate sheet" : "Payment terms"} ↗</a>}
      </div>
    </details>;
  });
  return <>
    {estimates.length > 0 && <section className={s.panel} aria-label="Calculated business estimates">
      <h3>Estimated payouts</h3>
      <p>Based on a total debit of {source(Number(input.amount))}. Excludes any extra taxes, subscription costs and bank deductions. Estimates don’t affect rankings.</p>
      {rows(estimates)}
    </section>}
    {scenarios.length > 0 && <section className={s.panel} aria-label="Business FX scenarios">
      <h3>FX cost examples</h3>
      <p>These examples use published fees and the market benchmark for {source(Number(input.amount))}. The provider’s FX markup is unknown. Extra taxes and bank charges are excluded.</p>
      <label className={s.control}>Assumed FX markup
        <select value={markup} onChange={e => setMarkup(Number(e.target.value))}>
          {[0, 0.25, 0.5, 1, 1.5, 2, 3, 4, 5].map(n => <option key={n} value={n}>{n}%</option>)}
        </select>
      </label>
      <div aria-live="polite">{rows(scenarios)}</div>
    </section>}
  </>;
}
