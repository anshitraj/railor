"use client";

import { useEffect, useRef, useState, type ComponentProps } from "react";
import { ArrowLeft, ArrowLeftRight, ArrowRight, Pencil, ShieldCheck, BriefcaseBusiness, ChevronDown, Clock3, Landmark, Share2, UserRound } from "lucide-react";
import { Flag } from "@railor/ui";
import type { PriceCheckResult, PriceRow } from "@railor/core";
import { PRESET_COMPARISONS, formatFeeAmountCell, paymentMethodLabel, pickTopComparisonRows } from "../../lib/compare-presets";
import { CURRENCY_HOME_COUNTRY } from "../../lib/price-destination";
import { comparisonGap, completePrice, methods, priceLabel, priceQuery, type QuoteInput } from "../../lib/provider-quote";
import { currencySymbol, formatCurrencyMoney, formatCurrencyRate } from "../../lib/format-provider-facts";
import { providerIdentity, shortApproxDelivery } from "../../lib/price-display";
import { fetchPrices } from "../../lib/price-stream";
import { priceView } from "../../lib/price-view";
import { deliveryMinutes, effectiveCostPct } from "../../lib/price-sort";
import { ComparisonSummary, ComparisonRow } from "./comparison-layout";
import { CompareTypeTabs } from "./compare-type-tabs";
import { ProviderLogo } from "./provider-logo";
import { RouteOptionPicker } from "./route-option-picker";
import { FxTicker } from "./fx-ticker";
import dynamic from "next/dynamic";
import s from "./provider-workspace.module.css";

// The default view needs neither the advanced route editor nor the share dialog.
const RouteComparisonBoard = dynamic(() => import("./route-comparison-board").then(m => m.RouteComparisonBoard), {
  loading: () => <div className={s.notice} role="status">Loading route options…</div>,
});
const ComparisonShare = dynamic(() => import("./comparison-share").then(m => m.ComparisonShare));
type BoardProps = ComponentProps<typeof RouteComparisonBoard>;
type Pair = [string, string];
const currencies = Object.keys(CURRENCY_HOME_COUNTRY).sort();
const currencyNames = new Intl.DisplayNames(["en"], { type: "currency" });
const compactRoutes = PRESET_COMPARISONS.filter(p => ["usd-inr", "inr-gbp", "eur-inr"].includes(p.id));
const initial: QuoteInput = { from: "USD", to: "INR", amount: "1000", profile: "business", method: "local_bank" };

function Currency({ code, label, change }: { code: string; label: string; change: (code: string) => void }) {
  return <span className={s.currency}>
    <Flag code={code.slice(0, 2)} size={21} round /> {code} <ChevronDown size={15} />
    <select aria-label={label} value={code} onChange={e => change(e.target.value)}>
      {currencies.map(value => <option key={value} value={value}>{value} · {currencyNames.of(value)}</option>)}
    </select>
  </span>;
}

