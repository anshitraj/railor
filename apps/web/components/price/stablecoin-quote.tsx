"use client";

import { useEffect, useMemo, useState } from "react";
import { AnimatePresence, useReducedMotion } from "motion/react";
import Link from "next/link";
import { ArrowDown, ArrowRight, ArrowUpRight, Building2, Check, Clock3, Copy, Info, Landmark, Laptop, ShieldCheck, Tag, TriangleAlert, UserRound, Wallet } from "lucide-react";
import type { SettleInrReference, StablecoinInrRouteEstimates } from "@railor/core";
import { complianceFor } from "@railor/core/compliance";
import { useProviderAlerts } from "../../lib/provider-alerts-client";
import { BpsBadge } from "../app/bps-badge";
import { ComplianceBadge } from "../app/compliance-badge";
import { CurrencyLogo } from "../marketing/currency-logo";
import { ProviderLogo } from "../app/provider-logo";
import { feeLevel, feePercent, type FeeLevelName } from "../../lib/fee-level";
import { formatCurrencyMoney } from "../../lib/format-provider-facts";
import { approxDelivery, priceFreshness, shortApproxDelivery } from "../../lib/price-display";
import { toast } from "../toast";
import { ALL_NETWORKS, NETWORKS, SETTLE_MODELED_FEE, STABLECOIN_CHECKED, TOKENS, isCashOutCurrency, isCashPickupCurrency, isExchangeCashOutCurrency, notIssuedReason, stablecoinRoutes, swapOption, type Destination, type ExchangeCashOutCurrency, type Network, type RouteCard, type Stablecoin, type StablecoinProfile } from "../../lib/stablecoin-routes";
import { ExchangeCard, NetworkSupportTable, TaxTools, inr, useCashOutQuote, useExchangeQuotes, useRouteReferences, type LockedExchange } from "./stablecoin-inr";
import { GST_RATE, depositSupport, exchangeBySlug, exchangePublishedFeeSummary, exchangesFor, isBankPayoutEstimate, rankIndiaExchanges, vdaTax, type ExchangeQuote, type IndiaExchange } from "../../lib/india-exchanges";
import { CASH_OUT_RAILS, GLOBAL_CASHOUT_VENUES, KRAKEN_CANADA, KRAKEN_EEA, KRAKEN_FEES, KRAKEN_NETWORKS, KRAKEN_WITHDRAWALS, cashOutVenuesFor, fiat, venueDepositRestriction, venueSupportsProfile, type CashOutSide, type CashOutVenueQuote } from "../../lib/stablecoin-cash-out";
import { QuoteAmount } from "./animated-amount";
import { StablecoinKyc } from "./stablecoin-kyc";
import { StablecoinPicker } from "./stablecoin-picker";
import { RateHistoryChart } from "./rate-history-chart";
import { RailorLoadingScreen } from "../railor-loading-screen";
import comparisonStyles from "../app/price-check.module.css";
import priceStyles from "./price.module.css";
import styles from "./stablecoin.module.css";

