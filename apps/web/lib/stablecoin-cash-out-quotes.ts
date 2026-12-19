import "server-only";
import { fillBids } from "./india-exchanges";
import {
  cashOutVenuesFor,
  venueDepositRestriction,
  type CashOutQuote,
  type CashOutResponse,
  type CashOutSide,
  type CashOutVenueQuote,
  type CashOutVenueSpec,
} from "./stablecoin-cash-out";
import type { ExchangeCashOutCurrency, Network, Stablecoin } from "./stablecoin-routes";
import { stablecoinPartnerQuotes } from "./stablecoin-partner-quotes";

type Result = Extract<CashOutResponse, { locked: false }>;
const cents = (value: number) => Math.round(value * 100) / 100;
const micro = (value: number) => Math.round(value * 10_000) / 10_000;
const USER_AGENT = "RailorBot/1.0 (+https://railor.dev)";

interface ParsedBook {
  levels: Array<[number, number]>;
  topOnly?: boolean;
  observedAt: string;
}

const rec = (v: unknown): Record<string, unknown> | null =>
  v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : null;

function tupleLevels(raw: unknown, dir: "desc" | "asc"): Array<[number, number]> {
  if (!Array.isArray(raw)) return [];
  const out: Array<[number, number]> = [];
  for (const row of raw) {
    if (!Array.isArray(row)) continue;
    const p = Number(row[0]), q = Number(row[1]);
    if (p > 0 && q > 0 && Number.isFinite(p) && Number.isFinite(q)) out.push([p, q]);
  }
  return out.sort((a, b) => (dir === "desc" ? b[0] - a[0] : a[0] - b[0]));
}

function objLevels(raw: unknown, priceKey: string, qtyKeys: string[], dir: "desc" | "asc"): Array<[number, number]> {
  if (!Array.isArray(raw)) return [];
  const out: Array<[number, number]> = [];
  for (const item of raw) {
    const o = rec(item);
    if (!o) continue;
    const p = Number(o[priceKey]);
    let q = Number.NaN;
    for (const k of qtyKeys) {
      if (o[k] !== undefined && o[k] !== null) {
        q = Number(o[k]);
        break;
      }
    }
    if (p > 0 && q > 0 && Number.isFinite(p) && Number.isFinite(q)) out.push([p, q]);
  }
  return out.sort((a, b) => (dir === "desc" ? b[0] - a[0] : a[0] - b[0]));
}

function inverseLevels(raw: unknown, dir: "desc" | "asc"): Array<[number, number]> {
  if (!Array.isArray(raw)) return [];
  const out: Array<[number, number]> = [];
  for (const row of raw) {
    if (!Array.isArray(row)) continue;
    const fiatPriceInStable = Number(row[0]);
    const fiatQty = Number(row[1]);
    if (fiatPriceInStable > 0 && fiatQty > 0 && Number.isFinite(fiatPriceInStable) && Number.isFinite(fiatQty)) {
      out.push([1 / fiatPriceInStable, fiatPriceInStable * fiatQty]);
    }
  }
  return out.sort((a, b) => (dir === "desc" ? b[0] - a[0] : a[0] - b[0]));
}

/** Walks ascending ask levels `[fiatPricePerToken, tokenQty]` spending `fiatAmount` to buy tokens. */
export function fillAsks(asks: Array<[number, number]>, fiatAmount: number): { tokens: number; spent: number; averagePrice: number; short: boolean } | null {
  if (!(fiatAmount > 0) || !asks.length) return null;
  let remainingFiat = fiatAmount;
  let tokens = 0;
  for (const [price, qty] of asks) {
    if (!(price > 0) || !(qty > 0)) continue;
    const levelFiat = price * qty;
    if (levelFiat >= remainingFiat) {
      tokens += remainingFiat / price;
      remainingFiat = 0;
      break;
    }
    tokens += qty;
    remainingFiat -= levelFiat;
  }
  if (!(tokens > 0)) return null;
  const spent = fiatAmount - remainingFiat;
  return { tokens, spent, averagePrice: spent / tokens, short: remainingFiat > 1e-6 };
}

