import { afterEach, describe, expect, it, vi } from "vitest";
import { comparePrices, type PriceCheckInput } from "../pricing.js";
import { businessSendEvidence, globalWebPayRoute } from "../public-pricing/business-send.js";
import { globalWebPayPublicPrice } from "../public-pricing/globalwebpay.js";
import { clearSharedCache } from "../public-pricing/shared-cache.js";

const now = new Date("2026-12-26T08:12:00Z");
const gb = "11111111-1111-4111-8111-111111111111";
const target = "22222222-2222-4222-8222-222222222222";
const country = "33333333-3333-4333-8333-333333333333";
const other = "44444444-4444-4444-8444-444444444444";
const host = "https://www.globalwebpay.com";
const fee = 3.4;
const bank = { name: "Bank transfer", isDefault: true, usesFundingPricing: true, fee,
  fundingFeeFixedAmount: 0, fundingFeePercentage: 0 };
const first = { minValue: 0, maxValue: 750, fxRate: 1.7 };
const second = { minValue: 750, maxValue: 10000, fxRate: 1.95 };
const base = { fee, fxRate: 3, marginBands: [first, second],
  paymentMethods: [{ ...bank, name: "Corporate card", isDefault: false, fundingFeePercentage: 3 }, bank] };
const html = 'Recipient gets <span>Bank transfer</span><select id="SourceCurrency"><option value="' + gb + '">GBP - Pound Sterling</option></select>';

