"use client";

import Link from "next/link";
import { HowToReceive } from "../price/how-to-receive";
import { WaysToSend } from "../price/ways-to-send";
import { howToReceive } from "../../lib/how-to-receive";
import { waysToSend } from "../../lib/ways-to-send";
import { useEffect, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { motion, useReducedMotion } from "motion/react";
import { ArrowLeftRight, ArrowRight, ArrowUpRight, Award, Banknote, ChevronDown, Clock3, CreditCard, FileBadge, FileSearch, Gift, Globe2, Info, Landmark, Layers3, LockKeyhole, Megaphone, Search, ShieldCheck, Tag, Wallet, X, Zap } from "lucide-react";
import { Flag } from "@railor/ui";
import type { MarketCoverageProvider, PricePromotions, PriceRow } from "@railor/core";
// The compliance rules come from their own entry: the package root also exports the database client, which must not reach the browser.
import { complianceFor } from "@railor/core/compliance";
import { useProviderAlerts } from "../../lib/provider-alerts-client";
import { ComplianceBadge, ComplianceNotice } from "./compliance-badge";
import { CostBreakdown } from "../price/cost-breakdown";
import { ProviderLogo } from "./provider-logo";
import { ProviderRequirements } from "./provider-requirements";
import { DeliveryAndPaperwork, FeesAndLimits, hasDeliveryContent, hasKycContent, KycGuide } from "./provider-detail-panels";
import { providerFacts } from "../../lib/provider-facts";
import { PriceLoadingMark } from "../price/price-loading-mark";
import { priceSourceTime } from "../../lib/connection-navigation";
import { recommendedPriceRows } from "../../lib/price-recommendations";
import { deliveryMinutes, sortPriceEntries, type PriceSortMode } from "../../lib/price-sort";
import { RollingCost, RollingNumber, RollingPayoutDifference, RollingPercent, RollingPrice, RollingRate } from "../price/animated-amount";
import { approxDelivery, cashNeededInfo, isCashFirstProvider, priceFreshness, priceRowKey, priceStatus, pricingSourceLabel, providerIdentity, shortApproxDelivery, specialOfferInfo, type SpecialOfferInfo } from "../../lib/price-display";
import { feeGaugePosition, feeLevel, feeMoney, feePercent, isUnquotedFxSpread, type FeeLevel } from "../../lib/fee-level";
import { benchmarkCost, benchmarkPayoutDifference, formatBenchmarkCost, formatPayoutDifference } from "../../lib/price-cost";
import styles from "./price-check.module.css";

function money(value: number | null) { return value === null || !Number.isFinite(value) ? "—" : value.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 }); }
const DETAIL_TABS = ["Overview", "KYC", "Fees & limits", "Delivery & paperwork"] as const;
type DetailTab = (typeof DETAIL_TABS)[number];
export type ProviderQuoteAdvice = { message: string; evidence?: Array<{ url: string; title: string; text: string }>; researchPending?: boolean };
function tabKeys(event: KeyboardEvent<HTMLDivElement>) {
  if (!["ArrowRight", "ArrowLeft", "Home", "End"].includes(event.key)) return;
  const tabs = [...event.currentTarget.querySelectorAll<HTMLButtonElement>('button[role="tab"]')];
  const index = tabs.findIndex((button) => button === document.activeElement);
  if (index < 0) return;
  const next = event.key === "Home" ? 0 : event.key === "End" ? tabs.length - 1 : (index + (event.key === "ArrowRight" ? 1 : -1) + tabs.length) % tabs.length;
  event.preventDefault(); tabs[next]?.focus(); tabs[next]?.click();
}
type Props = {
  rows: PriceRow[]; selected: PriceRow | null; best: PriceRow | null; onSelect: (slug: string, rowKey?: string) => void;
  candidates?: MarketCoverageProvider[]; selectedCandidate?: MarketCoverageProvider | null;
  bookmark?: ReactNode;
  onGetQuote?: (slug: string, signal: AbortSignal) => Promise<ProviderQuoteAdvice | null>;
  from: string; to: string; amount: number; loading: boolean; checked: string;
  /** The mid-market benchmark every cost is measured against. */
  reference?: { rate: number; source: string; observedAt: string } | null;
  flashes: Record<string, "up" | "down">; market?: ReactNode; history: ReactNode; coverage?: ReactNode;
  webEvidence: ReactNode; connection: ReactNode; action: { label: string; href?: string; external?: boolean; disabled?: boolean };
  /** Comparison-feed estimates kept out of the main list; "Ways to send" still counts them, labelled. */
  estimates?: PriceRow[];
  /** Whether "get paid from abroad" accounts apply: the person is receiving, or isn't a personal sender. */
  receiving?: boolean;
  /** Provider offers for this corridor: shown beside prices, never folded into them. */
  promotions?: PricePromotions;
};

type Offer = PricePromotions["offers"][number];
const offerEnds = (offer: Offer) => offer.endsAt ? `Ends ${new Date(offer.endsAt).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" })}` : null;

function SpecialOfferBadge({ offer }: { offer: SpecialOfferInfo }) {
  const anchorRef = useRef<HTMLSpanElement | null>(null);
  const [coords, setCoords] = useState<{ left: number; top: number; flip: boolean } | null>(null);

  const open = () => {
    const rect = anchorRef.current?.getBoundingClientRect();
    if (!rect || typeof window === "undefined") return;
    const maxW = Math.min(292, window.innerWidth - 24);
    const left = Math.min(Math.max(12, rect.left), window.innerWidth - maxW - 12);
    const flip = rect.bottom + 175 > window.innerHeight && rect.top > 180;
    const top = flip ? rect.top - 8 : rect.bottom + 8;
    setCoords({ left, top, flip });
  };
  const close = () => setCoords(null);

  useEffect(() => {
    if (!coords) return;
    window.addEventListener("scroll", close, true);
    window.addEventListener("resize", close);
    return () => {
      window.removeEventListener("scroll", close, true);
      window.removeEventListener("resize", close);
    };
  }, [coords]);

  return (
    <span
      ref={anchorRef}
      className={styles.specialOfferChip}
      role="note"
      aria-label={`${offer.badge}: ${offer.title}. ${offer.detail}`}
      onMouseEnter={open}
      onMouseLeave={close}
      onPointerDown={(event) => {
        if (event.pointerType !== "mouse") {
          event.stopPropagation();
          if (coords) close();
          else open();
        }
      }}
    >
      <span className={styles.specialOfferPct} aria-hidden>{offer.glyph ?? "%"}</span>
      <span>{offer.badge === "Special offer" ? "Offer" : offer.badge}</span>
      <span className={styles.specialOfferInfo} aria-hidden><Info size={10.5} /></span>
      {coords && typeof document !== "undefined"
        ? createPortal(
            <div
              role="tooltip"
              className={styles.specialOfferDialog}
              data-flip={coords.flip || undefined}
              style={{ left: `${coords.left}px`, top: `${coords.top}px` }}
            >
              <div className={styles.specialOfferDialogHead}>
                <span className={styles.specialOfferDialogPct} aria-hidden>{offer.glyph ?? "%"}</span>
                <strong>{offer.title}</strong>
              </div>
              <p className={styles.specialOfferDialogBody}>{offer.detail}</p>
              {offer.extra ? <p className={styles.specialOfferDialogExtra}>{offer.extra}</p> : null}
              <small className={styles.specialOfferDialogFoot}>{offer.footnote}</small>
            </div>,
            document.body,
          )
        : null}
    </span>
  );
}

