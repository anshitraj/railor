"use client";

import { useEffect, useState, useTransition, type ReactNode } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { ArrowRight, BookmarkPlus, BookmarkCheck, Bell, RefreshCw, Code2 } from "lucide-react";
import { savePricePair, removePricePair } from "../../app/app/prices/actions";
import { receiptTotals } from "../../app/app/fx/outcomes";
import type { SavedPair } from "../../lib/saved-pairs";
import type { ProviderHistory } from "../../lib/provider-history";
import { PLAN_LIMITS, type Plan } from "../../lib/plans";
import { defaultRoute, validRoute, fmt, type Route, type Segment, type WindowDays } from "../../lib/fx-insights";
import { RateAlertButton } from "../price/rate-alert-button";
import { RoutePicker } from "./route-picker";
import { Quotes } from "./quotes";
import { Report } from "./report";
import s from "./fx.module.css";

function History({ route, days, profile, onAmount, plan, side, onDays }: {
  route: Route; days: WindowDays; profile: Segment; onAmount: (n: number) => void; plan: Plan; side?: ReactNode; onDays: (days: WindowDays) => void;
}) {
  const [loaded,setLoaded] = useState<{history:ProviderHistory; days:WindowDays} | null>(null);
  const [error,setError] = useState("");
  const [reload,setReload] = useState(0);
  const query = new URLSearchParams({ from: route.from, to: route.to, amount: String(route.amount), days: String(days), profile });
  const url = "/api/prices/provider-history?" + query;
  useEffect(() => {
    const controller = new AbortController();
    setError("");
    fetch(url, { signal:controller.signal }).then(async response => {
      const data = await response.json();
      if (controller.signal.aborted) return;
      if (response.ok) setLoaded({history:data,days});
      else setError(data.error || "History unavailable.");
    }).catch(() => { if (!controller.signal.aborted) setError("Unable to load historical quotes."); });
    return () => controller.abort();
  }, [url,reload,days]);
  const retry = <button className={s.chip} onClick={() => setReload(v => v+1)}><RefreshCw size={14}/>Retry</button>;
  const status = error ? <>{error} {retry}</> : <><span className={s.shimmer}/>Loading payout history…</>;
  return <Report history={loaded?.history} status={loaded?.days !== days ? status : null}
    canExport={PLAN_LIMITS[plan].comparisonExports} onAmount={onAmount} days={loaded?.days ?? days} onDays={onDays} side={side}/>;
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
      <p>No {route.from} → {route.to} receipts in {days} days. Record what arrived to check your payout.</p>}
    <Link className={s.textLink} href="/app/freelancer">Open invoices →</Link></div>
  </section>;
}

