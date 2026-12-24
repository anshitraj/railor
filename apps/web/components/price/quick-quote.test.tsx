import type { PriceCheckResult, PriceRow } from "@railor/core";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { QuickQuote } from "./quick-quote";

const now = Date.parse("2026-01-12T09:00Z");
const context = { profile: "business", country: "US", purpose: "services", direction: "send" } as const;
const initial = { from: "USD", to: "EUR", amount: 1000, context };
const reference: PriceRow = {
  providerSlug: "wise", providerName: "Example Bank", basis: "live_public", notes: [],
  recipientAmount: 922.56, rate: 0.93, feeAmount: 8, feeCurrency: "USD", delivery: null, totalCostPct: null,
  partial: true, costComplete: true, observedAt: new Date(now).toISOString(),
  requestedProfile: "business", optionScope: { from: "USD", to: "EUR", amount: 1000, profile: "business" },
  observedMethods: { payIn: "BANK_TRANSFER", payOut: "BANK_TRANSFER" },
  source: { label: "Example calculator", url: "https://example.test/price" },
  profileAssessment: { status: "unconfirmed", priceApplicable: false, reasons: [], verification: [],
    fees: "", limits: "", corridors: "", settlement: [], documents: [], purpose: "", sources: [], reviewedAt: null },
};

function render(rows: PriceRow[]) {
  const result = {
    input: { sourceCurrency: "USD", destinationCurrency: "EUR", amount: 1000, includeMarket: true, context },
    rows, unavailable: [], reference: null, generatedAt: new Date(now).toISOString(),
  } as PriceCheckResult;
  return renderToStaticMarkup(<QuickQuote variant="hero" currencies={[]} initial={initial}
    compareBase="/prices" initialQuote={{ result, renderedAt: now }} />);
}

describe("homepage payout before hydration", () => {
  it("shows the bank reference separately without a ranking or loading state", () => {
    const html = render([reference]);
    expect(html).toContain("Public reference");
    expect(html).toContain("Business eligibility unconfirmed");
    expect(html).toContain("922.56");
    expect(html).toContain("provider=wise");
    expect(html).toContain(reference.observedAt);
    expect(html).not.toMatch(/Highest|Checking|Compare 1 price/);
  });

  it("uses an eligible payout in preference to a larger reference", () => {
    const html = render([reference, { ...reference, providerName: "Other Bank", providerSlug: "revolut", basis: "published",
      recipientAmount: 899.81, partial: false, profileAssessment: undefined }]);
    expect(html).toContain("Other Bank");
    expect(html).toContain("899.81");
    expect(html).not.toMatch(/922\.56|Compare 2 prices|Checking/);
  });

  it("leaves old or unscoped observations out of the calculator", () => {
    for (const row of [{ ...reference, optionScope: undefined }, { ...reference, expiresAt: reference.observedAt }]) {
      expect(render([row])).not.toMatch(/922\.56|Public reference|Example Bank/);
    }
  });
});