function BpsBadge({ bps, level, detail }: { bps: number; level: "low" | "moderate" | "high"; detail: string }) {
  const anchorRef = useRef<HTMLSpanElement | null>(null);
  const [coords, setCoords] = useState<{ left: number; top: number; flip: boolean } | null>(null);

  const open = () => {
    const rect = anchorRef.current?.getBoundingClientRect();
    if (!rect || typeof window === "undefined") return;
    const maxW = Math.min(242, window.innerWidth - 24);
    const left = Math.min(Math.max(12, rect.left), window.innerWidth - maxW - 12);
    const flip = rect.bottom + 125 > window.innerHeight && rect.top > 140;
    const top = flip ? rect.top - 8 : rect.bottom + 8;
    setCoords({ left, top, flip });
  };
  const close = () => setCoords(null);

  useEffect(() => {
    if (!coords) return;
    window.addEventListener("scroll", close, true);
    window.addEventListener("resize", close);
    return () => {
      window.removeEventListener("scroll", close, true);
      window.removeEventListener("resize", close);
    };
  }, [coords]);

  return (
    <span
      ref={anchorRef}
      className={styles.feeBps}
      data-fee={level}
      role="note"
      aria-label={`BPS = ${bps}. Basis points: 1 BPS equals 0.01% of your transfer amount. ${detail}`}
      onMouseEnter={open}
      onMouseLeave={close}
      onPointerDown={(event) => {
        if (event.pointerType !== "mouse") {
          event.stopPropagation();
          if (coords) close();
          else open();
        }
      }}
    >
      <span>BPS = {bps}</span>
      <span className={styles.bpsInfo} aria-hidden><Info size={10.5} /></span>
      {coords && typeof document !== "undefined"
        ? createPortal(
            <div
              role="tooltip"
              className={styles.bpsDialog}
              data-fee={level}
              data-flip={coords.flip || undefined}
              style={{ left: `${coords.left}px`, top: `${coords.top}px` }}
            >
              <div className={styles.bpsDialogHead}>
                <strong>Basis points (BPS)</strong>
              </div>
              <p className={styles.bpsDialogBody}>1 BPS = 0.01% fee (100 BPS = 1% of your transfer). {detail}</p>
            </div>,
            document.body,
          )
        : null}
    </span>
  );
}

