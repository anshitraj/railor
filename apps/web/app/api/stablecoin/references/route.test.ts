import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ estimates: vi.fn(), limit: vi.fn() }));
vi.mock("@railor/core", () => ({ stablecoinInrRouteEstimates: mocks.estimates }));
vi.mock("../../../../lib/rate-limit", () => ({ consumeLimit: mocks.limit, requestIdentity: () => "test" }));

const { GET } = await import("./route");

const req = (query = "asset=USDT&network=ethereum&amount=1000") =>
  new Request(`http://localhost/api/stablecoin/references?${query}`);

beforeEach(() => {
  mocks.estimates.mockReset();
  mocks.limit.mockReset();
  mocks.limit.mockResolvedValue(true);
  mocks.estimates.mockResolvedValue({
    asset: "USDT",
    network: "ethereum",
    amount: 1000,
    usdInr: { rate: 93.1, source: "Wise's public rate (mid-market)", observedAt: "2026-12-03T09:16:00.000Z" },
    stableUsd: { asset: "USDT", bid: 0.9981, ask: 0.9982, observedAt: "2026-12-03T09:16:00.000Z", source: "Kraken public USD order book", sourceUrl: "https://docs.kraken.com/" },
    dashx: { estimatedInr: 92_318.58, partial: true },
    xflow: { grossInrBeforeFee: 92_927.26, feeIncluded: false, partial: true },
    xerof: { estimatedInr: 92_008.63, estimatedInrThirdParty: 91_776.28, partial: true },
    disburz: null,
    generatedAt: "2026-12-03T09:16:30.000Z",
  });
});

describe("GET /api/stablecoin/references", () => {
  it("returns live public route references for valid issued stablecoin selections", async () => {
    const res = await GET(req());
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body).toMatchObject({
      asset: "USDT",
      network: "ethereum",
      dashx: { estimatedInr: 92_318.58 },
      xflow: { grossInrBeforeFee: 92_927.26, feeIncluded: false },
      xerof: { estimatedInr: 92_008.63 },
    });
    expect(mocks.estimates).toHaveBeenCalledWith("USDT", "ethereum", 1000);
  });

  it("rejects unissued networks, bad assets or invalid amounts before fetching, and enforces rate limits", async () => {
    for (const query of [
      "asset=DOGE&network=ethereum&amount=1000",
      "asset=USDT&network=base&amount=1000", // Tether does not issue native USDT on Base
      "asset=USDT&network=nowhere&amount=1000",
      "asset=USDT&network=ethereum&amount=0",
      "asset=USDT&network=ethereum&amount=99999999",
    ]) {
      expect((await GET(req(query))).status, query).toBe(400);
    }
    expect(mocks.estimates).not.toHaveBeenCalled();

    mocks.limit.mockResolvedValueOnce(false);
    expect((await GET(req())).status).toBe(429);
    expect(mocks.estimates).not.toHaveBeenCalled();
  });
});
