"use client";

import { useEffect, useRef, useState, type ComponentProps } from "react";
import Link from "next/link";
import { ArrowLeft, ArrowLeftRight, ArrowRight, RefreshCw, ShieldCheck, ChevronDown, Clock3, Share2 } from "lucide-react";
import { Flag, currencyFlagCode } from "@railor/ui";
import type { PriceCheckResult, PriceRow } from "@railor/core";
import { PRESET_COMPARISONS, formatFeeAmountCell, paymentMethodLabel, pickTopComparisonRows } from "../../lib/compare-presets";
import { CURRENCY_HOME_COUNTRY } from "../../lib/price-destination";
import { comparisonGap, completePrice, priceLabel, priceQuery, type QuoteInput } from "../../lib/provider-quote";
import { extractTransferLimits, formatCurrencyMoney, formatCurrencyRate } from "../../lib/format-provider-facts";
import { providerFacts } from "../../lib/provider-facts";
import { deliveryWindow, providerDelivery } from "../../lib/delivery-window";
import { providerIdentity } from "../../lib/price-display";
import { fetchPrices } from "../../lib/price-stream";
import { priceView } from "../../lib/price-view";
import { deliveryMinutes, effectiveCostPct } from "../../lib/price-sort";
import { ComparisonSummary, ComparisonRow } from "./comparison-layout";
import { CompareTypeTabs } from "./compare-type-tabs";
import { comparisonInput, defaultRoute, routeForSource, type ComparisonRoute } from "../../lib/comparison-routes";
import { CurrencyPicker } from "../price/currency-picker";
import { FxTicker } from "./fx-ticker";
import { ProviderLogo } from "./provider-logo";
import { RouteOptionPicker } from "./route-option-picker";
import dynamic from "next/dynamic";
import s from "./provider-workspace.module.css";

// The default view needs neither the advanced route editor nor the share dialog.
const RouteComparisonBoard = dynamic(() => import("./route-comparison-board").then(m => m.RouteComparisonBoard), {
  loading: () => <div className={s.notice} role="status">Loading route options…</div>,
});
const ComparisonShare = dynamic(() => import("./comparison-share").then(m => m.ComparisonShare));
type BoardProps = ComponentProps<typeof RouteComparisonBoard>;
type Pair = [string, string];
const currencyNames = new Intl.DisplayNames(["en"], { type: "currency" });
const flag = (code: string) => currencyFlagCode(code) ?? CURRENCY_HOME_COUNTRY[code]!;
const options = (codes: string[]) => Array.from(new Set(codes)).sort().map(value => ({
  value, flag: flag(value), label: currencyNames.of(value) ?? value,
}));

function QuoteControls({ input, routes, update, busy, refresh }: {
  input: QuoteInput; routes: ComparisonRoute[]; update: (route: ComparisonRoute) => void; busy: boolean; refresh: () => void;
}) {
  const { from, to, amount } = input;
  const reverse = routes.find(route => route.from === to && route.to === from);
  const destinations = routes.filter(route => route.from === from);
  return <div className={s.controls} role="group" aria-label="Comparison route">
    <div className={s.currency}>
      <span>{formatCurrencyMoney(Number(amount), from).replace(/\.00$/, "")}</span>
      <CurrencyPicker compact label="Send currency" align="start" value={from}
        options={options(routes.map(route => route.from))}
        onChange={code => {
          const route = routeForSource(routes, code, to);
          if (route) update(route);
        }} />
    </div>
    {reverse
      ? <button type="button" className={s.swap} aria-label="Swap currencies" onClick={() => update(reverse)}><ArrowLeftRight size={18} /></button>
      : <ArrowRight className={s.oneWay} size={18} aria-label="One-way comparison" />}
    <div className={s.currency}>
      <span>Receive in</span>
      <CurrencyPicker compact label="Receive currency" value={to} options={options(destinations.map(route => route.to))}
        onChange={code => {
          const route = destinations.find(item => item.to === code);
          if (route) update(route);
        }} />
    </div>
    <button type="button" className={s.update} disabled={busy} onClick={refresh} aria-label="Refresh comparison">
      <RefreshCw size={15} /><span>Refresh</span>
    </button>
  </div>;
}