/** Presentation only. Backend ordering, quote eligibility and the converter's selection stay authoritative. */
export function PriceProviderBrowser(props: Props) {
  const reduce = useReducedMotion();
  const liveAlerts = useProviderAlerts();
  const { rows, selected, best, from, to, amount, flashes, onSelect } = props;
  const offers = props.promotions?.offers ?? [];
  // Exact slug only: "wise-business" is a different product from "wise" and has its own offers.
  const offerFor = (slug: string) => offers.find((offer) => offer.providerSlug === slug);
  const [tab, setTab] = useState("Providers");
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState<PriceSortMode>("cheapest");
  const [promotions, setPromotions] = useState<{ pair: string; rows: { slug: string; endsAt: string }[] }>();
  const pair = `${from}:${to}`;
  useEffect(() => {
    if (from === to) return;
    const controller = new AbortController();
    let timer: ReturnType<typeof setTimeout>;
    async function refresh() {
      // Offers change rarely: ask every five minutes, and not at all while the tab is hidden.
      let delay = 300_000;
      if (document.visibilityState === "hidden") { timer = setTimeout(refresh, delay); return; }
      try {
        const response = await fetch(`/api/prices/promotions?${new URLSearchParams({ from, to })}`, { signal: controller.signal, cache: "no-store" });
        const data: { promotions: { slug: string; endsAt: string }[] } = response.ok ? await response.json() : { promotions: [] };
        if (!controller.signal.aborted) {
          const now = Date.now();
          const active = data.promotions.filter(item => Date.parse(item.endsAt) > now);
          setPromotions({ pair, rows: active });
          delay = Math.max(100, Math.min(delay, ...active.map(item => Date.parse(item.endsAt) - now)));
        }
      } catch {
        if (!controller.signal.aborted) setPromotions({ pair, rows: [] });
      }
      if (!controller.signal.aborted) timer = setTimeout(refresh, delay);
    }
    void refresh();
    return () => { controller.abort(); clearTimeout(timer); };
  }, [from, to, pair]);

  const activePromotions = useMemo(() => new Set(promotions?.pair === pair
    ? promotions.rows.filter(item => Date.parse(item.endsAt) > Date.now()).map(item => item.slug)
    : []), [pair, promotions]);
  const listRef = useRef<HTMLOListElement>(null);
  useEffect(() => { if (listRef.current) listRef.current.scrollTop = 0; }, [query, sort, from, to]);
  const deliveryLabelFor = (slug: string, quote?: PriceRow) => quote?.delivery ?? providerFacts(slug, { from, to })?.delivery?.label ?? null;
  const filtered = useMemo(() => {
    const pricedRows = rows.filter((row) => row.recipientAmount != null);
    const ordered = sort === "recommended" ? recommendedPriceRows(pricedRows, best) : pricedRows;
    const entries = ordered.map((quote) => ({ providerSlug: quote.providerSlug, providerName: quote.providerName, quote, candidate: undefined as MarketCoverageProvider | undefined }));
    const term = query.trim().toLowerCase();
    const matched = term ? entries.filter(entry => `${entry.providerName} ${entry.providerSlug}`.toLowerCase().includes(term)) : entries;
    return sortPriceEntries(matched, {
      sort,
      amount,
      referenceRate: props.reference?.rate ?? null,
      deliveryFor: (entry) => deliveryLabelFor(entry.providerSlug, entry.quote),
      activePromotions,
    });
  }, [rows, best, query, sort, activePromotions, amount, props.reference?.rate, from, to]);
  const liveOrCompleteRows = useMemo(() => {
    const live = rows.filter((row) => row.recipientAmount != null && !(row.basis === "published" && row.partial));
    // A provider that needs cash paid by hand never wears the cheapest or fastest badge while an easier one is priced.
    const easy = live.filter((row) => !isCashFirstProvider(row.providerSlug));
    return easy.length ? easy : live.length ? live : rows;
  }, [rows]);
  const topPayoutKey = useMemo(() => {
    let winner: { key: string; amount: number } | null = null;
    for (const row of liveOrCompleteRows) {
      if (row.recipientAmount != null && (!winner || row.recipientAmount > winner.amount)) {
        winner = { key: priceRowKey(row), amount: row.recipientAmount };
      }
    }
    return winner?.key ?? null;
  }, [liveOrCompleteRows]);
  const fastestKey = useMemo(() => {
    let winner: { key: string; mins: number; amount: number } | null = null;
    for (const row of liveOrCompleteRows) {
      if (row.recipientAmount == null) continue;
      const mins = deliveryMinutes(deliveryLabelFor(row.providerSlug, row));
      if (!Number.isFinite(mins) || mins >= 1440) continue;
      if (!winner || mins < winner.mins || (mins === winner.mins && row.recipientAmount > winner.amount)) {
        winner = { key: priceRowKey(row), mins, amount: row.recipientAmount };
      }
    }
    return winner?.key ?? null;
  }, [liveOrCompleteRows, from, to]);
  const priceCount = filtered.filter(({ quote }) => quote?.recipientAmount != null).length;
  function choose(slug: string, rowKey?: string) {
    onSelect(slug, rowKey);
    requestAnimationFrame(() => {
      const panel = document.getElementById("price-selected-provider");
      if (panel && getComputedStyle(panel).position === "static") {
        panel.scrollIntoView({ block: "start", behavior: reduce ? "auto" : "smooth" });
        panel.focus({ preventScroll: true });
      }
    });
  }
  return <>
    <section className={`${styles.providers} ${styles.compactProviders}`} aria-label="Provider comparison">
      <div className={styles.browserTabs} role="tablist" aria-label="Pricing view" onKeyDown={tabKeys}>{["Providers", "Ways to send", "How to receive", "Historical data"].map((label, index) => <button type="button" role="tab" tabIndex={tab === label ? 0 : -1} id={`price-tab-${index}`} aria-controls={`price-panel-${index}`} aria-selected={tab === label} key={label} onClick={() => setTab(label)}>{index === 0 ? "Prices" : label}{index === 0 && <span>{rows.filter(row => row.recipientAmount != null).length}</span>}</button>)}</div>
      <div id="price-panel-0" role="tabpanel" aria-labelledby="price-tab-0" hidden={tab !== "Providers"}>
        <div className={styles.tableTools}>
          <label className={styles.providerSearch}><Search size={14} /><input aria-label="Search providers" placeholder="Search providers" value={query} onChange={(event) => setQuery(event.target.value)} />{query && <button type="button" aria-label="Clear provider search" onClick={() => setQuery("")}><X size={13} /></button>}</label>
          <div className={styles.sortPills} role="group" aria-label="Sort providers">
            {([
              ["cheapest", "Cheapest"],
              ["fastest", "Fastest"],
              ["lowest_fee", "Lowest fee"],
              ["recommended", "Standard"],
            ] as const).map(([value, label]) => (
              <button key={value} type="button" aria-pressed={sort === value} onClick={() => setSort(value)} className={styles.sortPill}>
                {label}
              </button>
            ))}
          </div>
        </div>
        <ol id="price-provider-list" ref={listRef} className={styles.providerRows} tabIndex={filtered.length > 5 ? 0 : undefined} aria-label="Provider prices" aria-busy={props.loading}>
          {filtered.map(({ providerSlug, providerName, quote, candidate }) => {
            const promoted = quote?.recipientAmount != null && activePromotions.has(providerIdentity(providerSlug));
            const current = quote ? quote === selected : providerSlug === props.selectedCandidate?.providerSlug;
            const badges = quote ? fundingBadges(quote) : [];
            const subtitle = quote ? productSubtitle(quote) : candidate?.category ?? null;
            const difference = quote ? benchmarkPayoutDifference(quote.recipientAmount, amount, props.reference?.rate, to) : null;
            const cost = quote ? benchmarkCost(quote, amount, props.reference?.rate, to) : null;
            const status = quote ? priceStatus(quote) : null;
            const fee = quote ? feeLevel(quote.feeAmount, quote.feeCurrency, from, amount) : null;
            const isPartialReference = Boolean(quote?.basis === "published" && quote.partial);
            const unquotedFxSpread = Boolean(isPartialReference && quote?.feeAmount === 0);
            // Every row with a stated fee displays the dollar fee in the footer chip and only the bps pill above the rate.
            const feeChip = Boolean(status && fee && quote?.feeAmount != null && !unquotedFxSpread);
            const source = quote ? pricingSourceLabel(quote) : candidate?.pricingStatus?.label ?? "Check provider";
            const key = quote ? priceRowKey(quote) : providerSlug;
            const offer = offerFor(providerSlug);
            const specialOffer = specialOfferInfo(quote, offer);
            const cashTag = cashNeededInfo(providerSlug);
            const compliance = complianceFor(providerSlug, { from, to }, liveAlerts);
            const showMetrics = Boolean(quote || candidate?.feeHighlight);
            const deliveryText = deliveryLabelFor(providerSlug, quote);
            const isCheapest = Boolean(quote && key === topPayoutKey);
            const isFastest = Boolean(quote && key === fastestKey);
            const primaryBadge = sort === "fastest" && isFastest
              ? { kind: "fastest" as const, label: "Fastest" }
              : isCheapest
                ? { kind: "cheapest" as const, label: quote === best ? "Best overall" : "Cheapest" }
                : quote && quote === best
                  ? { kind: "best" as const, label: "Best standard" }
                  : isFastest
                    ? { kind: "fastest" as const, label: "Fastest" }
                    : promoted
                      ? { kind: "promoted" as const, label: "Promoted" }
                      : null;
            return <li key={key}>
              <button type="button" className={styles.providerRow} data-promoted={promoted || undefined} aria-pressed={current}
                aria-label={`Select ${providerName}${promoted ? ", promoted" : ""}`} onClick={() => choose(providerSlug, quote ? key : undefined)}>
                {current && <motion.span layoutId="price-provider-selection" className={styles.selection} transition={{ duration: reduce ? 0 : .18 }} />}
                <span className={styles.cardTop}>
                  <span className={styles.cardIdentity}>
                    <ProviderLogo slug={providerSlug} name={providerName} src={quote?.logoUrl} size={54} className={styles.cardLogo} />
                    <span className={styles.cardIdentityText}>
                      <span className={styles.cardNameRow}>
                        <span className={styles.cardNameGroup}>
                          <strong>{providerName}</strong>
                          {compliance && !specialOffer && !cashTag && <ComplianceBadge badge={compliance} />}
                        </span>
                        {primaryBadge?.kind === "cheapest" && <span className={styles.comparableBadge}><Tag size={10.5} strokeWidth={2.4} aria-hidden />{primaryBadge.label}</span>}
                        {primaryBadge?.kind === "best" && <span className={styles.comparableBadge}><Award size={11} strokeWidth={2.3} aria-hidden />{primaryBadge.label}</span>}
                        {primaryBadge?.kind === "fastest" && <span className={styles.fastestBadge}><Zap size={10.5} fill="currentColor" strokeWidth={2} aria-hidden />{primaryBadge.label}</span>}
                        {primaryBadge?.kind === "promoted" && <span className={styles.promotedBadge} title="Paid placement"><Megaphone size={10.5} aria-hidden />{primaryBadge.label}</span>}
                      </span>
                      {(specialOffer || cashTag) && (
                        <span className={styles.cardTagRow}>
                          {compliance && <ComplianceBadge badge={compliance} />}
                          {specialOffer && <SpecialOfferBadge offer={specialOffer} />}
                          {cashTag && <SpecialOfferBadge offer={cashTag} />}
                        </span>
                      )}
                      <span className={styles.cardSubRow}>
                        {badges.map((badge) => (
                          <FundingBadge key={badge.label} badge={badge} />
                        ))}
                        {subtitle && <em className={styles.productLabel}>{subtitle}</em>}
                      </span>
                    </span>
                  </span>
                </span>
                <span className={styles.cardBody}>
                  {showMetrics ? (
                    <span className={styles.cardTerms}>
                      <span className={styles.cardTermLine}>
                        {unquotedFxSpread ? (
                          <>
                            <strong>Custom FX spread</strong>
                            <span className={styles.fxSpreadPill} title="Provider charges $0 upfront wire/transfer fee and earns its fee in an unquoted FX spread">{feeMoney(0, from)} transfer fee</span>
                          </>
                        ) : fee && quote?.feeAmount != null ? (
                          <BpsBadge bps={fee.bps} level={fee.level} detail={`${fee.label}: ${feePercent(fee.share)} of the amount sent.`} />
                        ) : quote?.feeAmount != null ? (
                          quote.feeCurrency ? null : <strong><RollingNumber value={quote.feeAmount} /></strong>
                        ) : (
                          <>
                            {/* A quote's fee wording is shown once, in the footer: repeating it here squeezed it into a thin column. */}
                            {quote?.feeBreakdown ? null : <strong>{candidate?.feeHighlight ?? "Check fee"}</strong>}
                            {!isPartialReference && difference?.kind === "cost" && (
                              <BpsBadge
                                bps={Math.max(0, difference.bps)}
                                level={difference.bps <= 100 ? "low" : difference.bps <= 300 ? "moderate" : "high"}
                                detail="Implied FX spread vs mid-market."
                              />
                            )}
                          </>
                        )}
                      </span>
                      {quote?.rate != null && (
                        <span className={styles.cardTermRate}>
                          1 {from} = <strong><RollingRate value={quote.rate} /> {to}</strong>
                        </span>
                      )}
                      {isPartialReference && difference?.kind === "cost" && difference.costMinor === 0 ? (
                        <span className={styles.quoteRowDifference}>
                          <span>Reference rate · FX spread extra</span>
                        </span>
                      ) : difference?.kind === "cost" && (
                        <span className={styles.quoteRowDifference} data-favorable={difference.costMinor < 0 || undefined}>
                          <b title={cost?.kind === "gap" ? "Payout difference. Total cost still needs confirmation." : "Cost compared with mid-market"}><RollingPercent bps={difference.bps} /></b>
                          <span aria-hidden>·</span>
                          <span><RollingPayoutDifference difference={difference} /></span>
                        </span>
                      )}
                    </span>
                  ) : <span className={styles.cardTerms} />}
                  <span className={styles.cardPayout}>
                    {quote?.recipientAmount != null && <span className={styles.payoutLabel}>{unquotedFxSpread ? "Mid-market ref." : "Recipient gets"}</span>}
                    <strong className={styles.cardAmount} data-move={quote ? flashes[key] : undefined} data-reference={unquotedFxSpread || undefined}>{quote?.recipientAmount != null ? <><RollingPrice key={to} value={quote.recipientAmount} /><small> {to}</small></> : "No payout quote"}</strong>
                    {deliveryText && (
                      <span className={styles.cardDelivery} title={approxDelivery(deliveryText)}>
                        <Clock3 size={11.5} aria-hidden />
                        <span>{shortApproxDelivery(deliveryText)}</span>
                      </span>
                    )}
                  </span>
                </span>
                <span className={styles.cardFooter}>
                  <span className={styles.cardMeta}>
                    <span className={styles.rowSource}><i data-basis={quote?.basis ?? "unavailable"} aria-hidden />{source}</span>
                    {quote && <><span className={styles.metaDot} aria-hidden>·</span><Freshness row={quote} /></>}
                  </span>
                  {unquotedFxSpread && status
                    ? <span className={styles.statusChip} data-status="confirm" title={status.reason}>FX spread quoted by provider</span>
                    : feeChip && status && fee && quote?.feeAmount != null
                      ? <span className={styles.feeChip} data-fee={fee.level} title={`${fee.label}. ${status.reason}`}>{feeMoney(quote.feeAmount, from)} fee ({feePercent(fee.share)})</span>
                      : quote?.feeAmount != null && quote.feeCurrency
                        ? <span className={styles.statusChip} data-status={status?.kind ?? "confirm"} title={status?.reason ?? "Stated fee in provider billing currency"}>{feeMoney(quote.feeAmount, quote.feeCurrency)} fee</span>
                        : quote?.feeBreakdown
                          ? <span className={styles.statusChip} data-status={status?.kind ?? "confirm"} title={status?.reason ?? quote.feeBreakdown}>{quote.feeBreakdown}</span>
                          : status ? <span className={styles.statusChip} data-status={status.kind} title={status.reason}>{status.label}</span> : <span className={styles.statusChip} data-status="confirm">Confirm at provider</span>}
                </span>
              </button>
            </li>;
          })}
        </ol>
        {!filtered.length && <div className={styles.empty}>{props.loading && !query ? <><PriceLoadingMark /><strong role="status">Checking provider prices…</strong></> : <><FileSearch size={22} /><strong>{query ? "No providers match your search" : "No provider price for this setup yet"}</strong><p>{query ? "Try another name or clear your search." : "Try another currency pair, or explore payout rails in How to receive."}</p>{query && <button type="button" onClick={() => setQuery("")}>Clear search</button>}</>}</div>}
        <div className={styles.tableFooter}>
          <span>{priceCount} {priceCount === 1 ? "live price" : "live prices"}</span>
        </div>
        <p className={styles.tableNote}>Complete estimates first; public comparisons keep their collection time and conditions. <Link href="/docs/pricing">How comparison works <ArrowUpRight size={10} /></Link></p>
      </div>
      <div id="price-panel-2" role="tabpanel" aria-labelledby="price-tab-2" hidden={tab !== "How to receive"} className={styles.contextPanel}>
        {tab === "How to receive" ? (
          <HowToReceive
            selected={selected}
            groups={howToReceive({ rows: [...rows, ...(props.estimates ?? [])], candidates: props.candidates, from, to, receiving: props.receiving })}
            from={from}
            to={to}
            onSelectProvider={(slug) => choose(slug)}
            onViewPrice={(slug) => { setTab("Providers"); choose(slug); }}
          />
        ) : null}
      </div>
      <div id="price-panel-1" role="tabpanel" aria-labelledby="price-tab-1" hidden={tab !== "Ways to send"} className={styles.contextPanel}>
        {tab === "Ways to send" ? <WaysToSend groups={waysToSend({ rows: [...rows, ...(props.estimates ?? [])], candidates: props.candidates, from, to, receiving: props.receiving })} from={from} to={to} onPick={(slug) => { setTab("Providers"); choose(slug); }} /> : null}
      </div>
      <motion.div id="price-panel-3" role="tabpanel" aria-labelledby="price-tab-3" hidden={tab !== "Historical data"} initial={false} animate={{ opacity: tab === "Historical data" ? 1 : 0 }} transition={{ duration: reduce ? 0 : .18 }} className={styles.contextPanel}>{tab === "Historical data" ? props.history : null}</motion.div>
    </section>
    {props.selectedCandidate ? <UnpricedProvider key={props.selectedCandidate.providerSlug} provider={props.selectedCandidate} from={from} to={to} onGetQuote={props.onGetQuote} bookmark={props.bookmark} /> : <SelectedProvider key={selected ? priceRowKey(selected) : "none"} offer={selected ? offerFor(selected.providerSlug) : undefined} row={selected} best={best} reference={props.reference ?? null} from={from} to={to} amount={amount} checked={props.checked} webEvidence={props.webEvidence} connection={props.connection} action={props.action} bookmark={props.bookmark} />}
  </>;
}

