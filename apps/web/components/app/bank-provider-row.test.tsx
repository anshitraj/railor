import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { PaymentMethod, PriceRow } from "@railor/core";
import { wireQuotes } from "../../lib/bank-tt";
import { BankProviderRow, payoutComparison } from "./bank-provider-row";

function quote(overrides: Partial<PriceRow> = {}): PriceRow {
  return {
    providerSlug: "sample", providerName: "Sample", basis: "published", partial: false,
    feeAmount: 3.5, feeCurrency: "USD", recipientAmount: 1000, delivery: "Today",
    observedAt: "", rate: null, totalCostPct: null, notes: [], source: { label: "Test" },
    ...overrides,
  };
}

function render(row: PriceRow, gap: number | null, paymentMethod?: PaymentMethod) {
  return renderToStaticMarkup(
    <BankProviderRow row={row} paymentMethod={paymentMethod} gap={gap} from="USD" to="INR" selected={false}
      promoted={false} delivery={row.delivery} onSelect={() => {}} />,
  );
}

describe("bank provider comparison", () => {
  it("keeps amount, fee and duration visible without extra source or eligibility lines", () => {
    const row = quote({ partial: true, costComplete: false, observedAt: "2026-09-04T09:00:00Z",
      delivery: "1–2 business days", paymentMethods: ["local_bank"], missing: ["Account terms"] });
    const html = render(row, null);
    const visible = html.replace(/<[^>]+>/g, "");
    expect(visible).toContain("1–2 business days");
    expect(visible).toContain("Est.");
    expect(visible).not.toMatch(/check eligibility|reference only|partial estimate|refresh required|schedule|live fx|highest|best payout/i);
    expect(html).toMatch(/aria-description="[^"]*Account terms/);
    expect(render(quote({ delivery: "by Monday" }), 0)).not.toContain("Monday");
  });

  it("ranks bank deposits from a cash-capable provider without promoting cash pickup", () => {
    const bank = quote({ providerSlug: "ria", paymentMethods: ["local_bank"] });
    const cash = quote({ providerSlug: "ria", fundingLabel: "Cash at agent", recipientAmount: 1100 });
    const gap = payoutComparison([bank, cash, quote({ recipientAmount: 980 })], "INR");
    expect(gap(bank)).toBe(0);
    expect(gap(cash)).toBeNull();
  });

  it.each([
    ["UPI", "upi"], ["US bank account (ACH)", "local_bank"], ["SWIFT wire", "swift"], ["International wire", "wire"],
    ["Debit card", "card"], ["Mobile wallet", "wallet"], ["Revolut balance", "balance"],
    ["Cash at agent", "cash"], ["Transfer app", "transfer_service"], ["Bank or card", "bankOrCard"],
  ])("shows one payment tag for %s", (fundingLabel, method) => {
    const html = render(quote({ fundingLabel }), 0);
    expect(html.match(/data-method=/g)).toHaveLength(1);
    expect(html).toContain(`data-method="${method}"`);
  });

  it("uses a supported method for the selected quote and never assumes one from the currency", () => {
    const row = quote({ paymentMethods: ["local_bank", "wire"] });
    expect(render(row, 0, "wire")).toContain('data-method="wire"');
    expect(render(row, 0, "local_bank")).toContain('data-method="local_bank"');
    expect(render(row, 0, "card")).not.toContain('data-method="card"');
    expect(render(quote(), 0, "local_bank")).not.toContain("data-method=");
    expect(render(quote({ fundingLabel: "UPI", paymentMethods: ["local_bank"] }), 0, "local_bank")).toContain('data-method="upi"');
  });


  it("shows confirmed payout options when the transfer app filter has no funding details", () => {
    const preview = (id: string, recipientAmount = 92000) => render(quote({
      product: { id, label: "Calculator" }, paymentMethods: ["local_bank", "transfer_service"], recipientAmount,
    }), null, "transfer_service");
    expect(preview("taptap-send:public-rates")).toContain("Bank / UPI");
    expect(preview("taptap-send:public-rates", 200001)).toContain('data-method="local_bank"');
    expect(preview("taptap-send:public-rates", 500001)).not.toContain("UPI");
    expect(preview("aspora:usd-inr-bank")).toContain('data-method="local_bank"');
    expect(preview("world-remit:us-india-deposit")).toContain('data-method="local_bank"');
    expect(preview("unknown")).not.toContain("UPI");
    expect(render(quote({ fundingLabel: "Transfer app → UPI" }), null)).toContain('data-method="upi"');
  });

  it("distinguishes local funding from SWIFT on a mixed bank product", () => {
    const row = quote({ product: { id: "account", label: "Local bank details or SWIFT" }, paymentMethods: ["local_bank", "wire"] });
    expect(render(row, 0, "wire")).toContain('data-method="swift"');
    expect(render(row, 0, "local_bank")).toContain('data-method="local_bank"');
    expect(render(row, 0)).toContain('data-method="bankOrWire"');
  });

  it("labels even a zero-fee bank as SWIFT and excludes it from payout awards", () => {
    const latest = { date: "2026-12-11", rate: 92, time: null };
    const wire = wireQuotes([{ slug: "sample", name: "Sample", latest, history: [latest], fee: 0, feeSource: null, checked: null }], 1000, {}, latest.date)[0]!;
    const provider = quote();
    const gap = payoutComparison([wire, provider], "INR");
    expect(gap(wire)).toBeNull();
    expect(gap(provider)).toBe(0);
    const html = render(wire, gap(wire), "local_bank");
    expect(html).toContain('data-method="swift"');
    expect(html).toContain("₹0.00 inward fee");
    expect(html).toContain("Rate only");
    expect(html).toContain("₹92.0000 / USD");
    expect(html).not.toContain("92,000");
    expect(html).not.toContain("Best payout");
  });

  it("keeps offer funding distinct from the payout method", () => {
    const html = render(quote({
      fundingLabel: "UPI",
      publicOffer: { kind: "first_transfer", fundingMethod: "US_BANK_ACCOUNT", payoutMethod: "UPI", displayUntil: "" },
    }), 0);
    expect(html).toContain('data-method="local_bank"');
    expect(html).not.toContain('data-method="upi"');
    expect(html).toContain("First transfer only");
  });

  it("keeps cash pickup visible without treating the payout as cash funding", () => {
    const html = render(quote({ providerSlug: "ria", fundingLabel: "Bank account → Cash pickup" }), null);
    expect(html).toContain('data-method="local_bank"');
    expect(html).toContain("Cash pickup");
    expect(html).not.toContain('data-method="cash"');
  });

  it("shows the stated fee, ETA, payout and difference from the best eligible payout", () => {
    const best = quote();
    const second = quote({ recipientAmount: 861.47, feeCurrency: "EUR" });
    const gap = payoutComparison([second, best], "INR");
    expect(render(best, gap(best))).toContain("Highest estimate");
    const html = render(second, gap(second));
    expect(html).toContain("€3.50 fee");
    expect(html).toContain("· Same day");
    expect(html).toContain("₹861.47");
    expect(html).toContain("than highest");
    expect(html).toContain("₹138.53");
  });

  it("keeps source details accessible without adding another line to the row", () => {
    const row = quote({ providerSlug: "wise", basis: "live_public", rate: 0.92, observedAt: new Date().toISOString(),
      costComplete: true, profileAssessment: { status: "unconfirmed", priceApplicable: true } as PriceRow["profileAssessment"] });
    const html = render(row, 0);
    expect(html).toContain('aria-description="Test · Collected');
    expect(html).not.toMatch(/Check eligibility|Refresh required|Updated just now|Partial estimate|Reference only/);
    expect(html).toContain("Highest quote");
    const discount = render({ ...row, feeItems: [{ label: "Sample discount", amount: -0.5 }] }, 0);
    expect(discount).toContain("Check offer terms");
    expect(discount).not.toContain("Highest quote");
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

  it("keeps a Revolut balance conversion out of the best payout comparison", () => {
    const bank = quote({ recipientAmount: 1200 });
    const conversion = quote({
      providerSlug: "revolut", providerName: "Revolut · US Standard", fundingLabel: "Revolut balance",
      basis: "live_public", partial: true, missing: ["Outbound transfer fee"], recipientAmount: 1250,
    });
    const gap = payoutComparison([conversion, bank], "INR");
    const html = render(conversion, gap(conversion), "local_bank");
    expect(html).toContain("Balance");
    expect(html).not.toContain("Reference only");
    expect(html).not.toContain("Best payout");
    expect(gap(bank)).toBe(0);
  });

  it("keeps promotion disclosures and real zero fees visible", () => {
    const html = render(quote({
      publicOffer: { kind: "first_transfer", fundingMethod: "Bank", payoutMethod: "Bank", displayUntil: "" },
      feeAmount: 0,
    }), 0);
    expect(html).toContain("First transfer only");
    expect(html).toContain("$0.00 fee");
  });

  it("keeps unknown plan costs out of comparisons with complete public quotes", () => {
    const airwallex = quote({
      providerSlug: "airwallex", providerName: "Airwallex", basis: "live_public",
      recipientAmount: 1294.7, feeAmount: 6, feeCurrency: "USD", rate: 1.29599,
      partial: true, costComplete: false,
      missing: ["Confirm your Airwallex plan tier (Grow/Accelerate waive the local fee; SWIFT transfers carry separate fees)"],
    });
    const wise = quote({
      providerSlug: "wise", providerName: "Wise", basis: "live_public",
      recipientAmount: 1289.19, feeAmount: 10.56, feeCurrency: "USD", rate: 1.30295,
      partial: false, costComplete: true, missing: [],
    });
    const revolut = quote({
      providerSlug: "revolut", providerName: "Revolut · UK Standard", basis: "live_public",
      recipientAmount: 1301.26, feeAmount: 0, feeCurrency: "USD", rate: 1.30126,
      partial: true, costComplete: false,
      missing: ["Revolut outbound transfer fee, plan allowance and payout rail charges"],
    });
    const ifx = quote({
      providerSlug: "ifx-payments", providerName: "IFX Payments", basis: "published",
      recipientAmount: 1302.95, feeAmount: 0, feeCurrency: "USD", rate: 1.30295,
      partial: true, costComplete: false,
      missing: ["IFX Payments's bespoke dealer FX quote for your volume tier."],
    });
    const gap = payoutComparison([airwallex, wise, revolut, ifx], "SGD");
    expect(gap(airwallex)).toBeNull();
    expect(gap(wise)).toBe(0);
    expect(gap(revolut)).toBeNull();
    expect(gap(ifx)).toBeNull();
    expect(render(airwallex, gap(airwallex))).toContain("Est.");
    expect(render(wise, gap(wise))).not.toContain("Reference only");
    expect(render(revolut, gap(revolut))).toContain("Est.");
    expect(render(ifx, gap(ifx))).toContain("FX spread extra");
  });
});
