import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ limit: vi.fn(), loadRateHistory: vi.fn() }));
vi.mock("server-only", () => ({}));
vi.mock("./rate-limit", () => ({ consumeLimit: mocks.limit, requestIdentity: () => "test" }));
vi.mock("./rate-history", async (importOriginal) => {
  const actual = await importOriginal<typeof import("./rate-history")>();
  return { ...actual, loadRateHistory: mocks.loadRateHistory };
});

import { KYBERSWAP_CHAINS, liveStablecoinSwapQuote } from "./stablecoin-swap-quotes";
import { GET as swapGET } from "../app/api/stablecoin/swap/route";
import { GET as historyGET } from "../app/api/prices/history/route";

beforeEach(() => {
  mocks.limit.mockReset().mockResolvedValue(true);
  mocks.loadRateHistory.mockReset().mockResolvedValue({
    from: "EURC",
    to: "EUR",
    start: "2026-12-10",
    end: "2026-12-16",
    source: "CoinGecko market reference",
    sourceUrl: "https://www.coingecko.com/",
    note: "test",
    points: [{ date: "2026-12-16", rate: 1.0001 }],
  });
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("KyberSwap L2 expansion and non-EURC swaps", () => {
  it("exposes arbitrum, optimism, and polygon in KYBERSWAP_CHAINS and quotes USDC -> USDT on each", async () => {
    expect(KYBERSWAP_CHAINS).toMatchObject({
      ethereum: "ethereum",
      base: "base",
      arbitrum: "arbitrum",
      optimism: "optimism",
      polygon: "polygon",
      avalanche: "avalanche",
    });

    const cases = [
      {
        network: "arbitrum" as const,
        tokenIn: "0xaf88d065e77c8cC2239327C5EDb3A432268e5831",
        tokenOut: "0xFd086bC7CD5C481DCC9C85ebE478A1C0b69FCbb9",
        outRaw: "999850000",
        exchange: "uniswapv3",
      },
      {
        network: "optimism" as const,
        tokenIn: "0x0b2C639c533813f4Aa9D7837CAf62653d097Ff85",
        tokenOut: "0x94b008aA00579c1307B0EF2c499aD98a8ce58e58",
        outRaw: "999720000",
        exchange: "velodrome-v2",
      },
      {
        network: "polygon" as const,
        tokenIn: "0x3c499c542cEF5E3811e1192ce70d8cC03d5c3359",
        tokenOut: "0xc2132D05D31c914a87C6611C10748AEb04B58e8F",
        outRaw: "999910000",
        exchange: "quickswap-v3",
      },
    ];

    for (const c of cases) {
      const fetcher = vi.fn(async (url: string | URL) => {
        const u = new URL(String(url));
        expect(u.pathname).toBe(`/${c.network}/api/v1/routes`);
        expect(u.searchParams.get("tokenIn")).toBe(c.tokenIn);
        expect(u.searchParams.get("tokenOut")).toBe(c.tokenOut);
        expect(u.searchParams.get("amountIn")).toBe("1000000000");
        return Response.json({
          code: 0,
          data: {
            routeSummary: {
              tokenIn: c.tokenIn,
              tokenOut: c.tokenOut,
              amountOut: c.outRaw,
              amountInUsd: "1000",
              amountOutUsd: "999.8",
              gasUsd: "0.02",
              route: [[{ exchange: c.exchange }]],
            },
          },
        });
      });

      const quote = await liveStablecoinSwapQuote("USDC", "USDT", c.network, 1000, fetcher as unknown as typeof fetch);
      expect(quote).toMatchObject({
        dex: "KyberSwap",
        network: c.network,
        fromAsset: "USDC",
        toAsset: "USDT",
        outAmount: Number(c.outRaw) / 1_000_000,
        gasUsd: 0.02,
        routeLabels: [c.exchange],
        sourceUrl: `https://kyberswap.com/swap/${c.network}`,
      });
    }
  });

  it("allows non-EURC swaps in /api/stablecoin/swap and rejects identical from/to", async () => {
    const fetchMock = vi.fn(async (url: string | URL) => {
      const s = String(url);
      if (s.includes("aggregator-api.kyberswap.com/arbitrum")) {
        return Response.json({
          code: 0,
          data: {
            routeSummary: {
              tokenIn: "0xaf88d065e77c8cC2239327C5EDb3A432268e5831",
              tokenOut: "0xFd086bC7CD5C481DCC9C85ebE478A1C0b69FCbb9",
              amountOut: "999900000",
              amountInUsd: "1000",
              amountOutUsd: "999.9",
              gasUsd: "0.01",
              route: [[{ exchange: "uniswapv3" }]],
            },
          },
        });
      }
      if (s.includes("aggregator-api.kyberswap.com/base")) {
        return Response.json({
          code: 0,
          data: {
            routeSummary: {
              tokenIn: "0x60a3E35Cc302bFA44Cb288Bc5a4F316Fdb1adb42",
              tokenOut: "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913",
              amountOut: "1092500000",
              amountInUsd: "1093",
              amountOutUsd: "1092.5",
              gasUsd: "0.01",
              route: [[{ exchange: "aerodrome" }]],
            },
          },
        });
      }
      return new Response(null, { status: 404 });
    });
    vi.stubGlobal("fetch", fetchMock);

    const usdcToUsdt = await swapGET(new Request("http://localhost/api/stablecoin/swap?from=USDC&to=USDT&network=arbitrum&amount=1000"));
    expect(usdcToUsdt.status).toBe(200);
    expect(await usdcToUsdt.json()).toMatchObject({ quote: { dex: "KyberSwap", fromAsset: "USDC", toAsset: "USDT", outAmount: 999.9 } });

    const eurcToUsdc = await swapGET(new Request("http://localhost/api/stablecoin/swap?asset=EURC&dest=USDC&network=base&amount=1000"));
    expect(eurcToUsdc.status).toBe(200);
    expect(await eurcToUsdc.json()).toMatchObject({ quote: { dex: "KyberSwap", fromAsset: "EURC", toAsset: "USDC", outAmount: 1092.5 } });

    const sameAsset = await swapGET(new Request("http://localhost/api/stablecoin/swap?from=USDC&to=USDC&network=arbitrum&amount=1000"));
    expect(sameAsset.status).toBe(400);
  });

  it("allows EURC as source asset in /api/prices/history stablecoin mode", async () => {
    const res = await historyGET(new Request("http://localhost/api/prices/history?mode=stablecoin&from=EURC&to=EUR&days=7"));
    expect(res.status).toBe(200);
    expect(mocks.loadRateHistory).toHaveBeenCalledWith(expect.objectContaining({ mode: "stablecoin", from: "EURC", to: "EUR", days: 7 }));

    const invalid = await historyGET(new Request("http://localhost/api/prices/history?mode=stablecoin&from=DOGE&to=EUR&days=7"));
    expect(invalid.status).toBe(400);
  });
});
