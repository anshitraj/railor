import "server-only";
import { swapTokenAddress, type Network, type Stablecoin, type SwapAsset } from "./stablecoin-routes";

export type { SwapAsset };

export interface SwapQuote {
  dex: "Jupiter" | "KyberSwap";
  network: Network;
  fromAsset: SwapAsset;
  toAsset: SwapAsset;
  inAmount: number;
  outAmount: number;
  effectiveRate: number;
  priceImpactPct: number | null;
  gasUsd?: number | null;
  routeLabels: string[];
  observedAt: string;
  sourceUrl: string;
}

const DECIMALS = 1_000_000; // USDC, USDT and EURC on Solana, Ethereum, Base, Arbitrum, OP Mainnet, Polygon and Avalanche all use 6 decimals.
export const KYBERSWAP_CHAINS: Partial<Record<Network, string>> = {
  ethereum: "ethereum",
  base: "base",
  arbitrum: "arbitrum",
  optimism: "optimism",
  polygon: "polygon",
  avalanche: "avalanche",
};

/**
 * Live on-chain swap quotes across USDC, USDT, and EURC (e.g. USDC -> EURC, USDC -> USDT, EURC -> USDC):
 *   - Solana via Jupiter public quote API (verified HTTP 200)
 *   - Ethereum, Base, Arbitrum, OP Mainnet, Polygon & Avalanche via KyberSwap public aggregator API (verified HTTP 200)
 */
export async function liveStablecoinSwapQuote(
  fromAsset: SwapAsset,
  toAsset: SwapAsset,
  network: Network,
  amount: number,
  fetcher: typeof fetch = fetch,
): Promise<SwapQuote | null> {
  if (!(amount > 0) || !Number.isFinite(amount) || fromAsset === toAsset) return null;
  const inputAddr = swapTokenAddress(fromAsset, network);
  const outputAddr = swapTokenAddress(toAsset, network);
  if (!inputAddr || !outputAddr) return null;
  const rawIn = Math.round(amount * DECIMALS);
  if (!(rawIn > 0)) return null;

  if (network === "solana") {
    try {
      const params = new URLSearchParams({
        inputMint: inputAddr,
        outputMint: outputAddr,
        amount: String(rawIn),
        slippageBps: "50",
      });
      const res = await fetcher(`https://lite-api.jup.ag/swap/v1/quote?${params}`, {
        signal: AbortSignal.timeout(6_500),
        headers: { Accept: "application/json", "User-Agent": "RailorBot/1.0 (+https://railor.dev)" },
        cache: "no-store",
      });
      if (!res.ok) return null;
      const data = await res.json() as {
        inputMint?: string;
        outputMint?: string;
        outAmount?: string;
        priceImpactPct?: string;
        routePlan?: Array<{ swapInfo?: { label?: string } }>;
      };
      if (data.inputMint !== inputAddr || data.outputMint !== outputAddr) return null;
      const outRaw = Number(data.outAmount);
      if (!Number.isFinite(outRaw) || !(outRaw > 0)) return null;
      const outAmount = Math.round((outRaw / DECIMALS) * 10_000) / 10_000;
      const impact = data.priceImpactPct !== undefined ? Number(data.priceImpactPct) : Number.NaN;
      const routeLabels = [...new Set((data.routePlan ?? []).map((step) => step.swapInfo?.label).filter((v): v is string => Boolean(v)))];
      return {
        dex: "Jupiter",
        network: "solana",
        fromAsset,
        toAsset,
        inAmount: amount,
        outAmount,
        effectiveRate: Math.round((outAmount / amount) * 1_000_000) / 1_000_000,
        priceImpactPct: Number.isFinite(impact) ? Math.round(impact * 100 * 10_000) / 10_000 : null,
        routeLabels,
        observedAt: new Date().toISOString(),
        sourceUrl: "https://jup.ag/",
      };
    } catch {
      return null;
    }
  }

  const kyberChain = KYBERSWAP_CHAINS[network];
  if (!kyberChain) return null;
  try {
    const params = new URLSearchParams({
      tokenIn: inputAddr,
      tokenOut: outputAddr,
      amountIn: String(rawIn),
    });
    const res = await fetcher(`https://aggregator-api.kyberswap.com/${kyberChain}/api/v1/routes?${params}`, {
      signal: AbortSignal.timeout(6_500),
      headers: { Accept: "application/json", "User-Agent": "RailorBot/1.0 (+https://railor.dev)" },
      cache: "no-store",
    });
    if (!res.ok) return null;
    const body = await res.json() as {
      code?: number;
      data?: {
        routeSummary?: {
          tokenIn?: string;
          tokenOut?: string;
          amountOut?: string;
          amountInUsd?: string;
          amountOutUsd?: string;
          gasUsd?: string;
          route?: Array<Array<{ exchange?: string }>>;
        };
      };
    };
    const summary = body.data?.routeSummary;
    if (body.code !== 0 || !summary) return null;
    if (summary.tokenIn?.toLowerCase() !== inputAddr.toLowerCase() || summary.tokenOut?.toLowerCase() !== outputAddr.toLowerCase()) return null;
    const outRaw = Number(summary.amountOut);
    if (!Number.isFinite(outRaw) || !(outRaw > 0)) return null;
    const outAmount = Math.round((outRaw / DECIMALS) * 10_000) / 10_000;
    const inUsd = Number(summary.amountInUsd);
    const outUsd = Number(summary.amountOutUsd);
    const gasUsd = summary.gasUsd !== undefined && Number.isFinite(Number(summary.gasUsd)) ? Math.round(Number(summary.gasUsd) * 100) / 100 : null;
    const priceImpactPct = Number.isFinite(inUsd) && inUsd > 0 && Number.isFinite(outUsd) && outUsd > 0
      ? Math.max(0, Math.round(((1 - outUsd / inUsd) * 100) * 10_000) / 10_000)
      : null;
    const routeLabels = [...new Set((summary.route ?? []).flatMap((leg) => leg.map((hop) => hop.exchange)).filter((v): v is string => Boolean(v)))];
    return {
      dex: "KyberSwap",
      network,
      fromAsset,
      toAsset,
      inAmount: amount,
      outAmount,
      effectiveRate: Math.round((outAmount / amount) * 1_000_000) / 1_000_000,
      priceImpactPct,
      gasUsd,
      routeLabels,
      observedAt: new Date().toISOString(),
      sourceUrl: `https://kyberswap.com/swap/${kyberChain}`,
    };
  } catch {
    return null;
  }
}

/** Backwards-compatible helper for USDC/USDT -> EURC live DEX quotes. */
export async function liveEurcSwapQuote(asset: Stablecoin, network: Network, amount: number, fetcher: typeof fetch = fetch): Promise<SwapQuote | null> {
  return liveStablecoinSwapQuote(asset, "EURC", network, amount, fetcher);
}
