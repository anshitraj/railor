import { comparePrices } from "../pricing.js";
import { afterEach, describe, expect, it, vi } from "vitest";
import { tapBusinessEvidence, tapBusinessPrice } from "../public-pricing/europe-business.js";
import { clearSharedCache } from "../public-pricing/shared-cache.js";

const now = new Date("2026-12-25T09:00:00Z");
const input = {
  sourceCurrency: "EUR", destinationCurrency: "GBP", destinationCountry: "GB", amount: 1_000,
  context: { country: "DE", direction: "send", profile: "business", purpose: "services" },
} as const;
const pair = { fromCountry: "DE", fromCurrency: "EUR", toCountry: "GB", toCurrency: "GBP",
  toCurrencyScale: 2, exchangeRate: "0.8123456", feeSchedule: null };
function fetcher(body: unknown, headers: Record<string, string> = {}) {
  return vi.fn(async () => new Response(JSON.stringify(body), { headers: { date: now.toUTCString(), ...headers } }));
}
afterEach(() => clearSharedCache());

describe("Taptap Send Business calculator", () => {
  it("matches the precise business route and amount before accepting bank funding", async () => {
    const f = fetcher([{ ...pair, fromCountry: "FR", exchangeRate: "0.80" }, pair]);
    const row = await tapBusinessPrice(input, f, now);
    expect(row).toMatchObject({ basis: "live_public", feeCurrency: "EUR", feeAmount: 0, recipientAmount: 812.35,
      senderCountry: "DE", partial: true, product: { id: "taptap-send:business-de-gb" } });
    expect(f).toHaveBeenCalledWith("https://business.taptapsend.com/api/v1/public/corridor-prices",
      expect.objectContaining({ credentials: "omit", redirect: "error" }));
    expect(tapBusinessEvidence(input, row!)?.bankFunding).toBeDefined();
    expect(tapBusinessEvidence(input, { ...row!, recipientAmount: 813 })).toBeNull();
    expect(tapBusinessEvidence(input, { ...row!, feeAmount: 1 })).toBeNull();
    expect(tapBusinessEvidence(input, { ...row!, product: undefined })).toBeNull();
    expect(tapBusinessEvidence({ ...input, amount: 500 }, row!)).toBeNull();
  });

  it.each([0.82, 0.94, 0])("requires an independent FX reference close to the business quote (%s)", async rate => {
    const f: typeof fetch = async url => {
      const host = new URL(String(url)).hostname;
      if (host === "business.taptapsend.com") return fetcher([pair])();
      if (host === "api.frankfurter.dev" && rate)
        return Response.json([{ base: "EUR", quote: "GBP", date: "2026-12-25", rate }]);
      return new Response(null, { status: 503 });
    };
    const result = await comparePrices(input, { now, fetcher: f, fallbackFetcher: f });
    const rows = result.rows.filter(r => r.providerSlug === "taptap-send" && !r.partial);
    if (rate === 0.82) expect(rows).toMatchObject([{ costComplete: true, profileAssessment: { priceApplicable: true } }]);
    else expect(rows).toEqual([]);
  });

  it("shares one market board across requests but applies each currency's precision", async () => {
    const f = fetcher([pair, { ...pair, toCountry: "NG", toCurrency: "NGN", exchangeRate: "1250.5678", toCurrencyScale: 0 }]);
    const ng = { ...input, destinationCountry: "NG", destinationCurrency: "NGN" };
    const [first, second] = await Promise.all([tapBusinessPrice(input, f, now, true), tapBusinessPrice(ng, f, now, true)]);
    expect(first?.recipientAmount).toBe(812.35);
    expect(second?.recipientAmount).toBe(1250568);
    expect(f).toHaveBeenCalledTimes(1);
    expect(await tapBusinessPrice(input, f, new Date(now.getTime() + 300_000), true)).toBeNull();
  });

  it("excludes personal use, unsupported origins, individual-only recipients and unverified amounts", async () => {
    const f = fetcher([pair]);
    for (const request of [
      { ...input, context: { ...input.context, profile: "personal" as const } },
      { ...input, context: { ...input.context, country: "AT" } },
      { ...input, destinationCurrency: "PKR", destinationCountry: "PK" },
      { ...input, destinationCurrency: "BDT", destinationCountry: "BD" },
      { ...input, amount: 10_000 }, { ...input, amount: 100.001 },
    ]) expect(await tapBusinessPrice(request, f, now)).toBeNull();
    expect(f).not.toHaveBeenCalled();
  });

  it("rejects duplicates, wrong country, stale data, missing or unknown schedules and promotional prices", async () => {
    for (const board of [
      [pair, pair], [{ ...pair, fromCountry: "FR" }], [{ ...pair, feeSchedule: undefined }],
      [{ ...pair, feeSchedule: {} }], [{ ...pair, toCurrencyScale: 0 }], [{ ...pair, promotion: true }],
      [{ ...pair, exchangeRate: "0" }], [{ ...pair, exchangeRate: "1.02 GBP" }],
    ]) expect(await tapBusinessPrice(input, fetcher(board), now)).toBeNull();
    expect(await tapBusinessPrice(input, fetcher([pair], { age: "300" }), now)).toBeNull();
    expect(await tapBusinessPrice(input, fetcher([pair], { date: "" }), now)).toBeNull();
  });
});
