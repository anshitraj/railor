"use client";

import Link from "next/link";
import { WireDetails } from "../price/bank-tt";
import type { useBankWires } from "../price/use-bank-wires";
import { leadingPayout } from "../price/opening-payout";
import { priceView } from "../../lib/price-view";
import { priceResponseMatches } from "../../lib/price-response";
import type { InitialQuote } from "../price/use-quote-state";
import type { InitialBanks } from "../price/use-bank-wires";
import { isWireQuote, mergeWirePrices, wireKey, wireQuotes } from "../../lib/bank-tt";
import { lazy, Suspense, use, useId, useEffect, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { Flag, currencyFlagCode } from "@railor/ui";
import { ArrowDownUp, CodeXml, SlidersHorizontal, ArrowRight, ArrowUpRight, Clock3, FileSearch, Gift, Info, Coins, LockKeyhole, X } from "lucide-react";
import { BankProviderRow, payoutComparison } from "./bank-provider-row";
import bank from "./bank-provider-list.module.css";
import type { CustomerContext, MarketCoverageProvider, PaymentMethod, PricePromotions, PriceRow, PriceUnavailable } from "@railor/core";
// The compliance rules come from their own entry: the package root also exports the database client, which must not reach the browser.
import { complianceFor } from "@railor/core/compliance";
import { isCompleteLivePublicQuote } from "@railor/core/live-completeness";
import { useProviderAlerts } from "../../lib/provider-alerts-client";
import { ComplianceNotice } from "./compliance-badge";
import { useChipTooltip } from "./use-chip-tooltip";
import { CostBreakdown } from "../price/cost-breakdown";
import { PricingMethodologyCard, type MethodologySourceItem } from "../price/pricing-methodology-card";
import { ProviderLogo } from "./provider-logo";
import { ProviderRequirements } from "./provider-requirements";
import { hasKycContent } from "../../lib/provider-kyc-content";
import { buildOverviewJourney } from "../../lib/overview-journey";
import type { Plan } from "../../lib/plans";
import { ReceivingOptions } from "../price/how-to-receive";
import { PayoutWave } from "./payout-wave";
import { ProviderSearch } from "./quote-picker";
import { providerFacts } from "../../lib/provider-facts";
import { RouteLoader, RowsSkeleton } from "../loaders";
import { priceSourceTime } from "../../lib/connection-navigation";
import { recommendedPriceRows } from "../../lib/price-recommendations";
import { sortPriceEntries, type PriceSortMode } from "../../lib/price-sort";
import { RollingCost, RollingPayoutDifference, RollingPrice, RollingRate } from "../price/animated-amount";
import { priceRowKey, pricingSourceLabel, providerIdentity, specialOfferInfo } from "../../lib/price-display";
import { isUnquotedFxSpread } from "../../lib/fee-level";
import { benchmarkCost, benchmarkPayoutDifference } from "../../lib/price-cost";
import styles from "./price-check.module.css";
import { goHref } from "../../lib/provider-go";
import { Flag as ReportFlag } from "lucide-react";
import { discrepancyQuote, type DiscrepancyQuote } from "../../lib/price-discrepancy";
import dynamic from "next/dynamic";

const KycGuide = dynamic(() => import("./provider-detail-panels").then(m => m.KycGuide), {
  loading: () => <RowsSkeleton label="Loading requirements" />,
});
const FeesAndLimits = dynamic(() => import("./provider-detail-panels").then(m => m.FeesAndLimits), {
  loading: () => <RowsSkeleton label="Loading fees and limits" />,
});
const DiscrepancyDialog = dynamic(() => import("../price/discrepancy-dialog").then(m => m.DiscrepancyDialog));

function money(value: number | null) { return value === null || !Number.isFinite(value) ? "—" : value.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 }); }
const SORTS = [["cheapest", "Highest payout"], ["fastest", "Fastest"], ["lowest_fee", "Lowest fee"]] as const;
const PREVIEW_COUNT = 5;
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
  webEvidence: ReactNode; connection: ReactNode; action: { onOpen?: () => void; label: string; href?: string; external?: boolean; disabled?: boolean };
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
  unavailable?: PriceUnavailable[];
  /** Signed-in workspace plan; paid plans unlock the revamped Pricing methodology & sources audit card. */
  plan?: Plan;
  /** Provider offers for this corridor: shown beside prices, never folded into them. */
  promotions?: PricePromotions;
};

