"use client";

import { amountEditDelay, fetchPrices } from "../../lib/price-stream";
import { useQuoteState, type InitialQuote } from "./use-quote-state";
import { createComparisonTracker } from "../../lib/comparison-tracking";

import Link from "next/link";
import { useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { ArrowDownUp, ArrowRight, ChevronRight, CircleAlert, CircleCheck, FileUp, RefreshCw } from "lucide-react";
import type { CustomerContext, PriceCheckResult, PriceRow } from "@railor/core";
import { type PickerOption } from "@railor/ui";
import { ProfileGlyph } from "../app/nav-icons";
import { ProfileGlassSwitch } from "../ui/liquid-glass";
import { ProviderLogo } from "../app/provider-logo";
import { headlineRows } from "../../lib/headline-price";
import { DashboardPreview, useRecordResult } from "../app/result-history";
import { comparisonResult } from "../../lib/recent-views";
import { contextParams, priceResponseMatches } from "../../lib/price-response";
import { priceView } from "../../lib/price-view";
import { benchmarkCost } from "../../lib/price-cost";
import { formatProviderFee, isUnquotedFxSpread } from "../../lib/fee-level";
import { isPartialPublishedReference } from "../../lib/price-sort";
import { isCashFirstProvider, priceRowKey, pricingSourceLabel } from "../../lib/price-display";
import { AmountInput, QuoteAmount, RollingPrice } from "./animated-amount";
import { defaultPriceCountry } from "../../lib/price-destination";
import { CurrencyPicker } from "./currency-picker";
import { CardPricingComingSoon, PayMethodSelect } from "./pay-method-select";
import { PriceLoadingMark } from "./price-loading-mark";
import styles from "./price.module.css";

/**
 * The calculator people meet first: an amount, two currencies and who is
 * sending, answered with the best price that profile can actually use and
 * the next two options. It uses the same price check, rules and refresh as
 * the full comparison, and hands off to it with every choice carried over.
 */

const REFRESH_SECONDS = 60;
const PRESETS = [100, 500, 1_000, 5_000, 10_000];
const PROFILES = [
  { value: "personal", label: "Personal" },
  { value: "freelancer", label: "Freelancer" },
  { value: "business", label: "Business" },
] as const;

const percent = (bps: number) => (Math.abs(bps) / 10_000).toLocaleString("en-US", { style: "percent", minimumFractionDigits: 2, maximumFractionDigits: 2 });

type Profile = (typeof PROFILES)[number]["value"];

export interface QuickQuoteProps {
  variant: "hero" | "app";
  currencies: PickerOption[];
  initial: { from: string; to: string; amount: number; context: CustomerContext };
  initialPrices?: Promise<PriceCheckResult | null>;
  initialQuote?: InitialQuote;
  /** Where "compare all" goes: the public page or the workspace page. */
  compareBase: string;
  /** The workspace's own country, when known; otherwise India-receiving rules apply as on the price page. */
  entityCountry?: string | null;
}

const money = (n: number | null | undefined, digits = 2) =>
  n === null || n === undefined || !Number.isFinite(n) ? "—" : n.toLocaleString("en-US", { minimumFractionDigits: digits, maximumFractionDigits: digits });


/** Same derivation as the full price page, so both screens price the same situation. */
function contextFor(from: string, to: string, profile: Profile, entityCountry: string | null | undefined, previous: CustomerContext): CustomerContext {
  const entity = entityCountry ?? "";
  const direction = (!entity || entity === "IN") && to === "INR" ? "receive" : "send";
  // Personal money usually comes through the sender's transfer app; a client invoice by bank transfer.
  const keepMethod = profile !== "personal" && previous.paymentMethod && previous.paymentMethod !== "transfer_service" ? previous.paymentMethod : undefined;
  const rawCountry = defaultPriceCountry(entity, from, direction);
  const country = direction === "send" && rawCountry === "IN" && from !== "INR" ? defaultPriceCountry(null, from, "send") : rawCountry;
  return {
    ...previous,
    profile,
    country,
    direction,
    purpose: profile === "personal" ? "personal" : previous.purpose === "personal" ? "services" : previous.purpose,
    paymentMethod: direction === "receive" ? (profile === "personal" ? "transfer_service" : keepMethod ?? "local_bank") : undefined,
  };
}

/** When a dated estimate was collected, in words. */
function collected(observedAt: string, now: number) {
  const at = Date.parse(observedAt);
  if (!Number.isFinite(at)) return "Dated estimate";
  const hours = Math.max(0, (now - at) / 3_600_000);
  if (hours < 1) return `Collected ${Math.max(1, Math.round(hours * 60))} min ago`;
  if (hours < 48) return `Collected ${Math.round(hours)}h ago`;
  return `Collected ${new Date(at).toLocaleDateString("en-GB", { day: "numeric", month: "short" })}`;
}

function ago(ms: number) {
  const s = Math.max(0, Math.round(ms / 1000));
  return s < 3 ? "just now" : s < 60 ? `${s}s ago` : `${Math.round(s / 60)} min ago`;
}

export function QuickQuote({ variant, currencies, initial, initialQuote, initialPrices, compareBase, entityCountry }: QuickQuoteProps) {
  const root = useRef<HTMLDivElement>(null);
  const [from, setFrom] = useState(initial.from);
  const [to, setTo] = useState(initial.to);
  const [amountText, setAmountText] = useState(String(initial.amount));
  const [context, setContext] = useState<CustomerContext>(initial.context);
  const { early, setEarly, response, setResponse, error, setError, loading, setLoading, fetchedAt, setFetchedAt, now, setNow, controller } = useQuoteState(initialQuote, initialPrices);
  const [spin, setSpin] = useState(0);
  const lastInput = useRef("");
  const editDelay = useRef(0);
  const record = useRecordResult();
  const preview = useContext(DashboardPreview);
  const [analytics] = useState(() => createComparisonTracker("quick"));

  const amount = Number(amountText);
  const valid = Boolean(from && to && from !== to && amount > 0);
  const cardComingSoon = context.direction === "receive" && context.paymentMethod === "card";
  const request = useMemo(() => ({ from, to, amount, market: true, context }), [from, to, amount, context]);
  const final = priceResponseMatches(response, request) ? response : null;
  const streamed = priceResponseMatches(early, request) ? early : null;
  const freshStream = streamed && (!final || Date.parse(streamed.generatedAt) > Date.parse(final.generatedAt)) ? streamed : null;
  const result = freshStream ?? final;
  const comparing = Boolean(freshStream);
  const { quotes, estimates, excluded, best } = priceView(result, now);
  // Live and published prices rank first; consumer estimates are listed after them and never called "best".
  const priced = [...quotes, ...estimates].filter((row) => row.recipientAmount !== null);
  const ranked = priced
    .filter((row) => row.basis !== "market_estimate")
    .sort((a, b) => Number(isPartialPublishedReference(a)) - Number(isPartialPublishedReference(b)) || (b.recipientAmount ?? -Infinity) - (a.recipientAmount ?? -Infinity));
  const dated = priced.filter((row) => row.basis === "market_estimate").sort((a, b) => b.recipientAmount! - a.recipientAmount!);
  const options: PriceRow[] = [...ranked, ...dated];
  // Cash-paid providers never headline while an easier price exists, and sit fourth in the list below.
  const easy = (row: PriceRow) => !isCashFirstProvider(row.providerSlug);
  // A one-time offer never headlines while a regular price exists.
  const headline = headlineRows(ranked, dated);
  const headlineBest = best && headline.quotes.includes(best) ? best : null;
  const top = headline.quotes.find(easy) ?? (headlineBest && easy(headlineBest) ? headlineBest : null) ?? headline.estimates.find(easy) ?? headline.quotes[0] ?? headlineBest ?? headline.estimates[0] ?? null;
  const topIsEstimate = Boolean(top && top.basis === "market_estimate");
  const estimateBeatsBest = Boolean(best?.recipientAmount != null && dated.some((row) => row.recipientAmount! > best.recipientAmount!));
  const midRate = result?.reference?.rate ?? null;
  const query = new URLSearchParams({ from, to, amount: String(amount || ""), market: "1", ...contextParams(context) }).toString();
  const compareHref = `${compareBase}?${query}`;
  const invoiceHref = `/app/freelancer?${new URLSearchParams({ from: "prices", amount: amount > 0 ? String(amount) : "", currency: from, method: context.paymentMethod ?? "local_bank" })}#invoice`;

  function recordComparison() {
    if (comparing) return;
    if (valid && !cardComingSoon) analytics.interact(from, to, result);
    if (!result || !top || error || cardComingSoon) return;
    const summary = comparisonResult(result, new URLSearchParams(query), top);
    if (summary) record(summary);
  }

  const load = useCallback(async (intentional = false, fresh = false) => {
    if (!valid || cardComingSoon) return;
    const check = intentional ? analytics.begin(from, to) : undefined;
    controller.current?.abort();
    setEarly(null);
    const ctl = new AbortController();
    controller.current = ctl;
    setLoading(true);
    const q = new URLSearchParams({ from, to, amount: String(amount), market: "1", ...contextParams(context) });
    try {
      const url = `/api/prices?${q}&view=quick${intentional ? "&intent=compare" : ""}${fresh ? "&fresh=1" : ""}`;
      const requestPrice = async (signal: AbortSignal) => {
        const body = await fetchPrices(url, signal, prices => {
          if (controller.current !== ctl || ctl.signal.aborted || !priceResponseMatches(prices, request)) return;
          setNow(Date.now());
          setEarly(prices);
        });
        if (!priceResponseMatches(body, request)) throw new Error("Prices couldn’t load right now.");
        return body;
      };
      // Leaving Home detaches this consumer. A quick return can still use the
      // same provider request. User edits, retries and timed refreshes always go to the server.
      if (intentional || fresh) preview?.clear();
      const { result: body, fetchedAt } = preview && !intentional && !fresh
        ? await preview.read(url, () => requestPrice(AbortSignal.timeout(30_000)))
        : { result: await requestPrice(ctl.signal), fetchedAt: Date.now() };
      if (controller.current !== ctl || ctl.signal.aborted) return;
      if (intentional) {
        analytics.finish(check, body);
        const summary = comparisonResult(body, q);
        if (summary) record(summary);
      }
      setResponse(body);
      setError("");
      setNow(Date.now());
      setFetchedAt(fetchedAt);
    } catch (cause) {
      if (!ctl.signal.aborted && controller.current === ctl && (cause as Error).name !== "AbortError") {
        analytics.finish(check, null);
        setError((cause as Error).message || "Prices couldn’t load right now.");
        setFetchedAt(Date.now());
      }
    } finally {
      if (controller.current === ctl) {
        controller.current = null;
        setLoading(false);
      }
    }
  }, [valid, cardComingSoon, from, to, amount, context, request, record, analytics, preview]);

  // Any change re-quotes after a short pause (typing doesn't fire a request per key).
  useEffect(() => {
    const key = JSON.stringify([from, to, amountText, context]);
    if (lastInput.current === key) {
      // Strict Mode may have just cancelled the initial request on cleanup.
      if (!initialQuote && !response && !error && controller.current?.signal.aborted) void load();
      return;
    }
    const delay = editDelay.current;
    editDelay.current = 0;
    const initialLoad = !lastInput.current;
    lastInput.current = key;
    if (initialLoad) {
      if (!initialQuote) void load();
      return;
    }
    controller.current?.abort();
    setEarly(null);
    setLoading(valid && !cardComingSoon);
    if (!delay) {
      void load(true);
      return;
    }
    const timer = window.setTimeout(() => void load(true), delay);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [from, to, amountText, context]);

  useEffect(() => {
    let timer: number | undefined;
    let inView = false;
    const update = () => {
      window.clearInterval(timer);
      if (!inView || document.hidden) return;
      setNow(Date.now());
      timer = window.setInterval(() => setNow(Date.now()), 5000);
    };
    const observer = new IntersectionObserver(([entry]) => {
      inView = Boolean(entry?.isIntersecting);
      update();
    });
    observer.observe(root.current!);
    document.addEventListener("visibilitychange", update);
    return () => {
      window.clearInterval(timer);
      observer.disconnect();
      document.removeEventListener("visibilitychange", update);
    };
  }, []);
  useEffect(() => {
    if (!loading && valid && !cardComingSoon && !error && document.visibilityState === "visible" && fetchedAt && now - fetchedAt >= REFRESH_SECONDS * 1000) void load(false, true);
  }, [now, fetchedAt, loading, valid, cardComingSoon, error, load]);

  const setProfile = (profile: Profile) => setContext((previous) => contextFor(from, to, profile, entityCountry, previous));
  const pickTo = (code: string) => {
    if (code === from) return swap();
    setTo(code);
    setContext((previous) => contextFor(from, code, previous.profile as Profile, entityCountry, previous));
  };
  const pickFrom = (code: string) => {
    if (code === to) return swap();
    setFrom(code);
    setContext((previous) => contextFor(code, to, previous.profile as Profile, entityCountry, previous));
  };
  function swap() {
    setSpin((value) => value + 1);
    setFrom(to);
    setTo(from);
    setContext((previous) => contextFor(to, from, previous.profile as Profile, entityCountry, previous));
  }

  const activeProfile: Profile = context.profile === "sole_proprietor" ? "freelancer" : (context.profile as Profile);
  const pending = loading || (valid && !result && !error);
  const hero = variant === "hero";
  const topCost = top ? benchmarkCost(top, amount, midRate, to) : null;

  return (
    <div ref={root} className={styles.quote} data-variant={variant}>
      <div className={styles.card}>
        <div className={styles.progress} data-active={pending || undefined} aria-hidden />
        <div className={styles.cardHead}>
          <ProfileGlassSwitch
            surface="glass"
            value={activeProfile}
            onChange={setProfile}
            ariaLabel="Who is this for"
          />
        </div>

        {variant === "app" && context.direction === "receive" ? (
          <div className={styles.methodRow}>
              <PayMethodSelect
                cardComingSoon
                value={context.paymentMethod ?? (activeProfile === "personal" ? "transfer_service" : "local_bank")}
                onChange={(paymentMethod) => setContext((previous) => ({ ...previous, paymentMethod }))}
                label={activeProfile === "personal" ? "Sender pays by" : "Client pays by"}
              />
            {activeProfile !== "personal" && !cardComingSoon ? (
              <Link href={invoiceHref} prefetch={false} className={`${styles.invoiceLink} press`} title="Optional. Railor reads the amount, currency and client from your invoice; you review it before anything is saved.">
                <FileUp size={14} aria-hidden />
                Upload invoice
              </Link>
            ) : null}
          </div>
        ) : null}

        {cardComingSoon ? <CardPricingComingSoon personal={context.profile === "personal"} onCompare={() => setContext(c => ({ ...c, paymentMethod: c.profile === "personal" ? "transfer_service" : "local_bank" }))} /> : <>
        <div className={styles.fields}>
          <div className={styles.field}>
            <label htmlFor={`${variant}-amount`} className={styles.fieldLabel}>You send</label>
            <div className={styles.fieldRow}>
              {/* Digits roll to each new amount; while typing, the plain input takes over. */}
              <AmountInput
                id={`${variant}-amount`}
                value={amountText}
                onChange={(event) => {
                  editDelay.current = amountEditDelay(event.nativeEvent);
                  setAmountText(event.target.value.replace(/[^\d.]/g, "").replace(/(\..*)\./g, "$1").slice(0, 11));
                }}
                className={styles.amount}
                aria-describedby={`${variant}-presets`}
              />
              <CurrencyPicker label="Sending currency" value={from} options={currencies} onChange={pickFrom} />
            </div>
            <div id={`${variant}-presets`} className={styles.presets} role="group" aria-label="Quick amounts">
              {PRESETS.map((preset) => (
                <button key={preset} type="button" className="press" aria-pressed={amount === preset} onClick={() => setAmountText(String(preset))}>
                  {preset.toLocaleString("en-US")}
                </button>
              ))}
            </div>
          </div>

          <button type="button" className={`${styles.swap} press`} onClick={swap} aria-label={`Swap currencies: send ${to}, receive ${from}`}>
            <span className="grid motion-safe:transition-transform" style={{ rotate: String(spin * 180) + "deg" }}>
              <ArrowDownUp size={17} aria-hidden />
            </span>
          </button>

          <div className={styles.field} data-output>
            <span className={styles.fieldLabel}>{topIsEstimate ? "Recipient gets (estimate)" : "Recipient gets"}</span>
            <div className={styles.fieldRow}>
              <output aria-live="polite" className={styles.amount} data-pending={(pending && !top) || undefined}>
                <QuoteAmount key={`${from}-${to}`} value={top?.recipientAmount ?? null} identity={top ? priceRowKey(top) : undefined} placeholder={pending ? "…" : "—"} />
              </output>
              <CurrencyPicker label="Arriving currency" value={to} options={currencies} onChange={pickTo} />
            </div>
          </div>
        </div>

        {error ? (
          <div role="alert" className={styles.error}>
            <CircleAlert size={16} aria-hidden />
            <span>{error}</span>
            <button type="button" className="press" onClick={() => void load(true, true)}><RefreshCw size={13} aria-hidden />Try again</button>
          </div>
        ) : !valid ? (
          <p className={styles.hint}>{from === to ? "Pick two different currencies." : "Enter an amount above zero."}</p>
        ) : (
          <div className={styles.heroPick} aria-busy={pending || undefined}>
            {top ? (
              <Link href={compareHref} prefetch={false} onClick={recordComparison} className={`${styles.heroBest} press`} data-estimate={topIsEstimate || undefined} aria-label={`${top.providerName.split(" · ")[0]}: ${money(top.recipientAmount)} ${to} arrives. See every option`}>
                <ProviderLogo slug={top.providerSlug} name={top.providerName} src={top.logoUrl} size={38} />
                <span className={styles.heroBestName}>
                  <span>
                    <strong>{top.providerName.split(" · ")[0]}</strong>
                    {top.publicOffer
                      ? <em className={styles.heroEstimateTag}>First-transfer offer</em>
                      : top === best
                        ? <em className={styles.heroBestTag} title={`Highest ${to} among comparable live prices`}>{estimateBeatsBest ? "Best live price" : "Best rate"}</em>
                        : topIsEstimate ? <em className={styles.heroEstimateTag}>Estimate</em> : null}
                  </span>
                  <small>{[top.basis === "market_estimate" ? collected(top.observedAt, now) : top.delivery ? `Arrives ${top.delivery}` : pricingSourceLabel(top), (() => { const f = formatProviderFee(top, from); return f ? `Fee ${f}` : "Fee: confirm at provider"; })()].filter(Boolean).join(" · ")}</small>
                </span>
                <span className={styles.heroBestAmount}><strong>{top.recipientAmount !== null ? <RollingPrice value={top.recipientAmount} /> : "—"}</strong><small>{to}</small></span>
                <ChevronRight size={18} aria-hidden className={styles.heroBestChevron} />
              </Link>
            ) : pending ? (
              <div className={`${styles.heroBest} ${styles.rowSkeleton}`} aria-hidden><span /><span /><span /></div>
            ) : (
              <p className={styles.empty}>No provider we track has a price this {activeProfile} profile can use for {from} → {to} yet.</p>
            )}
            <div className={styles.heroTrust}>
              <span className={styles.heroTrustCost}>
                <CircleCheck size={15} aria-hidden />
                {isUnquotedFxSpread(top) && topCost?.kind === "cost" && topCost.costMinor === 0
                  ? "Reference rate · FX spread extra"
                  : topCost?.kind === "cost"
                    ? (topCost.costMinor >= 0 ? `${percent(topCost.bps)} total cost vs mid-market` : `${percent(topCost.bps)} above mid-market`)
                    : "Source and time on every price"}
              </span>
              <span className={styles.live} title={`Prices refresh every ${REFRESH_SECONDS} seconds`}>
                {pending ? <PriceLoadingMark size={14} /> : fetchedAt ? <span aria-hidden className={styles.liveDot} /> : null}
                {comparing ? "Checking more providers…" : pending ? "Checking" : fetchedAt ? `Checked ${ago(now - fetchedAt)}` : "Ready"}
              </span>
            </div>
            {excluded.length ? (
              <p className={styles.hidden}>{excluded.length} {excluded.length === 1 ? "option is" : "options are"} hidden — {excluded.length === 1 ? "it doesn’t" : "they don’t"} serve this profile.</p>
            ) : null}
          </div>
        )}

        <Link href={compareHref} prefetch={false} className={`${styles.compare} press`} aria-disabled={!valid || undefined} onClick={(event) => { if (!valid) event.preventDefault(); else recordComparison(); }}>
          {!comparing && options.length > 1 ? `Compare all ${options.length} options` : "See the full comparison"}
          <ArrowRight size={17} aria-hidden />
        </Link>
        {hero ? (
          <p className={styles.scribble} aria-hidden>
            <svg viewBox="0 0 90 40" width="64" height="28"><path d="M86 28 C 62 34, 34 30, 10 12" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" /><path d="M10 12 l 12 1 M10 12 l 3 11" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" /></svg>
            go on, it’s a real price check
          </p>
        ) : (
          <p className={styles.footnote}>
            {midRate ? <>Mid-market: 1 {from} = {midRate.toLocaleString("en-US", { maximumSignificantDigits: 6 })} {to}. </> : null}
            Every price shows its source. Confirm the final amount with the provider.
          </p>
        )}
        </>}
      </div>
    </div>
  );
}

/** Same footprint as the calculator, so the hero doesn't jump when prices stream in. */
export function QuickQuoteSkeleton({ variant = "hero" }: { variant?: "hero" | "app" }) {
  return (
    <div className={styles.quote} data-variant={variant} aria-busy="true" aria-label="Loading prices">
      <div className={styles.card}>
        <div className={styles.progress} data-active aria-hidden />
        <div className={styles.cardHead}>
          <div className={styles.segment} aria-hidden>
            {PROFILES.map((option, index) => (
              <button key={option.value} type="button" disabled tabIndex={-1} aria-pressed={index === 0}>
                {index === 0 ? <span className={styles.segmentThumb} /> : null}
                <span className={styles.segmentLabel}><ProfileGlyph profile={option.value} active={index === 0} tone="dark" size={15} />{option.label}</span>
              </button>
            ))}
          </div>
        </div>
        <div className={styles.fields}>
          <div className={styles.field}><span className={styles.fieldLabel}>You send</span><div className={styles.fieldRow}><span className={styles.amount} data-pending>1,000</span></div><div className={styles.presets} style={{ height: 28 }} /></div>
          <div className={styles.field} data-output><span className={styles.fieldLabel}>Recipient gets</span><div className={styles.fieldRow}><span className={styles.amount} data-pending>…</span></div></div>
        </div>
        <div className={styles.heroPick}>
          <div className={`${styles.heroBest} ${styles.rowSkeleton}`} aria-hidden><span /><span /><span /></div>
          <div className={styles.heroTrust}><span className={styles.heroTrustCost}><CircleCheck size={15} aria-hidden />Source and time on every price</span><span className={styles.live} role="status"><PriceLoadingMark size={14} />Checking</span></div>
        </div>
        <span className={styles.compare} aria-disabled>See the full comparison<ArrowRight size={17} aria-hidden /></span>
      </div>
    </div>
  );
}