function input(to = "EUR", destination = "DE", amount = 751): PriceCheckInput {
  return { sourceCurrency: "GBP", destinationCurrency: to, amount, destinationCountry: destination,
    context: { profile: "business", direction: "send", country: "GB", purpose: "services", paymentMethod: "local_bank" } };
}
function setup(patch: object = {}, options: { html?: string; markets?: unknown[]; to?: string; dest?: string;
  age?: string; date?: string; status?: number; type?: string; ref?: number } = {}) {
  const market = { countryId: country, currencyId: target, countryCode: options.dest ?? "DE", currencyCode: options.to ?? "EUR" };
  return vi.fn<typeof fetch>(async (url) => {
    const s = String(url);
    if (s.startsWith(host + "/") && !s.includes("/calculator/"))
      return new Response(options.html ?? html, { headers: { "content-type": "text/html; charset=utf-8" } });
    if (s === host + "/calculator/gettargetcurrencies/" + gb)
      return Response.json(options.markets ?? [{ ...market, countryId: other, countryCode: "NL" }, market]);
    if (s === host + "/calculator/getcalculatorparameters/" + gb + "/" + target + "/" + country) {
      return Response.json({ ...base, ...patch }, { status: options.status ?? 200,
        headers: { date: options.date ?? now.toUTCString(), age: options.age ?? "0", "content-type": options.type ?? "application/json" } });
    }
    if (s.startsWith("https://api.frankfurter.dev") && options.ref) {
      const query = new URL(s).searchParams;
      return Response.json([{ base: query.get("base"), quote: query.get("quotes"), date: "2026-12-26", rate: options.ref }]);
    }
    return new Response(null, { status: 503 });
  });
}
afterEach(clearSharedCache);
describe("UK local bank calculator", () => {
  it("uses the gross budget to select the tier and the full-precision rate on the net, without sending the customer amount", async () => {
    const get = setup();
    const row = await globalWebPayPublicPrice(input(), get, now);
    expect(row).toMatchObject({ feeAmount: 3.4, rate: 1.95, recipientAmount: 1457.82, delivery: "1–3 working days",
      observedMethods: { payIn: "Bank transfer", payOut: "Bank deposit" }, optionScope: { amount: 751, selection: "published_band" } });
    expect(row?.requestedProfile).toBeUndefined();
    expect(get).toHaveBeenCalledTimes(3);
    for (const [url, init] of get.mock.calls) {
      expect(String(url)).not.toContain("751");
      expect(init).toMatchObject({ method: "GET", credentials: "omit", redirect: "error" });
      expect(init?.body).toBeUndefined();
    }
  });

  it.each([["EUR","DE"], ["USD","US"], ["AUD","AU"], ["KES","KE"], ["PHP","PH"], ["ZAR","ZA"], ["CAD","CA"], ["NZD","NZ"], ["SGD","SG"]])(
    "prices only the selected bank route for %s and checks the profile, product, source and payout", async (to, dest) => {
      const request = input(to, dest);
      const fetcher = setup({}, { to, dest, ref: 1.99 });
      const result = await comparePrices(request, { now, fetcher, fallbackFetcher: fetcher });
      const row = result.rows.find(v => v.providerSlug === "globalwebpay")!;
      expect(row).toMatchObject({ costComplete: true, partial: false, profileAssessment: { priceApplicable: true },
        rate: 1.95, feeAmount: 3.4, feeCurrency: "GBP", side: "payer", recipientAmount: 1457.82 });
      expect(row.requestedProfile).toBeUndefined();
      expect(businessSendEvidence(request, row, null)).toBeTruthy();
      for (const patch of [{ source: { ...row.source, url: host + "/different" } }, { product: undefined }, { reportedDiscount: true },
        { optionScope: undefined }, { optionScope: { ...row.optionScope!, amount: 752 } },
        { observedMethods: { payIn: "Card", payOut: "Bank deposit" } }, { recipientAmount: 1457.85 }])
        expect(businessSendEvidence(request, { ...row, ...patch }, null)).toBeNull();
    });

  it("keeps unsupported currencies, B2C-only routes and wrong origins out of business comparisons", async () => {
    const get = setup();
    for (const request of [input("PKR", "PK"), input("BDT", "BD"), input("INR", "IN"), input("EUR", "FR"),
      input("USD", "DE"), input("EUR", "DE", 499.001), input("EUR", "DE", 10001),
      ...([{ country: "NZ" }, { paymentMethod: "card" }, { direction: "receive" }, { purpose: "salary" }, { profile: "personal" }] as const)
        .map(c => ({ ...input(), context: { ...input().context!, ...c } }))]) {
      expect(globalWebPayRoute(request)).toBeNull();
      expect(await globalWebPayPublicPrice(request, get, now)).toBeNull();
    }
    expect(get).not.toHaveBeenCalled();
  });

  it.each([
    { isAvailable: false }, { isPromotional: true }, { extraFee: 2 }, { fee: null }, { fee: 20 },
    { paymentMethods: [{ ...bank, isEnabled: false }] }, { marginBands: [{ ...second, promotion: true }] }, { paymentMethods: [] }, { paymentMethods: [bank, bank] },
    { paymentMethods: [{ ...bank, name: "Card" }] }, { paymentMethods: [{ ...bank, isDefault: false }] },
    { paymentMethods: [{ ...bank, fundingFeeFixedAmount: 8 }] }, { paymentMethods: [{ ...bank, fundingFeePercentage: 1 }] },
    { paymentMethods: [{ ...bank, usesFundingPricing: false }] }, { marginBands: [] }, { marginBands: [first] },
    { marginBands: [second, second] }, { marginBands: [{ ...second, fxRate: 0 }] }, { marginBands: [{ ...second, fxRate: "2" }] },
  ])("rejects conflicting, incomplete or ambiguous fees and bands", async patch => {
    expect(await globalWebPayPublicPrice(input(), setup(patch), now)).toBeNull();
  });

  it("selects the lower band at a shared endpoint and rejects overlapping or reversed bands", async () => {
    const at = input("EUR", "DE", 750);
    expect((await globalWebPayPublicPrice(at, setup(), now))?.rate).toBe(first.fxRate);
    expect((await globalWebPayPublicPrice(input("EUR", "DE", 750.01), setup(), now))?.rate).toBe(second.fxRate);
    const unrelated = { ...first, minValue: 3000, maxValue: 4000 };
    expect((await globalWebPayPublicPrice(at, setup({ marginBands:
      [first, unrelated, { ...second, fxRate: first.fxRate }] }), now))?.rate).toBe(first.fxRate);
    for (const marginBands of [[first, unrelated, second], [second, first], [{ ...first, maxValue: 751 }, second],
      [first, first, second], [first, { ...second, minValue: 749 }]])
      expect(await globalWebPayPublicPrice(at, setup({ marginBands }), now)).toBeNull();
  });

  it("does not guess another destination or use a non-currency identifier", async () => {
    const match = { countryCode: "DE", countryId: country, currencyCode: "EUR", currencyId: target };
    for (const options of [{ markets: [match, match] }, { markets: [match, { ...match, countryId: null }] }, { markets: [{ ...match, countryId: "../test" }] },
      { markets: [{ ...match, countryCode: "AT" }] }, { html: html + html }, { html: html.replace("GBP", "USD") }]) {
      const get = setup({}, options);
      expect(await globalWebPayPublicPrice(input(), get, now)).toBeNull();
      expect(get.mock.calls.length).toBeLessThan(3);
    }
  });

  it("shares a public board across budgets without caching a payout or silently updating its age", async () => {
    const get = setup({}, { age: "280" });
    const [r1, r2] = await Promise.all([input(), input("EUR", "DE", 711)]
      .map(q => globalWebPayPublicPrice(q, get, now, true)));
    expect(r1?.recipientAmount).toBe(1457.82);
    expect(r2?.recipientAmount).toBe(1202.92);
    expect(r2?.observedAt).toBe(new Date(now.getTime() - 280_000).toISOString());
    expect(await globalWebPayPublicPrice(input(), get, new Date(now.getTime() + 20_000), true)).toBeNull();
    expect(get).toHaveBeenCalledTimes(3);
  });

  it("rejects expired, future and mislabeled data and honours a denial across destinations", async () => {
    for (const options of [{ age: "300" }, { age: "-1" }, { date: "bad" }, { type: "text/html" },
      { date: new Date(now.getTime() + 120_000).toUTCString() }, { status: 429 }]) {
      expect(await globalWebPayPublicPrice(input(), setup({}, options), now)).toBeNull();
    }
    const fresh = setup();
    expect(await globalWebPayPublicPrice(input("USD", "US"), fresh, now, true, true)).toBeNull();
    expect(fresh).not.toHaveBeenCalled();
  });

  it.each([0, 1.65])("requires an independent FX check even if the calculator is internally consistent", async ref => {
    const fetcher = setup({}, { ref });
    const result = await comparePrices(input(), { now, fetcher, fallbackFetcher: fetcher });
    expect(result.rows.some(r => r.providerSlug === "globalwebpay")).toBe(false);
  });
});