type Offer = PricePromotions["offers"][number];
const offerEnds = (offer: Offer) => offer.endsAt ? `Ends ${new Date(offer.endsAt).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" })}` : null;

type Opening = {
  complete: InitialQuote;
  banks?: InitialBanks;
  initial: Parameters<typeof priceResponseMatches>[1];
};

// Stream the same provider list and details as the interactive view, only
// after final ranking. No provisional response can enter this path. The form
// stays outside Suspense and supersedes both promises on any change.
export function PriceProviderBrowser({ opening, ...props }: Props & { opening?: Opening }) {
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
    ? { ...props.wires, loading: false, rows: wireQuotes(sheet.banks, amount, props.wires.fees, sheet.today) }
    : props.wires;
  const { quotes, estimates, best, excluded } = priceView(result, Date.now());
  const selected = leadingPayout(quotes, estimates, from, to) ?? best ?? quotes[0] ?? estimates[0] ?? wires.rows[0] ?? null;
  return <Browser {...props} wires={wires} loading={false} rows={quotes} estimates={estimates}
    best={best} selected={selected} excluded={excluded} unavailable={result.unavailable}
    generatedAt={result.generatedAt} reference={result.reference} promotions={result.promotions}
    action={{ label: "Preparing provider link…", disabled: true }} />;
}

