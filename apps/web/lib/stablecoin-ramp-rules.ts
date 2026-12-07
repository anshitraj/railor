/**
 * Stablecoin off-ramp prices: what selling USDT or USDC for local money pays
 * on a public exchange order book, at the sizes a business sells. Pure, so the
 * daily job and the tests read the books the same way.
 *
 * Every figure is the book walked for the exact amount, so a large sale shows
 * the price it would really get, not the best bid. A book too thin to fill the
 * amount gives no figure at all.
 */

export type RampAsset = "USDT" | "USDC";
export type BookLevel = [price: number, size: number];

export interface RampFill {
  /** Local currency received for the whole amount, after the fees `fee` names. */
  recipient: number;
  /** Average price per token before fees. */
  averagePrice: number;
  bestBid: number;
}

/** Sells `amount` tokens into the bids, best first, then takes `feeRate` off. Null when the book can't absorb it. */
export function walkBids(bids: BookLevel[], amount: number, feeRate = 0): RampFill | null {
  const clean = bids.filter(([p, q]) => Number.isFinite(p) && Number.isFinite(q) && p > 0 && q > 0).sort((a, b) => b[0] - a[0]);
  if (!clean.length || !(amount > 0)) return null;
  let left = amount;
  let gross = 0;
  for (const [price, qty] of clean) {
    const take = Math.min(left, qty);
    gross += take * price;
    left -= take;
    if (left <= 1e-9) break;
  }
  if (left > 1e-9) return null;
  const recipient = Math.round(gross * (1 - feeRate) * 100) / 100;
  return { recipient, averagePrice: gross / amount, bestBid: clean[0]![0] };
}

/** Bitso's public order book: `{ payload: { bids: [{ price, amount }] } }`. */
export function parseBitsoBids(json: unknown): BookLevel[] {
  const bids = (json as { payload?: { bids?: Array<{ price?: string; amount?: string }> } })?.payload?.bids;
  if (!Array.isArray(bids)) return [];
  return bids.map((b) => [Number(b.price), Number(b.amount)] as BookLevel).filter(([p, q]) => p > 0 && q > 0);
}

/** Bitso's published taker fee for one book, from its public `available_books` list. Null when the book isn't there. */
export function parseBitsoTakerFee(json: unknown, book: string): number | null {
  const books = (json as { payload?: Array<{ book?: string; fees?: { flat_rate?: { taker?: string } } }> })?.payload;
  const row = Array.isArray(books) ? books.find((b) => b.book === book) : undefined;
  const fee = Number(row?.fees?.flat_rate?.taker);
  return Number.isFinite(fee) && fee >= 0 && fee < 0.05 ? fee : null;
}

/** Coins.ph PRO's public depth: `{ bids: [["price", "qty"]] }`. */
export function parseCoinsPhBids(json: unknown): BookLevel[] {
  const bids = (json as { bids?: Array<[string, string]> })?.bids;
  if (!Array.isArray(bids)) return [];
  return bids.map(([p, q]) => [Number(p), Number(q)] as BookLevel).filter(([p, q]) => p > 0 && q > 0);
}

/** How far a sale lands below mid-market, in bps: the ramp's whole cost, spread and fees together. */
export function rampSpreadBps(amount: number, recipient: number, mid: number): number {
  if (!(amount > 0) || !(mid > 0)) return 0;
  return Math.round((1 - recipient / (amount * mid)) * 10_000);
}