function QuoteControls({ input, update, busy, refresh }: {
  input: QuoteInput; update: (input: QuoteInput) => void; busy: boolean; refresh: () => void;
}) {
  const [edit, setEdit] = useState(false);
  const [editing, setEditing] = useState(false);
  const { amount, from, to, profile, method } = input;
  const swap = () => update({ ...input, from: to, to: from });
  const value = editing || !amount || !Number.isFinite(Number(amount)) ? amount :
    Number(amount).toLocaleString("en-US", { maximumFractionDigits: 2 });
  const Account = profile === "business" ? BriefcaseBusiness : UserRound;
  return <form className={s.controls} onSubmit={e => { e.preventDefault(); refresh(); }}>
    <div className={s.send}>
      <span className={s.hint}>You send</span>
      <label className={s.amount} data-long={value.length > 7}>{currencySymbol(from)}
        <input aria-label="Amount to send" inputMode="decimal" value={value}
          onBlur={() => setEditing(false)}
          onChange={e => {
            const next = e.target.value.replaceAll(",", "");
            if (/^\d{0,12}(\.\d{0,2})?$/.test(next)) {
              setEditing(true);
              update({ ...input, amount: next });
            }
          }} />
      </label>
      <Currency code={from} label="Send currency" change={code => code === to ? swap() : update({ ...input, from: code })} />
    </div>
    <button type="button" className={s.swap} aria-label="Swap currencies" onClick={swap}><ArrowLeftRight size={18} /></button>
    <div className={s.receive}>
      <span className={s.hint}>Receive in</span>
      <Currency code={to} label="Receive currency" change={code => code === from ? swap() : update({ ...input, to: code })} />
      <span className={s.hint}>{currencyNames.of(to)}</span>
    </div>
    <button type="button" className={s.summary} aria-expanded={edit} onClick={() => setEdit(!edit)}>
      <Account size={16} /> {profile === "business" ? "Business" : "Personal"}
      <span>·</span><Landmark size={16} /> {to === "INR" ? methods[method] : "Sending"}
      <strong><Pencil size={15}/>{edit ? "Done" : "Edit"}</strong>
    </button>
    <div className={s.settings} data-open={edit}>
      <label><Account size={16} />
        <select aria-label="Account type" value={profile} onChange={e => {
          const next = e.target.value as QuoteInput["profile"];
          update({ ...input, profile: next, method: next === "business" ? "local_bank" : "transfer_service" });
        }}>
          <option value="business">Business</option><option value="personal">Personal</option>
        </select>
      </label>
      {to === "INR" && <label><Landmark size={16} />
        <select aria-label="Payment method" value={method} onChange={e => update({ ...input, method: e.target.value as QuoteInput["method"] })}>
          {Object.entries(methods).map(([key, name]) => <option key={key} value={key}>{name}</option>)}
        </select>
      </label>}
    </div>
    <button type="submit" className={s.update} disabled={busy || !priceQuery(input)}>Update</button>
  </form>;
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

export function ProviderWorkspace(props: BoardProps) {
  const [advanced, setAdvanced] = useState<BoardProps | null>(
    props.initialProviders.some(Boolean) || props.initialRoute ? props : null);
  const [input, setInput] = useState(initial);
  const [selection, setSelection] = useState<Pair>(["", ""]);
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
  function update(next: QuoteInput) {
    if (priceQuery(next) !== priceQuery(input)) { setShare(null); setExpanded(false); }
    if (next.from !== from || next.to !== to || next.profile !== profile || next.method !== input.method) setSelection(["", ""]);
    setInput(next);
  }
  const routes = all ? PRESET_COMPARISONS.filter(p =>
    [p.from, p.to, p.from + " " + p.to, ...p.previewProviders.map(x => x.name)].some(v => v.toLowerCase().includes(search.trim().toLowerCase()))) : compactRoutes;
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
      <CompareTypeTabs type="providers" />
      <FxTicker className="mb-3 sm:mb-4 aria-hidden:hidden" />
      {comparing && <p role="status">Checking more providers…</p>}
      <QuoteControls input={input} update={update} busy={busy} refresh={refresh} />
      <div className={s.status}>
        {data?.generatedAt && <span><Clock3 size={14} /> Checked {new Date(data.generatedAt).toLocaleTimeString("en-US", {hour:"numeric",minute:"2-digit"})}</span>}
        <button className={s.link} onClick={() => compareDetails(false)}>All providers <ArrowRight size={14} /></button>
      </div>
      {busy || error || !rows.length ? <div className={s.notice} role="status">
        {busy ? "Checking provider prices…" : error || "No payout estimates for this route. Try a different payment method or currency."}
        {!busy && priceQuery(input) && <button className={s.link} onClick={refresh}>Try again</button>}
      </div> : <>
        {selection.some((slug, i) => slug && !preferred[i]) &&
          <p className={s.substitution} role="status">A selected provider has no price for this route. Showing available providers.</p>}
        <div className={s.grid} style={{ "--columns": rows.length } as React.CSSProperties}>
          <ComparisonSummary
            context={<><Flag round size={18} code={CURRENCY_HOME_COUNTRY[from]!}/>{formatCurrencyMoney(Number(amount), from)} {from} <ArrowRight size={16}/><Flag round size={18} code={CURRENCY_HOME_COUNTRY[to]!}/>{to}</>}
            headline={gap?.winner != null ? <><em>{gap.amount}</em> more with {rows[gap.winner]!.providerName}</> : gap ? "Same estimated payout" : "Estimated payout"}
            detail={gap?.winner != null && sameFeeCurrency && rows[0]!.rate && rows[0]!.rate === rows[1]!.rate && (rows[gap.winner]!.feeAmount ?? Infinity) < (rows[1-gap.winner]!.feeAmount ?? 0)
              ? "Lower fee, same exchange rate." : undefined}
            cards={rows.map((row, index) => {
              const options = choices.filter(r => r === row || !rows.includes(r));
              return {
                label: "Recipient gets", value: formatCurrencyMoney(row.recipientAmount!, to), winner: gap?.winner === index,
                name: <RouteOptionPicker key={index} label={index ? "Second provider" : "First provider"}
                  value={row.providerSlug} placeholder="Top available provider" showCode={false} menuWidth={290}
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
          <Metric score={row => deliveryMinutes(row.delivery)} label="Delivery" rows={rows} render={row => row.delivery ? <span title={row.delivery}>{shortApproxDelivery(row.delivery)}</span> : row.profileAssessment?.payment?.delivery?.label} />
          <Metric label="Payment method" rows={rows} render={row => row.fundingLabel || row.paymentMethods?.length ? paymentMethodLabel(row) : "Confirm with provider"} />
          {to === "INR" && <Metric label="Remittance proof" rows={rows} render={row => row.profileAssessment?.payment?.receipt?.label ?? row.receipt} />}
          <Metric label="Price source" rows={rows} render={row => row.source.url ? <a href={row.source.url} target="_blank" rel="noreferrer">{priceLabel(row)}{"\u00a0↗"}</a> : priceLabel(row)} />
          <button className={s.disclose} aria-expanded={expanded} onClick={() => setExpanded(!expanded)}><ShieldCheck size={18}/>KYC &amp; limits <ChevronDown size={16} /></button>
          {expanded && <>
            <Metric label="Documents" rows={rows} render={row => row.profileAssessment?.documents.join(" ")} />
            <Metric label="Transfer limits" rows={rows} render={row => row.profileAssessment?.limits} />
            {canShare && named.every(slug => props.providers.some(p => p.value === slug)) &&
              <button className={s.link} onClick={() => compareDetails(true)}>View full provider comparison <ArrowRight size={14} /></button>}
          </>}
        </div>
        {!comparing && rows.length === 1 && <p className={s.notice}>Only one provider has a price for this selection.</p>}
        {canShare && <div className={s.bottom}>{shareButton}</div>}
      </>}
      {share && <ComparisonShare input={input} {...share} close={() => setShare(null)} />}
      <section className={s.popular}>
        <header><h2>Popular comparisons</h2><button className={s.link} aria-expanded={all} onClick={() => setAll(!all)}>{all ? "Show less" : "View all " + PRESET_COMPARISONS.length} <ArrowRight size={15} /></button></header>
        {all && <input type="search" value={search} onChange={e => setSearch(e.target.value)} aria-label="Search comparisons" placeholder="Search currency or provider" />}
        <div className={s.routes}>{routes.map(p => <button key={p.id} onClick={() => {
          update({ ...input, from: p.from, to: p.to, amount: String(p.amount), profile: "personal", method: "transfer_service" });
          setSelection([p.previewProviders[0].slug, p.previewProviders[1].slug]);
          top.current?.scrollIntoView({ block: "start" });
        }}>
          <span><Flag code={p.from.slice(0,2)} size={23} round /><Flag code={p.to.slice(0,2)} size={23} round /></span>
          <span>{p.from} → {p.to}<small>{p.previewProviders.map(x => x.name).join(" vs ")}</small></span>
        </button>)}</div>
        {!routes.length && <p>No matching routes.</p>}
      </section>
    </>}
  </section>;
}

function Metric({ rows, label, render, score }: { rows: PriceRow[]; label: string; render: (row: PriceRow) => React.ReactNode; score?: (row: PriceRow) => number | null | undefined }) {
  const [a,b] = score && rows.every(completePrice) ? rows.map(score) : [];
  const best = a != null && b != null && Number.isFinite(a) && Number.isFinite(b) && a !== b ? (a < b ? 0 : 1) : undefined;
  return <ComparisonRow label={label} best={best} values={rows.map(row => render(row) || "Check with provider")} />;
}
