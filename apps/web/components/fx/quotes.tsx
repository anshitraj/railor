"use client";

import { useEffect, useState } from "react";
import { ArrowUpRight, RotateCw } from "lucide-react";
import type { PriceCheckResult } from "@railor/core";
import { amountLabel } from "./plot";
import { priceParams, validRoute, type Route } from "../../lib/fx-insights";
import { displayQuotes, matchesConverter } from "../../lib/fx-quotes";
import { ProviderLogo } from "../app/provider-logo";
import s from "./fx.module.css";

export function useQuotes(route: Route, profile: "personal" | "business", widget: boolean, limit = 3, paused = false) {
  const [cycle, setCycle] = useState(0);
  const [responseFor, setResponseFor] = useState<{ params: string; data?: PriceCheckResult; error?: string }>();
  const [now, setNow] = useState(0);
  const params = priceParams(route, profile).toString();
  const enabled = !paused && (!widget || validRoute(route));
  // Both calculator inputs stay mounted while typing. Never show a previous pair's payout.
  const current = enabled && responseFor?.params === params ? responseFor : null;
  const result = current?.data ?? null;
  const error = current?.error ?? "";
  useEffect(() => {
    setResponseFor(undefined);
    if (!enabled) return;
    const controller = new AbortController();
    const deadline = widget ? undefined : window.setTimeout(() => {
      controller.abort();
      setResponseFor({ params, error: "Provider prices took too long. Refresh prices to try again." });
    }, 25_000);
    const timer = setTimeout(async () => {
      try {
        const response = await fetch("/api/prices?" + params + "&market=1&view=quick", {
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
    const clock = setInterval(() => setNow(Date.now()), 30000);
    return () => { controller.abort(); clearTimeout(timer); clearInterval(clock); window.clearTimeout(deadline); };
  }, [params, cycle, widget, enabled]);

  const rows = displayQuotes(widget && result
    ? { ...result, rows: result.rows.filter(row => row.basis !== "exact") }
    : result, now, limit);
  return { params, rows, result, error, refresh: () => setCycle(c => c + 1) };
}

export function Quotes({ route, prices }: { route: Route; prices: ReturnType<typeof useQuotes> }) {
  const { params, rows, result, error, refresh } = prices;

  return <div className={s.quotes}>
    <div className={s.between}><strong>Latest payouts · {route.to}</strong>
      <button type="button" className={s.icon} onClick={refresh} aria-label="Refresh prices"><RotateCw size={14}/></button>
    </div>
    <div aria-live="polite">
      {error ? <p className={s.note}>{error}</p> : !result ? <p className={s.note}>Checking provider prices…</p> :
        !rows.length ? <p className={s.note}>No current payout to compare. Historical quotes may still be available.</p> :
        rows.map(row => <div key={row.providerSlug} className={s.quote}>
          <ProviderLogo slug={row.providerSlug} name={row.providerName} src={row.logoUrl} size={27} localOnly={!row.logoUrl}/>
          <span>{row.providerName.split(" · ")[0]}<small>{row.basis === "market_estimate" ? "Market estimate" :
            row.basis === "published" ? "Published fees" : row.basis === "exact" ? "Account quote" : "Public quote"}
            {row.observedAt && " · " + row.observedAt.slice(0,10)}</small></span>
          <b>{amountLabel(row.recipientAmount!)}<small>{route.to}</small></b>
        </div>)}
    </div>
    {rows.some(r => r.partial || r.profileAssessment?.priceApplicable === false) &&
      <small>Eligibility unconfirmed. Alerts require a complete, applicable price.</small>}
    <a className={s.primary} href={"/app/prices?" + params + "&market=1"} rel="noopener noreferrer">
      See full comparison <ArrowUpRight size={16}/>
    </a>
  </div>;
}
