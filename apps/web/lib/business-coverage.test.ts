import { describe, expect, it, vi } from "vitest";
import { comparePrices } from "@railor/core";
import { countCompleteProviders } from "./quote-quality";

vi.mock("server-only", () => ({}));

const now = new Date("2026-12-18T12:00:00Z");

/** The request the daily snapshot sends for a business route, priced by a synthetic Wise reply. */
async function complete(allowedProfileTypes: string[], to: string, destinationCountry: string) {
  const terms = { sourceCurrency: "USD", targetCurrency: to, sourceAmount: 1000 };
  const { rows } = await comparePrices({
    sourceCurrency: "USD", destinationCurrency: to, destinationCountry, amount: 1000,
    context: { country: "US", profile: "business", purpose: "services", direction: "send" },
  }, {
    now, fetcher: async url => String(url).endsWith("/v3/quotes") ? Response.json({ ...terms, rate: 58, paymentOptions: [{
      ...terms, targetAmount: 57_710, payIn: "BANK_TRANSFER", payOut: "BANK_TRANSFER", allowedProfileTypes, disabled: false, fee: { total: 5 },
    }] }) : new Response(null, { status: 503 }),
  });
  return countCompleteProviders(rows, now.getTime());
}

describe("complete business prices in the daily snapshot", () => {
  it("counts a price the provider offers to businesses", async () => {
    expect(await complete(["PERSONAL", "BUSINESS"], "PHP", "PH")).toBe(1);
  });
  it("does not count a personal price, or a route the provider refuses to businesses", async () => {
    expect(await complete(["PERSONAL"], "PHP", "PH")).toBe(0);
    expect(await complete(["PERSONAL", "BUSINESS"], "PKR", "PK")).toBe(0);
  });
});
