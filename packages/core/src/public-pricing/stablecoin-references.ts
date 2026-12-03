import { midMarketRate } from "../pricing.js";
import { PUBLIC_FEED_USER_AGENT, type ExchangeAsset } from "./exchange-rates.js";
import { publicMidMarketRate } from "./mid-market.js";
import { shared } from "./shared-cache.js";

/**
 * Live first-party public pricing feeds for non-exchange stablecoin-to-INR
 * settlement routes (verified 2026-12-03, plain unauthenticated requests with
 * Railor's honest bot user-agent):
 *
 *   XEROF   POST xerof.com/api/apps/6a996d5e79be6a32d8fc5e61/functions/market-rates
 *           Returns XEROF's live Tier-1 liquidity desk bid/ask for USDT & USDC
 *           against USD, EUR, GBP and CHF (real market bids, never 1:1).
 *   Xflow   GET  www.xflowpay.com/api/fx-history?fromCurrency=USD&toCurrency=INR&onlyXflowRates=true
 *           Returns Xflow's live JPMC RFQ USD/INR rate (updated every 2 min).
 *   Disburz GET  disburz.money/api/rates
 *           Returns Disburz's live Trans Ramp USDT/INR rate, fixed payout fee
 *           and TRC20 network deduction.
 *   Kraken  GET  api.kraken.com/0/public/Ticker?pair=USDTUSD,USDCUSD
 *           Live USD market bid for USDT and USDC so routes priced from a
 *           USD/INR FX rate never assume 1:1 stablecoin parity.
 *
 * Every calculated INR figure is explicitly marked partial with its exact rate
 * inputs, timestamps and missing items (e.g. Xflow's partner fee, XEROF's INR
 * corridor leg, DashX's offshore stablecoin-to-USD spread and sender gas).
 */

const FEED_TIMEOUT_MS = 6_500;
const FRESH_MS = 15_000;
const XFLOW_FRESH_MS = 30_000;
const MAX_FUTURE_MS = 60_000;
const MAX_MARKET_AGE_MS = 10 * 60_000;
const MAX_XFLOW_AGE_MS = 30 * 60_000;
const MAX_DISBURZ_AGE_MS = 60 * 60_000;

export const XEROF_RATES_URL = "https://xerof.com/api/apps/6a996d5e79be6a32d8fc5e61/functions/market-rates";
export const XFLOW_FX_HISTORY_URL = "https://www.xflowpay.com/api/fx-history";
export const DISBURZ_RATES_URL = "https://disburz.money/api/rates";
export const KRAKEN_STABLE_USD_URL = "https://api.kraken.com/0/public/Ticker?pair=USDTUSD,USDCUSD";

export const DASHX_FEE_RATE = 0.0035;
export const DASHX_STABLECOIN_FIRA_USD = 3;
export const XEROF_ENTRY_FEE_RATE = 0.01;
export const XEROF_THIRD_PARTY_SURCHARGE = 0.0025;

export type XerofPair = "USDCUSD" | "USDTUSD" | "USDCEUR" | "USDTEUR" | "USDCGBP" | "USDTGBP" | "USDCCHF" | "USDTCHF";

export interface XerofPairQuote {
  bid: number;
  ask: number;
  mid: number;
}

export interface XerofMarketRates {
  pairs: Partial<Record<XerofPair, XerofPairQuote>>;
  observedAt: string;
  sourceUrl: "https://xerof.com/pricing";
}

export interface XflowInrReference {
  /** Live JPMC RFQ USD/INR mid-market rate published by Xflow. */
  rate: number;
  observedAt: string;
  source: string;
  sourceUrl: "https://www.xflowpay.com/pricing";
}

export interface DisburzInrReference {
  rate: number;
  feeFixedInr: number;
  feePercent: number;
  networkDeductionUsdt: number;
  minUsdt: number;
  maxUsdt: number | null;
  minPayableInr: number | null;
  providerName: string;
  observedAt: string;
  sourceUrl: "https://disburz.money/usdt-to-inr-calculator";
}

