import { fxTicker, publicMidMarketRate } from "@railor/core";
import { ApiError, snake } from "../../../lib/api-auth";
import { GATEWAY_KYC } from "../../../lib/gateway-kyc";
import {
  GATEWAYS_CHECKED,
  GATEWAY_MARKETS,
  gatewayDetailTags,
  gatewayListTags,
  methodLabel,
  paymentMethods,
  quotePayments,
  rateText,
  settlementFor,
  type GatewayMarket,
  type GatewayMethod,
} from "../../../lib/gateways";
import { siteOrigin } from "../../../lib/seo";
import { v1Route } from "../../../lib/v1";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MARKET_CODES = Object.keys(GATEWAY_MARKETS) as GatewayMarket[];
const MAX_AMOUNT = 10_000_000;

interface ResolvedFxRate {
  pair: string;
  rate: number;
  source: string | null;
  observed_at: string | null;
}

async function resolveMidRate(from: string, to: string): Promise<ResolvedFxRate | null> {
  if (from === to) return { pair: `${from}/${to}`, rate: 1, source: null, observed_at: null };
  try {
    const live = (await fxTicker([[from, to]])).find(
      (entry) => entry.from === from && entry.to === to && Number.isFinite(entry.rate) && entry.rate > 0,
    );
    if (live) {
      return {
        pair: `${from}/${to}`,
        rate: live.rate,
        source: "Wise public mid-market rate",
        observed_at: live.observedAt,
      };
    }
  } catch {
    // Fall through to independent daily mid-market reference sources.
  }
  const daily = await publicMidMarketRate(from, to);
  if (daily && Number.isFinite(daily.rate) && daily.rate > 0) {
    return {
      pair: `${from}/${to}`,
      rate: daily.rate,
      source: daily.source,
      observed_at: daily.observedAt,
    };
  }
  return null;
}

/**
 * GET /v1/gateways?market=US&paid=USD&amount=200[&method=card]
 *
 * Public comparison of merchant payment gateways and Merchants of Record across
 * all 16 supported markets, using published first-party fee schedules and live
 * mid-market FX for cross-currency settlements. Free, with or without an API key.
 */
