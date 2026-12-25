import { afterEach, describe, expect, it } from "vitest";
import { wiseQuoteToUnified } from "../payments/adapters/wise.js";
import { comparePrices, type PriceCheckInput } from "../pricing.js";
import { clearSharedCache } from "../public-pricing/shared-cache.js";

const now = new Date("2026-08-03T09:00:00Z");
const request = { sourceAsset: "USD", destinationCurrency: "EUR", amount: 1000 };
const input: PriceCheckInput = {
  sourceCurrency: "USD", destinationCurrency: "EUR", destinationCountry: "DE", amount: 1000, includeMarket: true,
  context: { profile: "personal", purpose: "personal", direction: "send", country: "US" },
};

function body(estimatedDelivery?: string) {
  return {
    sourceCurrency: "USD", sourceAmount: 1000, targetCurrency: "EUR", rate: 0.9,
    paymentOptions: [{
      sourceAmount: 1000, targetAmount: 891, fee: { total: 10 }, payIn: "BANK_TRANSFER", payOut: "BANK_TRANSFER",
      disabled: false, estimatedDelivery, formattedEstimatedDelivery: "by Monday", allowedProfileTypes: ["PERSONAL"],
    }],
  };
}

afterEach(clearSharedCache);

describe("comparison coverage", () => {
  it.each([["min", "minimum"], ["max", "maximum"]])("explains a rejected amount only when every matched Wise option agrees on %s", async (code, limit) => {
    const quote = body();
    const bank = { ...quote.paymentOptions[0]!, disabled: true, disabledReason: { code: "error.quote.targetAmount." + code } };
    const balance = { ...bank, payIn: "BALANCE" };
    const read = async (last: object) => {
      const fetcher: typeof fetch = async url => String(url).includes("api.wise.com/v3/quotes")
        ? Response.json({ ...quote, paymentOptions: [bank, { ...balance, ...last }] }) : new Response(null, { status: 404 });
      return comparePrices(input, { fetcher, now });
    };
    const result = await read({});
    expect(result.rows.some(row => row.providerSlug === "wise" && row.basis === "live_public")).toBe(false);
    expect(result.unavailable.find(row => row.amountLimit)).toMatchObject({ providerSlug: "wise", amountLimit: limit });
    for (const mixed of [{ disabled: false }, { disabledReason: null }, { disabledReason: { code: "error.quote.unknown" } }]) {
      expect((await read(mixed)).unavailable.some(row => row.amountLimit)).toBe(false);
    }
  });

  it("uses the USD equivalent for Philippine business limits instead of treating PHP as dollars", async () => {
    const request: PriceCheckInput = { ...input, sourceCurrency: "PHP", amount: 50_000, destinationCurrency: "ZAR", destinationCountry: "ZA",
      context: { profile: "business", country: "PH", purpose: "services", direction: "send" } };
    const read = async (usd: number | null) => {
      const fetcher: typeof fetch = async (url, init) => {
        if (!String(url).endsWith("/v3/quotes")) return new Response(null, { status: 404 });
        const { sourceCurrency, targetCurrency, sourceAmount } = JSON.parse(String(init?.body));
        const rate = targetCurrency === "USD" ? usd : 0.25;
        if (!rate) return new Response(null, { status: 404 });
        const scope = { sourceCurrency, targetCurrency, sourceAmount };
        return Response.json({ ...scope, rate, paymentOptions: [{
          ...scope, allowedProfileTypes: ["BUSINESS", "PERSONAL"], disabled: false, fee: { total: 5 },
          payIn: "BANK_TRANSFER", payOut: "BANK_TRANSFER", targetAmount: (sourceAmount - 5) * rate,
        }] });
      };
      const result = await comparePrices(request, { fetcher, now });
      return result.rows.find(row => row.providerSlug === "wise" && row.basis === "live_public");
    };
    expect((await read(0.02))?.profileAssessment?.priceApplicable).toBe(true);
    expect((await read(0.25))?.profileAssessment?.priceApplicable).not.toBe(true);
    expect((await read(null))?.profileAssessment?.priceApplicable).not.toBe(true);
  });

  it("recognizes a specifically priced business bank product while keeping account approval separate", async () => {
    const business: PriceCheckInput = { ...input, context: { ...input.context!, profile: "business", purpose: "services" } };
    const base = body();
    const option = { ...base.paymentOptions[0]!, sourceCurrency: "USD", targetCurrency: "EUR", allowedProfileTypes: ["BUSINESS"] };
    const read = async (changes: object, route = business) => {
      const fetcher: typeof fetch = async url => String(url).includes("api.wise.com/v3/quotes")
        ? Response.json({ ...base, paymentOptions: [{ ...option, ...changes }] }) : new Response(null, { status: 404 });
      const result = await comparePrices(route, { fetcher, now });
      return result.rows.find(row => row.providerSlug === "wise");
    };
    expect(await read({})).toMatchObject({ partial: false, costComplete: true, requestedProfile: "business", shortfall: null,
      profileAssessment: { status: "unconfirmed", priceApplicable: true } });
    for (const patch of [{ allowedProfileTypes: undefined }, { sourceCurrency: undefined }, { targetAmount: 890 },
      { fee: { total: 10, discount: 1 } }, { payIn: "BALANCE" }, { disabled: true }]) {
      expect((await read(patch))?.profileAssessment?.priceApplicable).not.toBe(true);
    }
    expect((await read({}, { ...business, destinationCountry: "FR" }))?.profileAssessment?.priceApplicable).not.toBe(true);
    expect((await read({}, { ...business, context: { ...business.context!, purpose: "goods" } }))?.profileAssessment?.priceApplicable).not.toBe(true);
  });

  it.each([
    ["PHP", "PH", "GBP", "GB"], ["PHP", "PH", "ZAR", "ZA"], ["USD", "US", "SGD", "SG"],
    ["GBP", "GB", "NGN", "NG"], ["SGD", "SG", "INR", "IN"], ["AUD", "AU", "PHP", "PH"],
  ])("checks Wise Business bank evidence for %s (%s) to %s (%s)", async (sourceCurrency, country, targetCurrency, destinationCountry) => {
    const route: PriceCheckInput = { ...input, sourceCurrency, destinationCurrency: targetCurrency, destinationCountry,
      context: { profile: "business", country, purpose: "services", direction: "send" } };
    const base = body();
    const option = { ...base.paymentOptions[0]!, sourceCurrency, targetCurrency, allowedProfileTypes: ["BUSINESS"] };
    const fetcher: typeof fetch = async url => String(url).includes("api.wise.com/v3/quotes")
      ? Response.json({ ...base, sourceCurrency, targetCurrency, paymentOptions: [option] }) : new Response(null, { status: 404 });
    const result = await comparePrices(route, { fetcher, now });
    const row = result.rows.find(row => row.providerSlug === "wise");
    expect(row).toMatchObject({ partial: false, costComplete: true,
      profileAssessment: { priceApplicable: true, status: "unconfirmed" } });
    for (const code of [sourceCurrency, targetCurrency]) {
      expect(row?.profileAssessment?.sources.some(item => item.url.endsWith("/guide-to-" + code.toLowerCase() + "-transfers"))).toBe(true);
    }
    const otherCountry = await comparePrices({ ...route, destinationCountry: "CA" }, { fetcher, now });
    expect(otherCountry.rows.find(row => row.providerSlug === "wise")?.profileAssessment?.priceApplicable).not.toBe(true);
  });

  it.each([
    ["NGN", "NG", "ngLocalAccountNgn", "Bank deposit", true],
    ["KES", "KE", "keWallet", "Mobile wallet", false],
    ["ZAR", "ZA", "zaAccount", "SWIFT", false],
    ["USD", "US", "paymentLink", "Payment link", false],
    ["USD", "US", "ngLocalAccountNgn", "", false],
  ] as const)("distinguishes TransferGo payout method on %s / %s / %s", async (currency, destinationCountry, code, payOut, ranked) => {
    const route: PriceCheckInput = { ...input, sourceCurrency: "GBP", destinationCurrency: currency, destinationCountry,
      context: { profile: "business", country: "GB", purpose: "services", direction: "send" } };
    const option = {
      bookingToken: ["example", Buffer.from(JSON.stringify({ transferRoute: { senderType: "business" } })).toString("base64url"), "test"].join("."),
      promotion: { isApplied: false, isFxDiscountApplied: false },
      payIn: { code: "bank" }, payOut: { code, supportedTypes: ["business"] }, code: "bank-" + code,
      corridor: { fromCountry: "GB", toCountry: destinationCountry }, availability: { isAvailable: true },
      rate: { fromCurrency: "GBP", toCurrency: currency, value: 1 }, fee: { currency: "GBP", value: 2 },
      sendingAmount: { value: 1000, currency: "GBP" }, totalSendingAmount: { value: 1000, currency: "GBP" },
      receivingAmount: { value: 998, currency },
    };
    const fetcher: typeof fetch = async url => String(url).includes("my.transfergo.com/api/booking/quotes")
      ? Response.json({ options: [option] }) : new Response(null, { status: 404 });
    const result = await comparePrices(route, { fetcher, now });
    const row = result.rows.find(row => row.providerSlug === "transfergo" && row.basis === "live_public");
    expect(row?.observedMethods?.payOut).toBe(payOut);
    expect(row?.profileAssessment?.priceApplicable).toBe(ranked);
  });

  it("requires a business calculator's exact route, total spend and bank delivery before comparing its payout", async () => {
    const route: PriceCheckInput = { ...input, sourceCurrency: "GBP", context: { profile: "business", country: "GB", purpose: "services", direction: "send" } };
    const option = {
      bookingToken: ["example", Buffer.from(JSON.stringify({ transferRoute: { senderType: "business" } })).toString("base64url"), "test"].join("."),
      promotion: { isApplied: false, isFxDiscountApplied: false },
      payIn: { code: "bank" }, payOut: { code: "iban", supportedTypes: ["personal", "business"] }, code: "bank-iban", corridor: { fromCountry: "GB", toCountry: "DE" },
      availability: { isAvailable: true }, rate: { fromCurrency: "GBP", toCurrency: "EUR", value: 1 },
      fee: { currency: "GBP", value: 5 }, sendingAmount: { value: 1000, currency: "GBP" },
      totalSendingAmount: { value: 1000, currency: "GBP" }, receivingAmount: { value: 995, currency: "EUR" },
    };
    const read = async (changes: object) => {
      const fetcher: typeof fetch = async url => String(url).includes("my.transfergo.com/api/booking/quotes") && String(url).includes("business=1")
        ? Response.json({ options: [{ ...option, ...changes }] }) : new Response(null, { status: 404 });
      const result = await comparePrices(route, { fetcher, now });
      return result.rows.find(row => row.providerSlug === "transfergo");
    };
    expect(await read({})).toMatchObject({ partial: false, costComplete: true, profileAssessment: { status: "unconfirmed", priceApplicable: true } });
    for (const patch of [{ bookingToken: undefined }, { promotion: undefined }, { totalSendingAmount: undefined }, { payOut: { code: "iban", supportedTypes: ["personal"] } },
      { payOut: { code: "iban" } }, { corridor: undefined }, { promotion: { isApplied: true } },
      { code: "bank-mobileWallet", payOut: { code: "mobileWallet" } }, { fee: { currency: "GBP", value: 5, valueBeforeDiscount: 9 } },
      { code: "bank-accountIdentifier", payOut: { code: "accountIdentifier" } }]) {
      expect((await read(patch))?.profileAssessment?.priceApplicable).not.toBe(true);
    }
  });

  it("compares Atlantic Money's live standard business option only on a documented domestic route", async () => {
    const route: PriceCheckInput = { ...input, sourceCurrency: "GBP",
      context: { country: "GB", direction: "send", profile: "business", purpose: "services" } };
    const money = (amount: number, code = "GBP") => ({ amount, currency: { code } });
    const standard = {
      checks: [], entryMode: "source", deliveryOption: { type: "standard", deliveryDate: "2026-08-05T09:00:00Z" },
      sourceMoney: money(1000), destinationMoney: money(1196.40, "EUR"),
      totalFee: money(3), fixedFee: money(3), fixedFeeWithoutPromo: money(3),
      quote: { rate: 1.2, type: "live", expiresAt: "2026-08-03T09:05:00Z" },
    };
    const read = async (patch: object, request = route) => {
      const fetcher: typeof fetch = async url => String(url).includes("api.atlantic.money/")
        ? Response.json({ payload: { results: [{ ...standard, ...patch }] } }) : new Response(null, { status: 404 });
      const result = await comparePrices(request, { fetcher, now });
      return result.rows.find(row => row.providerSlug === "atlantic-money" && row.basis === "live_public");
    };
    expect(await read({})).toMatchObject({
      partial: false, costComplete: true, delivery: "2 days", profileAssessment: { status: "unconfirmed", priceApplicable: true },
      source: { url: "https://atlantic.money/gb/en/business" },
      observedMethods: { payIn: "Bank transfer", payOut: "Bank deposit" },
    });
    for (const patch of [{ checks: [{}] }, { entryMode: "target" }, { fixedFee: undefined },
      { fixedFeeWithoutPromo: money(7) }, { fixedFee: money(3, "USD") }, { destinationMoney: money(1197, "EUR") },
      { quote: { ...standard.quote, type: "frozen" } }, { quote: { ...standard.quote, expiresAt: now.toISOString() } }]) {
      expect((await read(patch))?.profileAssessment?.priceApplicable).not.toBe(true);
    }
    expect(await read({}, { ...route, destinationCountry: "US" })).toBeUndefined();
  });

  it.each([
    ["2026-08-03T09:03:01Z", 4], ["2026-08-04T14:30:00+05:30", 1440],
    ["2026-08-03T09:00:00Z", undefined], ["2026-08-02T09:00:00Z", undefined],
    ["2026-08-04T09:00:00", undefined], ["invalid", undefined],
  ])("measures only a future provider timestamp with a time zone (%s)", (stamp, expected) => {
    const quote = wiseQuoteToUnified(body(stamp), request, "public_published", now);
    expect(quote.estimatedArrivalMinutes).toBe(expected);
  });

  it.each([
    ["2026-08-03T09:04:00Z", "4 min"], ["2026-08-03T10:30:00Z", "1 hr 30 min"],
    ["2026-08-04T09:00:00Z", "1 day"], ["2026-08-05T09:00:00Z", "2 days"],
  ])("prefers the actual quote interval over a weekday (%s)", async (stamp, duration) => {
    const fetcher = (async url => String(url).includes("api.wise.com/v3/quotes")
      ? Response.json(body(stamp)) : new Response("", { status: 404 })) as typeof fetch;
    const result = await comparePrices(input, { fetcher, now });
    expect(result.rows.find(r => r.providerSlug === "wise")?.delivery).toBe(duration);
  });

  it("does not reuse an individual OFX response for a corporate inquiry or vice versa", async () => {
    const requests: string[] = [];
    const publicTransport = (async url => {
      const href = String(url);
      if (href.includes("api.ofx.com/") && href.includes("/spotrate/")) {
        const corporate = href.includes("/Corporate/");
        requests.push(corporate ? "business" : "personal");
        const rate = corporate ? .94 : .91;
        return Response.json({ CustomerRate: rate, CustomerAmount: rate * 1000, Fee: 5, DeliveryTime: 2 });
      }
      return new Response("", { status: 404 });
    }) as typeof fetch;
    clearSharedCache();
    for (const profile of ["personal", "business", "personal"] as const) {
      const result = await comparePrices({ ...input, context: {
        ...input.context!, profile, purpose: profile === "business" ? "services" : "personal",
      } }, { publicTransport, now });
      expect(result.rows.find(row => row.providerSlug === "ofx")?.rate).toBe(profile === "business" ? .94 : .91);
    }
    expect(requests).toEqual(["personal", "business"]);
  });
});