function isoFrom(value: unknown, fallbackHeader: string | null): string {
  if (typeof value === "number" && Number.isFinite(value) && value > 0) {
    const ms = value < 1e11 ? value * 1000 : value;
    return new Date(ms).toISOString();
  }
  if (typeof value === "string" && value.trim()) {
    const num = Number(value);
    if (Number.isFinite(num) && num > 0) return new Date(num < 1e11 ? num * 1000 : num).toISOString();
    const parsed = Date.parse(value);
    if (Number.isFinite(parsed)) return new Date(parsed).toISOString();
  }
  return fallbackHeader ?? new Date().toISOString();
}

const UPBIT_ORDERBOOK_HOSTS: Partial<Record<ExchangeCashOutCurrency, string>> = {
  KRW: "https://api.upbit.com",
  SGD: "https://sg-api.upbit.com",
  IDR: "https://id-api.upbit.com",
  THB: "https://th-api.upbit.com",
};

async function fetchVenueBook(venue: CashOutVenueSpec, asset: Stablecoin, currency: ExchangeCashOutCurrency, side: CashOutSide): Promise<ParsedBook | null> {
  const a = asset.toUpperCase();
  const c = currency.toUpperCase();
  const al = asset.toLowerCase();
  const cl = currency.toLowerCase();
  const wantAsks = side === "buy";
  const dir = wantAsks ? "asc" : "desc";
  const init: RequestInit & { next?: { revalidate: number } } = {
    signal: AbortSignal.timeout(7_500),
    headers: { "User-Agent": USER_AGENT, Accept: "application/json" },
    next: { revalidate: 15 },
  };

  if (venue.slug === "kraken") {
    const res = await fetch(`https://api.kraken.com/0/public/Depth?pair=${a}${c}&count=100`, init);
    if (!res.ok) return null;
    const payload = await res.json() as { error?: unknown[]; result?: Record<string, { bids?: unknown; asks?: unknown }> };
    const book = Object.values(payload.result ?? {})[0];
    const raw = wantAsks ? book?.asks : book?.bids;
    if (payload.error?.length || !Array.isArray(raw)) return null;
    return { levels: tupleLevels(raw, dir), observedAt: res.headers.get("date") ?? new Date().toISOString() };
  }

  if (venue.slug === "coinbase") {
    const res = await fetch(`https://api.exchange.coinbase.com/products/${a}-${c}/book?level=2`, init);
    if (!res.ok) return null;
    const payload = rec(await res.json());
    const raw = wantAsks ? payload?.asks : payload?.bids;
    if (!Array.isArray(raw)) return null;
    return { levels: tupleLevels(raw, dir), observedAt: isoFrom(payload?.time, res.headers.get("date")) };
  }

  if (venue.slug === "bitvavo") {
    const res = await fetch(`https://api.bitvavo.com/v2/${a}-${c}/book?depth=50`, init);
    if (!res.ok) return null;
    const payload = rec(await res.json());
    const raw = wantAsks ? payload?.asks : payload?.bids;
    if (payload?.market !== `${a}-${c}` || !Array.isArray(raw)) return null;
    return { levels: tupleLevels(raw, dir), observedAt: res.headers.get("date") ?? new Date().toISOString() };
  }

  if (venue.slug === "gemini") {
    const res = await fetch(`https://api.gemini.com/v1/book/${al}${cl}?limit_bids=50&limit_asks=50`, init);
    if (!res.ok) return null;
    const payload = rec(await res.json());
    const raw = wantAsks ? payload?.asks : payload?.bids;
    const levels = objLevels(raw, "price", ["amount"], dir);
    if (!levels.length) return null;
    const firstTs = Array.isArray(raw) ? rec(raw[0])?.timestamp : undefined;
    return { levels, observedAt: isoFrom(firstTs, res.headers.get("date")) };
  }

  if (venue.slug === "binance") {
    const inverse = c === "EUR";
    const symbol = inverse ? `EUR${a}` : `${a}${c}`;
    const res = await fetch(`https://data-api.binance.vision/api/v3/depth?symbol=${symbol}&limit=100`, init);
    if (!res.ok) return null;
    const payload = rec(await res.json());
    if (typeof payload?.lastUpdateId !== "number") return null;
    // On inverse EURUSDC: selling USDC for EUR hits asks; buying USDC with EUR hits bids.
    const levels = inverse
      ? inverseLevels(wantAsks ? payload.bids : payload.asks, dir)
      : tupleLevels(wantAsks ? payload.asks : payload.bids, dir);
    if (!levels.length) return null;
    return { levels, observedAt: res.headers.get("date") ?? new Date().toISOString() };
  }

  if (venue.slug === "bitso") {
    const res = await fetch(`https://api.bitso.com/v3/order_book/?book=${al}_${cl}`, init);
    if (!res.ok) return null;
    const payload = rec(rec(await res.json())?.payload);
    const levels = objLevels(wantAsks ? payload?.asks : payload?.bids, "price", ["amount"], dir);
    if (!levels.length) return null;
    return { levels, observedAt: isoFrom(payload?.updated_at, res.headers.get("date")) };
  }

  if (venue.slug === "buda") {
    const res = await fetch(`https://www.buda.com/api/v2/markets/${al}-${cl}/order_book.json`, init);
    if (!res.ok) return null;
    const book = rec(rec(await res.json())?.order_book);
    const raw = wantAsks ? book?.asks : book?.bids;
    if (!Array.isArray(raw)) return null;
    return { levels: tupleLevels(raw, dir), observedAt: res.headers.get("date") ?? new Date().toISOString() };
  }

  if (venue.slug === "valr") {
    const res = await fetch(`https://api.valr.com/v1/public/${a}${c}/orderbook`, init);
    if (!res.ok) return null;
    const payload = rec(await res.json());
    const levels = objLevels(wantAsks ? payload?.Asks : payload?.Bids, "price", ["quantity"], dir);
    if (!levels.length) return null;
    return { levels, observedAt: isoFrom(payload?.LastChange, res.headers.get("date")) };
  }

  if (venue.slug === "luno") {
    const res = await fetch(`https://api.luno.com/api/1/orderbook_top?pair=${a}${c}`, init);
    if (!res.ok) return null;
    const payload = rec(await res.json());
    const levels = objLevels(wantAsks ? payload?.asks : payload?.bids, "price", ["volume"], dir);
    if (!levels.length) return null;
    return { levels, observedAt: isoFrom(payload?.timestamp, res.headers.get("date")) };
  }

  if (venue.slug === "coins-ph") {
    const res = await fetch(`https://api.pro.coins.ph/openapi/quote/v1/depth?symbol=${a}${c}&limit=50`, init);
    if (!res.ok) return null;
    const payload = rec(await res.json());
    const raw = wantAsks ? payload?.asks : payload?.bids;
    if (typeof payload?.lastUpdateId !== "number" || !Array.isArray(raw)) return null;
    return { levels: tupleLevels(raw, dir), observedAt: res.headers.get("date") ?? new Date().toISOString() };
  }

  if (venue.slug === "indodax") {
    const res = await fetch(`https://indodax.com/api/orderbook/${al}${cl}`, init);
    if (!res.ok) return null;
    const data = rec(rec(await res.json())?.data);
    const levels = objLevels(wantAsks ? data?.ask : data?.bid, "price", [`${al}_volume`, "usdt_volume", "usdc_volume"], dir);
    if (!levels.length) return null;
    return { levels, observedAt: res.headers.get("date") ?? new Date().toISOString() };
  }

  if (venue.slug === "bitkub") {
    const res = await fetch(`https://api.bitkub.com/api/v3/market/depth?sym=${a}_${c}&lmt=50`, init);
    if (!res.ok) return null;
    const payload = rec(await res.json());
    const result = rec(payload?.result);
    const raw = wantAsks ? result?.asks : result?.bids;
    if (payload?.error !== 0 || !Array.isArray(raw)) return null;
    return { levels: tupleLevels(raw, dir), observedAt: res.headers.get("date") ?? new Date().toISOString() };
  }

  if (venue.slug === "independent-reserve") {
    const res = await fetch(`https://api.independentreserve.com/Public/GetOrderBook?primaryCurrencyCode=${al}&secondaryCurrencyCode=${cl}`, init);
    if (!res.ok) return null;
    const payload = rec(await res.json());
    const levels = objLevels(wantAsks ? payload?.SellOrders : payload?.BuyOrders, "Price", ["Volume"], dir);
    if (!levels.length) return null;
    return { levels, observedAt: isoFrom(payload?.CreatedTimestampUtc, res.headers.get("date")) };
  }

  if (venue.slug === "btc-markets") {
    const res = await fetch(`https://api.btcmarkets.net/v3/markets/${a}-${c}/orderbook`, init);
    if (!res.ok) return null;
    const payload = rec(await res.json());
    const raw = wantAsks ? payload?.asks : payload?.bids;
    if (payload?.marketId !== `${a}-${c}` || !Array.isArray(raw)) return null;
    return { levels: tupleLevels(raw, dir), observedAt: res.headers.get("date") ?? new Date().toISOString() };
  }

  if (venue.slug === "coinjar") {
    const res = await fetch(`https://data.exchange.coinjar.com/products/${a}${c}/book?level=2`, init);
    if (!res.ok) return null;
    const payload = rec(await res.json());
    const raw = wantAsks ? payload?.asks : payload?.bids;
    if (!Array.isArray(raw)) return null;
    return { levels: tupleLevels(raw, dir), observedAt: res.headers.get("date") ?? new Date().toISOString() };
  }

  if (venue.slug === "upbit") {
    if (c !== "KRW" && a !== "USDT") return null;
    const host = UPBIT_ORDERBOOK_HOSTS[currency];
    if (!host) return null;
    const res = await fetch(`${host}/v1/orderbook?markets=${c}-${a}`, init);
    if (!res.ok) return null;
    const arr = await res.json();
    const first = Array.isArray(arr) ? rec(arr[0]) : null;
    const levels = objLevels(first?.orderbook_units, wantAsks ? "ask_price" : "bid_price", [wantAsks ? "ask_size" : "bid_size"], dir);
    if (!levels.length) return null;
    return { levels, observedAt: isoFrom(first?.timestamp, res.headers.get("date")) };
  }

  if (venue.slug === "bithumb") {
    const res = await fetch(`https://api.bithumb.com/public/orderbook/${a}_${c}`, init);
    if (!res.ok) return null;
    const payload = rec(await res.json());
    const data = rec(payload?.data);
    if (payload?.status !== "0000") return null;
    const levels = objLevels(wantAsks ? data?.asks : data?.bids, "price", ["quantity"], dir);
    if (!levels.length) return null;
    return { levels, observedAt: isoFrom(data?.timestamp, res.headers.get("date")) };
  }

  if (venue.slug === "coinone") {
    const res = await fetch(`https://api.coinone.co.kr/public/v2/orderbook/${c}/${a}`, init);
    if (!res.ok) return null;
    const payload = rec(await res.json());
    if (payload?.result !== "success") return null;
    const levels = objLevels(wantAsks ? payload.asks : payload.bids, "price", ["qty"], dir);
    if (!levels.length) return null;
    return { levels, observedAt: isoFrom(payload.timestamp, res.headers.get("date")) };
  }

  if (venue.slug === "bitoasis") {
    const res = await fetch(`https://api.bitoasis.net/v1/exchange/order-book/${a}-${c}`, init);
    if (!res.ok) return null;
    const payload = rec(await res.json());
    const levels = objLevels(wantAsks ? payload?.asks : payload?.bids, "price", ["amount"], dir);
    if (!levels.length) return null;
    return { levels, observedAt: res.headers.get("date") ?? new Date().toISOString() };
  }

  if (venue.slug === "max-maicoin") {
    const res = await fetch(`https://max-api.maicoin.com/api/v2/depth?market=${al}${cl}&limit=50`, init);
    if (!res.ok) return null;
    const payload = rec(await res.json());
    const raw = wantAsks ? payload?.asks : payload?.bids;
    if (!Array.isArray(raw)) return null;
    return { levels: tupleLevels(raw, dir), observedAt: isoFrom(payload?.timestamp, res.headers.get("date")) };
  }

  if (venue.slug === "quidax") {
    const res = await fetch(`https://app.quidax.io/api/v1/markets/${al}${cl}/depth`, init);
    if (!res.ok) return null;
    const data = rec(rec(await res.json())?.data);
    const raw = wantAsks ? data?.asks : data?.bids;
    if (!Array.isArray(raw)) return null;
    return { levels: tupleLevels(raw, dir), observedAt: isoFrom(data?.timestamp, res.headers.get("date")) };
  }

  if (venue.slug === "bybit") {
    const res = await fetch(`https://api.bybit.com/v5/market/orderbook?category=spot&symbol=${a}${c}&limit=50`, init);
    if (!res.ok) return null;
    const payload = rec(await res.json());
    const result = rec(payload?.result);
    const raw = wantAsks ? result?.a : result?.b;
    if (payload?.retCode !== 0 || !Array.isArray(raw)) return null;
    return { levels: tupleLevels(raw, dir), observedAt: isoFrom(result?.ts, res.headers.get("date")) };
  }

  if (venue.slug === "foxbit") {
    const res = await fetch(`https://api.foxbit.com.br/rest/v3/markets/${al}${cl}/orderbook`, init);
    if (!res.ok) return null;
    const payload = rec(await res.json());
    const raw = wantAsks ? payload?.asks : payload?.bids;
    if (!Array.isArray(raw)) return null;
    return { levels: tupleLevels(raw, dir), observedAt: isoFrom(payload?.timestamp, res.headers.get("date")) };
  }

  if (venue.slug === "ndax") {
    if (a !== "USDC" || c !== "CAD") return null;
    const res = await fetch("https://api.ndax.io:8443/AP/GetL2Snapshot?OMSId=1&InstrumentId=90&Depth=50", init);
    if (!res.ok) return null;
    const rows = await res.json();
    if (!Array.isArray(rows)) return null;
    const targetSide = wantAsks ? 1 : 0;
    const levels: Array<[number, number]> = [];
    let ts: unknown;
    for (const row of rows) {
      if (!Array.isArray(row) || row[9] !== targetSide) continue;
      const p = Number(row[6]), q = Number(row[8]);
      if (p > 0 && q > 0 && Number.isFinite(p) && Number.isFinite(q)) {
        levels.push([p, q]);
        if (ts === undefined) ts = row[2];
      }
    }
    if (!levels.length) return null;
    levels.sort((x, y) => (dir === "desc" ? y[0] - x[0] : x[0] - y[0]));
    return { levels, observedAt: isoFrom(ts, res.headers.get("date")) };
  }

  return null;
}

