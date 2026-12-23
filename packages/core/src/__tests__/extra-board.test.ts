import { describe, expect, it, vi } from "vitest";
import { boardQuotes } from "../public-pricing/extra-board.js";
import type { PriceCheckInput } from "../pricing.js";

const input: PriceCheckInput = {
  sourceCurrency: "AUD", destinationCurrency: "PKR", destinationCountry: "PK", amount: 500,
  context: { profile: "personal", direction: "send", purpose: "personal", country: "AU" },
};
const board = "Account Deposit in any Bank 123.50 PAKISTAN PKR Cash Pickup (UBL Bank) 02-01-2025 12:00 PAKISTAN RUPEE PKR 123.50";
const fees = "P A K I S T A N Bank Deposit Other Banks Accounts with IBAN - $300 or Above NIL 5th and subsequent transactions to the same beneficiary";
const mock = (terms = fees) => vi.fn(async (url: RequestInfo | URL) => new Response(String(url).includes("default") ? board : terms));
const now = new Date("2025-01-02T01:30:00Z");

describe("conditional public transfer boards", () => {
  it("uses the local source timestamp and checks the IBAN fee schedule", async () => {
    expect(await boardQuotes(input, now, mock())).toMatchObject([{
      observedAt: "2025-01-02T01:00:00.000Z", expiresAt: "2025-01-02T03:00:00.000Z",
      recipientAmount: 61750, feeAmount: 0, costComplete: false, partial: true,
    }]);
    expect(await boardQuotes(input, now, mock("unknown"))).toEqual([]);
  });
  it("rejects stale and future data", async () => {
    for (const hour of ["00", "03"]) {
      expect(await boardQuotes(input, new Date("2025-01-02T" + hour + ":00:00Z"), mock())).toEqual([]);
    }
  });
  it("skips unmatched inputs before requesting any pages", async () => {
    const request = mock();
    for (const patch of [{ destinationCountry: "IN" }, { amount: 400 }, { context: undefined }]) {
      expect(await boardQuotes({ ...input, ...patch }, now, request)).toEqual([]);
    }
    expect(request).not.toHaveBeenCalled();
  });
});