export interface StablecoinUsdBid {
  asset: ExchangeAsset;
  bid: number;
  ask: number | null;
  observedAt: string;
  source: string;
  sourceUrl: string;
}

export interface UsdInrReference {
  rate: number;
  source: string;
  observedAt: string;
}

export interface DashxRouteEstimate {
  estimatedInr: number;
  grossInr: number;
  settlementFeeUsd: number;
  settlementFeeInr: number;
  firaFeeUsd: number;
  firaFeeInr: number;
  totalFeeInr: number;
  effectiveRate: number | null;
  belowMinimum: boolean;
  usdInrRate: number;
  usdInrSource: string;
  usdInrObservedAt: string;
  stableUsdBid: number;
  stableUsdSource: string;
  observedAt: string;
  partial: true;
  missing: string[];
  sourceUrl: "https://dashx.xyz/pricing";
}

export interface XflowRouteEstimate {
  /** Gross INR value before Xflow's unpublished stablecoin partner fee. */
  grossInrBeforeFee: number;
  grossUsd: number;
  effectiveGrossRate: number | null;
  usdInrRate: number;
  usdInrSource: string;
  usdInrObservedAt: string;
  isXflowOwnRate: boolean;
  stableUsdBid: number;
  stableUsdSource: string;
  observedAt: string;
  feeIncluded: false;
  partial: true;
  missing: string[];
  sourceUrl: "https://www.xflowpay.com/pricing";
}

export interface XerofRouteEstimate {
  /** Net INR estimate after XEROF's 1.00% entry brokerage fee, before INR corridor pricing. */
  estimatedInr: number;
  /** Net INR estimate with the +0.25% third-party beneficiary surcharge (1.25% total brokerage). */
  estimatedInrThirdParty: number;
  grossUsd: number;
  brokerageFeeUsd: number;
  brokerageFeeInr: number;
  thirdPartySurchargeUsd: number;
  thirdPartySurchargeInr: number;
  netUsd: number;
  netUsdThirdParty: number;
  effectiveRate: number | null;
  effectiveRateThirdParty: number | null;
  xerofBid: number;
  xerofObservedAt: string;
  usdInrRate: number;
  usdInrSource: string;
  usdInrObservedAt: string;
  observedAt: string;
  partial: true;
  missing: string[];
  sourceUrl: "https://xerof.com/payouts/india";
}

export interface DisburzRouteEstimate {
  estimatedInr: number;
  grossInr: number;
  netTokens: number;
  networkDeductionUsdt: number;
  feeFixedInr: number;
  feePercent: number;
  feeInr: number;
  rate: number;
  effectiveRate: number | null;
  minUsdt: number;
  maxUsdt: number | null;
  belowMinimum: boolean;
  aboveMaximum: boolean;
  providerName: string;
  observedAt: string;
  partial: true;
  missing: string[];
  sourceUrl: "https://disburz.money/usdt-to-inr-calculator";
}

export interface StablecoinInrRouteEstimates {
  asset: ExchangeAsset;
  network: string;
  amount: number;
  usdInr: UsdInrReference | null;
  stableUsd: StablecoinUsdBid | null;
  dashx: DashxRouteEstimate | null;
  xflow: XflowRouteEstimate | null;
  xerof: XerofRouteEstimate | null;
  disburz: DisburzRouteEstimate | null;
  generatedAt: string;
}

const round2 = (value: number) => Math.round(value * 100) / 100;
const round4 = (value: number) => Math.round(value * 10_000) / 10_000;
const rec = (value: unknown): Record<string, unknown> | null =>
  value !== null && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : null;