function usePrices(input: QuoteInput, paused: boolean) {
  const query = priceQuery(input);
  const [revision, setRevision] = useState(0);
  const previousQuery = useRef(query);
  const key = query + "#" + revision;
  const [response, setResponse] = useState<{ key: string; data?: PriceCheckResult; comparing?: boolean; error?: string }>();
  useEffect(() => {
    if (paused || !query) return;
    const controller = new AbortController();
    const typing = previousQuery.current !== query;
    previousQuery.current = query;
    const timer = setTimeout(async () => {
      try {
        const data = await fetchPrices("/api/prices?" + query, controller.signal, first => {
          if (!controller.signal.aborted) setResponse({ key, data: first, comparing: true });
        });
        if (!controller.signal.aborted) setResponse({ key, data });
      } catch {
        if (!controller.signal.aborted) setResponse({ key, error: "Could not load prices. Try again." });
      }
    }, typing ? 140 : 0);
    return () => { clearTimeout(timer); controller.abort(); };
  }, [key, query, paused]);
  const current = response?.key === key ? response : undefined;
  return {
    data: current?.data, comparing: current?.comparing, busy: !!query && !current,
    error: !query ? "Enter a positive amount up to 100 billion." : current?.error,
    refresh: () => setRevision(n => n + 1),
  };
}

