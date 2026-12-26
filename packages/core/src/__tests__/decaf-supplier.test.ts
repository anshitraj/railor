import { afterEach, describe, expect, it, vi } from "vitest";
import { comparePrices, type PriceCheckInput } from "../pricing.js";
import { decafSupplierEstimate } from "../public-pricing/decaf-supplier.js";
import { clearSharedCache } from "../public-pricing/shared-cache.js";

const now = new Date("2026-12-08T10:10:00Z");
const request: PriceCheckInput = {
  sourceCurrency: "USD", destinationCurrency: "MXN", destinationCountry: "MX", amount: 1000,
  context: { country: "US", profile: "business", purpose: "services", direction: "send" },
};
const example = {
  baseCurrency: "USD", sourceCurrency: "USD", destinationCurrency: "MXN", sourceCurrencyPerUsd: "1",
  destinationCurrencyPerUsd: "20.30", sourceDate: "2026-12-07", freshness: "fresh",
  observedAt: "2026-12-08T10:08:00Z", publicFeePercent: "0.67",
};

afterEach(clearSharedCache);
describe("Decaf business supplier calculator", () => {
  it("only sends the currencies, reuses the rate across budgets and preserves the original expiry", async () => {
    const fetcher = vi.fn<typeof fetch>(async () => Response.json(example));
    const a = await decafSupplierEstimate(request, fetcher, now, true);
    expect(a).toMatchObject({ value: 20163.99, charge: 6.7, principal: 993.3, rate: 20.3,
      at: example.observedAt, sourceDate: example.sourceDate, expiresAt: "2026-12-09T10:08:00.000Z" });
    expect((await decafSupplierEstimate({ ...request, amount: 10000 }, fetcher, now, true))?.value).toBe(201639.9);
    expect(await decafSupplierEstimate(request, fetcher, new Date(a!.expiresAt), true)).toBeNull();
    expect(fetcher).toHaveBeenCalledTimes(1);
    expect(fetcher).toHaveBeenCalledWith("https://api.chat.decaf.so/api/public/reference-rates?sourceCurrency=USD&destinationCurrency=MXN",
      expect.objectContaining({ redirect: "error", credentials: "omit" }));
  });

  it("retains a dated illustration across repeated reads, never beyond the original source window", async () => {
    const older = { ...example, sourceDate: "2026-12-06", observedAt: "2026-12-08T08:58:00Z" };
    const fetcher = async () => Response.json(older);
    const priced = await decafSupplierEstimate(request, fetcher, now);
    expect(priced).toMatchObject({ at: older.observedAt, sourceDate: older.sourceDate,
      expiresAt: "2026-12-09T00:00:00.000Z" });
    expect(await decafSupplierEstimate(request, fetcher, new Date("2026-12-09T00:00:00Z"))).toBeNull();
  });

  it("converts a euro balance through USD and rounds to whole yen", async () => {
    const input = { ...request, sourceCurrency: "EUR", destinationCurrency: "JPY", destinationCountry: "JP",
      context: { ...request.context!, country: "DE" } };
    const row = await decafSupplierEstimate(input, async () => Response.json({ ...example,
      sourceCurrency: "EUR", destinationCurrency: "JPY", sourceCurrencyPerUsd: "0.80", destinationCurrencyPerUsd: "141.25" }), now);
    expect(row).toMatchObject({ value: Math.round(993.3 * 141.25 / .8), from: "EUR", to: "JPY" });
  });

  it.each([
    { sourceDate: "2026-12-05" }, { sourceDate: "2026-12-09" }, { sourceDate: "2026-11-31" },
    { observedAt: "2026-12-07T10:10:00Z" }, { observedAt: "2026-12-08T10:12:00Z" },
    { freshness: "stale" }, { publicFeePercent: "0" }, { publicFeePercent: "0.6%" }, { publicFeePercent: "6" },
    { sourceCurrency: "EUR" }, { sourceCurrencyPerUsd: "1.01" }, { baseCurrency: "EUR" },
    { destinationCurrency: "COP" }, { destinationCurrencyPerUsd: "-1" },
  ])("rejects an invalid or expired observation %#", async change => {
    expect(await decafSupplierEstimate(request, async () => Response.json({ ...example, ...change }), now)).toBeNull();
  });

  it("avoids ineligible requests and pauses on throttling", async () => {
    const send = vi.fn<typeof fetch>(async () => new Response(null, { status: 429 }));
    for (const input of [{ ...request, amount: 10_001 }, { ...request, destinationCountry: "PH" },
      { ...request, destinationCurrency: "GHS", destinationCountry: "GH" },
      ...([{ purpose: "salary" }, { profile: "personal" }, { country: "CA" }, { direction: "receive" },
        { paymentMethod: "local_bank" }] as const).map(c => ({ ...request, context: { ...request.context!, ...c } })),
    ]) expect(await decafSupplierEstimate(input, send, now)).toBeNull();
    expect(send).not.toHaveBeenCalled();
    expect(await decafSupplierEstimate(request, send, now)).toBeNull();
    expect(await decafSupplierEstimate({ ...request, destinationCurrency: "COP", destinationCountry: "CO" }, send, now)).toBeNull();
    expect(send).toHaveBeenCalledTimes(1);
  });

  it.each([20.4, 27, null])("requires independent FX and never creates a price row (%s)", async rate => {
    const fetcher: typeof fetch = async url => {
      const host = new URL(String(url)).hostname;
      if (host === "api.chat.decaf.so") return Response.json(example);
      if (host === "api.frankfurter.dev" && rate)
        return Response.json([{ base: "USD", quote: "MXN", date: "2026-12-08", rate }]);
      return new Response(null, { status: 503 });
    };
    const result = await comparePrices(request, { fetcher, fallbackFetcher: fetcher, supplierEstimates: true, now });
    expect(result.rows.some(r => r.providerSlug === "decaf")).toBe(false);
    expect(result.supplierEstimate?.value).toBe(rate === 20.4 ? 20163.99 : undefined);
  });
});