const num = (value: unknown): number | null => {
  if (typeof value === "number") return Number.isFinite(value) ? value : null;
  if (typeof value === "string" && value.trim()) {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : null;
  }
  return null;
};
const plausibleUsdInr = (rate: number | null): rate is number => rate !== null && rate >= 40 && rate <= 200;
const plausibleStableUsd = (rate: number | null): rate is number => rate !== null && rate >= 0.9 && rate <= 1.1;
const fresh = (timestampMs: number, nowMs: number, maxAgeMs: number) => {
  const age = nowMs - timestampMs;
  return Number.isFinite(timestampMs) && age >= -MAX_FUTURE_MS && age <= maxAgeMs;
};

const XEROF_PAIRS: readonly XerofPair[] = ["USDCUSD", "USDTUSD", "USDCEUR", "USDTEUR", "USDCGBP", "USDTGBP", "USDCCHF", "USDTCHF"];

/** Live Tier-1 liquidity desk quotes from XEROF's public pricing endpoint. Never throws. */
export async function xerofMarketRates(fetcher: typeof fetch = fetch, now?: Date): Promise<XerofMarketRates | null> {
  const load = async (): Promise<XerofMarketRates | null> => {
    try {
      const response = await fetcher(XEROF_RATES_URL, {
        method: "POST",
        headers: {
          accept: "application/json",
          "content-type": "application/json",
          "user-agent": PUBLIC_FEED_USER_AGENT,
        },
        body: "{}",
        signal: AbortSignal.timeout(FEED_TIMEOUT_MS),
        cache: "no-store",
        redirect: "error",
      });
      if (!response.ok) return null;
      const body = rec(await response.json());
      const rates = rec(body?.rates);
      const fetchedAt = typeof body?.fetched_at === "string" ? Date.parse(body.fetched_at) : NaN;
      if (!rates || !Number.isFinite(fetchedAt)) return null;
      const pairs: Partial<Record<XerofPair, XerofPairQuote>> = {};
      for (const pair of XEROF_PAIRS) {
        const entry = rec(rates[pair]);
        if (!entry) continue;
        const bid = num(entry.bid);
        const ask = num(entry.ask);
        const mid = num(entry.mid) ?? (bid !== null && ask !== null ? (bid + ask) / 2 : null);
        const isUsd = pair.endsWith("USD");
        const inRange = isUsd ? plausibleStableUsd(bid) && plausibleStableUsd(ask) : bid !== null && ask !== null && bid >= 0.4 && bid <= 2.5 && ask >= 0.4 && ask <= 2.5;
        if (bid === null || ask === null || mid === null || !inRange || bid > ask) continue;
        pairs[pair] = { bid, ask, mid };
      }
      if (!Object.keys(pairs).length) return null;
      return { pairs, observedAt: new Date(fetchedAt).toISOString(), sourceUrl: "https://xerof.com/pricing" };
    } catch {
      return null;
    }
  };
  const result = now || fetcher !== fetch ? await load() : await shared("xerof-market-rates", FRESH_MS, load);
  if (!result) return null;
  const nowMs = now?.getTime() ?? Date.now();
  return fresh(Date.parse(result.observedAt), nowMs, MAX_MARKET_AGE_MS) ? result : null;
}

