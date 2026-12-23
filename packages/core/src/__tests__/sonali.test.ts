import { describe, expect, it, vi } from "vitest";
import type { PriceCheckInput } from "../pricing.js";
import { sonaliQuotes } from "../public-pricing/sonali.js";

const input: PriceCheckInput = {
  sourceCurrency: "USD", destinationCurrency: "BDT", amount: 500, destinationCountry: "BD",
  context: { country: "US", profile: "personal", direction: "send", purpose: "personal" },
};
const now = new Date("2025-01-01T00:00:00Z");
const pages: Record<string, string> = {
  "index.asp": "Bangladesh from USA You Send $ USD Recipient Gets ৳ BDT The current exchange rate is 1 USD = 12.345 Taka Continue",
  "rates.asp": "Conversion Rate: 1 USD = 12.345 Taka Calculator: Dollar to Taka",
  "faq.html": "At present, Sonali Exchange Co. Inc. charges a $0 fee to the senders for promotional purposes. The regular fee structure is as follows:",
  "sonaliterms.html": "At present, Sonali does not charge any fee from the Sender.",
};

function source(changes: Record<string, string> = {}) {
  return vi.fn(async (url: RequestInfo | URL) => {
    const name = new URL(String(url)).pathname.slice(1);
    const text = changes[name] ?? pages[name];
    return new Response(text, { status: text ? 200 : 503 });
  });
}

describe("Sonali Exchange US to Bangladesh promotion", () => {
  it("keeps the offer separate from ordinary or complete transfers", async () => {
    expect(await sonaliQuotes(input, now, source())).toMatchObject([{
      providerSlug: "sonali-exchange-company", reportedDiscount: true, partial: true,
      feeAmount: 0, feeCurrency: "USD", rate: 12.345, recipientAmount: 6172.5, costComplete: false,
      product: { id: "sonali-promotional" }, expiresAt: "2025-01-01T01:00:00.000Z",
    }]);
  });

  it.each([
    ["faq.html", pages["faq.html"]!.replace("$0", "$1")],
    ["sonaliterms.html", "See updated fees"],
    ["index.asp", pages["index.asp"]!.replace("USD = 12", "USD = 15")],
    ["index.asp", pages["index.asp"]!.replace("BDT", "INR")],
    ["rates.asp", ""],
  ])("skips the promotion if %s changes or disappears", async (page, body) => {
    expect(await sonaliQuotes(input, now, source({ [page]: body }))).toEqual([]);
  });

  it("skips amounts, countries and profiles outside the tested scope without a request", async () => {
    const get = source();
    const mismatches: PriceCheckInput[] = [
      { ...input, amount: 200 }, { ...input, destinationCountry: "IN" },
      { ...input, context: { ...input.context!, country: "CA" } },
      { ...input, context: { ...input.context!, profile: "business" } },
      { ...input, context: { ...input.context!, direction: "receive" } },
      { ...input, context: { ...input.context!, paymentMethod: "wire" } },
    ];
    for (const other of mismatches) expect(await sonaliQuotes(other, now, get)).toEqual([]);
    expect(get).not.toHaveBeenCalled();
  });
});