export const GET = v1Route("/v1/gateways", "GET", async (_context, request) => {
  const query = new URL(request.url).searchParams;
  const pick = (...names: string[]) =>
    names.map((name) => query.get(name)).find((value) => value !== null && value.trim() !== "")?.trim() ?? undefined;

  const rawMarket = (pick("market") ?? "US").toUpperCase();
  if (!(rawMarket in GATEWAY_MARKETS)) {
    throw new ApiError(
      400,
      "invalid_request",
      `Unsupported market "${rawMarket}". Supported markets: ${MARKET_CODES.join(", ")}.`,
    );
  }
  const market = rawMarket as GatewayMarket;
  const marketMeta = GATEWAY_MARKETS[market];
  const own = marketMeta.currency;

  const paid = (pick("paid") ?? own ?? "USD").toUpperCase();
  if (!/^[A-Z]{3}$/.test(paid)) {
    throw new ApiError(400, "invalid_request", "paid must be a 3-letter ISO 4217 currency code.");
  }

  const rawAmount = pick("amount");
  const amount = rawAmount === undefined ? 200 : Number(rawAmount);
  if (!Number.isFinite(amount) || amount <= 0 || amount > MAX_AMOUNT) {
    throw new ApiError(400, "invalid_request", `amount must be a positive number up to ${MAX_AMOUNT.toLocaleString("en-US")}.`);
  }

  const foreign = paid !== own;
  const availableMethods = paymentMethods(market, paid);
  const allowedMethods: GatewayMethod[] = foreign ? availableMethods : marketMeta.methods;
  const rawMethod = pick("method")?.toLowerCase();
  const method = (rawMethod ?? availableMethods[0]!) as GatewayMethod;
  if (!allowedMethods.includes(method)) {
    throw new ApiError(
      400,
      "invalid_request",
      `Unsupported method "${rawMethod}" for ${market} (${paid}). Allowed: ${allowedMethods.join(", ")}.`,
    );
  }

  const needMid = foreign;
  const needUsd = own !== "USD";
  const sameCrossPair = needMid && needUsd && paid === "USD";

  let midRateInfo: ResolvedFxRate | null = null;
  let usdRateInfo: ResolvedFxRate | null = null;

  if (sameCrossPair) {
    const sharedRate = await resolveMidRate("USD", own);
    midRateInfo = sharedRate;
    usdRateInfo = sharedRate;
  } else {
    const [mid, usd] = await Promise.all([
      needMid ? resolveMidRate(paid, own) : Promise.resolve({ pair: `${own}/${own}`, rate: 1, source: null, observed_at: null }),
      needUsd ? resolveMidRate("USD", own) : Promise.resolve({ pair: "USD/USD", rate: 1, source: null, observed_at: null }),
    ]);
    midRateInfo = mid;
    usdRateInfo = usd;
  }

  const midRate = midRateInfo?.rate ?? 0;
  const usdRate = usdRateInfo?.rate ?? 0;

  const warnings: string[] = [];
  if (needMid && !midRateInfo) {
    warnings.push(`Live mid-market rate for ${paid}/${own} is unavailable; cross-currency totals are omitted rather than estimated.`);
  }
  if (needUsd && !usdRateInfo && !sameCrossPair) {
    warnings.push(`Live mid-market rate for USD/${own} is unavailable; gateway totals cannot be converted accurately.`);
  }

  const quotes = quotePayments({ market, paid, amount, method, midRate, usdRate });
  const origin = siteOrigin();

  return {
    body: {
      object: "gateway_comparison",
      market,
      market_label: marketMeta.label,
      currency: own,
      paid,
      amount,
      method,
      method_label: methodLabel(method, market),
      available_methods: availableMethods.map((m) => ({ id: m, label: methodLabel(m, market) })),
      checked_at: GATEWAYS_CHECKED,
      fx_rates: {
        paid_to_currency: needMid ? midRateInfo : null,
        usd_to_currency: needUsd ? usdRateInfo : null,
      },
      warnings,
      markets: MARKET_CODES.map((code) => ({
        code,
        label: GATEWAY_MARKETS[code].label,
        currency: GATEWAY_MARKETS[code].currency,
        methods: GATEWAY_MARKETS[code].methods,
        default_amounts: GATEWAY_MARKETS[code].amounts,
      })),
      gateways: quotes.map((quote) => {
        const kyc = GATEWAY_KYC[quote.gateway.id] ?? null;
        return {
          id: quote.gateway.id,
          name: quote.gateway.name,
          market: quote.gateway.market,
          kind: quote.gateway.kind,
          website: quote.gateway.website,
          gross: quote.gross,
          fee: quote.fee,
          tax: quote.tax,
          tax_pct: quote.gateway.taxPct,
          tax_name: quote.gateway.taxName ?? null,
          conversion_cost: quote.conversionCost,
          payout_cost: quote.payoutCost,
          net: quote.net,
          complete: quote.complete,
          rate: quote.rate ? snake({ ...quote.rate }) : null,
          rate_label: quote.rate ? rateText(quote.rate, own, paid) : null,
          conversion: quote.conversion,
          settlement: settlementFor(quote.gateway, foreign),
          settlement_detail: quote.gateway.settlement,
          limits: quote.gateway.limits ?? [],
          tags: gatewayListTags(quote, market, foreign).map((tag) => ({
            label: tag.label,
            tone: tag.tone,
            heading: tag.heading,
            detail: tag.detail,
            ...(tag.extra ? { extra: tag.extra } : {}),
          })),
          detail_tags: gatewayDetailTags(quote, market, foreign).map((tag) => ({
            label: tag.label,
            tone: tag.tone,
            heading: tag.heading,
            detail: tag.detail,
            ...(tag.extra ? { extra: tag.extra } : {}),
          })),
          kyc: kyc
            ? {
                chips: kyc.chips,
                documents: kyc.documents,
                review: kyc.review ?? null,
                url: kyc.url,
              }
            : null,
          offer: quote.gateway.offer ?? null,
          note: quote.gateway.note ?? null,
          payout: quote.gateway.payout ?? null,
          restriction: quote.gateway.restriction ?? null,
          sources: quote.gateway.sources,
        };
      }),
      attribution: { text: "Gateway fees by Railor", url: `${origin}/prices` },
    },
  };
}, { anonymous: true });
