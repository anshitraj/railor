"use client";

import Link from "next/link";
import { WireDetails } from "../price/bank-tt";
import { TransferLimits } from "../price/provider-summary";
import { extractTransferLimits, formatCurrencyMoney } from "../../lib/format-provider-facts";
import { fxCostLabel, selectableFees } from "../../lib/comparison-options";
import { priceQuery, type QuoteInput } from "../../lib/provider-quote";
import type { PriceCheckResult } from "@railor/core";
import summaryUi from "../price/provider-summary.module.css";
import type { useBankWires } from "../price/use-bank-wires";
import { comparisonView, isComparablePayout } from "../../lib/price-view";
import { priceResponseMatches } from "../../lib/price-response";
import type { InitialQuote } from "../price/use-quote-state";
import type { InitialBanks } from "../price/use-bank-wires";
import { isWireQuote, wireKey, wireQuotes } from "../../lib/bank-tt";
import { lazy, Suspense, use, useId, useEffect, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { SlidersHorizontal, ArrowRight, ArrowUpRight, Clock3, FileSearch, Info, Coins, X } from "lucide-react";
import { BankProviderRow, payoutComparison } from "./bank-provider-row";
import { BankRatePanel } from "./bank-rate-panel";
import bank from "./bank-provider-list.module.css";
import type { CustomerContext, MarketCoverageProvider, PaymentMethod, PricePromotions, PriceRow, PriceUnavailable } from "@railor/core";
// The compliance rules come from their own entry: the package root also exports the database client, which must not reach the browser.
import { complianceFor } from "@railor/core/compliance";
import { useProviderAlerts } from "../../lib/provider-alerts-client";
import { ComplianceNotice } from "./compliance-badge";
import { useChipTooltip } from "./use-chip-tooltip";
import { ProviderLogo } from "./provider-logo";
import { hasKycContent } from "../../lib/provider-kyc-content";
import type { Plan } from "../../lib/plans";
import { PayoutWave } from "./payout-wave";
import { ProviderSearch } from "./quote-picker";
import { publishedDelivery } from "../../lib/converter-result";
import type { ProviderFacts } from "../../lib/provider-facts";
import { RouteLoader, RowsSkeleton } from "../loaders";
import { priceSourceTime } from "../../lib/connection-navigation";
import { formatProviderFee } from "../../lib/fee-level";
import { ArrivalWindow, useLocalMinute } from "../price/arrival-window";
import { providerDelivery } from "../../lib/delivery-window";
import { filterProviderPrices, type PriceSortMode } from "../../lib/price-sort";
import { RollingCost, RollingPayoutDifference, RollingPrice, RollingRate } from "../price/animated-amount";
import { hasPromotion, highestPriceLabel, marketReferenceAge, needsEligibilityCheck, payoutLabel, priceCollectedLabel, priceRowKey, priceStatus, pricingSourceLabel, providerIdentity, specialOfferInfo } from "../../lib/price-display";
import { benchmarkCost, benchmarkPayoutDifference } from "../../lib/price-cost";
import styles from "./price-check.module.css";
import { goHref } from "../../lib/provider-go";
import { Flag as ReportFlag } from "lucide-react";
import { discrepancyQuote, type DiscrepancyQuote } from "../../lib/price-discrepancy";
import dynamic from "next/dynamic";

const ReceivingOptions = dynamic(() => import("../price/how-to-receive").then(m => m.ReceivingOptions), {
  loading: () => <RowsSkeleton label="Loading receiving options" />,
});
const ProviderRequirements = dynamic(() => import("./provider-requirements").then(m => m.ProviderRequirements));
const KycGuide = dynamic(() => import("./provider-detail-panels").then(m => m.KycGuide), {
  loading: () => <RowsSkeleton label="Loading requirements" />,
});
const FeesAndLimits = dynamic(() => import("./provider-detail-panels").then(m => m.FeesAndLimits), {
  loading: () => <RowsSkeleton label="Loading fees and limits" />,
});
const DiscrepancyDialog = dynamic(() => import("../price/discrepancy-dialog").then(m => m.DiscrepancyDialog), { loading: () => null });

function money(value: number | null) { return value === null || !Number.isFinite(value) ? "—" : value.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 }); }
const SORTS = [["cheapest", "Highest payout"], ["fastest", "Fastest"], ["lowest_fee", "Lowest fee"]] as const;
const PREVIEW_COUNT = 5;
const ProviderOverview = lazy(() => import("./provider-overview").then(m => ({ default: m.ProviderOverview })));
const HistoryPanel = lazy(() => import("../price/price-history-tabs").then(m => ({ default: m.PriceHistoryTabs })));
const DETAIL_TABS = ["Overview", "KYC", "Fees & limits", "History"] as const;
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
  priceResult?: PriceCheckResult | null;
  guest?: boolean;
  offerPreview?: { repeat: boolean; price: PriceRow | null; toggle: () => void };
  wires: ReturnType<typeof useBankWires>;
  comparing?: boolean;
  rows: PriceRow[]; selected: PriceRow | null; best: PriceRow | null; onSelect: (slug: string, rowKey?: string) => void;
  candidates?: () => MarketCoverageProvider[]; selectedCandidate?: MarketCoverageProvider | null;
  bookmark?: ReactNode;
  onGetQuote?: (slug: string, signal: AbortSignal) => Promise<ProviderQuoteAdvice | null>;
  from: string; to: string; amount: number; loading: boolean; refreshing?: boolean; checked: ReactNode;
  /** The mid-market benchmark every cost is measured against. */
  reference?: { rate: number; source: string; observedAt: string } | null;
  flashes: Record<string, "up" | "down">; market?: ReactNode; coverage?: ReactNode;
  webEvidence: ReactNode; connection: ReactNode; rateAlerts: ReactNode; continuation?: ReactNode;
  /** Include comparison-feed estimates when grouping receiving options. */
  estimates?: PriceRow[];
  /** Whether "get paid from abroad" accounts apply: the person is receiving, or isn't a personal sender. */
  receiving?: boolean;
  /** Active transfer direction & funding rail, used to explain empty states and offer one-click switches. */
  direction?: CustomerContext["direction"];
  profile?: CustomerContext["profile"];
  generatedAt?: string;
  paymentMethod?: PaymentMethod;
  onChangePaymentMethod?: (method: PaymentMethod) => void;
  /** Rows excluded for eligibility rules (e.g. Revolut into India) or returned as unavailable. */
  excluded?: PriceRow[];
  stale?: PriceRow[];
  mismatched?: PriceRow[];
  conflicted?: PriceRow[];
  unavailable?: PriceUnavailable[];
  /** Signed-in workspace plan; paid plans unlock the revamped Pricing methodology & sources audit card. */
  plan?: Plan;
  /** Provider offers for this corridor: shown beside prices, never folded into them. */
  promotions?: PricePromotions;
};

