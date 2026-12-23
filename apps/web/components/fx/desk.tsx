"use client";

import { useEffect, useState, useTransition } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Activity, ArrowRight, ArrowUpRight, BookmarkPlus, BookmarkCheck, Bell, RefreshCw } from "lucide-react";
import { savePricePair, removePricePair } from "../../app/app/prices/actions";
import { receiptTotals } from "../../app/app/fx/outcomes";
import type { SavedPair } from "../../lib/saved-pairs";
import type { ProviderHistory } from "../../lib/provider-history";
import { PLAN_LIMITS, type Plan } from "../../lib/plans";
import { defaultRoute, validRoute, fmt, type Route, type WindowDays } from "../../lib/fx-insights";
import { RateAlertButton } from "../price/rate-alert-button";
import { RoutePicker } from "./route-picker";
import { Quotes, useQuotes } from "./quotes";
import { MonitorRate } from "./monitor-rate";
import { IntelligenceDesk } from "./intelligence-desk";
import { Report } from "./report";
import s from "./fx.module.css";
import m from "./monitor.module.css";

function useMonitorHistory(route: Route, days: WindowDays, cycle: number) {
  const [loaded,setLoaded] = useState<{history:ProviderHistory; days:WindowDays; scope: string}>();
  const [error,setError] = useState<{url:string; message:string}>();
  const [reload,setReload] = useState(0);
  const query = new URLSearchParams({ from: route.from, to: route.to, amount: String(route.amount), profile: "business" });
  const url = "/api/prices/provider-history?" + query + "&days=" + days;
  const scope = query + ":" + cycle;
  useEffect(() => {
    const controller = new AbortController();
    const timeout = window.setTimeout(() => controller.abort("timeout"), 25_000);
    setError(undefined);
    fetch(url, { signal:controller.signal, cache:"no-store" }).then(async response => {
      const data = await response.json();
      if (controller.signal.aborted) return;
      if (!response.ok) setError({url,message:data.error || "History unavailable."});
      else if (data.from !== route.from || data.to !== route.to || data.profile !== "business" ||
        data.requested !== route.amount || !Array.isArray(data.days) || data.days.length !== days) {
        setError({url,message:"No matching history returned for this route."});
      } else setLoaded({history:data,days,scope});
    }).catch(() => {
      if (!controller.signal.aborted || controller.signal.reason === "timeout")
        setError({url,message:"Unable to load historical quotes."});
    }).finally(()=>window.clearTimeout(timeout));
    return () => { window.clearTimeout(timeout); controller.abort(); };
  }, [url,scope,reload,days,route.from,route.to,route.amount]);
  const current = loaded?.scope===scope ? loaded : undefined;
  const retry = <button className={s.chip} onClick={() => setReload(v => v+1)}><RefreshCw size={14}/>Retry</button>;
  const status = error?.url === url ? <>{error.message} {retry}</> : <><span className={s.shimmer}/>Loading payout history…</>;
  return { history: current?.history, days: current?.days ?? days, status: current?.days === days ? null : status };
}

function Receipts({ route, days }: { route: Route; days: WindowDays }) {
  const [totals,setTotals] = useState<Awaited<ReturnType<typeof receiptTotals>>>();
  useEffect(() => {
    let active = true;
    receiptTotals(route.from,route.to,days).then(t => { if (active) setTotals(t); }).catch(() => { if (active) setTotals(null); });
    return () => { active = false; };
  }, [route.from,route.to,days]);
  return <section className={s.receipts}>
    <div aria-hidden="true" className={s.receiptArt}/>
    <div><h2>Invoice receipts</h2>
    {totals === undefined ? "Checking receipts…" : !totals ? "Unable to read receipts." :
      totals.count ? <p><b>{fmt(totals.received)} {route.to} received</b> for {fmt(totals.sent)} {route.from} across {totals.count} receipts in the last {days} days.</p> :
      <p>No {route.from} → {route.to} receipts in {days} days.</p>}
    {!!totals?.count && <Link className={s.textLink} href="/app/freelancer">View receipts →</Link>}</div>
  </section>;
}

type Props = { business: boolean; mode: "monitor" | "intelligence"; initial: SavedPair[]; email: string; plan: Plan; canEdit: boolean; watchScope?: string };
export function FxDesk(props: Props) {
  if (props.mode === "intelligence") return <IntelligenceDesk plan={props.plan} business={props.business} watchScope={props.watchScope} canEdit={props.canEdit}/>;
  return <Monitor {...props}/>;
}

