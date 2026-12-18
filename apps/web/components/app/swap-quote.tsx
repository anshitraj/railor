"use client";

import { amountEditDelay, fetchPrices } from "../../lib/price-stream";
import { useQuoteState, type InitialQuote } from "../price/use-quote-state";
import { createComparisonTracker } from "../../lib/comparison-tracking";

import { comparisonResult, providerResult, recentComparisons, type ResultSummary } from "../../lib/recent-views";
import { HistoryScope, useRecordResult } from "./result-history";

import Link from "next/link";
import { contextForDirection, contextForPair, countryCurrency, CURRENCY_HOME_COUNTRY, defaultAmountForCurrency, pairForSender, presetsForCurrency } from "../../lib/price-destination";
import { ArrowDownToLine, ArrowUpFromLine } from "lucide-react";
import { profiles, QuotePicker } from "./quote-picker";

import { PairActions, SavedPairsStrip, TransferBookmarkButton } from "../price/pair-actions";
import { DeferredGuides } from "../marketing/guides/deferred-guides";
import type { Plan } from "../../lib/plans";
import { savedProviderSlug } from "../../lib/saved-transfer";
import { goHref } from "../../lib/provider-go";
import type { SavedPair } from "../../lib/saved-pairs";
import { useCallback, useContext, useEffect, useRef, useState } from "react";
import { motion, useReducedMotion } from "motion/react";
import { ArrowDownUp, ArrowLeftRight, ArrowUpRight, ChevronDown, Info, LoaderCircle, LockKeyhole, RefreshCw, Search, ShieldCheck, TriangleAlert } from "lucide-react";
import type { CustomerContext, PriceBasis, PriceCheckResult, PriceRow, RowWebCheck } from "@railor/core";
import { Flag, cn, type PickerOption } from "@railor/ui";
import { fallbackFill } from "../marketing/logo-fallback";
import { ProviderLogo } from "./provider-logo";
import { ProviderWordmark } from "./provider-wordmark";
import { connectionProviderSlug, priceSourceTime } from "../../lib/connection-navigation";
import dynamic from "next/dynamic";
import type { ProviderQuoteAdvice } from "./price-provider-browser";
import { providerLink, providerSite } from "../../lib/provider-sites";
import { AmountInput, QuoteAmount, RollingCost, RollingNumber, RollingRate } from "../price/animated-amount";
import { CurrencyPicker } from "../price/currency-picker";
import { CardPricingComingSoon } from "../price/pay-method-select";
import { contextParams, priceResponseMatches } from "../../lib/price-response";
import { isCashFirstProvider, priceRowKey, providerIdentity } from "../../lib/price-display";
import { deliveryMinutes, hasMissingFee, isFxOnlyReference } from "../../lib/price-sort";
import { providerFacts } from "../../lib/provider-facts";
import { priceView, nextPriceExpiry } from "../../lib/price-view";
import { benchmarkCost, formatBenchmarkCost } from "../../lib/price-cost";
import { feeMoney, formatProviderFee, isUnquotedFxSpread } from "../../lib/fee-level";
import { PriceModeTabs } from "./price-panels";
import { useBankWires } from "../price/use-bank-wires";
import { wireKey } from "../../lib/bank-tt";
import styles from "./price-check.module.css";
import priceStyles from "../price/price.module.css";

/**
 * A swap-style live quote: pick what you send and what they receive, and
 * every provider's price streams in, re-quoted every REFRESH_SECONDS. The
 * best actionable price is selected by default; any row can be picked.
 * Every number keeps its basis label — a published schedule or a market
 * estimate is never dressed up as a live quote.
 */

// Let the transfer form become interactive while the results panel and
// provider details load in parallel with the first quote.
const PriceProviderBrowser = dynamic(() => import("./price-provider-browser").then(m => m.PriceProviderBrowser), {
  loading: () => <div role="status" className="min-h-48 py-6 text-sm">Loading provider details…</div>,
});

const REFRESH_SECONDS = 60;
/** A tab left open and untouched stops re-quoting: each quote costs server time. The refresh button still works. */
const IDLE_AFTER_MS = 10 * 60_000;
const ACCOUNT_QUOTE_SLUGS = new Set(["wise", "airwallex", "xflow", "dlocal"]);

const SENDER_COUNTRIES: Array<{ code: string; name: string }> = [
  { code: "US", name: "United States" },
  { code: "GB", name: "United Kingdom" },
  { code: "DE", name: "Germany" },
  { code: "FR", name: "France" },
  { code: "ES", name: "Spain" },
  { code: "IT", name: "Italy" },
  { code: "NL", name: "Netherlands" },
  { code: "IE", name: "Ireland" },
  { code: "BE", name: "Belgium" },
  { code: "PT", name: "Portugal" },
  { code: "AT", name: "Austria" },
  { code: "FI", name: "Finland" },
  { code: "EE", name: "Estonia" },
  { code: "LT", name: "Lithuania" },
  { code: "LV", name: "Latvia" },
  { code: "HR", name: "Croatia" },
  { code: "SK", name: "Slovakia" },
  { code: "SI", name: "Slovenia" },
  { code: "LU", name: "Luxembourg" },
  { code: "CY", name: "Cyprus" },
  { code: "MT", name: "Malta" },
  { code: "CA", name: "Canada" },
  { code: "AU", name: "Australia" },
  { code: "NZ", name: "New Zealand" },
  { code: "AE", name: "UAE" },
  { code: "SA", name: "Saudi Arabia" },
  { code: "QA", name: "Qatar" },
  { code: "KW", name: "Kuwait" },
  { code: "BH", name: "Bahrain" },
  { code: "OM", name: "Oman" },
  { code: "SG", name: "Singapore" },
  { code: "HK", name: "Hong Kong" },
  { code: "CH", name: "Switzerland" },
  { code: "PL", name: "Poland" },
  { code: "CZ", name: "Czechia" },
  { code: "HU", name: "Hungary" },
  { code: "RO", name: "Romania" },
  { code: "BG", name: "Bulgaria" },
  { code: "GR", name: "Greece" },
  { code: "SE", name: "Sweden" },
  { code: "NO", name: "Norway" },
  { code: "DK", name: "Denmark" },
  { code: "IS", name: "Iceland" },
  { code: "RS", name: "Serbia" },
  { code: "AL", name: "Albania" },
  { code: "GE", name: "Georgia" },
  { code: "AM", name: "Armenia" },
  { code: "AZ", name: "Azerbaijan" },
  { code: "UA", name: "Ukraine" },
  { code: "KZ", name: "Kazakhstan" },
  { code: "UZ", name: "Uzbekistan" },
  { code: "JP", name: "Japan" },
  { code: "KR", name: "South Korea" },
  { code: "CN", name: "China" },
  { code: "TW", name: "Taiwan" },
  { code: "KH", name: "Cambodia" },
  { code: "IN", name: "India" },
  { code: "PK", name: "Pakistan" },
  { code: "BD", name: "Bangladesh" },
  { code: "LK", name: "Sri Lanka" },
  { code: "NP", name: "Nepal" },
  { code: "MY", name: "Malaysia" },
  { code: "TH", name: "Thailand" },
  { code: "ID", name: "Indonesia" },
  { code: "PH", name: "Philippines" },
  { code: "VN", name: "Vietnam" },
  { code: "IL", name: "Israel" },
  { code: "TR", name: "Turkey" },
  { code: "JO", name: "Jordan" },
  { code: "LB", name: "Lebanon" },
  { code: "ZA", name: "South Africa" },
  { code: "NG", name: "Nigeria" },
  { code: "KE", name: "Kenya" },
  { code: "GH", name: "Ghana" },
  { code: "UG", name: "Uganda" },
  { code: "TZ", name: "Tanzania" },
  { code: "RW", name: "Rwanda" },
  { code: "EG", name: "Egypt" },
  { code: "MA", name: "Morocco" },
  { code: "ET", name: "Ethiopia" },
  { code: "TN", name: "Tunisia" },
  { code: "DZ", name: "Algeria" },
  { code: "SN", name: "Senegal" },
  { code: "CI", name: "Côte d'Ivoire" },
  { code: "CM", name: "Cameroon" },
  { code: "ZM", name: "Zambia" },
  { code: "BW", name: "Botswana" },
  { code: "MW", name: "Malawi" },
  { code: "CD", name: "DR Congo" },
  { code: "MU", name: "Mauritius" },
  { code: "MZ", name: "Mozambique" },
  { code: "ZW", name: "Zimbabwe" },
  { code: "BR", name: "Brazil" },
  { code: "MX", name: "Mexico" },
  { code: "PE", name: "Peru" },
  { code: "CO", name: "Colombia" },
  { code: "CL", name: "Chile" },
  { code: "AR", name: "Argentina" },
  { code: "DO", name: "Dominican Republic" },
  { code: "GT", name: "Guatemala" },
  { code: "JM", name: "Jamaica" },
  { code: "HN", name: "Honduras" },
  { code: "CR", name: "Costa Rica" },
  { code: "PA", name: "Panama" },
  { code: "UY", name: "Uruguay" },
  { code: "BO", name: "Bolivia" },
  { code: "PY", name: "Paraguay" },
  { code: "EC", name: "Ecuador" },
  { code: "SV", name: "El Salvador" },
];