type Offer = PricePromotions["offers"][number];

function PriceCoverage({ rows, stale, conflicted, mismatched, excluded, unavailable }: Pick<Props, "rows" | "stale" | "mismatched" | "conflicted" | "excluded" | "unavailable">) {
  const seen = new Set(rows.map(row => providerIdentity(row.providerSlug)));
  const groups = [
    ["Outside this profile or route", excluded],
    ["For another transfer", mismatched],
    ["Sources disagree", conflicted],
    ["Price out of date", stale],
    ["Below the transfer minimum", unavailable?.filter(item => item.amountLimit === "minimum")],
    ["Above the transfer maximum", unavailable?.filter(item => item.amountLimit === "maximum")],
    ["No current price returned", unavailable],
  ] as const;
  const missing = groups.map(([reason, entries]) => {
    const names: string[] = [];
    for (const row of entries ?? []) {
      const id = providerIdentity(row.providerSlug);
      if (seen.has(id)) continue;
      seen.add(id);
      names.push(row.providerName.split(" · ")[0]!);
    }
    return { reason, names };
  }).filter(group => group.names.length);
  const count = missing.reduce((sum, group) => sum + group.names.length, 0);
  return count ? <details className={bank.coverage}>
    <summary>{count} {count === 1 ? "provider" : "providers"} without a current price</summary>
    {missing.map(({ reason, names }) => <p key={reason}><strong>{reason}</strong> {names.join(", ")}</p>)}
  </details> : null;
}

type Opening = {
  complete: InitialQuote;
  banks?: InitialBanks;
  initial: Parameters<typeof priceResponseMatches>[1];
};

// Stream the same provider list and details as the interactive view, only
// after final ranking. No provisional response can enter this path. The form
// stays outside Suspense and supersedes both promises on any change.
export function PriceProviderBrowser({ opening, ...props }: Props & { opening?: Opening }) {
  if (!opening) return <Browser {...props} />;
  return <Suspense fallback={<Browser {...props} />}>
    <ResolvedBrowser opening={opening} props={props} />
  </Suspense>;
}

function ResolvedBrowser({ opening, props }: { opening?: Opening; props: Props }) {
  if (!opening) return <Browser {...props} />;
  const { result } = use(opening.complete);
  if (!result || !priceResponseMatches(result, opening.initial)) return <Browser {...props} />;
  const sheet = opening.banks && use(opening.banks);
  const { from, to, amount } = props;
  const wires = sheet?.currency === from && to === "INR" && sheet.banks.length
    ? { ...props.wires, loading: false, rows: wireQuotes(sheet.banks, amount, {}, sheet.today) }
    : props.wires;
  const { quotes, estimates, best, excluded, stale, conflicted, mismatched } = comparisonView(result, Date.now());
  const selected = best ?? (!quotes.length && !estimates.length ? wires.rows[0] ?? null : null);
  return <Browser {...props} wires={wires} loading={false} rows={quotes} estimates={estimates}
    best={best} selected={selected} excluded={excluded} stale={stale} conflicted={conflicted} mismatched={mismatched} unavailable={result.unavailable}
    priceResult={result} generatedAt={result.generatedAt} reference={result.reference} promotions={result.promotions} />;
}

