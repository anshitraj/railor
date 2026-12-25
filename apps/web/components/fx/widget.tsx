"use client";

import { useEffect, useId, useRef, useState } from "react";
import { ArrowUpRight, ArrowDownUp, ArrowLeftRight, ChevronDown, ChevronLeft, ChevronRight, CheckCircle2, CircleMinus, Pause, Play, ReceiptText, RotateCw } from "lucide-react";
import type { PriceRow } from "@railor/core";
import { ProviderLogo } from "../app/provider-logo";
import { transferAmount } from "../../lib/transfer-amount";
import { AmountInput, QuoteAmount } from "../price/animated-amount";
import { RateHistoryChart } from "../price/rate-history-chart";
import { CURRENCY_HOME_COUNTRY, presetsForCurrency } from "../../lib/price-destination";
import { currentPrice, hasPromotion, needsEligibilityCheck, payoutLabel, priceCollectedLabel } from "../../lib/price-display";
import { formatProviderFee } from "../../lib/fee-level";
import { CurrencySelect, RoutePicker, type RouteControls } from "./route-picker";
import { BusinessReferences, useQuotes, type InitialPublicQuote } from "./quotes";
import { validRoute, type Route } from "../../lib/fx-insights";
import { benchmarkCost } from "../../lib/price-cost";
import { payoutCurrency, payoutMedian, payoutSpread, type SpreadUnit } from "../../lib/widget-payouts";
import { brandLink, designs, widgetSize, type WidgetConfig } from "../../lib/comparison-widget";
import s from "./fx.module.css";
import w from "./widget.module.css";

