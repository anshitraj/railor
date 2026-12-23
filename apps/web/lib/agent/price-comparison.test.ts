import { describe, expect, it, vi } from "vitest";
import { EvidenceLedger } from "./evidence";
import { checkAnswer } from "./engine";
import { collectComparison } from "./price-comparison";

vi.mock("server-only", () => ({}));
vi.mock("./tools", () => ({ declarationsFor: () => [], runTool: vi.fn() }));
vi.mock("./gemini", () => ({ generate: vi.fn(), modelChain: () => ["test"], parseJson: JSON.parse }));

const row = { provider: "world-remit", provider_name: "WorldRemit", cost_complete: true, recipient_amount: 85040.25 };
const context = { country: "US", direction: "send" };
function comparison(amount: number) {
  return collectComparison({
    source_currency: "USD", destination_currency: "INR", amount,
    prices: [
      { ...row, recipient_amount: amount * 85.04025 },
      { ...row, provider: "wise", provider_name: "Wise" },
      { ...row, provider: "wise", provider_name: "Wise" },
      { ...row, provider: "promo", is_first_transfer_offer: true },
      { ...row, provider: "restricted", sender_country_restriction: "CA" },
      { ...row, provider: "partial", cost_complete: false },
      { ...row, provider: "confirm", needs_confirmation: true },
      { ...row, provider: "unavailable", eligibility: "not_supported" },
      { ...row, provider: "alert", compliance: { status: "alert" } },
      { ...row, provider: "missing", recipient_amount: null },
    ],
  }, context)!;
}

function answer(question: string, headline: string, options: Record<string, unknown> = {}, sunday = false) {
  const ledger = new EvidenceLedger();
  const price = ledger.add({ kind: "railor", title: "Synthetic comparison", content: "1000 USD 85040.25 INR", url: null, observedAt: null });
  ledger.comparisons.set(price.id, [comparison(500), comparison(1000), comparison(5000)]);
  return checkAnswer({
    headline, summary: "Results for this transfer.",
    options: [{ name: "WorldRemit", slug: "worldremit", receives: null, evidence: [price.id], ...options }],
  }, ledger, question, sunday ? "sunday" : "metabolic");
}

describe("Metabolic comparison evidence", () => {
  it("uses the headline tier and counts distinct eligible providers, even with one answer card", () => {
    const result = answer("Send money from USA to India", "WorldRemit for USD to INR (₹85,040.25 on $1,000, 0.33% cost)");
    expect(result.comparison).toEqual({ amount: 1000, from: "USD", to: "INR", senderCountry: "US", direction: "send", providerCount: 2 });
    expect(result.options[0]?.receives).toBe("85,040.25 INR");
    expect(result.options[0]?.quotedAmount).toBe(1000);
    expect(result.evidence[0]).not.toHaveProperty("quotes");
    expect(result.comparison).not.toHaveProperty("quotes");
  });
  it("leaves ambiguous, conflicting or unsupported tiers alone", () => {
    for (const [q, title] of [["Send money to India", "Lowest fee"], ["Send $500", "Send $1,000"], ["Compare $500 and $1,000", "Best options"], ["Send $350", "Best options"]]) {
      const result = answer(q!, title!);
      expect(result.options[0]?.receives).toBeNull();
      expect(result.comparison).toBeUndefined();
    }
  });
  it("does not mix providers, promotions or Sunday into a recurring payout", () => {
    expect(answer("Send $1000", "Compare", {slug:"other"}).options[0]?.receives).toBeNull();
    expect(answer("Send $1000", "Compare", {name:"WorldRemit (promo)"}).options[0]?.receives).toBeNull();
    expect(answer("Send $1000", "Compare", {}, true).comparison).toBeUndefined();
    expect(answer("Send $1000", "Compare", { receives: "85,040.25 INR" }).options[0]?.quotedAmount).toBe(1000);
    expect(answer("Send $1000", "Compare", { receives: "45,000 INR" }).comparison).toBeUndefined();
    expect(answer("Send $1000", "USD to EUR").comparison).toBeUndefined();
  });
});