/** Presentation only. Backend ordering, quote eligibility and the converter's selection stay authoritative. */
function Browser(props: Props) {
  const { rows, selected, best, from, to, amount, flashes, onSelect, wires } = props;
  const wire = selected && isWireQuote(selected) ? selected : null;
  const reportBank = () => wire && setReport(discrepancyQuote(wire, { ...props, paymentMethod: "wire" }));
  const rateAlerts = <>{props.continuation && <div className={styles.mobileContinuation}>{props.continuation}</div>}{props.rateAlerts && <div className={styles.selectedActions}>{props.rateAlerts}</div>}</>;
  const [report, setReport] = useState<DiscrepancyQuote>();
  const offers = props.promotions?.offers ?? [];
  // Exact slug only: "wise-business" is a different product from "wise" and has its own offers.
  const offerFor = (slug: string) => offers.find((offer) => offer.providerSlug === slug);
  const [tab, setTab] = useState("Providers");
  const [detailTab, setDetailTab] = useState<DetailTab>("Overview");
  const [query, setQuery] = useState("");
  const [basis, setBasis] = useState("all");
  useEffect(() => { if (!wires.enabled && (basis === "banks" || basis === "providers")) setBasis("all"); }, [wires.enabled, basis]);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const filterId = useId();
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
  useEffect(() => { if (listRef.current) listRef.current.scrollTop = 0; }, [query, sort, basis, from, to, expanded]);
  const deliveryLabelFor = (quote: PriceRow) => providerDelivery(quote, publishedDelivery(quote)?.label);
  const filtered = useMemo(() => filterProviderPrices(rows, wires.rows, {
    query, basis, sort, best, from, to, amount, activePromotions, referenceRate: props.reference?.rate,
    deliveryFor: deliveryLabelFor, comparable: isComparablePayout,
  }), [rows, wires.rows, best, query, sort, basis, activePromotions, amount, props.reference?.rate, from, to]);
  // Keep the same benchmark when searching, filtering or sorting by speed.
  const gapFor = useMemo(() => payoutComparison(rows, to), [rows, to]);
  const firstBank = filtered.findIndex(isWireQuote);
  const comparableCount = rows.filter(isComparablePayout).length;
  const feeInput: QuoteInput | null = props.direction === "send" && (props.profile === "business" || props.profile === "personal")
    ? { from, to, amount: String(amount), profile: props.profile, direction: "send", method: "any" } : null;
  const fees = !props.loading && !props.comparing && basis === "all" && feeInput
    ? selectableFees(props.priceResult ?? undefined, feeInput, Date.now(), rows).filter(row =>
      !query.trim() || row.providerName.toLowerCase().includes(query.trim().toLowerCase())) : [];
  const ranked = filtered.filter(isComparablePayout).length;
  const promoCount = filtered.filter(hasPromotion).length;
  const references = (firstBank < 0 ? filtered.length : firstBank) - ranked - promoCount;
  const visible = expanded ? filtered : filtered.slice(0, PREVIEW_COUNT);
  const filtersActive = Boolean(query.trim() || basis !== "all" || sort === "recommended");
  // Wait for the selected provider's panel to mount before moving focus.
  const [selectionRequest, setSelectionRequest] = useState(0);
  function choose(slug: string, rowKey?: string) {
    onSelect(slug, rowKey);
    setSelectionRequest(request => request + 1);
  }
  useEffect(() => {
    if (!selectionRequest) return;
    const frame = requestAnimationFrame(() => {
      const panel = document.getElementById("price-selected-provider");
      if (!panel) return;
      panel.scrollTop = 0;
      if (getComputedStyle(panel).position === "static" || panel.getBoundingClientRect().top < 0) {
        panel.focus({ preventScroll: true });
        const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
        panel.scrollIntoView({ block: "start", behavior: reduce ? "instant" : "smooth" });
      }
    });
    return () => cancelAnimationFrame(frame);
  }, [selectionRequest]);
  return <>
    <section className={`${styles.providers} ${styles.compactProviders} ${bank.directory}`} aria-label="Provider comparison"
      data-ranking-ready={!props.loading && !wires.loading && !props.comparing && !!props.generatedAt && rows.length > 0 || undefined}
      data-preview={(tab === "Providers" && !expanded && visible.length >= 3) || undefined}>
        {tab === "Providers" && props.refreshing && filtered.length > 0 ? (
          <RouteLoader key="price-refreshing" overlay title={`Refreshing ${from} → ${to} prices`} />
        ) : null}
      <div className={bank.tabs} role="tablist" aria-label="Pricing view" onKeyDown={tabKeys}>
        {["Providers", "How to receive"].map((label, index) => (
          <button type="button" role="tab" tabIndex={tab === label ? 0 : -1} id={`price-tab-${index}`}
            aria-controls={`price-panel-${index}`} aria-selected={tab === label} key={label} onClick={() => setTab(label)}>
            {index === 0 ? (firstBank === 0 ? "Bank rates" : "Prices") : label}
            {index === 0 && <span aria-live="polite">{firstBank < 0 ? filtered.length : firstBank || filtered.length}</span>}
          </button>
        ))}
      </div>
      <div id="price-panel-0" role="tabpanel" aria-labelledby="price-tab-0" hidden={tab !== "Providers"}>
        <div className={bank.sort} role="group" aria-label="Sort providers">
          {firstBank !== 0 && (
            <label className={bank.mobileSort}>
              Sort
              <select value={sort} onChange={event => setSort(event.target.value as PriceSortMode)}>
                {sort === "recommended" && <option value="recommended" hidden>Standard order</option>}
                {SORTS.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
              </select>
            </label>
          )}
          {firstBank === 0 ? <span>TT buying rates</span> : SORTS.map(([value, label]) => (
            <button key={value} type="button" aria-pressed={sort === value} onClick={() => setSort(value)}>{label}</button>
          ))}
          <button type="button" className={bank.toggle} aria-label="Search and filter providers"
            aria-controls={filterId} aria-expanded={filtersOpen} data-active={filtersActive || undefined}
            onClick={() => setFiltersOpen(open => !open)}>
            <SlidersHorizontal size={18} aria-hidden /><span className={bank.filterLabel}>Filter</span>
          </button>
        </div>
        <div id={filterId} hidden={!filtersOpen}>
          <div className={bank.filters}>
            <ProviderSearch query={query} onChange={setQuery} />
            <select aria-label="Filter price source" value={basis} onChange={e => setBasis(e.target.value)}>
              <option value="all">All prices</option>
              <option value="live">Regular quotes</option>
              <option value="offers">Offers & discounts</option>
              <option value="published">Published schedules</option>
              <option value="references">References only</option>
              {wires.enabled && <option value="banks">Bank rates</option>}
              {wires.enabled && <option value="providers">Providers only</option>}
            </select>
            <button type="button" aria-pressed={sort === "recommended"}
              onClick={() => setSort(sort === "recommended" ? "cheapest" : "recommended")}>Standard order</button>
          </div>
        </div>
        {filtersActive && (
          <button type="button" aria-label="Clear filters" className={bank.reset} onClick={() => {
            setQuery(""); setBasis("all"); if (sort === "recommended") setSort("cheapest");
          }}>
            {filtersOpen ? "Clear filters" : [query.trim(), basis === "live" && "Regular quotes", basis === "offers" && "Offers & discounts", basis === "references" && "References only", basis === "published" && "Published schedules", basis === "banks" && "Bank rates", basis === "providers" && "Providers only", sort === "recommended" && "Standard order"].filter(Boolean).join(" · ")}
            <X size={14} aria-hidden />
          </button>
        )}
        {filtered.length > 0 && firstBank !== 0 && (
          <div className={bank.notice}>
            <strong>{[
              ranked && `${ranked} regular ${ranked === 1 ? "price" : "prices"}`,
              promoCount && `${promoCount} ${promoCount === 1 ? "offer" : "offers"}`,
              references && `${references} ${references === 1 ? "reference" : "references"}`,
            ].filter(Boolean).join(" · ")}</strong>
            {sort === "cheapest" && (promoCount || references) > 0 &&
              <p>{ranked ? "Only regular prices with known fees count toward the highest payout." : "Final payouts depend on fees and account terms."}</p>}
            {sort === "lowest_fee" && <p>The lowest fee can still mean a lower payout if the exchange rate is worse.</p>}
            {sort === "fastest" && <p>Delivery times are estimates. For ranges, we sort by the longest time shown.</p>}
          </div>
        )}
        <ol id="price-provider-list" ref={listRef} data-expanded={expanded || undefined} className={`${bank.list} ${bank.transfers}`} tabIndex={visible.length > 5 ? 0 : undefined} aria-label="Provider prices" aria-busy={props.loading}>
          {visible.map((quote, index) => {
            const { providerSlug } = quote;
            const key = priceRowKey(quote);
            const direct = isWireQuote(quote);
            return <li key={direct ? wireKey(quote) : key}>
              {index === firstBank && <div className={bank.referenceHeading}>Bank exchange rates · fees excluded</div>}
              <BankProviderRow row={quote} paymentMethod={props.paymentMethod} from={from} to={to} delivery={direct ? null : deliveryLabelFor(quote)}
                gap={props.comparing || comparableCount < 2 ? null : gapFor(quote)} selected={quote === selected} flash={flashes[key]}
                promoted={!direct && activePromotions.has(providerIdentity(providerSlug))}
                onSelect={() => choose(direct ? wireKey(quote) : providerSlug, key)} />
            </li>;
          })}
        </ol>
        {filtered.length > PREVIEW_COUNT && (
          <button type="button" className={bank.expand} aria-expanded={expanded} aria-controls="price-provider-list"
            onClick={() => setExpanded(open => !open)}>
            {expanded ? "Show fewer providers" : "See all providers"} <ArrowRight size={16} aria-hidden />
          </button>
        )}
        {!filtered.length && (() => {
          if (basis === "banks" && wires.loading) return <RowsSkeleton label="Checking bank rates…" />;
          if (basis === "banks" && wires.unavailable) return null;
          if (props.loading && !query) {
            return <RowsSkeleton label={`Checking ${from} → ${to} prices`} />;
          }
          if (fees.length) return <p className={styles.empty}>Only published fees are available for this selection.</p>;
          if (basis !== "all" && !query) return <p className={styles.empty}>No prices for this source.</p>;
          if (query) {
            return (
              <div className={styles.empty}>
                <FileSearch size={22} />
                <strong>No providers match your search</strong>
                <p>Try another name or clear your search.</p>
                <button type="button" onClick={() => setQuery("")}>Clear search</button>
              </div>
            );
          }
          const isReceiveTransferApp = props.direction === "receive" && props.paymentMethod === "transfer_service";
          const isReceiveWire = props.direction === "receive" && props.paymentMethod === "wire";
          return (
            <div className={styles.empty}>
              <FileSearch size={22} />
              <strong>
                {isReceiveTransferApp
                  ? `No current transfer app price for ${from} → ${to}`
                  : isReceiveWire
                    ? `No current wire price for ${from} → ${to}`
                    : "No current price for this transfer"}
              </strong>
              <p>
                {isReceiveTransferApp
                  ? "Try International wire to check SWIFT bank fees."
                  : isReceiveWire
                    ? "Try Transfer app for other payout options."
                    : props.stale?.length ? "Earlier prices have expired. Refresh to check for new quotes."
                      : "Try another amount or check How to receive for payout options."}
              </p>
              <div className={styles.emptyActions}>
                {isReceiveTransferApp && props.onChangePaymentMethod ? (
                  <button type="button" className={styles.emptyActionPrimary} onClick={() => props.onChangePaymentMethod!("wire")}>
                    Try International wire
                  </button>
                ) : null}
                {isReceiveWire && props.onChangePaymentMethod ? (
                  <button type="button" className={styles.emptyActionPrimary} onClick={() => props.onChangePaymentMethod!("transfer_service")}>
                    Try Transfer app
                  </button>
                ) : null}
                <button type="button" className={styles.emptyActionSecondary} onClick={() => setTab("How to receive")}>
                  How to receive
                </button>
              </div>
            </div>
          );
        })()}
        {!!fees.length && feeInput && <details className={bank.coverage} key={priceQuery(feeInput) + query}
          open={!filtered.length || !!query.trim() ? true : undefined}>
          <summary>Published transfer fees · {fees.length}</summary>
          <p>These fees exclude unquoted currency costs and bank deductions.</p>
          {fees.map(fee => {
            const partner = best ?? rows[0];
            const pair = [fee.providerSlug, partner?.providerSlug].filter(Boolean).join(",");
            const timing = providerDelivery(fee);
            const fxLabel = fxCostLabel(fee);
            return <div className={bank.fee} key={fee.providerSlug}>
              <strong>{fee.providerName}{fxLabel && " · " + fxLabel} · {formatCurrencyMoney(fee.feeAmount!, fee.feeCurrency!)}</strong>
              <p>{fee.feeBreakdown}{timing && <> · {timing}</>}</p>
              <a href={fee.source.url} target="_blank" rel="noreferrer">{fee.providerName} fees ↗</a>
              <Link href={"/tools/compare?" + priceQuery(feeInput) + "&providers=" + encodeURIComponent(pair)}>{fxLabel === "FX margin" ? "Compare margin →" : "Compare fee →"}</Link>
            </div>;
          })}
        </details>}
        {!filtersActive && <BankRatePanel from={from} to={to} business={props.profile === "business"} compact
          estimate={props.priceResult && feeInput && !props.loading && !props.comparing
            ? { result: props.priceResult, input: feeInput } : undefined} />}
        {!props.loading && !filtersActive && <PriceCoverage {...props} rows={[...rows, ...fees]} />}
        {props.reference && <div className={styles.phoneRate}>Mid-market rate <strong>1 {from} = <RollingRate value={props.reference.rate} /> {to}</strong></div>}
        {wires.unavailable && <p className={bank.notice}>Couldn’t refresh bank rates. <button type="button" onClick={wires.retry}>Retry</button></p>}
      </div>
      <div id="price-panel-1" role="tabpanel" aria-labelledby="price-tab-1" hidden={tab !== "How to receive"} className={styles.contextPanel}>
        {tab === "How to receive" ? (
          <ReceivingOptions
            selected={selected}
            rows={[...rows, ...(props.estimates ?? [])]} candidates={props.candidates} receiving={props.receiving}
            from={from}
            to={to}
            onSelectProvider={(slug) => choose(slug)}
            onViewPrice={(slug) => { setTab("Providers"); choose(slug); }}
          />
        ) : null}
      </div>
    </section>
    {wire ? <WireDetails key={wire.bank.slug} rateAlerts={rateAlerts} row={wire} from={from}
      identity={<ProviderIdentity slug={wire.bank.slug} name={wire.bank.name} subtitle="Incoming SWIFT wire" status="Exchange rate only" basis="published" onReport={reportBank} bookmark={props.bookmark} />} />
    : props.selectedCandidate ? <UnpricedProvider key={props.selectedCandidate.providerSlug} profile={props.profile} rateAlerts={rateAlerts} provider={props.selectedCandidate} from={from} to={to} amount={amount} onGetQuote={props.onGetQuote} bookmark={props.bookmark} /> : <SelectedProvider guest={props.guest} offerPreview={props.offerPreview} tab={detailTab} setTab={setDetailTab} profile={props.profile} key={selected ? priceRowKey(selected) : "none"} offer={selected ? offerFor(selected.providerSlug) : undefined} row={selected} bestPayout={!props.comparing && comparableCount > 1 && selected != null && gapFor(selected) === 0} reference={props.reference ?? null} from={from} to={to} amount={amount} loading={props.loading} checked={props.checked} webEvidence={props.webEvidence} connection={props.connection} rateAlerts={rateAlerts} bookmark={props.bookmark} receiving={props.direction === "receive"} plan={props.plan} onReport={row => setReport(discrepancyQuote(row, props))} />}
    {report && <DiscrepancyDialog quote={report} close={() => setReport(undefined)} />}
  </>;
}

type UnpricedProps = { provider: MarketCoverageProvider; profile?: string; from: string; to: string; amount: number; onGetQuote?: Props["onGetQuote"]; rateAlerts: ReactNode; bookmark?: ReactNode };
const UnpricedProvider = dynamic(async () => {
  const { providerFacts } = await import("../../lib/provider-facts");
  return function Candidate(props: UnpricedProps) {
    const { provider, from, to } = props;
    return <UnpricedDetails {...props} facts={providerFacts(provider.providerSlug, { from, to, profile: props.profile })} />;
  };
}, { loading: () => <RowsSkeleton label="Loading provider details" /> });

function UnpricedDetails({ provider, from, to, amount, onGetQuote, rateAlerts, bookmark, facts }: UnpricedProps & { facts: ProviderFacts | null }) {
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

  const compliance = complianceFor(provider.providerSlug, { from, to }, liveAlerts);
  const fees = provider.feeEvidence?.slice(0, 3) ?? [];
  const factSources = facts ? [...(facts.fees?.sources ?? []), ...(facts.limits?.sources ?? []), ...(facts.tax?.sources ?? []), ...(facts.delivery?.sources ?? [])] : [];
  const allSources = Array.from(new Map([...(provider.discoverySources ?? []), ...factSources].map(s => [s.url, s])).values());
  const sources = allSources.filter(source => !fees.some(fee => fee.sourceUrl === source.url));
  return <section id="price-selected-provider" tabIndex={-1} className={styles.selectedPanel} aria-label="Selected provider">
    <div className={styles.quoteHero}>
      <ProviderIdentity slug={provider.providerSlug} name={provider.providerName} subtitle={provider.category} status={facts?.delivery?.label ?? "Quote required"} bookmark={bookmark} />
      {rateAlerts}
    </div>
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
      ? <a className={styles.providerAction} href={goHref(provider.providerSlug) ?? provider.websiteUrl} target="_blank" rel="noreferrer noopener">Visit {provider.providerName}<ArrowUpRight size={14} /></a>
      : <p className={styles.noAction}>{provider.providerName} doesn’t publish a price for this route. Ask the provider for a quote.</p>}
    {facts?.fees && <div className={styles.publishedFee}><h3>Published fees</h3>{facts.fees.lines.map((line, i) => <p key={i}>{line}</p>)}</div>}
    {facts?.limits?.lines.length ? (
      <div className={summaryUi.wrap}>
        <TransferLimits limits={extractTransferLimits(facts.limits.lines, { from, to, amount })} />
      </div>
    ) : null}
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
  </section>;
}

