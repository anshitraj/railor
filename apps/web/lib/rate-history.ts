import { officialHistory } from "@railor/core/official-rates";

export const HISTORY_RANGES = { bank: [7, 30, 90, 365], stablecoin: [7, 30, 90] } as const;
export type HistoryDays = (typeof HISTORY_RANGES.bank)[number];
export type HistoryRequest = { mode: "bank" | "stablecoin"; from: string; to: string; provider?: string; network?: string; days?: HistoryDays; forecast?: boolean };
export type HistoryPoint = { date: string; rate: number | null };
export type RateHistory = { from: string; to: string; start: string; end: string; source: string; sourceUrl: string; note: string; points: HistoryPoint[] };

const DAY = 86_400_000;
const COINS: Record<string, string> = { USDT: "tether", USDC: "usd-coin", EURC: "euro-coin" };
const positive = (value: unknown): value is number => typeof value === "number" && Number.isFinite(value) && value > 0;
const dateOf = (time: number) => new Date(time).toISOString().slice(0, 10);

/** Daily market observations on the requested UTC dates, with gaps preserved. */
export async function loadRateHistory(request: HistoryRequest, fetcher: typeof fetch = fetch, now = new Date()): Promise<RateHistory> {
  const days = request.days ?? 7;
  const end = dateOf(now.getTime());
  const startMs = Date.parse(end) - (days - 1) * DAY;
  const start = dateOf(startMs);
  const slots = Array.from({ length: days }, (_, index) => dateOf(startMs + index * DAY));
  const dates = new Set(slots);
  const finish = (rates: Map<string, number>, source: string, sourceUrl: string, note: string): RateHistory => ({
    from: request.from, to: request.to, start, end, source, sourceUrl, note,
    points: slots.map((date) => ({ date, rate: rates.get(date) ?? null })),
  });
  const json = async (url: string): Promise<unknown> => {
    const response = await fetcher(url, { signal: AbortSignal.timeout(10_000), headers: { accept: "application/json" }, cache: "no-store" });
    if (!response.ok) throw new Error("Historical rates are temporarily unavailable.");
    return response.json();
  };
  const daily = (observations: Array<[number, number]>) => {
    const values = new Map<string, number>();
    for (const [stamp, price] of observations.sort((a, b) => a[0] - b[0])) {
      if (!Number.isFinite(stamp) || stamp < startMs || stamp > now.getTime() || !positive(price)) continue;
      values.set(dateOf(stamp), price);
    }
    return values;
  };

  if (request.mode === "bank") {
    const params = new URLSearchParams({ from: start, to: end, base: request.from, quotes: request.to });
    const frankfurterRes = await fetcher(`https://api.frankfurter.dev/v2/rates?${params}`, {
      signal: AbortSignal.timeout(4500), headers: { accept: "application/json" }, cache: "no-store",
    }).catch(() => null);
    const unsupportedByFrankfurter = frankfurterRes?.status === 404 || frankfurterRes?.status === 422;
    const rows = frankfurterRes?.ok ? await frankfurterRes.json().catch(() => null) : null;
    const values = new Map<string, number>();
    if (Array.isArray(rows)) for (const row of rows) {
      if (row && dates.has(row.date) && row.base === request.from && row.quote === request.to && positive(row.rate)) values.set(row.date, row.rate);
    }
    // Preserve gaps in a valid series. Use one central bank for the entire
    // series if the primary endpoint is down or lacks this pair.
    if (values.size === 0) {
      const bank = await officialHistory(request.from, request.to, start, end, fetcher);
      if (bank) return finish(bank.rates, bank.source + " daily reference rates", bank.url,
        "Railor calculated these rates from daily observations published free of charge by " + bank.source +
        ". Fees are excluded. Days without observations remain empty.");
      if (!unsupportedByFrankfurter && !Array.isArray(rows)) throw new Error("Historical rates are temporarily unavailable.");
    }
    // Avoid multiplying an upstream outage into dozens of CDN requests.
    if (values.size === 0 && (unsupportedByFrankfurter || (Array.isArray(rows) && rows.length === 0))) {
      const fromCode = request.from.toLowerCase();
      const toCode = request.to.toLowerCase();
      const stride = days > 90 ? 7 : days > 30 ? 3 : 1;
      // Forecasts need consecutive weekday observations. Keep the lighter chart sampling elsewhere.
      const sampleDates = request.forecast && days === 90
        ? slots.filter(date => new Date(date).getUTCDay() % 6 !== 0)
        : slots.filter((_, idx) => idx % stride === 0 || idx === slots.length - 1);
      const fallback = new Map<string, number>();
      for (let i = 0; i < sampleDates.length; i += 6) {
        const batch = sampleDates.slice(i, i + 6);
        await Promise.all(batch.map(async (d) => {
          try {
            const body = await json(`https://cdn.jsdelivr.net/npm/@fawazahmed0/currency-api@${d}/v1/currencies/${fromCode}.json`) as Record<string, unknown>;
            const rate = (body[fromCode] as Record<string, unknown> | undefined)?.[toCode];
            if (body.date === d && positive(rate)) fallback.set(d, rate);
          } catch { /* preserve gaps for dates without a published snapshot */ }
        }));
      }
      if (fallback.size > 0) {
        return finish(fallback, "Public daily reference rates", "https://github.com/fawazahmed0/exchange-api", "Daily mid-market snapshots for currencies outside Frankfurter coverage, excluding provider fees. Missing dates remain empty.");
      }
    }
    return finish(values, "Frankfurter daily reference rates", "https://frankfurter.dev/", "Reference rates, excluding provider fees. Dates without a published observation remain empty.");
  }

  let exchangeUnavailable = false;
  if (request.to === "INR" && (request.provider === "coindcx" || request.provider === "wazirx")) {
    const coindcx = request.provider === "coindcx";
    try {
      const url = coindcx
        ? `https://api.coindcx.com/market_data/candles?${new URLSearchParams({ pair: `I-${request.from}_INR`, interval: "1d", limit: String(days), startTime: String(startMs), endTime: String(now.getTime()) })}`
        : `https://api.wazirx.com/sapi/v1/klines?${new URLSearchParams({ symbol: `${request.from.toLowerCase()}inr`, interval: "1d", limit: String(days), startTime: String(startMs / 1000), endTime: String(Math.floor(now.getTime() / 1000)) })}`;
      const rows = await json(url);
      const prices: Array<[number, number]> = Array.isArray(rows) ? rows.flatMap((row) => {
        const time = coindcx ? row?.time : Array.isArray(row) ? row[0] * 1000 : NaN;
        const rate = coindcx ? row?.close : Array.isArray(row) ? row[4] : null;
        return typeof time === "number" && positive(rate) ? [[time, rate] as [number, number]] : [];
      }) : [];
      const values = daily(prices);
      if (values.size) return finish(values, `${coindcx ? "CoinDCX" : "WazirX"} daily candles`, coindcx ? "https://docs.coindcx.com/#candles" : "https://docs.wazirx.com/#kline-candlestick-data", "Daily market close before fees and tax; today’s candle may change. Market prices do not include network or deposit availability.");
    } catch { /* Keep a useful market reference when the selected exchange has no history. */ }
    exchangeUnavailable = true;
  }

  if (request.provider === "binance" && request.to !== "INR" && request.to !== "EURC") {
    try {
      const inverse = request.to === "EUR";
      const symbol = inverse ? `EUR${request.from}` : `${request.from}${request.to}`;
      const rows = await json(`https://data-api.binance.vision/api/v3/klines?${new URLSearchParams({ symbol, interval: "1d", limit: String(days) })}`);
      const prices: Array<[number, number]> = Array.isArray(rows) ? rows.flatMap((row) => {
        if (!Array.isArray(row)) return [];
        const time = Number(row[0]);
        const close = Number(row[4]);
        const rate = inverse && positive(close) ? 1 / close : close;
        return Number.isFinite(time) && positive(rate) ? [[time, rate] as [number, number]] : [];
      }) : [];
      const values = daily(prices);
      if (values.size) return finish(values, "Binance daily candles", "https://www.binance.com/en/markets/overview", "Daily spot close before fees and tax; today’s candle may change.");
    } catch { /* fall back to CoinGecko market reference */ }
    exchangeUnavailable = true;
  }

  if (request.provider === "kraken" && request.to !== "INR" && request.to !== "EURC") {
    try {
      const since = Math.floor(startMs / 1000);
      const body = await json(`https://api.kraken.com/0/public/OHLC?${new URLSearchParams({ pair: `${request.from}${request.to}`, interval: "1440", since: String(since) })}`) as { error?: unknown[]; result?: Record<string, unknown> };
      const series = !body.error?.length && body.result ? Object.entries(body.result).find(([k]) => k !== "last")?.[1] : null;
      const prices: Array<[number, number]> = Array.isArray(series) ? series.flatMap((row) => {
        if (!Array.isArray(row)) return [];
        const time = Number(row[0]) * 1000;
        const rate = Number(row[4]);
        return Number.isFinite(time) && positive(rate) ? [[time, rate] as [number, number]] : [];
      }) : [];
      const values = daily(prices);
      if (values.size) return finish(values, "Kraken daily candles", "https://www.kraken.com/prices", "Daily spot close before fees and tax; today’s candle may change.");
    } catch { /* fall back to CoinGecko market reference */ }
    exchangeUnavailable = true;
  }

  if (!COINS[request.from] || !/^[A-Z]{3,4}$/.test(request.to)) throw new Error("Historical rates are not available for this pair.");
  const market = async (coin: string, currency: string) => {
    const body = await json(`https://api.coingecko.com/api/v3/coins/${COINS[coin]}/market_chart?${new URLSearchParams({ vs_currency: currency, days: String(days) })}`);
    const rows = body && typeof body === "object" && "prices" in body ? body.prices : [];
    return Array.isArray(rows) ? rows.filter((row): row is [number, number] => Array.isArray(row) && typeof row[0] === "number" && positive(row[1])) : [];
  };
  const targetVs = request.to === "EURC" ? "eur" : request.to.toLowerCase();
  const [fromPrices, toPrices] = await Promise.all([market(request.from, targetVs), request.to === "EURC" ? market("EURC", "eur") : Promise.resolve(null)]);
  // Match hourly observation buckets; never divide prices observed on different days/hours.
  const eurc = new Map(toPrices?.map(([time, rate]) => [Math.floor(time / 3_600_000), rate]));
  const prices: Array<[number, number]> = fromPrices.flatMap(([time, rate]) => {
    if (!toPrices) return [[time, rate]];
    const denominator = eurc.get(Math.floor(time / 3_600_000));
    return denominator ? [[time, rate / denominator]] : [];
  });
  return finish(daily(prices), "CoinGecko market reference", "https://www.coingecko.com/", `${exchangeUnavailable ? "Exchange history unavailable. " : ""}Last observed market rate each day, before fees and tax. Network-independent reference, not a provider or DEX quote; today may change.`);
}