function UnpricedProvider({ provider, from, to, onGetQuote, bookmark }: { provider: MarketCoverageProvider; from: string; to: string; onGetQuote?: Props["onGetQuote"]; bookmark?: ReactNode }) {
  const liveAlerts = useProviderAlerts();
  const [pending, setPending] = useState(false);
  const [tried, setTried] = useState(false);
  const [detail, setDetail] = useState<Awaited<ReturnType<NonNullable<Props["onGetQuote"]>>>>(null);
  const controller = useRef<AbortController | null>(null);
  useEffect(() => () => controller.current?.abort(), []);
  // On-demand only: wait for the visitor to click "Get quote" so opening a directory entry never burns browser-agent credits silently.

  async function getQuote() {
    if (!onGetQuote || pending) return;
    const request = new AbortController();
    controller.current = request;
    setPending(true);
    setTried(true);
    setDetail(null);
    try {
      const detail = await onGetQuote(provider.providerSlug, request.signal);
      if (!request.signal.aborted && detail) setDetail(detail);
    } catch {
      if (!request.signal.aborted) setDetail({ message: "The quote check didn’t finish. Try again shortly." });
    } finally {
      if (!request.signal.aborted) setPending(false);
    }
  }

  const facts = providerFacts(provider.providerSlug, { from, to });
  const compliance = complianceFor(provider.providerSlug, { from, to }, liveAlerts);
  const fees = provider.feeEvidence?.slice(0, 3) ?? [];
  const factSources = facts ? [...(facts.fees?.sources ?? []), ...(facts.limits?.sources ?? []), ...(facts.tax?.sources ?? []), ...(facts.delivery?.sources ?? [])] : [];
  const allSources = Array.from(new Map([...(provider.discoverySources ?? []), ...factSources].map(s => [s.url, s])).values());
  const sources = allSources.filter(source => !fees.some(fee => fee.sourceUrl === source.url));
  return <aside id="price-selected-provider" tabIndex={-1} className={styles.selectedPanel} aria-label="Selected provider">
    <div className={styles.quoteHero}>
      <ProviderIdentity slug={provider.providerSlug} name={provider.providerName} subtitle={provider.category} status={facts?.delivery?.label ?? "Quote required"} />
    </div>
    {bookmark && <div className={styles.researchBookmark}>{bookmark}</div>}
    {compliance && <ComplianceNotice badge={compliance} />}
    <div className={styles.pricingResearch}>
      <span>No live payout quote for this setup</span>
      <h3>{provider.pricingStatus?.label ?? "Provider pricing"}</h3>
      <p>{provider.pricingStatus?.reason ?? "Ask the provider for your route and account price."}</p>
      {(provider.pricingReviewedAt ?? facts?.reviewedAt) && <small>Reviewed <time dateTime={provider.pricingReviewedAt ?? facts?.reviewedAt}>{provider.pricingReviewedAt ?? facts?.reviewedAt}</time></small>}
    </div>
    {onGetQuote ? <div className={styles.providerQuoteRequest}>
      <button type="button" className={styles.providerAction} onClick={() => void getQuote()} disabled={pending} aria-busy={pending}>
        {pending ? "Checking the provider…" : tried ? "Check again" : "Get quote"}{pending ? <Clock3 size={14} aria-hidden /> : <ArrowRight size={14} aria-hidden />}
      </button>
      <p role="status">{detail?.message ?? (pending ? "Checking the provider’s prices for this route. Allow about 30 seconds." : "Checks the provider for this route. Allow about 30 seconds.")}</p>
      {detail?.evidence?.map(item => <div key={`${item.url}:${item.text}`} className={styles.publishedFee}>
        <p>{item.text}</p><a className={styles.sourceLink} href={item.url} target="_blank" rel="noreferrer noopener">{item.title}<ArrowUpRight size={12} /></a>
      </div>)}
      {detail?.researchPending ? <p>Official-source research is still running. Check again shortly.</p> : null}
    </div> : null}
    {provider.websiteUrl
      ? <a className={styles.providerAction} href={provider.websiteUrl} target="_blank" rel="noreferrer noopener">Visit {provider.providerName}<ArrowUpRight size={14} /></a>
      : <p className={styles.noAction}>{provider.providerName} doesn’t publish a price for this route. Ask the provider for a quote.</p>}
    {facts?.fees && <div className={styles.publishedFee}><h3>Published fees</h3>{facts.fees.lines.map((line, i) => <p key={i}>{line}</p>)}</div>}
    {facts?.limits && <div className={styles.publishedFee}><h3>Published transfer limits</h3>{facts.limits.lines.map((line, i) => <p key={i}>{line}</p>)}</div>}
    {facts?.delivery && <div className={styles.publishedFee}><h3>Delivery &amp; settlement · {facts.delivery.label}</h3><p>{facts.delivery.detail}</p></div>}
    {facts?.tax && <div className={styles.publishedFee}><h3>Tax &amp; charges</h3>{facts.tax.lines.map((line, i) => <p key={i}>{line}</p>)}</div>}
    {fees.map((fee, index) => <div className={styles.publishedFee} key={index}><h3>{index === 0 && provider.feeHighlight ? provider.feeHighlight : fee.product}</h3><p>{fee.summary}</p>{fee.sourceUrl && <a href={fee.sourceUrl} className={styles.sourceLink} target="_blank" rel="noreferrer noopener">Fee source <ArrowUpRight size={11} aria-hidden /></a>}</div>)}
    {provider.profileAssessment?.kyc && <div className={styles.publishedFee}>
      <h3>Identity verification (KYC)</h3>
      <KycGuide assessment={provider.profileAssessment} provider={provider.providerName} />
    </div>}
    {sources?.map(source => <a key={source.url} className={styles.sourceLink} href={source.url} target="_blank" rel="noreferrer noopener">{source.label}<ArrowUpRight size={12} /></a>)}
    {provider.profileAssessment && !provider.profileAssessment.kyc && <details className={styles.unpricedRequirements}>
      <summary>Requirements and remittance proof</summary>
      <ProviderRequirements assessment={provider.profileAssessment} provider={provider.providerName} facts={facts} />
    </details>}
    <Link href="/docs/pricing#provider-coverage" className={styles.sourceLink}>Coverage and pricing methodology<ArrowRight size={12} /></Link>
  </aside>;
}

