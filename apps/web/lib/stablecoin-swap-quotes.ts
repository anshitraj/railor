import "server-only";
import { TOKENS, type Network, type Stablecoin } from "./stablecoin-routes";

export interface SwapQuote {
  dex: "Jupiter";
  network: "solana";
  fromAsset: Stablecoin;
  toAsset: "EURC";
  inAmount: number;
  outAmount: number;
  effectiveRate: number;
  priceImpactPct: number | null;
  routeLabels: string[];
  observedAt: string;
  sourceUrl: string;
}

const DECIMALS = 1_000_000; // USDC, USDT and EURC on Solana all use 6 decimals.

/**
 * Live on-chain Solana swap quote via Jupiter's public quote API for USDC/USDT -> EURC.
 * Verified live HTTP 200 on 2026-11-29.
 */
export async function liveEurcSwapQuote(asset: Stablecoin, network: Network, amount: number, fetcher: typeof fetch = fetch): Promise<SwapQuote | null> {
  if (network !== "solana" || !(amount > 0) || !Number.isFinite(amount)) return null;
  const inputMint = TOKENS[asset].addresses.solana;
  const outputMint = TOKENS.EURC.addresses.solana;
  if (!inputMint || !outputMint) return null;
  const rawIn = Math.round(amount * DECIMALS);
  if (!(rawIn > 0)) return null;

  try {
    const params = new URLSearchParams({
      inputMint,
      outputMint,
      amount: String(rawIn),
      slippageBps: "50",
    });
    const res = await fetcher(`https://lite-api.jup.ag/swap/v1/quote?${params}`, {
      signal: AbortSignal.timeout(4_500),
      headers: { Accept: "application/json", "User-Agent": "RailorBot/1.0 (+https://railor.dev)" },
      cache: "no-store",
    });
    if (!res.ok) return null;
    const data = await res.json() as {
      inputMint?: string;
      outputMint?: string;
      inAmount?: string;
      outAmount?: string;
      priceImpactPct?: string;
      routePlan?: Array<{ swapInfo?: { label?: string } }>;
    };
    if (data.inputMint !== inputMint || data.outputMint !== outputMint) return null;
    const outRaw = Number(data.outAmount);
    if (!Number.isFinite(outRaw) || !(outRaw > 0)) return null;
    const outAmount = Math.round((outRaw / DECIMALS) * 10_000) / 10_000;
    const impact = data.priceImpactPct !== undefined ? Number(data.priceImpactPct) : Number.NaN;
    const routeLabels = [...new Set((data.routePlan ?? []).map((step) => step.swapInfo?.label).filter((v): v is string => Boolean(v)))];
    return {
      dex: "Jupiter",
      network: "solana",
      fromAsset: asset,
      toAsset: "EURC",
      inAmount: amount,
      outAmount,
      effectiveRate: outAmount / amount,
      priceImpactPct: Number.isFinite(impact) ? impact * 100 : null,
      routeLabels,
      observedAt: new Date().toISOString(),
      sourceUrl: "https://jup.ag/",
    };
  } catch {
    return null;
  }
}