async function quoteVenue(venue: CashOutVenueSpec, asset: Stablecoin, network: Network, destination: ExchangeCashOutCurrency, amount: number, side: CashOutSide): Promise<CashOutVenueQuote> {
  const rail = venue.rails[destination]!;
  const takerRate = rail.takerRate ?? venue.takerRate;
  const feesUrl = rail.feesUrl ?? venue.feesUrl;
  const base: Omit<CashOutVenueQuote, "quote" | "reason"> = {
    slug: venue.slug,
    name: venue.name,
    method: rail.method,
    availability: rail.availability,
    timing: rail.timing,
    minimum: rail.minimum,
    takerRate,
    depthKind: venue.depthKind,
    feesUrl,
    tradeUrl: venue.tradeUrl(asset, destination),
    ...(rail.withdrawalFeeUnpublished ? { withdrawalFeeUnpublished: true } : {}),
  };

  const restriction = venueDepositRestriction(venue, asset, network, destination);
  if (restriction) return { ...base, quote: null, reason: restriction };
  if (side === "sell" && amount < venue.minTrade) {
    return { ...base, quote: null, reason: `${venue.name} requires at least ${venue.minTrade} ${asset} per order.` };
  }

  try {
    const book = await fetchVenueBook(venue, asset, destination, side);
    if (!book || !book.levels.length) return { ...base, quote: null, reason: `${venue.name}’s order book is temporarily unavailable.` };

    if (side === "buy") {
      const fill = book.topOnly
        ? { tokens: amount / book.levels[0]![0], spent: amount, averagePrice: book.levels[0]![0], short: false }
        : fillAsks(book.levels, amount);
      if (!fill || fill.short) return { ...base, quote: null, reason: `${venue.name}’s visible asks can’t fill this amount right now.` };
      const grossTokens = micro(fill.tokens);
      const tradingFee = micro(grossTokens * takerRate);
      const netTokens = micro(grossTokens - tradingFee);
      if (netTokens < venue.minTrade) {
        return { ...base, quote: null, reason: `${venue.name} requires at least ${venue.minTrade} ${asset} per order.` };
      }
      return {
        ...base,
        quote: {
          gross: grossTokens,
          tradingFee,
          withdrawalFee: 0,
          payout: netTokens,
          averagePrice: fill.averagePrice,
          observedAt: book.observedAt,
        },
      };
    }

    const fill = book.topOnly
      ? { filled: amount, gross: cents(amount * book.levels[0]![0]), averagePrice: book.levels[0]![0], bestBid: book.levels[0]![0], short: false }
      : fillBids(book.levels, amount);
    if (!fill || fill.short) return { ...base, quote: null, reason: `${venue.name}’s visible bids can’t fill this amount right now.` };

    const tradingFee = cents(fill.gross * takerRate);
    const withdrawalAmount = cents(fill.gross - tradingFee);
    const withdrawalFee = cents(rail.flatFee + withdrawalAmount * (rail.feeRate ?? 0));
    const payout = cents(withdrawalAmount - withdrawalFee);
    if (withdrawalAmount < rail.minimum || payout <= 0) {
      return { ...base, quote: null, reason: `The sale falls below the ${rail.minimum} ${destination} withdrawal minimum.` };
    }
    const quote: CashOutQuote = {
      gross: fill.gross,
      tradingFee,
      withdrawalFee,
      payout,
      averagePrice: fill.averagePrice,
      observedAt: book.observedAt,
    };
    return { ...base, quote };
  } catch {
    return { ...base, quote: null, reason: `${venue.name}’s order book is temporarily unavailable.` };
  }
}

