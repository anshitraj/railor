import { describe, expect, it, vi } from "vitest";
import type { PriceRow } from "@railor/core";
import { composeRateUpdate, type ComposeInput } from "../rate-update-compose";
import { loadRateHistory } from "../rate-history";

vi.mock("server-only", () => ({}));
vi.mock("../rate-history", () => ({ loadRateHistory: vi.fn(async () => ({
  source: "Example", points: [{ date: "2026-01-01", rate: 91 }, { date: "2026-01-02", rate: 92 }],
})) }));
const row = (providerSlug: string, amount: number): PriceRow => ({
  providerSlug, providerName: providerSlug === "wise" ? "Wise" : providerSlug,
  basis: "published", partial: false, rate: 92, feeAmount: 2, feeCurrency: "USD", recipientAmount: amount,
  totalCostPct: null, delivery: "Minutes to 3 business days", source: { label: "Sample" }, notes: [], observedAt: "2026-01-02T01:00:00Z",
});
const input: ComposeInput = {
  priceInput: { sourceCurrency: "USD", destinationCurrency: "INR", amount: 1000,
    context: { profile: "business", direction: "send", purpose: "services", country: "US" } },
  to: "test@example.com", plan: "business", frequency: "weekly", reason: "scheduled",
  origin: "https://example.com", compareUrl: "https://example.com/compare", manageUrl: "https://example.com/manage",
  unsubscribeUrl: "https://example.com/unsubscribe", previousAmount: 89300,
  result: { reference: { rate: 92, observedAt: "2026-01-02T01:00:00Z", source: "Sample" },
    rows: [row("dashx", 90100), row("wise", 90200), row("market:wise", 90150),
      { ...row("no-mark", 90000), providerName: "Test & <Example>", delivery: "by Monday" },
      { ...row("excluded", 99000), partial: true }, row("fourth", 89900)] },
};

describe("business rate alert email", () => {
  it("ranks distinct providers, preserves the quote link and sends inline PNGs with a text alternative", async () => {
    const mail = (await composeRateUpdate(input))!;
    expect(mail.html).toContain("Business · Weekly rate update");
    expect(mail.html).toContain("View transfer details");
    expect(mail.html).not.toMatch(/(?:Compare all|Show more) .*providers/i);
    expect(mail.html).toContain("INR 900.00 more");
    expect(mail.html).toContain("Test &amp; &lt;Example&gt;");
    expect(mail.html).not.toMatch(/by Monday|excluded|fourth|90,150/);
    expect(mail.html).toContain("Up to 3 business days");
    expect(mail.text).toContain("INR 90,200.00");
    expect(mail.text).toContain("/go/wise?from=USD&to=INR&amount=1000");
    expect(mail.headers?.["List-Unsubscribe"]).toBe("<" + input.unsubscribeUrl + ">");
    expect(mail.headers?.["List-Unsubscribe-Post"]).toBe("List-Unsubscribe=One-Click");
    expect(mail.html).toContain(input.manageUrl);
    expect(mail.html).toContain(input.unsubscribeUrl);
    expect(mail.html).toContain("cid:provider-0@");
    expect(mail.html).toContain("cid:rate-chart@");
    expect(mail.html).toContain("cid:railor-flight@");
    expect(mail.html).not.toMatch(/<img[^>]*src="https?:/);
    for (const match of mail.html!.matchAll(/src="cid:([^"]+)"/g)) {
      const attachment = mail.attachments!.find(a => a.cid === match[1])!;
      expect(attachment.contentDisposition).toBe("inline");
      expect(attachment.content.subarray(1, 4).toString()).toBe("PNG");
    }
  });

  it("preserves a target-only alert and single provider when chart history is unavailable", async () => {
    vi.mocked(loadRateHistory).mockRejectedValueOnce(new Error("offline"));
    const mail = (await composeRateUpdate({ ...input, reason: "target", targetRate: 90, previousAmount: null, providerSlug: "wise" }))!;
    expect(mail.html).toContain("Target reached · 1 USD = 90 INR");
    expect(mail.html).toContain("View transfer details");
    expect(mail.html).not.toMatch(/Weekly|Other payouts|rate-chart|dashx|Highest estimated/);
    expect(mail.text).toContain("Target reached");
  });

  it("handles a drop and a provider without a redirect or a bundled logo", async () => {
    const mail = (await composeRateUpdate({ ...input, reason: "change", previousAmount: 91200,
      result: { reference: null, rows: [row("synthetic-unknown", 90200)] } }))!;
    expect(mail.html).toContain("INR 1,000.00 less");
    expect(mail.html).toContain('href="https://example.com/compare"');
    expect(mail.html).not.toMatch(/cid:provider-|Go to /);
  });

  it.each(["personal", "freelancer"] as const)("uses compact %s price rows even on a business plan", async profile => {
    const mail = await composeRateUpdate({ ...input, priceInput: { ...input.priceInput, context: { ...input.priceInput.context!, profile } } });
    expect(mail?.html).toContain("View transfer details");
    expect(mail?.html).toContain("cid:provider-0@");
    expect(mail?.html).not.toContain("90,150");
    expect(mail?.html).not.toContain("railor-flight");
  });

  it("sends nothing when there are no eligible prices", async () => {
    expect(await composeRateUpdate({ ...input, result: { reference: null, rows: [{ ...row("incomplete", 91000), partial: true }] } })).toBeNull();
  });
});
