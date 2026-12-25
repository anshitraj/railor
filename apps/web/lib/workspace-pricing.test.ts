import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("./reference", () => ({
  getIntentOptions: async () => ({
    currencies: ["USD", "EUR", "GBP", "INR"].map(value => ({ value, label: value })),
    currencyByCountry: { US: "USD", GB: "GBP", IN: "INR" },
  }),
}));
const { resolvePriceInput } = await import("./pricing");

describe("workspace pricing defaults", () => {
  it.each([["ZAR", "ZA"], ["GBP", "GB"]])("keeps a linked PHP to %s transfer with a sparse catalog", async (to, country) => {
    const page = await resolvePriceInput({
      country: "ph", from: "php", to: to.toLowerCase(), profile: "business",
      destinationCountry: country.toLowerCase(), direction: "send", amount: "1,000.50",
    }, "US", "personal");
    expect(page).toMatchObject({
      from: "PHP", to, destinationCountry: country, amount: 1000.5,
      context: { profile: "business", purpose: "services", direction: "send", country: "PH" },
    });
    for (const code of ["PHP", to, "USD"]) {
      expect(page.currencies.filter(c => c.value === code)).toHaveLength(1);
    }
    expect(page.currencies.some(c => c.value === "USDC")).toBe(false);
  });
  it("can resolve a destination from its country and a decimal comma from a shared link", async () => {
    expect(await resolvePriceInput({ country: "PH", destinationCountry: "ZA", direction: "send", amount: "1500,25" }))
      .toMatchObject({ from: "PHP", to: "ZAR", amount: 1500.25 });
  });

  it.each([["GB", "USD", "GBP"], ["US", "EUR", "USD"], ["IN", "USD", "INR"]])(
    "starts freelancers in %s on an incoming transfer", async (country, from, to) => {
      expect(await resolvePriceInput({}, country, "freelancer")).toMatchObject({
        from, to, context: { profile: "freelancer", direction: "receive" },
      });
    });
  it("leaves explicit transfers and personal defaults alone", async () => {
    expect(await resolvePriceInput({}, null, "personal"))
      .toMatchObject({ from: "USD", to: "INR", context: { country: "IN", direction: "receive" } });
    expect(await resolvePriceInput({}, "IN", "business"))
      .toMatchObject({ from: "USD", to: "INR", context: { country: "IN", direction: "receive" } });
    expect(await resolvePriceInput({ from: "GBP", to: "EUR", direction: "send" }, "GB", "freelancer"))
      .toMatchObject({ from: "GBP", to: "EUR", context: { direction: "send" } });
    expect(await resolvePriceInput({}, "GB", "personal"))
      .toMatchObject({ from: "GBP", to: "USD", context: { profile: "personal" } });
  });

  it.each([
    ["IN", "receive", "USD", "INR"],
    ["IN", "send", "INR", "USD"],
    ["GB", "send", "GBP", "USD"],
    ["US", "receive", "EUR", "USD"],
    ["DE", "receive", "USD", "EUR"],
  ])("uses the link's country for %s %s regardless of visitor location", async (country, direction, from, to) => {
    for (const visitor of ["US", "GB", "IN", null]) {
      expect(await resolvePriceInput({ country: country.toLowerCase(), direction, profile: "business", purpose: "services" }, visitor, "personal"))
        .toMatchObject({ from, to, context: { country, direction, profile: "business", purpose: "services" } });
    }
  });

  it("fills only the missing side of a transfer", async () => {
    expect(await resolvePriceInput({ country: "GB", direction: "send", to: "EUR" }, "IN"))
      .toMatchObject({ from: "GBP", to: "EUR", context: { country: "GB", direction: "send" } });
    expect(await resolvePriceInput({ country: "US", direction: "receive", from: "GBP" }, "IN"))
      .toMatchObject({ from: "GBP", to: "USD", context: { country: "US", direction: "receive" } });
    expect(await resolvePriceInput({ country: "US", direction: "send", destinationCountry: "IN" }, "GB"))
      .toMatchObject({ from: "USD", to: "INR", context: { country: "US", direction: "send" } });
    expect(await resolvePriceInput({ country: "GB", direction: "receive", from: "EUR", to: "USD" }, "IN"))
      .toMatchObject({ from: "EUR", to: "USD", context: { country: "GB", direction: "receive" } });
  });
});
