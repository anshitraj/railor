import { afterEach, describe, expect, it, vi } from "vitest";
import { eversendInvoiceEvidence, eversendInvoicePrice } from "../public-pricing/eversend-invoice.js";
import { comparePrices } from "../pricing.js";
import { clearSharedCache } from "../public-pricing/shared-cache.js";

const generatedAt = "2026-12-25T10:00:00.000Z";
const now = new Date("2026-12-25T10:11:00Z");
const input = {
  amount: 1000, sourceCurrency: "USD", destinationCurrency: "GHS", destinationCountry: "GH",
  context: { country: "US", direction: "send", profile: "business", purpose: "services", paymentMethod: "local_bank" },
} as const;
const prices = { GHS: { rate: 10, mid: 10.3 }, NGN: { rate: 1000, mid: 1010 } };
function source(change = {}) {
  const board = { generatedAt, source: "LIVE https://business-api.eversend.co/exchange-rates/corridors — customer (post-commission) rate",
    rates: { USD: prices, GBP: prices, EUR: prices }, ...change };
  return vi.fn<typeof fetch>(async () => new Response("<script>" + JSON.stringify(JSON.stringify({ rates: board })) + "</script>",
    { headers: { date: now.toUTCString(), "content-type": "text/html" } }));
}

afterEach(clearSharedCache);
describe("Eversend Business supplier invoices", () => {
  it.each([["USD", "US", "ACH", 5.49], ["GBP", "GB", "Faster Payments", 5.99], ["EUR", "DE", "SEPA", 5.99]] as const)(
    "includes %s receipt, conversion and bank withdrawal", async (currency, country, bank, deposit) => {
      const query = { ...input, sourceCurrency: currency, context: { ...input.context, country } };
      const f = source();
      const row = await eversendInvoicePrice(query, f, now);
      expect(f).toHaveBeenCalledWith("https://eversend.co/", expect.objectContaining({ redirect: "error" }));
      expect(row).toMatchObject({ basis: "published", observedAt: generatedAt, expiresAt: "2026-12-25T10:30:00.000Z",
        fundingLabel: bank, feeCurrency: currency, rate: 10, feeAmount: deposit + .8 });
      expect(row?.recipientAmount).toBeCloseTo((1000 - deposit) * 10 - 8);
      expect(eversendInvoiceEvidence(query, row!)?.bankFunding).toBeDefined();
      expect(eversendInvoiceEvidence(query, { ...row!, feeAmount: deposit })).toBeNull();
      expect(eversendInvoiceEvidence(query, { ...row!, rate: 10.3 })).toBeNull();
    });

  it.each([10.2, 15, null])("requires independent FX before comparing a business bank deposit (%s)", async rate => {
    const read = source();
    const fetcher: typeof fetch = async url => {
      if (String(url) === "https://eversend.co/") return read(url);
      if (rate && String(url).startsWith("https://api.frankfurter.dev/"))
        return Response.json([{ base: "USD", quote: "GHS", date: "2026-12-25", rate }]);
      return new Response(null, { status: 503 });
    };
    const result = await comparePrices(input, { now, fetcher, fallbackFetcher: fetcher });
    const quotes = result.rows.filter(r => r.providerSlug === "eversend");
    if (rate !== 10.2) expect(quotes).toHaveLength(0);
    else {
      expect(quotes).toHaveLength(1);
      expect(quotes[0]).toMatchObject({
        basis: "published", costComplete: true, profileAssessment: { priceApplicable: true },
        partial: false, recipientAmount: 9937.1, rateSource: { observedAt: generatedAt },
      });
      expect(quotes[0]?.profileAssessment?.sources.some(s => s.url === "https://eversend.co/business/receive-usd/ghana")).toBe(true);
    }
  });

  it("applies the deposit minimum and the Nigerian bank fee, using the shared board only until expiry", async () => {
    const f = source();
    const query = { ...input, amount: 100, destinationCurrency: "NGN", destinationCountry: "NG" };
    const row = await eversendInvoicePrice(query, f, now, true);
    expect(row).toMatchObject({ recipientAmount: 97942, feeAmount: 2.058 });
    expect(await eversendInvoicePrice(input, f, new Date("2026-12-25T10:30:00Z"), true)).toBeNull();
    expect(f).toHaveBeenCalledTimes(1);
  });

  it.each([{ generatedAt: null }, { generatedAt: "2026-12-25T09:00:00Z" }, { generatedAt: "2026-12-25T11:00:00Z" },
    { source: "mid-market" }, { rates: { USD: { GHS: { rate: 10, mid: 10 } } } }, { rates: { USD: { GHS: { rate: 8, mid: 10 } } } }])(
    "fails closed on malformed, stale or unconfirmed FX %j", async change => {
      expect(await eversendInvoicePrice(input, source(change), now)).toBeNull();
    });

  it("excludes wires, personal transfers and unconfirmed markets before any request", async () => {
    const f = source();
    for (const query of [
      { ...input, context: { ...input.context, paymentMethod: "wire" as const } },
      { ...input, context: { ...input.context, profile: "personal" as const } },
      { ...input, destinationCountry: "KE", destinationCurrency: "KES" },
      { ...input, destinationCountry: "NG" }, { ...input, amount: 2000 },
    ]) expect(await eversendInvoicePrice(query, f, now)).toBeNull();
    expect(f).not.toHaveBeenCalled();
  });
});