/** Presentation only. Backend ordering, quote eligibility and the converter's selection stay authoritative. */
function Browser(props: Props) {
  const { rows, selected, best, from, to, amount, flashes, onSelect, wires } = props;
  const wire = selected && isWireQuote(selected) ? selected : null;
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
  const deliveryLabelFor = (slug: string, quote?: PriceRow) => quote?.delivery ?? providerFacts(slug, { from, to })?.delivery?.label ?? null;
  const filtered = useMemo(() => {
    const pricedRows = rows.filter(row => Number.isFinite(row.recipientAmount) &&
      (basis === "all" || basis === "providers" || (basis === "live" ? ["exact", "live_public"].includes(row.basis) : row.basis === basis)));
    const ordered = sort === "recommended" ? recommendedPriceRows(pricedRows, best) : pricedRows;
    const entries = ordered.map((quote) => ({ providerSlug: quote.providerSlug, providerName: quote.providerName, quote }));
    const term = query.trim().toLowerCase();
    const matches = (row: PriceRow) => !term || [row.providerName, row.providerSlug, row.fundingLabel].join(" ").toLowerCase().includes(term);
    const matched = entries.filter(entry => matches(entry.quote));
    const sorted = sortPriceEntries(matched, {
      sort,
      from,
      amount,
      referenceRate: props.reference?.rate ?? null,
      deliveryFor: (entry) => deliveryLabelFor(entry.providerSlug, entry.quote),
      activePromotions,
    });
    const banks = basis === "all" || basis === "banks" ? wires.rows.filter(matches) : [];
    return mergeWirePrices(sorted.map(entry => entry.quote), banks, sort === "cheapest")
      .map(quote => ({ providerSlug: quote.providerSlug, quote }));
  }, [rows, wires.rows, best, query, sort, basis, activePromotions, amount, props.reference?.rate, from, to]);
  // Keep the same benchmark when searching, filtering or sorting by speed.
  const gapFor = useMemo(() => payoutComparison(rows, to), [rows, to]);
  const visible = expanded ? filtered : filtered.slice(0, PREVIEW_COUNT);
  const filtersActive = Boolean(query || basis !== "all" || sort === "recommended");
  function choose(slug: string, rowKey?: string) {
    onSelect(slug, rowKey);
    requestAnimationFrame(() => {
      const panel = document.getElementById("price-selected-provider");
      if (panel && getComputedStyle(panel).position === "static") {
        panel.scrollIntoView({ block: "start", behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
        panel.focus({ preventScroll: true });
      }
    });
  }
  return <>
    <section className={`${styles.providers} ${styles.compactProviders}`} aria-label="Provider comparison"
      data-ranking-ready={!props.loading && !wires.loading && !props.comparing && !!props.generatedAt && rows.length > 0 || undefined}
      data-preview={(tab === "Providers" && !expanded && visible.length >= 3) || undefined}>
        {tab === "Providers" && props.refreshing && filtered.length > 0 ? (
          <RouteLoader key="price-refreshing" overlay title={`Refreshing ${from} → ${to} prices`} />
        ) : null}
      <div className={styles.browserTabs} role="tablist" aria-label="Pricing view" onKeyDown={tabKeys}>{["Providers", "How to receive"].map((label, index) => <button type="button" role="tab" tabIndex={tab === label ? 0 : -1} id={`price-tab-${index}`} aria-controls={`price-panel-${index}`} aria-selected={tab === label} key={label} onClick={() => setTab(label)}>{index === 0 ? "Prices" : label}{index === 0 && <span>{rows.filter(row => row.recipientAmount != null).length + wires.rows.length}</span>}</button>)}</div>
      <div id="price-panel-0" role="tabpanel" aria-labelledby="price-tab-0" hidden={tab !== "Providers"}>
        <div className={bank.sort} role="group" aria-label="Sort providers">
          {SORTS.map(([value, label]) => (
            <button key={value} type="button" aria-pressed={sort === value} onClick={() => setSort(value)}>{label}</button>
          ))}
          <button type="button" className={bank.toggle} aria-label="Search and filter providers"
            aria-controls={filterId} aria-expanded={filtersOpen} data-active={filtersActive || undefined}
            onClick={() => setFiltersOpen(open => !open)}>
            <SlidersHorizontal size={18} aria-hidden />
          </button>
        </div>
        <div id={filterId} hidden={!filtersOpen}>
          <div className={bank.filters}>
            <ProviderSearch query={query} onChange={setQuery} />
            <select aria-label="Filter price source" value={basis} onChange={e => setBasis(e.target.value)}>
              <option value="all">All prices</option>
              <option value="live">Live prices</option>
              <option value="published">Published schedules</option>
              {wires.enabled && <option value="banks">Direct banks</option>}
              {wires.enabled && <option value="providers">Providers only</option>}
            </select>
            <button type="button" aria-pressed={sort === "recommended"}
              onClick={() => setSort(sort === "recommended" ? "cheapest" : "recommended")}>Standard order</button>
          </div>
        </div>
        {filtersActive && !filtersOpen && (
          <button type="button" className={bank.reset} onClick={() => {
            setQuery(""); setBasis("all"); if (sort === "recommended") setSort("cheapest");
          }}>
            {[query, basis === "live" && "Live only", basis === "published" && "Published schedules", basis === "banks" && "Direct banks", basis === "providers" && "Providers only", sort === "recommended" && "Standard order"].filter(Boolean).join(" · ")}
            <X size={14} aria-label="Clear filters" />
          </button>
        )}
        <ol id="price-provider-list" ref={listRef} data-expanded={expanded || undefined} className={bank.list} tabIndex={visible.length > 5 ? 0 : undefined} aria-label="Provider prices" aria-busy={props.loading}>
          {visible.map(({ providerSlug, quote }) => {
            const key = priceRowKey(quote);
            const direct = isWireQuote(quote);
            return <li key={key}>
              <BankProviderRow row={quote} paymentMethod={props.paymentMethod} from={from} to={to} delivery={direct ? null : deliveryLabelFor(providerSlug, quote)}
                gap={props.comparing ? null : gapFor(quote)} selected={quote === selected} flash={flashes[key]}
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
          const skipped = [...new Set([
            ...(props.excluded ?? []).map((row) => row.providerName.split(" · ")[0]!),
            ...(props.unavailable ?? []).filter((item) => /not\.supported|not supported|No public quote/i.test(item.reason)).map((item) => item.providerName.split(" · ")[0]!),
          ])].filter(Boolean).slice(0, 3);
          const skippedText = skipped.length ? ` (${skipped.join(", ")} don’t publish an eligible payout quote here.)` : "";
          const isReceiveTransferApp = props.direction === "receive" && props.paymentMethod === "transfer_service";
          const isReceiveWire = props.direction === "receive" && props.paymentMethod === "wire";
          return (
            <div className={styles.empty}>
              <FileSearch size={22} />
              <strong>
                {isReceiveTransferApp
                  ? `No transfer app publishes a live or verified rate for ${from} → ${to} yet`
                  : isReceiveWire
                    ? `No international wire tariff published for ${from} → ${to} yet`
                    : "No provider price for this setup yet"}
              </strong>
              <p>
                {isReceiveTransferApp
                  ? `Instant transfer apps don’t publish a live or verified rate on ${from} → ${to} yet.${skippedText} Try International wire for SWIFT bank fees.`
                  : isReceiveWire
                    ? `No outward SWIFT bank fee schedule is published for ${from} → ${to} yet.${skippedText} Switch back to Transfer app.`
                    : "Try another currency pair or check How to receive for payout options."}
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
    {wire ? <WireDetails key={wire.bank.slug} row={wire} from={from} amount={amount} fee={wires.fees[wire.bank.slug] ?? ""}
      onFee={value => wires.changeFee(wire.bank.slug, value)}
      onReport={() => setReport(discrepancyQuote(wire, { ...props, paymentMethod: "wire" }))}
      identity={<ProviderIdentity slug={wire.bank.slug} name={wire.bank.name} subtitle="Incoming SWIFT wire" status="Bank estimate" basis="published" bookmark={props.bookmark} />} />
    : props.selectedCandidate ? <UnpricedProvider key={props.selectedCandidate.providerSlug} provider={props.selectedCandidate} from={from} to={to} onGetQuote={props.onGetQuote} bookmark={props.bookmark} /> : <SelectedProvider tab={detailTab} setTab={setDetailTab} profile={props.profile} key={selected ? priceRowKey(selected) : "none"} offer={selected ? offerFor(selected.providerSlug) : undefined} row={selected} bestPayout={!props.comparing && selected != null && gapFor(selected) === 0} reference={props.reference ?? null} from={from} to={to} amount={amount} loading={props.loading} checked={props.checked} webEvidence={props.webEvidence} connection={props.connection} action={props.action} bookmark={props.bookmark} receiving={props.direction === "receive"} plan={props.plan} onReport={row => setReport(discrepancyQuote(row, props))} />}
    {report && <DiscrepancyDialog quote={report} close={() => setReport(undefined)} />}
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
      <ProviderIdentity slug={provider.providerSlug} name={provider.providerName} subtitle={provider.category} status={facts?.delivery?.label ?? "Quote required"} bookmark={bookmark} />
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

function ProviderIdentity({ slug, name, logo, subtitle, status, basis, offer, bookmark }: {
  slug: string; name: string; logo?: string; subtitle: ReactNode; status: string; basis?: PriceRow["basis"]; offer?: boolean; bookmark?: ReactNode;
}) {
  return (
    <header className={styles.selectedIdentity} data-provider={providerIdentity(slug)}>
      <ProviderLogo slug={slug} name={name} src={logo} size={34} loading="eager" />
      <div>
        <h2>{name}</h2>
        <p>{subtitle}</p>
      </div>
      <span className={styles.quoteStatus} data-basis={basis} data-offer={offer || undefined}>
        {status}
      </span>
      {bookmark}
    </header>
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
  if (/^free e-?fira\b/i.test(label)) return "Free FIRA";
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

function SelectedProvider({ tab, setTab, profile, row, offer, bestPayout, reference, from, to, amount, loading, checked, webEvidence, connection, action, bookmark, receiving = false, plan = "free", onReport }: { tab: DetailTab; setTab: (tab: DetailTab) => void; profile?: string; row: PriceRow | null; offer?: Offer; bestPayout: boolean; reference: { rate: number; source: string; observedAt: string } | null; from: string; to: string; amount: number; loading?: boolean; checked: ReactNode; webEvidence: ReactNode; connection: ReactNode; action: Props["action"]; bookmark?: ReactNode; receiving?: boolean; plan?: Plan; onReport: (row: PriceRow) => void }) {
  const [showCompliance, setShowCompliance] = useState(false);
  const complianceId = useId();
  const liveAlerts = useProviderAlerts();
  if (!row) {
    return (
      <aside id="price-selected-provider" tabIndex={-1} className={styles.selectedPanel} aria-label={loading ? "Loading provider prices" : "Selected provider"}>
        {loading ? (
          <RowsSkeleton label={`Checking ${from} → ${to} prices`} rows={3} />
        ) : (
          <div className={styles.empty}>
            <FileSearch size={24} />
            <strong>Select a provider</strong>
          </div>
        )}
      </aside>
    );
  }

  const assessment = row.profileAssessment;
  const payment = assessment?.payment;
  const facts = providerFacts(row.providerSlug, { from, to });
  const compliance = complianceFor(row.providerSlug, { from, to }, liveAlerts);
  const deliveryLabel = row.delivery ?? payment?.delivery?.label ?? facts?.delivery?.label;
  const visibleTabs = DETAIL_TABS.filter((label) => {
    if (label === "KYC") return hasKycContent(assessment);
    return true;
  });
  const activeTab: DetailTab = visibleTabs.includes(tab) ? tab : "Overview";
  const cost = benchmarkCost(row, amount, reference?.rate, to);
  const difference = benchmarkPayoutDifference(row.recipientAmount, amount, reference?.rate, to);
  const isPartialRef = row.basis === "published" && Boolean(row.partial);
  const completeLive = isCompleteLivePublicQuote(row);
  const receiveLabel = (row.partial && !completeLive) || row.basis === "market_estimate" ? "Reference amount" : row.basis === "exact" ? "Recipient gets" : "Estimated payout";
  const sourceLabel = pricingSourceLabel(row);
  const sourceTime = priceSourceTime(row.observedAt, row.basis);
  const providerName = row.providerName.split(" · ")[0]!;
  const isPremium = plan !== "free";
  const overviewJourney = buildOverviewJourney({
    row,
    from,
    to,
    fundingMethod: fundingMethod(row),
    receiving,
  });
  // Every source for this provider is listed once in the premium methodology card.
  const kyc = assessment?.kyc;
  const providerSources = Array.from(new Map([
    ...(assessment?.sources ?? []),
    ...(kyc ? [{ label: `${providerName} · KYC documents`, url: kyc.documentsUrl }, ...(kyc.approvalTime ? [{ label: `${providerName} · KYC approval time`, url: kyc.approvalTime.url }] : [])] : []),
    ...(facts ? [...(facts.fees?.sources ?? []), ...(facts.limits?.sources ?? []), ...(facts.tax?.sources ?? []), ...(facts.delivery?.sources ?? []), ...(facts.paperwork?.sources ?? [])] : []),
  ].map(source => [source.url, source])).values());
  const methodologySources: MethodologySourceItem[] = [
    ...(row.source.url ? [{ label: row.source.label, url: row.source.url }] : []),
    ...(row.rateSource ? [{ label: row.rateSource.label, url: row.rateSource.url, sublabel: priceSourceTime(row.rateSource.observedAt, "reference") }] : []),
    ...(payment
      ? ([
          ["Delivery timing", payment.delivery],
          ["Remittance proof", payment.receipt],
          ["Tax on provider fees", payment.feeTax],
          ["Export GST and LUT", payment.exportTax],
        ] as const).flatMap(([label, fact]) => (fact ? [{ label, url: fact.url }] : []))
      : []),
    ...providerSources.map((source) => ({ label: source.label, url: source.url })),
  ];
  const midMarketSourceText = reference
    ? `${reference.source} · ${priceSourceTime(reference.observedAt, "reference")}`
    : "No benchmark rate available";

  return (
    <aside id="price-selected-provider" tabIndex={-1} className={styles.selectedPanel} aria-label="Selected provider" data-detail={activeTab}>
      <div className={styles.quoteHero} data-priced>
        <ProviderIdentity slug={row.providerSlug} name={row.providerName} logo={row.logoUrl}
          subtitle={row.product?.label ?? <>{from} <ArrowRight size={10} aria-hidden /> {to}</>}
          status={sourceLabel} basis={row.basis} offer={Boolean(row.publicOffer)} bookmark={bookmark} />
        <dl className={styles.selectedMetrics}>
          <div>
            <PayoutWave />
            <dt>{receiveLabel}</dt>
            <dd>{row.recipientAmount !== null ? <RollingPrice key={to} value={row.recipientAmount} /> : "—"} <small>{to}</small></dd>
          </div>
          <div>
            <Coins size={17} aria-hidden />
            <dt>{isPartialRef && difference.kind === "cost" && difference.costMinor === 0 ? "Rate vs mid-market" : cost.kind === "cost" ? "Total cost" : "Payout vs mid-market"}</dt>
            <dd>{isPartialRef && difference.kind === "cost" && difference.costMinor === 0 ? "Reference rate · FX spread extra" : cost.kind === "cost" ? <RollingCost cost={cost} unit="percent" /> : difference.kind === "cost" ? <RollingPayoutDifference difference={difference} /> : "Unavailable"}</dd>
          </div>
          <div>
            <Clock3 size={17} aria-hidden />
            <dt>Delivery time</dt>
            <dd><span className={styles.deliverySticker} data-known={Boolean(deliveryLabel) || undefined} title={payment?.delivery?.detail ?? facts?.delivery?.detail}>
              {deliveryLabel || "Ask provider"}
            </span></dd>
          </div>
        </dl>
        <div className={styles.selectedActions}>
          {action.href && !action.disabled
            ? <Link prefetch={false} onClick={action.onOpen} href={action.href} target={action.external ? "_blank" : undefined} rel={action.external ? "noreferrer noopener" : undefined} className={styles.providerAction}>{action.label}{action.external ? <ArrowUpRight size={15} aria-hidden /> : <ArrowRight size={15} aria-hidden />}</Link>
            : <button type="button" disabled className={styles.providerAction}><LockKeyhole size={14} aria-hidden />{action.label}</button>}
        </div>
      </div>
      <div className={`${styles.selectedMeta} ${styles.providerTags}`}>
        {payment?.receipt && <QuoteTag tone="green" label={receiptTag(payment.receipt.label)}
          description={proofExplanation(payment.receipt.label, payment.receipt.detail || payment.receipt.label)} />}
        {assessment?.status === "documented"
          ? <QuoteTag label="Documented" description="Railor found published requirements for this profile. The provider still makes the final eligibility decision." />
          : <QuoteTag label="Check eligibility" description="Check that the provider accepts your country, account type and payment purpose before sending money." />}
        {hasKycContent(assessment) && <QuoteTag label="KYC" description="Know Your Customer (KYC) is the provider’s identity check. Open the KYC tab to review the requirements for this route." />}
        {row.taxIncluded === true && <QuoteTag label="Tax included" description="The published provider fee includes tax. Other taxes may still apply to your transaction." />}
        {bestPayout && <QuoteTag tone="accent" label="Best payout" description="This route has the highest payout among comparable results for the amount you entered." />}
        {compliance?.status === "compliant" && (
          <button type="button" aria-expanded={showCompliance} aria-controls={complianceId} onClick={() => setShowCompliance(value => !value)}>
            {/^FEMA compliant$/i.test(compliance.label) ? "FEMA" : compliance.label}<Info size={12} aria-hidden />
          </button>
        )}
        <button type="button" className={styles.report} aria-haspopup="dialog" onClick={() => onReport({ ...row, delivery: deliveryLabel ?? null })}><ReportFlag size={14} aria-hidden />Report discrepancy</button>
      </div>
      {compliance && <div id={complianceId} hidden={compliance.status === "compliant" && !showCompliance}>
        <ComplianceNotice badge={compliance} />
      </div>}
      {(row.publicOffer || (row.partial && !completeLive)) && <p className={styles.warning}><Info size={14} aria-hidden />{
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
                <span className={styles.detailTabIndicator} />
              )}
            </button>
          );
        })}
      </div>
      <div
        key={`${row.providerSlug}-${activeTab}`}
        id="provider-detail-content"
        role="tabpanel"
        aria-labelledby={`provider-tab-${DETAIL_TABS.indexOf(activeTab)}`}
        className={styles.detailContent}
      >
        {activeTab === "Overview" && (
          <>
            <CostBreakdown
              amount={amount}
              from={from}
              to={to}
              recipient={row.recipientAmount}
              rate={row.rate}
              midRate={reference?.rate ?? null}
              complete={cost.kind === "cost"}
              unquotedFxSpread={isUnquotedFxSpread(row)}
              partialReference={isPartialRef}
              journey={overviewJourney}
              onViewFees={() => {
                setTab("Fees & limits");
                document.getElementById("provider-tab-2")?.focus();
              }}
            />
            {offer ? (
              <div className={styles.offerBox}>
                <span><Gift size={14} aria-hidden />Offer{offer.newCustomersOnly ? " · new customers" : ""}{offerEnds(offer) ? ` · ${offerEnds(offer)}` : ""}</span>
                <strong>{offer.headline}</strong>
                <p>{offer.terms} The price above doesn’t include it.</p>
                <a href={offer.sourceUrl} target="_blank" rel="noreferrer noopener">Offer terms on the provider’s site<ArrowUpRight size={12} aria-hidden /></a>
              </div>
            ) : null}
            <Link href={"/app/developers/widget?" + new URLSearchParams({
              layout: "calculator", from, to, amount: String(amount), profile: profile === "personal" || !profile ? "personal" : "business",
            })} prefetch={false} className={styles.widgetLink}>
              <span>
                <strong>Add this calculator to your app</strong>
                <span>Let your users compare transfer fees, exchange rates and payouts with a Railor widget.</span>
                <span className={styles.widgetAction}>Customize widget <ArrowRight size={16} aria-hidden /></span>
              </span>
              <span className={styles.widgetPreview} aria-hidden="true">
                {[from, to].map(currency => {
                  const flag = currencyFlagCode(currency);
                  return <span key={currency}>
                    <i />
                    {flag && <Flag code={flag} size={16} round />}
                    {currency}
                  </span>;
                })}
                <ArrowDownUp size={22} />
                <b><CodeXml size={25} /></b>
              </span>
            </Link>
            {isPremium ? (
              <PricingMethodologyCard
                sourceLabel={sourceLabel}
                sourceTime={sourceTime}
                checked={checked}
                expiresAt={row.expiresAt}
                midMarketSource={midMarketSourceText}
                primarySourceUrl={row.source.url}
                primarySourceNote={row.source.label}
                sources={methodologySources}
                webEvidence={webEvidence}
              />
            ) : null}
          </>
        )}
        {activeTab === "KYC" && <KycGuide assessment={assessment} provider={providerName} />}
        {activeTab === "Fees & limits" && <FeesAndLimits row={row} assessment={assessment} method={fundingMethod(row)} from={from} to={to} amount={amount} reference={reference?.rate ?? null} provider={providerName} />}
        {activeTab === "History" && (
          <Suspense fallback={<p role="status">Loading price history…</p>}>
            <HistoryPanel from={from} to={to} amount={amount} profile={profile} providerSlug={row.providerSlug} providerName={providerName} />
          </Suspense>
        )}
      </div>
    </aside>
  );
}
