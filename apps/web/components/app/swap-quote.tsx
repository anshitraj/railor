"use client";

import { ModeNavigation } from "../price/price-mode-tabs";
import { converterDirectory } from "../../lib/converter-result";
import { amountEditDelay, fetchPrices } from "../../lib/price-stream";
import { transferAmount } from "../../lib/transfer-amount";
import { useQuoteState, type InitialQuote, type QuoteSnapshot } from "../price/use-quote-state";
import { createComparisonTracker } from "../../lib/comparison-tracking";

import { comparisonResult, providerResult, recentComparisons } from "../../lib/recent-views";
import { HistoryScope, useRecordResult } from "./result-history";

import Link from "next/link";
import { contextForDirection, contextForPair, countryCurrency, CURRENCY_HOME_COUNTRY, defaultAmountForCurrency, pairForSender, presetsForCurrency } from "../../lib/price-destination";
import { ArrowDownToLine, ArrowUpFromLine } from "lucide-react";
import { profiles, QuotePicker } from "./quote-picker";

import { PairActions, TransferBookmarkButton } from "../price/pair-actions";
import { DeferredGuides } from "../marketing/guides/deferred-guides";
import type { Plan } from "../../lib/plans";
import { savedProviderSlug, savedTransferHref } from "../../lib/saved-transfer";
import { goHref } from "../../lib/provider-go";
import type { SavedPair } from "../../lib/saved-pairs";
import { Suspense, useCallback, useContext, useEffect, useRef, useState } from "react";
import { ArrowDownUp, ArrowLeftRight, ArrowUpRight, BellPlus, Info, LoaderCircle, LockKeyhole, RefreshCw, Search, ShieldCheck, TriangleAlert } from "lucide-react";
import type { CustomerContext, PriceBasis, PriceCheckResult, PriceRow, RowWebCheck } from "@railor/core";
import { Flag, cn, type PickerOption } from "@railor/ui";
import { fallbackFill } from "../marketing/logo-fallback";
import { ProviderLogo } from "./provider-logo";
import { ProviderWordmark } from "./provider-wordmark";
import { connectionProviderSlug, priceSourceTime } from "../../lib/connection-navigation";
import { PriceProviderBrowser, type ProviderQuoteAdvice } from "./price-provider-browser";
import { providerLink, providerSite } from "../../lib/provider-sites";
import { AmountInput, QuoteAmount, RollingRate } from "../price/animated-amount";
import { CurrencyPicker } from "../price/currency-picker";
import { CardPricingComingSoon } from "../price/pay-method-select";
import { contextParams, priceResponseMatches } from "../../lib/price-response";
import { hasPromotion, isCashFirstProvider, needsEligibilityCheck, payoutLabel, priceRowKey, pricingSourceLabel, providerIdentity } from "../../lib/price-display";
import { OpeningPayout } from "../price/opening-payout";
import { repeatTransfer } from "../../lib/transfer-breakdown";
import { comparisonView, isComparablePayout, nextPriceExpiry } from "../../lib/price-view";
import { formatProviderFee, isUnquotedFxSpread } from "../../lib/fee-level";
import { PriceModeTabs } from "./price-panels";
import { useBankWires, type InitialBanks } from "../price/use-bank-wires";
import { RouteOptionPicker } from "./route-option-picker";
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

function otherModeActive() {
  const mode = new URLSearchParams(window.location.search).get("mode");
  return mode === "gateways" || mode === "stablecoin";
}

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
  const place = <><Flag code={country} size={14} round />{" "}<span className="truncate">{senderCountryName(country)}</span></>;
  return (
    <span className="inline-flex min-w-0 items-center gap-1 text-[11.5px] sm:text-[12.5px]">
      <span className="shrink-0 font-medium text-[var(--color-muted)]">{" from "}</span>
      {choices.length < 2 ? (
        <span className="inline-flex min-w-0 items-center gap-1 font-semibold text-[var(--color-ink)]">{place}</span>
      ) : (
        <RouteOptionPicker
          compact label="Country you send from" value={country} onChange={onChange} menuWidth={260} showCode={false}
          options={choices.map(({ code, name }) => ({ value: code, label: name }))
            .sort((a, b) => a.label.localeCompare(b.label, "en"))}
          renderMark={code => <Flag code={code} size={14} round />}
        />
      )}
    </span>
  );
}

