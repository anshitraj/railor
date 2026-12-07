import "server-only";
import { midMarketRate } from "@railor/core";
import { getDb, quoteSnapshots } from "@railor/database";
import { indiaExchangeQuotes } from "./india-exchange-quotes";
import { parseBitsoBids, parseBitsoTakerFee, parseCoinsPhBids, walkBids, type BookLevel, type RampAsset } from "./stablecoin-ramp-rules";

/**
 * The daily stablecoin off-ramp snapshot: selling USDT and USDC for INR, MXN
 * and PHP at 1,000, 10,000 and 100,000 tokens, on public exchange books.
 * Stored beside the transfer snapshots (source currency = the token), so
 * Sunday watches a ramp corridor exactly as it watches a transfer corridor.
 *
 * INR: Indian exchanges, after each one's published trading fee, GST and
 *      withdrawal fee; the 1% TDS is left in, since it is a tax credit, not a cost.
 * MXN: Bitso's USDT/MXN book, after its published taker fee.
 * PHP: Coins.ph PRO's books, before trading fees (not published openly).
 */

export const RAMP_AMOUNTS = [1_000, 10_000, 100_000] as const;
export const RAMP_MARKETS: Array<{ asset: RampAsset; fiat: string }> = [
  { asset: "USDT", fiat: "INR" }, { asset: "USDC", fiat: "INR" },
  { asset: "USDT", fiat: "MXN" },
  { asset: "USDT", fiat: "PHP" }, { asset: "USDC", fiat: "PHP" },
];

const UA = "RailorBot/1.0 (+https://www.railor.xyz/bot)";
const TIMEOUT_MS = 8_000;

export interface RampQuote {
  asset: RampAsset;
  fiat: string;
  amount: number;
  slug: string;
  name: string;
  recipient: number;
  basis: "exchange_net" | "exchange_gross";
  sourceUrl: string;
}

async function getJson(url: string, fetcher: typeof fetch): Promise<unknown> {
  const response = await fetcher(url, { headers: { "user-agent": UA, accept: "application/json" }, signal: AbortSignal.timeout(TIMEOUT_MS), cache: "no-store" });
  if (!response.ok) throw new Error(`${new URL(url).host} answered ${response.status}`);
  return response.json();
}

function fromBook(asset: RampAsset, fiat: string, slug: string, name: string, bids: BookLevel[], feeRate: number | null, sourceUrl: string): RampQuote[] {
  return RAMP_AMOUNTS.flatMap((amount) => {
    const fill = walkBids(bids, amount, feeRate ?? 0);
    return fill ? [{ asset, fiat, amount, slug, name, recipient: fill.recipient, basis: feeRate === null ? "exchange_gross" as const : "exchange_net" as const, sourceUrl }] : [];
  });
}

async function india(asset: RampAsset): Promise<RampQuote[]> {
  const out: RampQuote[] = [];
  for (const amount of RAMP_AMOUNTS) {
    // The network only decides deposit support; prices are the same on every one.
    const { quotes } = await indiaExchangeQuotes(asset, "polygon", amount);
    for (const q of quotes) {
      if (q.status !== "priced" || !q.breakdown || !q.fill || q.fill.short) continue;
      out.push({ asset, fiat: "INR", amount, slug: q.slug, name: q.name, recipient: Math.round((q.breakdown.inBank + q.breakdown.tds) * 100) / 100, basis: "exchange_net", sourceUrl: q.live?.source.url ?? "" });
    }
  }
  return out;
}

async function bitso(asset: RampAsset, fetcher: typeof fetch): Promise<RampQuote[]> {
  const book = `${asset.toLowerCase()}_mxn`;
  const [depth, books] = await Promise.all([
    getJson(`https://api.bitso.com/v3/order_book/?book=${book}&aggregate=true`, fetcher),
    getJson("https://api.bitso.com/v3/available_books/", fetcher),
  ]);
  return fromBook(asset, "MXN", "bitso", "Bitso", parseBitsoBids(depth), parseBitsoTakerFee(books, book), "https://bitso.com/fees");
}

async function coinsPh(asset: RampAsset, fetcher: typeof fetch): Promise<RampQuote[]> {
  const depth = await getJson(`https://api.pro.coins.ph/openapi/quote/v1/depth?symbol=${asset}PHP&limit=100`, fetcher);
  return fromBook(asset, "PHP", "coins-ph", "Coins.ph", parseCoinsPhBids(depth), null, "https://pro.coins.ph");
}

/** Every ramp quote Railor can read today. A market that fails is reported, never guessed. */
export async function rampQuotes(fetcher: typeof fetch = fetch): Promise<{ quotes: RampQuote[]; failed: string[] }> {
  const failed: string[] = [];
  const quotes: RampQuote[] = [];
  for (const { asset, fiat } of RAMP_MARKETS) {
    try {
      quotes.push(...(fiat === "INR" ? await india(asset) : fiat === "MXN" ? await bitso(asset, fetcher) : await coinsPh(asset, fetcher)));
    } catch (error) {
      failed.push(`${asset}-${fiat}: ${error instanceof Error ? error.message.slice(0, 120) : "unknown"}`);
    }
  }
  return { quotes, failed };
}

/** Prices every ramp market and keeps today's figures. Returns how many it stored. */
export async function recordRampSnapshots(fetcher: typeof fetch = fetch, now = new Date()): Promise<{ recorded: number; failed: string[] }> {
  const { quotes, failed } = await rampQuotes(fetcher);
  const mids = new Map<string, number | null>();
  for (const fiat of new Set(quotes.map((q) => q.fiat))) mids.set(fiat, (await midMarketRate("USD", fiat))?.rate ?? null);
  const day = now.toISOString().slice(0, 10);
  const values = quotes.map((q) => ({
    observedOn: day,
    sourceCurrency: q.asset,
    destinationCurrency: q.fiat,
    amount: q.amount.toFixed(2),
    profile: "business",
    providerSlug: q.slug,
    providerName: q.name,
    category: "stablecoin_exchange",
    basis: q.basis,
    rate: (q.recipient / q.amount).toFixed(10),
    recipientAmount: q.recipient.toFixed(2),
    midMarketRate: mids.get(q.fiat)?.toFixed(10) ?? null,
    sourceUrl: q.sourceUrl.slice(0, 500) || null,
    observedAt: now,
  }));
  if (!values.length) return { recorded: 0, failed };
  const db = await getDb();
  await db.insert(quoteSnapshots).values(values).onConflictDoNothing();
  return { recorded: values.length, failed };
}