const METHOD_NAME: Record<string, string> = { local_bank: "Bank transfer", wire: "International wire", card: "Card", transfer_service: "Transfer app" };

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

function MarketReferenceAge({ observedAt }: { observedAt: string }) {
  const now = useLocalMinute();
  const age = now === null ? null : marketReferenceAge(observedAt, now);
  return age ? <time dateTime={observedAt} title={priceSourceTime(observedAt, "reference")}> · {age}</time> : null;
}

function ProviderIdentity({ slug, name, logo, subtitle, status, observedAt, basis, comparable, bookmark, onReport }: {
  onReport?: () => void;
  slug: string; name: string; logo?: string; subtitle: ReactNode; status: string; observedAt?: string; basis?: PriceRow["basis"]; comparable?: boolean; bookmark?: ReactNode;
}) {
  return (
    <div className={styles.selectedIdentity} data-provider={providerIdentity(slug)}>
      <ProviderLogo slug={slug} name={name} src={logo} size={34} loading="eager" />
      <div>
        <h2>{name}</h2>
        <p>{subtitle}</p>
      </div>
      <div className={styles.statusLine}>
        {onReport && <button type="button" className={styles.report} aria-haspopup="dialog" onClick={onReport}>
          <ReportFlag size={14} aria-hidden />Report error
        </button>}
        <span className={styles.quoteStatus} data-basis={basis} data-comparable={comparable || undefined}>
          <span>{status}{basis !== "published" && observedAt && <MarketReferenceAge observedAt={observedAt} />}</span>
        </span>
      </div>
      {bookmark}
    </div>
  );
}

