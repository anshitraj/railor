"use client";

import Link from "next/link";
import { PendingLink } from "../pending-link";
import { FxTicker } from "../fx-ticker";
import { useId, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { ArrowLeftRight, ArrowUpRightFromSquare, ArrowDownRight, ArrowUpRight, ChartNoAxesColumn, Check, ChevronDown, ChevronRight, Clock3, Globe2, House, LayoutGrid, ReceiptText, Star, UserRound, Wallet, X } from "lucide-react";
import { currencyFlagCode, Flag } from "@railor/ui";
import type { DashboardData } from "../../../lib/dashboard";
import { useDashboardRates } from "./use-dashboard-rates";
import { ProviderLogo } from "../provider-logo";
import type { NeedItem } from "./widgets";
import s from "./mobile-home.module.css";

type Pair = { from: string; to: string };
type Props = {
  pairs: Pair[];
  data: Pick<DashboardData, "checks" | "extra" | "daily" | "timeline">;
  needs: NeedItem[];
  wallet: number | null;
  savedCount: number;
  approvedBusiness: boolean;
  company: boolean;
};
const keyOf = (pair: Pair) => pair.from + "/" + pair.to;
const periods = [[7, "1W"], [14, "2W"], [30, "1M"]] as const;
const price = (amount: number, currency: string, digits = 2) =>
  new Intl.NumberFormat("en-US", { style: "currency", currency, currencyDisplay: "narrowSymbol", maximumFractionDigits: digits, minimumFractionDigits: digits }).format(amount);
const quoteDate = (iso: string) => new Date(iso).toLocaleDateString("en-GB", { month: "short", day: "numeric", timeZone: "UTC" });

function PairFlags({ from, to }: Pair) {
  return <span className={s.flags}>{[from, to].map(c => <Flag key={c} round code={currencyFlagCode(c) ?? c} size={26} />)}</span>;
}

export function HomeDock({ hidden }: { hidden: boolean }) {
  return <nav hidden={hidden} className={s.dock} aria-label="Workspace">
    <Link href="/app" aria-current="page"><House fill="currentColor" />Home</Link>
    <Link href="/app/prices" prefetch={false}><ChartNoAxesColumn />Prices<PendingLink /></Link>
    <Link href="/app/payments" prefetch={false}><Clock3 />History<PendingLink /></Link>
    <Link href="/app/settings" prefetch={false}><UserRound />Account<PendingLink /></Link>
  </nav>;
}

function RateChart({ pair }: { pair: Pair }) {
  const gradient = useId();
  const [days, setDays] = useState(30);
  const { history, retry } = useDashboardRates(pair.from, pair.to);
  const [cursor, setCursor] = useState<number | null>(null);
  const { from, to } = pair;
  const samples = (history?.points ?? []).slice(-days).flatMap((p, index) =>
    p.rate != null && Number.isFinite(p.rate) && p.rate > 0 ? [{ ...p, index, rate: p.rate }] : []);
  const min = Math.min(...samples.map(p => p.rate));
  const max = Math.max(...samples.map(p => p.rate));
  const first = samples[0];
  const last = samples.at(-1);
  const point = samples[cursor ?? -1] ?? last;
  const delta = first && point ? 100 * (point.rate / first.rate - 1) : 0;
  const x = (p: typeof samples[number]) => 6 + (p.index - first!.index) * 348 / Math.max(1, last!.index - first!.index);
  const y = (p: typeof samples[number]) => min === max ? 65 : 112 - 98 * (p.rate - min) / (max - min);
  const line = samples.map(p => x(p) + "," + y(p)).join(" L");
  function scrub(svg: SVGSVGElement, clientX: number) {
    const box = svg.getBoundingClientRect();
    const pos = (clientX - box.left) / box.width * 360;
    setCursor(samples.reduce((best, p, i) => Math.abs(x(p) - pos) < Math.abs(x(samples[best]!) - pos) ? i : best, 0));
  }
  const rate = point ? price(point.rate, to, point.rate < .1 ? 6 : 4) : "";
  const Trend = delta < 0 ? ArrowDownRight : ArrowUpRight;
  return <section aria-label="Mid-market exchange rate">
    {point && first && last ? <>
      <div className={s.rate} data-long={rate.length > 9}>{rate}</div>
      <div className={s.delta}>
        {samples.length > 1 && <strong data-down={delta < 0}>{delta !== 0 && <Trend size={17} />}{Math.abs(delta).toFixed(2)}%</strong>}
        {cursor !== null ? quoteDate(point.date) : first.date === last.date ? quoteDate(last.date) : quoteDate(first.date) + " – " + quoteDate(last.date)}
      </div>
      {samples.length > 1 ? <div className={s.plot}>
        <svg className={s.chart} viewBox="0 0 360 132" preserveAspectRatio="none"
          role="slider" tabIndex={0} aria-label={from + " to " + to + " daily reference rate"} aria-valuemin={0}
          aria-valuemax={samples.length - 1} aria-valuenow={cursor ?? samples.length - 1}
          aria-valuetext={quoteDate(point.date) + ", " + point.rate + " " + to}
          onKeyDown={e => {
            if (e.key === "Escape" || e.key === "End") setCursor(null);
            else if (e.key === "Home") setCursor(0);
            else if (e.key === "ArrowLeft" || e.key === "ArrowRight") setCursor(Math.max(0, Math.min(samples.length - 1, (cursor ?? samples.length - 1) + (e.key === "ArrowLeft" ? -1 : 1))));
            else return;
            e.preventDefault();
          }} onBlur={() => setCursor(null)}
          onPointerDown={e => { e.currentTarget.setPointerCapture(e.pointerId); scrub(e.currentTarget, e.clientX); }}
          onPointerMove={e => scrub(e.currentTarget, e.clientX)}
          onPointerLeave={() => setCursor(null)} onLostPointerCapture={() => setCursor(null)}>
          <defs><linearGradient id={gradient} x1="0" x2="0" y1="0" y2="1">
            <stop stopColor="currentColor" stopOpacity=".22"/><stop offset="1" stopColor="currentColor" stopOpacity="0"/>
          </linearGradient></defs>
          <path d="M0 14 H360 M0 63 H360 M0 112 H360" stroke="#e8dfd9" strokeDasharray="3 4"/>
          <g key={days} className={s.trace}>
            <path d={"M" + line + " L354 132 H6 Z"} fill={"url(#" + gradient + ")"}/>
            <path d={"M" + line} stroke="currentColor" strokeWidth="2.5" vectorEffect="non-scaling-stroke" strokeLinejoin="round" strokeLinecap="round" fill="none"/>
          </g>
          {cursor !== null && <path d={"M" + x(point) + " 0 v132"} stroke="#a56041" strokeDasharray="3 2"/>}
        </svg>
        <i className={s.marker} style={{ left: 100 * x(point) / 360 + "%", top: 100 * y(point) / 132 + "%" }}/>
      </div> : <p className={s.empty}>One published rate in this period.</p>}
    </> : <div className={s.pending} role="status">{history === undefined ? "Loading rates…" : <>
      No rates available for this period. <button onClick={retry}>Retry</button>
    </>}</div>}
    <div className={s.ranges} role="group" aria-label="Chart period">
      {periods.map(([n, label]) => <button key={n} aria-pressed={days === n} onClick={() => { setDays(n); setCursor(null); }}>{label}</button>)}
      {history?.source && <a href={history.sourceUrl} target="_blank" rel="noopener noreferrer" title={history.source} aria-label={"Mid-market rate. " + history.source + ". " + history.note}>
        Mid-market rate <ArrowUpRightFromSquare size={12}/>
      </a>}
    </div>
  </section>;
}

const mobile = () => window.matchMedia("(max-width: 767px)");
function subscribe(onChange: () => void) {
  const viewport = mobile();
  viewport.addEventListener("change", onChange);
  return () => viewport.removeEventListener("change", onChange);
}

export function MobileHome({ children, ...props }: Props & { children?: ReactNode }) {
  const visible = useSyncExternalStore(subscribe, () => mobile().matches, () => false);
  return visible ? <HomeContent {...props} /> : <>
    <div className={s.placeholder} role="status" aria-label="Loading dashboard"><i/><i/><i/></div>
    {children}
  </>;
}

function HomeContent({ pairs, data, needs, wallet, savedCount, approvedBusiness, company }: Props) {
  const [pinned, setPinned] = useState(() => {
    try { return localStorage.getItem("railor:home:pair") ?? ""; }
    catch { return ""; }
  });
  const [pair, setPair] = useState(() => pairs.find(p => keyOf(p) === pinned) ?? pairs[0]!);
  const dialog = useRef<HTMLDialogElement>(null);
  const [tools, setTools] = useState(false);
  const peak = Math.max(1, ...data.daily.map(d => d.checks));
  function openSheet(showTools: boolean) {
    setTools(showTools);
    dialog.current?.showModal();
  }
  const current = keyOf(pair);
  return <div className={s.home}>
    <h1 className="sr-only">Railor dashboard</h1>
    <div className={s.hero}>
      <FxTicker className="mb-2" />
      <div className={s.pair}>
        <button onClick={() => openSheet(false)} aria-haspopup="dialog">
          <PairFlags {...pair} />{pair.from} / {pair.to}<ChevronDown size={19}/>
        </button>
        <button aria-pressed={pinned === current} aria-label="Pin as default on this device" onClick={() => {
          const next = pinned === current ? "" : current;
          setPinned(next);
          try { localStorage.setItem("railor:home:pair", next); } catch { /* Keep selection for this visit. */ }
        }}><Star size={23} fill={pinned === current ? "currentColor" : "none"}/></button>
      </div>
      <RateChart key={current} pair={pair}/>
    </div>
    <div className={s.actions}>
      <Link href={"/app/prices?" + new URLSearchParams(pair)}><span><ArrowLeftRight/></span>Compare</Link>
      <Link href="/app/freelancer"><span><ReceiptText/></span>Invoice</Link>
      <Link href="/app/map"><span><Globe2/></span>Explore</Link>
      <button onClick={() => openSheet(true)} aria-haspopup="dialog"><span><LayoutGrid/></span>More</button>
    </div>
    <section className={s.week}>
      <h2>Last 7 days</h2>
      <div className={s.stats}>
        <div>Extra found<strong>{data.extra ? price(data.extra.amount, data.extra.currency, 0) : "—"}</strong>
          <small>{data.extra ? "Best vs. median quote" : "No comparable quotes"}</small>
        </div>
        <div>Price checks
          <div className={s.volume}>
            <strong>{data.checks.value.toLocaleString("en-US")}</strong>
            <div className={s.bars} role="img" aria-label={data.daily.map(d => d.day + ": " + d.checks + " checks").join(", ")}>
              {data.daily.map(d => <i key={d.day} style={{ height: Math.max(4, d.checks / peak * 100) + "%", opacity: d.checks ? 1 : .2 }}/>)}
            </div>
          </div>
        </div>
      </div>
    </section>
    <section className={s.activity}>
      <div className={s.sectionTitle}><h2>Recent activity</h2><Link href="/app/payments" prefetch={false}>See all</Link></div>
      {data.timeline.slice(0, 4).map(item => <Link className={s.event} key={item.id} href={item.href}>
        {item.providerSlug ? <ProviderLogo slug={item.providerSlug} name={item.providerName ?? item.title} size={36}/> : <Clock3 size={22}/>}
        <span><strong>{item.payout && item.providerName ? item.providerName : item.title}</strong>
          <small>{item.payout && item.providerName ? item.title.replace(/^Compared /, "") + " · Quote" : item.detail}</small></span>
        <span>{item.payout && <strong>{price(item.payout.value, item.payout.currency)}</strong>}
          <small>{new Date(item.at).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}</small></span>
      </Link>)}
      {!data.timeline.length && <Link className={s.start} href="/app/prices" prefetch={false}>Compare your first transfer <ChevronRight size={17}/></Link>}
    </section>
    {!!needs.length && <section className={s.tasks}><h2>Next steps</h2>
      {needs.map(item => <Link key={item.id} href={item.href}>{item.title}<ChevronRight size={16}/></Link>)}
    </section>}
    <div className={s.resources}>
      <Link href="/app/wallet"><Wallet size={18}/> Wallet {wallet !== null && price(wallet/100, "USD")}</Link>
      <Link href="/app/saved"><Star size={18}/>Saved transfers {savedCount}</Link>
    </div>
    <dialog className={s.sheet} aria-label={tools ? "More tools" : "Choose a currency pair"} ref={dialog}
      onClick={e => { if (e.target === e.currentTarget) dialog.current?.close(); }}>
      <div>
        <header><h2>{tools ? "More tools" : "Currency pair"}</h2><button onClick={() => dialog.current?.close()} aria-label="Close"><X size={20}/></button></header>
        {tools ? [["Saved routes","saved"],["Compare providers","compare"],...(approvedBusiness ? [["Provider directory","directory"],["FX monitor","fx"]] : []),...(company ? [["Payment audit","audit"]] : []),["Payroll pricing","payroll"],["Provider changes","changes"],["Developers","developers"]].map(([name,path]) =>
          <Link key={path} href={"/app/" + path} onClick={() => dialog.current?.close()}>{name}<ChevronRight size={17}/></Link>) :
          pairs.map(p => <button aria-pressed={keyOf(p) === current} key={keyOf(p)} onClick={() => { setPair(p); dialog.current?.close(); }}>
            <PairFlags {...p}/>{p.from} / {p.to}{keyOf(p) === current && <Check size={18}/>}
          </button>)}
      </div>
    </dialog>
  </div>;
}
