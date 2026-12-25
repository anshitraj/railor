import { afterEach, describe, expect, it, vi } from "vitest";
import { comparePrices, type PriceCheckInput } from "../pricing.js";
import { wallexBusinessEvidence, wallexBusinessPrice } from "../public-pricing/asia-business-price.js";
import { clearSharedCache } from "../public-pricing/shared-cache.js";

const now = new Date("2026-12-26T12:00:00Z");
const request = (to = "MYR", country = "MY"): PriceCheckInput => ({
  sourceCurrency: "SGD", destinationCurrency: to, destinationCountry: country, amount: 1000,
  context: { country: "SG", profile: "business", purpose: "services", direction: "send", paymentMethod: "local_bank" },
});

function mock(changes = {}, reference = 3.2) {
  return vi.fn<typeof fetch>(async (url, init) => {
    const host = new URL(String(url)).hostname;
    if (host === "rsc.wallex.asia") {
      const { amount, buyCurrency } = JSON.parse(String(init?.body));
      const rate = amount === 1000 ? 3.2 : 3.1;
      const exact = amount * rate;
      return Response.json({
        clientSellCurrency: "SGD", clientBuyCurrency: buyCurrency, currencyPair: "SGD" + buyCurrency,
        clientSellAmount: amount, clientBuyAmount: buyCurrency === "IDR" ? Math.round(exact) : Math.round(exact * 100) / 100,
        clientRate: rate, midMarketRate: 3.2, totalAmount: amount + 4, totalAmountOrigin: amount,
        fixedSide: "sell", conversionFee: 0, conversionFeeRate: 0, paymentFee: 4, totalFee: 4,
        ourSurchargeAmount: 0, ourSurchargeRate: 0, expiresAt: "2026-12-26T12:02:00Z",
        sla: { type: "TOD", date: "2026-12-26T14:00:00Z" }, ...(amount !== 1000 ? changes : {}),
      });
    }
    if (host === "api.frankfurter.dev" && reference)
      return Response.json([{ base: "SGD", quote: "MYR", rate: reference, date: "2026-12-26" }]);
    return new Response(null, { status: 503 });
  });
}

afterEach(clearSharedCache);
describe("Wallex domestic-currency bank payments from Singapore", () => {
  it.each([["MYR", "MY"], ["PHP", "PH"], ["IDR", "ID"], ["INR", "IN"]])(
    "prices the exact net principal and names the beneficiary bank country for %s", async (to, country) => {
      const input = request(to, country);
      const fetcher = mock();
      const row = await wallexBusinessPrice(input, fetcher, now);
      expect(row).toMatchObject({ basis: "live_public", recipientAmount: to === "IDR" ? 3088 : 3087.6,
        feeAmount: 4, rate: 3.1, expiresAt: "2026-12-26T12:02:00.000Z" });
      expect(fetcher.mock.calls.map(([, init]) => JSON.parse(String(init?.body)))).toEqual(
        [1000, 996].map(amount => ({ amount, buyCurrency: to, sellCurrency: "SGD", fixedSide: "sell", beneficiaryBankCountryCode: country })));
      expect(wallexBusinessEvidence(input, row!)?.bankFunding).toBeDefined();
      expect(wallexBusinessEvidence(input, { ...row!, feeAmount: 8 })).toBeNull();
    });

  it.each([{ totalAmount: 995 }, { totalFee: 6 }, { fixedSide: "buy" }, { clientSellAmount: 995 },
    { clientBuyCurrency: "USD" }, { ourSurchargeAmount: 5 }, { paymentFee: 5 }, { promotion: true },
    { tax: 2 }, { clientBuyAmount: 3099 }, { expiresAt: "2026-12-26T12:00:00Z" }])(
    "rejects invalid second responses %j", async change => {
      expect(await wallexBusinessPrice(request(), mock(change), now)).toBeNull();
    });

  it("excludes wires, unsupported markets, personal accounts and non-service payments", async () => {
    const get = mock(), q = request();
    for (const input of [request("MYR", "US"), request("JPY", "JP"), ...([
      { paymentMethod: "wire" }, { direction: "receive" }, { purpose: "salary" }, { profile: "personal" },
    ] as const).map(c => ({ ...q, context: { ...q.context!, ...c } }))])
      expect(await wallexBusinessPrice(input, get, now)).toBeNull();
    expect(get).not.toHaveBeenCalled();
  });

  it.each([3.2, 4, 0])("requires a close independent FX reference (%s)", async reference => {
    const fetcher = mock({}, reference);
    const result = await comparePrices(request(), { fetcher, fallbackFetcher: fetcher, now });
    const rows = result.rows.filter(r => r.providerSlug === "wallex" && !r.partial);
    if (reference === 3.2)
      expect(rows).toMatchObject([{ costComplete: true, profileAssessment: { priceApplicable: true } }]);
    else expect(rows).toEqual([]);
  });
});
