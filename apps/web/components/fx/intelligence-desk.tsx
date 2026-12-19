"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { ArrowRight, ChevronRight, Code2, Globe2, RefreshCw, Search, SlidersHorizontal, X } from "lucide-react";
import { CURRENCY_HOME_COUNTRY } from "../../lib/price-destination";
import { defaultRoute, fmt, validRoute, type Route, type Segment, type WindowDays } from "../../lib/fx-insights";
import type { ProviderHistory } from "../../lib/provider-history";
import type { Source } from "../../lib/market-benchmark";
import { PLAN_LIMITS, type Plan } from "../../lib/plans";
import { RoutePicker } from "./route-picker";
import { dateLabel } from "./plot";
import { MarketWatchlist } from "./market-watchlist";
import { IntradayDesk } from "./intraday-desk";
import { Market } from "./market";
import { ResearchHeader } from "./research-header";
import s from "./fx.module.css";
import m from "./market.module.css";

type Coverage = Route & { days: number; providers: number; last: string };
type Filters = { profile: Segment; basis: Source; days: WindowDays };

function useData<T>(path: string, reload: number) {
  const [result, setResult] = useState<{ path: string; reload: number; data?: T; error?: string }>();
  useEffect(() => {
    if (!path) return;
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort("timeout"), 25_000);
    fetch(path, { signal: controller.signal, cache: "no-store" }).then(async response => {
      if (!response.ok) throw new Error();
      const data = await response.json();
      if (!controller.signal.aborted) setResult({ path, reload, data });
    }).catch(() => {
      if (!controller.signal.aborted || controller.signal.reason === "timeout")
        setResult({ path, reload, error: "Couldn’t load prices. Try again." });
    }).finally(() => window.clearTimeout(timer));
    return () => { window.clearTimeout(timer); controller.abort(); };
  }, [path,reload]);
  return result?.path === path && result.reload === reload ? result : undefined;
}

const label = (source: Source) => source === "live_public" ? "Public quotes" : "Published fees";
const profileLabel = (segment: Segment) => segment === "personal" ? "Consumer" : segment === "business" ? "Business" : "Freelancer";

