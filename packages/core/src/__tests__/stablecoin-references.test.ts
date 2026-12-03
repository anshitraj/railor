import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  DISBURZ_RATES_URL,
  KRAKEN_STABLE_USD_URL,
  PUBLIC_FEED_USER_AGENT,
  XEROF_RATES_URL,
  XFLOW_FX_HISTORY_URL,
  disburzInrReference,
  krakenStablecoinUsdBids,
  stablecoinInrRouteEstimates,
  xerofMarketRates,
  xflowInrReference,
} from "../index.js";
import { clearSharedCache } from "../public-pricing/shared-cache.js";

const NOW = Date.parse("2026-12-03T09:16:30.000Z");

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

const xerofPayload = (over: Record<string, unknown> = {}) => ({
  rates: {
    USDCUSD: { ask: 0.9997, bid: 0.9996, last: 0.9997, mid: 0.99965 },
    USDTUSD: { ask: 0.99827, bid: 0.99826, last: 0.99827, mid: 0.998265 },
    USDCEUR: { ask: 0.9239, bid: 0.9238, last: 0.9239, mid: 0.92385 },
    USDTEUR: { ask: 0.9226, bid: 0.9225, last: 0.9225, mid: 0.92255 },
  },
  fetched_at: new Date(NOW - 10_000).toISOString(),
  ...over,
});

const xflowPayload = (over: Record<string, unknown> = {}) => ({
  fromCurrency: "USD",
  toCurrency: "INR",
  jpmcRfqRates: [
    { rateTimestamp: Math.floor((NOW - 360_000) / 1000), midMarketRate: "93.08120", userRate: null },
    { rateTimestamp: Math.floor((NOW - 120_000) / 1000), midMarketRate: "93.10416", userRate: null },
  ],
  ...over,
});

const disburzPayload = (over: Record<string, unknown> = {}) => ({
  updatedAt: new Date(NOW - 30_000).toISOString(),
  refreshSeconds: 30,
  assets: [
    {
      id: "USDT",
      name: "Tether",
      rate: 96,
      min: 13.95,
      max: 100_000,
      networks: ["trc20", "bep20"],
      status: "live",
      providerName: "Trans Ramp",
      pricing: {
        rate: "96.0000",
        fee: { mode: "DEDUCT", fixed: "50.00", percent: "0.0000" },
        dt: { type: "FIXED", mode: "DEDUCT", value: "3.000000" },
        min_payable: "1001.00",
        max_payable: null,
      },
    },
  ],
  ...over,
});

const krakenPayload = (over: Record<string, unknown> = {}) => ({
  error: [],
  result: {
    USDCUSD: { a: ["0.99970000", "100", "100"], b: ["0.99960000", "100", "100"] },
    USDTZUSD: { a: ["0.99809000", "100", "100"], b: ["0.99808000", "100", "100"] },
  },
  ...over,
});

