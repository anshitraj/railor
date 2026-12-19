import { NextResponse, after } from "next/server";
import { settleInrReference } from "@railor/core";
import { getDb, recordQuoteSnapshots } from "@railor/database";
import { getSession } from "../../../lib/auth";
import { consumeLimit, requestIdentity } from "../../../lib/rate-limit";
import { indiaExchangeQuotes } from "../../../lib/india-exchange-quotes";
import { stablecoinCashOutQuote } from "../../../lib/stablecoin-cash-out-quotes";
import type { CashOutSide } from "../../../lib/stablecoin-cash-out";
import { NETWORKS, hasSettleInrRoute, isExchangeCashOutCurrency, type Network } from "../../../lib/stablecoin-routes";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Live sell (off-ramp) and buy (on-ramp) estimates from public exchange data.
 * INR uses Indian exchange order books; 24 global fiat currencies use live
 * multi-exchange order books and published local bank rail fees.
 */
export async function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  const asset = params.get("asset")?.toUpperCase();
  const network = params.get("network") ?? "";
  const amount = Number(params.get("amount"));
  const destination = params.get("dest")?.toUpperCase() ?? "INR";
  const side: CashOutSide = params.get("side")?.toLowerCase() === "buy" ? "buy" : "sell";
  const fresh = params.get("fresh") === "1" || params.get("fresh") === "true";
  if (destination !== "INR" && !isExchangeCashOutCurrency(destination)) {
    return NextResponse.json({ error: "Pick a supported bank currency." }, { status: 400 });
  }
  if ((asset !== "USDT" && asset !== "USDC") || !Object.hasOwn(NETWORKS, network) || !(amount > 0) || amount > 10_000_000) {
    return NextResponse.json({ error: "Pick USDT or USDC, a network and an amount above zero." }, { status: 400 });
  }
  const session = await getSession();
  const org = session?.organization?.id ?? null;
  const allowed = await consumeLimit("stablecoin", org ? `org:${org}` : requestIdentity(request), org ? 120 : 30, 60_000);
  if (!allowed) return NextResponse.json({ error: "Too many price checks. Try again in a minute." }, { status: 429 });

  if (isExchangeCashOutCurrency(destination)) {
    if (!session) return NextResponse.json({ locked: true }, { headers: { "Cache-Control": "private, no-store" } });
    const result = await stablecoinCashOutQuote(asset, network as Network, destination, amount, side);
    if (side === "sell" && result.venues?.some((v) => v.quote !== null)) {
      const snaps = result.venues.filter((v) => v.quote !== null).map((v) => ({
        sourceCurrency: asset,
        destinationCurrency: destination,
        amount,
        profile: "personal",
        providerSlug: v.slug,
        providerName: v.name,
        category: "transfer" as const,
        basis: "live_public",
        rate: v.quote!.averagePrice,
        fee: Math.round((v.quote!.tradingFee + v.quote!.withdrawalFee) * 100) / 100,
        feeCurrency: destination,
        recipientAmount: v.quote!.payout,
        midMarketRate: null,
        sourceUrl: v.feesUrl,
      }));
      try { after(async () => { await recordQuoteSnapshots(await getDb(), snaps).catch(() => undefined); }); } catch { /* outside request */ }
    }
    return NextResponse.json(result, { headers: { "Cache-Control": "private, no-store" } });
  }

  const [{ quotes, reference }, settle] = await Promise.all([
    fresh ? indiaExchangeQuotes(asset, network as Network, amount, { fresh: true }) : indiaExchangeQuotes(asset, network as Network, amount),
    session && asset === "USDT" && hasSettleInrRoute(asset, network as Network) ? settleInrReference() : null,
  ]);
  if (!session) {
    return NextResponse.json({
      locked: true,
      exchanges: quotes
        .map(({ slug, name, support, status }) => ({ slug, name, support, status }))
        .sort((a, b) => a.name.localeCompare(b.name)),
    }, { headers: { "Cache-Control": "private, no-store" } });
  }
  return NextResponse.json({ locked: false, exchanges: quotes, reference, ...(settle ? { settle } : {}) }, { headers: { "Cache-Control": "private, no-store" } });
}