function Directory({ query, filters, onSelect }: { query: string; filters: Filters; onSelect: (r: Route) => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [open,setOpen] = useState(false);
  const [term,setTerm] = useState("");
  const [reload,setReload] = useState(0);
  const result = useData<Coverage[]>(open ? "/api/prices/coverage?" + query : "",reload);
  const rows = result?.data?.filter(r => (r.from+r.to).includes(term.toUpperCase().replace(/[^A-Z]/g,"")));
  return <>
    <button className={s.chip} onClick={() => { setOpen(true); setTerm(""); dialog.current?.showModal(); }}>
      <Globe2 size={16}/>Browse routes</button>
    <dialog ref={dialog} aria-label="Route coverage" className={m.dialog} onClose={()=>setOpen(false)}>
      <div className={s.between}><h2>Route coverage</h2>
        <button className={s.icon} aria-label="Close" onClick={()=>dialog.current?.close()}><X size={17}/></button></div>
      <p>{profileLabel(filters.profile)} · {label(filters.basis)} · Days with at least two providers at the same amount, before quality checks.</p>
      <label className={s.search}><Search size={16}/><input aria-label="Find a route" placeholder="Filter by currency or pair" value={term} onChange={e=>setTerm(e.target.value)}/></label>
      <div className={m.results}>
        {result?.error ? <button className={s.chip} onClick={()=>setReload(n=>n+1)}>Retry</button> :
          !rows ? <p role="status">Checking coverage…</p> : !rows.length ? <p>No matching routes in this window.</p> :
          rows.map(r=><button key={r.from+r.to} onClick={()=>{ onSelect({ from:r.from, to:r.to, amount:r.amount }); dialog.current?.close(); }}>
            <span>{fmt(r.amount)} {r.from} → {r.to}<small>{r.providers} providers on {dateLabel(r.last)}</small></span>
            <span className={m.bar}><i style={{width: 100*r.days/filters.days + "%"}}/></span>
            <b>{r.days} / {filters.days} days</b><ChevronRight size={15}/>
          </button>)}
      </div>
    </dialog>
  </>;
}

export function IntelligenceDesk({ plan, business, watchScope,canEdit }: { plan: Plan; business: boolean; watchScope?: string;canEdit:boolean }) {
  const params = useSearchParams();
  const [route,setRoute] = useState<Route>(() => {
    const input = { from: params.get("from")?.toUpperCase() ?? "", to: params.get("to")?.toUpperCase() ?? "", amount: Number(params.get("amount")) };
    return validRoute(input) ? input : defaultRoute;
  });
  const [draft,setDraft] = useState(route);
  const [editing,setEditing]=useState(false);
  const editButton=useRef<HTMLButtonElement>(null);
  const [profile,setProfile] = useState<Segment>(() => params.get("profile")==="business" ? "business" :
    params.get("profile")==="freelancer" ? "freelancer" : "personal");
  const [basis,setBasis] = useState<Source>(params.get("basis")==="published" ? "published" : "live_public");
  const [days,setDays] = useState<WindowDays>(params.get("days")==="7" ? 7 : params.get("days")==="90" ? 90 : 30);
  const [reload,setReload] = useState(0);
  const pair = new URLSearchParams({ from:route.from, to:route.to, amount:String(route.amount) }).toString();
  const query = new URLSearchParams({ profile, days:String(days) }).toString();
  const scope = pair + "&" + query;
  const filter = query + "&basis=" + basis;
  const result = useData<ProviderHistory>("/api/prices/provider-history?" + scope,reload);
  const history = result?.data;
  const dirty = draft.from !== route.from || draft.to !== route.to || draft.amount !== route.amount;
  function select(r: Route) {
    setDraft(r);
    setRoute(r);
    setReload(n=>n+1);
  }
  const amounts = history?.amounts.filter(amount=>validRoute({...route,amount})) ?? [];
  const tools = <div className={s.row+' '+m.shortcuts}>
        {watchScope && <MarketWatchlist key={watchScope} scope={watchScope} current={{ ...route,profile,basis }}
          ready={!dirty && history?.amount===route.amount && history.days.some(d=>d.quotes.some(q=>q.basis===basis))}
          onSelect={({profile,basis,...r})=>{setProfile(profile);setBasis(basis);select(r);}}/>}
        <Directory query={filter} filters={{ profile, basis, days }} onSelect={select}/>
        {business && <Link className={s.chip+" "+m.monitor} href={"/app/fx?" + pair}>FX monitor <ArrowRight size={14}/></Link>}
      </div>;
  const daily = <>
    <button ref={editButton} className={m.quickRoute} aria-expanded={editing} aria-controls="daily-filters"
      onClick={()=>{if(editing)setDraft(route);setEditing(!editing);}}>
      <span className={m.marks} aria-hidden="true">{[route.from,route.to].map(code=>
        <i key={code} style={{backgroundImage:"url(/flags/"+(code==="EUR"?"EU":CURRENCY_HOME_COUNTRY[code])+".svg)"}}/>)}</span>
      <span>{fmt(route.amount)} {route.from} → {route.to}<small>{profileLabel(profile)} · {label(basis)}</small></span>
      <SlidersHorizontal size={16}/>{editing?"Close":"Edit"}
    </button>
    <form id="daily-filters" data-open={editing} className={s.toolbar+" "+m.toolbar} onSubmit={e=>{
      e.preventDefault();
      if(validRoute(draft)) {
        select(draft);setEditing(false);
        if(editButton.current?.offsetWidth)editButton.current.focus();
      }
    }}>
      <RoutePicker value={draft} onChange={setDraft}/>
      <label>Customer<select value={profile} onChange={e=>setProfile(e.target.value as Segment)}>
        <option value="personal">Consumer</option><option value="business">Business</option><option value="freelancer">Freelancer</option>
      </select></label>
      <label>Source<select value={basis} onChange={e=>setBasis(e.target.value as Source)}>
        <option value="live_public">Public quotes</option><option value="published">Published fees</option>
      </select></label>
      <button className={s.primary} aria-label={dirty?"Apply":"Refresh"} disabled={!validRoute(draft)}>
        <span>{dirty?"Apply":"Refresh"}</span>{dirty?<ArrowRight size={15}/>:<RefreshCw size={15}/>}
      </button>
    </form>
    {dirty && <p className={s.note} role="status">{validRoute(draft) ? "Select Apply to update." : "Use 1 to 10,000,000 with up to two decimals."} Showing {fmt(route.amount)} {route.from} → {route.to}.</p>}
    <div className={s.between+" "+m.options}>
      <div className={s.row}>
        <div className={s.range} aria-label="Observation window">{([7,30,90] as const).map(d=>
          <button key={d} aria-pressed={days===d} onClick={()=>setDays(d)}>{d}D</button>)}</div>
        {amounts.length>1 && <select className={s.control} aria-label="Recorded amounts" value={route.amount}
          onChange={e=>select({...route,amount:Number(e.target.value)})}>
          {[...new Set([route.amount,...amounts])].map(a=><option key={a} value={a}>{fmt(a)} {route.from}</option>)}
        </select>}
      </div>
      <div className={s.row}>{tools}<details className={m.api}><summary><Code2 size={16}/> API</summary>
        <div><b>Business & Enterprise</b><code>GET /v1/prices/intelligence?{scope}&amp;basis={basis}</code>
        <Link className={s.textLink} href="/docs/api">API docs →</Link></div></details></div>
    </div>
    {!history ? <section className={s.loading} role="status">{result?.error ?
      <>{result.error}<button className={s.chip} onClick={()=>select(route)}>Retry</button></> : "Loading market data…"}</section> :
      history.amount !== route.amount ? <section className={s.panel}>
        <h2>No recorded prices for {fmt(route.amount)} {route.from}</h2>
        <div className={s.row}>{[...new Set([history.amount,...amounts])].filter(amount=>validRoute({...route,amount})).map(amount =>
          <button key={amount} className={s.chip} onClick={()=>select({...route,amount})}>Use {fmt(amount)} {route.from}</button>)}</div>
      </section> :
      <Market key={scope+basis} history={history} days={days} onDays={setDays} onAmount={amount=>select({...route,amount})}
        basis={basis} onBasis={setBasis} canExport={PLAN_LIMITS[plan].comparisonExports}/>}
  </>;
  return <div className={s.page}>
    {business && watchScope ? <IntradayDesk key={watchScope} scope={watchScope} canEdit={canEdit} current={{...route,profile}}
      onDaily={({profile,...r})=>{setProfile(profile);setBasis("live_public");select(r);}}>
      {daily}
    </IntradayDesk> : <><ResearchHeader/>{daily}</>}
  </div>;
}