const METHOD_NAME: Record<string, string> = { local_bank: "Bank transfer", wire: "International wire", card: "Card", transfer_service: "Transfer app" };

type FundingKind = "bank" | "balance" | "card" | "wire" | "app" | "cash" | "upi" | "unknown";
type FundingBadgeInfo = { label: string; kind: FundingKind; flagCode?: string };

function classifyFunding(label: string): FundingKind {
  if (/\bupi\b/i.test(label)) return "upi";
  if (/card|debit|credit/i.test(label)) return "card";
  if (/balance|wallet/i.test(label)) return "balance";
  if (/wire|swift/i.test(label)) return "wire";
  if (/cash/i.test(label)) return "cash";
  if (/transfer app|app/i.test(label)) return "app";
  return "bank";
}

function fundingFlagCode(label: string, kind: FundingKind): string | undefined {
  if (kind !== "bank" && kind !== "wire") return undefined;
  if (/\b(?:US|U\.S\.|ACH)\b/.test(label) || /\bUnited States\b/i.test(label)) return "US";
  if (/\b(?:UK|U\.K\.)\b/.test(label) || /\b(?:United Kingdom|Faster Payments)\b/i.test(label)) return "GB";
  if (/\b(?:EU|SEPA)\b/.test(label) || /\bEuro(?:zone)?\b/i.test(label)) return "EU";
  if (/\b(?:Canada|Canadian|Interac)\b/i.test(label)) return "CA";
  if (/\b(?:Australia(?:n)?|PayID)\b/i.test(label) || /\bNPP\b/.test(label)) return "AU";
  if (/\b(?:IMPS|NEFT|RTGS)\b/.test(label) || /\bIndia(?:n)?\b/i.test(label)) return "IN";
  if (/\b(?:Singapore|PayNow)\b/i.test(label)) return "SG";
  if (/\bUAE\b/.test(label) || /\bEmirates\b/i.test(label)) return "AE";
  if (/\bPeru\b/i.test(label)) return "PE";
  if (/\bSPEI\b/.test(label) || /\bMexico\b/i.test(label)) return "MX";
  if (/\bPIX\b/.test(label) || /\bBrazil\b/i.test(label)) return "BR";
  return undefined;
}

function makeFundingBadge(label: string, raw: string): FundingBadgeInfo {
  const kind = classifyFunding(raw);
  const flagCode = fundingFlagCode(raw, kind);
  return flagCode ? { label, kind, flagCode } : { label, kind };
}

function fundingIcon(kind: FundingKind) {
  if (kind === "card") return CreditCard;
  if (kind === "balance") return Wallet;
  if (kind === "wire") return Globe2;
  if (kind === "cash") return Banknote;
  if (kind === "app") return ArrowLeftRight;
  if (kind === "unknown") return Info;
  return Landmark;
}