/** Live JPMC RFQ USD/INR rate from Xflow's public pricing endpoint. Never throws. */
export async function xflowInrReference(fetcher: typeof fetch = fetch, now?: Date): Promise<XflowInrReference | null> {
  const nowMs = now?.getTime() ?? Date.now();
  const load = async (): Promise<XflowInrReference | null> => {
    try {
      const nowSec = Math.floor(nowMs / 1000);
      const endSec = nowSec - (nowSec % 120) - 120;
      const startSec = endSec - 3600;
      const url = `${XFLOW_FX_HISTORY_URL}?startTime=${startSec}&endTime=${endSec}&interval=120&fromCurrency=USD&toCurrency=INR&onlyXflowRates=true`;
      const response = await fetcher(url, {
        headers: { accept: "application/json", "user-agent": PUBLIC_FEED_USER_AGENT },
        signal: AbortSignal.timeout(FEED_TIMEOUT_MS),
        cache: "no-store",
        redirect: "error",
      });
      if (!response.ok) return null;
      const body = rec(await response.json());
      if (body?.fromCurrency !== "USD" || body?.toCurrency !== "INR" || !Array.isArray(body.jpmcRfqRates)) return null;
      let latest: { tsMs: number; rate: number } | null = null;
      for (const item of body.jpmcRfqRates) {
        const row = rec(item);
        const tsSec = num(row?.rateTimestamp);
        const rate = num(row?.midMarketRate);
        if (tsSec === null || !plausibleUsdInr(rate)) continue;
        const tsMs = tsSec < 1e11 ? tsSec * 1000 : tsSec;
        if (!latest || tsMs > latest.tsMs) latest = { tsMs, rate };
      }
      if (!latest) return null;
      return {
        rate: latest.rate,
        observedAt: new Date(latest.tsMs).toISOString(),
        source: "Xflow live JPMC RFQ USD/INR",
        sourceUrl: "https://www.xflowpay.com/pricing",
      };
    } catch {
      return null;
    }
  };
  const result = now || fetcher !== fetch ? await load() : await shared("xflow-inr-reference", XFLOW_FRESH_MS, load);
  if (!result) return null;
  return fresh(Date.parse(result.observedAt), nowMs, MAX_XFLOW_AGE_MS) ? result : null;
}

/** Live USDT/INR calculator rate & fee schedule from Disburz's public endpoint. Never throws. */
export async function disburzInrReference(fetcher: typeof fetch = fetch, now?: Date): Promise<DisburzInrReference | null> {
  const load = async (): Promise<DisburzInrReference | null> => {
    try {
      const response = await fetcher(DISBURZ_RATES_URL, {
        headers: { accept: "application/json", "user-agent": PUBLIC_FEED_USER_AGENT },
        signal: AbortSignal.timeout(FEED_TIMEOUT_MS),
        cache: "no-store",
        redirect: "error",
      });
      if (!response.ok) return null;
      const body = rec(await response.json());
      const updatedAt = typeof body?.updatedAt === "string" ? Date.parse(body.updatedAt) : NaN;
      if (!Number.isFinite(updatedAt) || !Array.isArray(body?.assets)) return null;
      const usdt = body.assets.map(rec).find((entry) => entry?.id === "USDT" && entry?.status === "live");
      if (!usdt) return null;
      const pricing = rec(usdt.pricing);
      const fee = rec(pricing?.fee);
      const dt = rec(pricing?.dt);
      const rate = num(pricing?.rate) ?? num(usdt.rate);
      const feeFixedInr = num(fee?.fixed);
      const feePercent = num(fee?.percent);
      const networkDeductionUsdt = dt?.type === "FIXED" ? num(dt?.value) : 0;
      const minUsdt = num(usdt.min) ?? 0;
      const maxUsdt = num(usdt.max);
      const minPayableInr = num(pricing?.min_payable);
      if (
        !plausibleUsdInr(rate) ||
        feeFixedInr === null ||
        feeFixedInr < 0 ||
        feePercent === null ||
        feePercent < 0 ||
        feePercent > 25 ||
        networkDeductionUsdt === null ||
        networkDeductionUsdt < 0
      ) {
        return null;
      }
      return {
        rate,
        feeFixedInr,
        feePercent,
        networkDeductionUsdt,
        minUsdt,
        maxUsdt,
        minPayableInr,
        providerName: typeof usdt.providerName === "string" && usdt.providerName.trim() ? usdt.providerName.trim() : "Trans Ramp",
        observedAt: new Date(updatedAt).toISOString(),
        sourceUrl: "https://disburz.money/usdt-to-inr-calculator",
      };
    } catch {
      return null;
    }
  };
  const result = now || fetcher !== fetch ? await load() : await shared("disburz-inr-reference", FRESH_MS, load);
  if (!result) return null;
  const nowMs = now?.getTime() ?? Date.now();
  return fresh(Date.parse(result.observedAt), nowMs, MAX_DISBURZ_AGE_MS) ? result : null;
}

