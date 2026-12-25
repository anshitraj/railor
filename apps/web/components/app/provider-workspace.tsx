"use client";

import { useEffect, useRef, useState, type ComponentProps } from "react";
import Link from "next/link";
import { ArrowLeft, ArrowLeftRight, ArrowRight, RefreshCw, ShieldCheck, ChevronDown, Clock3, Share2 } from "lucide-react";
import { Flag, currencyFlagCode } from "@railor/ui";
import type { PriceCheckResult, PriceRow } from "@railor/core";
import { PRESET_COMPARISONS, formatFeeAmountCell, paymentMethodLabel } from "../../lib/compare-presets";
import { CURRENCY_HOME_COUNTRY, defaultAmountForCurrency } from "../../lib/price-destination";
import { transferAmount } from "../../lib/transfer-amount";
import { comparisonGap, completePrice, matchesComparison, methods, priceLabel, priceQuery, receivingInIndia, type QuoteInput } from "../../lib/provider-quote";
import { comparisonFeeSchedules, comparisonOptions, chooseComparison, fxCostLabel, isPublishedFee, selectableFees } from "../../lib/comparison-options";
import { currentReference, nextPriceExpiry } from "../../lib/price-view";
import { extractTransferLimits, formatCurrencyMoney, formatCurrencyRate } from "../../lib/format-provider-facts";
import { providerFacts } from "../../lib/provider-facts";
import { deliveryDuration, providerDelivery } from "../../lib/delivery-window";
import { providerIdentity } from "../../lib/price-display";
import { fetchPrices } from "../../lib/price-stream";
import { deliveryMinutes, effectiveCostPct } from "../../lib/price-sort";
import { ComparisonSummary, ComparisonRow } from "./comparison-layout";
import { CompareTypeTabs } from "./compare-type-tabs";
import { comparisonInput, comparisonMenuRoutes, defaultRoute, routeForSource, type ComparisonRoute } from "../../lib/comparison-routes";
import { CurrencyPicker } from "../price/currency-picker";
import { BankRatePanel } from "./bank-rate-panel";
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

