"use client";

import { useEffect, useState } from "react";
import { ArrowUpRight, RotateCw } from "lucide-react";
import type { PriceCheckResult, PriceRow } from "@railor/core";
import { amountLabel } from "./plot";
import { priceParams, validRoute, type Route } from "../../lib/fx-insights";
import { compactQuotes, matchesConverter } from "../../lib/fx-quotes";
import { businessRateReferences } from "../../lib/comparison-options";
import { formatCurrencyRate } from "../../lib/format-provider-facts";
import { deliveryDuration } from "../../lib/delivery-window";
import { priceCollectedLabel } from "../../lib/price-display";
import { currentReference, nextPriceExpiry } from "../../lib/price-view";
import { formatProviderFee } from "../../lib/fee-level";
import { ProviderLogo } from "../app/provider-logo";
import s from "./fx.module.css";
import b from "./business-references.module.css";

export type InitialPublicQuote = { data: PriceCheckResult; now: number };
type ResponseFor = { params: string; data?: PriceCheckResult; error?: string; initial?: boolean };

export function useQuotes(route: Route, profile: "personal" | "business", widget: boolean, limit = 3, paused = false,
  initialPublicQuote?: InitialPublicQuote) {
  const [retry, setRetry] = useState<{ params: string; count: number }>();
  const params = priceParams(route, profile).toString();
  const cycle = retry?.params === params ? retry.count : 0;
  const enabled = !paused && (!widget || validRoute(route));
  const [responseFor, setResponseFor] = useState<ResponseFor | undefined>(() =>
    enabled && initialPublicQuote && matchesConverter(initialPublicQuote.data, route, profile)
      ? { params, data: initialPublicQuote.data, initial: true } : undefined);
  const [now, setNow] = useState(initialPublicQuote?.now ?? 0);
  // Both calculator inputs stay mounted while typing. Never show a previous pair's payout.
  const current = enabled && responseFor?.params === params ? responseFor : null;
  const result = current?.data ?? null;
  const error = current?.error ?? "";
  const useInitial = current?.initial === true && cycle === 0;
  useEffect(() => {
    if (!result) return;
    const timer = window.setTimeout(() => setNow(Date.now()), Math.min(30_000, nextPriceExpiry(result, now) - now));
    return () => window.clearTimeout(timer);
  }, [result, now]);
  useEffect(() => {
    // Match server markup for hydration, then apply elapsed time without a second price request.
    if (useInitial) {
      setNow(Date.now());
      return;
    }
    setResponseFor(undefined);
    if (!enabled) return;
    const controller = new AbortController();
    const deadline = window.setTimeout(() => {
      controller.abort();
      setResponseFor({ params, error: "Provider prices took too long. Refresh prices to try again." });
    }, 25_000);
    const timer = setTimeout(async () => {
      try {
        const response = await fetch("/api/prices?" + params + "&market=1&view=quick" + (cycle ? "&fresh=1" : ""), {
          signal: controller.signal, credentials: widget ? "omit" : "same-origin", cache: "no-store"
        });
        const data = await response.json();
        if (controller.signal.aborted) return;
        if (!response.ok) { setResponseFor({ params, error: data.error || "No prices returned." }); return; }
        if (!matchesConverter(data, route, profile)) {
          setResponseFor({ params, error: "No matching prices returned. Please refresh." });
          return;
        }
        setNow(Date.now());
        setResponseFor({ params, data });
      } catch {
        if (!controller.signal.aborted) setResponseFor({ params, error: "Couldn’t load prices. Please retry." });
      } finally {
        window.clearTimeout(deadline);
      }
    }, 400);
    return () => { controller.abort(); clearTimeout(timer); window.clearTimeout(deadline); };
  }, [params, cycle, widget, enabled, useInitial]);

  const publicResult = widget && result
    ? { ...result, rows: result.rows.filter(row => row.basis !== "exact") }
    : result;
  const { rows } = compactQuotes(publicResult, now, limit);
  const references = profile === "business" ? businessRateReferences(publicResult, route, now, limit) : [];
  const checked = result?.reference && !currentReference(result.reference, now) ? { ...result, reference: null } : result;
  return { params, rows, ...(references.length ? { references } : {}), result: checked, error,
    refresh: () => setRetry({ params, count: cycle + 1 }) };
}