/** Live public USDT/USD and USDC/USD market bids from Kraken so Railor never assumes 1:1 parity. */
export async function krakenStablecoinUsdBids(fetcher: typeof fetch = fetch, now?: Date): Promise<Partial<Record<ExchangeAsset, StablecoinUsdBid>>> {
  const nowIso = (now ?? new Date()).toISOString();
  const load = async (): Promise<Partial<Record<ExchangeAsset, StablecoinUsdBid>>> => {
    try {
      const response = await fetcher(KRAKEN_STABLE_USD_URL, {
        headers: { accept: "application/json", "user-agent": PUBLIC_FEED_USER_AGENT },
        signal: AbortSignal.timeout(FEED_TIMEOUT_MS),
        cache: "no-store",
        redirect: "error",
      });
      if (!response.ok) return {};
      const body = rec(await response.json());
      if (Array.isArray(body?.error) && body.error.length > 0) return {};
      const result = rec(body?.result);
      if (!result) return {};
      const out: Partial<Record<ExchangeAsset, StablecoinUsdBid>> = {};
      const extract = (asset: ExchangeAsset, keys: string[]) => {
        for (const key of keys) {
          const entry = rec(result[key]);
          if (!entry) continue;
          const bid = Array.isArray(entry.b) ? num(entry.b[0]) : null;
          const ask = Array.isArray(entry.a) ? num(entry.a[0]) : null;
          if (!plausibleStableUsd(bid) || (ask !== null && (!plausibleStableUsd(ask) || bid > ask))) continue;
          out[asset] = {
            asset,
            bid,
            ask,
            observedAt: nowIso,
            source: "Kraken public USD order book",
            sourceUrl: "https://docs.kraken.com/api/docs/rest-api/get-ticker-information",
          };
          return;
        }
      };
      extract("USDT", ["USDTZUSD", "USDTUSD"]);
      extract("USDC", ["USDCUSD", "USDCZUSD"]);
      return out;
    } catch {
      return {};
    }
  };
  return now || fetcher !== fetch ? load() : shared("kraken-stable-usd", FRESH_MS, load);
}

export interface StablecoinRouteEstimateDeps {
  fetcher?: typeof fetch;
  now?: Date;
  usdInr?: UsdInrReference | null;
}

/**
 * Computes transparent, partial-disclosed live INR reference estimates for
 * DashX, Xflow, XEROF and Disburz. Never assumes 1:1 stablecoin parity, never
 * invents unpublished fees, and isolates every upstream feed failure.
 */