function senderCountryName(code: string): string {
  const upper = code.trim().toUpperCase();
  const known = SENDER_COUNTRIES.find((item) => item.code === upper)?.name;
  if (known) return known;
  try {
    return new Intl.DisplayNames(["en"], { type: "region" }).of(upper) ?? upper;
  } catch {
    return upper;
  }
}

/**
 * Where the sender pays from, read as part of "You send from …". Most currencies have one home
 * (GBP is the UK, AED is the UAE), so the country is only named and the currency picker changes it.
 * A shared currency (EUR) asks which country, because a sender in France and one in Germany see different prices.
 */
function SenderCountry({ country, currency, onChange }: { country: string; currency: string; onChange: (country: string) => void }) {
  const sameCurrency = SENDER_COUNTRIES.filter((item) => countryCurrency(item.code) === currency);
  const choices = sameCurrency.some((item) => item.code === country) ? sameCurrency : [{ code: country, name: senderCountryName(country) }, ...sameCurrency];
  const place = <><Flag code={country} size={14} round /><span className="truncate">{senderCountryName(country)}</span></>;
  return (
    <span className="inline-flex min-w-0 items-center gap-1 text-[11.5px] sm:text-[12.5px]">
      <span className="shrink-0 font-medium text-[var(--color-muted)]">from</span>
      {choices.length < 2 ? (
        <span className="inline-flex min-w-0 items-center gap-1 font-semibold text-[var(--color-ink)]">{place}</span>
      ) : (
        <label className="relative inline-flex min-w-0 cursor-pointer items-center gap-1 rounded-full border border-[var(--color-line)] bg-[var(--color-surface)] py-0.5 pl-1.5 pr-1 font-semibold text-[var(--color-ink)] transition focus-within:border-[var(--color-ink)] hover:border-[var(--color-line-strong)]">
          {place}
          <ChevronDown size={12} aria-hidden className="shrink-0 text-[var(--color-muted)]" />
          {/* The native list covers the pill, so one tap opens the phone's own picker. */}
          <select aria-label="Country you send from" value={country} onChange={(event) => onChange(event.target.value)} className="absolute inset-0 w-full cursor-pointer appearance-none opacity-0">
            {choices.map((item) => <option key={item.code} value={item.code}>{item.name}</option>)}
          </select>
        </label>
      )}
    </span>
  );
}

const BASIS: Record<PriceBasis, { label: string; cls: string; hint: string }> = {
  exact: { label: "Your account", cls: "bg-[var(--color-ok-bg)] text-[var(--color-ok)]", hint: "A live quote from your connected account; check whether fees and total debit are complete." },
  live_public: { label: "Public reference", cls: "bg-[#e8f1ff] text-[#1b4a85]", hint: "A public API observation, not your business's executable quote. Your account's price can differ." },
  published: { label: "Published", cls: "bg-[var(--color-warn-bg)] text-[var(--color-warn)]", hint: "The provider's published fee schedule at the mid-market rate — not a quote." },
  market_estimate: { label: "Estimate", cls: "bg-[var(--color-canvas)] text-[var(--color-muted)]", hint: "Consumer pricing collected by Wise from the provider's site, dated." },
};

