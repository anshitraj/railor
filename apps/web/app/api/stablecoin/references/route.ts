import { NextResponse } from "next/server";
import { stablecoinInrRouteEstimates } from "@railor/core";
import { consumeLimit, requestIdentity } from "../../../../lib/rate-limit";
import { NETWORKS, TOKENS, type Network } from "../../../../lib/stablecoin-routes";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Live public pricing references for non-exchange stablecoin-to-INR routes
 * (DashX, Xflow, XEROF, Disburz). Every figure uses live public market feeds
 * and published provider fee schedules without assuming 1:1 stablecoin parity.
 */
export async function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  const asset = params.get("asset")?.toUpperCase();
  const network = params.get("network") ?? "";
  const amount = Number(params.get("amount"));
  if (
    (asset !== "USDT" && asset !== "USDC") ||
    !Object.hasOwn(NETWORKS, network) ||
    !TOKENS[asset].addresses[network as Network] ||
    !(amount > 0) ||
    amount > 10_000_000
  ) {
    return NextResponse.json({ error: "Pick USDT or USDC on an issued network and an amount above zero." }, { status: 400 });
  }
  const allowed = await consumeLimit("stablecoin-references", requestIdentity(request), 60, 60_000);
  if (!allowed) {
    return NextResponse.json({ error: "Too many price checks. Try again in a minute." }, { status: 429 });
  }
  const estimates = await stablecoinInrRouteEstimates(asset, network, amount);
  return NextResponse.json(estimates, { headers: { "Cache-Control": "private, no-store" } });
}
