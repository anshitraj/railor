import { NextResponse } from "next/server";
import { consumeLimit, requestIdentity } from "../../../../lib/rate-limit";
import { liveEurcSwapQuote } from "../../../../lib/stablecoin-swap-quotes";
import { NETWORKS, type Network } from "../../../../lib/stablecoin-routes";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Live Solana DEX quote (Jupiter) for USDT/USDC -> EURC. */
export async function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  const asset = params.get("asset")?.toUpperCase();
  const network = params.get("network") ?? "";
  const dest = params.get("dest")?.toUpperCase();
  const amount = Number(params.get("amount"));
  if ((asset !== "USDT" && asset !== "USDC") || dest !== "EURC" || !Object.hasOwn(NETWORKS, network) || !(amount > 0) || amount > 10_000_000) {
    return NextResponse.json({ error: "Pick USDT or USDC, a supported network, EURC destination and an amount above zero." }, { status: 400 });
  }
  const allowed = await consumeLimit("stablecoin-swap", requestIdentity(request), 60, 60_000);
  if (!allowed) return NextResponse.json({ error: "Too many quote checks. Try again in a minute." }, { status: 429 });

  const quote = await liveEurcSwapQuote(asset, network as Network, amount);
  return NextResponse.json({ quote }, { headers: { "Cache-Control": "private, no-store" } });
}