function FundingBadge({ badge }: { badge: FundingBadgeInfo }) {
  if (badge.kind === "upi") {
    if (/^Pay via UPI$/i.test(badge.label)) {
      return (
        <span className={styles.fundingBadge} data-kind="upi" aria-label={badge.label}>
          <span>Pay via</span>
          {/* eslint-disable-next-line @next/next/no-img-element -- static local SVG payment mark */}
          <img src="/brand/networks/upi.svg" alt="UPI" width={37} height={11} className={styles.upiBadgeLogo} decoding="async" />
        </span>
      );
    }
    return (
      <span className={styles.fundingBadge} data-kind="upi">
        {/* eslint-disable-next-line @next/next/no-img-element -- static local SVG payment mark */}
        <img src="/brand/networks/upi-mark.svg" alt="" aria-hidden width={9} height={12} className={styles.upiBadgeMark} decoding="async" />
        <span>{badge.label}</span>
      </span>
    );
  }
  if (badge.flagCode) {
    return (
      <span className={styles.fundingBadge} data-kind={badge.kind} data-flag={badge.flagCode}>
        <Flag code={badge.flagCode} size={13} round className={styles.fundingFlag} />
        <span>{badge.label}</span>
      </span>
    );
  }
  const Icon = fundingIcon(badge.kind);
  return (
    <span className={styles.fundingBadge} data-kind={badge.kind}>
      <Icon size={11} aria-hidden />
      <span>{badge.label}</span>
    </span>
  );
}

function fundingBadges(quote: PriceRow): FundingBadgeInfo[] {
  if (quote.publicOffer?.fundingMethod) {
    const label = quote.publicOffer.fundingMethod;
    return [makeFundingBadge(`Pay via ${label}`, label)];
  }
  if (quote.fundingLabel) {
    return [makeFundingBadge(`Pay via ${quote.fundingLabel}`, quote.fundingLabel)];
  }
  const methods = quote.paymentMethods?.filter(method => method !== "transfer_service") ?? [];
  const specific = methods.length ? methods : quote.paymentMethods ?? [];
  if (!specific.length) {
    return [{ label: "Funding: Confirm at provider", kind: "unknown" }];
  }
  return specific.map((method, index) => {
    const name = METHOD_NAME[method] ?? method;
    return makeFundingBadge(index === 0 ? `Pay via ${name}` : `or ${name}`, name);
  });
}

/** "Live · 4 min ago" with the exact UTC time on hover, so every row reads the same way. */
function Freshness({ row }: { row: PriceRow }) {
  const fresh = priceFreshness(row, Date.now());
  return <span className={styles.rowCollected} data-fresh={fresh.tone} title={fresh.title} suppressHydrationWarning><i aria-hidden />{fresh.text}</span>;
}

function productSubtitle(quote: PriceRow): string | null {
  const raw = quote.product?.label?.trim();
  if (!raw || /^(send|client sends) with /i.test(raw) || /calculator/i.test(raw)) return null;
  const baseName = quote.providerName.split(" · ")[0]?.trim() ?? quote.providerName;
  const stripped = raw.toLowerCase().startsWith(`${baseName.toLowerCase()} · `)
    ? raw.slice(baseName.length + 3).trim()
    : raw;
  if (!stripped || stripped.toLowerCase() === quote.providerName.toLowerCase()) return null;
  return stripped.charAt(0).toUpperCase() + stripped.slice(1);
}

function fundingMethod(quote: PriceRow) {
  if (quote.publicOffer?.fundingMethod) return quote.publicOffer.fundingMethod;
  if (quote.fundingLabel) return quote.fundingLabel;
  const methods = quote.paymentMethods?.filter(method => method !== "transfer_service") ?? [];
  const specific = methods.length ? methods : quote.paymentMethods ?? [];
  return specific.map(method => METHOD_NAME[method] ?? method).join(" / ") || null;
}

function signedPercent(bps: number) {
  const sign = bps < 0 ? "−" : bps > 0 ? "+" : "";
  return `${sign}${(Math.abs(bps) / 100).toFixed(2)}%`;
}

/** A compass-style bar: green for a low fee, yellow for a moderate one, red for a high one, with a pin where this fee lands. */
function FeeGauge({ fee, money }: { fee: FeeLevel; money: string }) {
  return (
    <div className={styles.feeGauge} data-fee={fee.level} role="img" aria-label={`${fee.label}: ${money}, ${fee.bps} basis points of the amount sent`}>
      <div className={styles.feeGaugeHead}><strong>{fee.label}</strong><span>{money} · {fee.bps} bps ({feePercent(fee.share)})</span></div>
      <div className={styles.feeGaugeTrack}><span className={styles.feeGaugePin} style={{ left: `${feeGaugePosition(fee.bps)}%` }} /></div>
      <div className={styles.feeGaugeScale} aria-hidden="true"><span>Low</span><span>Moderate</span><span>High</span></div>
    </div>
  );
}

function QuoteFacts({ items }: { items: Array<[string, ReactNode]> }) {
  return <dl className={styles.factList}>{items.map(([label, value]) => (
    <div key={label}><dt>{label}</dt><dd>{value}</dd></div>
  ))}</dl>;
}

function ProviderIdentity({ slug, name, logo, subtitle, status, basis, offer }: {
  slug: string; name: string; logo?: string; subtitle: ReactNode; status: string; basis?: PriceRow["basis"]; offer?: boolean;
}) {
  return (
    <header className={styles.selectedIdentity} data-provider={providerIdentity(slug)}>
      <ProviderLogo slug={slug} name={name} src={logo} size={42} loading="eager" />
      <div>
        <h2>{name}</h2>
        <p>{subtitle}</p>
      </div>
      <span className={styles.quoteStatus} data-basis={basis} data-offer={offer || undefined}>
        <Layers3 size={13} aria-hidden />{status}
      </span>
    </header>
  );
}