const PRICE_CTA = `${priceStyles.compare} ${styles.cardCta} press`;
const CHECKED = new Date(`${STABLECOIN_CHECKED}T00:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });

function short(address: string) {
  return address.length > 14 ? `${address.slice(0, 6)}…${address.slice(-4)}` : address;
}

async function copy(text: string, label: string) {
  try {
    await navigator.clipboard.writeText(text);
    toast.success(`${label} copied`);
  } catch {
    toast.error("Copy isn’t available here", "Select the address and copy it instead.");
  }
}

interface RouteLiveView {
  amountInr?: number;
  statusText?: string;
  basis?: string;
  rate?: string;
  subNote?: string;
  source?: string;
  observedAt?: string;
  hint?: string;
  chipLabel?: string;
}

function resolveRouteLive(
  route: RouteCard,
  asset: Stablecoin,
  network: Network,
  amount: number,
  settle: SettleInrReference | undefined,
  settleEstimate: number | undefined,
  refs: StablecoinInrRouteEstimates | null,
): RouteLiveView | null {
  if (route.id === "settle-inr" && settle && settleEstimate !== undefined) {
    const feeInr = Math.round(amount * settle.rate * SETTLE_MODELED_FEE * 100) / 100;
    return {
      amountInr: settleEstimate,
      basis: "Calculator estimate",
      rate: amount > 0 ? inr(settleEstimate / amount) : undefined,
      source: "SETTLE calculator ref",
      observedAt: settle.observedAt,
      hint: "SETTLE’s USD/INR reference · before 1% TDS, 31.2% VDA tax & wallet gas",
      chipLabel: amount > 0 ? `${inr(feeInr)} fee (0.5%)` : "0.5% fee",
    };
  }
  if (route.id === "dashx-stablecoins" && refs?.dashx) {
    const d = refs.dashx;
    const totalFeeUsd = Math.round((d.settlementFeeUsd + d.firaFeeUsd) * 100) / 100;
    const grossUsd = amount * d.stableUsdBid;
    const feeChip = grossUsd > 0
      ? `${formatCurrencyMoney(totalFeeUsd, "USD")} fee (${feePercent(totalFeeUsd / grossUsd)})`
      : "0.35% + $3 FIRA";
    if (d.belowMinimum) {
      return {
        statusText: "Below USD 3 FIRA fee",
        source: "Published fee · live ref",
        observedAt: d.observedAt,
        hint: "Amount is smaller than DashX’s USD 3 stablecoin eFIRA fee.",
        chipLabel: "$3 min FIRA fee",
      };
    }
    const unsupported = route.networkSupported === false;
    return {
      amountInr: d.estimatedInr,
      basis: unsupported ? "Est. on supported chain" : "Published-fee estimate",
      rate: d.effectiveRate ? inr(d.effectiveRate) : undefined,
      subNote: unsupported
        ? `Unsupported on ${NETWORKS[network].label}`
        : `+ ${formatCurrencyMoney(d.firaFeeUsd, "USD", { trimZeroCents: true })} FIRA (${inr(d.firaFeeInr)}) · 0% FX spread`,
      source: "Published fee · live ref",
      observedAt: d.observedAt,
      hint: unsupported
        ? `Indicative on Polygon, Base, Arbitrum or Solana · 0.35% + USD 3 FIRA · do not send on ${NETWORKS[network].label}`
        : `DashX 0.35% + USD 3 FIRA at live ref · before stablecoin spread, wallet gas & income tax`,
      chipLabel: feeChip,
    };
  }
  if (route.id === "xflow-stablecoins" && refs?.xflow) {
    const x = refs.xflow;
    return {
      amountInr: x.grossInrBeforeFee,
      basis: "Before partner fee",
      rate: x.effectiveGrossRate ? inr(x.effectiveGrossRate) : undefined,
      subNote: x.isXflowOwnRate
        ? `Xflow JPMC RFQ ₹${x.usdInrRate.toFixed(2)}/USD · e-FIRA included`
        : `Ref ₹${x.usdInrRate.toFixed(2)}/USD · AD-I bank · e-FIRA`,
      source: x.isXflowOwnRate ? "Xflow live JPMC RFQ" : "Mid-market reference",
      observedAt: x.observedAt,
      hint: x.isXflowOwnRate
        ? "Xflow’s live JPMC RFQ USD/INR · stablecoin partner fee not yet deducted"
        : "Mid-market USD/INR reference · Xflow stablecoin partner fee not yet deducted",
    };
  }
  if (route.id === "xerof-payouts" && refs?.xerof) {
    const x = refs.xerof;
    return {
      amountInr: x.estimatedInr,
      basis: "Est. before INR corridor leg",
      rate: x.effectiveRate ? inr(x.effectiveRate) : undefined,
      subNote: `3rd-party est. ${inr(x.estimatedInrThirdParty)} (+0.25%) · ERC-20 only`,
      source: "XEROF live Tier-1 bid",
      observedAt: x.observedAt,
      hint: `XEROF live ${asset}/USD bid minus 1.00% fee · INR corridor pricing quoted per payment`,
      chipLabel: `${formatCurrencyMoney(x.brokerageFeeUsd, "USD")} fee (${feePercent(x.grossUsd > 0 ? x.brokerageFeeUsd / x.grossUsd : 0.01)})`,
    };
  }
  if (route.id === "disburz-inr" && refs?.disburz) {
    const d = refs.disburz;
    if (d.belowMinimum) {
      return {
        statusText: `Min ${d.minUsdt} USDT`,
        source: "Disburz live calculator",
        observedAt: d.observedAt,
        hint: `Below Disburz’s ${d.minUsdt} USDT minimum sale.`,
        chipLabel: `${route.feeSummary ?? route.price} fee`,
      };
    }
    if (d.aboveMaximum && d.maxUsdt) {
      return {
        statusText: `Max ${d.maxUsdt.toLocaleString("en-US")} USDT`,
        source: "Disburz live calculator",
        observedAt: d.observedAt,
        hint: `Above Disburz’s ${d.maxUsdt.toLocaleString("en-US")} USDT single-sale limit.`,
        chipLabel: `${route.feeSummary ?? route.price} fee`,
      };
    }
    return {
      amountInr: d.estimatedInr,
      basis: "Calculator estimate",
      rate: d.effectiveRate ? inr(d.effectiveRate) : undefined,
      subNote: `₹${d.rate.toFixed(2)}/USDT · −${d.networkDeductionUsdt} USDT & ₹${d.feeFixedInr}`,
      source: "Disburz live calculator",
      observedAt: d.observedAt,
      hint: `Disburz (${d.providerName}) live rate minus ${d.networkDeductionUsdt} USDT & ₹${d.feeFixedInr} · before 1% TDS & 31.2% VDA tax`,
      chipLabel: `${route.feeSummary ?? route.price} fee`,
    };
  }
  return null;
}

function supportedNetworksForEntry(
  entry: { slug: string; quote?: unknown; venue?: CashOutVenueQuote; route?: RouteCard; dex: boolean },
  asset: Stablecoin,
  amount: number,
): readonly Network[] {
  if (entry.route) return entry.route.supportedNetworks ?? [];
  if (entry.quote) return exchangeBySlug(entry.slug)?.networks[asset].listed ?? [];
  if (entry.venue) return GLOBAL_CASHOUT_VENUES.find((v) => v.slug === entry.slug)?.networks[asset] ?? [];
  if (entry.dex) return ALL_NETWORKS.filter((chain) => swapOption(asset, chain, amount).kind === entry.slug);
  return [];
}

function resolveRouteFeeChip(
  route: RouteCard,
  asset: Stablecoin,
  amount: number,
  routeLive: RouteLiveView | null,
  level: FeeLevelName | null,
): { label: string; level: FeeLevelName; title: string } {
  const chipLevel = level ?? "low";
  if (routeLive?.chipLabel) {
    return { label: routeLive.chipLabel, level: chipLevel, title: route.priceNote };
  }
  if (route.id === "dashx-stablecoins") {
    if (amount > 0 && amount < 3) {
      return { label: "$3 min FIRA fee", level: "moderate", title: route.priceNote };
    }
    const total = Math.round((amount * 0.0035 + 3) * 100) / 100;
    return {
      label: amount > 0 ? `${formatCurrencyMoney(total, "USD")} fee (${feePercent(total / amount)})` : "0.35% + $3 FIRA",
      level: chipLevel,
      title: route.priceNote,
    };
  }
  if (route.id === "xerof-payouts") {
    const feeUsd = Math.round(amount * 0.01 * 100) / 100;
    return {
      label: amount > 0 ? `${formatCurrencyMoney(feeUsd, "USD")} fee (1%)` : "1.00% fee",
      level: chipLevel,
      title: route.priceNote,
    };
  }
  if (route.id === "settle-inr") {
    const feeTokens = Math.round(amount * SETTLE_MODELED_FEE * 100) / 100;
    const tokenText = feeTokens.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    return {
      label: amount > 0 ? `${tokenText} ${asset} fee (0.5%)` : "0.50% fee",
      level: chipLevel,
      title: route.priceNote,
    };
  }
  if (route.id === "tether-redemption") {
    const label = amount < 100_000
      ? "$1,000 min fee (0.1%)"
      : `${formatCurrencyMoney(Math.max(1000, Math.round(amount * 0.001 * 100) / 100), "USD", { trimZeroCents: true })} fee (0.1%)`;
    return { label, level: chipLevel, title: route.priceNote };
  }
  if (route.id === "circle-mint") {
    return { label: "$0.00 fee (0%)", level: "low", title: route.priceNote };
  }
  if (route.id === "disburz-inr") {
    return { label: "₹50 + 3 USDT fee", level: "moderate", title: route.priceNote };
  }
  if (route.id === "xflow-stablecoins") {
    return { label: "Partner-quoted fee", level: "moderate", title: route.priceNote };
  }
  if (route.id === "moneygram-ramps") {
    return { label: "Wallet-quoted fee", level: "moderate", title: route.priceNote };
  }
  return { label: route.feeSummary ?? route.price, level: chipLevel, title: route.priceNote };
}

export interface ExchangeFeeDisplay {
  bps: number;
  level: FeeLevelName;
  chipLabel: string;
  detail: string;
  title: string;
}

export function resolveExchangeFeeDisplay(
  exchange: IndiaExchange,
  asset: Stablecoin,
  amount: number,
  full?: ExchangeQuote,
): ExchangeFeeDisplay | null {
  if (full?.status === "priced" && full.breakdown) {
    const charges = Math.round((full.breakdown.tradingFee + full.breakdown.gst + full.breakdown.withdrawalFee) * 100) / 100;
    const level = feeLevel(charges, "INR", "INR", full.breakdown.gross);
    if (level) {
      const tdsNote = charges > 0 ? `Fees ${inr(charges)} + ${inr(full.breakdown.tds)} TDS` : `${inr(full.breakdown.tds)} TDS`;
      const payoutSuffix = full.breakdown.withdrawalFee > 0 ? ` + ₹${full.breakdown.withdrawalFee} payout` : "";
      return {
        bps: level.bps,
        level: level.level,
        chipLabel: `${inr(charges)} fee (${feePercent(level.share)})`,
        detail: `${level.label}: ${feePercent(level.share)} of the sale (${inr(charges)} incl. GST${payoutSuffix}).`,
        title: tdsNote,
      };
    }
  }

  const grossInr = full?.fill?.gross ?? (full?.trade && amount > 0 ? Math.round(amount * full.trade.price * 100) / 100 : null);
  if (grossInr && grossInr > 0) {
    if (exchange.feeRate !== null) {
      const trading = grossInr * exchange.feeRate;
      const gst = exchange.gstIncluded ? 0 : trading * GST_RATE;
      const wFee = exchange.withdrawalFee ?? 0;
      const totalInr = Math.round((trading + gst + wFee) * 100) / 100;
      const share = totalInr / grossInr;
      const bps = Math.round(share * 10_000);
      const gstSuffix = exchange.gstIncluded ? "" : " + 18% GST";
      const payoutSuffix = wFee > 0 ? ` + ₹${wFee} payout` : "";
      return {
        bps,
        level: bps <= 100 ? "low" : bps <= 300 ? "moderate" : "high",
        chipLabel: `${inr(totalInr)} fee (${feePercent(share)})`,
        detail: `${exchange.feeLabel}${gstSuffix}${payoutSuffix} (${feePercent(share)} of sale).`,
        title: exchange.feeNote,
      };
    }
    const reportedBps = exchange.reportedFeeBps?.[asset];
    if (reportedBps !== undefined) {
      const share = reportedBps / 10_000;
      const estInr = Math.round(grossInr * share * 100) / 100;
      return {
        bps: reportedBps,
        level: reportedBps <= 100 ? "low" : reportedBps <= 300 ? "moderate" : "high",
        chipLabel: `${inr(estInr)} fee (${feePercent(share)})`,
        detail: `${exchange.feeLabel} (${feePercent(share)} estimated before INR withdrawal fee).`,
        title: exchange.feeNote,
      };
    }
  }

  const effectiveRate = exchange.feeRate !== null
    ? (exchange.gstIncluded ? exchange.feeRate : exchange.feeRate * (1 + GST_RATE))
    : exchange.reportedFeeBps?.[asset] !== undefined
      ? exchange.reportedFeeBps[asset]! / 10_000
      : null;
  if (effectiveRate === null) return null;

  const bps = Math.round(effectiveRate * 10_000);
  const tokenFee = Math.round(amount * effectiveRate * 100) / 100;
  const tokenText = `${tokenFee.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ${asset}`;
  const wFee = exchange.withdrawalFee ?? 0;
  const chipLabel = amount > 0
    ? (wFee > 0 ? `${tokenText} + ₹${wFee} fee (${feePercent(effectiveRate)})` : `${tokenText} fee (${feePercent(effectiveRate)})`)
    : exchangePublishedFeeSummary(exchange, asset);
  const gstSuffix = exchange.feeRate !== null && !exchange.gstIncluded ? " + 18% GST" : "";
  const payoutSuffix = wFee > 0 ? ` + ₹${wFee} payout` : "";
  return {
    bps,
    level: bps <= 100 ? "low" : bps <= 300 ? "moderate" : "high",
    chipLabel,
    detail: `${exchange.feeLabel}${gstSuffix}${payoutSuffix} (${feePercent(effectiveRate)}).`,
    title: exchange.feeNote,
  };
}

const PROFILE_OPTIONS = [
  { value: "personal", label: "Personal", icon: UserRound },
  { value: "freelancer", label: "Freelancer", icon: Laptop },
  { value: "business", label: "Business", icon: Building2 },
] as const;

export function StablecoinQuote({ initial, locked = false }: { initial: { asset: Stablecoin; network: Network | null; destination: Destination; amount: number; profile?: StablecoinProfile }; locked?: boolean }) {
  const reduce = useReducedMotion();
  const liveAlerts = useProviderAlerts();
  const [profile, setProfile] = useState<StablecoinProfile>(initial.profile ?? "personal");
  const [asset, setAsset] = useState<Stablecoin>(initial.asset);
  const [network, setNetwork] = useState<Network>(initial.network ?? "ethereum");
  const issued = Boolean(TOKENS[asset].addresses[network]);
  const [destination, setDestination] = useState<Destination>(initial.destination);
  const [side, setSide] = useState<CashOutSide>("sell");
  const [amountText, setAmountText] = useState(String(initial.amount));
  const amount = Number(amountText) || 0;
  const cashPickup = isCashPickupCurrency(destination);
  const cashCurrency: ExchangeCashOutCurrency | null = isExchangeCashOutCurrency(destination) ? destination : null;
  const activeSide: CashOutSide = cashCurrency ? side : "sell";
  const venueSpecs = useMemo(() => (cashCurrency && issued ? cashOutVenuesFor(cashCurrency, profile) : []), [cashCurrency, issued, profile]);
  const anyVenueUnrestricted = venueSpecs.some((spec) => !venueDepositRestriction(spec, asset, network, cashCurrency!));
  const cash = useCashOutQuote(asset, network, amount, cashCurrency, issued && !locked && anyVenueUnrestricted, activeSide);
  const liveVenues: CashOutVenueQuote[] = useMemo(() => {
    if (!cashCurrency || !issued) return [];
    if (!locked && cash.data?.locked === false && cash.data.venues?.length) {
      return cash.data.venues.filter((v) => venueSupportsProfile(v.slug, profile));
    }
    return venueSpecs.map((spec) => {
      const rail = spec.rails[cashCurrency]!;
      const restriction = venueDepositRestriction(spec, asset, network, cashCurrency);
      return {
        slug: spec.slug,
        name: spec.name,
        method: rail.method,
        availability: rail.availability,
        timing: rail.timing,
        minimum: rail.minimum,
        takerRate: spec.takerRate,
        depthKind: spec.depthKind,
        feesUrl: spec.feesUrl,
        tradeUrl: spec.tradeUrl(asset, cashCurrency),
        quote: !locked && cash.data?.locked === false && spec.slug === "kraken" ? cash.data.quote : null,
        ...(restriction ? { reason: restriction } : !locked && cash.error ? { reason: cash.error } : {}),
      };
    });
  }, [cashCurrency, issued, locked, cash.data, cash.error, venueSpecs, asset, network, profile]);
  const bestCashVenue = !locked ? liveVenues.find((v) => v.quote !== null) : undefined;
  const pickupHint = cashPickup && !liveVenues.length && profile === "personal" && (asset !== "USDC" || network !== "solana") ? "Choose USDC on Solana to see the MoneyGram cash pickup route." : null;
  const showInrExchanges = destination === "INR" && issued && profile !== "business";
  const quotes = useExchangeQuotes(asset, network, amount, showInrExchanges);
  const routeRefs = useRouteReferences(asset, network, amount, destination === "INR" && issued);
  const [picked, setPicked] = useState<{ context: string; id: string } | null>(null);
  const [tab, setTab] = useState<"prices" | "history">("prices");
  const [costText, setCostText] = useState("");
  const cost = costText.trim() === "" ? null : Number(costText);
  const rankedExchanges = useMemo<Array<LockedExchange | ExchangeQuote>>(() => {
    if (!showInrExchanges) return [];
    if (!quotes.data) {
      return exchangesFor(asset).map((exchange) => ({ slug: exchange.slug, name: exchange.name, support: depositSupport(exchange, asset, network), status: "unavailable" as const }));
    }
    if (quotes.data.locked || locked) return quotes.data.exchanges;
    return rankIndiaExchanges(quotes.data.exchanges, cost);
  }, [showInrExchanges, quotes.data, locked, cost, asset, network]);
  const recommended = showInrExchanges && quotes.data && !quotes.data.locked && !locked
    ? rankedExchanges.find((q): q is ExchangeQuote => "checkedAt" in q && isBankPayoutEstimate(q))
    : undefined;
  const hasPricedInrExchange = showInrExchanges && !locked && quotes.data?.locked === false
    && rankedExchanges.some((q) => "breakdown" in q && Boolean(q.breakdown));
  const context = `${profile}:${asset}:${network}:${destination}:${activeSide}`;
  const showLocked = (showInrExchanges && (locked || quotes.data?.locked === true)) || (cashCurrency !== null && issued && anyVenueUnrestricted && (locked || cash.data?.locked === true));
  const pending = destination === "INR" ? ((showInrExchanges && quotes.loading) || (!showInrExchanges && routeRefs.loading)) : cash.loading;
  const routes = useMemo(() => (issued ? stablecoinRoutes(asset, network, destination, amount, profile) : []), [issued, asset, network, destination, amount, profile]);
  const swap = useMemo(() => (destination === "EURC" && issued ? swapOption(asset, network, amount) : null), [issued, asset, network, destination, amount]);
  type LiveDexQuote = { dex: "Jupiter" | "KyberSwap"; outAmount: number; effectiveRate: number; priceImpactPct: number | null; gasUsd?: number | null; routeLabels: string[]; observedAt: string };
  const [dexQuote, setDexQuote] = useState<LiveDexQuote | null>(null);
  const supportsLiveDex = network === "solana" || network === "ethereum" || network === "base" || network === "avalanche";
  useEffect(() => {
    if (destination !== "EURC" || !supportsLiveDex || !issued || !(amount > 0)) {
      setDexQuote(null);
      return;
    }
    const ctl = new AbortController();
    const timer = window.setTimeout(async () => {
      try {
        const res = await fetch(`/api/stablecoin/swap?${new URLSearchParams({ asset, network, dest: "EURC", amount: String(amount) })}`, { signal: ctl.signal, cache: "no-store" });
        if (!res.ok) return;
        const body = await res.json() as { quote?: LiveDexQuote | null };
        if (!ctl.signal.aborted) setDexQuote(body.quote ?? null);
      } catch { /* keep static DEX link fallback */ }
    }, 250);
    return () => { window.clearTimeout(timer); ctl.abort(); };
  }, [destination, network, supportsLiveDex, issued, asset, amount]);
  const query = new URLSearchParams({ mode: "stablecoin", profile, asset, network, dest: destination, amount: String(amount || 1000) });
  const signInHref = `/login?intent=start&next=${encodeURIComponent(`/app/prices?${query}`)}`;
  const exchanges = rankedExchanges.filter((quote) => {
    if (exchangeBySlug(quote.slug)?.noLivePrice) return false;
    if (!pending && !showLocked && "status" in quote && quote.status === "unavailable") return false;
    return true;
  });
  const toRouteEntry = (route: RouteCard) => ({ id: route.id, slug: route.slug, name: route.provider, hint: route.title, quote: undefined as LockedExchange | ExchangeQuote | undefined, venue: undefined as CashOutVenueQuote | undefined, route, dex: false });
  const toExchangeEntry = (quote: LockedExchange | ExchangeQuote) => ({ id: quote.slug, slug: quote.slug, name: quote.name, hint: `${asset} on ${NETWORKS[network].label} → INR`, quote, venue: undefined as CashOutVenueQuote | undefined, route: undefined as RouteCard | undefined, dex: false });
  const exportRoutes = destination === "INR" && profile === "freelancer" ? routes.filter((route) => route.exportCompliant) : [];
  const remainingRoutes = destination === "INR" && profile === "freelancer" ? routes.filter((route) => !route.exportCompliant) : routes;
  const entries = [
    ...liveVenues.map((venue) => ({ id: venue.slug, slug: venue.slug, name: venue.name, hint: venue.method, quote: undefined as LockedExchange | ExchangeQuote | undefined, venue, route: undefined as RouteCard | undefined, dex: false })),
    ...exportRoutes.map(toRouteEntry),
    ...exchanges.map(toExchangeEntry),
    ...(swap && swap.kind !== "none" ? [{ id: swap.kind, slug: swap.kind, name: swap.name, hint: `${asset} → EURC on ${NETWORKS[network].label}`, quote: undefined as LockedExchange | ExchangeQuote | undefined, venue: undefined as CashOutVenueQuote | undefined, route: undefined as RouteCard | undefined, dex: false, dexOption: true }] : []).map(({ dexOption: _d, ...rest }) => ({ ...rest, dex: true })),
    ...remainingRoutes.map(toRouteEntry),
  ];
  const count = entries.length;
  const defaultExportId = destination === "INR" && profile !== "personal"
    ? routes.find((r) => r.exportCompliant && r.networkSupported !== false)?.id ?? routes.find((r) => r.exportCompliant)?.id
    : undefined;
  const defaultId = defaultExportId ?? recommended?.slug ?? bestCashVenue?.slug;
  const selected = entries.find((entry) => entry.id === (picked?.context === context ? picked.id : defaultId)) ?? entries[0];
  const formatTokens = (n: number) => `${n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 4 })} ${asset}`;
  const selectedVenue = selected?.venue;
  const cashOutLabel = cashCurrency && selectedVenue?.quote ? (activeSide === "buy" ? formatTokens(selectedVenue.quote.payout) : fiat(selectedVenue.quote.payout, cashCurrency)) : null;
  const dexLabel = destination === "EURC" && dexQuote ? `${dexQuote.outAmount.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} EURC` : null;
  const selectedQuote = selected?.quote && "checkedAt" in selected.quote ? selected.quote : undefined;
  const pricedSelection = !showLocked && selectedQuote && isBankPayoutEstimate(selectedQuote) ? selectedQuote : undefined;
  const settle = !showLocked && quotes.data?.locked === false && asset === "USDT" ? quotes.data.settle : undefined;
  const settleEstimate = settle ? amount * settle.rate * (1 - SETTLE_MODELED_FEE) : undefined;
  const selectedRouteLive = selected?.route && destination === "INR"
    ? resolveRouteLive(selected.route, asset, network, amount, settle, settleEstimate, routeRefs.data)
    : null;
  const selectedEstimate = selectedRouteLive?.amountInr;
  const selectedTrade = !showLocked ? selectedQuote?.trade : undefined;
  const selectedGross = !showLocked && selectedQuote?.status === "market_reference" && !selectedQuote.fill?.short ? selectedQuote.fill?.gross : undefined;
  const receiveAmount = pricedSelection?.breakdown?.inBank ?? selectedEstimate ?? selectedGross ?? selectedTrade?.price;
  const selectedAfterTax = pricedSelection?.breakdown ? vdaTax(pricedSelection.breakdown, cost) : null;
  const routeHeadline = !selected?.quote && selectedEstimate === undefined && selected?.route && destination === "INR"
    ? (selectedRouteLive?.statusText ?? (routeRefs.loading && ["dashx-stablecoins", "xflow-stablecoins", "xerof-payouts", "disburz-inr"].includes(selected.route.id) ? "Checking estimate…" : selected.route.price))
    : null;
  const selectionLocked = showLocked && (Boolean(selected?.quote) || (cashCurrency !== null && anyVenueUnrestricted));
  const receiveLabel = selectedTrade ? "Last trade per token" : selectedRouteLive?.basis ? selectedRouteLive.basis : selectedGross !== undefined ? "Gross sale estimate" : routeHeadline ? "Published fee" : "You receive";
  const selectedExchange = selected?.quote ? exchangeBySlug(selected.slug) : undefined;
  const profileLabel = PROFILE_OPTIONS.find((option) => option.value === profile)?.label ?? "Personal";
  const profileNotice = destination === "INR" && profile === "freelancer"
    ? "Export rails (DashX, Xflow, XEROF) settle via AD Category I banks with e-FIRA. Retail exchanges below don’t issue e-FIRA and deduct 1% VDA TDS."
    : destination === "INR" && profile === "business"
      ? "Showing business export rails (AD Category I bank + e-FIRA) and institutional settlement routes."
      : null;
  const emptyReason = swap?.kind === "none"
    ? swap.reason
    : !issued
      ? notIssuedReason(asset, network)
      : destination === "KRW" && profile === "business"
        ? "Korean KRW exchanges (Upbit, Bithumb, Coinone) restrict real-name accounts to individual residents. Switch to Personal to view retail KRW order books."
        : cashPickup && profile !== "personal"
          ? `No business/freelancer exchange or cash-pickup route is configured for ${destination} on ${NETWORKS[network].label}. Switch to Personal or another currency.`
          : "No verified route for this selection.";
  const choose = (id: string) => {
    setPicked({ context, id });
    requestAnimationFrame(() => {
      const panel = document.getElementById("stablecoin-selected-provider");
      if (panel && getComputedStyle(panel).position === "static") { panel.scrollIntoView({ block: "start", behavior: reduce ? "auto" : "smooth" }); panel.focus({ preventScroll: true }); }
    });
  };

  return (
    <div className={styles.pageStack}>
      <section className={comparisonStyles.comparisonLayout} aria-labelledby="stablecoin-title">
      <div className={`price-surface p-3 sm:p-4 ${styles.swapCard} ${styles.calculator}`}>
        <div className={styles.head}>
          <h2 id="stablecoin-title" className={styles.cardTitle}><span className={priceStyles.liveDot} data-loading={pending || undefined} aria-hidden />Stablecoin routes</h2>
          {cashCurrency ? (
            <div className={styles.segment} role="group" aria-label="Trade direction">
              <button type="button" aria-pressed={activeSide === "sell"} onClick={() => setSide("sell")}>Cash out</button>
              <button type="button" aria-pressed={activeSide === "buy"} onClick={() => setSide("buy")}>Buy (On-ramp)</button>
            </div>
          ) : (
            <span className={styles.checked} title="Token addresses, fees and route facts re-read from each issuer’s and provider’s own pages">
              <ShieldCheck size={13} aria-hidden />Sources checked {CHECKED}
            </span>
          )}
        </div>

        <div role="group" aria-label="Using stablecoins as" className="px-0.5 py-0 sm:px-1">
          <div className="grid grid-cols-3 gap-1 rounded-full border border-[var(--color-line)] bg-[var(--color-canvas)] p-0.5 sm:p-1">
            {PROFILE_OPTIONS.map((option) => {
              const active = profile === option.value;
              return (
                <button
                  key={option.value}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setProfile(option.value)}
                  className={`inline-flex min-w-0 items-center justify-center gap-1 rounded-full px-1.5 py-1.5 text-[11.5px] font-semibold transition sm:gap-1.5 sm:px-2 sm:py-2 sm:text-[13px] ${active ? "bg-[var(--color-ink)] text-[#fff]" : "text-[var(--color-muted)] hover:text-[var(--color-ink)]"}`}
                >
                  <option.icon size={13} aria-hidden className="shrink-0 sm:size-3.5" />
                  <span className="truncate">{option.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        <div className={`${priceStyles.fields} ${styles.swapFields}`}>
          <div className={`${priceStyles.field} ${styles.swapField}`}>
            <label htmlFor="stablecoin-amount" className={priceStyles.fieldLabel}>{activeSide === "buy" && cashCurrency ? `You pay (${cashCurrency})` : destination === "INR" && profile !== "personal" ? `Client pays (${asset})` : "You have"}</label>
            <div className={priceStyles.fieldRow}>
              <input id="stablecoin-amount" className={priceStyles.amount} inputMode="decimal" autoComplete="off" placeholder="0" value={amountText} aria-label={activeSide === "buy" && cashCurrency ? `Amount in ${cashCurrency}` : `Amount in ${asset}`} onChange={(event) => setAmountText(event.target.value.replace(/[^0-9.]/g, "").replace(/(\..*)\./g, "$1").slice(0, 14))} />
              <StablecoinPicker side="from" value={asset} network={network} onChange={(token, chain) => { setAsset(token); setNetwork(chain); }} />
            </div>
            <p className={styles.rowHint}>{activeSide === "buy" && cashCurrency ? `Buying ${asset} on ${NETWORKS[network].label} with ${cashCurrency}` : `${asset} on ${NETWORKS[network].label}`}</p>
          </div>
          <span className={`${priceStyles.swap} ${styles.direction}`} aria-hidden><ArrowDown size={16} /></span>
          <div className={`${priceStyles.field} ${styles.swapField}`} data-output>
            <span className={priceStyles.fieldLabel}>{activeSide === "buy" && cashCurrency ? `You buy (${asset})` : receiveLabel}</span>
            <div className={priceStyles.fieldRow}>
              <output className={`${priceStyles.amount} ${styles.receiveAmount}`} data-status={(!cashOutLabel && !dexLabel && receiveAmount === undefined) || undefined} aria-live="polite" aria-busy={pending}>
                {selectionLocked ? "Sign in to see" : cashOutLabel && !pending ? cashOutLabel : dexLabel ? dexLabel : routeHeadline ? routeHeadline : (
                  <QuoteAmount key={context} value={receiveAmount ?? null} identity={selected?.id}
                    locale="en-IN" placeholder={pending ? "Refreshing…" : "Quote unavailable"} />
                )}
              </output>
              <StablecoinPicker side="to" value={destination} network={network} onChange={setDestination} />
            </div>
            <p className={styles.rowHint}>{selectionLocked ? "Free account · see exchange prices" : pricedSelection ? <>via <strong>{pricedSelection.name}</strong> · after fees &amp; 1% TDS{selectedAfterTax ? <> · <strong>After tax {inr(selectedAfterTax.afterTax)}</strong></> : null}{profile === "freelancer" ? " (no e-FIRA)" : ""}</> : selectedRouteLive?.hint ? selectedRouteLive.hint : selectedTrade ? `INR per ${asset} · latest reported trade` : selectedGross !== undefined ? "Order book estimate before fees and taxes" : cashOutLabel && selectedVenue ? <>via <strong>{selectedVenue.name}</strong> · {activeSide === "buy" ? "live ask order book, after entry taker fee" : "after known fees, before personal tax"}</> : dexLabel && dexQuote ? <>via <strong>{dexQuote.dex}</strong> · live {NETWORKS[network].label} DEX quote{dexQuote.routeLabels.length ? ` (${dexQuote.routeLabels.slice(0, 2).join(" → ")})` : ""}</> : selected?.route && destination === "INR" ? (selected.route.exportCompliant ? <>via <strong>{selected.name}</strong> · AD Category I bank settlement with e-FIRA</> : "Open the provider for the amount and fees for your account.") : pickupHint ?? selectedVenue?.reason ?? (cashPickup && profile === "personal" ? "Check the FX rate and fees in a MoneyGram-enabled wallet." : destination === "EURC" ? "Check the live rate on the DEX before confirming." : pending ? "Checking this amount, token and network…" : emptyReason)}</p>
          </div>
        </div>

        {destination === "INR" ? (
          showLocked && selected?.quote ? <Link href={signInHref} className={`${priceStyles.compare} ${styles.cardCta} press`}>Sign in to see prices<ArrowRight size={16} aria-hidden /></Link>
          : selectedExchange && (pricedSelection || selectedTrade || selectedGross !== undefined || selectedExchange.noLivePrice) ? <a className={PRICE_CTA} href={selectedExchange.tradeUrl(asset)} target="_blank" rel="noreferrer noopener">Go to {selectedExchange.name}<ArrowUpRight size={16} aria-hidden /></a>
          : selected?.route ? <a className={PRICE_CTA} href={selected.route.sourceUrl} target="_blank" rel="noreferrer noopener">Open {selected.name}<ArrowUpRight size={16} aria-hidden /></a>
          : showInrExchanges ? <button type="button" disabled={pending || !quotes.retry} className={PRICE_CTA} onClick={quotes.retry}>{pending ? "Checking exchange prices…" : quotes.retry ? "Get quote" : "Quote unavailable"}</button>
          : <button type="button" disabled className={PRICE_CTA} aria-disabled="true">Quote unavailable</button>
        ) : cashCurrency && showLocked ? (
          <Link href={signInHref} className={PRICE_CTA}>Sign in to see prices<ArrowRight size={16} aria-hidden /></Link>
        ) : selectedVenue && issued && !selectedVenue.reason ? (
          <a className={PRICE_CTA} href={selectedVenue.tradeUrl} target="_blank" rel="noreferrer noopener">Open {selectedVenue.name}<ArrowUpRight size={16} aria-hidden /></a>
        ) : selected?.route ? (
          <a className={`${priceStyles.compare} ${styles.cardCta} press`} href={selected.route.sourceUrl} target="_blank" rel="noreferrer noopener">Open {selected.name}<ArrowUpRight size={16} aria-hidden /></a>
        ) : swap && swap.kind !== "none" ? (
          <a className={`${priceStyles.compare} ${styles.cardCta} press`} href={swap.url} target="_blank" rel="noreferrer noopener">Open {swap.name}<ArrowUpRight size={16} aria-hidden /></a>
        ) : <button type="button" disabled className={`${priceStyles.compare} ${styles.cardCta}`} aria-disabled="true">Quote unavailable</button>}
        <p className={styles.parity}><Info size={14} aria-hidden />Railor doesn’t treat 1 {asset} as 1 USD. The provider or DEX confirms the final rate.</p>
      </div>

      <section className={`${comparisonStyles.providers} ${comparisonStyles.compactProviders}`} aria-label="Stablecoin provider comparison">
        <div className={comparisonStyles.browserTabs} role="tablist" aria-label="Stablecoin pricing view" onKeyDown={(event) => {
          if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) return;
          event.preventDefault(); const next = event.key === "Home" ? "prices" : event.key === "End" ? "history" : tab === "prices" ? "history" : "prices";
          setTab(next); document.getElementById(`stablecoin-tab-${next}`)?.focus();
        }}>
          <button type="button" role="tab" id="stablecoin-tab-prices" aria-controls="stablecoin-panel-prices" aria-selected={tab === "prices"} tabIndex={tab === "prices" ? 0 : -1} onClick={() => setTab("prices")}>Prices <span>{count}</span></button>
          <button type="button" role="tab" id="stablecoin-tab-history" aria-controls="stablecoin-panel-history" aria-selected={tab === "history"} tabIndex={tab === "history" ? 0 : -1} onClick={() => setTab("history")}>Historical data</button>
        </div>
        <div id="stablecoin-panel-prices" role="tabpanel" aria-labelledby="stablecoin-tab-prices" hidden={tab !== "prices"} style={{ position: "relative" }}>
          <AnimatePresence>
            {pending ? (
              <RailorLoadingScreen
                key="stablecoin-panel-loading"
                variant="overlay"
                compact
                title={`Checking ${asset} → ${destination} prices`}
                steps={["Reading live order books", "Calculating fees & network costs", "Estimating payout"]}
                currencies={[destination]}
              />
            ) : null}
          </AnimatePresence>
          <p className={styles.selectionSummary}><strong>{count} {cashCurrency || destination === "INR" ? "provider" : "verified route"}{count === 1 ? "" : "s"}</strong> for {profileLabel.toLowerCase()} · {activeSide === "buy" && cashCurrency ? `${cashCurrency} → ${asset} on ${NETWORKS[network].label}` : `${asset} on ${NETWORKS[network].label} → ${destination}`}{profileNotice ? <span className="mt-1 block text-[11.5px] font-normal text-[var(--color-muted)]">{profileNotice}</span> : null}</p>
          {hasPricedInrExchange ? (
            <div className={styles.taxBar}>
              <span className={styles.taxBarNote}>Ranked by <strong>after-tax total</strong> (30% VDA tax + 4% cess, 1% TDS credited)</span>
              <label className={styles.taxCostInput}>
                <span>Your cost (₹)</span>
                <input
                  inputMode="decimal"
                  placeholder="0 (worst case)"
                  value={costText}
                  aria-label="Acquisition cost in INR for after-tax ranking"
                  onChange={(event) => setCostText(event.target.value.replace(/[^0-9.]/g, "").replace(/(\..*)\./g, "$1").slice(0, 14))}
                />
              </label>
            </div>
          ) : null}
          <ol className={comparisonStyles.providerRows} aria-label="Stablecoin provider prices" aria-busy={pending}>
            {entries.map((entry) => {
              const full = entry.quote && "checkedAt" in entry.quote ? entry.quote : undefined;
              const marketReference = full?.status === "market_reference" && full.fill;
              const routeLive = entry.route && destination === "INR"
                ? resolveRouteLive(entry.route, asset, network, amount, settle, settleEstimate, routeRefs.data)
                : null;
              const routeLiveLoading = Boolean(
                entry.route &&
                destination === "INR" &&
                !routeLive &&
                routeRefs.loading &&
                ["dashx-stablecoins", "xflow-stablecoins", "xerof-payouts", "disburz-inr"].includes(entry.route.id),
              );
              let value = entry.route?.price ?? "Quote unavailable";
              let basis: string | undefined;
              if (entry.quote) {
                if (exchangeBySlug(entry.slug)?.noLivePrice) value = "Check sell rate in app";
                else if (showLocked) value = "Sign in to see";
                else if (pending) value = "Refreshing…";
                else if (full?.trade) {
                  value = `${inr(full.trade.price)} / ${asset}`;
                  basis = "Latest reported trade";
                } else if (full?.fill?.short) {
                  value = "Partial market depth";
                } else if (full?.status === "priced" && full.breakdown) {
                  value = inr(full.breakdown.inBank);
                  basis = isBankPayoutEstimate(full) ? "Estimated bank payout" : "Market estimate";
                } else if (marketReference) {
                  value = inr(marketReference.gross);
                  basis = "Before fees and tax";
                }
              } else if (routeLive?.amountInr !== undefined) {
                value = inr(routeLive.amountInr);
                basis = routeLive.basis;
              } else if (routeLive?.statusText) {
                value = routeLive.statusText;
              } else if (routeLiveLoading) {
                value = "Checking…";
              } else if (entry.venue && cashCurrency) {
                if (pending) value = "Refreshing…";
                else if (showLocked && !entry.venue.reason) value = "Sign in to see";
                else if (entry.venue.quote) {
                  value = activeSide === "buy" ? formatTokens(entry.venue.quote.payout) : fiat(entry.venue.quote.payout, cashCurrency);
                  basis = activeSide === "buy" ? "Estimated tokens bought" : entry.venue.depthKind === "top" ? "Best-bid estimate" : "Estimated bank payout";
                } else if (entry.venue.reason) {
                  const r = entry.venue.reason;
                  if (/switch to usdc/i.test(r)) value = "Switch to USDC";
                  else if (/switch to usdt/i.test(r)) value = "Switch to USDT";
                  else if (/does not (support|list)/i.test(r)) value = "Switch network";
                  else if (/minimum|at least/i.test(r)) value = "Below minimum";
                  else if (/in-account/i.test(r)) value = "Check in app";
                }
              } else if (entry.dex) {
                value = dexQuote ? `${dexQuote.outAmount.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} EURC` : "Live rate on DEX";
                basis = dexQuote ? `Live ${dexQuote.dex} DEX quote` : undefined;
              }
              const isBest = (profile === "personal" && entry.id === recommended?.slug) || (bestCashVenue !== undefined && entry.id === bestCashVenue.slug);
              const exchange = entry.quote ? exchangeBySlug(entry.slug) : undefined;
              const breakdown = full?.status === "priced" ? full.breakdown : undefined;
              const afterTax = breakdown ? vdaTax(breakdown, cost) : null;
              let feeSummary: string | undefined;
              if (entry.venue && cashCurrency) {
                const pct = (entry.venue.takerRate * 100).toFixed(2);
                const wFee = activeSide === "sell" ? entry.venue.quote?.withdrawalFee : undefined;
                feeSummary = wFee != null
                  ? wFee > 0
                    ? `${pct}% trade fee + ${fiat(wFee, cashCurrency)} payout fee`
                    : `${pct}% trade fee · 0 payout fee`
                  : `${pct}% trading fee`;
              } else if (full?.status === "priced" && full.breakdown) {
                const charges = full.breakdown.tradingFee + full.breakdown.gst + full.breakdown.withdrawalFee;
                feeSummary = charges > 0 ? `Fees ${inr(charges)} + ${inr(full.breakdown.tds)} TDS` : `${inr(full.breakdown.tds)} TDS`;
              } else if (exchange) {
                feeSummary = exchangePublishedFeeSummary(exchange, asset);
              } else if (entry.route) {
                feeSummary = entry.route.feeSummary ?? entry.route.price;
              } else if (entry.dex && dexQuote) {
                feeSummary = "Live DEX swap quote (network gas extra)";
              }
              const charges = breakdown ? breakdown.tradingFee + breakdown.gst + breakdown.withdrawalFee : undefined;
              const fee = breakdown && charges !== undefined ? feeLevel(charges, "INR", "INR", breakdown.gross) : null;
              const exchangeFee = exchange ? resolveExchangeFeeDisplay(exchange, asset, amount, full) : null;
              const venueBps = entry.venue && cashCurrency ? Math.round(entry.venue.takerRate * 10_000) : null;
              const venueLevel = venueBps === null ? null : venueBps <= 100 ? "low" : venueBps <= 300 ? "moderate" : "high";
              const dashxEffectiveBps = entry.route?.id === "dashx-stablecoins" && amount > 0
                ? routeRefs.data?.dashx && routeRefs.data.dashx.stableUsdBid > 0
                  ? Math.round(((routeRefs.data.dashx.settlementFeeUsd + routeRefs.data.dashx.firaFeeUsd) / (amount * routeRefs.data.dashx.stableUsdBid)) * 10_000)
                  : Math.round(((amount * 0.0035 + 3) / amount) * 10_000)
                : null;
              const routeBps = dashxEffectiveBps ?? entry.route?.feeBps ?? null;
              const routeLevel: FeeLevelName | null = routeBps === null ? null : routeBps <= 100 ? "low" : routeBps <= 300 ? "moderate" : "high";
              const routeChip = entry.route ? resolveRouteFeeChip(entry.route, asset, amount, routeLive, routeLevel) : null;
              const supportedNets = supportedNetworksForEntry(entry, asset, amount);
              const visibleNets = supportedNets.slice(0, 5);
              const extraNetCount = Math.max(0, supportedNets.length - visibleNets.length);
              const currentUnsupported = entry.route?.networkSupported === false
                || (entry.quote && entry.quote.support.status === "no")
                || Boolean(entry.venue && !entry.venue.quote && entry.venue.reason && /does not (support|list)/i.test(entry.venue.reason));
              const rate = breakdown && amount > 0 ? `${inr(breakdown.inBank / amount)}`
                : entry.venue?.quote && cashCurrency && activeSide === "sell" && amount > 0 ? fiat(entry.venue.quote.payout / amount, cashCurrency)
                : routeLive?.rate;
              const timing = entry.venue?.timing ?? exchange?.payoutTiming ?? entry.route?.timing ?? (entry.dex ? "On-chain, usually seconds" : entry.route && entry.route.delivers.length <= 48 ? entry.route.delivers : undefined);
              const buying = Boolean(entry.venue && cashCurrency && activeSide === "buy");
              const productLabel = entry.venue ? entry.venue.method : entry.dex ? "DEX swap" : entry.route ? entry.route.title : entry.quote ? "Exchange sale to INR" : entry.hint;
              const freshnessObservedAt = full?.checkedAt
                ?? entry.venue?.quote?.observedAt
                ?? (entry.dex && dexQuote ? dexQuote.observedAt : undefined)
                ?? routeLive?.observedAt;
              const fresh = freshnessObservedAt
                ? priceFreshness(
                    { observedAt: freshnessObservedAt, basis: full || entry.dex || entry.venue?.quote || routeLive ? "live_public" : "published" },
                    Date.now(),
                  )
                : null;
              const source = full ? (full.live?.depth === "book" ? "Live order book" : "Market reference")
                : entry.quote ? (showLocked ? "Sign in for live book" : "Checking live book")
                : entry.venue ? "Venue fee schedule" : entry.dex ? (dexQuote ? `Live ${dexQuote.dex} quote` : "DEX link") : routeLive?.source ? routeLive.source : entry.route ? "Provider published price" : "Fee schedule";
              const supportNote = entry.quote
                ? (entry.quote.support.status === "yes" ? "Network supported" : entry.quote.support.status === "no" ? "Network not supported" : "Check network support")
                : entry.venue && !entry.venue.quote && entry.venue.reason
                  ? entry.venue.reason
                  : routeLive?.subNote ?? entry.route?.feeDetail ?? (entry.route?.networkSupported === false ? `Unsupported on ${NETWORKS[network].label}` : undefined);
              const compliance = complianceFor(entry.slug, { from: asset, to: destination }, liveAlerts);
              return <li key={entry.id}><button type="button" className={comparisonStyles.providerRow} aria-pressed={entry.id === selected?.id} aria-label={`Select ${entry.name}`} onClick={() => choose(entry.id)}>
                <span className={comparisonStyles.cardTop}>
                  <span className={comparisonStyles.cardIdentity}>
                    <ProviderLogo slug={entry.slug} name={entry.name} size={54} className={comparisonStyles.cardLogo} />
                    <span className={comparisonStyles.cardIdentityText}>
                      <span className={comparisonStyles.cardNameRow}>
                        <span className={comparisonStyles.cardNameGroup}><strong>{entry.name}</strong>{compliance && <ComplianceBadge badge={compliance} />}</span>
                        {isBest ? <span className={comparisonStyles.comparableBadge}><Tag size={10.5} strokeWidth={2.4} aria-hidden />{activeSide === "buy" ? "Most tokens" : afterTax ? "Most after tax" : "Most in your bank"}</span> : null}
                      </span>
                      <span className={comparisonStyles.cardSubRow}>
                        {buying
                          ? <span className={comparisonStyles.fundingBadge} data-kind="wire"><Landmark size={11} aria-hidden /><span>Pay via Bank transfer</span></span>
                          : <span className={comparisonStyles.fundingBadge} data-kind="app"><Wallet size={11} aria-hidden /><span>Pay via {asset} · {NETWORKS[network].label}</span></span>}
                        <em className={comparisonStyles.productLabel}>{productLabel}</em>
                      </span>
                      {supportedNets.length > 0 ? (
                        <span
                          className={styles.cardNetworks}
                          data-unsupported={currentUnsupported || undefined}
                          title={`Supported networks for ${asset}: ${supportedNets.map((net) => NETWORKS[net].label).join(", ")}`}
                        >
                          <span className={styles.cardNetworksLabel}>
                            {currentUnsupported ? `Unsupported on ${NETWORKS[network].label} · Supports:` : "Networks:"}
                          </span>
                          {visibleNets.map((net) => (
                            <span
                              key={net}
                              className={styles.cardNetworkChip}
                              data-active={net === network || undefined}
                            >
                              <i style={{ background: NETWORKS[net].color }} aria-hidden />
                              {NETWORKS[net].label}
                            </span>
                          ))}
                          {extraNetCount > 0 ? (
                            <span className={styles.cardNetworkMore}>+{extraNetCount} more</span>
                          ) : null}
                        </span>
                      ) : null}
                    </span>
                  </span>
                </span>
                <span className={comparisonStyles.cardBody}>
                  <span className={comparisonStyles.cardTerms}>
                    <span className={comparisonStyles.cardTermLine}>
                      {exchangeFee ? (
                        <BpsBadge
                          bps={exchangeFee.bps}
                          level={exchangeFee.level}
                          detail={exchangeFee.detail}
                        />
                      ) : venueBps !== null && venueLevel ? (
                        <BpsBadge
                          bps={venueBps}
                          level={venueLevel}
                          detail={`Published ${(venueBps / 100).toFixed(2)}% trading fee at entry tier.`}
                        />
                      ) : routeBps !== null && routeLevel && entry.route ? (
                        <BpsBadge
                          bps={routeBps}
                          level={routeLevel}
                          detail={entry.route.id === "dashx-stablecoins"
                            ? `0.35% flat fee + $3 eFIRA (${(routeBps / 100).toFixed(2)}% total at this amount).`
                            : entry.route.feeDetail
                              ? `${(routeBps / 100).toFixed(2)}% published fee (${entry.route.feeDetail}).`
                              : `${(routeBps / 100).toFixed(2)}% published fee.`}
                        />
                      ) : (
                        <strong>{routeChip?.label ?? feeSummary ?? "Partner-quoted fee"}</strong>
                      )}
                    </span>
                    {rate ? <span className={comparisonStyles.cardTermRate}>1 {asset} = <strong>{rate}</strong></span> : null}
                    {breakdown ? (
                      <span className={comparisonStyles.quoteRowDifference}><span>+ {inr(breakdown.tds)} TDS (1%){profile === "freelancer" ? " · No e-FIRA" : ""}</span></span>
                    ) : entry.venue?.quote?.withdrawalFee != null && activeSide === "sell" && cashCurrency ? (
                      <span className={comparisonStyles.quoteRowDifference}><span>{entry.venue.quote.withdrawalFee > 0 ? `+ ${fiat(entry.venue.quote.withdrawalFee, cashCurrency)} payout fee` : "0 payout fee"}</span></span>
                    ) : supportNote ? (
                      <span className={comparisonStyles.quoteRowDifference}><span>{entry.quote && profile === "freelancer" ? `${supportNote} · No e-FIRA` : supportNote}</span></span>
                    ) : null}
                  </span>
                  <span className={comparisonStyles.cardPayout}>
                    {basis ? <span className={comparisonStyles.payoutLabel}>{basis}</span> : null}
                    <strong className={comparisonStyles.cardAmount}>{value}</strong>
                    {afterTax ? (
                      <span className={styles.afterTaxLine} title={afterTax.worstCase ? "After 31.2% VDA tax (30% + 4% cess) assuming ₹0 acquisition cost; 1% TDS already credited." : `After 31.2% VDA tax on ${inr(afterTax.gain)} gain; 1% TDS already credited.`}>
                        After tax <strong>{inr(afterTax.afterTax)}</strong>
                      </span>
                    ) : entry.route?.taxNote ? (
                      <span className={styles.taxNoteLine}>{entry.route.taxNote}</span>
                    ) : null}
                    {timing ? (
                      <span className={comparisonStyles.cardDelivery} title={approxDelivery(timing)}>
                        <Clock3 size={11.5} aria-hidden />
                        <span>{/\d|min|hour|hr|day|sec|instant|immediate|same\s*day|T\+\d/i.test(timing) ? shortApproxDelivery(timing) : timing}</span>
                      </span>
                    ) : null}
                  </span>
                </span>
                <span className={comparisonStyles.cardFooter}>
                  <span className={comparisonStyles.cardMeta}>
                    <span className={comparisonStyles.rowSource}><i data-basis={full || entry.dex ? "live_public" : "published"} aria-hidden />{source}</span>
                    {fresh ? (
                      <>
                        <span className={comparisonStyles.metaDot} aria-hidden>·</span>
                        <span className={comparisonStyles.rowCollected} data-fresh={fresh.tone} title={fresh.title} suppressHydrationWarning>
                          <i aria-hidden />
                          {fresh.text}
                        </span>
                      </>
                    ) : null}
                  </span>
                  {exchangeFee
                    ? <span className={comparisonStyles.feeChip} data-fee={exchangeFee.level} title={exchangeFee.title}>{exchangeFee.chipLabel}</span>
                    : venueBps !== null && venueLevel && entry.venue
                        ? entry.venue.quote && activeSide === "sell" && cashCurrency
                          ? <span className={comparisonStyles.feeChip} data-fee={venueLevel} title={feeSummary}>
                              {fiat(entry.venue.quote.tradingFee + entry.venue.quote.withdrawalFee, cashCurrency)} fee ({feePercent(amount > 0 ? (entry.venue.quote.tradingFee + entry.venue.quote.withdrawalFee) / amount : entry.venue.takerRate)})
                            </span>
                          : <span className={comparisonStyles.feeChip} data-fee={venueLevel} title={feeSummary}>{(venueBps / 100).toFixed(2)}% trade fee</span>
                        : entry.dex
                          ? <span className={comparisonStyles.feeChip} data-fee="low" title="No Railor fee; DEX pool fee is baked into the output quote (network gas extra)">DEX pool + gas</span>
                          : routeChip
                            ? <span className={comparisonStyles.feeChip} data-fee={routeChip.level} title={routeChip.title}>{routeChip.label}</span>
                            : <span className={comparisonStyles.feeChip} data-fee="moderate">{feeSummary ?? "Published schedule"}</span>}
                </span>
              </button></li>;
            })}
          </ol>
          {!entries.length ? <div className={comparisonStyles.contextEmpty}>{emptyReason}</div> : null}
          <p className={comparisonStyles.tableNote}>Select a provider to see its fees, network support and handoff details.</p>
        </div>
        <div id="stablecoin-panel-history" role="tabpanel" aria-labelledby="stablecoin-tab-history" hidden={tab !== "history"} className={comparisonStyles.contextPanel}>
          {tab === "history" && destination === "EURC" ? <p className={comparisonStyles.contextEmpty}>Historical payout estimates are unavailable for on-chain EURC swaps.</p> : tab === "history" ? <RateHistoryChart key={`${context}:${selected?.slug}`} mode="stablecoin" from={asset} to={destination} network={network} provider={selected?.slug} amount={amount} /> : null}
        </div>
      </section>

      <aside id="stablecoin-selected-provider" tabIndex={-1} className={`${comparisonStyles.selectedPanel} ${styles.selectedDetails}`} aria-label="Selected stablecoin provider">
        {selected ? <>
          <p className={styles.detailSelection}>{activeSide === "buy" && cashCurrency ? `${cashCurrency} → ${asset} on ${NETWORKS[network].label} · Exchange on-ramp` : `${asset} on ${NETWORKS[network].label} → ${destination === "EURC" ? `EURC on ${NETWORKS[network].label}` : `${destination} · ${selected.id === "moneygram-ramps" ? "Cash pickup" : "Bank account"}`}`}</p>
          {selectedVenue && cashCurrency ? <CashOutDetails asset={asset} currency={cashCurrency} venue={selectedVenue} side={activeSide} /> : selected.quote ? (
            <ExchangeCard key={selected.id} quote={selected.quote} asset={asset} network={network} amount={amount} cost={cost} locked={showLocked} loading={pending} best={selected.id === recommended?.slug} signInHref={signInHref} />
          ) : selected.dex && swap && swap.kind !== "none" ? <SwapCard key={selected.id} asset={asset} network={network} amount={amount} option={swap} dexQuote={dexQuote} /> : selected.route ? <Route key={selected.id} route={selected.route} asset={asset} amount={amount} settleRef={selected.id === "settle-inr" ? settle : undefined} settleEstimate={selected.id === "settle-inr" ? settleEstimate : undefined} routeRefs={destination === "INR" ? routeRefs.data : null} /> : null}
          {!selected.dex ? <StablecoinKyc slug={selected.slug} provider={selected.name} profile={profile} destination={destination} /> : null}
        </> : pending ? (
          <RailorLoadingScreen
            variant="inline"
            compact
            title={`Checking ${asset} → ${destination} routes`}
            steps={["Reading live order books", "Calculating fees & network costs", "Estimating payout"]}
            currencies={[destination]}
          />
        ) : <div className={styles.empty}><TriangleAlert size={16} aria-hidden /><p><strong>Quote unavailable</strong>{swap?.kind === "none" ? swap.reason : pickupHint ?? "No provider covers this selection yet."}</p></div>}
      </aside>
      </section>
      <div className={comparisonStyles.moreContext}>
        {showInrExchanges ? <NetworkSupportTable asset={asset} network={network} /> : null}
        {showInrExchanges ? <TaxTools /> : null}
        <p className={styles.footnote}>Railor doesn’t hold crypto, sign transactions or run swaps. Links open the provider; you confirm everything there, in your own account or wallet.</p>
      </div>
    </div>
  );
}

function CashOutDetails({ asset, currency, venue, side = "sell" }: { asset: Stablecoin; currency: ExchangeCashOutCurrency; venue: CashOutVenueQuote; side?: CashOutSide }) {
  const { quote, reason } = venue;
  const isKraken = venue.slug === "kraken";
  const isBuy = side === "buy";
  const taxGuide = isCashOutCurrency(currency) ? CASH_OUT_RAILS[currency].taxGuide : undefined;
  return <article className={styles.card}>
    <h3 className={styles.cardTitle}>{venue.name} · {isBuy ? `Buy ${asset} with ${currency}` : venue.method}</h3>
    <dl className={styles.breakdown}>
      <div><dt>Account eligibility<small>{venue.availability}. {isKraken && currency === "CHF" && asset === "USDT" ? "USDT trading is restricted for Liechtenstein accounts. " : ""}Check your account’s deposit and withdrawal options.</small></dt></div>
      <div><dt>{isBuy ? "Bank funding rail" : "Withdrawal minimum"}</dt><dd>{isBuy ? venue.method : fiat(venue.minimum, currency)}</dd></div>
      <div><dt>Bank delivery estimate</dt><dd>{venue.timing}</dd></div>
      {quote ? <div><dt>{isBuy ? "Gross tokens before fee" : "Gross sale"}<small>{quote.averagePrice.toLocaleString("en", { maximumFractionDigits: 6 })} {currency} per {asset} {venue.depthKind === "top" ? (isBuy ? "from the best ask" : "from the best bid") : "from the order book"}</small></dt><dd>{isBuy ? `${quote.gross.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 4 })} ${asset}` : fiat(quote.gross, currency)}</dd></div> : null}
      <div><dt>Trading fee<small>{venue.name} entry-level taker rate</small></dt><dd>{quote ? (isBuy ? `${quote.tradingFee.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 4 })} ${asset}` : fiat(quote.tradingFee, currency)) : (venue.takerRate * 100).toFixed(2) + "%"}</dd></div>
      {!isBuy ? <div><dt>Bank withdrawal fee</dt><dd>{quote ? fiat(quote.withdrawalFee, currency) : "See provider"}</dd></div> : null}
      <div><dt>Wallet network fee<small>{isBuy ? "Exchange on-chain withdrawal fee depends on the target network. Excluded from the estimate." : "Depends on the sender’s wallet and network. Excluded from the estimate."}</small></dt></div>
      <div><dt>Personal tax<small>Depends on tax residence, cost basis and how you acquired and held the token. Excluded from the estimate.</small></dt></div>
      {quote ? <div><dt>{isBuy ? `Estimated ${asset} bought` : "Estimated bank payout"}<small>{isBuy ? "After entry-level taker fee, before network withdrawal fee" : "After known charges, before personal tax"}</small></dt><dd>{isBuy ? `${quote.payout.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 4 })} ${asset}` : fiat(quote.payout, currency)}</dd></div> : null}
    </dl>
    {reason ? <p className={styles.caution}><TriangleAlert size={14} aria-hidden />{reason}</p> : null}
    {quote ? <p className={styles.footnote}>{venue.depthKind === "top" ? "Best bid" : "Order book"} checked {new Date(quote.observedAt).toLocaleString()}.</p> : null}
    <p className={styles.footnote}>
      <a href={venue.feesUrl} target="_blank" rel="noreferrer noopener">Trading fees</a>
      {isKraken ? <>{" · "}<a href={KRAKEN_WITHDRAWALS} target="_blank" rel="noreferrer noopener">Bank fees and delivery</a>{" · "}<a href={KRAKEN_NETWORKS} target="_blank" rel="noreferrer noopener">Deposit networks</a></> : null}
      {isKraken && (currency === "EUR" || currency === "CHF") ? <>{" · "}<a href={KRAKEN_EEA} target="_blank" rel="noreferrer noopener">EEA restrictions</a></> : null}
      {isKraken && currency === "CAD" ? <>{" · "}<a href={KRAKEN_CANADA} target="_blank" rel="noreferrer noopener">Canadian account restrictions</a></> : null}
      {taxGuide ? <>{" · "}<a href={taxGuide.url} target="_blank" rel="noreferrer noopener">{taxGuide.label}</a></> : null}
    </p>
  </article>;
}

function Route({
  route,
  asset,
  amount,
  settleRef,
  settleEstimate,
  routeRefs,
}: {
  route: RouteCard;
  asset: Stablecoin;
  amount: number;
  settleRef?: SettleInrReference;
  settleEstimate?: number;
  routeRefs?: StablecoinInrRouteEstimates | null;
}) {
  const checked = new Date(`${route.checkedAt}T00:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
  const dashx = route.id === "dashx-stablecoins" ? routeRefs?.dashx : null;
  const xflow = route.id === "xflow-stablecoins" ? routeRefs?.xflow : null;
  const xerof = route.id === "xerof-payouts" ? routeRefs?.xerof : null;
  const disburz = route.id === "disburz-inr" ? routeRefs?.disburz : null;
  const usdInr = routeRefs?.usdInr ?? null;
  const tetherFeeUsd = route.id === "tether-redemption" && amount >= 100_000 ? Math.max(1_000, Math.round(amount * 0.001 * 100) / 100) : null;
  const tetherNetUsd = tetherFeeUsd !== null ? Math.max(0, amount - tetherFeeUsd) : null;

  return (
    <article className={styles.route}>
      <header>
        <ProviderLogo slug={route.slug} name={route.provider} size={34} />
        <div><h3>{route.provider}</h3><p>{route.title}</p></div>
        <span className={styles.price} data-request={route.price === "Price on request" || undefined}>{route.price}</span>
      </header>
      <p className={styles.delivers}><ArrowRight size={14} aria-hidden />{route.delivers}</p>
      {settleRef && settleEstimate !== undefined ? <>
        <div className={styles.inBank}><span>SETTLE calculator estimate</span><strong>{inr(settleEstimate)}</strong></div>
        <p className={styles.liveNote}>Uses the provider’s USD/INR reference of {inr(settleRef.rate)} and a modelled 0.50% fee. Rate as of {new Date(settleRef.observedAt).toLocaleString("en-IN")}. Wallet costs and taxes are separate.</p>
      </> : null}
      {dashx ? <>
        <div className={styles.inBank}>
          <span>{route.networkSupported === false ? "Indicative on supported chain" : "Published-fee estimate"}</span>
          <strong>{dashx.belowMinimum ? "Below USD 3 FIRA fee" : inr(dashx.estimatedInr)}</strong>
        </div>
        <dl className={styles.breakdown}>
          <div><dt>Market {asset}/USD bid<small>{dashx.stableUsdSource} (not assumed 1:1)</small></dt><dd>USD {dashx.stableUsdBid.toFixed(5)}</dd></div>
          <div><dt>Mid-market USD/INR<small>{dashx.usdInrSource}</small></dt><dd>₹{dashx.usdInrRate.toFixed(4)}</dd></div>
          <div><dt>DashX settlement fee (0.35%)<small>Flat fee, 0% FX spread, no added GST</small></dt><dd>− {inr(dashx.settlementFeeInr)}</dd></div>
          <div><dt>Stablecoin eFIRA fee (USD {dashx.firaFeeUsd})<small>USD 3 at confirmation (USD 4 if requested later)</small></dt><dd>− {inr(dashx.firaFeeInr)}</dd></div>
        </dl>
        <p className={styles.liveNote}>Partial estimate as of {new Date(dashx.observedAt).toLocaleString("en-IN")}. Excludes: {dashx.missing.join("; ")}.</p>
      </> : null}
      {xflow ? <>
        <div className={styles.inBank}>
          <span>Reference before partner fee</span>
          <strong>{inr(xflow.grossInrBeforeFee)}</strong>
        </div>
        <dl className={styles.breakdown}>
          <div><dt>{xflow.isXflowOwnRate ? "Xflow live JPMC RFQ rate" : "Mid-market USD/INR"}<small>{xflow.usdInrSource}</small></dt><dd>₹{xflow.usdInrRate.toFixed(4)}</dd></div>
          <div><dt>Market {asset}/USD bid<small>{xflow.stableUsdSource} (not assumed 1:1)</small></dt><dd>USD {xflow.stableUsdBid.toFixed(5)}</dd></div>
          <div><dt>Stablecoin partner fee<small>Quoted per platform partner; not published publicly</small></dt><dd>Partner quote</dd></div>
        </dl>
        <p className={styles.liveNote}>Gross reference as of {new Date(xflow.observedAt).toLocaleString("en-IN")} before Xflow’s partner fee. Missing: {xflow.missing.join("; ")}.</p>
      </> : null}
      {xerof ? <>
        <div className={styles.inBank}>
          <span>Est. before INR corridor leg</span>
          <strong>{inr(xerof.estimatedInr)}</strong>
        </div>
        <dl className={styles.breakdown}>
          <div><dt>XEROF live Tier-1 bid<small>Live from xerof.com · {new Date(xerof.xerofObservedAt).toLocaleString("en-IN")}</small></dt><dd>USD {xerof.xerofBid.toFixed(5)} / {asset}</dd></div>
          <div><dt>Mid-market USD/INR<small>{xerof.usdInrSource}</small></dt><dd>₹{xerof.usdInrRate.toFixed(4)}</dd></div>
          <div><dt>Entry brokerage fee (1.00%)<small>USD {xerof.brokerageFeeUsd.toFixed(2)} · net USD {xerof.netUsd.toFixed(2)} (own account)</small></dt><dd>− {inr(xerof.brokerageFeeInr)}</dd></div>
          <div><dt>3rd-party beneficiary payout (+0.25%)<small>Extra USD {xerof.thirdPartySurchargeUsd.toFixed(2)} ({inr(xerof.thirdPartySurchargeInr)})</small></dt><dd>{inr(xerof.estimatedInrThirdParty)}</dd></div>
          <div><dt>INR local corridor pricing<small>Quoted per payment in XEROF Online before execution</small></dt><dd>Quoted per payment</dd></div>
        </dl>
        <p className={styles.liveNote}>Partial estimate. Excludes: {xerof.missing.join("; ")}.</p>
      </> : null}
      {disburz ? <>
        <div className={styles.inBank}>
          <span>Disburz calculator estimate</span>
          <strong>{disburz.belowMinimum ? `Min ${disburz.minUsdt} USDT` : disburz.aboveMaximum && disburz.maxUsdt ? `Max ${disburz.maxUsdt.toLocaleString("en-US")} USDT` : inr(disburz.estimatedInr)}</strong>
        </div>
        <dl className={styles.breakdown}>
          <div><dt>Live {disburz.providerName} rate<small>From disburz.money · {new Date(disburz.observedAt).toLocaleString("en-IN")}</small></dt><dd>₹{disburz.rate.toFixed(2)} / USDT</dd></div>
          <div><dt>TRC20 network deduction</dt><dd>− {disburz.networkDeductionUsdt} USDT</dd></div>
          <div><dt>Payout fee</dt><dd>− {inr(disburz.feeInr)}</dd></div>
        </dl>
        <p className={styles.liveNote}>Before 1% TDS, 31.2% VDA income tax and sender Tron wallet gas.</p>
      </> : null}
      {tetherNetUsd !== null && tetherFeeUsd !== null && usdInr ? <>
        <div className={styles.inBank}>
          <span>Net USD wire (before bank FX)</span>
          <strong>USD {tetherNetUsd.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</strong>
        </div>
        <p className={styles.liveNote}>After Tether’s published USD {tetherFeeUsd.toLocaleString("en-US")} redemption fee. Reference equivalent ≈ {inr(tetherNetUsd * usdInr.rate)} at ₹{usdInr.rate.toFixed(4)}/USD ({usdInr.source}), excluding SWIFT wire &amp; bank INR conversion charges.</p>
      </> : null}
      {route.id === "circle-mint" && amount > 0 && usdInr ? <>
        <div className={styles.inBank}>
          <span>1:1 USD wire value (before fees)</span>
          <strong>USD {amount.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</strong>
        </div>
        <p className={styles.liveNote}>Circle Mint redeems USDC 1:1 to USD by wire for approved institutions. Reference equivalent ≈ {inr(amount * usdInr.rate)} at ₹{usdInr.rate.toFixed(4)}/USD ({usdInr.source}), before Circle Mint fees, bank wire charges and INR conversion.</p>
      </> : null}
      <ul className={styles.points}>{route.points.map((point) => <li key={point}><Check size={13} aria-hidden />{point}</li>)}</ul>
      {route.caution ? <p className={styles.caution}><TriangleAlert size={13} aria-hidden />{route.caution}</p> : null}
      <footer><span>{route.priceNote}</span><a href={route.sourceUrl} target="_blank" rel="noreferrer noopener">Source · checked {checked} <ArrowUpRight size={11} /></a></footer>
    </article>
  );
}

function SwapCard({ asset, network, amount, option, dexQuote }: { asset: Stablecoin; network: Network; amount: number; option: Exclude<ReturnType<typeof swapOption>, { kind: "none" }>; dexQuote?: { dex: "Jupiter" | "KyberSwap"; outAmount: number; effectiveRate: number; priceImpactPct: number | null; gasUsd?: number | null; routeLabels: string[]; observedAt: string } | null }) {
  const label = NETWORKS[network].label;
  return (
    <article className={styles.route} data-kind="dex">
      <header>
        <ProviderLogo slug={option.kind} name={option.name} size={34} />
        <div><h3>{option.name}</h3><p>Swap {asset} → EURC on {label}{option.kind === "titan" ? " (DEX aggregator)" : ""}</p></div>
        <span className={styles.price} data-request={!dexQuote || undefined}>
          {dexQuote ? `${dexQuote.outAmount.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} EURC` : "Live rate on the DEX"}
        </span>
      </header>
      {dexQuote ? (
        <dl className={styles.breakdown}>
          <div><dt>Live {dexQuote.dex} rate</dt><dd>1 {asset} = {dexQuote.effectiveRate.toFixed(6)} EURC</dd></div>
          {dexQuote.routeLabels.length ? <div><dt>Liquidity route</dt><dd>{dexQuote.routeLabels.join(" → ")}</dd></div> : null}
          {dexQuote.priceImpactPct !== null ? <div><dt>Estimated price impact</dt><dd>{dexQuote.priceImpactPct.toFixed(3)}%</dd></div> : null}
          {dexQuote.gasUsd !== null && dexQuote.gasUsd !== undefined ? <div><dt>Estimated network gas</dt><dd>${dexQuote.gasUsd.toFixed(2)} USD</dd></div> : null}
        </dl>
      ) : null}
      <ul className={styles.points}>
        {option.kind === "uniswap"
          ? <li><Check size={13} aria-hidden />Opens Uniswap with {asset} → EURC on {label}{amount > 0 ? ` and ${amount.toLocaleString("en-US")} ${asset} filled in` : ""}.</li>
          : <li><Check size={13} aria-hidden />Titan doesn’t document a prefilled link, so choose {asset} → EURC after it opens. Both token mints are below.</li>}
        <li><Check size={13} aria-hidden />You confirm in your own wallet. Check the rate, price impact and network fee first.</li>
        <li><Check size={13} aria-hidden />Token addresses come from {TOKENS[asset].issuer}’s and Circle’s own lists.</li>
      </ul>
      {option.kind === "titan" ? (
        <dl className={styles.mints}>
          {([[asset, option.mints.from], ["EURC", option.mints.to]] as const).map(([symbol, mint]) => (
            <div key={symbol}><dt><CurrencyLogo symbol={symbol} size={16} />{symbol} mint</dt><dd><code>{short(mint)}</code><button type="button" className={styles.copy} onClick={() => copy(mint, `${symbol} mint`)} aria-label={`Copy the ${symbol} mint`}><Copy size={12} /></button></dd></div>
          ))}
        </dl>
      ) : null}
      <a className={`${styles.cta} press`} href={option.url} target="_blank" rel="noreferrer noopener">
        {option.kind === "uniswap" ? "Open Uniswap, prefilled" : "Open Titan"}<ArrowUpRight size={16} aria-hidden />
      </a>
    </article>
  );
}
