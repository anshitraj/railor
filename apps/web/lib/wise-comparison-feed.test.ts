import { afterEach, describe, expect, it, vi } from "vitest";
import type { PriceCheckInput } from "@railor/core";
import { partnerComparisonFeed } from "./wise-comparison-feed";

vi.mock("server-only", () => ({}));

const key = "RAILOR_WISE_COMPARISON_TOKEN";
const input: PriceCheckInput = {
  amount: 500, sourceCurrency: "GBP", destinationCurrency: "EUR", destinationCountry: "DE",
  context: { profile: "personal", country: "GB", direction: "send", purpose: "personal" }, includeMarket: true,
};
const stamp = new Date(Date.now() - 30000).toISOString();
const quote = { rate: 1.2, fee: 5, receivedAmount: 594, dateCollected: stamp, sourceCountry: "GB", targetCountry: "DE" };
const sample = { alias: "sample", name: "Sample Transfer", quotes: [quote] };
const feed = { sourceCurrency: "GBP", targetCurrency: "EUR", amountType: "SEND", amount: 500, providers: [sample] };

afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); });

describe("Wise partner comparison feed", () => {
  it("is off by default and never sends identifiers, account or business requests", async () => {
    vi.stubEnv(key, undefined);
    const transport = vi.fn();
    vi.stubGlobal("fetch", transport);
    expect(partnerComparisonFeed()).toBeUndefined();
    vi.stubEnv(key, "synthetic-example");
    const read = partnerComparisonFeed()!;
    for (const example of [
      { ...input, includeMarket: false }, { ...input, context: undefined },
      { ...input, destinationCountry: undefined },
      { ...input, context: { ...input.context!, profile: "business" as const } },
      { ...input, context: { ...input.context!, direction: "receive" as const } },
    ]) expect(await read(example)).toBeNull();
    expect(transport).not.toHaveBeenCalled();
  });

  it("binds the credential to the official endpoint and keeps it out of results", async () => {
    vi.stubEnv(key, "synthetic-example");
    const request = vi.fn(async (_url: string, _options: RequestInit) => Response.json({
      ...feed, providers: [null, { ...sample, alias: "wise" }, { ...sample, extraField: "never forward", quotes: [
        { ...quote, sourceCountry: "CH" }, { ...quote, targetCountry: "FR" }, { ...quote, sendAmount: 499 },
        { ...quote, dateCollected: "2000-01-01T00:00:00Z" }, { ...quote, dateCollected: "2099-01-01T00:00:00Z" },
        { ...quote, dateCollected: "2026-01-01T05:00:00" }, { ...quote, fee: null }, quote,
      ] }],
    }));
    vi.stubGlobal("fetch", request);
    const record = await partnerComparisonFeed()!(input);
    expect(record?.providers).toEqual([sample]);
    const [address, options] = request.mock.calls[0]!;
    const url = new URL(address);
    expect(url.origin + url.pathname).toBe("https://api.wise.com/2026Q4/comparisons");
    expect(Object.fromEntries(url.searchParams)).toEqual({
      sourceCountry: "GB", sourceCurrency: "GBP", targetCountry: "DE", targetCurrency: "EUR", sendAmount: "500", includeWise: "false",
    });
    expect(options.redirect).toBe("error");
    expect(options.cache).toBe("no-store");
    expect(new Headers(options.headers).get("Authorization") === "Bearer synthetic-example").toBe(true);
    expect(JSON.stringify(record)).not.toMatch(/synthetic-example|never forward/);
  });

  it("does not retry an authorization failure or accept a response for another request", async () => {
    vi.stubEnv(key, "synthetic-example");
    const read = partnerComparisonFeed()!;
    const request = vi.fn().mockResolvedValueOnce(new Response("", { status: 401 }))
      .mockResolvedValueOnce(new Response("not-json"))
      .mockRejectedValueOnce(new Error("transport unavailable"));
    vi.stubGlobal("fetch", request);
    for (let i = 0; i < 3; i++) expect(await read(input)).toBeNull();
    for (const patch of [{ amountType: "RECEIVE" }, { amount: 501 }, { sourceCurrency: "USD" },
      { sourceCountry: "CA" }, { targetCountry: "FR" }, { targetCurrency: "SGD" }]) {
      request.mockResolvedValueOnce(Response.json({ ...feed, ...patch }));
      expect(await read(input)).toBeNull();
    }
    expect(request).toHaveBeenCalledTimes(9);
  });
});
