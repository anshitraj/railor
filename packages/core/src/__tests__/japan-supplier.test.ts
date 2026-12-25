import { afterEach, describe, expect, it, vi } from "vitest";
import { comparePrices, type PriceCheckInput } from "../pricing.js";
import { japanSupplierEvidence, japanSupplierPrice } from "../public-pricing/japan-supplier.js";
import { clearSharedCache } from "../public-pricing/shared-cache.js";

const now = new Date("2026-12-26T09:00:00Z");
const request = (to = "USD", country = "US"): PriceCheckInput => ({
  sourceCurrency: "JPY", destinationCurrency: to, destinationCountry: country, amount: 50_000,
  context: { country: "JP", profile: "business", purpose: "services", direction: "send", paymentMethod: "local_bank" },
});
const fees = { total: 150, transferwise: 150, discount: 0, partner: 0, payIn: 0 };

const formula = `
  const server_path = "https://api.wise.com/v3/quotes/";
  if (type == 'yen') {
    amount_fee = parseFloat(amount * 0.001);
    sourceCurrency = "JPY"; targetCurrency = currency;
    sourceAmount = parseFloat(amount) - amount_fee; targetAmount = null;
  }
  var request = {"url":postCompURL,"method":"POST","sourceAmount":sourceAmount,"targetAmount":targetAmount};
  if (response.paymentOptions[i].payIn == 'BANK_TRANSFER') {
    const targetAmount = response.paymentOptions[i].targetAmount, test = true;
    var transferwise = response.paymentOptions[i].fee.transferwise;
    if(type=='yen'){// synthetic calculator
      foreign_amount=targetAmount; total_fee=parseInt(amount_fee)+parseInt(transferwise);
      total_amount=amount; amount_result=amount;
    }
  }`;

function mock(option = {}, response = {}, reference = .006, script = formula) {
  return vi.fn<typeof fetch>(async (url, init) => {
    if (String(url).startsWith("https://gmo-aozora.com/assets/")) return new Response(script);
    if (String(url) === "https://api.wise.com/v3/quotes/") {
      const { targetCurrency } = JSON.parse(String(init?.body));
      const pair = { sourceCurrency: "JPY", targetCurrency, sourceAmount: 49_950 };
      return Response.json({
        ...pair, rate: .006, providedAmountType: "SOURCE", status: "PENDING", notices: [],
        createdTime: now.toISOString(), rateTimestamp: "2026-12-26T08:59:45Z",
        expirationTime: "2026-12-26T09:10:00Z", rateExpirationTime: "2026-12-26T09:03:00Z",
        paymentOptions: [{ payIn: "CARD" }, {
          ...pair, disabled: false, payIn: "BANK_TRANSFER", payOut: "BANK_TRANSFER", fee: fees,
          targetAmount: 298.8, allowedProfileTypes: ["BUSINESS"], ...option,
        }], ...response,
      });
    }
    if (new URL(String(url)).hostname === "api.frankfurter.dev" && reference)
      return Response.json([{ base: "JPY", quote: "USD", rate: reference, date: "2026-12-26" }]);
    return new Response(null, { status: 503 });
  });
}

afterEach(clearSharedCache);
describe("GMO Aozora corporate yen account via Wise", () => {
  it.each([["USD", "US"], ["GBP", "GB"]])("includes both fees exactly once for %s", async (to, country) => {
    const q = request(to, country);
    const fetcher = mock();
    const row = await japanSupplierPrice(q, fetcher, now);
    expect(JSON.parse(String(fetcher.mock.calls[1]?.[1]?.body))).toEqual({
      sourceCurrency: "JPY", targetCurrency: to, sourceAmount: 49_950, targetAmount: null,
    });
    expect(row).toMatchObject({ feeAmount: 200, feeCurrency: "JPY", recipientAmount: 298.8,
      rate: .006, expiresAt: "2026-12-26T09:03:00.000Z" });
    expect(japanSupplierEvidence(q, row!)?.bankFunding).toBeDefined();
    expect(japanSupplierEvidence(q, { ...row!, feeAmount: 150 })).toBeNull();
    expect(japanSupplierEvidence(q, { ...row!, providerSlug: "wise" })).toBeNull();
    expect(japanSupplierEvidence(q, { ...row!, source: { ...row!.source, url: "https://example.org" } })).toBeNull();
  });

  it.each([{ disabled: true }, { payOut: "SWIFT" }, { payIn: "BALANCE" }, { targetAmount: 300 },
    { targetCurrency: "GBP" }, { sourceAmount: 50_000 }, { allowedProfileTypes: ["PERSONAL"] },
    { fee: { ...fees, total: 175 } }, { fee: { ...fees, discount: 15 } }, { fee: { ...fees, partner: 10 } }])(
    "rejects unmatched bank options %j", async change => {
      expect(await japanSupplierPrice(request(), mock(change), now)).toBeNull();
    });

  it.each([{ rateTimestamp: "2026-12-26T08:51:00Z" }, { createdTime: "2026-12-26T10:00:00Z" },
    { expirationTime: now.toISOString() }, { rateExpirationTime: now.toISOString() },
    { rate: .01 }, { sourceAmount: 50_000 }, { notices: ["Additional fees may apply"] }])(
    "rejects stale, mismatched or conditional responses %j", async change => {
      expect(await japanSupplierPrice(request(), mock({}, change), now)).toBeNull();
    });

  it("excludes unsupported countries, wires, personal senders, and fractional-yen handling fees", async () => {
    const fetcher = mock(), q = request();
    for (const input of [request("USD", "GB"), request("AED", "AE"), { ...q, amount: 50_010 }, ...([
      { paymentMethod: "wire" }, { direction: "receive" }, { purpose: "salary" }, { profile: "personal" }, { country: "CN" },
    ] as const).map(c => ({ ...q, context: { ...q.context!, ...c } }))])
      expect(await japanSupplierPrice(input, fetcher, now)).toBeNull();
    expect(fetcher).not.toHaveBeenCalled();
  });

  it.each(["0.001", "BANK_TRANSFER", "api.wise.com", "fee.transferwise", "total_fee=parseInt", "sourceAmount = parseFloat"])(
    "never requests a payout after a calculator change to %s", async marker => {
      const fetcher = mock({}, {}, .006, formula.replace(marker, "changed"));
      expect(await japanSupplierPrice(request(), fetcher, now)).toBeNull();
      expect(fetcher).toHaveBeenCalledTimes(1);
    });

  it("shares only the formula check and bypasses it on fresh reads", async () => {
    const f = mock();
    await japanSupplierPrice(request(), f, now, true);
    await japanSupplierPrice(request("GBP", "GB"), f, now, true);
    expect(f).toHaveBeenCalledTimes(3);
    await japanSupplierPrice(request(), f, now, true, true);
    expect(f).toHaveBeenCalledTimes(5);
  });

  it.each([.006, .009, 0])("requires an independent benchmark (%s)", async reference => {
    const fetcher = mock({}, {}, reference);
    const result = await comparePrices(request(), { fetcher, fallbackFetcher: fetcher, now });
    const rows = result.rows.filter(row => row.providerSlug === "gmo-aozora" && !row.partial);
    if (reference === .006) expect(rows).toMatchObject([{ costComplete: true, profileAssessment: { priceApplicable: true } }]);
    else expect(rows).toHaveLength(0);
  });
});