/** Reference payouts never participate in rankings, price gaps or alert targets. */
export function BusinessReferences({ references, route, params, workspace = false }: {
  references: PriceRow[]; route: Route; params: string; workspace?: boolean;
}) {
  const base = (workspace ? "/app/prices?" : "/prices?") + params + "&market=1&provider=";
  const bankOnly = references.every(row => row.providerSlug === "wise");
  return <section aria-label={bankOnly ? "Public bank transfer references" : "Business exchange rates"} className={b.references}>
    <strong>{bankOnly ? "Public " + (references.length === 1 ? "reference" : "references") + " · Bank transfer" : "Indicative business rates"}</strong>
    {references.map(row => <a className={b.reference} key={row.providerSlug} href={base + encodeURIComponent(row.providerSlug)}>
      <span className={b.provider}>
        <ProviderLogo slug={row.providerSlug} name={row.providerName} src={row.logoUrl} size={24} localOnly={!row.logoUrl}/>
        {row.providerName.split(" · ")[0]} <ArrowUpRight size={14} aria-hidden/>
      </span>
      <b>{bankOnly ? amountLabel(row.recipientAmount!) + " " + route.to
        : "1 " + route.from + " = " + formatCurrencyRate(row.rate!, route.to)}</b>
      <small>{bankOnly ? <>Fee {formatProviderFee(row, route.from)} included</>
        : <>{row.feeAmount == null ? row.feeBreakdown || "Fees unconfirmed" : "Known fee " + formatProviderFee(row, route.from)}
          {deliveryDuration(row.delivery) && " · " + deliveryDuration(row.delivery)}</>}
        {" · "}<time dateTime={row.observedAt}>{priceCollectedLabel(row)}</time></small>
    </a>)}
    <small>Business eligibility is unconfirmed. These estimates are excluded from rankings and alerts.</small>
  </section>;
}

export function Quotes({ route, prices }: { route: Route; prices: ReturnType<typeof useQuotes> }) {
  const { params, rows, references, result, error, refresh } = prices;

  return <div className={s.quotes}>
    <div className={s.between}><strong>Latest payouts · {route.to}</strong>
      <button type="button" className={s.icon} onClick={refresh} aria-label="Refresh prices"><RotateCw size={14}/></button>
    </div>
    <div aria-live="polite">
      {error ? <p className={s.note}>{error}</p> : !result ? <p className={s.note}>Checking provider prices…</p> :
        !rows.length && !references?.length ? <p className={s.note}>No current payout to compare. Historical quotes may still be available.</p> :
        rows.map(row => <div key={row.providerSlug} className={s.quote}>
          <ProviderLogo slug={row.providerSlug} name={row.providerName} src={row.logoUrl} size={27} localOnly={!row.logoUrl}/>
          <span>{row.providerName.split(" · ")[0]}<small>{row.basis === "market_estimate" ? "Market estimate" :
            row.basis === "published" ? "Published fees" : row.basis === "exact" ? "Account quote" : "Public quote"}
            {row.observedAt && " · " + row.observedAt.slice(0,10)}</small></span>
          <b>{amountLabel(row.recipientAmount!)}<small>{route.to}</small></b>
        </div>)}
      {!!references?.length && <BusinessReferences references={references} route={route} params={params} workspace/>}
    </div>
    {rows.some(r => r.partial || r.profileAssessment?.priceApplicable === false) &&
      <small>Eligibility unconfirmed. Alerts require a complete, applicable price.</small>}
    <a className={s.primary} href={"/app/prices?" + params + "&market=1"} rel="noopener noreferrer">
      See full comparison <ArrowUpRight size={16}/>
    </a>
  </div>;
}