beforeEach(() => {
  clearSharedCache();
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(NOW);
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("public stablecoin provider reference fetchers", () => {
  it("reads XEROF live Tier-1 bids with honest user-agent and rejects stale or crossed quotes", async () => {
    const calls: Array<{ url: string; init?: RequestInit }> = [];
    const fetcher = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      calls.push({ url: String(input), init });
      return json(xerofPayload());
    }) as unknown as typeof fetch;

    const rates = await xerofMarketRates(fetcher, new Date(NOW));
    expect(rates).toMatchObject({
      sourceUrl: "https://xerof.com/pricing",
      pairs: {
        USDTUSD: { bid: 0.99826, ask: 0.99827 },
        USDCUSD: { bid: 0.9996, ask: 0.9997 },
      },
    });
    expect(calls[0]?.url).toBe(XEROF_RATES_URL);
    expect(calls[0]?.init?.method).toBe("POST");
    expect(new Headers(calls[0]?.init?.headers).get("user-agent")).toBe(PUBLIC_FEED_USER_AGENT);

    // Rejects stale timestamp
    const staleFetch = vi.fn(async () => json(xerofPayload({ fetched_at: new Date(NOW - 20 * 60_000).toISOString() }))) as unknown as typeof fetch;
    await expect(xerofMarketRates(staleFetch, new Date(NOW))).resolves.toBeNull();

    // Drops crossed bid > ask
    const crossedFetch = vi.fn(async () =>
      json(xerofPayload({ rates: { USDTUSD: { bid: 1.002, ask: 0.998, mid: 1.0 } } })),
    ) as unknown as typeof fetch;
    await expect(xerofMarketRates(crossedFetch, new Date(NOW))).resolves.toBeNull();
  });

  it("reads Xflow's latest JPMC RFQ USD/INR rate and rejects stale or wrong-pair payloads", async () => {
    const fetcher = vi.fn(async (input: RequestInfo | URL) => {
      expect(String(input)).toContain(XFLOW_FX_HISTORY_URL);
      return json(xflowPayload());
    }) as unknown as typeof fetch;

    const ref = await xflowInrReference(fetcher, new Date(NOW));
    expect(ref).toMatchObject({
      rate: 93.10416,
      source: "Xflow live JPMC RFQ USD/INR",
      sourceUrl: "https://www.xflowpay.com/pricing",
    });

    const wrongPair = vi.fn(async () => json(xflowPayload({ fromCurrency: "EUR" }))) as unknown as typeof fetch;
    await expect(xflowInrReference(wrongPair, new Date(NOW))).resolves.toBeNull();

    const stale = vi.fn(async () =>
      json(xflowPayload({ jpmcRfqRates: [{ rateTimestamp: Math.floor((NOW - 45 * 60_000) / 1000), midMarketRate: "93.10" }] })),
    ) as unknown as typeof fetch;
    await expect(xflowInrReference(stale, new Date(NOW))).resolves.toBeNull();
  });

  it("reads Disburz's live USDT/INR rate, fee and TRC20 network deduction", async () => {
    const fetcher = vi.fn(async (input: RequestInfo | URL) => {
      expect(String(input)).toBe(DISBURZ_RATES_URL);
      return json(disburzPayload());
    }) as unknown as typeof fetch;

    const ref = await disburzInrReference(fetcher, new Date(NOW));
    expect(ref).toMatchObject({
      rate: 96,
      feeFixedInr: 50,
      feePercent: 0,
      networkDeductionUsdt: 3,
      minUsdt: 13.95,
      maxUsdt: 100_000,
      providerName: "Trans Ramp",
    });
  });

  it("reads Kraken USDT/USD and USDC/USD bids without assuming 1:1 parity", async () => {
    const fetcher = vi.fn(async (input: RequestInfo | URL) => {
      expect(String(input)).toBe(KRAKEN_STABLE_USD_URL);
      return json(krakenPayload());
    }) as unknown as typeof fetch;

    const bids = await krakenStablecoinUsdBids(fetcher, new Date(NOW));
    expect(bids.USDT?.bid).toBe(0.99808);
    expect(bids.USDC?.bid).toBe(0.9996);
  });
});