type Props = { business: boolean; mode: "monitor" | "intelligence"; initial: SavedPair[]; email: string; plan: Plan; canEdit: boolean };
export function FxDesk({ business, mode, initial, email, plan, canEdit }: Props) {
  const monitor = mode === "monitor";
  const params = useSearchParams();
  const [pairs,setPairs] = useState(initial);
  const [route,setRoute] = useState<Route>(() => {
    const query = { from: params.get("from") ?? "", to: params.get("to") ?? "", amount: Number(params.get("amount")) };
    const first = initial[0];
    return validRoute(query) ? query : first ? { from:first.from,to:first.to,amount:first.amount } : defaultRoute;
  });
  const [draft,setDraft] = useState(route);
  const [profile,setProfile] = useState<Segment>("business");
  const [days,setDays] = useState<WindowDays>(30);
  const [message,setMessage] = useState("");
  const [pending,start] = useTransition();
  const [cycle,setCycle] = useState(0);
  const pair = pairs.find(p => p.from === route.from && p.to === route.to && p.amount === route.amount) ?? null;
  function select({ from, to, amount }: Route) {
    setDraft({ from,to,amount });
    setRoute({ from,to,amount });
    setMessage("");
    setCycle(n => n+1);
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
          const result = await savePricePair({ ...route, fxMonitor:true });
          if (!result.ok) { setMessage(result.error); return; }
          setPairs(prev => [result.pair,...prev]);
          setMessage("Route saved. Set a target with email updates.");
        }
      } catch { setMessage("Couldn’t update your watchlist. Try again."); }
    });
  }
  const key = [route.from,route.to,route.amount,cycle].join("-");
  const other = (monitor ? "/app/intelligence" : "/app/fx") + "?" + new URLSearchParams({ ...route, amount: String(route.amount) });

  const side = monitor ? <aside className={s.stack}>
    <section className={s.panel}>
      <Quotes key={key} route={route}/>
      {canEdit && <div className={s.actions}>
        <button className={s.chip} disabled={pending} onClick={toggleMonitor} title={pair ? "Remove route from watchlist" : undefined} aria-label={pair ? "Remove route" : "Add to watchlist"}>
          {pair ? <BookmarkCheck size={16}/> : <BookmarkPlus size={16}/>}{pair ? "Saved" : "Save route"}</button>
        {pair && <RateAlertButton key={pair.id} pair={pair} plan={plan} email={email} disabled={pending}
          onChange={(id,alert)=>{setMessage("");setPairs(prev=>prev.map(p=>p.id===id?{...p,alert}:p));}}/>}
      </div>}
      {canEdit && <p role="status" className={s.note}>{message || (pair?.alert ? "Rate updates enabled." : !pair ? "Save this amount to set an email alert." : "")}</p>}
    </section>
    <Receipts key={key+days} route={route} days={days}/>
  </aside> : undefined;
  const dirty = draft.from!==route.from || draft.to!==route.to || draft.amount!==route.amount;
  return <div className={s.page}>
    <header className={s.between}>
      <div><h1>{monitor ? "FX monitor" : "Pricing intelligence"}</h1>
      <p>{monitor ? "Compare today’s quotes and set an alert for your next payment." : "Compare payouts, average costs and how often each provider led."}</p></div>
      {business && <Link className={s.chip} href={other}>{monitor?"Pricing intelligence":"FX monitor"} <ArrowRight size={15}/></Link>}
    </header>
    <form className={s.toolbar} onSubmit={e=>{e.preventDefault();if(validRoute(draft)) select(draft);}}>
      <RoutePicker value={draft} onChange={setDraft}/>
      {!monitor && <label>Profile<select value={profile} onChange={e=>setProfile(e.target.value as Segment)}>
        <option value="business">Business</option><option value="personal">Personal</option><option value="freelancer">Freelancer</option>
      </select></label>}
      <button className={s.primary} disabled={!validRoute(draft)}>{dirty?"Compare":"Refresh"} {dirty?<ArrowRight size={16}/>:<RefreshCw size={15}/>}</button>
    </form>
    {!validRoute(draft) && <p role="alert">Enter 1 to 10,000,000 with up to two decimals.</p>}
    {dirty && <p className={s.note}>Still showing {fmt(route.amount)} {route.from} → {route.to}. Select Compare to update.</p>}
    {monitor && !!pairs.length && <div className={s.watchlist}>
      <span>Watchlist</span>
      {pairs.map(p=><button key={p.id} aria-pressed={pair?.id===p.id} onClick={()=>select(p)}>
        {p.alert && <Bell size={13} aria-label="Updates enabled"/>}{fmt(p.amount)} {p.from} → {p.to}
      </button>)}
    </div>}
    <History key={key+profile} route={route} days={days} plan={plan} profile={profile} onAmount={amount=>select({...route,amount})} onDays={setDays} side={side}/>
    {!monitor && <section className={s.receipts}>
      <div aria-hidden="true" className={s.codeArt}/>
      <div><h2>Pricing API</h2>
        <p>Get daily quotes for this exact amount with a Business or Enterprise key.</p>
        <code className={s.endpoint}>GET /v1/prices/intelligence?from={route.from}&amp;to={route.to}&amp;amount={route.amount}&amp;profile={profile}&amp;days={days}</code>
        <div className={s.row}><Link className={s.chip} href="/app/developers"><Code2 size={15}/>API keys</Link>
        <Link className={s.textLink} href="/docs/api">API docs →</Link></div>
      </div>
    </section>}
  </div>;
}
