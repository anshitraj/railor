"use client";

import { useEffect, useState } from "react";
import { ArrowUpRight, RotateCw } from "lucide-react";
import type { PriceCheckResult } from "@railor/core";
import { amountLabel } from "./plot";
import { priceParams, validRoute, type Route } from "../../lib/fx-insights";
import { displayQuotes } from "../../lib/fx-quotes";
import { CURRENCY_HOME_COUNTRY } from "../../lib/price-destination";
import { ProviderLogo } from "../app/provider-logo";
import s from "./fx.module.css";

export function useQuotes(route: Route, profile: "personal" | "business", widget: boolean, limit = 3, paused = false) {
  const [cycle, setCycle] = useState(0);
  const [responseFor, setResponseFor] = useState<{ params: string; data?: PriceCheckResult; error?: string }>();
  const [now, setNow] = useState(0);
  const params = priceParams(route, profile).toString();
  const enabled = !paused && (!widget || validRoute(route));
  // Both calculator inputs stay mounted while typing. Never show a previous pair's payout.
  const current = responseFor?.params === params ? responseFor : null;
  const result = current?.data ?? null;
  const error = current?.error ?? "";
  useEffect(() => {
    setResponseFor(undefined);
    if (!enabled) return;
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const response = await fetch("/api/prices?" + params + "&market=1&view=quick", {
          signal: controller.signal, credentials: widget ? "omit" : "same-origin", cache: "no-store"
        });
        const data = await response.json();
        if (controller.signal.aborted) return;
        if (!response.ok) { setResponseFor({ params, error: data.error || "No prices returned." }); return; }
        setNow(Date.now());
        setResponseFor({ params, data });
      } catch {
        if (!controller.signal.aborted) setResponseFor({ params, error: "Couldn’t load prices. Please retry." });
      }
    }, 400);
    const clock = setInterval(() => setNow(Date.now()), 30000);
    return () => { controller.abort(); clearTimeout(timer); clearInterval(clock); };
  }, [params, cycle, widget, enabled]);

  const rows = displayQuotes(widget && result
    ? { ...result, rows: result.rows.filter(row => row.basis !== "exact") }
    : result, now, limit);
  return { params, rows, result, error, refresh: () => setCycle(c => c + 1) };
}

export function Quotes({ route }: { route: Route }) {
  const { params, rows, result, error, refresh } = useQuotes(route, "business", false);

  return <div className={s.quotes}>
    <div className={s.between}><strong>Latest estimates · {route.to}</strong>
      <small>{CURRENCY_HOME_COUNTRY[route.from]} → {CURRENCY_HOME_COUNTRY[route.to]}</small>
      <button type="button" className={s.icon} onClick={refresh} aria-label="Refresh prices"><RotateCw size={14}/></button>
    </div>
    <div aria-live="polite">
      {error ? <p className={s.note}>{error}</p> : !result ? <p className={s.note}>Checking provider prices…</p> :
        !rows.length ? <p className={s.note}>No comparable prices available. Open Railor for partial quotes and fee details.</p> :
        rows.map(row => <div key={row.providerSlug} className={s.quote}>
          <ProviderLogo slug={row.providerSlug} name={row.providerName} src={row.logoUrl} size={27}/>
          <span>{row.providerName.split(" · ")[0]}<small>{row.basis === "market_estimate" ? "Market estimate" :
            row.basis === "published" ? "Published fees" : row.basis === "exact" ? "Account quote" : "Public quote"}
            {row.observedAt && " · " + row.observedAt.slice(0,10)}</small></span>
          <b>{amountLabel(row.recipientAmount!)}</b>
        </div>)}
    </div>
    {rows.some(r => r.partial || r.profileAssessment?.priceApplicable === false) &&
      <small>Eligibility unconfirmed. Alerts require a complete, applicable price.</small>}
    <a className={s.primary} href={"/app/prices?" + params + "&market=1"} rel="noopener noreferrer">
      See full comparison <ArrowUpRight size={16}/>
    </a>
  </div>;
}
