import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { PriceRow } from "@railor/core";
import { discrepancyQuote, discrepancyReasons } from "../../../lib/price-discrepancy";

const sendMail = vi.fn(async (_mail: { text: string }) => ({ sent: true }));
const consumeLimit = vi.fn(async () => true);
vi.mock("next/headers", () => ({ headers: async () => new Headers() }));
vi.mock("../../../lib/mail", () => ({ sendMail }));
vi.mock("../../../lib/rate-limit", () => ({ consumeLimit, requestIdentityFromHeaders: () => "visitor" }));
vi.mock("../../../lib/security", () => ({ contactEmail: () => "support@example.com" }));

const { reportDiscrepancy } = await import("./discrepancy-actions");
const { DiscrepancyDialog } = await import("../../../components/price/discrepancy-dialog");

function fixture() {
  const row: PriceRow = {
    providerName: "Test Bank", providerSlug: "test-bank", basis: "live_public",
    recipientAmount: 89910, rate: 90, feeAmount: 1, feeCurrency: "USD",
    delivery: "Today", totalCostPct: null, partial: false, observedAt: "2026-12-18T10:00:00Z",
    source: { label: "Bank calculator", url: "https://example.com/personal" }, notes: ["private"],
    rateSource: { label: "Reference", url: "https://example.com/rate", observedAt: "2026-12-18T09:58:00Z" },
  };
  const quote = discrepancyQuote(row, { from: "USD", to: "INR", amount: 1000, direction: "send", profile: "business", generatedAt: "2026-12-18T10:01:00Z" });
  row.recipientAmount = 88888; // The underlying comparison refreshes while the form is open.
  return quote;
}

describe("price discrepancy", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    consumeLimit.mockResolvedValue(true);
  });

  it("shows the original quote and asks a guest for only a reason and correction", () => {
    const html = renderToStaticMarkup(<DiscrepancyDialog quote={fixture()} close={() => {}} />);
    expect(html).toContain("Test Bank");
    expect(html).toContain("1,000 USD → 89,910 INR");
    expect(html.match(/<(?:input|select|textarea)\b/g)).toHaveLength(2);
    for (const reason of discrepancyReasons) expect(html).toContain(reason);
    expect(html).toContain('aria-label="Close report"');
  });

  it("sends a restricted snapshot to the contact inbox without account data or links", async () => {
    expect(await reportDiscrepancy(fixture(), "Additional fees", "The fee was $5.")).toEqual({ sent: true });
    expect(sendMail).toHaveBeenCalledWith(expect.objectContaining({
      to: "support@example.com",
      subject: "Railor price discrepancy · test-bank · USD → INR · Additional fees",
    }));
    const text = sendMail.mock.calls[0]![0].text;
    expect(text).toContain("Quote generated: 2026-12-18T10:01:00Z · Profile: business");
    expect(text).toContain("Exchange rate observed: 2026-12-18T09:58:00Z");
    for (const value of ["1000 USD → 89910 INR", "Rate: 90", "Fee: 1 USD", "Today", "2026-12-18T10:00:00Z", "The fee was $5."]) {
      expect(text).toContain(value);
    }
    expect(text).not.toMatch(/private|https:|88888/);
  });

  it("rejects invalid reports before sending or consuming quota", async () => {
    const quote = fixture();
    for (const attempt of [
      reportDiscrepancy(quote, "unknown", "Different rate"),
      reportDiscrepancy(quote, "Other", "   "),
      reportDiscrepancy(quote, "Other", "a".repeat(501)),
      reportDiscrepancy({ ...quote, amount: -1 }, "Other", "Different rate"),
      reportDiscrepancy({ ...quote, slug: "bank\ninjected" }, "Other", "Different rate"),
    ]) expect((await attempt).sent).toBe(false);
    expect(consumeLimit).not.toHaveBeenCalled();
    expect(sendMail).not.toHaveBeenCalled();
  });

  it("checks visitor and global limits and reports delivery failure", async () => {
    const submit = () => reportDiscrepancy(fixture(), "Provider unavailable", "The route is closed.");
    consumeLimit.mockResolvedValueOnce(false);
    expect(await submit()).toMatchObject({ sent: false, error: expect.stringMatching(/Too many/) });
    consumeLimit.mockResolvedValueOnce(true).mockResolvedValueOnce(false);
    expect((await submit()).sent).toBe(false);
    expect(sendMail).not.toHaveBeenCalled();
    sendMail.mockResolvedValueOnce({ sent: false });
    expect(await submit()).toMatchObject({ sent: false, fallback: "support@example.com" });
    expect(sendMail).toHaveBeenCalledTimes(1);
  });
});