function money(n: number | null | undefined) {
  if (n === null || n === undefined || !Number.isFinite(n)) return "—";
  return n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

function rateText(n: number) {
  return n.toLocaleString("en-US", { maximumSignificantDigits: 6 });
}

function CurrencyBadge({ code, symbol, flag, size = 26 }: { code: string; symbol?: string; flag?: string; size?: number }) {
  // The issuing country's flag, round like a token logo; the symbol circle is only the fallback.
  if (flag) {
    return (
      <span className="inline-flex shrink-0 rounded-full ring-1 ring-black/10" style={{ width: size, height: size }}>
        <Flag code={flag} size={size} round />
      </span>
    );
  }
  const glyph = (symbol || code.charAt(0)).slice(0, 3);
  return (
    <span
      aria-hidden
      style={{ width: size, height: size, background: fallbackFill(code, 3), fontSize: size * (glyph.length > 1 ? 0.34 : 0.5) }}
      className="inline-flex shrink-0 items-center justify-center rounded-full font-bold text-[var(--color-ink)] ring-1 ring-black/10"
    >
      {glyph}
    </span>
  );
}

/** One-click alternatives next to a currency selector (the most-used currencies). */
function QuickPicks({ options, exclude, onPick }: { options: PickerOption[]; exclude: string[]; onPick: (code: string) => void }) {
  return (
    <div className="hidden items-center -space-x-1 sm:flex">
      {options
        .filter((o) => !exclude.includes(o.value))
        .slice(0, 3)
        .map((o) => (
          <button key={o.value} type="button" title={o.label} aria-label={`Use ${o.value}`} onClick={() => onPick(o.value)} className="rounded-full transition hover:z-10 hover:-translate-y-0.5">
            <CurrencyBadge code={o.value} symbol={o.emoji} flag={o.flag} size={18} />
          </button>
        ))}
    </div>
  );
}

// Only the two small clock labels need to render on every tick.
function useAge(fetchedAt: number) {
  const [time, setTime] = useState(0);
  useEffect(() => {
    if (!fetchedAt) return;
    const update = () => { if (!document.hidden) setTime(Date.now()); };
    update();
    const id = window.setInterval(update, 1000);
    return () => window.clearInterval(id);
  }, [fetchedAt]);
  return fetchedAt ? Math.max(0, time - fetchedAt) : 0;
}

function CheckedAgo({ fetchedAt }: { fetchedAt: number }) {
  return <>{ago(useAge(fetchedAt))}</>;
}

function RefreshRing({ fetchedAt, loading, valid, onClick }: { fetchedAt: number; loading: boolean; valid: boolean; onClick: () => void }) {
  const elapsed = useAge(fetchedAt) / 1000;
  const r = 11;
  const c = 2 * Math.PI * r;
  return (
    <button type="button" onClick={onClick} aria-label="Refresh prices" title="Refresh prices" aria-busy={loading} disabled={!valid || loading} className="relative grid size-9 self-center place-items-center rounded-full text-[var(--color-ink-soft)] transition hover:bg-[var(--color-canvas)] hover:text-[var(--color-ink)] disabled:opacity-60">
      <svg viewBox="0 0 28 28" className="absolute inset-0 size-9 -rotate-90" aria-hidden>
        <circle cx="14" cy="14" r={r} fill="none" stroke="rgb(21 19 16 / .1)" strokeWidth="2" />
        <circle cx="14" cy="14" r={r} fill="none" stroke="var(--color-orange)" strokeWidth="2" strokeLinecap="round" strokeDasharray={c} strokeDashoffset={c * (1 - Math.min(1, elapsed / REFRESH_SECONDS))} className="transition-[stroke-dashoffset] duration-1000 ease-linear" />
      </svg>
      <RefreshCw size={15} aria-hidden className={cn(loading && "motion-safe:animate-spin")} />
    </button>
  );
}

function ago(ms: number) {
  const s = Math.max(0, Math.round(ms / 1000));
  return s < 2 ? "just now" : s < 60 ? `${s}s ago` : `${Math.round(s / 60)} min ago`;
}

export interface SwapQuoteProps {
  mode: "app" | "public";
  guest?: boolean;
  basePath: string;
  currencies: PickerOption[];
  initial: { from: string; to: string; amount: number; market: boolean; context: CustomerContext; destinationCountry?: string };
  initialPrices?: Promise<PriceCheckResult | null>;
  initialQuote: InitialQuote;
  /** Providers Railor can execute payouts through. */
  executable: string[];
  /** Providers this workspace has a production connection for. */
  connected: string[];
  /** Pairs saved from this calculator (signed-in dashboards only). */
  savedPairs?: SavedPair[];
  initialProvider?: string;
  /** The workspace's registered country, which decides whether a pair is received or sent. */
  entityCountry?: string | null;
  /** Visitor's IP-detected country from Vercel/CDN edge headers, shown in the Sending from badge. */
  detectedCountry?: string | null;
  /** The signed-in account's email: rate alerts are sent here. */
  accountEmail?: string | null;
  /** The workspace's plan, for the alert card. */
  alertPlan?: Plan;
}

export function SwapQuote({ mode, basePath, currencies, initial, initialQuote, initialPrices, executable, connected, savedPairs, initialProvider, guest = false, entityCountry = null, detectedCountry = null, accountEmail = null, alertPlan = "free" }: SwapQuoteProps) {
  const [saved, setSaved] = useState<SavedPair[]>(savedPairs ?? []);
  const [from, setFrom] = useState(initial.from);
  const [to, setTo] = useState(initial.to);
  const historyScope = useContext(HistoryScope);
  const [recent, setRecent] = useState<ReturnType<typeof recentComparisons>>([]);
  const recordResult = useRecordResult();
  const record = useCallback((summary: ResultSummary) => {
    recordResult(summary);
    if (historyScope && summary.kind === "price_check") setRecent(recentComparisons(historyScope));
  }, [historyScope, recordResult]);
  const [analytics] = useState(() => createComparisonTracker("full"));
  const locating = useRef(false);
  const [amountText, setAmountText] = useState(String(initial.amount));
  const market = initial.market;
  const [context, setContext] = useState(initial.context);
  const [chosenDirection, setChosenDirection] = useState<"send" | "receive" | null>(null);
  const { early, setEarly, response, setResponse: setResult, error, setError, loading, setLoading, fetchedAt, setFetchedAt, now, setNow, controller } = useQuoteState(initialQuote, initialPrices);
  const [manualRefreshing, setManualRefreshing] = useState(false);
  const [destinationCountry, setDestinationCountry] = useState<string | undefined>(initial.destinationCountry);
  const customAmountRef = useRef(false);
  const scope = JSON.stringify([from, to, context, destinationCountry]);
  // A cash-paid provider is never restored from a link or an earlier visit: it opens the page only if tapped now.
  const [selection, setSelection] = useState<{ scope: string; slug: string | null; rowKey?: string }>(() => ({ scope, slug: initialProvider && !isCashFirstProvider(initialProvider) ? initialProvider : null }));
  const selectionRef = useRef(selection);
  const picked = selection.scope === scope ? selection.slug : null;
  const [inverted, setInverted] = useState(false);
  const [flashes, setFlashes] = useState<Record<string, "up" | "down">>({});
  const previous = useRef<Record<string, number>>({});
  useEffect(() => {
    if (response) previous.current = Object.fromEntries(response.rows.flatMap(r => r.recipientAmount === null ? [] : [[priceRowKey(r), r.recipientAmount]]));
  }, [response]);
  const lastInput = useRef("");
  const editDelay = useRef(0);
  const touchedAt = useRef(0);
  useEffect(() => {
    const touch = () => { touchedAt.current = Date.now(); };
    touch();
    const events = ["pointerdown", "keydown", "scroll", "pointermove"] as const;
    events.forEach((name) => window.addEventListener(name, touch, { passive: true }));
    return () => events.forEach((name) => window.removeEventListener(name, touch));
  }, []);

  const amount = Number(amountText);
  // The visitor's own country (from their connection), when it is one a sender can be priced from.
  const here = detectedCountry && SENDER_COUNTRIES.some((item) => item.code === detectedCountry) ? detectedCountry : null;
  const valid = Boolean(from && to && from !== to && amount > 0);
  const cardComingSoon = context.direction === "receive" && context.paymentMethod === "card";
  const final = priceResponseMatches(response, { from, to, amount, market, context, destinationCountry }) ? response : null;
  const result = final ?? (priceResponseMatches(early, { from, to, amount, market, context, destinationCountry }) ? early : null);
  const comparing = Boolean(result && !final);
  const contextCurrent = Boolean(result);
  useEffect(() => {
    if (final || error) analytics.resume(from, to, final);
  }, [analytics, from, to, final, error]);

  function setPicked(slug: string, rowKey?: string) {
    const next = { scope, slug, rowKey };
    selectionRef.current = next;
    setSelection(next);
    const row = visibleRows.find(r => priceRowKey(r) === rowKey);
    if (final && result && row) {
      analytics.interact(from, to, result);
      const q = new URLSearchParams({ from, to, amount: String(amount), market: market ? "1" : "0", ...contextParams(context) });
      if (destinationCountry) q.set("destinationCountry", destinationCountry);
      const slugKey = savedProviderSlug(slug);
      if (slugKey) q.set("provider", slugKey);
      const summary = comparisonResult(result, q, row);
      if (summary) record(summary);
    }
  }

  const load = useCallback(async (options?: { background?: boolean; poll?: boolean }) => {
    if (!valid || cardComingSoon) return;
    const check = options?.poll ? undefined : analytics.begin(from, to);
    controller.current?.abort();
    setEarly(null);
    const ctl = new AbortController();
    controller.current = ctl;
    setLoading(true);
    if (!options?.background) setManualRefreshing(true);
    const q = new URLSearchParams({ from, to, amount: String(amount), market: market ? "1" : "0", ...contextParams(context) });
    if (destinationCountry) q.set("destinationCountry", destinationCountry);
    try {
      const body = await fetchPrices(`/api/prices?${q}${options?.poll ? "&intent=poll" : ""}`, ctl.signal, prices => {
        if (controller.current !== ctl || ctl.signal.aborted) return;
        setNow(Date.now());
        setEarly(prices);
      });
      if (controller.current !== ctl || ctl.signal.aborted) return;
      // Flash rows whose price moved since the last poll of the same request.
      const moves: Record<string, "up" | "down"> = {};
      for (const row of body.rows) {
        const key = priceRowKey(row);
        const before = previous.current[key];
        if (before !== undefined && row.recipientAmount !== null && row.recipientAmount !== before) moves[key] = row.recipientAmount > before ? "up" : "down";
      }
      setFlashes(moves);
      if (body.input?.amount && Number.isFinite(body.input.amount) && body.input.amount !== amount) {
        setAmountText(String(body.input.amount));
      }
      setNow(Date.now());
      setResult(body);
      setError("");
      setFetchedAt(Date.now());
      const pin = selectionRef.current;
      const savedSlug = pin.scope === scope ? savedProviderSlug(pin.slug) : undefined;
      if (mode === "app" && savedSlug) q.set("provider", savedSlug);
      if (!options?.poll && priceResponseMatches(body, { from, to, amount, market, context, destinationCountry })) {
        analytics.finish(check, body);
        const summary = comparisonResult(body, q);
        if (summary) record(summary);
      }
      window.history.replaceState(null, "", `${basePath}?${q}`);
    } catch (e) {
      if (!ctl.signal.aborted && controller.current === ctl && (e as Error).name !== "AbortError") {
        analytics.finish(check, null);
        setError((e as Error).message);
        // A failure waits out the same cycle as a success — never a tight retry loop.
        setFetchedAt(Date.now());
      }
    } finally {
      if (controller.current === ctl) {
        controller.current = null;
        setLoading(false);
        setManualRefreshing(false);
      }
    }
  }, [valid, cardComingSoon, from, to, amount, market, context, destinationCountry, basePath, scope, mode, record, analytics]);

  // Re-quote on any input change (typing waits a beat); a new pair resets the flash baseline.
  useEffect(() => {
    const key = JSON.stringify([from, to, amountText, market, context, destinationCountry]);
    if (lastInput.current === key) return;
    const delay = editDelay.current;
    editDelay.current = 0;
    const initialLoad = !lastInput.current;
    lastInput.current = key;
    if (initialLoad) return;
    previous.current = {};
    controller.current?.abort();
    setEarly(null);
    setLoading(valid && !cardComingSoon);
    const automatic = locating.current;
    locating.current = false;
    const refresh = () => void load({ background: true, poll: automatic });
    if (!delay) {
      refresh();
      return;
    }
    const t = window.setTimeout(refresh, delay);
    return () => window.clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [from, to, amountText, market, context, destinationCountry]);

  // Invalidate at the actual price/offer deadline and recheck on foreground.
  // Keep the idle poll inexpensive even when the provider list is expanded.
  useEffect(() => {
    const deadline = nextPriceExpiry(result, now);
    const update = () => setNow(Date.now());
    const timeout = Number.isFinite(deadline)
      ? window.setTimeout(update, Math.min(2_147_483_647, Math.max(1, deadline - Date.now())))
      : undefined;
    const resume = () => { if (!document.hidden) update(); };
    document.addEventListener("visibilitychange", resume);
    return () => {
      window.clearTimeout(timeout);
      document.removeEventListener("visibilitychange", resume);
    };
  }, [result, now]);
  useEffect(() => {
    if (loading || !valid || cardComingSoon || !fetchedAt) return;
    const poll = () => {
      const time = Date.now();
      if (!document.hidden && time - touchedAt.current < IDLE_AFTER_MS && time - fetchedAt >= REFRESH_SECONDS * 1000)
        void load({ background: true, poll: true });
    };
    const timer = window.setInterval(poll, 1000);
    document.addEventListener("visibilitychange", poll);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", poll);
    };
  }, [fetchedAt, loading, valid, cardComingSoon, load]);

  useEffect(() => {
    if (!Object.keys(flashes).length) return;
    const t = window.setTimeout(() => setFlashes({}), 1500);
    return () => window.clearTimeout(t);
  }, [flashes]);

  async function getProviderQuote(slug: string, signal: AbortSignal) {
    const query = new URLSearchParams({ from, to, amount: String(amount), market: market ? "1" : "0", provider: slug, ...contextParams(context) });
    if (destinationCountry) query.set("destinationCountry", destinationCountry);
    const res = await fetch("/api/prices/provider?" + query, { method: "POST", signal, cache: "no-store" });
    const payload = await res.json() as Partial<ProviderQuoteAdvice> & { quote?: PriceRow; error?: string };
    if (!res.ok || !payload.quote) return { message: payload.error ?? payload.message ?? "The provider didn’t return a price for these inputs.", evidence: payload.evidence, researchPending: payload.researchPending };
    if (signal.aborted) return null;
    const quote = payload.quote;
    setResult(previous => previous && priceResponseMatches(previous, { from, to, amount, market, context, destinationCountry })
      ? { ...previous, rows: [...previous.rows.filter(row => row.providerSlug !== quote.providerSlug), quote] }
      : previous);
    return null;
  }

  const { quotes, estimates, excluded, best } = priceView(result, now);
  const wires = useBankWires(from, to, amount);
  const pickedWire = wires.rows.find(row => wireKey(row) === picked);
  const covered = new Set([...quotes, ...excluded].map(row => providerIdentity(row.providerSlug)));
  const candidates = (result?.marketCoverage?.allProviders ?? result?.marketCoverage?.providers ?? []).filter(candidate => !covered.has(candidate.providerSlug));
  const visibleRows = [...quotes, ...estimates];
  const pickedPrice = picked ? visibleRows.find(row => priceRowKey(row) === selection.rowKey)
    ?? visibleRows.find(row => row.providerSlug === picked)
    ?? visibleRows.find(row => providerIdentity(row.providerSlug) === providerIdentity(picked)) : null;
  const selectedCandidate = picked && !pickedPrice ? candidates.find(candidate => candidate.providerSlug === providerIdentity(picked)) ?? null : null;
  const liveOrCompleteQuotes = quotes.filter((row) => !(row.basis === "published" && row.partial));
  const transferFeeQuotes = liveOrCompleteQuotes.filter((row) => !hasMissingFee(row) && !isFxOnlyReference(row));
  const feeIncludedLiveQuotes = liveOrCompleteQuotes.filter((row) => !hasMissingFee(row));
  // The headline is never a cash-paid provider while any easier one has a price, even a dated estimate.
  const easy = (rows: PriceRow[]) => rows.filter((row) => row.recipientAmount != null && !isCashFirstProvider(row.providerSlug));
  const payoutPool = [easy(transferFeeQuotes), easy(feeIncludedLiveQuotes), easy(liveOrCompleteQuotes), liveOrCompleteQuotes, easy(estimates), easy(quotes)].find((rows) => rows.length) ?? quotes;
  let winnerRow: PriceRow | null = null;
  let winnerFee = Number.POSITIVE_INFINITY;
  let winnerMins = Number.POSITIVE_INFINITY;
  for (const row of payoutPool) {
    if (row.recipientAmount == null) continue;
    const fee = row.feeAmount != null && Number.isFinite(row.feeAmount) ? row.feeAmount : Number.POSITIVE_INFINITY;
    const mins = deliveryMinutes(row.delivery ?? providerFacts(row.providerSlug, { from, to })?.delivery?.label ?? null);
    const wins = !winnerRow
      || row.recipientAmount > (winnerRow.recipientAmount ?? -Infinity)
      || (row.recipientAmount === winnerRow.recipientAmount && (
        fee < winnerFee
        || (fee === winnerFee && (
          mins < winnerMins
          || (mins === winnerMins && row.providerName.localeCompare(winnerRow.providerName) < 0)
        ))
      ));
    if (wins) {
      winnerRow = row;
      winnerFee = fee;
      winnerMins = mins;
    }
  }
  const topPayout = winnerRow;
  const selectedWire = pickedWire ?? (!picked && !loading && !quotes.length && !estimates.length ? wires.rows[0] : undefined);
  const selected = selectedWire ?? (picked && !picked.startsWith("swift-") ? pickedPrice ?? null : topPayout ?? best ?? quotes[0] ?? estimates[0] ?? null);
  const presets = presetsForCurrency(from);
  const midValue = result?.reference ? amount * result.reference.rate : null;
  const rate = selected?.rate ?? result?.reference?.rate ?? null;
  const selectedCost = selected ? benchmarkCost(selected, amount, result?.reference?.rate, to) : null;
  const sym = (code: string) => currencies.find((c) => c.value === code)?.emoji;

  // A new pair gets a fresh context: receiving and paying abroad follow different rules.
  const setPair = (nextFrom: string, nextTo: string) => {
    setFrom(nextFrom);
    setTo(nextTo);
    if (nextTo !== to) setDestinationCountry(undefined);
    if (nextFrom !== from && !customAmountRef.current) {
      setAmountText(String(defaultAmountForCurrency(nextFrom)));
    }
    setContext((current) => {
      const next = contextForPair(current, entityCountry, nextFrom, nextTo);
      if (chosenDirection === "receive" && nextFrom !== nextTo) {
        return contextForDirection(next, "receive", nextFrom, nextTo);
      }
      if (!chosenDirection) {
        return next.direction === "send" && countryCurrency(current.country) === nextFrom ? { ...next, country: current.country } : next;
      }
      const kept = contextForDirection(next, chosenDirection, nextFrom, nextTo);
      // Someone who picked France stays in France when only the other currency changes.
      return chosenDirection === "send" && countryCurrency(current.country) === nextFrom ? { ...kept, country: current.country } : kept;
    });
  };
  // Sending from a country: pay in its currency, and price for a sender there.
  const sendFrom = (country: string) => {
    const pair = pairForSender(country, from, to);
    setChosenDirection("send");
    setFrom(pair.from);
    setTo(pair.to);
    if (pair.to !== to) setDestinationCountry(undefined);
    if (pair.from !== from && !customAmountRef.current) {
      setAmountText(String(defaultAmountForCurrency(pair.from)));
    }
    setContext((current) => ({ ...contextForDirection(current, "send", pair.from), country }));
  };
  // The Send / Receive switch: keeps the active receive destination when choosing Getting paid.
  const chooseDirection = (direction: "send" | "receive") => {
    if (direction === "send") { sendFrom(here ?? CURRENCY_HOME_COUNTRY[from.toUpperCase()] ?? "US"); return; }
    setChosenDirection(direction);
    const nextTo = to;
    const nextFrom = from === nextTo ? (nextTo === "USD" ? "EUR" : "USD") : from;
    setTo(nextTo);
    setFrom(nextFrom);
    if (nextFrom !== from && !customAmountRef.current) {
      setAmountText(String(defaultAmountForCurrency(nextFrom)));
    }
    setContext((current) => contextForDirection(current, direction, nextFrom, nextTo));
  };
  // Explicit links take precedence over browser history and location.
  const linkedQuote = useRef<AbortController | null>(null);
  useEffect(() => {
    const asked = new URLSearchParams(window.location.search);
    if (mode === "app" && !guest && historyScope) {
      const comparisons = recentComparisons(historyScope);
      setRecent(comparisons);
      if (asked.has("from") || asked.has("to") || asked.has("amount")) {
        linkedQuote.current = controller.current;
        return;
      }
      const last = comparisons[0];
      if (!asked.size && last && [last.from, last.to].every(code => currencies.some(c => c.value === code))) {
        customAmountRef.current = true;
        if (last.from !== from || last.to !== to || last.amount !== amount) {
          locating.current = true;
          setPair(last.from, last.to);
          setAmountText(String(last.amount));
        }
        return;
      }
    }
    if (context.direction === "send" && here && here !== context.country && !asked.has("from") && !asked.has("country")) {
      locating.current = true;
      sendFrom(here);
    }
    // Once, on arrival.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => {
    if (!final || !linkedQuote.current || linkedQuote.current !== controller.current) return;
    linkedQuote.current = null;
    const query = new URLSearchParams({ from, to, amount: String(amount), market: market ? "1" : "0", ...contextParams(context) });
    if (destinationCountry) query.set("destinationCountry", destinationCountry);
    if (picked) query.set("provider", picked);
    const summary = comparisonResult(final, query);
    if (summary) record(summary);
  }, [final, controller, from, to, amount, market, context, destinationCountry, picked, record]);

  const swap = () => setPair(to, from);

  // A working next step: the chosen provider's own site, or the page its price came from.
  const chosenSlug = selected?.providerSlug ?? selectedCandidate?.providerSlug ?? null;
  const chosenName = (selected?.providerName ?? selectedCandidate?.providerName ?? "").split(" · ")[0] ?? "";
  const bookmarkSlug = selectedWire ? wireKey(selectedWire) : savedProviderSlug(chosenSlug);
  const transfer = { from, to, amount: amount || 0 };
  const bookmark = bookmarkSlug ? { ...transfer, context, destinationCountry: result?.input.destinationCountry, provider: { slug: bookmarkSlug, name: chosenName } } : null;
  // The provider's own page for this transfer: Wise with the amount filled in, others on the route where checked.
  const link = chosenSlug && valid ? providerLink(chosenSlug, transfer) : null;
  // Outbound clicks go through the "Taking you to ..." page, which sends the visitor on to the provider's own page.
  const site = link?.href ?? (chosenSlug ? providerSite(chosenSlug) : null);
  const outbound = chosenSlug && site ? goHref(chosenSlug, transfer) ?? site : null;
  const sourceUrl = selected?.source?.url && /^https:\/\//.test(selected.source.url) ? selected.source.url : null;
  function recordHandoff() {
    if (!chosenSlug) return;
    if (final) analytics.interact(from, to, final, chosenSlug);
    const visit = providerResult(chosenSlug, chosenName, from, to, amount);
    if (visit) record(visit);
  }
  const cta: { onOpen?: () => void; label: string; href?: string; external?: boolean; disabled?: boolean; secondary?: { label: string; href: string; external?: boolean } } = !valid
    ? { label: from === to ? "Pick two different currencies" : "Enter an amount", disabled: true }
    : selectedWire
      ? { label: selectedWire.bank.feeSource ? "View bank fee schedule" : "View rate source", href: selectedWire.bank.feeSource ?? selectedWire.source.url, external: true }
    : site
      ? { onOpen: recordHandoff, label: `Go to ${chosenName}`, href: outbound ?? site, external: true, ...(sourceUrl && !sourceUrl.startsWith(site) ? { secondary: { label: "See where this price came from", href: sourceUrl, external: true } } : {}) }
      : sourceUrl
        ? { label: `See ${chosenName}’s pricing`, href: sourceUrl, external: true }
        : { label: loading ? "Fetching prices…" : chosenName ? `${chosenName} has no public site link yet` : "Select a provider", disabled: true };

  const reducedMotion = useReducedMotion();
  return (
    <>
    <div className={styles.comparisonLayout}>
      <section className="price-surface px-2.5 pb-2.5 sm:px-3 sm:pb-3" aria-label="Price comparison">
        <PriceModeTabs mode="bank" base={basePath} />
        <div className="relative z-10 flex flex-col gap-1.5">
          <div className={styles.quoteControls}>
            <QuotePicker label="Profile" options={profiles}
              value={context.profile === "sole_proprietor" ? "freelancer" : context.profile}
              onChange={profile => setContext(c => ({
                ...c, profile,
                purpose: profile === "personal" ? "personal" : c.purpose === "personal" ? "services" : c.purpose,
                paymentMethod: c.direction === "receive" ? profile === "personal" ? "transfer_service" : "local_bank" : undefined,
              }))} />
            <QuotePicker label="Payment direction" options={directions} value={context.direction} onChange={chooseDirection} />
            {!cardComingSoon && <RefreshRing fetchedAt={fetchedAt} loading={loading} valid={valid} onClick={() => { wires.retry(); void load(); }} />}
          </div>
          {!contextCurrent && !cardComingSoon ? <span role="status" className="sr-only">Checking this profile…</span> : null}

          {cardComingSoon ? <CardPricingComingSoon personal={context.profile === "personal"} onCompare={() => setContext(c => ({ ...c, paymentMethod: c.profile === "personal" ? "transfer_service" : "local_bank" }))} /> : <>
          <div className="relative flex flex-col gap-1 sm:gap-1.5">
            <div className="rounded-2xl border border-transparent bg-[var(--color-canvas)] px-3 pt-2.5 pb-4 transition focus-within:border-[var(--color-ink)] sm:pt-2 sm:pb-3">
              {/* On a phone a long country name pushes the presets to their own line instead of being cut short. */}
              <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1">
                <div className="flex min-w-0 items-center gap-1">
                  <label htmlFor="swap-amount" className="shrink-0 text-[11.5px] font-medium text-[var(--color-muted)] sm:text-[12.5px]">
                    {selectedWire ? "Amount reaching the bank" : context.direction === "receive" ? (context.profile === "personal" ? "Your sender sends" : "Your client sends") : "You send"}
                  </label>
                  {context.direction === "send" ? <SenderCountry country={context.country} currency={from} onChange={sendFrom} /> : null}
                </div>
                <div className="ml-auto flex shrink-0 gap-1">
                  {presets.map((p) => (
                    <button
                      key={p.value}
                      type="button"
                      onClick={() => {
                        customAmountRef.current = false;
                        setAmountText(String(p.value));
                      }}
                      className={cn("rounded-md px-1.5 py-0.5 text-[11.5px] font-bold transition sm:text-[12.5px]", amount === p.value ? "bg-[var(--color-ink)] text-[#fff]" : "text-[var(--color-muted)] hover:text-[var(--color-ink)]")}
                    >
                      {p.label}
                    </button>
                  ))}
                </div>
              </div>
              <div className="mt-1 flex items-center gap-2">
                <AmountInput
                  id="swap-amount"
                  value={amountText}
                  onChange={(e) => {
                    editDelay.current = amountEditDelay(e.nativeEvent);
                    customAmountRef.current = true;
                    setAmountText(e.target.value.replace(/[^\d.]/g, "").replace(/(\..*)\./g, "$1").slice(0, 12));
                  }}
                  className="min-w-0 flex-1 bg-transparent font-display text-[clamp(1.25rem,5.2vw,1.75rem)] leading-tight font-semibold tracking-tight text-[var(--color-ink)] outline-none placeholder:text-[var(--color-faint)]"
                />
                <QuickPicks options={currencies} exclude={[from, to]} onPick={(c) => setPair(c, to)} />
                <CurrencyPicker compact label="Send currency" value={from} options={currencies} onChange={(c) => (c === to ? swap() : setPair(c, to))} />
              </div>
              <p className="mt-1 text-[11px] text-[var(--color-muted)] sm:text-[12px]">{midValue !== null ? <>≈ <RollingNumber value={midValue} /> {to} at the mid-market rate</> : " "}</p>
            </div>

            <button
              type="button"
              onClick={swap}
              aria-label="Swap currencies"
              className="absolute left-1/2 top-1/2 z-10 grid size-8 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full border-[3px] border-[var(--color-surface)] bg-[var(--color-ink)] text-[#fff] transition hover:bg-[#2a2722] sm:size-8"
            >
              <motion.span initial={false} animate={{ rotate: (from > to) === (initial.from > initial.to) ? 0 : 180 }} transition={{ duration: reducedMotion ? 0 : .2 }}><ArrowDownUp size={14} className="sm:size-[15px]" /></motion.span>
            </button>

            <div className="rounded-2xl border border-[var(--color-line)] bg-[var(--color-canvas)] px-3 pt-4 pb-2.5 sm:pt-3 sm:pb-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11.5px] font-medium text-[var(--color-muted)] sm:text-[12.5px]">{context.direction === "receive" ? "You receive" : "They receive"}{selected?.partial ? " · reference amount" : ""}</span>
                {selected || selectedCandidate ? (
                  <span className="inline-flex items-center gap-1.5 text-[11px] text-[var(--color-muted)] sm:text-[12px]">
                    {selected?.side === "payer" ? "sent with" : "via"} <ProviderWordmark slug={selected?.providerSlug ?? selectedCandidate!.providerSlug} name={selected?.providerName ?? selectedCandidate!.providerName} src={selected?.logoUrl} size="compact" />
                  </span>
                ) : null}
              </div>
              <div className="mt-1 flex items-center gap-2">
                <output
                  aria-live="polite"
                  className={cn(
                    "min-w-0 flex-1 truncate font-display text-[clamp(1.25rem,5.2vw,1.75rem)] leading-tight font-semibold tracking-tight tabular text-[var(--color-ink)]",
                    selected && flashes[priceRowKey(selected)] === "up" && "railor-flash-up",
                    selected && flashes[priceRowKey(selected)] === "down" && "railor-flash-down",
                    loading && !result && "animate-pulse text-[var(--color-faint)]",
                  )}
                >
                  <QuoteAmount key={`${from}-${to}`} value={selected?.recipientAmount ?? null} identity={selected ? priceRowKey(selected) : undefined} placeholder={loading ? "…" : "—"} />
                </output>
                <QuickPicks options={currencies} exclude={[from, to]} onPick={(c) => setPair(from, c)} />
                <CurrencyPicker compact label="Receive currency" value={to} options={currencies} onChange={(c) => (c === from ? swap() : setPair(from, c))} />
              </div>
              <div className="mt-1 flex flex-wrap items-center justify-between gap-1.5 text-[11px] text-[var(--color-muted)] sm:gap-2 sm:text-[12px]">
                <span>
                  {selectedWire ? (
                    selectedWire.bank.net === null ? "Before fees · Wire charges extra" : "Wire charges extra"
                  ) : isUnquotedFxSpread(selected) ? (
                    "Reference rate · FX spread extra"
                  ) : selectedCost?.kind === "cost" ? (
                    <>
                      Cost <span className={cn("font-semibold", selectedCost.bps <= 50 ? "text-[var(--color-ok)]" : selectedCost.bps <= 150 ? "text-[var(--color-ink-soft)]" : "text-[var(--color-bad)]")}><RollingCost cost={selectedCost} unit="percent" /></span> vs mid-market
                    </>
                  ) : selected?.partial ? (
                    selected.publicOffer
                      ? (selected.publicOffer.fundingMethod ? `First transfer · ${selected.publicOffer.fundingMethod}` : "First transfer offer")
                      : selected.missing?.[0]
                        ? `Missing: ${selected.missing[0]}`
                        : "Partial estimate · a cost is unknown"
                  ) : (
                    " "
                  )}
                </span>
                <span className="flex flex-wrap items-center gap-2">
                  {selectedWire ? (
                    <span>Inward fee: <strong>{selectedWire.bank.fee === null ? "Unknown" : feeMoney(selectedWire.bank.fee, "INR")}</strong></span>
                  ) : selected ? (
                    <span>Fee: <strong className="font-semibold text-[var(--color-ink-soft)]">{formatProviderFee(selected, from) ?? "Confirm at provider"}</strong></span>
                  ) : null}
                  {selected?.delivery ? <span>· Arrives {selected.delivery}</span> : null}
                </span>
              </div>
            </div>
          </div>

          {rate !== null ? (
            <button type="button" onClick={() => setInverted((v) => !v)} className="inline-flex w-fit items-center gap-1.5 px-1 text-[11.5px] text-[var(--color-muted)] transition hover:text-[var(--color-ink)] sm:text-[12px]" title="Flip the rate">
              <Info size={12.5} />
              {inverted ? <>1 {to} ≈ <RollingRate value={1 / rate} /> {from}</> : <>1 {from} ≈ <RollingRate value={rate} /> {to}</>}
              <ArrowLeftRight size={11.5} />
            </button>
          ) : null}

          {"href" in cta && cta.href ? (
            <Link
              href={cta.href}
              prefetch={false}
              onClick={cta.onOpen}
              target={"external" in cta && cta.external ? "_blank" : undefined}
              rel={"external" in cta && cta.external ? "noreferrer noopener" : undefined}
              className="mt-0.5 inline-flex w-full items-center justify-center gap-2 rounded-full bg-[var(--color-orange)] px-5 py-2.5 text-[14px] font-bold text-[#fff] shadow-sm transition hover:bg-[#d94c22] sm:py-2 sm:text-[13px] sm:min-h-10"
            >
              {cta.label}
              {"external" in cta && cta.external ? <ArrowUpRight size={16} /> : null}
            </Link>
          ) : (
            <button type="button" disabled className="mt-0.5 w-full rounded-full bg-[var(--color-canvas)] px-5 py-2.5 text-[14px] font-semibold text-[var(--color-muted)] sm:py-2 sm:text-[13px] sm:min-h-10">
              <LockKeyhole size={14} className="mr-2 inline" />{cta.label}
            </button>
          )}
          {"secondary" in cta && cta.secondary ? (
            <Link
              href={cta.secondary.href}
              target={"external" in cta.secondary && cta.secondary.external ? "_blank" : undefined}
              rel={"external" in cta.secondary && cta.secondary.external ? "noreferrer noopener" : undefined}
              className="-mt-1 text-center text-[12px] font-semibold text-[var(--color-muted)] underline decoration-dotted underline-offset-4 hover:text-[var(--color-ink)]"
            >
              {cta.secondary.label}
            </Link>
          ) : null}
          {mode === "app" && savedPairs ? <PairActions transfer={{ ...transfer, profile: context.profile }} saved={saved} onSaved={setSaved} plan={alertPlan} email={accountEmail} bestRate={best?.recipientAmount && amount > 0 ? best.recipientAmount / amount : null} /> : null}
          {error ? (
            <p role="alert" className="rounded-xl bg-[var(--color-bad-bg)] px-3 py-2 text-[12.5px] text-[var(--color-bad)]">
              {error}
            </p>
          ) : null}

          </>}
        </div>
      </section>
      {!cardComingSoon && <>
      {comparing && <p className="px-3 py-1 text-sm text-[var(--color-muted)]" role="status">Checking more providers…</p>}
      <PriceProviderBrowser comparing={comparing} wires={wires}
        profile={context.profile} generatedAt={result?.generatedAt}
        rows={quotes} estimates={estimates} receiving={context.direction === "receive" || context.profile !== "personal"} direction={context.direction} paymentMethod={context.paymentMethod} onChangePaymentMethod={(method) => setContext((current) => ({ ...current, paymentMethod: method }))} excluded={excluded} unavailable={result?.unavailable ?? []} plan={alertPlan} selected={selected} best={best} onSelect={setPicked} candidates={candidates} selectedCandidate={selectedCandidate}
        bookmark={bookmark && valid && (guest || savedPairs) ? <TransferBookmarkButton transfer={bookmark} saved={saved} onSaved={setSaved} guest={guest} /> : null}
        onGetQuote={valid && !cardComingSoon ? getProviderQuote : undefined}
        from={from} to={to} amount={amount} loading={loading || (valid && !cardComingSoon && !result && !error)} refreshing={manualRefreshing && !comparing} checked={comparing ? "just now" : <CheckedAgo fetchedAt={fetchedAt} />} flashes={flashes}
        reference={result?.reference ?? null}
        action={comparing ? { label: "Comparing prices…", disabled: true } : cta}
        connection={selected && selected.side !== "payer" ? <ConnectionLink slug={selected.providerSlug} name={selected.providerName} mode={mode} connected={connected.includes(connectionProviderSlug(selected.providerSlug))} light /> : null}
        market={estimates.length ? <div className="price-surface p-3">{estimates.length ? (
            <details open={context.profile === "personal" && context.direction === "receive"} className="group rounded-2xl border border-[var(--color-line)] px-1.5 py-1">
              <summary className="flex flex-wrap cursor-pointer list-none items-center justify-between gap-1.5 px-2 py-1.5 text-[12.5px] font-semibold text-[var(--color-ink-soft)]">
                <span className="whitespace-nowrap">Market estimates · {estimates.length}</span>
                <span className="text-[12px] font-normal text-[var(--color-faint)]">consumer prices, collected by Wise · never ranked best</span>
              </summary>
              <ol className="flex flex-col gap-1 pb-1">
                {estimates.map((row) => (
                  <QuoteRow key={priceRowKey(row)} row={row} best={false} selected={row === selected} flash={flashes[priceRowKey(row)]} onPick={() => setPicked(row.providerSlug, priceRowKey(row))} mode={mode} connected={connected.includes(connectionProviderSlug(row.providerSlug))} />
                ))}
              </ol>
            </details>
          ) : null}</div> : <p className={styles.contextEmpty}>No consumer estimates were returned.</p>}
        promotions={result?.promotions}
        coverage={null}
        webEvidence={selected?.webChecks?.length ? <div className="price-surface mt-4 p-3"><WebCheckDetails checks={selected.webChecks} /></div> : null}
      />
      </>}
    </div>
    {mode === "app" && !guest && historyScope && (
      <div className="mt-4 grid min-w-0 gap-3 text-sm">
        <SavedPairsStrip saved={saved} active={picked && bookmark ? bookmark : transfer} onSaved={setSaved} />
        {!saved.length && <Link href="/app/saved" className="font-medium hover:underline">Saved routes · Save a route to see it here</Link>}
        <section className="price-surface p-4" aria-label="Recent comparisons">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-semibold">Recent comparisons</h2>
            <Link href="/app/payments" className="hover:underline">View history</Link>
          </div>
          <div className="mt-2 flex flex-wrap gap-2">
            {recent.map(item => (
              <Link key={item.href} href={item.href} prefetch={false} className="rounded-full border border-[var(--color-line)] px-3 py-2 hover:bg-[var(--color-canvas)]">
                {item.amount.toLocaleString("en-US", { maximumFractionDigits: 6 })} {item.from} → {item.to}
              </Link>
            ))}
            {!recent.length && <p>Compare a transfer to see it here.</p>}
          </div>
        </section>
      </div>
    )}
    <DeferredGuides from={from} to={to} />
    </>
  );
}

function hostOf(url: string | null) {
  try {
    return url ? new URL(url).hostname.replace(/^www\./, "") : "";
  } catch {
    return "";
  }
}

/** One chip per row: what Google found about the route this price implies. */
function WebCheckBadge({ checks }: { checks?: RowWebCheck[] }) {
  const check = checks?.[0];
  if (!check) return null;
  const chip = "inline-flex items-center gap-1 rounded-md px-1.5 py-px text-[12px] font-bold";
  if (check.state === "pending") return <span className={cn(chip, "bg-[var(--color-canvas)] text-[var(--color-muted)]")}><LoaderCircle size={10} className="animate-spin" /> checking on Google</span>;
  if (check.conflict) return <span title={check.quote ?? check.statement} className={cn(chip, "bg-[var(--color-warn-bg)] text-[var(--color-warn)]")}><TriangleAlert size={10} /> web check disagrees</span>;
  if (check.state === "supported") return <span title={`“${check.quote}” — ${hostOf(check.sourceUrl)}`} className={cn(chip, "bg-[var(--color-ok-bg)] text-[var(--color-ok)]")}><ShieldCheck size={10} /> Google-checked</span>;
  return null;
}

const CHECK_STATE: Record<RowWebCheck["state"], string> = {
  supported: "Confirmed", contradicted: "Contradicted", unclear: "Not settled by the pages found", pending: "Checking with Google Search…", not_checked: "Not checked yet",
};

function WebCheckDetails({ checks, compact = false }: { checks: RowWebCheck[]; compact?: boolean }) {
  return (
    <section aria-label="Google web check" className={cn("text-[13px] text-[var(--color-muted)]", compact ? "mt-2" : "rounded-xl border border-[var(--color-line)] p-3")}>
      {!compact ? <h3 className="flex items-center gap-1.5 font-semibold text-[var(--color-ink)]"><ShieldCheck size={13} className="text-[var(--color-ok)]" /> Google web check</h3> : null}
      <ul className={cn("space-y-2", !compact && "mt-2")}>
        {checks.map((check, index) => (
          // Two checks can carry the same sentence (found on different pages), so the position is part of the key.
          <li key={`${index}:${check.statement}`}>
            <p className="text-[var(--color-muted)]">“{check.statement}”</p>
            <p className={cn("mt-0.5 font-semibold", check.conflict ? "text-[var(--color-warn)]" : check.state === "supported" ? "text-[var(--color-ok)]" : check.state === "contradicted" ? "text-[var(--color-bad)]" : "text-[var(--color-muted)]")}>
              {CHECK_STATE[check.state]}{check.conflict ? " — disagrees with what Railor shows; flagged for review" : ""}
              {check.official ? " · provider’s own site" : check.sourceUrl ? " · independent source" : ""}
            </p>
            {check.quote ? <blockquote className="mt-1 border-l-2 border-[var(--color-line)] pl-2 text-[var(--color-ink-soft)]">{check.quote}</blockquote> : null}
            {check.sourceUrl ? <a href={check.sourceUrl} target="_blank" rel="noreferrer noopener" className="mt-1 inline-block text-[var(--color-orange-deep)] underline">{check.sourceTitle || hostOf(check.sourceUrl)} ↗</a> : null}
            {check.checkedAt ? <span className="ml-2 text-[12px] text-[var(--color-faint)]">checked {check.checkedAt.slice(0, 10)}</span> : null}
          </li>
        ))}
      </ul>
    </section>
  );
}

function ConnectionLink({ slug, name, mode, connected, light = false }: { slug: string; name: string; mode: "app" | "public"; connected: boolean; light?: boolean }) {
  // Account connections aren't open yet: the public page shows nothing rather than a dead button.
  if (mode === "public" || !ACCOUNT_QUOTE_SLUGS.has(connectionProviderSlug(slug))) return null;
  return <button type="button" disabled aria-label={`Connect ${name} · Coming soon`}
    title="Account connections and execution are coming soon. Existing quote integrations remain available."
    className={light ? styles.accountLink : "mr-2 inline-flex shrink-0 items-center rounded-full border border-[var(--color-line)] px-2 py-1.5 text-[12.5px] font-semibold text-[var(--color-orange-deep)] transition hover:border-[var(--color-orange)]/50 hover:bg-[var(--color-canvas)]"}>
    <LockKeyhole size={11} className="mr-1 inline" />Coming soon
  </button>;
}

function QuoteRow({ row, best, selected, flash, onPick, mode, connected }: { row: PriceRow; best: boolean; selected: boolean; flash?: "up" | "down"; onPick: () => void; mode: "app" | "public"; connected: boolean }) {
  const tag = BASIS[row.basis];
  return (
    <li className={cn("flex items-center rounded-xl border transition", selected ? "border-[var(--color-orange)]/40 bg-[var(--color-lavender)]" : "border-transparent hover:bg-[var(--color-canvas)]")}>
      <button
        type="button"
        onClick={onPick}
        aria-pressed={selected}
        className="flex min-w-0 flex-1 items-center gap-2 rounded-xl px-2.5 py-2.5 text-left"
      >
        <span className="flex min-w-0 flex-1 flex-col gap-0.5">
          <span className="flex flex-wrap items-center gap-1.5">
            <span className="text-[13.5px] font-semibold text-[var(--color-ink)]"><ProviderWordmark slug={row.providerSlug} name={row.providerName} src={row.logoUrl} size="compact" /></span>
            {best ? <span className="rounded-md bg-[var(--color-orange)] px-1.5 py-px text-[12.5px] font-bold text-[#fff]">{row.profileAssessment ? "Lowest documented estimate" : "Best price"}</span> : null}
            <span title={tag.hint} className={cn("rounded-md px-1.5 py-px text-[12px] font-bold", tag.cls)}>
              {tag.label}
            </span>
            {row.partial ? <span className="rounded-md bg-[var(--color-bad-bg)] px-1.5 py-px text-[12px] font-bold text-[var(--color-bad)]">partial reference</span> : null}
            {row.side === "payer" ? <span title="A service your sender pays. You only need your bank account." className="rounded-md bg-[#e8f1ff] px-1.5 py-px text-[12px] font-bold text-[#1b4a85]">sender’s service</span> : null}
            <WebCheckBadge checks={row.webChecks} />
          </span>
          <span className="truncate text-[13px] text-[var(--color-muted)]">
            {(() => {
              const f = formatProviderFee(row);
              return f ? `fee ${f}` : "fee: confirm at provider";
            })()}
            {row.delivery ? ` · ${row.delivery}` : ""}
            {row.totalCostPct !== null ? ` · ${row.totalCostPct.toFixed(2)}% all-in` : ""}
          </span>
          {row.profileAssessment ? <span className={cn("text-[12px]", row.profileAssessment.status === "documented" ? "text-[var(--color-ok)]" : "text-[var(--color-warn)]")}>{row.profileAssessment.status === "documented" ? "Documented profile match" : "Profile unconfirmed"}</span> : null}
          <span className="truncate text-[12px] text-[var(--color-faint)]" title={priceSourceTime(row.observedAt, row.basis)}>{priceSourceTime(row.observedAt, row.basis)}</span>
        </span>
        <span className="flex shrink-0 flex-col items-end">
          <span className={cn("text-[14px] font-semibold tabular text-[var(--color-ink)]", flash === "up" && "railor-flash-up", flash === "down" && "railor-flash-down")}>{money(row.recipientAmount)}</span>
          {row.shortfall ? (
            <span className={cn("text-[12.5px] font-semibold tabular", row.shortfall > 0 ? "text-[var(--color-bad)]" : "text-[var(--color-ok)]")}>
              {row.shortfall > 0 ? "−" : "+"}
              {money(Math.abs(row.shortfall))}
            </span>
          ) : null}
        </span>
      </button>
      {/* A sender's service has nothing for the recipient to connect. */}
      {row.side === "payer" ? null : <ConnectionLink slug={row.providerSlug} name={row.providerName} mode={mode} connected={connected} />}
    </li>
  );
}

const directions = [
  { value: "receive", label: "Getting paid", icon: ArrowDownToLine },
  { value: "send", label: "Paying abroad", icon: ArrowUpFromLine },
] as const;
