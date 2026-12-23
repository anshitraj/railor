import type { Page } from "playwright-core";
import { describe, expect, it, vi } from "vitest";
import type { PriceCheckInput } from "../pricing.js";
import { eastPublishedTickets, eastQuotes, eastTickets } from "../public-pricing/extra-east.js";

const now = new Date("2026-12-21T12:00:00Z");
function input(slug: string): PriceCheckInput {
  const t = [...eastTickets, ...eastPublishedTickets].find(r => r.slug === slug)!;
  return {
    sourceCurrency: t.from, destinationCurrency: t.to, destinationCountry: t.destination, amount: t.amount,
    context: { country: t.origin, profile: "personal", purpose: "personal", direction: "send" },
  };
}
const mockPage = (body: string) => async () => new Response(body);
const eu = input("unity-monetary-services-bv");
function guest(changeFee = false) {
  let principal = 0, url = "";
  const close = vi.fn(async () => undefined);
  const send = {
    fill: (x: string) => { principal = Number(x); },
    press: vi.fn(), inputValue: () => String(principal),
  };
  const page = {
    goto(target: string) { url = target; return { ok: () => true }; },
    url: () => url, close, setDefaultTimeout: vi.fn(), waitForTimeout: vi.fn(),
    locator: () => ({
      first: () => send, nth: () => ({ inputValue: () => "", getAttribute: () => String(principal * 10) }),
      innerText: () => {
        const fee = changeFee && principal < 300 ? 3 : 2;
        return "European Union page 1 EUR = 10 GHS Amount Sent EUR Amount Received GHS Receive method Bank Account " +
          "Our fee (Bank Account) €" + fee + " Total you pay €" + (principal + fee);
      },
    }),
  };
  return { open: async () => page as unknown as Page, close };
}
describe("Additional public sources", () => {
  it("prices the EU bank deposit at the true total, rejecting changed tiers", async () => {
    const ok = guest();
    expect(await eastQuotes(eu, now, vi.fn(), ok.open)).toMatchObject([{
      providerSlug: "unity-monetary-services-bv", basis: "live_public", recipientAmount: 2980,
      feeAmount: 2, senderCountry: "NL", costComplete: false, partial: true,
    }]);
    expect(ok.close).toHaveBeenCalledOnce();
    expect(await eastQuotes(eu, now, vi.fn(), guest(true).open)).toEqual([]);
  });
  it("does not schedule other products, countries, profiles or amounts", async () => {
    const open = vi.fn<() => Promise<Page>>();
    const http = vi.fn<typeof fetch>();
    for (const t of [
      { ...eu, amount: 99 }, { ...eu, destinationCountry: "NG" },
      { ...eu, context: { ...eu.context!, country: "GB" } }, { ...eu, context: { ...eu.context!, profile: "business" as const } },
    ]) expect(await eastQuotes(t, now, http, open)).toEqual([]);
    expect(open).not.toHaveBeenCalled();
    expect(http).not.toHaveBeenCalled();
  });
  it("keeps a dated rate separate from an unknown fee and rejects old boards", async () => {
    const cad = input("reliable-peso-remit");
    const board = (day: string) => mockPage(day + " - Exchange Rate 1 CAD = 50 PHP Send Amount");
    expect(await eastQuotes(cad, now, board("21DEC2026"))).toMatchObject([{
      basis: "published", rate: 50, feeAmount: null, partial: true, rateSource: { observedAt: "2026-12-21T00:00:00.000Z" },
    }]);
    expect(await eastQuotes(cad, now, board("14DEC2026"))).toEqual([]);
    expect(await eastQuotes(cad, now, board("23DEC2026"))).toEqual([]);
  });
  it("requires both bank-transfer tariff and rate for the Samoa estimate", async () => {
    const nz = input("samoa-money-transfer-ltd");
    const board = "New Zealand RATE: 2 Homepage Samoa Money Transfer";
    expect(await eastQuotes(nz, now, mockPage(board))).toEqual([]);
    expect(await eastQuotes(nz, now, mockPage(board + " Fees Transfers / Bank Transfers $ 3 / 4 Per Transfer"))).toMatchObject([{
      basis: "published", rate: 2, feeAmount: 4, recipientAmount: 992, costComplete: false,
    }]);
  });
  it("keeps the bank fee and daily reference distinct and rejects stale or swapped FX", async () => {
    const nok = input("nordea-bank");
    const load = (date: string, base = "NOK"): typeof fetch => async url => String(url).includes("frankfurter")
      ? Response.json([{ date, base, quote: "PLN", rate: 0.5 }])
      : new Response("Outgoing international payments in an online service Specification Price International payment kr 40,00 International express");
    expect(await eastQuotes(nok, now, load("2026-12-21"))).toMatchObject([{
      basis: "published", feeAmount: 40, recipientAmount: 980, rateSource: { label: "Frankfurter daily reference" }, partial: true,
    }]);
    expect(await eastQuotes(nok, now, load("2026-12-01"))).toEqual([]);
    expect(await eastQuotes(nok, now, load("2026-12-21", "USD"))).toEqual([]);
  });
  it("retires manually reviewed fees and does not return a paid or failed fallback", async () => {
    for (const slug of ["jet-peru", "m-lhuillier-financial-services"]) {
      const t = input(slug);
      const http = vi.fn(async () => Response.json([{ date: "2026-12-21", base: "USD", quote: t.destinationCurrency, rate: 11 }]));
      expect(await eastQuotes(t, now, http)).toMatchObject([{ basis: "published", costComplete: false, partial: true }]);
      expect(await eastQuotes(t, new Date("2027-02-01"), http)).toEqual([]);
      expect(http).toHaveBeenCalledOnce();
      expect(await eastQuotes(t, now, async () => { throw Error("unavailable"); })).toEqual([]);
    }
  });
});