function SelectedProvider({ row, offer, best, reference, from, to, amount, checked, webEvidence, connection, action, bookmark }: { row: PriceRow | null; offer?: Offer; best: PriceRow | null; reference: { rate: number; source: string; observedAt: string } | null; from: string; to: string; amount: number; checked: string; webEvidence: ReactNode; connection: ReactNode; action: Props["action"]; bookmark?: ReactNode }) {
  const [tab, setTab] = useState<DetailTab>("Overview");
  const liveAlerts = useProviderAlerts();
  const reduce = useReducedMotion();
  if (!row) return <aside id="price-selected-provider" tabIndex={-1} className={styles.selectedPanel} aria-label="Selected provider"><div className={styles.empty}><FileSearch size={24} /><strong>Select a provider to explore its price</strong><p>Fees, eligibility and source evidence will appear here.</p></div></aside>;

  const assessment = row.profileAssessment;
  const payment = assessment?.payment;
  const facts = providerFacts(row.providerSlug, { from, to });
  const compliance = complianceFor(row.providerSlug, { from, to }, liveAlerts);
  const feeTax = payment?.feeTax?.detail ?? row.taxNote ?? (row.taxIncluded === true
    ? "Included in the published provider fee."
    : row.taxIncluded === false
      ? "Added to the base fee and included in the displayed estimate."
      : undefined);
  const receipt = payment?.receipt?.detail ?? row.receipt ?? (facts?.paperwork ? facts.paperwork.lines.join(" ") : undefined);
  const delivery = row.basis === "exact" && row.delivery !== payment?.delivery?.label ? row.delivery : payment?.delivery?.detail ?? row.delivery ?? facts?.delivery?.detail;
  const deliveryLabel = row.delivery ?? payment?.delivery?.label ?? facts?.delivery?.label;
  const visibleTabs = DETAIL_TABS.filter((label) => {
    if (label === "KYC") return hasKycContent(assessment);
    if (label === "Delivery & paperwork") return hasDeliveryContent(row, assessment, delivery, receipt, from, to);
    return true;
  });
  const activeTab: DetailTab = visibleTabs.includes(tab) ? tab : "Overview";
  const cost = benchmarkCost(row, amount, reference?.rate, to);
  const difference = benchmarkPayoutDifference(row.recipientAmount, amount, reference?.rate, to);
  const sendFee = feeLevel(row.feeAmount, row.feeCurrency, from, amount);
  const isPartialRef = row.basis === "published" && Boolean(row.partial);
  const unquotedFx = isUnquotedFxSpread(row);
  const percent = difference.kind === "cost" ? `${(Math.abs(difference.bps) / 100).toFixed(2)}%` : null;
  const receiveLabel = row.partial || row.basis === "market_estimate" ? "Reference amount" : row.basis === "exact" ? "Recipient gets" : "Estimated payout";
  const sourceLabel = pricingSourceLabel(row);
  const sourceTime = priceSourceTime(row.observedAt, row.basis);
  const providerName = row.providerName.split(" · ")[0]!;
  const requirements = <ProviderRequirements assessment={assessment} feeTax={feeTax} receipt={receipt} delivery={delivery} provider={providerName} facts={facts} />;
  // Every source for this provider is listed once, here: the tabs carry no links of their own.
  const kyc = assessment?.kyc;
  const providerSources = Array.from(new Map([
    ...(assessment?.sources ?? []),
    ...(kyc ? [{ label: `${providerName} · KYC documents`, url: kyc.documentsUrl }, ...(kyc.approvalTime ? [{ label: `${providerName} · KYC approval time`, url: kyc.approvalTime.url }] : [])] : []),
    ...(facts ? [...(facts.fees?.sources ?? []), ...(facts.limits?.sources ?? []), ...(facts.tax?.sources ?? []), ...(facts.delivery?.sources ?? []), ...(facts.paperwork?.sources ?? [])] : []),
  ].map(source => [source.url, source])).values());
  const sourceDetails = (
    <div className={styles.quoteSources}>
      <QuoteFacts items={[
        ["Data status", sourceLabel],
        ["Source time", sourceTime],
        ["Panel checked", checked],
        ...(row.expiresAt ? [["Quote valid until", row.expiresAt] satisfies [string, string]] : []),
        ["Mid-market source", reference ? <>{reference.source} · {priceSourceTime(reference.observedAt, "reference")}</> : "No benchmark rate available"],
      ]} />
      {row.source.url ? <a className={styles.sourceLink} href={row.source.url} target="_blank" rel="noreferrer noopener">{row.source.label}<ArrowUpRight size={12} aria-hidden /></a> : <p className={styles.detailIntro}>{row.source.label}</p>}
      {row.rateSource && <a className={styles.sourceLink} href={row.rateSource.url} target="_blank" rel="noreferrer noopener">{row.rateSource.label} · {priceSourceTime(row.rateSource.observedAt, "reference")}<ArrowUpRight size={12} aria-hidden /></a>}
      {payment && ([
        ["Delivery timing", payment.delivery], ["Remittance proof", payment.receipt],
        ["Tax on provider fees", payment.feeTax], ["Export GST and LUT", payment.exportTax],
      ] as const).map(([label, fact]) => fact && <a className={styles.sourceLink} key={label} href={fact.url} target="_blank" rel="noreferrer noopener">{label}<ArrowUpRight size={12} aria-hidden /></a>)}
      {providerSources.map(source => <a key={source.url} className={styles.sourceLink} href={source.url} target="_blank" rel="noreferrer noopener">{source.label}<ArrowUpRight size={12} aria-hidden /></a>)}
      {webEvidence}
    </div>
  );

  return (
    <aside id="price-selected-provider" tabIndex={-1} className={styles.selectedPanel} aria-label="Selected provider">
      <div className={styles.quoteHero}>
        <ProviderIdentity slug={row.providerSlug} name={row.providerName} logo={row.logoUrl}
          subtitle={row.product?.label ?? <>{from} <ArrowRight size={10} aria-hidden /> {to}</>}
          status={sourceLabel} basis={row.basis} offer={Boolean(row.publicOffer)} />
        <dl className={styles.selectedMetrics}>
          <div>
            <dt>{receiveLabel}</dt>
            <dd>{row.recipientAmount !== null ? <RollingPrice key={to} value={row.recipientAmount} /> : "—"} <small>{to}</small></dd>
          </div>
          <div>
            <dt>{isPartialRef && difference.kind === "cost" && difference.costMinor === 0 ? "Rate vs mid-market" : cost.kind === "cost" ? "Total cost" : "Payout vs mid-market"} <Info size={12} aria-hidden /></dt>
            <dd>{isPartialRef && difference.kind === "cost" && difference.costMinor === 0 ? "Reference rate · FX spread extra" : cost.kind === "cost" ? <RollingCost cost={cost} unit="percent" /> : difference.kind === "cost" ? <RollingPayoutDifference difference={difference} /> : "Unavailable"}</dd>
          </div>
          <div>
            <dt>Delivery time</dt>
            <dd><span className={styles.deliverySticker} data-known={Boolean(deliveryLabel) || undefined} title={deliveryLabel ? approxDelivery(deliveryLabel) : undefined}>
              <Clock3 size={13} aria-hidden />
              {deliveryLabel ? shortApproxDelivery(deliveryLabel) : "Ask provider"}
            </span></dd>
          </div>
        </dl>
        <div className={styles.selectedActions}>
          {action.href && !action.disabled
            ? <Link prefetch={false} href={action.href} target={action.external ? "_blank" : undefined} rel={action.external ? "noreferrer noopener" : undefined} className={styles.providerAction}>{action.label}{action.external ? <ArrowUpRight size={15} aria-hidden /> : <ArrowRight size={15} aria-hidden />}</Link>
            : <button type="button" disabled className={styles.providerAction}><LockKeyhole size={14} aria-hidden />{action.label}</button>}
          {bookmark}
        </div>
      </div>
      <div className={styles.selectedMeta}>
        {best === row && <span data-tone="accent">{row.basis === "exact" ? "Best account quote" : "Highest comparable payout"}</span>}
        {payment?.receipt && <span data-tone="green"><FileBadge size={14} aria-hidden />{payment.receipt.label}</span>}
        <span><ShieldCheck size={14} aria-hidden />{assessment?.status === "documented" ? "Documented profile" : "Confirm eligibility"}</span>
      </div>
      {compliance && <ComplianceNotice badge={compliance} />}
      {row.partial && <p className={styles.warning}><Info size={14} aria-hidden />{
        row.publicOffer ? `${specialOfferInfo(row, offer)?.detail ?? `First-transfer offer for ${row.publicOffer.fundingMethod} → ${row.publicOffer.payoutMethod}.`} (${row.publicOffer.fundingMethod} → ${row.publicOffer.payoutMethod}). ${sourceTime}.`
          : row.costComplete && !row.missing?.length ? assessment?.reasons[0] ?? "Confirm account eligibility and the final price with the provider."
            : "Some costs or account requirements are unconfirmed."
      }</p>}
      {row.publicComparison && <p className={styles.detailIntro}>Public price observed for {row.publicComparison.sourceCountry ?? "an unspecified sender country"} → {row.publicComparison.destinationCountry ?? to}. Funding method and first-transfer offers may change your price.</p>}
      {connection}
      <div className={styles.detailTabs} role="tablist" aria-label="Selected provider information" onKeyDown={tabKeys}>
        {visibleTabs.map((label) => {
          const selectedTab = activeTab === label;
          return (
            <button
              key={label}
              type="button"
              role="tab"
              tabIndex={selectedTab ? 0 : -1}
              id={`provider-tab-${DETAIL_TABS.indexOf(label)}`}
              aria-controls="provider-detail-content"
              aria-selected={selectedTab}
              onClick={() => setTab(label)}
            >
              <span>{label}</span>
              {selectedTab && (
                <motion.span
                  layoutId="provider-detail-tab-indicator"
                  className={styles.detailTabIndicator}
                  transition={reduce ? { duration: 0 } : { type: "spring", stiffness: 520, damping: 38 }}
                />
              )}
            </button>
          );
        })}
      </div>
      <motion.div
        key={`${row.providerSlug}-${activeTab}`}
        id="provider-detail-content"
        role="tabpanel"
        aria-labelledby={`provider-tab-${DETAIL_TABS.indexOf(activeTab)}`}
        className={styles.detailContent}
        initial={reduce ? false : { opacity: 0, y: 6 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: reduce ? 0 : 0.18, ease: [0.22, 1, 0.36, 1] }}
      >
        {activeTab === "Overview" && (
          <>
            {difference.kind === "cost" && row.recipientAmount !== null && reference ? (
              <>
                <CostBreakdown amount={amount} from={from} to={to} recipient={row.recipientAmount} rate={row.rate} midRate={reference.rate}
                  fee={unquotedFx ? 0 : row.feeAmount !== null && (row.feeCurrency ?? from).toUpperCase() === from.toUpperCase() ? row.feeAmount : null}
                  feeKnown={!unquotedFx && row.feeAmount !== null && (row.feeCurrency ?? from).toUpperCase() === from.toUpperCase()}
                  complete={cost.kind === "cost"} receiveLabel={receiveLabel} />
              {offer ? <div className={styles.offerBox}>
                <span><Gift size={14} aria-hidden />Offer{offer.newCustomersOnly ? " · new customers" : ""}{offerEnds(offer) ? ` · ${offerEnds(offer)}` : ""}</span>
                <strong>{offer.headline}</strong>
                <p>{offer.terms} The price above doesn’t include it.</p>
                <a href={offer.sourceUrl} target="_blank" rel="noreferrer noopener">Offer terms on the provider’s site<ArrowUpRight size={12} aria-hidden /></a>
              </div> : null}
              </>
            ) : (
            <div className={styles.overviewGrid}>
              <section>
                <h3><span data-tone="accent"><Wallet size={16} aria-hidden /></span>Fee calculation</h3>
                <QuoteFacts items={[
                  ["You send", <><RollingNumber value={amount} /> {from}</>],
                  ["Known provider fee", unquotedFx ? <><RollingNumber value={0} /> {row.feeCurrency ?? from} upfront · custom FX spread</> : row.feeAmount !== null ? <><RollingNumber value={row.feeAmount} /> {row.feeCurrency ?? ""}</> : (row.feeBreakdown ?? "Confirm at checkout")],
                  ...(unquotedFx
                    ? [["FX spread", "Quoted by provider (not published)"] as [string, ReactNode]]
                    : sendFee ? [["Fee as share of amount", <span key="share" className={styles.feeShare} data-fee={sendFee.level}>{`${sendFee.bps} bps (${feePercent(sendFee.share)})`}</span>] as [string, ReactNode]] : []),
                  ["Exchange rate used", row.rate === null ? "Not supplied" : <>1 {from} = <RollingRate value={row.rate} /> {to}</>],
                  [receiveLabel, row.recipientAmount === null ? "Unavailable" : <><RollingNumber value={row.recipientAmount} /> {to}</>],
                ]} />
                {sendFee && row.feeAmount !== null && !unquotedFx && <FeeGauge fee={sendFee} money={feeMoney(row.feeAmount, from)} />}
              </section>
              <section>
                <h3><span><Banknote size={16} aria-hidden /></span>Benchmark vs. mid-market</h3>
                <QuoteFacts items={[
                  ["Mid-market amount", difference.kind === "cost" ? <><RollingNumber value={difference.baselineMinor / 100} /> {to}</> : "Unavailable"],
                  [receiveLabel, row.recipientAmount === null ? "Unavailable" : <><RollingNumber value={row.recipientAmount} /> {to}</>],
                  [difference.kind === "cost" && difference.costMinor < 0 ? "Above mid-market" : "Difference", difference.kind === "cost" ? <><RollingNumber value={Math.abs(difference.costMinor) / 100} /> {to} (<RollingNumber value={Math.abs(difference.bps)} format={{ maximumFractionDigits: 0 }} suffix=" bps" />)</> : "Unavailable"],
                ]} />
                {difference.kind === "cost" && <div className={styles.benchmarkScale} data-better={difference.costMinor < 0 || undefined} title="Bar shows the size of the difference on a 0% to 10% scale">
                  <span aria-hidden><i style={{ width: `${Math.min(100, Math.abs(difference.bps) / 10)}%` }} /></span><strong>{difference.kind === "cost" ? <RollingNumber value={Math.abs(difference.bps) / 10_000} format={{ style: "percent", minimumFractionDigits: 2, maximumFractionDigits: 2 }} /> : percent}</strong>
                </div>}
                {cost.kind === "gap" && <p className={styles.gapNote}><Info size={14} aria-hidden />{cost.reason}</p>}
                {offer ? <div className={styles.offerBox}>
                  <span><Gift size={14} aria-hidden />Offer{offer.newCustomersOnly ? " · new customers" : ""}{offerEnds(offer) ? ` · ${offerEnds(offer)}` : ""}</span>
                  <strong>{offer.headline}</strong>
                  <p>{offer.terms} The price above doesn’t include it.</p>
                  <a href={offer.sourceUrl} target="_blank" rel="noreferrer noopener">Offer terms on the provider’s site<ArrowUpRight size={12} aria-hidden /></a>
                </div> : null}
              </section>
            </div>
            )}
            <div className={styles.overviewDisclosures}>
              <div className={styles.overviewDisclosure}>
                <details>
                  <summary>
                    <span className={styles.disclosureIcon}><Layers3 size={17} aria-hidden /></span>
                    <strong>Pricing methodology &amp; source<small>{sourceTime}</small></strong>
                    <ChevronDown size={16} aria-hidden />
                  </summary>
                  <div className={styles.overviewBody}>
                    {sourceDetails}
                    <p className={styles.detailIntro}>Railor compares the quoted payout with the amount at the mid-market rate. One basis point (bps) equals 0.01 percentage points.</p>
                  </div>
                </details>
                {row.source.url && <a className={styles.overviewSource} href={row.source.url} target="_blank" rel="noreferrer noopener">View source <ArrowUpRight size={13} aria-hidden /></a>}
              </div>
              <div className={styles.overviewDisclosure}>
                <details>
                  <summary>
                    <span className={styles.disclosureIcon}><ShieldCheck size={17} aria-hidden /></span>
                    <strong>Transfer requirements</strong>
                    <ChevronDown size={16} aria-hidden />
                  </summary>
                  <div className={styles.overviewBody}>
                    <QuoteFacts items={[
                      ["Payment method", fundingMethod(row) ?? "Confirm with provider"],
                      ["Who pays the fee", row.side === "payer" ? "Sender" : row.side === "recipient" ? "Deducted before payout" : "Confirm with provider"],
                    ]} />
                    {requirements}
                  </div>
                </details>
              </div>
            </div>
          </>
        )}
        {activeTab === "KYC" && <KycGuide assessment={assessment} provider={providerName} />}
        {activeTab === "Fees & limits" && <FeesAndLimits row={row} assessment={assessment} feeTax={feeTax} method={fundingMethod(row)} from={from} to={to} amount={amount} reference={reference?.rate ?? null} provider={providerName} />}
        {activeTab === "Delivery & paperwork" && <DeliveryAndPaperwork row={row} assessment={assessment} delivery={delivery} receipt={receipt} from={from} to={to} />}
      </motion.div>
    </aside>
  );
}
