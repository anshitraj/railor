"use client";

import { useEffect, useState } from "react";
import { ChevronDown } from "lucide-react";
import { boardTime, businessEstimates, type BankBoard, type EstimateRequest } from "../../lib/business-estimates";
import { nextPriceExpiry } from "../../lib/price-view";
import { formatCurrencyMoney } from "../../lib/format-provider-facts";
import s from "./business-estimates.module.css";

export function BusinessEstimates({ request, board }: { request: EstimateRequest; board?: BankBoard }) {
  const [, refresh] = useState(0);
  const now = Date.now();
  const { input, result } = request;
  const expiry = nextPriceExpiry(result, now);
  const boardExpiry = board && boardTime(board) + 86_400_000;
  const next = boardExpiry && boardExpiry > now ? Math.min(expiry, boardExpiry) : expiry;
  useEffect(() => {
    if (!Number.isFinite(next)) return;
    const timer = window.setTimeout(() => refresh(n => n + 1), Math.max(1, next - Date.now() + 1));
    return () => window.clearTimeout(timer);
  }, [next]);
  const rows = businessEstimates(request, now, board);
  if (!rows.length) return null;
  const source = (n: number) => formatCurrencyMoney(n, input.from);
  const money = new Intl.NumberFormat("en-US", { style: "currency", currency: input.to, currencyDisplay: "code" });
  return <section className={s.panel} aria-label="Calculated business estimates">
    <h3>Estimated payouts</h3>
    <p>Based on a total debit of {source(Number(input.amount))}. Excludes any extra taxes, subscription costs and bank deductions. Estimates don’t affect rankings.</p>
    {rows.map(item => <details key={item.slug + item.plan} data-estimate={item.slug}>
      <summary>
        <span>{item.name} <small>{item.plan} · {item.rateLabel.startsWith("Benchmark") ? "Market rate" : "Provider rate"}</small></span>
        <b>{money.format(item.value)}</b><ChevronDown size={15} aria-hidden />
      </summary>
      <div className={s.detail}>
        <div>{item.rateLabel} · <time dateTime={item.at}>{new Date(item.at).toISOString().slice(0, 16).replace("T", " ")} UTC</time></div>
        <div>{source(Number(input.amount))} − {source(item.charge)} = {source(item.principal)}</div>
        <div>{source(item.principal)} × {item.rate.toLocaleString("en-US", { maximumSignificantDigits: 10 })} ≈ {money.format(item.value)}</div>
        <p>{item.note}</p>
        <a href={item.feesUrl} target="_blank" rel="noreferrer">{item.name} pricing ↗</a>
        {item.routeUrl && <a href={item.routeUrl} target="_blank" rel="noreferrer">Payment terms ↗</a>}
      </div>
    </details>)}
  </section>;
}