export async function stablecoinInrRouteEstimates(
  asset: ExchangeAsset,
  network: string,
  amount: number,
  deps: StablecoinRouteEstimateDeps = {},
): Promise<StablecoinInrRouteEstimates> {
  const fetcher = deps.fetcher ?? fetch;
  const now = deps.now ?? new Date();
  const generatedAt = now.toISOString();
  const wantXerof = network === "ethereum";
  const wantDisburz = asset === "USDT" && network === "tron";

  const [wiseUsdInr, xflowRef, xerofRates, disburzRef, krakenBids] = await Promise.all([
    deps.usdInr !== undefined
      ? Promise.resolve(deps.usdInr)
      : midMarketRate("USD", "INR", deps.fetcher)
          .then((hit) => (hit ? { rate: hit.rate, source: "Wise's public rate (mid-market)", observedAt: hit.observedAt } : null))
          .then(async (hit) => hit ?? (await publicMidMarketRate("USD", "INR", fetcher, now))),
    xflowInrReference(fetcher, deps.now),
    xerofMarketRates(fetcher, deps.now),
    wantDisburz ? disburzInrReference(fetcher, deps.now) : Promise.resolve(null),
    krakenStablecoinUsdBids(fetcher, deps.now),
  ]);

  const usdInr: UsdInrReference | null =
    wiseUsdInr && plausibleUsdInr(wiseUsdInr.rate)
      ? wiseUsdInr
      : xflowRef
        ? { rate: xflowRef.rate, source: xflowRef.source, observedAt: xflowRef.observedAt }
        : null;

  const xerofUsdKey: XerofPair = asset === "USDT" ? "USDTUSD" : "USDCUSD";
  const xerofUsdPair = xerofRates?.pairs[xerofUsdKey] ?? null;
  const krakenBid = krakenBids[asset] ?? null;
  // Prefer Kraken's public market bid for general routes, falling back to XEROF's live Tier-1 bid; never assume 1:1.
  const stableUsd: StablecoinUsdBid | null =
    krakenBid ??
    (xerofUsdPair && xerofRates
      ? {
          asset,
          bid: xerofUsdPair.bid,
          ask: xerofUsdPair.ask,
          observedAt: xerofRates.observedAt,
          source: "XEROF live Tier-1 liquidity desk",
          sourceUrl: xerofRates.sourceUrl,
        }
      : null);

  let dashx: DashxRouteEstimate | null = null;
  if (amount > 0 && usdInr && stableUsd) {
    const grossUsd = amount * stableUsd.bid;
    const grossInr = round2(grossUsd * usdInr.rate);
    const settlementFeeUsd = round4(grossUsd * DASHX_FEE_RATE);
    const settlementFeeInr = round2(settlementFeeUsd * usdInr.rate);
    const firaFeeUsd = DASHX_STABLECOIN_FIRA_USD;
    const firaFeeInr = round2(firaFeeUsd * usdInr.rate);
    const netUsd = Math.max(0, grossUsd - settlementFeeUsd - firaFeeUsd);
    const estimatedInr = round2(netUsd * usdInr.rate);
    dashx = {
      estimatedInr,
      grossInr,
      settlementFeeUsd,
      settlementFeeInr,
      firaFeeUsd,
      firaFeeInr,
      totalFeeInr: round2(settlementFeeInr + firaFeeInr),
      effectiveRate: estimatedInr > 0 ? round4(estimatedInr / amount) : null,
      belowMinimum: netUsd <= 0,
      usdInrRate: usdInr.rate,
      usdInrSource: usdInr.source,
      usdInrObservedAt: usdInr.observedAt,
      stableUsdBid: stableUsd.bid,
      stableUsdSource: stableUsd.source,
      observedAt: usdInr.observedAt,
      partial: true,
      missing: [
        "DashX’s offshore stablecoin-to-USD conversion spread",
        "DashX’s settlement-time mid-market USD/INR rate",
        "Sender wallet network gas and applicable Indian income tax",
      ],
      sourceUrl: "https://dashx.xyz/pricing",
    };
  }

  let xflow: XflowRouteEstimate | null = null;
  const xflowFx = xflowRef ?? (usdInr ? { rate: usdInr.rate, observedAt: usdInr.observedAt, source: usdInr.source } : null);
  if (amount > 0 && xflowFx && stableUsd) {
    const grossUsd = round4(amount * stableUsd.bid);
    const grossInrBeforeFee = round2(grossUsd * xflowFx.rate);
    xflow = {
      grossInrBeforeFee,
      grossUsd,
      effectiveGrossRate: grossInrBeforeFee > 0 ? round4(grossInrBeforeFee / amount) : null,
      usdInrRate: xflowFx.rate,
      usdInrSource: xflowFx.source,
      usdInrObservedAt: xflowFx.observedAt,
      isXflowOwnRate: Boolean(xflowRef),
      stableUsdBid: stableUsd.bid,
      stableUsdSource: stableUsd.source,
      observedAt: xflowFx.observedAt,
      feeIncluded: false,
      partial: true,
      missing: [
        "Xflow’s stablecoin partner fee (quoted per platform partner; not published publicly)",
        "Offshore stablecoin-to-USD conversion spread",
        "Sender wallet network gas",
      ],
      sourceUrl: "https://www.xflowpay.com/pricing",
    };
  }

  let xerof: XerofRouteEstimate | null = null;
  if (wantXerof && amount > 0 && xerofUsdPair && xerofRates && usdInr) {
    const grossUsd = round4(amount * xerofUsdPair.bid);
    const brokerageFeeUsd = round4(grossUsd * XEROF_ENTRY_FEE_RATE);
    const thirdPartySurchargeUsd = round4(grossUsd * XEROF_THIRD_PARTY_SURCHARGE);
    const netUsd = Math.max(0, grossUsd - brokerageFeeUsd);
    const netUsdThirdParty = Math.max(0, grossUsd - brokerageFeeUsd - thirdPartySurchargeUsd);
    const estimatedInr = round2(netUsd * usdInr.rate);
    const estimatedInrThirdParty = round2(netUsdThirdParty * usdInr.rate);
    xerof = {
      estimatedInr,
      estimatedInrThirdParty,
      grossUsd,
      brokerageFeeUsd,
      brokerageFeeInr: round2(brokerageFeeUsd * usdInr.rate),
      thirdPartySurchargeUsd,
      thirdPartySurchargeInr: round2(thirdPartySurchargeUsd * usdInr.rate),
      netUsd: round4(netUsd),
      netUsdThirdParty: round4(netUsdThirdParty),
      effectiveRate: estimatedInr > 0 ? round4(estimatedInr / amount) : null,
      effectiveRateThirdParty: estimatedInrThirdParty > 0 ? round4(estimatedInrThirdParty / amount) : null,
      xerofBid: xerofUsdPair.bid,
      xerofObservedAt: xerofRates.observedAt,
      usdInrRate: usdInr.rate,
      usdInrSource: usdInr.source,
      usdInrObservedAt: usdInr.observedAt,
      observedAt: xerofRates.observedAt,
      partial: true,
      missing: [
        "XEROF’s live INR local-currency corridor pricing (quoted per payment in XEROF Online)",
        "Ethereum ERC-20 sender network gas",
      ],
      sourceUrl: "https://xerof.com/payouts/india",
    };
  }

  let disburz: DisburzRouteEstimate | null = null;
  if (wantDisburz && amount > 0 && disburzRef) {
    const netTokens = Math.max(0, amount - disburzRef.networkDeductionUsdt);
    const grossInr = round2(netTokens * disburzRef.rate);
    const feeInr = round2(disburzRef.feeFixedInr + grossInr * (disburzRef.feePercent / 100));
    const estimatedInr = round2(Math.max(0, grossInr - feeInr));
    const belowMinimum = amount < disburzRef.minUsdt || (disburzRef.minPayableInr !== null && estimatedInr < disburzRef.minPayableInr);
    const aboveMaximum = disburzRef.maxUsdt !== null && amount > disburzRef.maxUsdt;
    disburz = {
      estimatedInr: belowMinimum ? 0 : estimatedInr,
      grossInr,
      netTokens: round4(netTokens),
      networkDeductionUsdt: disburzRef.networkDeductionUsdt,
      feeFixedInr: disburzRef.feeFixedInr,
      feePercent: disburzRef.feePercent,
      feeInr,
      rate: disburzRef.rate,
      effectiveRate: !belowMinimum && estimatedInr > 0 ? round4(estimatedInr / amount) : null,
      minUsdt: disburzRef.minUsdt,
      maxUsdt: disburzRef.maxUsdt,
      belowMinimum,
      aboveMaximum,
      providerName: disburzRef.providerName,
      observedAt: disburzRef.observedAt,
      partial: true,
      missing: ["Sender Tron wallet network gas", "1% Indian VDA TDS and 31.2% VDA income tax"],
      sourceUrl: disburzRef.sourceUrl,
    };
  }

  return {
    asset,
    network,
    amount,
    usdInr,
    stableUsd,
    dashx,
    xflow,
    xerof,
    disburz,
    generatedAt,
  };
}
