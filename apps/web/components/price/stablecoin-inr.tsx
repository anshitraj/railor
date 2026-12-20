"use client";

import Link from "next/link";
import { useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { ArrowUpRight, Check, CircleHelp, Landmark, LockKeyhole, Minus, Network as NetworkIcon, Receipt, TriangleAlert, X } from "lucide-react";
import type { SettleInrReference, StablecoinInrRouteEstimates } from "@railor/core";
import { ProviderLogo } from "../app/provider-logo";
import { CurrencyLogo } from "../marketing/currency-logo";
import { NetworkLogo } from "../marketing/network-logo";
import { depositSupport, exchangeBySlug, exchangesFor, rankIndiaExchanges, vdaTax, type DepositSupport, type ExchangeQuote, type LiveBid } from "../../lib/india-exchanges";
import { ALL_NETWORKS, NETWORKS, TOKENS, type ExchangeCashOutCurrency, type Network, type Stablecoin } from "../../lib/stablecoin-routes";
import type { CashOutResponse, CashOutSide } from "../../lib/stablecoin-cash-out";
import styles from "./stablecoin.module.css";

export type LockedExchange = Pick<ExchangeQuote, "slug" | "name" | "support" | "status">;
export type ExchangeResponse = { locked: true; exchanges: LockedExchange[] } | { locked: false; exchanges: ExchangeQuote[]; reference?: { rate: number; source: string; observedAt: string } | null; settle?: SettleInrReference };

const REFRESH_MS = 60_000;
const VISIBILITY_STALE_MS = 30_000;

export const inr = (value: number) => `₹${value.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

/** Live exchange quotes for the selection, re-checked every minute while the tab is visible. */
export function useExchangeQuotes(asset: Stablecoin, network: Network, amount: number, enabled: boolean) {
  return useStablecoinRequest<ExchangeResponse>(asset, network, amount, enabled, "INR");
}

export function useCashOutQuote(asset: Stablecoin, network: Network, amount: number, destination: ExchangeCashOutCurrency | null, enabled: boolean, side: CashOutSide = "sell") {
  return useStablecoinRequest<CashOutResponse>(asset, network, amount, enabled && destination !== null, destination ?? "INR", side);
}

/** Live public references for DashX, Xflow, XEROF and Disburz on INR routes (all profiles, no auth needed). */
export function useRouteReferences(asset: Stablecoin, network: Network, amount: number, enabled: boolean) {
  const key = `${asset}:${network}:${amount}`;
  const active = enabled && amount > 0 && amount <= 10_000_000;
  const [response, setResponse] = useState<{ key: string; data: StablecoinInrRouteEstimates | null; loading: boolean } | null>(null);
  const controller = useRef<AbortController | null>(null);

  useEffect(() => {
    if (!active) {
      setResponse(null);
      return;
    }
    setResponse({ key, data: null, loading: true });
    let lastLoadedAt = 0;
    const load = async () => {
      controller.current?.abort();
      const ctl = new AbortController();
      controller.current = ctl;
      lastLoadedAt = Date.now();
      try {
        const query = new URLSearchParams({ asset, network, amount: String(amount) });
        const res = await fetch(`/api/stablecoin/references?${query}`, { signal: ctl.signal, cache: "no-store", credentials: "same-origin" });
        const body = (await res.json().catch(() => null)) as StablecoinInrRouteEstimates | null;
        if (ctl.signal.aborted) return;
        if (!res.ok || !body || typeof body.generatedAt !== "string") {
          setResponse((prev) => (prev?.key === key && prev.data ? { ...prev, loading: false } : { key, data: null, loading: false }));
          return;
        }
        setResponse({ key, data: body, loading: false });
      } catch (cause) {
        if (!ctl.signal.aborted && (cause as Error).name !== "AbortError") {
          setResponse((prev) => (prev?.key === key && prev.data ? { ...prev, loading: false } : { key, data: null, loading: false }));
        }
      }
    };
    const start = window.setTimeout(() => void load(), 250);
    const timer = window.setInterval(() => { if (document.visibilityState === "visible") void load(); }, REFRESH_MS);
    const onVisible = () => {
      if (document.visibilityState === "visible" && Date.now() - lastLoadedAt >= VISIBILITY_STALE_MS) {
        void load();
      }
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      window.clearTimeout(start);
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisible);
      controller.current?.abort();
    };
  }, [asset, network, amount, active, key]);

  const current = active && response?.key === key ? response : null;
  return { data: current?.data ?? null, loading: active && (!current || current.loading) };
}

function useStablecoinRequest<T extends ExchangeResponse | CashOutResponse>(asset: Stablecoin, network: Network, amount: number, enabled: boolean, destination: "INR" | ExchangeCashOutCurrency, side: CashOutSide = "sell") {
  const key = `${asset}:${network}:${amount}:${destination}:${side}`;
  const active = enabled && amount > 0 && amount <= 10_000_000;
  const [response, setResponse] = useState<{ key: string; data: T | null; error: string; loading: boolean } | null>(null);
  const [attempt, setAttempt] = useState(0);
  const controller = useRef<AbortController | null>(null);

  useEffect(() => {
    if (!active) {
      setResponse(null);
      return;
    }
    setResponse({ key, data: null, error: "", loading: true });
    let timer: number | undefined;
    let lastLoadedAt = 0;
    const load = async (forceFresh = false) => {
      controller.current?.abort();
      const ctl = new AbortController();
      controller.current = ctl;
      lastLoadedAt = Date.now();
      setResponse((prev) => (prev?.key === key && prev.data ? prev : { key, data: null, error: "", loading: true }));
      try {
        const query = new URLSearchParams({ asset, network, amount: String(amount), dest: destination });
        if (side === "buy") query.set("side", "buy");
        if (forceFresh) query.set("fresh", "1");
        const res = await fetch(`/api/stablecoin?${query}`, { signal: ctl.signal, cache: "no-store", credentials: "same-origin" });
        const body = (await res.json().catch(() => ({}))) as (ExchangeResponse | CashOutResponse) & { error?: string };
        if (ctl.signal.aborted) return;
        if (!res.ok) throw new Error(body.error ?? "Exchange prices couldn’t load right now.");
        if (typeof body.locked !== "boolean" || (destination === "INR" && (!("exchanges" in body) || !Array.isArray(body.exchanges))) || (destination !== "INR" && !body.locked && !("quote" in body))) throw new Error("Exchange prices couldn’t load right now.");
        setResponse({ key, data: body as T, error: "", loading: false });
      } catch (cause) {
        if (!ctl.signal.aborted && (cause as Error).name !== "AbortError") {
          const message = (cause as Error).message || "Exchange prices couldn’t load right now.";
          setResponse((prev) => (prev?.key === key && prev.data ? { ...prev, loading: false } : { key, data: null, error: message, loading: false }));
        }
      }
    };
    const isRetry = attempt > 0;
    const start = window.setTimeout(() => void load(isRetry), isRetry ? 0 : 300);
    timer = window.setInterval(() => { if (document.visibilityState === "visible") void load(false); }, REFRESH_MS);
    const onVisible = () => {
      if (document.visibilityState === "visible" && Date.now() - lastLoadedAt >= VISIBILITY_STALE_MS) {
        void load(false);
      }
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      window.clearTimeout(start);
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisible);
      controller.current?.abort();
    };
  }, [asset, network, amount, active, key, destination, side, attempt]);

  const current = active && response?.key === key ? response : null;
  return { data: current?.data ?? null, error: current?.error ?? "", loading: active && (!current || current.loading), retry: active ? () => setAttempt(value => value + 1) : undefined };
}

function SupportPill({ support, asset, network, name }: { support: { status: DepositSupport; note: string }; asset: Stablecoin; network: Network; name: string }) {
  const label = NETWORKS[network].label;
  const text = support.status === "yes" ? `Takes ${asset} on ${label}` : support.status === "no" ? `${name} doesn’t take ${asset} on ${label}` : `${asset} on ${label} not confirmed`;
  const Icon = support.status === "yes" ? Check : support.status === "no" ? X : CircleHelp;
  return (
    <span className={styles.support} data-status={support.status} title={support.note}>
      <Icon size={12} aria-hidden />{text}
    </span>
  );
}

/** Sell on an Indian exchange: what reaches the bank after fees and TDS, then after income tax. */
export function IndiaExchangePanel({ asset, network, amount, issued, locked, signInHref, quotes }: { asset: Stablecoin; network: Network; amount: number; issued: boolean; locked: boolean; signInHref: string; quotes: ReturnType<typeof useExchangeQuotes> }) {
  const reduce = useReducedMotion();
  const { data, error, loading } = quotes;
  const [costText, setCostText] = useState("");
  const cost = costText.trim() === "" ? null : Number(costText);

  if (!issued) return null;
  const exchanges: Array<LockedExchange | ExchangeQuote> = data
    ? (data.locked ? data.exchanges : rankIndiaExchanges(data.exchanges, cost))
    : exchangesFor(asset).map((exchange) => ({ slug: exchange.slug, name: exchange.name, support: depositSupport(exchange, asset, network), status: "priced" as const }));
  const showLocked = locked || data?.locked === true;

  return (
    <section className={styles.exchanges} aria-labelledby="exchanges-title">
      <header className={styles.exchangesHead}>
        <div>
          <h3 id="exchanges-title">Sell on an Indian exchange</h3>
          <p>Live {asset}/INR order books. Shows trading fees, GST where charged separately, estimated TDS and bank withdrawal fees. Income tax is shown separately.</p>
        </div>
        {!showLocked ? (
          <label className={styles.cost}>
            <span>What it cost you (₹, total)</span>
            <input inputMode="decimal" placeholder="Optional" value={costText} onChange={(event) => setCostText(event.target.value.replace(/[^0-9.]/g, "").replace(/(\..*)\./g, "$1").slice(0, 14))} aria-describedby="cost-hint" />
            <small id="cost-hint">The price you paid, or its INR value when you received it. Leave empty to see the estimate at zero acquisition cost.</small>
          </label>
        ) : null}
      </header>
      {error ? <p className={styles.caution}><TriangleAlert size={13} aria-hidden />{error}</p> : null}
      <ul className={styles.list} data-loading={loading || undefined} aria-busy={loading}>
        <AnimatePresence initial={false}>
          {exchanges.map((quote, index) => (
            <motion.li key={quote.slug} layout={!reduce} initial={reduce ? false : { opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.28, ease: [0.23, 1, 0.32, 1], delay: index * 0.05 }}>
              <ExchangeCard quote={quote} asset={asset} network={network} amount={amount} cost={cost} locked={showLocked} loading={loading} best={!showLocked && !loading && index === 0 && quote.status === "priced" && "breakdown" in quote} signInHref={signInHref} />
            </motion.li>
          ))}
        </AnimatePresence>
      </ul>
    </section>
  );
}

/** The exchange's live bid behind the quote, with when it was observed and how far it sits from the mid-market rate. */
function LiveBidNote({ live, asset }: { live: LiveBid; asset: Stablecoin }) {
  const date = new Date(live.observedAt);
  const when = Number.isNaN(date.getTime()) ? "" : date.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", second: "2-digit" });
  const gap = live.gapPct === null ? null : `${live.gapPct > 0 ? "+" : live.gapPct < 0 ? "−" : ""}${Math.abs(live.gapPct).toFixed(2)}%`;
  return (
    <div className={styles.live}>
      <dl className={styles.liveFacts}>
        <div>
          <dt>Best bid</dt>
          <dd>₹{live.bid.toFixed(2)} per {asset}{when ? <small title={live.clock === "exchange" ? "Time from the exchange’s own timestamp" : "When Railor read it; this exchange sends no time"}> · {live.clock === "exchange" ? "as of" : "read at"} {when}</small> : null}</dd>
        </div>
        {gap && live.referenceRate ? (
          <div>
            <dt>Against Wise mid-market</dt>
            <dd>{gap}<small> of ₹{live.referenceRate.toLocaleString("en-US", { maximumFractionDigits: 4 })} per USD</small></dd>
          </div>
        ) : null}
      </dl>
      <p className={styles.liveNote}>Market reference, not a quote. {asset} isn’t 1 USD, so the gap is the market’s price for {asset}, not a fee.</p>
    </div>
  );
}

export function ExchangeCard({ quote, asset, network, amount, cost, locked, loading, best, signInHref }: { quote: LockedExchange | ExchangeQuote; asset: Stablecoin; network: Network; amount: number; cost: number | null; locked: boolean; loading: boolean; best: boolean; signInHref: string }) {
  const exchange = exchangeBySlug(quote.slug)!;
  const full = "checkedAt" in quote ? quote : null;
  const breakdown = full?.breakdown;
  const trade = full?.trade;
  const tax = breakdown ? vdaTax(breakdown, cost) : null;
  const marketReference = full?.status === "market_reference" ? full.fill : null;
  const rows: Array<[string, string, string?]> = breakdown && full?.fill ? [
    ["Sale value", inr(breakdown.gross), `${full.fill.filled.toLocaleString("en-US", { maximumFractionDigits: 6 })} ${asset} at ₹${full.fill.averagePrice.toFixed(2)} average`],
    [exchange.feeRate === null ? "Trading fee" : `Trading fee (${(exchange.feeRate * 100).toFixed(2)}%${exchange.gstIncluded ? ", GST included" : ""})`, `− ${inr(breakdown.tradingFee)}`],
    ...(exchange.gstIncluded ? [] : [["GST on the fee (18%)", `− ${inr(breakdown.gst)}`] as [string, string]]),
    ["Estimated TDS (1%)", `− ${inr(breakdown.tds)}`, "Assumes the exchange withholds 1%. You can claim verified withholding as a tax credit."],
    ["INR withdrawal", breakdown.withdrawalFee ? `− ${inr(breakdown.withdrawalFee)}` : "Free"],
  ] : [];

  return (
    <article className={styles.route} data-kind={best ? "best" : undefined}>
      <header>
        <ProviderLogo slug={exchange.slug} name={exchange.name} size={34} />
        <div><h3>{exchange.name}{best ? <span className={styles.bestTag}>Most after tax</span> : null}</h3><p>Sell {asset} for INR, withdraw to your bank</p></div>
        {breakdown && !locked ? <span className={styles.price}>₹{full!.fill!.averagePrice.toFixed(2)} / {asset}</span> : null}
      </header>
      <SupportPill support={quote.support} asset={asset} network={network} name={exchange.name} />
      {quote.support.status !== "yes" && quote.support.note ? <p className={styles.supportNote}>{quote.support.note}.</p> : null}

      {locked && !exchange.noLivePrice ? (
        <Link href={signInHref} className={styles.lockedQuote} aria-label={`Sign in to see what ${exchange.name} pays`}>
          <span className={styles.lockedRow}><span>{exchange.withdrawalFee === null ? "Gross sale estimate" : "In your bank"}</span><strong className={styles.blurred} aria-hidden>₹00,000.00</strong></span>
          {exchange.withdrawalFee !== null ? <span className={styles.lockedRow}><span>After income tax</span><strong className={styles.blurred} aria-hidden>₹00,000.00</strong></span> : null}
          <span className={styles.lockBadge}><LockKeyhole size={13} aria-hidden />{exchange.withdrawalFee === null ? "Sign in to see the market rate" : "Sign in to see the full price"}</span>
        </Link>
      ) : loading && !exchange.noLivePrice ? <p className={styles.quoteStatus}>Refreshing price…</p> : trade ? (
        <>
          <div className={styles.inBank}><span>Latest reported trade</span><strong>{inr(trade.price)} / {asset}</strong></div>
          <p className={styles.liveNote}>{trade.size.toLocaleString("en-IN", { maximumFractionDigits: 6 })} {asset} traded at {new Date(trade.observedAt).toLocaleString("en-IN")}. For a current sell price, open {exchange.name}.</p>
          <p className={styles.feeNote}>{exchange.feeNote} {exchange.withdrawalNote}</p>
        </>
      ) : exchange.noLivePrice ? (
        <>
          <p className={styles.caution}><TriangleAlert size={13} aria-hidden /><span>{exchange.noLivePrice}.</span></p>
          <p className={styles.feeNote}>{exchange.feeNote} {exchange.withdrawalNote}</p>
        </>
      ) : marketReference ? (
        <>
          <div className={styles.inBank}><span>{marketReference.short ? "Gross value of the available bids" : "Gross sale estimate"}</span><strong>{inr(marketReference.gross)}</strong></div>
          {marketReference.short ? <p className={styles.caution}>The visible book covers {marketReference.filled.toLocaleString("en-US", { maximumFractionDigits: 6 })} of your {amount.toLocaleString("en-US")} {asset}.</p> : null}
          {full?.live ? <LiveBidNote live={full.live} asset={asset} /> : null}
          <p className={styles.feeNote}>{exchange.feeNote} {exchange.withdrawalNote}</p>
        </>
      ) : quote.status !== "priced" || !breakdown || !tax ? (
        <p className={styles.caution}><TriangleAlert size={13} aria-hidden />{"reason" in quote && quote.reason ? quote.reason : "No price right now."}</p>
      ) : (
        <>
          <div className={styles.inBank}>
            <span><Landmark size={14} aria-hidden />In your bank</span>
            <strong>{inr(breakdown.inBank)}</strong>
          </div>
          {full!.live ? <LiveBidNote live={full!.live} asset={asset} /> : null}
          <dl className={styles.breakdown}>
            {rows.map(([label, value, hint]) => (
              <div key={label}><dt>{label}{hint ? <small>{hint}</small> : null}</dt><dd>{value}</dd></div>
            ))}
          </dl>
          <div className={styles.taxBox}>
            <p className={styles.taxTitle}><Receipt size={14} aria-hidden />Income tax on this sale</p>
            <dl className={styles.breakdown}>
              <div><dt>Gain{tax.worstCase ? <small>No cost entered, so the whole sale counts as gain</small> : <small>Sale value minus your cost. Fees can’t be deducted.</small>}</dt><dd>{inr(tax.gain)}</dd></div>
              <div><dt>30% of gain + cess<small>Section 194, table item 4. Cess is 4% of the tax; the estimate excludes any applicable surcharge.</small></dt><dd>{inr(tax.tax)}</dd></div>
              <div><dt>Less TDS already deducted</dt><dd>− {inr(breakdown.tds)}</dd></div>
              <div><dt>{tax.balance >= 0 ? "Still to pay when you file" : "TDS credit above this sale’s estimated tax"}</dt><dd>{inr(Math.abs(tax.balance))}</dd></div>
            </dl>
            <div className={styles.afterTax}><span>Estimated after-tax proceeds{tax.worstCase ? " · zero acquisition cost assumed" : ""}</span><strong>{inr(tax.afterTax)}</strong></div>
          </div>
          {full!.live?.depth === "top" ? <p className={styles.caution}><TriangleAlert size={13} aria-hidden />{exchange.name} publishes only its best bid, not its order book, so all {amount.toLocaleString("en-US")} {asset} is priced at that bid. A bigger sale can fill lower.</p> : null}
          {full!.fill!.short ? <p className={styles.caution}><TriangleAlert size={13} aria-hidden />The visible order book only holds {full!.fill!.filled.toLocaleString("en-US")} of your {amount.toLocaleString("en-US")} {asset}. A sale this big would fill lower, or in parts.</p> : null}
          {full!.belowMinimum ? <p className={styles.caution}><TriangleAlert size={13} aria-hidden />Below {exchange.name}’s ₹{exchange.withdrawalMin} minimum INR withdrawal.</p> : null}
          {full!.aboveMaximum ? <p className={styles.caution}><TriangleAlert size={13} aria-hidden />Above {exchange.name}’s ₹{exchange.withdrawalMax!.toLocaleString("en-IN")} limit per withdrawal, so it goes out in several.</p> : null}
          <p className={styles.feeNote}>{exchange.feeNote}{exchange.withdrawalNote ? ` ${exchange.withdrawalNote}` : ""}</p>
        </>
      )}
      <footer>
        <span>{full?.live ? `${full.live.depth === "top" ? "Best bid" : "Order book"} read live` : "Published fees"}</span>
        <span className={styles.links}>
          {trade ? <a href={trade.source.url} target="_blank" rel="noreferrer noopener">Recent trades <ArrowUpRight size={11} /></a> : null}
          <a href={exchange.feeSource} target="_blank" rel="noreferrer noopener">Fees <ArrowUpRight size={11} /></a>
          {exchange.withdrawalSource !== exchange.feeSource ? <a href={exchange.withdrawalSource} target="_blank" rel="noreferrer noopener">Withdrawals <ArrowUpRight size={11} /></a> : null}
          <a href={exchange.networks[asset].source} target="_blank" rel="noreferrer noopener">Networks <ArrowUpRight size={11} /></a>
          <a href={exchange.tradeUrl(asset)} target="_blank" rel="noreferrer noopener">Open {exchange.name} <ArrowUpRight size={11} /></a>
        </span>
      </footer>
    </article>
  );
}

const MODAL_EASE = [0.23, 1, 0.32, 1] as const;

function ChainMark({ network, size = 20 }: { network: Network; size?: number }) {
  if (network === "aptos") {
    return <img src="/brand/networks/aptos.svg" width={size} height={size} alt="" aria-hidden className={styles.matrixChainImg} />;
  }
  const slug = network === "bnb" ? "bnb-chain" : network;
  return <NetworkLogo slug={slug} size={size} />;
}

/** Button that opens a frosted-glass modal showing which networks each exchange takes for the token, with exchange & network logos. */
export function NetworkSupportTable({ asset, network }: { asset: Stablecoin; network: Network }) {
  const reduce = useReducedMotion();
  const [open, setOpen] = useState(false);
  const [mounted, setMounted] = useState(false);
  const closeRef = useRef<HTMLButtonElement>(null);
  const titleId = useId();
  const exchanges = exchangesFor(asset);
  const supportedCount = exchanges.filter((ex) => depositSupport(ex, asset, network).status === "yes").length;

  useEffect(() => setMounted(true), []);

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    document.addEventListener("keydown", onKey);
    const frame = requestAnimationFrame(() => closeRef.current?.focus());
    return () => {
      document.body.style.overflow = previousOverflow;
      document.removeEventListener("keydown", onKey);
      cancelAnimationFrame(frame);
    };
  }, [open]);

  return (
    <div className={styles.matrixBar}>
      <div className={styles.matrixBarInfo}>
        <span className={styles.matrixBarIcon} aria-hidden>
          <CurrencyLogo symbol={asset} size={24} />
        </span>
        <div>
          <strong>Which networks each exchange takes for {asset}</strong>
          <p>
            {supportedCount} of {exchanges.length} Indian exchanges list {NETWORKS[network].label} deposits for {asset}. Compare all networks before sending.
          </p>
        </div>
      </div>
      <button
        type="button"
        className={`${styles.matrixTrigger} press`}
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={() => setOpen(true)}
      >
        <NetworkIcon size={15} aria-hidden />
        <span>Check {asset} networks</span>
      </button>

      {mounted ? createPortal(
        <AnimatePresence>
          {open ? (
            <motion.div
              key="network-matrix-layer"
              className={styles.matrixLayer}
              initial={reduce ? false : { opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0, transition: { duration: 0.14 } }}
              transition={{ duration: 0.18 }}
            >
              <button
                type="button"
                className={styles.matrixBackdrop}
                aria-label="Close network support table"
                tabIndex={-1}
                onClick={() => setOpen(false)}
              />
              <motion.div
                role="dialog"
                aria-modal="true"
                aria-labelledby={titleId}
                className={styles.matrixDialog}
                initial={reduce ? false : { opacity: 0, y: 14, scale: 0.97 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: 8, scale: 0.98, transition: { duration: 0.12 } }}
                transition={{ duration: 0.22, ease: MODAL_EASE }}
              >
                <header className={styles.matrixDialogHead}>
                  <div className={styles.matrixDialogTitle}>
                    <CurrencyLogo symbol={asset} size={30} />
                    <div>
                      <h3 id={titleId}>Which networks each exchange takes for {asset}</h3>
                      <p>Published deposit networks. Highlighted row: <strong>{NETWORKS[network].label}</strong>.</p>
                    </div>
                  </div>
                  <button
                    ref={closeRef}
                    type="button"
                    className={styles.matrixClose}
                    aria-label="Close"
                    onClick={() => setOpen(false)}
                  >
                    <X size={17} aria-hidden />
                  </button>
                </header>

                <div className={styles.matrixTableWrap}>
                  <table className={styles.matrixTable}>
                    <thead>
                      <tr>
                        <th scope="col" className={styles.matrixCorner}>Network</th>
                        {exchanges.map((exchange) => (
                          <th key={exchange.slug} scope="col">
                            <div className={styles.matrixExHead}>
                              <ProviderLogo slug={exchange.slug} name={exchange.name} size={28} />
                              <span>{exchange.name}</span>
                            </div>
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {ALL_NETWORKS.map((value) => {
                        const issued = Boolean(TOKENS[asset].addresses[value]);
                        const isCurrent = value === network;
                        return (
                          <tr key={value} data-current={isCurrent || undefined} data-unissued={!issued || undefined}>
                            <th scope="row">
                              <div className={styles.matrixNetCell}>
                                <span className={styles.matrixChainWrap} aria-hidden>
                                  <ChainMark network={value} size={20} />
                                </span>
                                <span>{NETWORKS[value].label}</span>
                                {isCurrent ? <em className={styles.matrixSelectedPill}>Selected</em> : null}
                              </div>
                            </th>
                            {exchanges.map((exchange) => {
                              if (!issued) {
                                return (
                                  <td key={exchange.slug} title={`${TOKENS[asset].issuer} doesn’t issue ${asset} on ${NETWORKS[value].label}`}>
                                    <span className={styles.matrixCellBadge} data-status="unissued">
                                      <Minus size={14} aria-label="Not issued" />
                                    </span>
                                  </td>
                                );
                              }
                              const support = depositSupport(exchange, asset, value);
                              return (
                                <td key={exchange.slug} title={support.note}>
                                  <span className={styles.matrixCellBadge} data-status={support.status}>
                                    {support.status === "yes" ? (
                                      <Check size={14} aria-label="Takes it" />
                                    ) : support.status === "no" ? (
                                      <X size={14} aria-label="Doesn’t take it" />
                                    ) : (
                                      <CircleHelp size={14} aria-label="Not confirmed" />
                                    )}
                                  </span>
                                </td>
                              );
                            })}
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>

                <footer className={styles.matrixLegend}>
                  <span><i className={styles.matrixCellBadge} data-status="yes"><Check size={11} aria-hidden /></i>Listed by the exchange</span>
                  <span><i className={styles.matrixCellBadge} data-status="no"><X size={11} aria-hidden /></i>Not taken — sending there can lose funds</span>
                  <span><i className={styles.matrixCellBadge} data-status="unknown"><CircleHelp size={11} aria-hidden /></i>Not confirmed</span>
                  <span><i className={styles.matrixCellBadge} data-status="unissued"><Minus size={11} aria-hidden /></i>{TOKENS[asset].issuer} doesn’t issue {asset} there</span>
                </footer>
              </motion.div>
            </motion.div>
          ) : null}
        </AnimatePresence>,
        document.body,
      ) : null}
    </div>
  );
}

export function TaxTools() {
  const dialog = useRef<HTMLDialogElement>(null);
  const [status, setStatus] = useState<"idle" | "sending" | "sent" | "error" | "limited">("idle");

  return (
    <section className={styles.taxTools}>
      <h3>Need help with your tax?</h3>
      <button type="button" onClick={() => {
        if (status === "sent") setStatus("idle");
        dialog.current?.showModal();
      }}>Contact us <ArrowUpRight size={16} /></button>
      <dialog ref={dialog} className={styles.taxDialog} aria-label="Contact Railor about crypto tax">
        <header>
          <strong>Contact us</strong>
          <button type="button" aria-label="Close" onClick={() => dialog.current?.close()}><X size={20} /></button>
        </header>
        {status === "sent" ? <p role="status">Thanks. Your message was sent to Railor.</p> :
          <form onSubmit={async e => {
            e.preventDefault();
            if (status === "sending") return;
            const form = e.currentTarget;
            setStatus("sending");
            try {
              const res = await fetch("/api/crypto-tax/contact", {
                method: "POST", headers: { "Content-Type": "application/json" },
                body: JSON.stringify(Object.fromEntries(new FormData(form))),
              });
              if (res.ok && (await res.json()).sent === true) setStatus("sent");
              else setStatus(res.status === 429 ? "limited" : "error");
            } catch { setStatus("error"); }
          }}>
            <label>Your email<input type="email" autoComplete="email" name="email" required maxLength={254} placeholder="you@example.com" /></label>
            <label>How can we help?<textarea rows={5} required name="message" maxLength={2500} placeholder="Ask a question about your crypto tax" /></label>
            <small>Leave out tax IDs, financial records and wallet credentials.</small>
            {status === "error" && <p role="alert">Couldn’t send your message. Try again or email anshitraj@railor.xyz.</p>}
            {status === "limited" && <p role="alert">Too many messages. Try again later.</p>}
            <button type="submit" disabled={status === "sending"}>{status === "sending" ? "Sending…" : "Send message"}</button>
          </form>}
      </dialog>
    </section>
  );
}