function QuoteControls({ input, routes, update, edit, busy, refresh }: {
  input: QuoteInput; routes: ComparisonRoute[]; update: (route: ComparisonRoute) => void;
  edit: (input: QuoteInput) => void; busy: boolean; refresh: () => void;
}) {
  const { from, to, amount } = input;
  const reverse = routes.find(route => route.from === to && route.to === from);
  const destinations = routes.filter(route => route.from === from);
  const receiving = receivingInIndia(input);
  return <>
    <div className={s.profiles} role="group" aria-label="Transfer type">
      <button type="button" aria-pressed={input.profile === "personal"}
        onClick={() => edit({ ...input, profile: "personal", direction: "send", method: "any" })}>Personal</button>
      <button type="button" aria-pressed={input.profile === "business" && !receiving}
        onClick={() => edit({ ...input, profile: "business", direction: "send", method: "any" })}>Business send</button>
      {to === "INR" && <button type="button" aria-pressed={receiving}
        onClick={() => { if (!receiving) edit({ ...input, profile: "business", direction: "receive", method: "local_bank" }); }}>Business receive</button>}
      {receiving && <div className={s.receiving}>
        <select value={input.profile} aria-label="Receive as"
          onChange={e => edit({ ...input, profile: e.target.value as QuoteInput["profile"], direction: "receive" })}>
          <option value="business">Company</option>
          <option value="freelancer">Freelancer</option>
          <option value="sole_proprietor">Sole proprietor</option>
        </select>
        <select value={input.method} aria-label="Payer method"
          onChange={e => edit({ ...input, method: e.target.value as QuoteInput["method"], direction: "receive" })}>
          {Object.entries(methods).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </select>
      </div>}
    </div>
    <div className={s.controls} role="group" aria-label="Comparison route">
    <div className={s.currency}>
      <input aria-label="Send amount" inputMode="decimal" value={amount} maxLength={14} className={s.sendAmount}
        onChange={e => edit({ ...input, amount: transferAmount(e.target.value) })} />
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
    <button type="button" className={s.update} disabled={busy || !priceQuery(input)} onClick={refresh} aria-label="Refresh comparison">
      <RefreshCw size={15} /><span>Refresh</span>
    </button>
  </div></>;
}

function usePrices(input: QuoteInput, paused: boolean) {
  const query = priceQuery(input);
  const [revision, setRevision] = useState(0);
  const previousQuery = useRef(query);
  const completed = useRef<{ query: string; data: PriceCheckResult } | null>(null);
  const key = query + "#" + revision;
  const [response, setResponse] = useState<{ key: string; data?: PriceCheckResult; comparing?: boolean; error?: string; retry?: boolean }>();
  useEffect(() => {
    if (paused || !query) return;
    const controller = new AbortController();
    let active = true;
    const typing = previousQuery.current !== query;
    previousQuery.current = query;
    if (typing) completed.current = null;
    const timer = setTimeout(async () => {
      const deadline = setTimeout(() => controller.abort(), 25_000);
      try {
        const data = await fetchPrices("/api/prices?" + query + "&view=quick&intent=compare" + (revision && !typing ? "&fresh=1" : ""), controller.signal, first => {
          if (!controller.signal.aborted && matchesComparison(first, input)) setResponse({ key, data: first, comparing: true });
        });
        if (!matchesComparison(data, input)) throw new Error("Mismatched transfer");
        controller.signal.throwIfAborted();
        completed.current = { query, data };
        setResponse({ key, data });
      } catch {
        if (!active) return;
        const last = completed.current;
        // A preview is never a completed check. Only reuse an earlier full result
        // for this same transfer, subject to the usual per-price expiry checks.
        setResponse(last?.query === query && matchesComparison(last.data, input)
          ? { key, data: last.data, retry: true }
          : { key, error: "Could not load prices. Try again." });
      } finally {
        clearTimeout(deadline);
      }
    }, typing ? 400 : 0);
    return () => { active = false; clearTimeout(timer); controller.abort(); };
  }, [key, query, paused]);
  const current = response?.key === key ? response : undefined;
  return {
    data: current?.data, retry: current?.retry, comparing: current?.comparing, busy: !!query && !current,
    error: !query && input.amount.includes(",") ? "Use a decimal point for cents, for example 12.50." : !query ? "Enter an amount above zero and up to 1 billion, with at most two decimal places." : current?.error,
    refresh: () => setRevision(n => n + 1),
  };
}

export function ProviderWorkspace({ routes: supported, guest = false, startingPair = defaultRoute, initialInput, ...props }: BoardProps & {
  routes: ComparisonRoute[];
  guest?: boolean;
  startingPair?: ComparisonRoute;
  initialInput?: QuoteInput;
}) {
  const [advanced, setAdvanced] = useState<BoardProps | null>(
    !guest && props.initialRoute ? props : null);
  const [input, setInput] = useState(() => initialInput ?? comparisonInput(startingPair));
  const [selection, setSelection] = useState<Pair>(() =>
    [providerIdentity(props.initialProviders[0]), providerIdentity(props.initialProviders[1])]);
  const [expanded, setExpanded] = useState(false);
  const [share, setShare] = useState<{ rows: PriceRow[]; checkedAt: string } | null>(null);
  const [all, setAll] = useState(false);
  const [search, setSearch] = useState("");
  const top = useRef<HTMLElement>(null);
  const { data, busy, comparing, retry, error, refresh } = usePrices(input, !!advanced);
  const { from, to, amount, profile } = input;
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    if (!data) return;
    let timer: number;
    function updateTime() {
      const at = Date.now();
      setNow(at);
      const expiry = nextPriceExpiry(data!, at);
      if (Number.isFinite(expiry)) timer = window.setTimeout(updateTime, Math.min(expiry - at + 1, 2147483647));
    }
    updateTime();
    return () => window.clearTimeout(timer);
  }, [data]);
  const choices = comparisonOptions(data, input, now);
  const fees = selectableFees(data, input, now, choices);
  const reference = currentReference(data?.reference, now);
  const { rows, substituted, menu, comparingFees } = chooseComparison(choices, fees, selection);
  const limit = !comparing && !retry && data?.unavailable?.find(item => item.amountLimit &&
    (choices.length < 2 || selection.includes(providerIdentity(item.providerSlug))) &&
    !menu.some(row => providerIdentity(row.providerSlug) === providerIdentity(item.providerSlug)));
  const gap = comparisonGap(rows, to);
  const canShare = !comparing && !retry && gap !== null;
  const schedules = !comparing && !gap ? comparisonFeeSchedules(data, input, now, [...choices, ...rows])
    .filter(f => choices.length < 2 || fees.some(r => providerIdentity(r.providerSlug) === f.slug)) : [];
  const sameFeeCurrency = (rows[0]?.feeCurrency ?? from) === (rows[1]?.feeCurrency ?? from);
  const named = rows.map(r => providerIdentity(r.providerSlug));
  const compareDetails = (withPair: boolean) => {
    const known = withPair && named.length === 2 && named.every(slug => props.providers.some(p => p.value === slug));
    setAdvanced({ ...props,
      initialProviders: known ? [named[0]!, named[1]!] : selection.map(slug =>
        props.providers.some(p => p.value === slug) ? slug : "") as Pair,
      initialCustomer: profile === "business" ? "business" : "individual",
      initialRoute: known ? { from: CURRENCY_HOME_COUNTRY[from]!, to: CURRENCY_HOME_COUNTRY[to]! } : undefined,
    });
    top.current?.scrollIntoView({ block: "start" });
  };
  function edit(next: QuoteInput) {
    if (priceQuery(next) !== priceQuery(input)) { setShare(null); setExpanded(false); }
    if (next.from !== from || next.to !== to || next.profile !== profile || next.method !== input.method || next.direction !== input.direction) setSelection(["", ""]);
    setInput(next);
  }
  function update(route: ComparisonRoute) {
    const next = comparisonInput(route);
    if (route.from === from) next.amount = amount;
    if (input.direction) {
      next.direction = route.to === "INR" ? input.direction : "send";
      next.profile = next.direction === "send" && profile !== "personal" ? "business" : profile;
      next.method = next.direction === "receive" ? input.method : "any";
    }
    edit(next);
  }
  const available = comparisonMenuRoutes(supported);
  if (!available.some(r => r.from === from && r.to === to)) available.push({ from, to, profile });
  const popular = PRESET_COMPARISONS.filter(p => supported.some(r => r.from === p.from && r.to === p.to));
  const routes = all ? popular.filter(p =>
    [p.from, p.to, p.from + " " + p.to, currencyNames.of(p.from), currencyNames.of(p.to)].some(v => v?.toLowerCase().includes(search.trim().toLowerCase()))) : popular.slice().sort((a, b) => Number(b.id === "usd-inr") - Number(a.id === "usd-inr")).slice(0, 3);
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
      <QuoteControls routes={available} input={input} update={update} edit={edit} busy={busy || !!comparing} refresh={refresh} />
      <div className={s.status}>
        {data?.generatedAt && <span><Clock3 size={14} /> Checked {new Date(data.generatedAt).toLocaleTimeString("en-US", {hour:"numeric",minute:"2-digit"})}</span>}
        {guest ? priceQuery(input) && <Link className={s.link} href={"/prices?" + priceQuery(input)}>All transfer prices <ArrowRight size={14} /></Link>
          : <button className={s.link} onClick={() => compareDetails(false)}>All providers <ArrowRight size={14} /></button>}
      </div>
      {retry && <p className={s.substitution} role="status">Refresh failed. Only unexpired prices from the previous check are shown.</p>}
      {busy || error || !rows.length ? <div className={s.notice} role="status">
        {busy || comparing ? "Checking provider prices…" : error || (limit && limit.reason) || (schedules.length
          ? "The providers publish fees but haven’t confirmed a payout for this transfer."
          : "No current provider price for this transfer. Try another amount or transfer type.")}
        {!busy && !comparing && !error && reference && <p>
          {formatCurrencyMoney(Number(amount) * reference.rate, to)} before fees · {reference.source}
        </p>}
        {!busy && !comparing && priceQuery(input) && <button className={s.link} onClick={refresh}>Try again</button>}
      </div> : <>
        {limit ? <p className={s.substitution} role="status">{limit.reason}</p> : substituted && !comparing &&
          <p className={s.substitution} role="status">A selected provider has no price for this route. Showing available providers.</p>}
        <div className={s.grid}>
          <ComparisonSummary
            context={<><Flag round size={18} code={flag(from)}/>{formatCurrencyMoney(Number(amount), from)} {from} <ArrowRight size={16}/><Flag round size={18} code={flag(to)}/>{to}</>}
            headline={comparingFees ? (rows.some(fxCostLabel) ? "Published costs" : "Published transfer fees") : gap?.winner != null ? <><em>{gap.amount}</em> more with {rows[gap.winner]!.providerName}</> : gap ? "Same estimated payout" : rows.length === 1 ? "One provider responded" : "Provider rates and fees"}
            detail={comparingFees ? "These charges exclude any unquoted FX costs and bank deductions. The final payout depends on the provider’s rate and payment method."
              : !rows.every(completePrice) ? "Some costs or account terms are unconfirmed. Only complete payouts qualify for a savings comparison."
              : rows.length === 2 && !gap ? "Payment methods differ. Compare the fees and delivery options for each method."
              : gap?.winner != null && sameFeeCurrency && rows[0]!.rate && rows[0]!.rate === rows[1]!.rate && (rows[gap.winner]!.feeAmount ?? Infinity) < (rows[1-gap.winner]!.feeAmount ?? 0)
              ? "Lower fee, same exchange rate." : undefined}
            cards={rows.map((row, index) => {
              const options = menu.filter(r => r === row || !rows.includes(r));
              return {
                label: comparingFees ? (fxCostLabel(row) ?? "Transfer fee") : completePrice(row) ? "Recipient gets" : row.feeAmount == null ? "Before fees" : "Indicative amount",
                value: comparingFees ? row.feeAmount == null ? "Unquoted" : formatFeeAmountCell(row, from)
                  : formatCurrencyMoney(row.recipientAmount!, to), winner: gap?.winner === index,
                name: <RouteOptionPicker key={index} label={index ? "Second provider" : "First provider"}
                  hint={index === 0 ? <><span className="md:hidden">Select provider</span><span className="hidden md:inline">Select your own provider</span></> : undefined}
                  value={row.providerSlug} showCode={false} menuWidth={290}
                  options={options.map(r => ({ value: r.providerSlug, label: r.providerName + (isPublishedFee(r) && r !== row ? " · " + (fxCostLabel(r) ?? "Fee") : "") }))}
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
          {comparingFees ? <Metric label="Fee terms" rows={rows} render={row =>
            row.feeBreakdown || (row.feeAmount == null ? "Fee not published" : "Included in the quoted transfer")} /> :
          <Metric score={row => sameFeeCurrency ? row.feeAmount : null} label={rows.every(completePrice) ? "Transfer fee" : "Known fees"}
            rows={rows} render={row => row.feeAmount == null && !row.feeBreakdown ? "Confirm fee" :
              <span title={row.feeBreakdown ?? undefined}>{formatFeeAmountCell(row, from)}</span>} />}
          <Metric label="Exchange rate" rows={rows} render={row => row.rate ? formatCurrencyRate(row.rate, to) : "Confirm rate"} />
          <Metric score={row => effectiveCostPct(row, Number(amount), reference?.rate)} label="Total cost" rows={rows} render={row => {
            const cost = effectiveCostPct(row, Number(amount), reference?.rate);
            return completePrice(row) && Number.isFinite(cost) ? cost.toFixed(2) + "%" : "Unconfirmed";
          }} />
          <Metric score={row => comparingFees ? null : deliveryMinutes(providerDelivery(row, providerFacts(row.providerSlug, { from, to })?.delivery?.label))} label="Delivery" rows={rows} render={row => {
            const timing = providerDelivery(row, providerFacts(row.providerSlug, { from, to })?.delivery?.label);
            return <span>{deliveryDuration(timing) ?? "Timing not published"}</span>;
          }} />
          <Metric label="Payment method" rows={rows} render={row => row.fundingLabel || row.paymentMethods?.length ? paymentMethodLabel(row) : "Confirm with provider"} />
          {rows.some(row => row.observedMethods?.payOut) && <Metric label="Recipient method" rows={rows}
            render={row => row.observedMethods?.payOut?.replaceAll("_", " ").toLowerCase().replace(/^./, letter => letter.toUpperCase())} />}
          {rows.some(row => row.missing?.length) && <Metric label="To confirm" rows={rows}
            render={row => row.missing?.[0] ?? (completePrice(row) ? "Final price at checkout" : "Account terms")} />}
          {to === "INR" && <Metric label="Remittance proof" rows={rows} render={row => row.profileAssessment?.payment?.receipt?.label ?? row.receipt} />}
          <Metric label="Price source" rows={rows} render={row => row.source.url ? <a href={row.source.url} target="_blank" rel="noreferrer">{fxCostLabel(row) ?? (isPublishedFee(row) ? "Published fee" : priceLabel(row))}{"\u00a0↗"}</a> : priceLabel(row)} />
          <button className={s.disclose} aria-expanded={expanded} onClick={() => setExpanded(!expanded)}><ShieldCheck size={18}/>KYC &amp; limits <ChevronDown size={16} /></button>
          {expanded && <>
            <Metric label="Documents" rows={rows} render={row => row.profileAssessment?.documents?.join(" ")} />
            <Metric label="Transfer limits" rows={rows} render={row => {
              const lines = providerFacts(row.providerSlug, { from, to, profile })?.limits?.lines;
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
      {!!schedules.length && <PublishedFees key={priceQuery(input)} schedules={schedules}
        choices={fees} select={slug => { setSelection([named[0] ?? "", slug]); top.current?.scrollIntoView({ block: "start" }); }} />}
      <BankRatePanel from={from} to={to} business={profile === "business"}
        estimate={data && !busy && !comparing && !retry && !error ? { result: data, input } : undefined} />
      {share && canShare && <ComparisonShare input={input} {...share} close={() => setShare(null)} />}
      {popular.length > 0 && <section className={s.popular}>
        <header><h2>Popular comparisons</h2>{popular.length > 3 && <button className={s.link} aria-expanded={all} onClick={() => setAll(!all)}>{all ? "Show less" : "View all " + popular.length} <ArrowRight size={15} /></button>}</header>
        {all && <input type="search" value={search} onChange={e => setSearch(e.target.value)} aria-label="Search comparisons" placeholder="Search currencies" />}
        <div className={s.routes}>{routes.map(p => <button key={p.id} onClick={() => {
          edit(comparisonInput(supported.find(r => r.from === p.from && r.to === p.to)!));
          setSelection(["", ""]);
          top.current?.scrollIntoView({ block: "start" });
        }}>
          <span><Flag code={flag(p.from)} size={23} round /><Flag code={flag(p.to)} size={23} round /></span>
          <span>{p.from} → {p.to}<small>{formatCurrencyMoney(defaultAmountForCurrency(p.from), p.from, { trimZeroCents: true })} {p.from}</small></span>
        </button>)}</div>
        {!routes.length && <p>No matching routes.</p>}
      </section>}
    </>}
  </section>;
}

function PublishedFees({ schedules, choices, select }: {
  schedules: ReturnType<typeof comparisonFeeSchedules>; choices: PriceRow[]; select: (slug: string) => void;
}) {
  const [all, setAll] = useState(false);
  return <section className={s.fees} aria-label="Published transfer fees">
    <h2>Published transfer fees</h2>
    <p>Confirm the exchange rate, extra charges and account requirements with each provider.</p>
    {(all ? schedules : schedules.slice(0, 4)).map(fee => <details key={fee.slug}>
      <summary>
        <ProviderLogo slug={fee.slug} name={fee.name} size={30} />
        <strong>{fee.name}{fee.fxLabel && " · " + fee.fxLabel}</strong>
        <span>{/^from\b/i.test(fee.terms ?? "") && "From "}{formatCurrencyMoney(fee.amount, fee.currency)}</span>
        <ChevronDown size={15} aria-hidden />
      </summary>
      <div>
        {fee.terms && <p>{fee.terms}</p>}
        {choices.some(row => providerIdentity(row.providerSlug) === fee.slug) &&
          <button type="button" className={s.link} onClick={() => select(fee.slug)}>Compare {fee.name} {fee.margin ? "margin" : "fee"} <ArrowRight size={14} /></button>}
        {fee.missing && <p>Still to confirm · {fee.missing}</p>}
        <a href={fee.url} target="_blank" rel="noreferrer">{fee.name} pricing ↗</a> · Recorded <time dateTime={fee.date}>{fee.date}</time>
      </div>
    </details>)}
    {schedules.length > 4 && <button type="button" className={s.link} aria-expanded={all} onClick={() => setAll(!all)}>
      {all ? "Show fewer providers" : "See all " + schedules.length + " fee schedules"}
    </button>}
  </section>;
}

function Metric({ rows, label, render, score }: { rows: PriceRow[]; label: string; render: (row: PriceRow) => React.ReactNode; score?: (row: PriceRow) => number | null | undefined }) {
  const [a,b] = score && rows.every(completePrice) ? rows.map(score) : [];
  const best = a != null && b != null && Number.isFinite(a) && Number.isFinite(b) && a !== b ? (a < b ? 0 : 1) : undefined;
  return <ComparisonRow label={label} best={best} values={rows.map(row => render(row) || "Check with provider")} />;
}
