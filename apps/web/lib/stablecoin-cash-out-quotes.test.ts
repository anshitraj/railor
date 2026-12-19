import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import * as cashOut from "./stablecoin-cash-out";
import { stablecoinCashOutQuote } from "./stablecoin-cash-out-quotes";

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  delete process.env.MOONPAY_API_KEY;
  delete process.env.TRANSAK_API_KEY;
});

describe("global stablecoin cash-out quotes", () => {
  it("quotes Bitkub USDC_THB using the live v3 depth endpoint", async () => {
    const fetchMock = vi.fn(async (url: string | URL) => {
      const s = String(url);
      if (s.includes("api.bitkub.com/api/v3/market/depth?sym=USDC_THB")) {
        return Response.json({ error: 0, result: { bids: [["34.50", "5000"]] } });
      }
      return new Response(null, { status: 404 });
    });
    vi.stubGlobal("fetch", fetchMock);

    const res = await stablecoinCashOutQuote("USDC", "solana", "THB", 1000, "sell");
    const bitkub = res.venues?.find((v) => v.slug === "bitkub");
    const upbit = res.venues?.find((v) => v.slug === "upbit");

    expect(bitkub?.quote).toMatchObject({
      gross: 34_500,
      tradingFee: 86.25,
      withdrawalFee: 20,
      payout: 34_393.75,
    });
    expect(bitkub?.tradeUrl).toBe("https://www.bitkub.com/market/USDC");
    // Upbit THB is strictly USDT-only and must not call th-api.upbit.com for USDC.
    expect(upbit?.quote).toBeNull();
    expect(upbit?.reason).toContain("USDT only");
    expect(fetchMock).not.toHaveBeenCalledWith(expect.stringContaining("th-api.upbit.com"), expect.anything());
  });

  it("routes Upbit regional order books to sg-api, id-api, and th-api for USDT with regional fee schedules", async () => {
    const fetchMock = vi.fn(async (url: string | URL) => {
      const s = String(url);
      if (s.includes("sg-api.upbit.com/v1/orderbook?markets=SGD-USDT")) {
        return Response.json([{ timestamp: 1795963699000, orderbook_units: [{ bid_price: 1.34, bid_size: 5000 }] }]);
      }
      if (s.includes("id-api.upbit.com/v1/orderbook?markets=IDR-USDT")) {
        return Response.json([{ timestamp: 1795963699000, orderbook_units: [{ bid_price: 16200, bid_size: 5000 }] }]);
      }
      if (s.includes("th-api.upbit.com/v1/orderbook?markets=THB-USDT")) {
        return Response.json([{ timestamp: 1795963699000, orderbook_units: [{ bid_price: 34.4, bid_size: 5000 }] }]);
      }
      if (s.includes("api.upbit.com/v1/orderbook?markets=KRW-USDC")) {
        return Response.json([{ timestamp: 1795963699000, orderbook_units: [{ bid_price: 1380, bid_size: 5000 }] }]);
      }
      return new Response(null, { status: 404 });
    });
    vi.stubGlobal("fetch", fetchMock);

    const sgd = await stablecoinCashOutQuote("USDT", "solana", "SGD", 1000, "sell");
    const upbitSg = sgd.venues?.find((v) => v.slug === "upbit");
    expect(upbitSg).toMatchObject({
      takerRate: 0.0025,
      feesUrl: "https://sg.upbit.com/service_center/guide",
      tradeUrl: "https://sg.upbit.com/exchange?code=CRIX.UPBIT.SGD-USDT",
      withdrawalFeeUnpublished: true,
      quote: { gross: 1340, tradingFee: 3.35, withdrawalFee: 0, payout: 1336.65 },
    });

    const idr = await stablecoinCashOutQuote("USDT", "solana", "IDR", 1000, "sell");
    const upbitId = idr.venues?.find((v) => v.slug === "upbit");
    expect(upbitId).toMatchObject({
      takerRate: 0.0025,
      feesUrl: "https://id.upbit.com/service_center/guide",
      tradeUrl: "https://id.upbit.com/exchange?code=CRIX.UPBIT.IDR-USDT",
      quote: { gross: 16_200_000, tradingFee: 40_500, withdrawalFee: 25_000, payout: 16_134_500 },
    });

    const thb = await stablecoinCashOutQuote("USDT", "solana", "THB", 1000, "sell");
    const upbitTh = thb.venues?.find((v) => v.slug === "upbit");
    expect(upbitTh).toMatchObject({
      takerRate: 0.0025,
      feesUrl: "https://th.upbit.com/service_center/guide",
      tradeUrl: "https://th.upbit.com/exchange?code=CRIX.UPBIT.THB-USDT",
      quote: { gross: 34_400, tradingFee: 86, withdrawalFee: 20, payout: 34_294 },
    });

    // KRW keeps 0.05% taker fee and supports USDC via api.upbit.com
    const krw = await stablecoinCashOutQuote("USDC", "solana", "KRW", 1000, "sell");
    const upbitKr = krw.venues?.find((v) => v.slug === "upbit");
    expect(upbitKr).toMatchObject({
      takerRate: 0.0005,
      feesUrl: "https://upbit.com/service_center/guide",
      tradeUrl: "https://upbit.com/exchange?code=CRIX.UPBIT.KRW-USDC",
      quote: { gross: 1_380_000, tradingFee: 690, withdrawalFee: 1000, payout: 1_378_310 },
    });
  });

  it("still calls stablecoinPartnerQuotes when no direct exchange specs exist for a currency", async () => {
    vi.spyOn(cashOut, "cashOutVenuesFor").mockReturnValue([]);
    process.env.MOONPAY_API_KEY = "pk_test_partner";
    const fetchMock = vi.fn(async (url: string | URL) => {
      if (String(url).includes("api.moonpay.com")) {
        return Response.json({ quoteCurrencyAmount: 915.25, quoteCurrencyPrice: 0.92, feeAmount: 4.75, networkFeeAmount: 0 });
      }
      return new Response(null, { status: 404 });
    });
    vi.stubGlobal("fetch", fetchMock);

    const withPartner = await stablecoinCashOutQuote("USDC", "solana", "EUR", 1000, "sell");
    expect(withPartner.quote?.payout).toBe(915.25);
    expect(withPartner.venues?.map((v) => v.slug)).toEqual(["moonpay"]);

    // When no partner keys are configured and no specs exist, return empty venues cleanly.
    delete process.env.MOONPAY_API_KEY;
    const withoutPartner = await stablecoinCashOutQuote("USDC", "solana", "EUR", 1000, "sell");
    expect(withoutPartner).toMatchObject({
      locked: false,
      quote: null,
      reason: "No live exchange venues configured for EUR.",
      venues: [],
    });
  });
});
