"use client";

import { useState } from "react";
import { currencies, validRoute, type Route } from "../../../lib/fx-insights";
import { moneyScale } from "../../../lib/transfer-check";
import { ProviderLogo } from "../../app/provider-logo";
import { useQuotes } from "../../fx/quotes";
import { RoutePicker } from "../../fx/route-picker";
import fx from "../../fx/fx.module.css";
import s from "./tools.module.css";

function money(amount: number, currency: string) {
  return new Intl.NumberFormat("en-US", { style: "currency", currency }).format(amount);
}

export function PaymentAuditPreview() {
  const [unit, setUnit] = useState("USD");
  const [expected, setExpected] = useState("1000");
  const [received, setReceived] = useState("985");
  const scale = moneyScale(unit);
  const valid = [expected, received].every(value =>
    /^\d{1,10}(\.\d{1,4})?$/.test(value) && (value.split(".")[1] ?? "").replace(/0+$/, "").length <= Math.log10(scale));
  const difference = Math.round(Number(received) * scale) - Math.round(Number(expected) * scale);
  return <div className={s.panel}>
    <h2>Payment received</h2>
    <label>Currency
      <select value={unit} onChange={event => setUnit(event.target.value)}>
        {currencies.map(code => <option key={code}>{code}</option>)}
      </select>
    </label>
    <label>Expected payout<input inputMode="decimal" value={expected} onChange={event => setExpected(event.target.value)} /></label>
    <label>Amount credited<input inputMode="decimal" value={received} onChange={event => setReceived(event.target.value)} /></label>
    <div className={s.result} role="status">
      {!valid || Number(expected) <= 0 ? <p>Enter a positive expected amount and a credit of zero or more. Check decimal places for {unit}.</p> : <>
        <span>{difference < 0 ? "Shortfall" : difference > 0 ? "Overpayment" : "Amounts match"}</span>
        <output>{money(Math.abs(difference) / scale, unit)}</output>
      </>}
    </div>
  </div>;
}

export function TargetRatePreview({ route }: { route: Route }) {
  const [target, setTarget] = useState("");
  const rate = Number(target);
  return <div className={s.target}>
    <label>Target rate · {route.to} per 1 {route.from}
      <input inputMode="decimal" placeholder="Enter a rate" value={target} onChange={event => setTarget(event.target.value)} />
    </label>
    <div role="status">{!target ? "Choose a pair on the chart to try a target." :
      validRoute(route) && /^\d{0,9}(\.\d{1,10})?$/.test(target) && rate > 0
        ? money(route.amount * rate, route.to) + " at your target rate" : "Check your rate and amount."}</div>
  </div>;
}

export function PayrollPreview({ route, change }: { route: Route; change: (route: Route) => void }) {
  const [people, setPeople] = useState("5");
  const count = Number(people);
  const { rows, result, refresh, error } = useQuotes(route, "business", true);
  const valid = validRoute(route) && Number.isInteger(count) && count >= 1 && count <= 10000;
  const scale = moneyScale(route.to);
  return <div className={fx.widget + " " + s.payroll}>
    <h2>Equal payments</h2>
    <label>People on this route
      <input type="number" min={1} max={10000} value={people} onChange={event => setPeople(event.target.value)}/>
    </label>
    <RoutePicker value={route} onChange={change} />
    <div className={s.result} role="status">
      {valid ? <><span>Total sent for {count} {count === 1 ? "payment" : "payments"}</span>
        <output>{money(Math.round(route.amount * 100) * count / 100, route.from)}</output>
      </> : <p>Enter 1–10,000 people and a valid amount per person.</p>}
    </div>
    {valid && <>
      <strong>Estimated total received</strong>
      {error ? <button onClick={refresh} type="button">Prices unavailable. Try again</button>
        : !result ? <p role="status">Checking payouts…</p>
        : !rows.length ? <p>No comparable payout. Try another amount or route.</p>
        : rows.map(row => <div key={row.providerSlug} className={s.offer}>
          <ProviderLogo name={row.providerName} slug={row.providerSlug} size={24}/>
          <span>{row.providerName}</span>
          <strong>{money(Math.round(row.recipientAmount! * scale) * count / scale, route.to)}</strong>
        </div>)}
      <small>Each payment uses the same public estimate. Actual fees, rates and eligibility may vary.</small>
    </>}
  </div>;
}
