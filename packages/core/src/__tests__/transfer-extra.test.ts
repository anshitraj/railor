import type { Page } from "playwright-core";
import { describe, expect, it, vi } from "vitest";
import type { PriceCheckInput } from "../pricing.js";
import { transferExtraBrowserQuotes } from "../public-pricing/transfer-extra.js";

const now = new Date("2026-01-01T00:00:00Z");
function send(country: string, sourceCurrency: string, destinationCountry: string, destinationCurrency: string): PriceCheckInput {
  return {
    sourceCurrency, destinationCurrency, destinationCountry, amount: 200,
    context: { country, profile: "personal", purpose: "personal", direction: "send" },
  };
}
const aud = send("AU", "AUD", "ID", "IDR");
const gbp = send("GB", "GBP", "GH", "GHS");
const eur = send("FR", "EUR", "GN", "GNF");
const nzd = send("NZ", "NZD", "TO", "TOP");

/** A synthetic public calculator that updates when its visible principal changes. */
function fakeCalculator(render: (principal: number) => { text: string; payout: string }, country = "FR") {
  let url = "";
  let principal = 0;
  const changes: number[] = [];
  const close = vi.fn(async () => undefined);
  const update = (value: string) => {
    principal = Number(value);
    if (principal) changes.push(principal);
  };
  function field(selector: string, n = 0) {
    return {
      first: () => field(selector),
      nth: (index: number) => field(selector, index),
      fill: update, pressSequentially: update, press: vi.fn(), click: vi.fn(),
      innerText: () => render(principal).text,
      inputValue: () => {
        if (selector === "select:visible") return ["EN", "Cash Pickup", "DebitCard"][n];
        if (selector.startsWith("input[type=number]") && n === 1) return "";
        if (/destinationCountry|receivingAmount|convert-to/.test(selector)) return render(principal).payout;
        return String(principal);
      },
      getAttribute: (key: string) => key === "src" ? "/" + (n ? "GN" : country) + ".png" : render(principal).payout,
    };
  }
  const page = {
    close, setDefaultTimeout: vi.fn(), waitForTimeout: vi.fn(),
    goto: async (target: string) => { url = target; return { ok: () => true }; },
    url: () => url, locator: field, getByRole: () => field("country"),
  };
  return { page, changes, close, open: async () => page as unknown as Page };
}

describe("Guest transfer calculators", () => {
  it("checks Kangaroo's net principal and never deducts the fee twice", async () => {
    const guest = fakeCalculator(() => ({
      text: "Payout Method Account Transfer Quote Details You Send AUD 200 Transfer Fee AUD 3 We Convert AUD 197 Exchange Rate 1 AUD = 10000 IDR Recipient Gets 1,970,000",
      payout: "1,970,000",
    }));
    const rows = await transferExtraBrowserQuotes(aud, now, guest.open);
    expect(rows).toMatchObject([{
      providerSlug: "kangaroo-service", feeAmount: 3, feeCurrency: "AUD", rate: 10000, recipientAmount: 1970000,
      basis: "live_public", partial: true, observedAt: now.toISOString(), expiresAt: "2026-01-01T02:00:00.000Z",
      source: { url: "https://www.kangaroo-service.com/au" },
    }]);
    expect(guest.close).toHaveBeenCalledOnce();
  });

  it("accepts an explicit free fee for UnityLink mobile money", async () => {
    const guest = fakeCalculator(() => ({
      text: "1 GBP = 12 GHS Amount Sent GBP Amount Received GHS Receive method Mobile Money Our fee (Mobile Money) Free Total you pay £200.00",
      payout: "2,400.00",
    }));
    expect(await transferExtraBrowserQuotes(gbp, now, guest.open)).toMatchObject([{
      providerSlug: "unity-link", feeAmount: 0, recipientAmount: 2400,
    }]);
  });

  it("rechecks CashMinute's total debit for a fee on top and requires the selected country", async () => {
    const render = (p: number) => ({
      text: "Exchange Rate 1 EUR = 9000 GNF You send EUR Recipient gets GNF Total fees 6 Total To Pay " + (p + 6),
      payout: String(p * 9000),
    });
    const guest = fakeCalculator(render);
    expect(await transferExtraBrowserQuotes(eur, now, guest.open)).toMatchObject([{
      providerSlug: "cashminute", feeAmount: 6, recipientAmount: 1746000,
      observedMethods: { payIn: "Debit card", payOut: "cash pickup" },
    }]);
    expect(guest.changes).toEqual([200, 194]);
    expect(await transferExtraBrowserQuotes(eur, now, fakeCalculator(render, "DE").open)).toEqual([]);
  });

  it("skips IMEX if a changed fee tier prevents an exact budget match", async () => {
    const calculator = (changed: boolean) => fakeCalculator(p => {
      const fee = p < 200 && changed ? 6 : 8;
      return {
        text: "YOU SEND NZD TOP WST 1 NZD = 1.5 TOP THEY RECEIVE TOP WST OUR FEE " + fee + " NZD TOTAL YOU PAY " + (p + fee) + " NZD",
        payout: String(p * 1.5),
      };
    });
    expect(await transferExtraBrowserQuotes(nzd, now, calculator(false).open)).toMatchObject([{
      providerSlug: "imex-money-transfer", feeAmount: 8, recipientAmount: 288,
    }]);
    expect(await transferExtraBrowserQuotes(nzd, now, calculator(true).open)).toEqual([]);
  });

  it("does not start browsers for unrelated or unsuitable transfers", async () => {
    const open = vi.fn<() => Promise<Page>>();
    for (const input of [
      { ...aud, amount: 0 }, { ...aud, amount: Infinity }, { ...aud, amount: 12.34 }, { ...aud, destinationCountry: "US" },
      { ...gbp, context: undefined }, send("DE", "EUR", "GN", "GNF"), send("NZ", "NZD", "WS", "WST"),
      { ...eur, context: { ...eur.context!, profile: "business" as const } },
      { ...gbp, context: { ...gbp.context!, paymentMethod: "wire" as const } },
      { ...nzd, context: { ...nzd.context!, direction: "receive" as const } },
    ]) expect(await transferExtraBrowserQuotes(input, now, open)).toEqual([]);
    expect(open).not.toHaveBeenCalled();
  });

  it("fails closed on blocked pages, wrong currencies, promotions, stale amounts or malformed numbers", async () => {
    const standard = "YOU SEND NZD TOP WST 1 NZD = 1.5 TOP THEY RECEIVE TOP WST OUR FEE 8 NZD TOTAL YOU PAY 208 NZD";
    for (const text of [
      "Access denied",
      standard.replace("1.5 TOP", "1.5 WST"),
      standard.replace("1.5 TOP", "1,5 TOP"),
      standard.replace("1.5 TOP", "1 TOP"),
      standard.replace("208 NZD", "100 NZD"),
      "Welcome rate " + standard,
    ]) {
      const guest = fakeCalculator(() => ({ text, payout: "300" }));
      expect(await transferExtraBrowserQuotes(nzd, now, guest.open)).toEqual([]);
      expect(guest.close).toHaveBeenCalledOnce();
    }
    const failed = fakeCalculator(() => ({ text: "", payout: "" }));
    failed.page.goto = async () => { throw new Error("offline"); };
    expect(await transferExtraBrowserQuotes(aud, now, failed.open)).toEqual([]);
    expect(failed.close).toHaveBeenCalledOnce();
  });
});
