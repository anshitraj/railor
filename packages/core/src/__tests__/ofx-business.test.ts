import { afterEach, describe, expect, it, vi } from "vitest";
import { comparePrices, type PriceCheckInput } from "../pricing.js";
import { businessSendEvidence } from "../public-pricing/business-send.js";
import { ofxPublicPrice } from "../public-pricing/us-bank-remittances.js";
import { clearSharedCache } from "../public-pricing/shared-cache.js";
import { isActionableCompleteQuote } from "../public-pricing/live-completeness.js";

const now = new Date("2026-12-25T11:00:00Z");
const send = (currency = "GBP", country = "GB", amount = 10000): PriceCheckInput => ({
  sourceCurrency: currency, destinationCurrency: "INR", destinationCountry: "IN", amount,
  context: { country, direction: "send", profile: "business", purpose: "services", paymentMethod: "local_bank" },
});

function calculator(changes = {}, second = {}, reference = 80) {
  return vi.fn<typeof fetch>(async url => {
    const endpoint = new URL(String(url));
    if (endpoint.hostname === "api.ofx.com" && endpoint.pathname.includes("/Corporate/")) {
      const [currency, , amount] = endpoint.pathname.split("/").slice(-3);
      const fee = Number(amount) < 10000 ? 15 : 0;
      const rate = amount === "985" ? 79 : 80;
      return Response.json({
        CustomerRate: rate, CustomerAmount: Number(amount) * rate, DeliveryCountry: "India",
        DeliveryTime: 2, Fee: fee, FeeFreeThreshold: 10000, DefaultFee: 15,
        Message: "Sorry, min. transfer amount is " + currency + " 80", ...changes,
        ...(amount === "985" ? second : {}),
      });
    }
    if (endpoint.hostname === "api.frankfurter.dev" && reference)
      return Response.json([{ base: "GBP", quote: "INR", date: "2026-12-25", rate: reference }]);
    return new Response(null, { status: 503 });
  });
}

afterEach(clearSharedCache);

describe("OFX corporate bank payments to India", () => {
  it("requires independent FX and passes through both business and bank evidence", async () => {
    const input = send();
    const fetcher = calculator();
    const { rows } = await comparePrices(input, { fetcher, fallbackFetcher: fetcher, now });
    const row = rows.find(r => r.providerSlug === "ofx");
    expect(row).toMatchObject({ basis: "live_public", feeAmount: 0, costComplete: true, partial: false,
      recipientAmount: 800000, profileAssessment: { priceApplicable: true } });
    expect(isActionableCompleteQuote(row!)).toBe(true);
    expect(row!.profileAssessment?.sources.some(s => s.url.includes("/are-there-any-transfer-fees/"))).toBe(true);
    expect(businessSendEvidence(send("GBP", "GB", 9999), row!, null)).toBeNull();
    expect(businessSendEvidence(input, { ...row!, reportedDiscount: true }, null)).toBeNull();
  });
  it.each([0, 95])("declines missing or conflicting benchmark %s", async reference => {
    const fetcher = calculator({}, {}, reference);
    const { rows } = await comparePrices(send(), { fetcher, fallbackFetcher: fetcher, now });
    expect(rows.some(r => r.providerSlug === "ofx" && !r.partial)).toBe(false);
  });
  it.each([["USD", "US"], ["EUR", "DE"], ["CAD", "CA"]])("checks fee-free %s quotes", async (currency, country) => {
    const input = send(currency, country);
    const row = await ofxPublicPrice(input, calculator(), now);
    expect(businessSendEvidence(input, row!, null)?.bankFunding).toBeDefined();
  });
  it("re-quotes the exact budget after the Canadian fee", async () => {
    const fetcher = calculator();
    const row = await ofxPublicPrice(send("CAD", "CA", 1000), fetcher, now);
    expect(fetcher).toHaveBeenCalledTimes(2);
    expect(row).toMatchObject({ rate: 79, feeAmount: 15, recipientAmount: 985 * 79, costComplete: true });
    expect((await ofxPublicPrice(send("CAD", "CA", 1000), calculator({}, { Fee: 5 }), now))?.costComplete).toBe(false);
  });
  it.each([{ DeliveryCountry: "UK" }, { Message: "Unavailable" }, { DeliveryTime: null },
    { CustomerAmount: 799999 }, { Fee: 2 }, { Message: "Sorry, min. transfer amount is GBP 15000" },
    { Message: "Sorry, min. transfer amount is USD 80" }, { FeeFreeThreshold: 20000 }])(
    "keeps inconsistent results outside the ranking", async changes => {
      expect((await ofxPublicPrice(send(), calculator(changes), now))?.costComplete).toBe(false);
    });
  it("holds a conflicting regional fee and unsupported senders", async () => {
    for (const input of [send("GBP", "GB", 1000), send("EUR", "ES"), send("SGD", "SG")])
      expect((await ofxPublicPrice(input, calculator(), now))?.costComplete).toBe(false);
  });
});
