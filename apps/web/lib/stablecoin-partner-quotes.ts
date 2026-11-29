import "server-only";
import type { CashOutSide, CashOutVenueQuote } from "./stablecoin-cash-out";
import type { ExchangeCashOutCurrency, Network, Stablecoin } from "./stablecoin-routes";

const cents = (v: number) => Math.round(v * 100) / 100;
const micro = (v: number) => Math.round(v * 10_000) / 10_000;
const USER_AGENT = "RailorBot/1.0 (+https://railor.dev)";

const MOONPAY_CODE: Record<Stablecoin, Partial<Record<Network, string>>> = {
  USDC: { ethereum: "usdc", base: "usdc_base", arbitrum: "usdc_arbitrum", optimism: "usdc_optimism", polygon: "usdc_polygon", avalanche: "usdc_cchain", solana: "usdc_sol" },
  USDT: { ethereum: "usdt", solana: "usdt_sol", tron: "usdt_trx" },
};

const TRANSAK_NET: Partial<Record<Network, string>> = {
  ethereum: "ethereum",
  base: "base",
  arbitrum: "arbitrum",
  optimism: "optimism",
  polygon: "polygon",
  avalanche: "avaxcchain",
  solana: "solana",
  tron: "tron",
};

/**
 * Optional partner-key live quotes for MoonPay (MOONPAY_API_KEY) and Transak (TRANSAK_API_KEY).
 * Zero network calls when env keys are unset.
 */
export async function stablecoinPartnerQuotes(
  asset: Stablecoin,
  network: Network,
  currency: ExchangeCashOutCurrency,
  amount: number,
  side: CashOutSide,
  fetcher: typeof fetch = fetch,
): Promise<CashOutVenueQuote[]> {
  const moonpayKey = process.env.MOONPAY_API_KEY?.trim();
  const transakKey = process.env.TRANSAK_API_KEY?.trim();
  if (!moonpayKey && !transakKey) return [];

  const tasks: Array<Promise<CashOutVenueQuote | null>> = [];

  if (moonpayKey) {
    const code = MOONPAY_CODE[asset][network];
    if (code) {
      tasks.push((async () => {
        try {
          const endpoint = side === "buy"
            ? `https://api.moonpay.com/v3/currencies/${code}/buy_quote?${new URLSearchParams({ baseCurrencyAmount: String(amount), baseCurrencyCode: currency.toLowerCase(), apiKey: moonpayKey })}`
            : `https://api.moonpay.com/v3/currencies/${code}/sell_quote?${new URLSearchParams({ baseCurrencyAmount: String(amount), quoteCurrencyCode: currency.toLowerCase(), apiKey: moonpayKey })}`;
          const res = await fetcher(endpoint, { signal: AbortSignal.timeout(4_500), headers: { Accept: "application/json", "User-Agent": USER_AGENT }, cache: "no-store" });
          if (!res.ok) return null;
          const data = await res.json() as {
            quoteCurrencyAmount?: number;
            quoteCurrencyPrice?: number;
            feeAmount?: number;
            networkFeeAmount?: number;
            extraFeeAmount?: number;
          };
          const payout = Number(data.quoteCurrencyAmount);
          const price = Number(data.quoteCurrencyPrice);
          if (!Number.isFinite(payout) || !(payout > 0)) return null;
          const fee = Number(data.feeAmount ?? 0) + Number(data.extraFeeAmount ?? 0);
          const netFee = Number(data.networkFeeAmount ?? 0);
          const avgPrice = Number.isFinite(price) && price > 0 ? price : (side === "buy" ? amount / payout : payout / amount);
          return {
            slug: "moonpay",
            name: "MoonPay",
            method: side === "buy" ? "Bank transfer / card on-ramp" : "Bank transfer / Visa Direct",
            availability: "Eligible MoonPay personal accounts in supported jurisdictions",
            timing: "Minutes to 2 business days",
            minimum: 20,
            takerRate: 0.01,
            depthKind: "top",
            feesUrl: "https://support.moonpay.com/customers/docs/moonpay-fees",
            tradeUrl: side === "buy" ? "https://www.moonpay.com/buy" : "https://www.moonpay.com/sell",
            quote: {
              gross: side === "buy" ? micro(amount / avgPrice) : cents(payout + fee + netFee),
              tradingFee: side === "buy" ? micro(Math.max(0, amount / avgPrice - payout)) : cents(fee),
              withdrawalFee: side === "buy" ? 0 : cents(netFee),
              payout: side === "buy" ? micro(payout) : cents(payout),
              averagePrice: avgPrice,
              observedAt: new Date().toISOString(),
            },
          } satisfies CashOutVenueQuote;
        } catch {
          return null;
        }
      })());
    }
  }

  if (transakKey) {
    const net = TRANSAK_NET[network];
    if (net) {
      tasks.push((async () => {
        try {
          const params = new URLSearchParams({
            partnerApiKey: transakKey,
            fiatCurrency: currency,
            cryptoCurrency: asset,
            isBuyOrSell: side === "buy" ? "BUY" : "SELL",
            network: net,
            ...(side === "buy" ? { fiatAmount: String(amount) } : { cryptoAmount: String(amount) }),
          });
          const res = await fetcher(`https://api.transak.com/api/v1/pricing/public/quotes?${params}`, {
            signal: AbortSignal.timeout(4_500),
            headers: { Accept: "application/json", "User-Agent": USER_AGENT },
            cache: "no-store",
          });
          if (!res.ok) return null;
          const body = await res.json() as {
            response?: {
              fiatAmount?: number;
              cryptoAmount?: number;
              totalFee?: number;
              conversionPrice?: number;
            };
          };
          const r = body.response;
          if (!r) return null;
          const payout = side === "buy" ? Number(r.cryptoAmount) : Number(r.fiatAmount);
          if (!Number.isFinite(payout) || !(payout > 0)) return null;
          const fee = Number(r.totalFee ?? 0);
          const price = Number(r.conversionPrice);
          const avgPrice = Number.isFinite(price) && price > 0 ? (side === "buy" ? 1 / price : price) : (side === "buy" ? amount / payout : payout / amount);
          return {
            slug: "transak",
            name: "Transak",
            method: side === "buy" ? "Local bank / card on-ramp" : "Local bank off-ramp",
            availability: "Eligible Transak verified accounts in 150+ countries",
            timing: "Minutes to 2 business days",
            minimum: 20,
            takerRate: 0.01,
            depthKind: "top",
            feesUrl: "https://transak.com/",
            tradeUrl: "https://global.transak.com/",
            quote: {
              gross: side === "buy" ? micro(amount / avgPrice) : cents(payout + fee),
              tradingFee: side === "buy" ? micro(Math.max(0, amount / avgPrice - payout)) : cents(fee),
              withdrawalFee: 0,
              payout: side === "buy" ? micro(payout) : cents(payout),
              averagePrice: avgPrice,
              observedAt: new Date().toISOString(),
            },
          } satisfies CashOutVenueQuote;
        } catch {
          return null;
        }
      })());
    }
  }

  const settled = await Promise.all(tasks);
  return settled.filter((v): v is CashOutVenueQuote => v !== null);
}
