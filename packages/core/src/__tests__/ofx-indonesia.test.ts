import { afterEach, describe, expect, it, vi } from "vitest";
import { comparePrices, type PriceCheckInput } from "../pricing.js";
import { businessSendEvidence } from "../public-pricing/business-send.js";
import { isActionableCompleteQuote } from "../public-pricing/live-completeness.js";
import { ofxPublicPrice } from "../public-pricing/us-bank-remittances.js";
import { clearSharedCache } from "../public-pricing/shared-cache.js";

const now = new Date("2026-12-10T11:00:00Z");
const input: PriceCheckInput = {
  amount: 10_000, sourceCurrency: "USD", destinationCurrency: "IDR", destinationCountry: "ID",
  context: { country: "US", profile: "business", direction: "send", purpose: "services", paymentMethod: "local_bank" },
};

function mockCalculator(changes = {}) {
  return vi.fn<typeof fetch>(async url => {
    const endpoint = new URL(String(url));
    if (endpoint.hostname === "api.ofx.com" && endpoint.pathname.includes("/Corporate/USD/IDR/"))
      return Response.json({
        CustomerRate: 15500, CustomerAmount: Number(endpoint.pathname.split("/").at(-1)) * 15500,
        DeliveryCountry: "Indonesia", DeliveryTime: 3,
        Fee: 0, FeeFreeThreshold: 8000, DefaultFee: 6,
        Message: "Sorry, min. transfer amount is USD 120", ...changes,
      });
    if (endpoint.hostname === "api.frankfurter.dev")
      return Response.json([{ base: "USD", quote: "IDR", date: "2026-12-10", rate: 15580 }]);
    return new Response(null, { status: 503 });
  });
}

afterEach(clearSharedCache);

describe("OFX US business payments to Indonesia", () => {
  it("keeps the exact rupiah payout and corporate delivery window for the Indonesian bank route", async () => {
    const fetcher = mockCalculator();
    const { rows } = await comparePrices(input, { fetcher, fallbackFetcher: fetcher, now });
    const row = rows.find(r => r.providerSlug === "ofx");
    expect(row).toMatchObject({
      basis: "live_public", partial: false, costComplete: true,
      product: { id: "ofx:us-id-business-bank", label: "OFX Business · Local IDR bank payment" }, recipientAmount: 155000000,
      optionScope: { to: "IDR" }, feeAmount: 0, delivery: "1–3 business days",
      source: { url: "https://www.ofx.com/en-us/send-money/indonesia/" },
    });
    expect(isActionableCompleteQuote(row!)).toBe(true);
    expect(businessSendEvidence(input, row!, null)?.bankFunding).toBeDefined();
    expect(businessSendEvidence({ ...input, amount: 1000 }, row!, null)).toBeNull();
  });
  it.each([
    { DeliveryCountry: "Brazil" }, { DeliveryTime: null }, { DeliveryTime: 0 },
    { CustomerAmount: 155000000.001 },
    { Message: "Sign-up bonus" }, { CustomerAmount: 155000001 }, { FeeFreeThreshold: 12000 },
  ])("rejects a mismatched corporate quote %#", async changes => {
    const row = await ofxPublicPrice(input, mockCalculator(changes), now);
    expect(row?.costComplete).not.toBe(true);
  });
  it("does not assume a waived fee or apply conflicting generic terms below the threshold", async () => {
    const row = await ofxPublicPrice({ ...input, amount: 1000 }, mockCalculator({ Fee: 6 }), now);
    expect(row?.costComplete).toBe(false);
  });
});