describe("stablecoinInrRouteEstimates", () => {
  function routedFetch(overrides: Partial<Record<"xerof" | "xflow" | "disburz" | "kraken", () => Response>> = {}) {
    return vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.startsWith(XEROF_RATES_URL)) return overrides.xerof ? overrides.xerof() : json(xerofPayload());
      if (url.startsWith(XFLOW_FX_HISTORY_URL)) return overrides.xflow ? overrides.xflow() : json(xflowPayload());
      if (url.startsWith(DISBURZ_RATES_URL)) return overrides.disburz ? overrides.disburz() : json(disburzPayload());
      if (url.startsWith(KRAKEN_STABLE_USD_URL)) return overrides.kraken ? overrides.kraken() : json(krakenPayload());
      return new Response("{}", { status: 404 });
    }) as unknown as typeof fetch;
  }

  it("computes DashX, Xflow and XEROF estimates on Ethereum without assuming 1:1 parity", async () => {
    const res = await stablecoinInrRouteEstimates("USDT", "ethereum", 1000, {
      fetcher: routedFetch(),
      now: new Date(NOW),
      usdInr: { rate: 93.1, source: "Wise's public rate (mid-market)", observedAt: new Date(NOW).toISOString() },
    });

    // DashX: 1000 * 0.99808 = 998.08 USD; fee = 0.35% (3.4933) + 3 FIRA = 6.4933; net = 991.5867 * 93.10 = ₹92,316.72
    expect(res.dashx).toMatchObject({
      stableUsdBid: 0.99808,
      usdInrRate: 93.1,
      firaFeeUsd: 3,
      belowMinimum: false,
      partial: true,
    });
    expect(res.dashx!.estimatedInr).toBeCloseTo(92_316.72, 1);
    // Must differ from naive 1:1 parity ((1000 * 0.9965 - 3) * 93.1 = 92,494.85)
    expect(res.dashx!.estimatedInr).toBeLessThan(92_450);

    // Xflow: uses Xflow's own live JPMC RFQ USD/INR (93.10416) before unpublished partner fee
    expect(res.xflow).toMatchObject({
      isXflowOwnRate: true,
      usdInrRate: 93.10416,
      feeIncluded: false,
      partial: true,
    });
    expect(res.xflow!.grossInrBeforeFee).toBeCloseTo(1000 * 0.99808 * 93.10416, 1);

    // XEROF: uses XEROF's own live Tier-1 USDTUSD bid (0.99826) minus 1.00% own / 1.25% 3rd-party
    expect(res.xerof).toMatchObject({
      xerofBid: 0.99826,
      partial: true,
    });
    expect(res.xerof!.estimatedInr).toBeCloseTo(1000 * 0.99826 * 0.99 * 93.1, 1);
    expect(res.xerof!.estimatedInrThirdParty).toBeCloseTo(1000 * 0.99826 * 0.9875 * 93.1, 1);

    // Disburz is Tron-only, so omitted on Ethereum
    expect(res.disburz).toBeNull();
  });

  it("computes Disburz on Tron using Disburz's exact calculator math and omits XEROF", async () => {
    const res = await stablecoinInrRouteEstimates("USDT", "tron", 1000, {
      fetcher: routedFetch(),
      now: new Date(NOW),
      usdInr: { rate: 93.1, source: "Wise's public rate (mid-market)", observedAt: new Date(NOW).toISOString() },
    });
    expect(res.xerof).toBeNull();
    // (1000 - 3) * 96 - 50 = 95,662.00
    expect(res.disburz).toMatchObject({
      netTokens: 997,
      grossInr: 95_712,
      feeInr: 50,
      estimatedInr: 95_662,
      belowMinimum: false,
      aboveMaximum: false,
    });

    const tiny = await stablecoinInrRouteEstimates("USDT", "tron", 10, {
      fetcher: routedFetch(),
      now: new Date(NOW),
      usdInr: { rate: 93.1, source: "Wise's public rate (mid-market)", observedAt: new Date(NOW).toISOString() },
    });
    expect(tiny.disburz?.belowMinimum).toBe(true);
    expect(tiny.disburz?.estimatedInr).toBe(0);
  });

  it("never assumes 1:1 parity when both Kraken and XEROF market bids fail", async () => {
    const res = await stablecoinInrRouteEstimates("USDT", "ethereum", 1000, {
      fetcher: routedFetch({
        kraken: () => new Response("err", { status: 503 }),
        xerof: () => new Response("err", { status: 503 }),
      }),
      now: new Date(NOW),
      usdInr: { rate: 93.1, source: "Wise's public rate (mid-market)", observedAt: new Date(NOW).toISOString() },
    });
    expect(res.stableUsd).toBeNull();
    expect(res.dashx).toBeNull();
    expect(res.xflow).toBeNull();
    expect(res.xerof).toBeNull();
  });

  it("flags DashX belowMinimum when amount is smaller than the USD 3 FIRA fee", async () => {
    const res = await stablecoinInrRouteEstimates("USDC", "polygon", 2, {
      fetcher: routedFetch(),
      now: new Date(NOW),
      usdInr: { rate: 93.1, source: "Wise's public rate (mid-market)", observedAt: new Date(NOW).toISOString() },
    });
    expect(res.dashx?.belowMinimum).toBe(true);
    expect(res.dashx?.estimatedInr).toBe(0);
  });
});
