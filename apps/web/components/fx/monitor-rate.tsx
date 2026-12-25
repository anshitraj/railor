import type { PriceCheckResult } from "@railor/core";
import type { Route } from "../../lib/fx-insights";
import { RATE_AGE_LIMIT } from "../../lib/price-display";
import type { ProviderHistory } from "../../lib/provider-history";
import m from "./monitor.module.css";

const validRate = (n: number | null): n is number => n !== null && Number.isFinite(n) && n > 0;

/** A dated reference can explain a chart during an outage. It is never a provider payout. */
export function monitorReference(reference: PriceCheckResult["reference"], history: ProviderHistory | undefined, now: number) {
  const at = reference && Date.parse(reference.observedAt);
  const checked = reference && validRate(reference.rate) && at != null && at <= now && reference.source?.trim()
    ? { rate: reference.rate, source: reference.source, stamp: reference.observedAt, historical: now - at >= RATE_AGE_LIMIT }
    : null;
  if (checked && !checked.historical) return checked;
  const day = history?.days.slice().reverse().find(d => validRate(d.midMarketRate) && Date.parse(d.date) <= now);
  if (day && validRate(day.midMarketRate) && (!checked || Date.parse(day.date) > Date.parse(checked.stamp))) {
    // A day's rate can come from the daily series or a saved quote. The response
    // does not identify the source per day, so don't assign it to a data vendor.
    return { rate: day.midMarketRate, source: "Payout history", stamp: day.date, historical: true };
  }
  return checked;
}

export function MonitorRate({ route, reference, history, pending, now }: {
  route: Route; reference: PriceCheckResult["reference"]; history?: ProviderHistory; pending: boolean; now: number;
}) {
  const point = monitorReference(reference, history, now);
  const rate = point?.rate.toLocaleString("en-US", point.rate < .01
    ? { maximumSignificantDigits: 6 } : { minimumFractionDigits: 4, maximumFractionDigits: 6 }) ?? "";
  return <div className={m.rate} aria-live="polite" aria-atomic="true">
    {point ? <>
      <div className={m.unit}>{point.historical ? "Historical reference" : /^Daily\b/i.test(point.source) ? "Daily reference" : "Mid-market reference"} · 1 {route.from} equals</div>
      <div className={m.value}><strong data-long={rate.length > 10}>{rate}</strong> {route.to}</div>
      <p>{point.source} · Before fees <time dateTime={point.stamp}>{new Date(point.stamp).toLocaleString("en-GB", {
        timeZone: "UTC", day: "numeric", month: "short", year: "numeric",
        ...(point.stamp.length > 10 && { hour: "2-digit", minute: "2-digit" }),
      })} UTC</time></p>
    </> : <>
      <div className={m.unit}>Business transfer</div>
      <div className={m.value}><strong>{route.from} → {route.to}</strong></div>
      <p>{pending ? "Checking the reference rate…" : "No reference rate available. Check individual provider payouts below."}</p>
    </>}
  </div>;
}
