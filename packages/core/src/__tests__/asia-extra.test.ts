import type { Page } from "playwright-core";
import { describe, expect, it, vi } from "vitest";
import type { PriceCheckInput } from "../pricing.js";
import { asiaExtraBrowserQuotes, asiaExtraQuotes } from "../public-pricing/asia-extra.js";

const now = new Date("2026-01-10T05:30:00Z");
const jpy: PriceCheckInput = {
  amount: 30000, sourceCurrency: "JPY", destinationCurrency: "PHP", destinationCountry: "PH",
  context: { country: "JP", purpose: "personal", profile: "personal", direction: "send", paymentMethod: "transfer_service" },
};
const aud: PriceCheckInput = {
  ...jpy, sourceCurrency: "AUD", destinationCurrency: "INR", destinationCountry: "IN",
  context: { ...jpy.context!, country: "AU" },
};
const toAustralia = { ...jpy, destinationCurrency: "AUD", destinationCountry: "AU" };
const board = "Last update : 2026/01/10 14:15 Philippines 10,000 JPY = 4,200.00 PHP Philippines - Rates for General Cash Pick Up";
const fees = '<div class="transfer-fees-container country-PH"><table>From ¥1,000 to ¥30,000 ¥ 500 From ¥30,001 to ¥500,000 ¥ 900</table></div>' +
  '<div class="limits-container country-PH"><table>Agent Collect Point PHP 55,000</table></div>';
const brastel = (rates = board, tiers = fees): typeof fetch => async url => new Response(String(url).endsWith("/rates") ? rates : tiers);
const calculator = "AUD Australian Dollar INR Indian Rupee Rate: 61.25 Fees: AUD Payout: Bank Account " +
  "<script>function updateAmount() { fees = 6; if (pay > 2000) { fees = 0; } trans = (parseFloat(pay)) * parseFloat(rate); }</script>";

describe("public transfer calculators", () => {
  it("uses the board update time and deducts one tiered fee for the whole budget", async () => {
    expect(await asiaExtraQuotes({ ...jpy, amount: 30500 }, now, brastel())).toMatchObject([{
      providerSlug: "brastel-remit", rate: 0.42, recipientAmount: 12600, feeAmount: 500,
      observedMethods: { payIn: "", payOut: "Cash pickup" },
      partial: true, costComplete: false, observedAt: "2026-01-10T05:15:00.000Z", expiresAt: "2026-01-10T07:15:00.000Z",
    }]);
    expect(await asiaExtraQuotes({ ...jpy, amount: 31000 }, now, brastel())).toMatchObject([{ feeAmount: 900, recipientAmount: 12642 }]);
  });

  it("rejects gaps in exact budgets, over-limit payouts, stale or mismatched sources", async () => {
    for (const amount of [1250, 30600, 200000]) expect(await asiaExtraQuotes({ ...jpy, amount }, now, brastel())).toEqual([]);
    for (const rates of [board.replace("14:15", "12:30"), board.replace("14:15", "14:31"), board.replace("Cash", "Bank")]) {
      expect(await asiaExtraQuotes(jpy, now, brastel(rates))).toEqual([]);
    }
    expect(await asiaExtraQuotes(jpy, now, brastel(board, fees.replace("country-PH", "country-ID")))).toEqual([]);
    expect(await asiaExtraQuotes(jpy, now, async () => { throw new Error("offline"); })).toEqual([]);
  });

  it("handles the strict GMT fee threshold, integer payout and missing fee rule", async () => {
    const read = async () => new Response(calculator);
    expect(await asiaExtraQuotes({ ...aud, amount: 2000 }, now, read)).toMatchObject([{
      providerSlug: "gmt-money", feeAmount: 6, recipientAmount: 122132, partial: true,
      observedMethods: { payIn: "", payOut: "Bank deposit" },
    }]);
    // A budget just above the cutoff covers either principal 1995 plus a fee
    // of 6, or principal 2001 with no fee. The published rule permits the latter.
    expect(await asiaExtraQuotes({ ...aud, amount: 2001 }, now, read)).toMatchObject([{ feeAmount: 0, recipientAmount: 122561 }]);
    const higherThreshold = async () => new Response(calculator.replace("pay > 2000", "pay > 3200"));
    expect(await asiaExtraQuotes({ ...aud, amount: 2001 }, now, higherThreshold)).toMatchObject([{ feeAmount: 6, recipientAmount: 122193 }]);
    expect(await asiaExtraQuotes(aud, now, async () => new Response(calculator.replace("fees = 6", "fees = unknown")))).toEqual([]);
  });

  it("skips unsupported markets, contexts, and methods before making requests", async () => {
    const fetcher = vi.fn();
    const open = vi.fn();
    for (const patch of [{ country: "GB" }, { profile: "business" }, { paymentMethod: "card" }, { direction: "receive" }] as const) {
      const context = { ...jpy.context!, ...patch };
      expect(await asiaExtraQuotes({ ...jpy, context }, now, fetcher)).toEqual([]);
      expect(await asiaExtraBrowserQuotes({ ...toAustralia, context }, now, open)).toEqual([]);
    }
    expect(await asiaExtraQuotes({ ...aud, destinationCountry: "GB" }, now, fetcher)).toEqual([]);
    expect(await asiaExtraBrowserQuotes(jpy, now, open)).toEqual([]);
    expect(fetcher).not.toHaveBeenCalled();
    expect(open).not.toHaveBeenCalled();
  });

  it("checks the recalculated JRF payout and closes the browser page on all paths", async () => {
    const close = vi.fn(async () => {});
    const payout = vi.fn().mockResolvedValueOnce("280.00").mockResolvedValueOnce("250.00");
    const input = { fill: vi.fn(), press: vi.fn(), inputValue: async () => "30,000" };
    const fields = { first: () => input, last: () => ({ inputValue: payout }), count: async () => 2 };
    const text = "Account Deposit 1 JPY = 0.01 AUD Sending amount JPY ¥2,000 JRF Service fee AUD 0.01 Exchange Rate *JPY Amount including Service Charge Receiving amount AUD";
    const page = {
      goto: vi.fn(async () => ({ ok: () => true })),
      url: () => "https://www.jpremit.com/feerate",
      locator: (s: string) => s === "body" ? { innerText: async () => text } : fields,
      waitForFunction: vi.fn(), close,
    };
    const open = async () => page as unknown as Page;
    expect(await asiaExtraBrowserQuotes(toAustralia, now, open)).toMatchObject([{
      providerSlug: "jrf", rate: 0.01, feeAmount: 2000, recipientAmount: 280, partial: true,
      observedMethods: { payIn: "", payOut: "Bank deposit" },
    }]);
    expect(await asiaExtraBrowserQuotes(toAustralia, now, open)).toEqual([]);
    page.goto.mockRejectedValueOnce(new Error("timed out"));
    expect(await asiaExtraBrowserQuotes(toAustralia, now, open)).toEqual([]);
    expect(close).toHaveBeenCalledTimes(3);
  });
});