function amount(n: number) {
  return n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

function provider(row: PriceRow) {
  const observed = Date.parse(row.observedAt);
  return <span className={w.provider}>
    <ProviderLogo slug={row.providerSlug} name={row.providerName} src={row.logoUrl} size={30}/>
    <span>{row.providerName.split(" · ")[0]}
      <small>{source(row)}
        {Number.isFinite(observed) && <time dateTime={row.observedAt} title={row.observedAt}> · {new Date(observed).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" })}</time>}
      </small>
    </span>
  </span>;
}

function source(row: PriceRow) {
  return row.basis === "market_estimate" ? "Comparison estimate" : row.basis === "published" ? "Calculated estimate" :
    row.basis === "exact" ? "Account quote" : "Public quote";
}

function noQuoteMessage(rows: PriceRow[]) {
  const supported = rows.filter(row => row.profileAssessment?.status !== "not_supported");
  if (!supported.length && rows.length) return "No provider matched this profile and route.";
  const now = Date.now();
  if (supported.length && supported.every(row => !currentPrice(row, now))) return "Earlier prices have expired. Refresh for new quotes.";
  if (supported.length && supported.every(hasPromotion)) return "Only promotional prices returned. Check offer terms in the full comparison.";
  return supported.length ? "No complete regular price. See the full comparison for details."
    : "No current quote for this route. Try another amount or refresh.";
}

function rate(n: number) {
  return n.toLocaleString("en-US", { maximumSignificantDigits: 6 });
}

function Calculator({ value, onChange, rows, horizontal, mid, midSource, message, refresh, choice, setChoice }: RouteControls & {
  rows: PriceRow[]; horizontal: boolean; mid?: number; midSource?: string; message: string; refresh: () => void;
  choice: string; setChoice: (slug: string) => void;
}) {
  const id = useId();
  const [inverted, setInverted] = useState(false);
  const [draft, setDraft] = useState<string | null>(null);
  const { from, to, amount: sent } = value;
  const text = draft !== null && Number(draft) === sent ? draft : sent ? String(sent) : "";
  const presets = presetsForCurrency(from).filter(p => p.value <= 10_000_000);
  const row = rows.find(r => r.providerSlug === choice) ?? rows[0];
  const conversion = !row && mid != null && Number.isFinite(mid) && mid > 0 && sent > 0 ? sent * mid : null;
  const received = row?.recipientAmount ?? conversion;
  const fx = row && received != null && sent > 0 ? received / sent : null;
  const label = row ? payoutLabel(row) : conversion == null ? "Recipient payout" : "Conversion before fees";
  const money = payoutCurrency(to);
  const payout = received != null ? money.display(received) : "";
  return <>
    <div className={w.calculator} data-horizontal={horizontal}>
      <div className={w.box}>
        <div className={w.line}>
          <label htmlFor={id}>You send</label>
          <div className={w.presets}>
            {presets.map(p => <button type="button" key={p.value} aria-pressed={sent === p.value}
              onClick={() => { setDraft(null); onChange({ ...value, amount: p.value }); }}>{p.label}</button>)}
          </div>
        </div>
        <div className={w.money} data-long={sent.toLocaleString("en-US").length > 10}>
          <AmountInput id={id} value={text} className={w.amount} onChange={e => {
            const next = transferAmount(e.target.value);
            if (!/^\d{0,8}(\.\d{0,2})?$/.test(next)) return;
            setDraft(next);
            onChange({ ...value, amount: Number(next) || 0 });
          }}/>
          <CurrencySelect side="from" value={value} onChange={onChange}/>
        </div>
        {row && mid != null && <small title={midSource}>≈ {money.display(mid * sent)} {to} at the {midSource?.startsWith("Daily ") ? "daily reference" : "mid-market"} rate</small>}
      </div>
      <div className={w.junction}>
        <button type="button" aria-label="Swap currencies" onClick={() => onChange({ from: to, to: from, amount: sent })}>
          <ArrowDownUp size={16}/>
        </button>
      </div>
      <div className={w.box}>
        <div className={w.line}>
          <span>{label}</span>
          {row && <span className={w.via}>via <ProviderLogo slug={row.providerSlug} name={row.providerName} src={row.logoUrl} size={18}/>
            <b>{row.providerName.split(" · ")[0]}</b>
            {rows.length > 1 && <>
              <ChevronDown size={14} aria-hidden/>
              <select aria-label="Compare provider payouts" value={row.providerSlug} onChange={e => setChoice(e.target.value)}>
                {rows.map(r => <option key={r.providerSlug} value={r.providerSlug}>{r.providerName} · {money.display(r.recipientAmount!)} {to} · {source(r)}</option>)}
              </select>
            </>}
          </span>}
        </div>
        <div className={w.money} data-long={payout.length > 10}>
          <output className={w.amount} aria-label={label}>
            {payout && (payout.length > 9 || money.digits !== 2) ? payout : <QuoteAmount key={from+to} identity={row?.providerSlug} value={received ?? null} placeholder="—"/>}
          </output>
          <CurrencySelect side="to" value={value} onChange={onChange}/>
        </div>
        <small role="status">{row ? <>
          <span className={w.quoteTerms}>Fee {formatProviderFee(row, from) ?? "unconfirmed"}
            {row.rate != null && row.rate > 0 && <> · Provider rate {rate(row.rate)}</>}
          </span>
          {source(row)} · {priceCollectedLabel(row)}
        </> : conversion != null ? <>{midSource} · Provider payout unconfirmed.</> : message}</small>
      </div>
    </div>
    <div className={w.caption}>
      {fx != null && fx > 0 ? <button type="button" className={w.effective} title="Flip the rate" onClick={() => setInverted(v => !v)}>
        <span>Rate after fees</span>
        {inverted ? `1 ${to} ≈ ${rate(1 / fx)} ${from}` : `1 ${from} ≈ ${rate(fx)} ${to}`} <ArrowLeftRight size={13}/>
      </button> : <span/>}
      {refreshButton(refresh)}
    </div>
  </>;
}

function refreshButton(refresh: () => void) {
  return <button type="button" aria-label="Refresh prices" onClick={refresh}><RotateCw size={14}/> Refresh</button>;
}

// Calculate differences from the same rounded amounts visitors see.
function cents(row: PriceRow) {
  return Number(amount(row.recipientAmount!).replace(/[,.]/g, ""));
}

function CostBreakdown({ config, rows, mid }: { config: WidgetConfig; rows: PriceRow[]; mid?: number }) {
  const [slug, setSlug] = useState("");
  const row = rows.find(r => r.providerSlug === slug) ?? rows[0]!;
  const cost = benchmarkCost(row, config.amount, mid, config.to);
  return <div className={w.receipt}>
    <div className={w.choose}>
      {provider(row)}
      {rows.length > 1 && <>
        <span>Change <ChevronDown size={14}/></span>
        <select aria-label="Choose provider" value={row.providerSlug} onChange={event => setSlug(event.target.value)}>
          {rows.map(item => <option key={item.providerSlug} value={item.providerSlug}>{item.providerName}</option>)}
        </select>
      </>}
    </div>
    <dl>
      <div><dt>Provider fee</dt><dd>{formatProviderFee(row, config.from) ?? "Unconfirmed"}</dd></div>
      {cost.kind === "cost" ? <>
        <div><dt>At mid-market</dt><dd>{amount(cost.baselineMinor / 100)} {config.to}</dd></div>
        <div><dt>{cost.costMinor < 0 ? "Above mid-market" : "Total cost"}</dt>
          <dd>{amount(Math.abs(cost.costMinor) / 100)} {config.to} · {amount(Math.abs(cost.bps) / 100)}%</dd></div>
      </> : <div><dt>Mid-market comparison</dt><dd>Unavailable</dd></div>}
    </dl>
    <div className={w.net}><span>{payoutLabel(row)}</span><strong>{amount(row.recipientAmount!)} {config.to}</strong></div>
    <small>The payout already includes the provider fee.</small>
  </div>;
}

function RankedPayouts({ rows, to, recurring }: { rows: PriceRow[]; to: string; recurring: boolean }) {
  const [count, setCount] = useState(12);
  const ranked = [...rows].sort((a,b) => cents(b) - cents(a));
  const highest = cents(ranked[0]!);
  return <>
    {recurring && <div className={w.frequency}>Transfers
      <div className={w.switcher} role="group" aria-label="Number of transfers">
        {[3,6,12].map(n => <button type="button" key={n} aria-pressed={count === n} onClick={() => setCount(n)}>{n}</button>)}
      </div>
    </div>}
    <div className={w.rankings} data-recurring={recurring}>
      {ranked.map(row => {
        const payout = cents(row);
        const gap = highest - payout;
        return <div key={row.providerSlug}>
          {provider(row)}
          {recurring ? <div className={w.projection}>
            <strong>{amount(payout * count / 100)} {to}</strong>
            <small>{amount(payout / 100)} × {count}</small>
          </div> : <div className={w.payoutCells}>
            <span data-behind={gap > 0}>{gap ? "−" + amount(gap / 100) : ranked.length === 1 ? "Only offer" : "Highest"}</span>
            <strong>{amount(payout / 100)} {to}</strong>
          </div>}
        </div>;
      })}
    </div>
    {recurring && <small className={w.assumption}>Assumes the same rate and fees for all {count} transfers. Actual payouts may vary.</small>}
  </>;
}

export function Payouts({ config, rows, mid }: { config: WidgetConfig; rows: PriceRow[]; mid?: number }) {
  const [alternative, setAlternative] = useState("");
  const first = rows[0];
  if (!first) return null;
  if (config.layout === "cost") return <CostBreakdown config={config} rows={rows} mid={mid}/>;
  if (config.layout === "gaps" || config.layout === "recurring") {
    return <RankedPayouts rows={rows} to={config.to} recurring={config.layout === "recurring"}/>;
  }
  if (config.layout === "compare") {
    const others = rows.slice(1);
    const other = others.find(r => r.providerSlug === alternative) ?? others[0];
    const next = others.find(r => r !== other);
    const pair = other ? [first, other] : [first];
    const delta = other ? cents(first) - cents(other) : 0;
    const higher = delta > 0 ? first : other;
    return <>
      <div className={w.offers}>
        {pair.map(row => <div key={row.providerSlug} className={w.offer} data-higher={higher === row && delta !== 0}>
          {provider(row)}
          <strong>{amount(row.recipientAmount!)} <span>{config.to}</span></strong>
          <div className={w.costs}>
            <span>Fee <b>{formatProviderFee(row, config.from) ?? "Unconfirmed"}</b></span>
            <span>Rate <b>{row.rate ? rate(row.rate) : "—"}</b></span>
          </div>
        </div>)}
      </div>
      <div className={w.difference}>
        <span>{!other ? "Only one comparable offer for this transfer." : !delta ? "Both offers have the same estimated payout." :
          <><b>{amount(Math.abs(delta) / 100)} {config.to} more</b> with {higher?.providerName.split(" · ")[0]}</>}</span>
        {next && <button type="button" onClick={() => setAlternative(next.providerSlug)}>
          <ArrowLeftRight size={13}/> Compare with {next.providerName.split(" · ")[0]}
        </button>}
      </div>
    </>;
  }
  const highest = Math.max(...rows.map(cents));
  return <div className={w.list}>
    {rows.map(r => <div key={r.providerSlug} data-best={rows.length > 1 && cents(r) === highest}>
      {provider(r)}
      <b>{amount(r.recipientAmount!)} <span>{config.to}</span>
        <small>{rows.length > 1 && cents(r) === highest && "Highest · "}Fee {formatProviderFee(r, config.from) ?? "unconfirmed"}</small>
      </b>
    </div>)}
  </div>;
}

export function PayoutTape({ rows, to, unit = "bps" }: { rows: PriceRow[]; to: string; unit?: SpreadUnit }) {
  const strip = useRef<HTMLDivElement>(null);
  const [overflow, setOverflow] = useState(false);
  const [paused, setPaused] = useState(true);
  const [manual, setManual] = useState(false);
  const currency = payoutCurrency(to);
  const values = rows.map(row => currency.units(row.recipientAmount!));
  const median = payoutMedian(values);

  useEffect(() => {
    const list = strip.current!;
    const group = list.firstElementChild!;
    const observer = new ResizeObserver(() => setOverflow(group.getBoundingClientRect().width > list.clientWidth + 1));
    observer.observe(list);
    observer.observe(group);
    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    const sync = () => { setPaused(motion.matches); setManual(motion.matches); };
    sync();
    motion.addEventListener("change", sync);
    return () => { observer.disconnect(); motion.removeEventListener("change", sync); };
  }, []);

  useEffect(() => {
    if (!overflow || paused) return;
    const list = strip.current!;
    let position = list.scrollLeft;
    let previous = performance.now();
    let frame = 0;
    function advance(now: number) {
      if (!list.matches(":hover, :focus-within")) {
        const width = list.firstElementChild!.getBoundingClientRect().width;
        position = (position + Math.min(50, now - previous) * 0.038) % width;
        list.scrollLeft = position;
      } else position = list.scrollLeft;
      previous = now;
      frame = requestAnimationFrame(advance);
    }
    const visibility = new IntersectionObserver(([entry]) => {
      cancelAnimationFrame(frame);
      if (entry?.isIntersecting) {
        previous = performance.now();
        frame = requestAnimationFrame(advance);
      }
    });
    visibility.observe(list);
    return () => { visibility.disconnect(); cancelAnimationFrame(frame); };
  }, [overflow, paused]);

  function stopScrolling() {
    setPaused(true);
    setManual(true);
  }
  const items = rows.map((row, index) => {
    const payout = values[index]!;
    const spread = median === null ? null : payoutSpread(payout, median, unit);
    const direction = spread?.direction ?? 0;
    const sign = spread?.value.startsWith("<") ? "" : direction > 0 ? "+" : "−";
    const comparison = direction > 0 ? "above the median" : direction < 0 ? "below the median" : "at the median";
    return <div key={row.providerSlug} role="listitem" className={w.tick} title={source(row)}>
      <ProviderLogo slug={row.providerSlug} name={row.providerName} src={row.logoUrl} size={22}/>
      <span>{row.providerName.split(" · ")[0]}</span>
      {spread && <b data-sign={direction} title={comparison}>
        <span aria-hidden>{direction > 0 ? "▲ " : direction < 0 ? "▼ " : ""}{direction !== 0 && sign}{spread.value}</span>
        <span className="sr-only">{spread.value} {comparison}</span>
      </b>}
      <strong>{currency.amount(payout)} <span>{to}</span></strong>
    </div>;
  });
  return <div className={w.tapeRow}>
    <div className={w.tapeWindow} ref={strip} tabIndex={overflow ? 0 : undefined}
      aria-label="Estimated payouts after fees" role="region" onPointerDown={stopScrolling} onKeyDown={stopScrolling} onWheel={e => { if (e.deltaX) stopScrolling(); }}>
      <div role="list">{items}</div>
      {overflow && !manual && <div aria-hidden="true">{items}</div>}
    </div>
    {overflow && <button type="button" aria-label={paused ? "Play payout ticker" : "Pause payout ticker"}
      onClick={() => { setManual(false); setPaused(!paused); }}>{paused ? <Play size={15}/> : <Pause size={15}/>}</button>}
  </div>;
}

function ProviderTicker({ rows, to, from, bill, setBill }: {
  rows: PriceRow[]; to: string; from: string; bill: string; setBill: (value: string) => void;
}) {
  const summary = useId();
  const currency = payoutCurrency(to);
  const due = currency.parseBill(bill);
  const balances = rows.map(row => currency.units(row.recipientAmount!) - (due ?? 0));
  const covered = balances.filter(balance => balance >= 0).length;
  const strip = useRef<HTMLDivElement>(null);
  const [paused, setPaused] = useState(Boolean(bill));
  const [overflow, setOverflow] = useState(false);

  useEffect(() => {
    const list = strip.current!;
    const observer = new ResizeObserver(() => setOverflow(list.scrollWidth > list.clientWidth + 1));
    observer.observe(list);
    for (const item of list.children) observer.observe(item);
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) setPaused(true);
    return () => observer.disconnect();
  }, [rows.length]);

  function move(direction: number) {
    const list = strip.current!;
    const end = list.scrollWidth - list.clientWidth;
    const step = list.firstElementChild?.clientWidth ?? list.clientWidth;
    const left = direction > 0 && list.scrollLeft >= end - 1 ? 0
      : direction < 0 && list.scrollLeft <= 1 ? end : list.scrollLeft + direction * step;
    list.scrollTo({ left, behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth" });
  }

  useEffect(() => {
    if (paused || !overflow) return;
    const timer = setInterval(() => {
      if (!document.hidden && !strip.current?.matches(":hover")) move(1);
    }, 4500);
    return () => clearInterval(timer);
  }, [paused, overflow]);

  return <>
    <div className={w.bill}>
      <label>
        <ReceiptText size={16} aria-hidden /> Amount due
        <span><input inputMode="decimal" autoComplete="off" placeholder="Optional"
          aria-label={"Amount due in " + to} aria-invalid={due === null} aria-describedby={summary}
          value={bill} onFocus={() => setPaused(true)} onChange={event => setBill(event.target.value)} />
          {to}</span>
      </label>
      <span id={summary} role="status">
        {due === null ? (currency.digits ? `Enter a positive amount with up to ${currency.digits} decimal places.` : "Enter a positive whole amount.")
          : due === undefined ? "Check a tuition payment, medical bill or invoice."
          : rows.length === 1 ? (covered ? "The estimated payout covers the bill." : "The estimated payout falls short.")
          : `${covered} of ${rows.length} estimated payouts cover the bill.`}
      </span>
    </div>
    <div className={w.ticker}>
      <div ref={strip} className={w.track} role="list" aria-label="Estimated provider payouts" onPointerDown={() => setPaused(true)}>
        {rows.map((row, index) => {
          const balance = balances[index]!;
          return <div key={row.providerSlug} role="listitem">
            {provider(row)}
            <strong>{currency.display(row.recipientAmount!)} <span>{to}</span></strong>
            <small>Fee {formatProviderFee(row, from) ?? "unconfirmed"}</small>
            {due != null && <span className={w.balance} data-covered={balance >= 0}>
              {balance >= 0 ? <CheckCircle2 size={14} aria-hidden /> : <CircleMinus size={14} aria-hidden />}
              {balance === 0 ? "Exact amount" : currency.amount(Math.abs(balance)) + " " + to + (balance > 0 ? " over" : " short")}
            </span>}
          </div>;
        })}
      </div>
      {overflow && <div className={w.tickerNav}>
        <button type="button" aria-label="Previous provider" onClick={() => { setPaused(true); move(-1); }}><ChevronLeft size={16}/></button>
        <button type="button" aria-label={paused ? "Play ticker" : "Pause ticker"} onClick={() => setPaused(!paused)}>
          {paused ? <Play size={14}/> : <Pause size={14}/>}
        </button>
        <button type="button" aria-label="Next provider" onClick={() => { setPaused(true); move(1); }}><ChevronRight size={16}/></button>
      </div>}
    </div>
  </>;
}

export function ComparisonWidget({ config, onChange, businessPreview = false, initialPublicQuote }: {
  config: WidgetConfig; onChange?: (route: Route) => void; businessPreview?: boolean;
  initialPublicQuote?: InitialPublicQuote;
}) {
  const [local, setLocal] = useState<Route>(config);
  const { from, to, amount } = onChange ? config : local;
  const route = { from, to, amount };
  const prices = useQuotes(route, config.profile, true, 6, config.layout === "chart" && !businessPreview,
    businessPreview ? initialPublicQuote : undefined);
  return <WidgetView config={{ ...config, ...route }} onChange={onChange ?? setLocal} prices={prices} businessPreview={businessPreview}/>;
}

// The catalog renders all layouts from a single price check. Hosted frames fetch their own.
export function WidgetView({ config, onChange, prices, businessPreview = false }: {
  config: WidgetConfig; onChange: (route: Route) => void; prices: ReturnType<typeof useQuotes>; businessPreview?: boolean;
}) {
  const { from, to, amount, layout } = config;
  const route = { from, to, amount };
  const controls = { value: route, onChange };
  const [spreadUnit, setSpreadUnit] = useState<SpreadUnit>("bps");
  const [selection, setSelection] = useState({ pair: "", slug: "" });
  // Keep the local bill through a price refresh, separate from the transfer query.
  const [bill, setBill] = useState({ currency: to, value: "" });
  const tape = layout === "tape";
  const ticker = layout === "ticker" || tape;
  const { error, result, params, refresh } = prices;
  const rows = prices.rows.slice(0, ticker ? 6 : layout === "gaps" ? 5 : 3);
  const valid = validRoute(route);
  const references = businessPreview && config.profile === "business" && valid && result && !error
    ? prices.references ?? [] : [];
  const message = !valid ? "Enter 1 to 10,000,000 with up to two decimals."
    : error ? "Prices unavailable. Try refreshing." : !result ? "Checking provider prices…"
    : !rows.length && !references.length ? noQuoteMessage(result.rows) : "";
  const calculator = config.layout === "calculator";
  const brand = config.brand;
  const pair = from + to + config.profile;
  const choice = calculator && selection.pair === pair && rows.some(row => row.providerSlug === selection.slug) ? selection.slug : "";
  const href = brand ? (brandLink.safeParse(brand.link).success ? brand.link : undefined)
    : "/prices?" + params + "&market=1" + (choice ? "&provider=" + encodeURIComponent(choice) : "");
  const action = <a className={ticker ? w.tickerAction : w.cta} style={brand ? { background: brand.accent, color: "white" } : undefined}
    href={href} aria-disabled={!href || undefined} target="_blank" rel="noopener noreferrer">
    {brand?.label.trim() || "Compare transfers"} <ArrowUpRight size={15} aria-hidden/>
  </a>;
  return <div className={s.widget + " " + w.card} data-ticker={ticker} data-tape={tape} style={{ maxWidth: widgetSize(config).width }} data-theme={config.theme}>
    <div className={s.between + " " + w.top}>
      {brand ? <span className={w.wordmark}>
        {brand.logo ? <img src={brand.logo} alt={brand.name || "Your brand"}/> :
          <><i style={{background:brand.accent}}>{brand.name.trim().charAt(0).toUpperCase() || "Y"}</i><b>{brand.name.trim() || "Your brand"}</b></>}
      </span> : !ticker && <strong>{layout === "list" ? "Compare payouts" : designs[layout].name}</strong>}
      {ticker && <b className={w.routeLabel}>{amount.toLocaleString("en-US")} {from} → {to}</b>}
      {tape && <span className={w.benchmark}>{rows.length > 1 ? "Est. payout vs median" : "Estimated payout"}</span>}
      {tape && rows.length > 1 && <div className={w.units} role="group" aria-label="Payout difference unit">
        {(["bps", "%"] as const).map(unit => <button key={unit} type="button" aria-pressed={unit === spreadUnit}
          title={unit === "bps" ? "Basis points · 100 bps = 1%" : "Percent"}
          onClick={() => setSpreadUnit(unit)}>{unit}</button>)}
      </div>}
      {tape && valid && action}
      {ticker ? <button className={s.icon} type="button" aria-label="Refresh prices" onClick={refresh}><RotateCw size={15}/></button> : <span className={w.tag}>{config.profile === "business" ? "Business payments" : "Personal transfers"}
        {calculator && <> · {CURRENCY_HOME_COUNTRY[from]} → {CURRENCY_HOME_COUNTRY[to]}</>}
      </span>}
    </div>
    {ticker ? (message ? <div role="status" className={w.empty}>{message}</div>
      : tape ? <PayoutTape key={params} rows={rows} to={to} unit={spreadUnit}/>
      : <ProviderTicker key={to} rows={rows} from={from} to={to}
          bill={bill.currency === to ? bill.value : ""} setBill={value => setBill({ currency: to, value })}/>)
      : layout === "chart" && !businessPreview ? <>
        <RoutePicker {...controls}/>
        {valid ? <div className={w.history}>
          <RateHistoryChart mode="bank" from={from} to={to} amount={amount} days={30} compact />
        </div> : <div className={w.empty} role="status">{message}</div>}
      </> : calculator ? <Calculator {...controls} horizontal={config.orientation === "horizontal"} rows={rows}
        choice={choice} setChoice={slug => setSelection({ pair, slug })}
        mid={valid && !error ? result?.reference?.rate : undefined} midSource={result?.reference?.source}
        message={message} refresh={refresh}/> : <>
      <RoutePicker {...controls}/>
      {layout === "chart" && valid && <div className={w.history}>
        <RateHistoryChart mode="bank" from={from} to={to} amount={amount} days={30} compact />
      </div>}
      <div className={w.caption}>
        <span>{layout === "cost" ? "Price breakdown" : layout === "recurring" ? "Projected payout" :
          layout === "gaps" && (rows.length || !businessPreview) ? "Gap to highest · Payout" : "Estimated payout"}</span>
        {refreshButton(refresh)}
      </div>
      <div aria-live="polite">
        {message ? <div className={w.empty}>{message}</div> : <>
          {rows.length > 0 && <Payouts config={config} rows={rows} mid={result?.reference?.rate}/>}
          {references.length > 0 && <BusinessReferences references={references} route={route} params={params}/>}
        </>}
      </div>
    </>}
    {tape ? null : valid && ticker ? <div className={w.tickerFooter}>
      <small>Estimated payouts after fees</small>
      {action}
    </div> : valid && <>
      {action}
      {layout === "chart" ? <small className={w.disclaimer}>Mid-market rates exclude transfer fees.</small>
        : rows.length > 0 && <small className={w.disclaimer}>
          {rows.some(needsEligibilityCheck) ? "Account eligibility is unconfirmed. Check the final payout with the provider."
            : "Confirm eligibility and the final payout with the provider before sending."}
        </small>}
    </>}
  </div>;
}
