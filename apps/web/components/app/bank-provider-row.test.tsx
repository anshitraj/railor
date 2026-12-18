import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { PriceRow } from "@railor/core";
import { BankProviderRow, payoutComparison } from "./bank-provider-row";

function quote(overrides: Partial<PriceRow> = {}): PriceRow {
  return {
    providerSlug: "sample", providerName: "Sample", basis: "published", partial: false,
    feeAmount: 3.5, feeCurrency: "USD", recipientAmount: 1000, delivery: "Today",
    observedAt: "", rate: null, totalCostPct: null, notes: [], source: { label: "Test" },
    ...overrides,
  };
}

function render(row: PriceRow, gap: number | null) {
  return renderToStaticMarkup(
    <BankProviderRow row={row} gap={gap} from="USD" to="INR" selected={false}
      promoted={false} delivery={row.delivery} onSelect={() => {}} />,
  );
}

describe("bank provider comparison", () => {
  it("shows the stated fee, ETA, payout and difference from the best eligible payout", () => {
    const best = quote();
    const second = quote({ recipientAmount: 861.47, feeCurrency: "EUR" });
    const gap = payoutComparison([second, best], "INR");
    expect(render(best, gap(best))).toContain("Best payout");
    const html = render(second, gap(second));
    expect(html).toContain("€3.50 fee");
    expect(html).toContain("· Today");
    expect(html).toContain("₹861.47");
    expect(html).toContain("You get less by");
    expect(html).toContain("₹138.53");
  });

  it("compares rounded payouts and treats displayed ties as ties", () => {
    const best = quote({ recipientAmount: 1000.4 });
    const other = quote({ recipientAmount: 999.6 });
    expect(payoutComparison([best, other], "JPY")(other)).toBe(0);
    expect(payoutComparison([best, other], "INR")(other)).toBe(0.8);
  });

  it("never benchmarks against incomplete prices or presents an unknown fee as free", () => {
    const unknown = quote({ feeAmount: null });
    const fx = quote({ partial: true, feeAmount: 0 });
    const incomplete = quote({ costComplete: false });
    const eligible = quote({ recipientAmount: 950 });
    const gap = payoutComparison([unknown, fx, incomplete, eligible], "INR");
    expect(gap(eligible)).toBe(0);
    for (const row of [unknown, fx, incomplete]) expect(gap(row)).toBeNull();
    expect(render(unknown, null)).toContain("Confirm fee");
    expect(render(fx, null)).toContain("FX spread extra");
    expect(render(fx, null)).not.toContain("$0.00 fee");
  });

  it("keeps promotion disclosures and real zero fees visible", () => {
    const html = render(quote({
      publicOffer: { kind: "first_transfer", fundingMethod: "Bank", payoutMethod: "Bank", displayUntil: "" },
      feeAmount: 0,
    }), 0);
    expect(html).toContain("First transfer only");
    expect(html).toContain("$0.00 fee");
  });
});
