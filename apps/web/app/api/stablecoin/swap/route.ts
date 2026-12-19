import { NextResponse } from "next/server";
import { consumeLimit, requestIdentity } from "../../../../lib/rate-limit";
import { liveStablecoinSwapQuote } from "../../../../lib/stablecoin-swap-quotes";
import { isSwapAsset, NETWORKS, type Network } from "../../../../lib/stablecoin-routes";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Live DEX quote (Jupiter on Solana, KyberSwap on EVM chains) for stablecoin pairs. */
export async function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  const from = (params.get("from") ?? params.get("asset"))?.toUpperCase() ?? "";
  const to = (params.get("to") ?? params.get("dest"))?.toUpperCase() ?? "";
  const network = params.get("network") ?? "";
  const amount = Number(params.get("amount"));
  if (!isSwapAsset(from) || !isSwapAsset(to) || from === to || !Object.hasOwn(NETWORKS, network) || !(amount > 0) || amount > 10_000_000) {
    return NextResponse.json({ error: "Pick two different tokens (USDT, USDC, or EURC), a supported network, and an amount above zero." }, { status: 400 });
  }
  const allowed = await consumeLimit("stablecoin-swap", requestIdentity(request), 60, 60_000);
  if (!allowed) return NextResponse.json({ error: "Too many quote checks. Try again in a minute." }, { status: 429 });

  const quote = await liveStablecoinSwapQuote(from, to, network as Network, amount);
  return NextResponse.json({ quote }, { headers: { "Cache-Control": "private, no-store" } });
}
