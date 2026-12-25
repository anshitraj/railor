import { describe, expect, it, vi } from "vitest";
import { clearSharedCache } from "../public-pricing/shared-cache.js";
import { comparePrices, type PriceCheckInput } from "../pricing.js";
import { techFxInvoice, techFxInvoiceEvidence } from "../public-pricing/techfx-invoice.js";

const now = new Date("2026-12-09T12:00:00Z");
const input: PriceCheckInput = {
  amount: 1000, sourceCurrency: "USD", destinationCurrency: "BRL", destinationCountry: "BR",
  context: { country: "US", direction: "send", profile: "business", purpose: "services", paymentMethod: "local_bank" },
};
const usd = { iso: "USD", value: "6.12345", createdAt: "2026-12-09T11:58:00.000Z" };

describe("TechFX Brazilian company service invoices paid by ACH", () => {
  it("uses the provider timestamp and applies the spread exactly once", async () => {
    const row = await techFxInvoice(input, async () => Response.json([{ iso: "CAD" }, usd]), now);
    expect(row).toMatchObject({
      basis: "published", fundingLabel: "ACH", taxIncluded: true, feeCurrency: "USD", feeAmount: 5,
      recipientAmount: 6092.83, rate: 6.12345, observedAt: usd.createdAt, expiresAt: "2026-12-09T12:08:00.000Z",
    });
    expect(techFxInvoiceEvidence(input, row!)?.bankFunding).toBeDefined();
    expect(techFxInvoiceEvidence(input, { ...row!, recipientAmount: 6100 })).toBeNull();
    expect(techFxInvoiceEvidence(input, { ...row!, taxIncluded: false })).toBeNull();
    expect(techFxInvoiceEvidence(input, { ...row!, reportedDiscount: true })).toBeNull();
    expect(techFxInvoiceEvidence({ ...input, amount: 2000 }, row!)).toBeNull();
  });
  it.each([
    { createdAt: "2026-12-09T11:50:00Z" }, { createdAt: "2026-12-09T12:02:01Z" },
    { createdAt: "" }, { iso: "EUR" }, { value: "0" }, { value: "6 BRL" },
  ])("declines stale, future, malformed or wrong-pair provider data %#", async change => {
    expect(await techFxInvoice(input, async () => Response.json([{ ...usd, ...change }]), now)).toBeNull();
  });
  it("shares one currency observation across invoice sizes without extending it", async () => {
    clearSharedCache();
    const read = vi.fn(async () => Response.json([usd]));
    try {
      const [small, large] = await Promise.all([100, 1000].map(amount => techFxInvoice({ ...input, amount }, read, now, true)));
      expect(small?.recipientAmount).toBe(609.28);
      expect(large?.recipientAmount).toBe(6092.83);
      expect(await techFxInvoice(input, read, new Date("2026-12-09T12:08:00Z"), true)).toBeNull();
      expect(read).toHaveBeenCalledTimes(1);
    } finally {
      clearSharedCache();
    }
  });

  it.each([null, 4.2, 6.12])("requires independent FX and keeps the fee calculation distinct from a live quote (%s)", async rate => {
    const fetcher: typeof fetch = async url => {
      if (String(url) === "https://api.techfx.com.br/currencies/current") return Response.json([usd]);
      if (rate && String(url).includes("api.frankfurter.dev"))
        return Response.json([{ base: "USD", quote: "BRL", date: "2026-12-09", rate }]);
      return new Response(null, { status: 503 });
    };
    const result = await comparePrices(input, { fetcher, fallbackFetcher: fetcher, now });
    const rows = result.rows.filter(row => row.providerSlug === "techfx");
    if (rate !== 6.12) expect(rows).toHaveLength(0);
    else {
      expect(rows).toHaveLength(1);
      expect(rows[0]).toMatchObject({
        basis: "published", partial: false, recipientAmount: 6092.83,
        profileAssessment: { priceApplicable: true }, rateSource: { observedAt: usd.createdAt },
      });
    }
  });

  it("requires a unique rate and a successful response", async () => {
    expect(await techFxInvoice(input, async () => new Response("Not JSON"), now)).toBeNull();
    expect(await techFxInvoice(input, async () => Response.json([usd, usd]), now)).toBeNull();
    expect(await techFxInvoice(input, async () => Response.json([usd], { status: 503 }), now)).toBeNull();
  });
  it("skips non-ACH, non-export and unrelated country cases", async () => {
    const fetcher = vi.fn(async () => Response.json([usd]));
    const prohibited: PriceCheckInput[] = [
      { ...input, context: { ...input.context!, paymentMethod: "wire" } },
      { ...input, context: { ...input.context!, purpose: "salary" } },
      { ...input, context: { ...input.context!, country: "CA" } },
      { ...input, destinationCountry: "MX" },
      { ...input, amount: 10_001 },
    ];
    for (const request of prohibited) expect(await techFxInvoice(request, fetcher, now)).toBeNull();
    expect(fetcher).not.toHaveBeenCalled();
  });
});