export function ProviderWorkspace({ routes: supported, guest = false, startingPair = defaultRoute, ...props }: BoardProps & {
  routes: ComparisonRoute[];
  guest?: boolean;
  startingPair?: ComparisonRoute;
}) {
  const [advanced, setAdvanced] = useState<BoardProps | null>(
    !guest && (props.initialProviders.some(Boolean) || props.initialRoute) ? props : null);
  const [input, setInput] = useState(() => comparisonInput(startingPair));
  const [unavailable, setUnavailable] = useState<string[]>([]);
  const [selection, setSelection] = useState<Pair>(guest ? props.initialProviders : ["", ""]);
  const [expanded, setExpanded] = useState(false);
  const [share, setShare] = useState<{ rows: PriceRow[]; checkedAt: string } | null>(null);
  const [all, setAll] = useState(false);
  const [search, setSearch] = useState("");
  const top = useRef<HTMLElement>(null);
  const { data, busy, comparing, error, refresh } = usePrices(input, !!advanced);
  const { from, to, amount, profile } = input;
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    if (!data) return;
    setNow(Date.now());
    const timer = window.setInterval(() => setNow(Date.now()), 15000);
    return () => window.clearInterval(timer);
  }, [data]);
  const quotes = priceView(data ?? null, now).quotes;
  const choices = pickTopComparisonRows(quotes.filter(row => row.profileAssessment?.priceApplicable !== false), Infinity);
  const routeId = from + to;
  const short = !!data && !comparing && choices.length < 2;
  useEffect(() => {
    if (short) setUnavailable(old => old.includes(routeId) ? old : [...old, routeId]);
    else if (data && !comparing) setUnavailable(old => old.includes(routeId) ? old.filter(id => id !== routeId) : old);
  }, [routeId, data, comparing, short]);
  const available = supported.filter(route => !unavailable.includes(route.from + route.to) || route.from + route.to === routeId);
  const alternative = available.find(r => r.from === from && r.to !== to) ?? available.find(r => r.from + r.to !== routeId);
  const preferred = selection.map(slug => choices.find(row => providerIdentity(row.providerSlug) === slug));
  const remaining = choices.filter(row => !preferred.includes(row));
  const rows = preferred.map(row => row ?? remaining.shift()).filter((row): row is PriceRow => !!row);
  const gap = comparisonGap(rows, to);
  const canShare = !comparing && rows.length === 2;
  const sameFeeCurrency = (rows[0]?.feeCurrency ?? from) === (rows[1]?.feeCurrency ?? from);
  const named = rows.map(r => providerIdentity(r.providerSlug));
  const compareDetails = (withPair: boolean) => {
    const known = withPair && named.every(slug => props.providers.some(p => p.value === slug));
    setAdvanced({ ...props,
      initialProviders: known ? [named[0]!, named[1]!] : ["", ""],
      initialCustomer: profile === "business" ? "business" : "individual",
      initialRoute: known ? { from: CURRENCY_HOME_COUNTRY[from]!, to: CURRENCY_HOME_COUNTRY[to]! } : undefined,
    });
    top.current?.scrollIntoView({ block: "start" });
  };
  function update(route: ComparisonRoute) {
    const next = comparisonInput(route);
    if (priceQuery(next) !== priceQuery(input)) { setShare(null); setExpanded(false); }
    if (next.from !== from || next.to !== to || next.profile !== profile || next.method !== input.method) setSelection(["", ""]);
    setInput(next);
  }
  const popular = PRESET_COMPARISONS.filter(p => available.some(r => r.from === p.from && r.to === p.to) && !unavailable.includes(p.from + p.to));
  const routes = all ? popular.filter(p =>
    [p.from, p.to, p.from + " " + p.to, ...p.previewProviders.map(x => x.name)].some(v => v.toLowerCase().includes(search.trim().toLowerCase()))) : popular.slice().sort((a, b) => Number(b.id === "usd-inr") - Number(a.id === "usd-inr")).slice(0, 3);
  const shareButton = <button className={s.share} disabled={!canShare} onClick={() => {
    if (data) setShare({ rows, checkedAt: data.generatedAt });
  }}><Share2 size={16} /> Share<span> comparison</span></button>;

  return <section ref={top} className={s.page}>
    {advanced ? <>
      <button className={s.link} onClick={() => setAdvanced(null)}><ArrowLeft size={16} /> Compare payouts</button>
      <CompareTypeTabs type="providers" />
      <RouteComparisonBoard {...advanced} />
    </> : <>
      <header className={s.title}><h1>Compare providers</h1>{shareButton}</header>
      <CompareTypeTabs type="providers" base={guest ? "/tools/compare" : "/app/compare"} />
      <FxTicker className="mb-3 sm:mb-4 aria-hidden:hidden" />
      {comparing && <p role="status">Checking more providers…</p>}
      <QuoteControls routes={available} input={input} update={update} busy={busy} refresh={refresh} />
      <div className={s.status}>
        {data?.generatedAt && <span><Clock3 size={14} /> Checked {new Date(data.generatedAt).toLocaleTimeString("en-US", {hour:"numeric",minute:"2-digit"})}</span>}
        {guest ? <Link className={s.link} href={"/prices?" + priceQuery(input)}>All transfer prices <ArrowRight size={14} /></Link>
          : <button className={s.link} onClick={() => compareDetails(false)}>All providers <ArrowRight size={14} /></button>}
      </div>
      {busy || error || rows.length < 2 ? <div className={s.notice} role="status">
        {busy || comparing ? "Checking provider prices…" : error || "Fewer than two providers have a current price for this route."}
        {short && alternative && <button className={s.link} onClick={() => update(alternative)}>Compare {alternative.from} → {alternative.to}</button>}
        {!busy && !comparing && priceQuery(input) && <button className={s.link} onClick={refresh}>Try again</button>}
      </div> : <>
        {selection.some((slug, i) => slug && !preferred[i]) &&
          <p className={s.substitution} role="status">A selected provider has no price for this route. Showing available providers.</p>}
        <div className={s.grid} style={{ "--columns": rows.length } as React.CSSProperties}>
          <ComparisonSummary
            context={<><Flag round size={18} code={flag(from)}/>{formatCurrencyMoney(Number(amount), from)} {from} <ArrowRight size={16}/><Flag round size={18} code={flag(to)}/>{to}</>}
            headline={gap?.winner != null ? <><em>{gap.amount}</em> more with {rows[gap.winner]!.providerName}</> : gap ? "Same estimated payout" : "Estimated payout"}
            detail={gap?.winner != null && sameFeeCurrency && rows[0]!.rate && rows[0]!.rate === rows[1]!.rate && (rows[gap.winner]!.feeAmount ?? Infinity) < (rows[1-gap.winner]!.feeAmount ?? 0)
              ? "Lower fee, same exchange rate." : undefined}
            cards={rows.map((row, index) => {
              const options = choices.filter(r => r === row || !rows.includes(r));
              return {
                label: "Recipient gets", value: formatCurrencyMoney(row.recipientAmount!, to), winner: gap?.winner === index,
                name: <RouteOptionPicker key={index} label={index ? "Second provider" : "First provider"}
                  hint={index === 0 ? <><span className="md:hidden">Select provider</span><span className="hidden md:inline">Select your own provider</span></> : undefined}
                  value={row.providerSlug} showCode={false} menuWidth={290}
                  options={options.map(r => ({ value: r.providerSlug, label: r.providerName }))}
                  renderMark={slug => {
                    const item = options.find(r => r.providerSlug === slug)!;
                    return <ProviderLogo slug={slug} name={item.providerName} src={item.logoUrl} size={25} />;
                  }}
                  onChange={value => {
                    const pair: Pair = [named[0]!, named[1] ?? ""];
                    pair[index] = providerIdentity(value);
                    setSelection(pair);
                  }} />
              };
            })} />
          <Metric score={row => sameFeeCurrency ? row.feeAmount : null} label="Transfer fee" rows={rows} render={row => row.feeAmount == null && !row.feeBreakdown ? "Confirm fee" : formatFeeAmountCell(row, from)} />
          <Metric label="Exchange rate" rows={rows} render={row => row.rate ? formatCurrencyRate(row.rate, to) : "Confirm rate"} />
          <Metric score={row => effectiveCostPct(row, Number(amount), data?.reference?.rate)} label="Total cost" rows={rows} render={row => {
            const cost = effectiveCostPct(row, Number(amount), data?.reference?.rate);
            return completePrice(row) && Number.isFinite(cost) ? cost.toFixed(2) + "%" : "Unconfirmed";
          }} />
          <Metric score={row => deliveryMinutes(providerDelivery(row))} label="Delivery" rows={rows} render={row => {
            const timing = providerDelivery(row);
            return <span title={timing ?? undefined}>{deliveryWindow(timing)?.label ?? "Check timing"}</span>;
          }} />
          <Metric label="Payment method" rows={rows} render={row => row.fundingLabel || row.paymentMethods?.length ? paymentMethodLabel(row) : "Confirm with provider"} />
          {to === "INR" && <Metric label="Remittance proof" rows={rows} render={row => row.profileAssessment?.payment?.receipt?.label ?? row.receipt} />}
          <Metric label="Price source" rows={rows} render={row => row.source.url ? <a href={row.source.url} target="_blank" rel="noreferrer">{priceLabel(row)}{"\u00a0↗"}</a> : priceLabel(row)} />
          <button className={s.disclose} aria-expanded={expanded} onClick={() => setExpanded(!expanded)}><ShieldCheck size={18}/>KYC &amp; limits <ChevronDown size={16} /></button>
          {expanded && <>
            <Metric label="Documents" rows={rows} render={row => row.profileAssessment?.documents.join(" ")} />
            <Metric label="Transfer limits" rows={rows} render={row => {
              const lines = providerFacts(row.providerSlug, { from, to })?.limits?.lines;
              if (lines?.length) {
                const summary = extractTransferLimits(lines, { from, to, amount: Number(amount) || undefined });
                const parts: string[] = [];
                if (summary.min) parts.push(`Min ${summary.min.formatted}`);
                if (summary.max) parts.push(`Max ${summary.max.formatted}${summary.max.qualifier ? ` ${summary.max.qualifier}` : ""}`);
                if (parts.length) return parts.join(" · ");
              }
              return row.profileAssessment?.limits;
            }} />
            {!guest && canShare && named.every(slug => props.providers.some(p => p.value === slug)) &&
              <button className={s.link} onClick={() => compareDetails(true)}>View full provider comparison <ArrowRight size={14} /></button>}
          </>}
        </div>
        {canShare && <div className={s.bottom}>{shareButton}</div>}
      </>}
      {share && <ComparisonShare input={input} {...share} close={() => setShare(null)} />}
      {popular.length > 0 && <section className={s.popular}>
        <header><h2>Popular comparisons</h2>{popular.length > 3 && <button className={s.link} aria-expanded={all} onClick={() => setAll(!all)}>{all ? "Show less" : "View all " + popular.length} <ArrowRight size={15} /></button>}</header>
        {all && <input type="search" value={search} onChange={e => setSearch(e.target.value)} aria-label="Search comparisons" placeholder="Search currency or provider" />}
        <div className={s.routes}>{routes.map(p => <button key={p.id} onClick={() => {
          update(available.find(r => r.from === p.from && r.to === p.to)!);
          setSelection([p.previewProviders[0].slug, p.previewProviders[1].slug]);
          top.current?.scrollIntoView({ block: "start" });
        }}>
          <span><Flag code={flag(p.from)} size={23} round /><Flag code={flag(p.to)} size={23} round /></span>
          <span>{p.from} → {p.to}<small>{p.previewProviders.map(x => x.name).join(" vs ")}</small></span>
        </button>)}</div>
        {!routes.length && <p>No matching routes.</p>}
      </section>}
    </>}
  </section>;
}

function Metric({ rows, label, render, score }: { rows: PriceRow[]; label: string; render: (row: PriceRow) => React.ReactNode; score?: (row: PriceRow) => number | null | undefined }) {
  const [a,b] = score && rows.every(completePrice) ? rows.map(score) : [];
  const best = a != null && b != null && Number.isFinite(a) && Number.isFinite(b) && a !== b ? (a < b ? 0 : 1) : undefined;
  return <ComparisonRow label={label} best={best} values={rows.map(row => render(row) || "Check with provider")} />;
}
