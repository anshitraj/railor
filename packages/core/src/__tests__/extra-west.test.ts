import type { Page } from "playwright-core";
import { describe, expect, it, vi } from "vitest";
import type { PriceCheckInput } from "../pricing.js";
import { westQuotes, westTickets } from "../public-pricing/extra-west.js";

const input: PriceCheckInput = {
  sourceCurrency: "CAD", destinationCurrency: "CUP", destinationCountry: "CU", amount: 100,
  context: { country: "CA", direction: "send", profile: "personal", purpose: "personal", paymentMethod: "transfer_service" },
};
const now = new Date("2026-01-01T00:00:00Z");

it("keeps the Dahabshiil welcome waiver distinct from the standard rate and rejects mismatched payouts", async () => {
  const request = { ...input, sourceCurrency: "GBP", destinationCurrency: "KES", destinationCountry: "KE",
    context: { ...input.context!, country: "GB" } };
  const text = "You will send GBP £1 = KSh 160 Standard rate: £1 = KSh 155 · your first transfer Welcome rate: £1 = KSh 160 Delivery method Cash Collection £2.99 fee £0.00 fee They will receive KES Special rates for new customers only";
  const payout = vi.fn().mockResolvedValueOnce("16,000.00").mockResolvedValueOnce("15,500.00");
  const close = vi.fn(async () => {});
  const open = async () => ({
    goto: async () => ({ ok: () => true }), url: () => "https://www.dahabshiil.com/", close,
    waitForFunction: vi.fn(), locator: () => ({
      innerText: async () => text, count: async () => 2,
      first: () => ({ inputValue: async () => "100.00" }), last: () => ({ inputValue: payout }),
    }),
  }) as unknown as Page;
  expect(await westQuotes(request, now, fetch, open)).toMatchObject([{
    providerSlug: "dahabshiil", rate: 160, feeAmount: 0, recipientAmount: 16000, partial: true,
    publicOffer: { kind: "first_transfer", standardRate: 155, standardFee: 2.99, displayUntil: "2026-01-01T02:00:00.000Z" },
  }]);
  expect(await westQuotes(request, now, fetch, open)).toEqual([]);
  expect(close).toHaveBeenCalledTimes(2);
});

// Synthetic guest display. A provider fee is included once, even if the
// calculator states the fee in USD and the total in CAD.
function pageFor(...quotes: string[]) {
  const close = vi.fn();
  const fill = vi.fn();
  const field = { fill, press: vi.fn(), selectOption: vi.fn() };
  const page = {
    goto: async () => ({ ok: () => true }),
    url: () => "https://www.duales.com/",
    waitForFunction: vi.fn(),
    locator: () => ({ first: () => field, innerText: async () => quotes.shift() ?? "" }),
    close: async () => close(),
  };
  return { open: async () => page as unknown as Page, fill, close };
}

const initial = "Recipient gets 50,000 CUP Amount (USD) $50.00 Transfer fee $5.00 Total to pay USD $55.00 Total to pay CAD CAD 68.75";
const exact = "Recipient gets 75,000 CUP Amount (USD) $75.00 Transfer fee $5.00 Total to pay USD $80.00 Total to pay CAD CAD 100.00";

describe("Duales public bank deposit", () => {
  it("accepts a payout only after the calculator confirms the exact budget", async () => {
    expect(westTickets).toContainEqual({ slug: "duales", from: "CAD", to: "CUP", origin: "CA", destination: "CU", amount: 100, browser: true });
    const page = pageFor(initial, exact);
    expect(await westQuotes(input, now, fetch, page.open)).toMatchObject([{
      providerSlug: "duales", rate: 800, recipientAmount: 75000, feeAmount: 6.25, feeCurrency: "CAD",
      partial: true, costComplete: false, observedMethods: { payOut: "Bank deposit" },
      observedAt: now.toISOString(), expiresAt: "2026-01-01T02:00:00.000Z",
    }]);
    expect(page.fill.mock.calls.map(([value]) => value)).toEqual(["50000", "75000"]);
    expect(page.close).toHaveBeenCalledOnce();
  });

  it("rejects stale payouts, malformed fees and unmatched amounts", async () => {
    for (const second of [initial, exact.replace("$5.00", "$8.00"), exact.replace("100.00", "100.01"), "Calculating"]) {
      const page = pageFor(initial, second);
      expect(await westQuotes(input, now, fetch, page.open)).toEqual([]);
      expect(page.close).toHaveBeenCalledOnce();
    }
  });

  it("does not start a browser outside the approved personal ticket", async () => {
    const open = vi.fn();
    for (const patch of [
      { destinationCountry: undefined }, { destinationCountry: "CA" }, { amount: 101 },
      { context: { ...input.context!, country: "US" } },
      { context: { ...input.context!, direction: "receive" as const } },
      { context: { ...input.context!, profile: "business" as const } },
      { context: { ...input.context!, paymentMethod: "wire" as const } },
    ]) expect(await westQuotes({ ...input, ...patch }, now, fetch, open)).toEqual([]);
    expect(open).not.toHaveBeenCalled();
    expect(await westQuotes(input, now, fetch)).toEqual([]);
  });
});