function QuoteTag({ label, description, tone }: {
  label: string; description: string; tone?: "green" | "accent";
}) {
  const id = useId();
  const { chipProps, coords, open, close } = useChipTooltip({ width: 272, height: 195, minTop: 205 });
  return (
    <span {...chipProps}>
      <button type="button" data-tone={tone} aria-describedby={id}
        onFocus={event => { if (event.currentTarget.matches(":focus-visible")) open(); }}
        onBlur={close} onKeyDown={event => { if (event.key === "Escape") close(); }}>
        {label}<Info size={12} aria-hidden />
      </button>
      {coords ? createPortal(
        <span id={id} role="tooltip" className={styles.quoteTip}
          style={{ left: coords.left, top: coords.top, transform: coords.flip ? "translateY(-100%)" : undefined }}>
          {description}
        </span>, document.body
      ) : <span hidden id={id}>{description}</span>}
    </span>
  );
}

function receiptTag(label: string) {
  if (/^free e-?fira\b/i.test(label)) return "Free eFIRA";
  if (/^free fira\b/i.test(label)) return "Free FIRA";
  if (/^fira\/firc\b/i.test(label)) return "FIRA/FIRC";
  if (/^fira, firs or noc/i.test(label)) return "Receipt options";
  const match = label.match(/^(?:digital )?(?:e-?)?(fira|firc|firs)(?: available| advertised)?$/i);
  return match?.[1]?.toUpperCase() ?? "Receipt";
}