function Monitor({ initial, email, plan, canEdit }: Props) {
  const params = useSearchParams();
  const [pairs,setPairs] = useState(initial);
  const [route,setRoute] = useState<Route>(() => {
    const query = { from: params.get("from") ?? "", to: params.get("to") ?? "", amount: Number(params.get("amount")) };
    const first = initial[0];
    return validRoute(query) ? query : first ? { from:first.from,to:first.to,amount:first.amount } : defaultRoute;
  });
  const [draft,setDraft] = useState(route);
  const [days,setDays] = useState<WindowDays>(30);
  const [message,setMessage] = useState("");
  const [pending,start] = useTransition();
  const [alertPending,setAlertPending] = useState(false);
  const [cycle,setCycle] = useState(0);
  const prices = useQuotes(route,"business",false);
  const report = useMonitorHistory(route,days,cycle);
  const pair = pairs.find(p => p.from === route.from && p.to === route.to && p.amount === route.amount) ?? null;
  function select({ from, to, amount }: Route) {
    if (route.from===from && route.to===to && route.amount===amount) prices.refresh();
    setDraft({ from,to,amount });
    setRoute({ from,to,amount });
    setMessage("");
    setCycle(n => n+1);
  }
  async function saveRoute() {
    const result = await savePricePair({ ...route, fxMonitor:true });
    if (!result.ok) { setMessage(result.error); return null; }
    setPairs(prev => [result.pair,...prev.filter(p => p.id !== result.pair.id)]);
    setMessage("Route saved.");
    return result.pair;
  }
  function toggleMonitor() {
    if (pair && !window.confirm("Remove this business route and its alerts from the workspace?")) return;
    start(async () => {
      try {
        if (pair) {
          if (!(await removePricePair(pair.id)).ok) { setMessage("Couldn’t remove route."); return; }
          setPairs(prev => prev.filter(p => p.id !== pair.id));
          setMessage("Removed from the watchlist.");
        } else {
          await saveRoute();
        }
      } catch { setMessage("Couldn’t update your watchlist. Try again."); }
    });
  }
  const key = [route.from,route.to,route.amount,cycle].join("-");
  const other = "/app/intelligence?profile=business&" + new URLSearchParams({ ...route, amount: String(route.amount) });

  const side = <aside className={s.stack}>
    <section className={s.panel}>
      <Quotes route={route} prices={prices}/>
    </section>
    <Receipts key={key+report.days} route={route} days={report.days}/>
  </aside>;
  const dirty = draft.from!==route.from || draft.to!==route.to || draft.amount!==route.amount;
  return <div className={s.page+" "+s.monitor}>
    <section className={m.hero} aria-label="Business exchange rate">
      <header className={m.bar}>
        <h1><Activity size={21} aria-hidden="true"/>FX monitor</h1>
        <Link href={other}>Pricing intelligence <ArrowUpRight size={15} aria-hidden="true"/></Link>
      </header>
      <div className={m.overview}>
        <MonitorRate route={route} reference={prices.result?.reference ?? null} history={report.history}
          pending={!prices.result&&!prices.error} now={Date.now()}/>
        {canEdit && <div className={m.actions}>
          <RateAlertButton key={key} pair={pair} route={route} ensurePair={saveRoute} onPendingChange={setAlertPending} plan={plan} email={email} disabled={pending || dirty}
            onChange={(id,alert)=>{setMessage("");setPairs(prev=>prev.map(p=>p.id===id?{...p,alert}:p));}}/>
          <button className={m.save} disabled={pending || dirty || alertPending} onClick={toggleMonitor} title={pair ? "Remove route from watchlist" : undefined} aria-label={pair ? "Saved — remove route" : "Save route"}>
            {pair ? <BookmarkCheck size={16}/> : <BookmarkPlus size={16}/>}{pair ? "Saved" : "Save route"}</button>
          <span role="status">{message}</span>
        </div>}
      </div>
      <form className={s.toolbar+" "+m.picker} onSubmit={e=>{e.preventDefault();if(validRoute(draft)) select(draft);}}>
        <RoutePicker value={draft} onChange={setDraft}/>
        <button className={s.primary} disabled={!validRoute(draft)||pending||alertPending}>{dirty?"Compare":"Refresh"} {dirty?<ArrowRight size={16}/>:<RefreshCw size={15}/>}</button>
        {dirty && <p role="status">{validRoute(draft)?"Select Compare to update.":"Enter 1 to 10,000,000 with up to two decimals."} Showing {fmt(route.amount)} {route.from} → {route.to}.</p>}
      </form>
    </section>
    {!!pairs.length && <div className={s.watchlist}>
      <span>Watchlist</span>
      {pairs.map(p=><button key={p.id} aria-pressed={pair?.id===p.id} onClick={()=>select(p)}>
        {p.alert && <Bell size={13} aria-label="Updates enabled"/>}{fmt(p.amount)} {p.from} → {p.to}
      </button>)}
    </div>}
    <Report key={key} history={report.history} status={report.status} days={report.days}
      canExport={PLAN_LIMITS[plan].comparisonExports} onAmount={amount=>select({...route,amount})} onDays={setDays} side={side}/>
  </div>;
}