const BASIS: Record<PriceBasis, { label: string; cls: string; hint: string }> = {
  exact: { label: "Your account", cls: "bg-[var(--color-ok-bg)] text-[var(--color-ok)]", hint: "A live quote from your connected account; check whether fees and total debit are complete." },
  live_public: { label: "Public quote", cls: "bg-[#e8f1ff] text-[#1b4a85]", hint: "Price published by the provider. Confirm eligibility and your final price before sending." },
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
  initialQuote: InitialQuote | QuoteSnapshot;
  initialBanks?: InitialBanks;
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

export function SwapQuote({ mode, basePath, currencies, initial, initialQuote, initialPrices, initialBanks, executable, connected, savedPairs, initialProvider, guest = false, entityCountry = null, detectedCountry = null, accountEmail = null, alertPlan = "free" }: SwapQuoteProps) {
  const navigation = useContext(ModeNavigation);
  const [opening, setOpening] = useState(true);
  const [saved, setSaved] = useState<SavedPair[]>(savedPairs ?? []);
  const [from, setFrom] = useState(initial.from);
  const [to, setTo] = useState(initial.to);
  const historyScope = useContext(HistoryScope);
  const record = useRecordResult();
  const completedCheck = useRef<PriceCheckResult | null>(null);
  const [analytics] = useState(() => createComparisonTracker("full"));
  const locating = useRef(false);
  const [amountText, setAmountText] = useState(String(initial.amount));
  const market = initial.market;
  const [context, setContext] = useState(initial.context);
  const [chosenDirection, setChosenDirection] = useState<"send" | "receive" | null>(null);
  const stream = "renderedAt" in initialQuote ? undefined : initialQuote;
  const { early, setEarly, response, setResponse: setResult, error, setError, loading, setLoading, fetchedAt, setFetchedAt, now, setNow, controller } =
    useQuoteState(stream, initialPrices, "renderedAt" in initialQuote ? initialQuote : undefined);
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
  const streamed = priceResponseMatches(early, { from, to, amount, market, context, destinationCountry }) ? early : null;
  const freshStream = streamed && (!final || Date.parse(streamed.generatedAt) > Date.parse(final.generatedAt)) ? streamed : null;
  const result = freshStream ?? final;
  const comparing = Boolean(freshStream);
  const showOpening = opening && loading && !picked && !result && !error && !cardComingSoon
    && from === initial.from && to === initial.to && amount === initial.amount
    && context === initial.context && destinationCountry === initial.destinationCountry;
  const contextCurrent = Boolean(result);
  useEffect(() => {
    if (final || error) analytics.resume(from, to, final);
  }, [analytics, from, to, final, error]);

  function setPicked(slug: string, rowKey?: string) {
    const next = { scope, slug, rowKey };
    selectionRef.current = next;
    setSelection(next);
    const row = wires.rows.find(r => wireKey(r) === slug) ?? visibleRows.find(r => priceRowKey(r) === rowKey)
      ?? visibleRows.find(r => r.providerSlug === slug);
    if (final && result && row && !slug.startsWith("swift-")) {
      analytics.interact(from, to, result);
      const q = new URLSearchParams({ from, to, amount: String(amount), market: market ? "1" : "0", ...contextParams(context) });
      if (destinationCountry) q.set("destinationCountry", destinationCountry);
      const slugKey = savedProviderSlug(slug);
      if (slugKey) q.set("provider", slugKey);
      const summary = comparisonResult(result, q, row);
      if (summary) record(summary);
    }
  }

  const load = useCallback(async (options?: { background?: boolean; poll?: boolean; fresh?: boolean; editedAmount?: number }) => {
    const amount = options?.editedAmount ?? Number(amountText);
    if (!from || !to || from === to || !(amount > 0) || cardComingSoon) return;
    setOpening(false);
    const check = options?.poll ? undefined : analytics.begin(from, to);
    controller.current?.abort();
    setEarly(null);
    const ctl = new AbortController();
    controller.current = ctl;
    setLoading(true);
    setManualRefreshing(!options?.background);
    const q = new URLSearchParams({ from, to, amount: String(amount), market: market ? "1" : "0", ...contextParams(context) });
    if (destinationCountry) q.set("destinationCountry", destinationCountry);
    try {
      const freshFlag = options?.fresh ? "&fresh=1" : "";
      const body = await fetchPrices(`/api/prices?${q}&view=converter&directory=gzip${options?.poll ? "&intent=poll" : ""}${freshFlag}`, ctl.signal, prices => {
        if (controller.current !== ctl || ctl.signal.aborted) return;
        setNow(Date.now());
        setEarly(prices);
      });
      if (controller.current !== ctl || ctl.signal.aborted) return;
      if (!priceResponseMatches(body, { from, to, amount, market, context, destinationCountry })) {
        throw new Error("The returned prices did not match this transfer. Please refresh.");
      }
      // Flash rows whose price moved since the last poll of the same request.
      const moves: Record<string, "up" | "down"> = {};
      for (const row of body.rows) {
        const key = priceRowKey(row);
        const before = previous.current[key];
        if (before !== undefined && row.recipientAmount !== null && row.recipientAmount !== before) moves[key] = row.recipientAmount > before ? "up" : "down";
      }
      setFlashes(moves);
      setNow(Date.now());
      setResult(body);
      setError("");
      setFetchedAt(Date.now());
      const pin = selectionRef.current;
      const savedSlug = pin.scope === scope ? savedProviderSlug(pin.slug) : undefined;
      if (mode === "app" && savedSlug) q.set("provider", savedSlug);
      if (!options?.poll) {
        analytics.finish(check, body);
        completedCheck.current = body;
      }
      // Never let an in-flight bank check navigate away from another mode.
      const url = basePath + "?" + q;
      navigation?.rememberBank(url);
      if (location.pathname === basePath && !otherModeActive() && location.pathname + location.search !== url) {
        window.history.replaceState(null, "", url);
      }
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
  }, [cardComingSoon, from, to, amountText, market, context, destinationCountry, basePath, scope, mode, analytics, navigation]);

  // Start a completed amount in this event, before the provider panels render.
  // Individual digits keep their debounce and cancel any older request now.
  function editAmount(text: string, delay = 0) {
    if (text === amountText) return;
    controller.current?.abort();
    controller.current = null;
    setResult(null);
    setEarly(null);
    setError("");
    setOpening(false);
    setAmountText(text);
    editDelay.current = delay;
    if (delay || !(Number(text) > 0) || from === to || cardComingSoon) return;
    previous.current = {};
    lastInput.current = JSON.stringify([from, to, text, market, context, destinationCountry]);
    void load({ background: true, editedAmount: Number(text) });
  }

  // Re-quote on any input change (typing waits a beat); a new pair resets the flash baseline.
  useEffect(() => {
    const key = JSON.stringify([from, to, amountText, market, context, destinationCountry]);
    if (lastInput.current === key) return;
    const delay = editDelay.current;
    editDelay.current = 0;
    const initialLoad = !lastInput.current;
    lastInput.current = key;
    if (initialLoad) return;
    setOpening(false);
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
      if (!document.hidden && time - touchedAt.current < IDLE_AFTER_MS && time - fetchedAt >= REFRESH_SECONDS * 1000 && !otherModeActive())
        void load({ background: true, poll: true });
    };
    const timer = window.setInterval(poll, 1000);
    document.addEventListener("visibilitychange", poll);
    window.addEventListener("railor:bank-visible", poll);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", poll);
      window.removeEventListener("railor:bank-visible", poll);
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
    setNow(Date.now());
    setResult(previous => previous && priceResponseMatches(previous, { from, to, amount, market, context, destinationCountry })
      ? { ...previous, rows: [...previous.rows.filter(row => row.providerSlug !== quote.providerSlug), quote] }
      : previous);
    return null;
  }

  const { quotes, estimates, excluded, best, stale, conflicted, mismatched } = comparisonView(result, now);
  const wires = useBankWires(from, to, amount, initialBanks);
  const pickedWire = wires.rows.find(row => wireKey(row) === picked);
  function candidates() {
    const covered = new Set([...quotes, ...excluded].map(row => providerIdentity(row.providerSlug)));
    return converterDirectory(result).filter(candidate => candidate.profileAssessment?.status !== "not_supported" && !covered.has(providerIdentity(candidate.providerSlug)));
  }
  const visibleRows = [...quotes, ...estimates];
  const pickedPrice = !picked ? null : selection.rowKey
    ? visibleRows.find(row => priceRowKey(row) === selection.rowKey)
    : visibleRows.find(row => row.providerSlug === picked) ?? visibleRows.find(row => providerIdentity(row.providerSlug) === providerIdentity(picked));
  const selectedCandidate = picked && !pickedPrice ? candidates().find(candidate => candidate.providerSlug === providerIdentity(picked)) ?? null : null;
  const selectedWire = pickedWire ?? (!picked && !loading && !quotes.length && !estimates.length ? wires.rows[0] : undefined);
  const selected = selectedWire ?? (picked && !picked.startsWith("swift-") ? pickedPrice ?? null : best);
  const presets = presetsForCurrency(from);
  // Only the displayed calculation changes. History, provider ranking and evidence retain the actual quote.
  const [repeatKey, setRepeatKey] = useState<string | null>(null);
  const offerKey = selected?.publicOffer ? scope + priceRowKey(selected) : null;
  const repeating = offerKey != null && repeatKey === offerKey;
  const displayed = repeating && selected ? repeatTransfer(selected, amount, from) : selected;
  const offerPreview = offerKey ? {
    repeat: repeating, price: displayed, toggle: () => setRepeatKey(repeating ? null : offerKey),
  } : undefined;
  const quotedRate = displayed?.rate && Number.isFinite(displayed.rate) && displayed.rate > 0 ? displayed.rate : null;
  const rate = quotedRate ?? (repeating ? null : result?.reference?.rate ?? null);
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
      if (asked.has("from") || asked.has("to") || asked.has("amount")) {
        linkedQuote.current = controller.current;
        return;
      }
      const last = recentComparisons(historyScope)[0];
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
    // Record the same visible row as the calculator, once per completed check. Polls do not create history.
    if (!final || !selected || (completedCheck.current !== final && (!linkedQuote.current || linkedQuote.current !== controller.current))) return;
    completedCheck.current = null;
    linkedQuote.current = null;
    const query = new URLSearchParams({ from, to, amount: String(amount), market: market ? "1" : "0", ...contextParams(context) });
    if (destinationCountry) query.set("destinationCountry", destinationCountry);
    const provider = savedProviderSlug(picked ?? selected.providerSlug);
    if (provider) query.set("provider", provider);
    const summary = comparisonResult(final, query, selected);
    if (summary) record(summary);
  }, [final, controller, from, to, amount, market, context, destinationCountry, picked, selected, record]);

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
  const cta: { onOpen?: () => void; label: string; href?: string; external?: boolean; disabled?: boolean } = !valid
    ? { label: from === to ? "Pick two different currencies" : "Enter an amount", disabled: true }
    : selectedWire
      ? { label: selectedWire.bank.feeSource ? "View bank fee schedule" : "View rate source", href: selectedWire.bank.feeSource ?? selectedWire.source.url, external: true }
    : site
      ? { onOpen: recordHandoff, label: `Go to ${chosenName}`, href: outbound ?? site, external: true }
      : sourceUrl
        ? { label: `See ${chosenName}’s pricing`, href: sourceUrl, external: true }
        : { label: loading ? "Fetching prices…" : chosenName ? `${chosenName} has no public site link yet` : "Select a provider", disabled: true };

  const continuation = cta.href ? (
    <Link
      href={cta.href}
      prefetch={false}
      onClick={cta.onOpen}
      target={cta.external ? "_blank" : undefined}
      rel={cta.external ? "noreferrer noopener" : undefined}
      className="mt-0.5 inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-full bg-[var(--color-orange)] px-5 py-2.5 text-[14px] font-bold text-[#fff] shadow-sm transition hover:bg-[#d94c22] sm:py-2 sm:text-[13px] sm:min-h-10"
    >
      {cta.label}
      {cta.external ? <ArrowUpRight size={16} /> : null}
    </Link>
  ) : null;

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
            {!cardComingSoon && <RefreshRing fetchedAt={fetchedAt} loading={loading} valid={valid} onClick={() => { wires.retry(); void load({ fresh: true }); }} />}
          </div>
          {!contextCurrent && !cardComingSoon ? <span role="status" className="sr-only">Checking this profile…</span> : null}

          {cardComingSoon ? <CardPricingComingSoon personal={context.profile === "personal"} onCompare={() => setContext(c => ({ ...c, paymentMethod: c.profile === "personal" ? "transfer_service" : "local_bank" }))} /> : <>
          <div className="grid grid-cols-1 grid-rows-[auto_0_auto] gap-0.5 sm:gap-[3px]">
            <div className="rounded-2xl border border-transparent bg-[var(--color-canvas)] px-3 pt-1.5 pb-3 transition focus-within:border-[var(--color-ink)] sm:pt-2 sm:pb-3">
              {/* On a phone a long country name pushes the presets to their own line instead of being cut short. */}
              <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1">
                <div className="flex min-w-0 items-center gap-1">
                  <label htmlFor="swap-amount" className="shrink-0 text-[11.5px] font-medium text-[var(--color-muted)] sm:text-[12.5px]">
                    {context.direction === "receive" ? (context.profile === "personal" ? "Your sender sends" : "Your client sends") : "You send"}
                  </label>
                  {context.direction === "send" ? <SenderCountry country={context.country} currency={from} onChange={sendFrom} /> : null}
                </div>
                <div className="ml-auto flex shrink-0 gap-1 max-[351px]:gap-0">
                  {presets.map((p) => (
                    <button
                      key={p.value}
                      type="button"
                      onClick={() => {
                        customAmountRef.current = false;
                        editAmount(String(p.value));
                      }}
                      className={cn("max-md:min-h-9 max-md:min-w-9 max-[351px]:min-w-8 max-[351px]:px-1 rounded-md px-1.5 py-0.5 text-[11.5px] font-bold transition sm:text-[12.5px]", amount === p.value ? "bg-[var(--color-ink)] text-[#fff]" : "text-[var(--color-muted)] hover:text-[var(--color-ink)]")}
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
                    customAmountRef.current = true;
                    const text = transferAmount(e.target.value.replace(/[^\d.,]/g, "")).replace(/(\..*)\./g, "$1").slice(0, 12);
                    editAmount(text, amountEditDelay(e.nativeEvent));
                  }}
                  className="min-w-0 flex-1 bg-transparent font-display text-[clamp(1.25rem,5.2vw,1.75rem)] leading-tight font-semibold tracking-tight text-[var(--color-ink)] outline-none placeholder:text-[var(--color-faint)]"
                />
                <QuickPicks options={currencies} exclude={[from, to]} onPick={(c) => setPair(c, to)} />
                <CurrencyPicker compact label="Send currency" value={from} options={currencies} onChange={(c) => (c === to ? swap() : setPair(c, to))} />
              </div>
            </div>

            <button
              type="button"
              onClick={swap}
              aria-label="Swap currencies"
              className="z-10 grid size-8 place-self-center place-items-center rounded-full border-[3px] border-[var(--color-surface)] bg-[var(--color-ink)] text-[#fff] transition hover:bg-[#2a2722] sm:size-8"
            >
              <span className="grid motion-safe:transition-transform" style={{ rotate: (from > to) === (initial.from > initial.to) ? "0deg" : "180deg" }}><ArrowDownUp size={14} className="sm:size-[15px]" /></span>
            </button>

            <div className="rounded-2xl border border-[var(--color-line)] bg-[var(--color-canvas)] px-3 pt-3 pb-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11.5px] font-medium text-[var(--color-muted)] sm:text-[12.5px]">{selectedWire ? "Bank buying rate" : repeating ? "Repeat transfer estimate" : selected ? payoutLabel(selected) : "Recipient payout"}</span>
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
                  {selectedWire ? (
                    <>₹{selectedWire.bank.latest.rate.toFixed(4)} / {from}</>
                  ) : showOpening && initialPrices && stream ? (
                    <Suspense fallback="…">
                      <OpeningPayout first={initialPrices} complete={stream} initial={initial} />
                    </Suspense>
                  ) : (
                    <QuoteAmount key={`${from}-${to}`} value={displayed?.recipientAmount ?? null} identity={selected ? priceRowKey(selected) : undefined} placeholder={loading ? "…" : "—"} />
                  )}
                </output>
                <QuickPicks options={currencies} exclude={[from, to]} onPick={(c) => setPair(from, c)} />
                <CurrencyPicker compact label="Receive currency" value={to} options={currencies} onChange={(c) => (c === from ? swap() : setPair(from, c))} />
              </div>
              {!loading && !selected && result && (
                <p className="mt-2 text-xs text-[var(--color-muted)]" role="status">
                  {picked ? "The selected price is unavailable. Choose another provider below."
                    : quotes.length ? "No complete regular price yet. Select a result below to check its terms."
                      : stale.length ? "Earlier prices have expired. Refresh to check for new quotes."
                        : "No current quote for this transfer. Try a different amount."}
                </p>
              )}
              {selected && !repeating && !selectedWire && isComparablePayout(selected) && (
                <p className="mt-2 text-xs leading-relaxed text-[var(--color-muted)]">
                  {pricingSourceLabel(selected, now)} · {formatProviderFee(selected, from)} fee
                  {needsEligibilityCheck(selected) && " · Account approval may apply"}
                </p>
              )}
              {(repeating || selectedWire || (selected && !isComparablePayout(selected))) && (
                <div className="mt-1 flex flex-wrap items-center justify-between gap-1.5 text-[11px] text-[var(--color-muted)] sm:gap-2 sm:text-[12px]">
                  <span>
                    {selectedWire ? (
                      "Rate only · Final payout unknown"
                    ) : isUnquotedFxSpread(selected) ? (
                      "Reference rate · FX spread extra"
                    ) : repeating ? (displayed ? "Repeat transfer estimate" : "Regular price unavailable") : selected?.publicOffer ? (
                      selected.publicOffer.fundingMethod ? `First transfer · ${selected.publicOffer.fundingMethod}` : "First transfer offer"
                    ) : selected && hasPromotion(selected) ? "Discounted price · check offer terms"
                      : selected?.missing?.[0] ?? (selected ? pricingSourceLabel(selected, now) + " · Confirm final fees and account terms" : null)}
                  </span>
                </div>
              )}
            </div>
          </div>

          {rate !== null && !selectedWire ? (
            <button type="button" onClick={() => setInverted((v) => !v)} className="inline-flex max-md:min-h-9 w-fit items-center gap-1.5 px-1 text-[11.5px] text-[var(--color-muted)] transition hover:text-[var(--color-ink)] sm:text-[12px]" title="Flip the rate">
              <Info size={12.5} />
              {!quotedRate && "Mid-market · "}{inverted ? <>1 {to} ≈ <RollingRate value={1 / rate} /> {from}</> : <>1 {from} ≈ <RollingRate value={rate} /> {to}</>}
              <ArrowLeftRight size={11.5} />
            </button>
          ) : null}

          {continuation ?? (
            <button type="button" disabled className="mt-0.5 w-full rounded-full bg-[var(--color-canvas)] px-5 py-2.5 text-[14px] font-semibold text-[var(--color-muted)] sm:py-2 sm:text-[13px] sm:min-h-10">
              <LockKeyhole size={14} className="mr-2 inline" />{cta.label}
            </button>
          )}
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
      <PriceProviderBrowser priceResult={result} continuation={continuation} guest={guest} offerPreview={offerPreview} comparing={comparing} wires={wires}
        opening={showOpening && stream ? { initial, complete: stream, banks: initialBanks } : undefined}
        profile={context.profile} generatedAt={result?.generatedAt}
        rows={quotes} estimates={estimates} receiving={context.direction === "receive" || context.profile !== "personal"} direction={context.direction} paymentMethod={context.paymentMethod} onChangePaymentMethod={(method) => setContext((current) => ({ ...current, paymentMethod: method }))} excluded={excluded} stale={stale} conflicted={conflicted} mismatched={mismatched} unavailable={result?.unavailable ?? []} plan={alertPlan} selected={selected} best={best} onSelect={setPicked} candidates={candidates} selectedCandidate={selectedCandidate}
        bookmark={bookmark && valid && (guest || savedPairs) ? <TransferBookmarkButton transfer={bookmark} saved={saved} onSaved={setSaved} guest={guest} /> : null}
        onGetQuote={valid && !cardComingSoon ? getProviderQuote : undefined}
        from={from} to={to} amount={amount} loading={loading || (valid && !cardComingSoon && !result && !error)} refreshing={manualRefreshing && !comparing} checked={comparing ? "just now" : <CheckedAgo fetchedAt={fetchedAt} />} flashes={flashes}
        reference={result?.reference ?? null}
        rateAlerts={valid && (guest ? (
          <Link prefetch={false} className={styles.providerAction} title="Sign in to set rate alerts"
            href={`/login?next=${encodeURIComponent(savedTransferHref(bookmark ?? { ...transfer, context }))}`}>
            <BellPlus size={15} aria-hidden />Get rate alerts
          </Link>
        ) : savedPairs && (
          <PairActions key={from + ":" + to} transfer={{ ...transfer, profile: context.profile }} saved={saved}
            onSaved={setSaved} plan={alertPlan} email={accountEmail}
            bestRate={!comparing && best?.recipientAmount && amount > 0 ? best.recipientAmount / amount : null} />
        ))}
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
      {result?.surveyEstimates?.length && result.reference && !loading && !comparing &&
        result.input.amount === amount && result.input.sourceCurrency === from && result.input.destinationCurrency === to ? (
        <details className="price-surface mt-3 p-4 text-sm">
          <summary className="cursor-pointer font-semibold">Historical fee scenarios · {result.surveyEstimates.length}</summary>
          <p className="mt-3">{result.surveyEstimates[0]!.assumption}</p>
          <p className="mt-1 text-xs text-[var(--color-muted)]">
            Reference FX · 1 {from} = {rateText(result.reference.rate)} {to} · {result.reference.source} · {result.reference.observedAt}
          </p>
          <ul className="mt-3 divide-y divide-[var(--color-line)]">
            {result.surveyEstimates.map(item => <li className="py-3" key={item.providerSlug}>
              <div className="flex flex-wrap justify-between gap-2">
                <strong>{item.providerName}</strong>
                <span>Illustrative payout ≈ {money(item.estimatedPayout)} {item.destinationCurrency}</span>
              </div>
              <div className="text-xs text-[var(--color-muted)]">
                {item.paymentMethod} → {item.pickupMethod} · {money(item.fee)} {item.sourceCurrency} fee · {item.fxMarginPct}% FX margin ·{" "}
                <a className="underline" href={item.source.url} target="_blank" rel="noreferrer">{item.source.label} · {item.observedAt}</a>
              </div>
            </li>)}
          </ul>
        </details>
      ) : null}
      </>}
    </div>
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
            {row.partial || row.costComplete === false ? <span className="rounded-md bg-[var(--color-bad-bg)] px-1.5 py-px text-[12px] font-bold text-[var(--color-bad)]">partial reference</span> : null}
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
          <span className="break-words text-[12px] text-[var(--color-muted)]">{row.source.label} · {priceSourceTime(row.observedAt, row.basis)}</span>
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
