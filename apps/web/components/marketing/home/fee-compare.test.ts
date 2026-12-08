import { describe, expect, it } from "vitest";
import { PUBLISHED_PRICING, type PriceCheckInput } from "../../../../../packages/core/src/pricing";
import { ALSO_CHECKED, EXAMPLE_INVOICE_USD, KNOWN_NAMES } from "./fee-compare";

const invoice: PriceCheckInput = {
  sourceCurrency: "USD",
  destinationCurrency: "INR",
  amount: EXAMPLE_INVOICE_USD,
  context: { country: "IN", profile: "freelancer", direction: "receive", purpose: "services" },
};

describe("home page fee example", () => {
  it("shows the same fees as Railor's published schedules", () => {
    for (const row of [...ALSO_CHECKED, ...KNOWN_NAMES.filter((item) => item.slug === "wise")]) {
      const schedule = PUBLISHED_PRICING.find((item) => item.slug === row.slug)!;
      expect(schedule.fee(invoice, EXAMPLE_INVOICE_USD, 90)?.amount, row.name).toBeCloseTo(row.fee!, 2);
    }
  });

  it("works PayPal's India receiving fee out from its published rate", () => {
    expect(KNOWN_NAMES[0]!.fee).toBeCloseTo(EXAMPLE_INVOICE_USD * 0.044 + 0.3, 2);
  });
});