export async function stablecoinCashOutQuote(asset: Stablecoin, network: Network, destination: ExchangeCashOutCurrency, amount: number, side: CashOutSide = "sell"): Promise<Result> {
  const specs = cashOutVenuesFor(destination);
  const [settled, partnerVenues] = await Promise.all([
    specs.length ? Promise.all(specs.map((spec) => quoteVenue(spec, asset, network, destination, amount, side))) : Promise.resolve([]),
    stablecoinPartnerQuotes(asset, network, destination, amount, side),
  ]);
  const venues = [...settled, ...partnerVenues].sort((a, b) => {
    if (a.quote && !b.quote) return -1;
    if (!a.quote && b.quote) return 1;
    if (a.quote && b.quote) return b.quote.payout - a.quote.payout;
    return a.name.localeCompare(b.name);
  });

  const best = venues.find((v) => v.quote !== null);
  if (best?.quote) return { locked: false, side, quote: best.quote, venues };
  if (!venues.length) return { locked: false, side, quote: null, reason: `No live exchange venues configured for ${destination}.`, venues: [] };
  const kraken = venues.find((v) => v.slug === "kraken");
  return { locked: false, side, quote: null, reason: kraken?.reason ?? venues[0]?.reason ?? "Order books are temporarily unavailable.", venues };
}