function proofExplanation(label: string, detail: string) {
  if (/fira/i.test(label)) return "Foreign Inward Remittance Advice (FIRA) documents an incoming international payment. " + detail;
  if (/firc/i.test(label)) return "Foreign Inward Remittance Certificate (FIRC) confirms an incoming international payment. " + detail;
  return detail;
}

function SelectedProvider({ guest, tab, setTab, profile, row, offerPreview, offer, bestPayout, reference, from, to, amount, loading, checked, webEvidence, connection, rateAlerts, bookmark, receiving = false, plan = "free", onReport }: { guest?: boolean; offerPreview?: Props["offerPreview"]; tab: DetailTab; setTab: (tab: DetailTab) => void; profile?: string; row: PriceRow | null; offer?: Offer; bestPayout: boolean; reference: { rate: number; source: string; observedAt: string } | null; from: string; to: string; amount: number; loading?: boolean; checked: ReactNode; webEvidence: ReactNode; connection: ReactNode; rateAlerts: ReactNode; bookmark?: ReactNode; receiving?: boolean; plan?: Plan; onReport: (row: PriceRow) => void }) {
  // On mobile the cost diagram and methodology sit below the provider list.
  // Keep the price, fees, eligibility notices and actions in the initial view.
  const content = useRef<HTMLDivElement>(null);
  const [overviewVisible, showOverview] = useState(false);
  useEffect(() => {
    const target = content.current;
    if (!target || overviewVisible || tab !== "Overview") return;
    if (!window.IntersectionObserver) { showOverview(true); return; }
    const observer = new IntersectionObserver(entries => {
      if (entries.some(entry => entry.isIntersecting)) {
        showOverview(true);
        observer.disconnect();
      }
    }, { rootMargin: "160px 0px" });
    observer.observe(target);
    return () => observer.disconnect();
  }, [overviewVisible, row, tab]);
  const [showCompliance, setShowCompliance] = useState(false);
  const complianceId = useId();
  const liveAlerts = useProviderAlerts();
  if (!row) {
    return (
      <section id="price-selected-provider" tabIndex={-1} className={styles.selectedPanel} aria-label={loading ? "Loading provider prices" : "Selected provider"}>
        {loading ? (
          <RowsSkeleton label={`Checking ${from} → ${to} prices`} rows={3} />
        ) : (
          <div className={styles.empty}>
            <FileSearch size={24} />
            <strong>Select a provider</strong>
            {rateAlerts}
          </div>
        )}
      </section>
    );
  }

  const assessment = row.profileAssessment;
  const payment = assessment?.payment;
  const delivery = publishedDelivery(row);
  const compliance = complianceFor(row.providerSlug, { from, to }, liveAlerts);
  const deliveryLabel = providerDelivery(row, delivery?.label);
  const visibleTabs = DETAIL_TABS.filter((label) => {
    if (label === "KYC") return hasKycContent(assessment);
    return true;
  });
  const activeTab: DetailTab = visibleTabs.includes(tab) ? tab : "Overview";
  const repeating = Boolean(row.publicOffer && offerPreview?.repeat);
  const preview = repeating && offerPreview ? offerPreview.price : row;
  const cost = preview && benchmarkCost(preview, amount, reference?.rate, to);
  const difference = benchmarkPayoutDifference(preview?.recipientAmount ?? null, amount, reference?.rate, to);
  const fees = cost?.kind === "cost" && cost.costMinor >= 0 ? cost : null;
  const isPartialRef = row.basis === "published" && Boolean(row.partial);
  const referenceOnly = isPartialRef && difference.kind === "cost" && difference.costMinor === 0;
  const receiveLabel = repeating ? "Repeat transfer estimate" : payoutLabel(row);
  const status = priceStatus(row);
  const sourceLabel = repeating ? "Repeat transfer" : pricingSourceLabel(row);
  const reportPrice = () => onReport({ ...row, delivery: row.delivery ?? deliveryLabel });
  const sourceTime = priceSourceTime(row.observedAt, row.basis);
  const providerName = row.providerName.split(" · ")[0]!;
  return (
    <section id="price-selected-provider" tabIndex={-1} className={styles.selectedPanel} aria-label="Selected provider" data-detail={activeTab}>
      <div className={styles.quoteHero} data-priced>
        <ProviderIdentity slug={row.providerSlug} name={row.providerName} logo={row.logoUrl}
          subtitle={repeating ? "Without the first-transfer offer" : row.product?.label ?? <>{from} <ArrowRight size={10} aria-hidden /> {to}</>}
          onReport={reportPrice} status={sourceLabel} observedAt={row.observedAt} basis={row.basis} comparable={!repeating && isComparablePayout(row)} bookmark={bookmark} />
        <dl className={styles.selectedMetrics}>
          <div>
            <PayoutWave />
            <dt>{receiveLabel}</dt>
            <dd>{preview?.recipientAmount != null ? <RollingPrice key={to} value={preview.recipientAmount} /> : "—"} <small>{to}</small></dd>
          </div>
          <div>
            <Coins size={17} aria-hidden />
            <dt>{referenceOnly ? "Rate vs mid-market" : fees ? (
              <QuoteTag label="Total cost" description="Includes transfer fees and the exchange-rate difference. The percentage compares this amount with the payout at the mid-market rate." />
            ) : "Payout vs mid-market"}</dt>
            <dd>{referenceOnly ? "Reference rate · FX spread extra" : fees ? <RollingCost cost={fees} parentheses />
              : difference.kind === "cost" ? <RollingPayoutDifference difference={difference} /> : "Unavailable"}</dd>
          </div>
          <div>
            <Clock3 size={17} aria-hidden />
            <dt>Delivery time</dt>
            <ArrivalWindow durationOnly label={deliveryLabel} detail={payment?.delivery?.detail ?? delivery?.detail} />
          </div>
        </dl>
        {!repeating && <div className={styles.priceEvidence}>
          <span>{row.source?.url?.startsWith("https://") ? <a href={row.source.url} target="_blank" rel="noopener noreferrer">
            {row.source.label} <ArrowUpRight size={12} aria-hidden />
          </a> : row.source?.label || sourceLabel} · <time dateTime={row.observedAt}>{priceCollectedLabel(row)}</time></span>
          {row.basis === "live_public" && <p>
            {amount.toLocaleString("en-US", { maximumFractionDigits: 2 })} {from}
            {row.fundingLabel && <> · {row.fundingLabel}</>}
            {" · "}Fee {formatProviderFee(row, from) ?? "unconfirmed"}
          </p>}
          {status.kind === "comparable" && needsEligibilityCheck(row) && <p>{status.reason}</p>}
        </div>}
        {rateAlerts}
      </div>
      <div className={`${styles.selectedMeta} ${styles.providerTags}`}>
        {payment?.receipt && <QuoteTag tone="green" label={receiptTag(payment.receipt.label)}
          description={proofExplanation(payment.receipt.label, payment.receipt.detail || payment.receipt.label)} />}
        {assessment?.status === "documented" &&
          <QuoteTag label="Documented" description="Railor found published requirements for this profile. The provider still makes the final eligibility decision." />}
        {hasKycContent(assessment) && <QuoteTag label="KYC" description="Know Your Customer (KYC) is the provider’s identity check. Open the KYC tab to review the requirements for this route." />}
        {row.taxIncluded === true && <QuoteTag label="Tax included" description="The published provider fee includes tax. Other taxes may still apply to your transaction." />}
        {!repeating && bestPayout && <QuoteTag tone="accent" label={highestPriceLabel(row)} description="Highest payout among regular prices with known fees for this amount. The provider confirms the final rate and eligibility." />}
        {compliance?.status === "compliant" && (
          <button type="button" aria-expanded={showCompliance} aria-controls={complianceId} onClick={() => setShowCompliance(value => !value)}>
            {/^FEMA compliant$/i.test(compliance.label) ? "FEMA" : compliance.label}<Info size={12} aria-hidden />
          </button>
        )}
      </div>
      {compliance && <div id={complianceId} hidden={compliance.status === "compliant" && !showCompliance}>
        <ComplianceNotice badge={compliance} />
      </div>}
      {repeating && <p className={styles.warning}><Info size={14} aria-hidden />
        {preview ? "Repeat transfer estimate using the provider’s base rate and known fees." : "Regular pricing is unavailable."}
        {activeTab !== "Fees & limits" && <button type="button" className="underline" onClick={() => setTab("Fees & limits")}>View offer</button>}
      </p>}
      {!repeating && status.kind !== "comparable" && <p className={styles.warning}><Info size={14} aria-hidden />{
        row.publicOffer ? specialOfferInfo(row, offer)?.detail ?? status.reason : status.reason
      }</p>}
      {row.publicComparison && <p className={styles.detailIntro}>Public price observed for {row.publicComparison.sourceCountry ?? "an unspecified sender country"} → {row.publicComparison.destinationCountry ?? to}. Funding method and first-transfer offers may change your price.</p>}
      {connection}
      <div className={styles.detailTabs} onFocusCapture={() => showOverview(true)} role="tablist" aria-label="Selected provider information" onKeyDown={tabKeys}>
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
                <span className={styles.detailTabIndicator} />
              )}
            </button>
          );
        })}
      </div>
      <div
        key={`${row.providerSlug}-${activeTab}`}
        id="provider-detail-content"
        ref={content}
        role="tabpanel"
        aria-labelledby={`provider-tab-${DETAIL_TABS.indexOf(activeTab)}`}
        className={styles.detailContent}
      >
        {activeTab === "Overview" && preview && (
          <Suspense fallback={<RowsSkeleton label="Loading cost breakdown" />}>
            {overviewVisible ? <ProviderOverview guest={guest}
              row={preview} from={from} to={to} amount={amount} method={fundingMethod(row)} receiving={receiving}
              reference={reference} complete={cost?.kind === "cost"} isPartialRef={isPartialRef}
              offer={repeating ? undefined : offer} profile={profile} isPremium={plan !== "free"} sourceLabel={sourceLabel}
              sourceTime={sourceTime} checked={checked} webEvidence={webEvidence}
              onViewFees={() => {
                setTab("Fees & limits");
                document.getElementById("provider-tab-2")?.focus();
              }}
            /> : <div className={styles.overviewSpace} />}
          </Suspense>
        )}
        {activeTab === "KYC" && <KycGuide assessment={assessment} provider={providerName} />}
        {activeTab === "Fees & limits" && <FeesAndLimits row={preview ?? row} profile={profile} promotion={offer}
          preview={offerPreview ? { repeat: repeating, unavailable: !preview, toggle: offerPreview.toggle } : undefined}
          assessment={assessment} method={fundingMethod(row)} from={from} to={to} amount={amount} reference={reference?.rate ?? null} provider={providerName} />}
        {activeTab === "History" && (
          <Suspense fallback={<p role="status">Loading price history…</p>}>
            <HistoryPanel from={from} to={to} amount={amount} profile={profile} providerSlug={row.providerSlug} providerName={providerName} />
          </Suspense>
        )}
      </div>
    </section>
  );
}
