import { afterEach, describe, expect, it, vi } from "vitest";
import { comparePrices } from "../pricing.js";
import { clearSharedCache } from "../public-pricing/shared-cache.js";
import { poplinInvoiceEvidence, poplinInvoicePrice } from "../public-pricing/poplin-south.js";

const now = new Date("2026-12-26T10:10:00Z");
const target = "https://agents.poplinmoney.com/public";
const input = {
  sourceCurrency: "USD", amount: 800, destinationCurrency: "BDT", destinationCountry: "BD",
  context: { direction: "send", country: "US", profile: "business", purpose: "services", paymentMethod: "local_bank" },
} as const;
const receipt = {
  method: "ACH", rate: "1", you_send: { amount: "800.00", currency: "USD" },
  they_receive: { amount: "795.50", currency: "USD", estimate: true },
  fees: { variable_percent: "0.5%", total: "Included in the amounts shown", fixed: "Included" },
  limits: { min: "$2.00", max: "No limit", applies_to: "received" },
};
const payout = {
  method: "BEFTN", rate: "80.0000", you_send: { amount: "795.50", currency: "USD" },
  they_receive: { amount: "62,923.20", currency: "BDT", estimate: true },
  fees: { fixed: "$1.00", variable_percent: "1%", total: "$8.96" },
  limits: { min: "$1.02", max: "No limit", applies_to: "sent" },
};

function answer(terms: object, clock = 0, extra = {}) {
  const tiers = [{ ...terms, account: "personal", rate: "1.01" }, { account: "business", ...terms }];
  const at = now.getTime() + clock;
  return Response.json({ jsonrpc: "2.0", id: 1, result: { isError: false, structuredContent: {
    estimate: true, pricing: "standard", as_of: new Date(at).toISOString(),
    valid_until: new Date(at + 60_000).toISOString(), tiers, under_minimum: [], ...extra,
  } } });
}

function calculator(a = {}, b = {}, extra = {}) {
  return vi.fn<typeof fetch>(async (uri, init) => {
    if (String(uri) !== target) return new Response(null, { status: 404 });
    const { name } = JSON.parse(String(init?.body)).params;
    return name === "get_receive_quote" ? answer({ ...receipt, ...a }, -4_000)
      : answer({ ...payout, ...b }, 0, extra);
  });
}

afterEach(clearSharedCache);
describe("Poplin supplier invoice paid into the supplier's own business account", () => {
  it("requests standard business pricing for both legs and sends only their public currency and amount arguments", async () => {
    const f = calculator();
    const row = await poplinInvoicePrice(input, f, now);
    expect(f).toHaveBeenCalledTimes(2);
    const params = f.mock.calls.map(([url, init]) => {
      expect(url).toBe(target);
      expect(init).toMatchObject({ method: "POST", credentials: "omit", redirect: "error", cache: "no-store" });
      return JSON.parse(String(init?.body)).params;
    });
    expect(params).toEqual([
      { name: "get_receive_quote", arguments: { amount: "800.00", currency: "USD" } },
      { name: "get_send_quote", arguments: { amount: "795.50", currency: "BDT", country: "BD", amount_is: "sent" } },
    ]);
    expect(row).toMatchObject({ basis: "published", feeCurrency: "USD", rate: 80, recipientAmount: 62923.2,
      observedAt: "2026-12-26T10:09:56.000Z", expiresAt: "2026-12-26T10:10:56.000Z", delivery: null });
    expect(row?.feeAmount).toBeCloseTo(13.46);
    expect(poplinInvoiceEvidence(input, row!)?.bankFunding).toBeDefined();
    expect(poplinInvoiceEvidence(input, { ...row!, feeAmount: 8.96 })).toBeNull();
    expect(poplinInvoiceEvidence(input, { ...row!, recipientAmount: 63000 })).toBeNull();
    expect(poplinInvoiceEvidence(input, { ...row!, expiresAt: "2026-12-26T10:11:00.000Z" })).toBeNull();
  });

  it("uses the actual USD credited by Faster Payments and keeps the GBP equivalent of both fees", async () => {
    const first = { method: "Faster Payments", rate: "1.5", you_send: { amount: "800", currency: "GBP" },
      they_receive: { amount: "1,194.00", currency: "USD", estimate: true } };
    const second = { you_send: { amount: "1,194.00", currency: "USD" },
      they_receive: { amount: "94,484.80", currency: "BDT", estimate: true },
      fees: { ...payout.fees, total: "$12.94" } };
    const q = { ...input, sourceCurrency: "GBP", context: { ...input.context, country: "GB" } };
    const row = await poplinInvoicePrice(q, calculator(first, second), now);
    expect(row).toMatchObject({ recipientAmount: 94484.8, rate: 120, feeCurrency: "GBP", fundingLabel: "Faster Payments" });
    expect(row?.feeAmount).toBeCloseTo(4 + 12.94 / 1.5);
    expect(poplinInvoiceEvidence(q, row!)).toBeTruthy();
  });

  it("expires a cached receipt before its later payout and coalesces concurrent requests", async () => {
    const f = calculator();
    const rows = await Promise.all([1, 2].map(() => poplinInvoicePrice(input, f, now, true)));
    expect(rows.every(Boolean)).toBe(true);
    expect(f).toHaveBeenCalledTimes(2);
    expect(await poplinInvoicePrice(input, f, new Date(now.getTime() + 56_000), true)).toBeNull();
  });

  it.each([80, 62, null])("requires independent FX agreement before showing a comparison (%s)", async rate => {
    const read = calculator();
    const fetcher: typeof fetch = async (url, init) => {
      if (String(url) === target) return read(url, init);
      if (rate && String(url).startsWith("https://api.frankfurter.dev/"))
        return Response.json([{ base: "USD", quote: "BDT", date: "2026-12-26", rate }]);
      return new Response(null, { status: 503 });
    };
    const result = await comparePrices(input, { now, fetcher, fallbackFetcher: fetcher, supplierEstimates: true });
    const rows = result.rows.filter(row => row.providerSlug === "poplin");
    if (rate !== 80) expect(rows).toHaveLength(0);
    else {
      expect(rows).toHaveLength(1);
      expect(rows[0]).toMatchObject({ basis: "published", partial: false, costComplete: true,
        profileAssessment: { priceApplicable: true }, recipientAmount: 62923.2 });
      expect(rows[0]?.profileAssessment?.sources.some(s => s.url === "https://poplinmoney.com/multi-currency-accounts/")).toBe(true);
    }
  });

  it.each([
    { method: "SWIFT" }, { account: "personal" }, { you_send: { amount: "800.00", currency: "USD" } },
    { rate: "0.8" }, { fees: { ...payout.fees, total: "$9.96" } },
    { they_receive: { ...payout.they_receive, currency: "USD" } },
    { they_receive: { ...payout.they_receive, amount: "6,2923.20" } },
  ])("rejects a payout that no longer matches the bank transfer %j", async b => {
    expect(await poplinInvoicePrice(input, calculator({}, b), now)).toBeNull();
  });

  it.each([{ pricing: "promo" }, { estimate: false }, { under_minimum: ["business"] },
    { valid_until: "2026-12-26T10:10:00Z" }, { valid_until: "2026-12-26T10:12:00Z" },
    { as_of: "2026-12-26T10:10:50Z" }, { tiers: [] }])("rejects unverified or expired quotes %j", async patch => {
    expect(await poplinInvoicePrice(input, calculator({}, {}, patch), now)).toBeNull();
  });

  it("does not start the second leg after a wrong deposit or an access restriction", async () => {
    const invalid = calculator({ method: "wire" });
    expect(await poplinInvoicePrice(input, invalid, now)).toBeNull();
    expect(invalid).toHaveBeenCalledTimes(1);
    const f = vi.fn<typeof fetch>(async () => new Response(null, { status: 429, headers: { "retry-after": "120" } }));
    expect(await poplinInvoicePrice(input, f, now)).toBeNull();
    expect(await poplinInvoicePrice(input, f, now)).toBeNull();
    expect(f).toHaveBeenCalledTimes(1);
  });

  it("never calls Poplin from a background comparison", async () => {
    const f = calculator();
    const fetcher: typeof fetch = async (url, init) => String(url) === target
      ? f(url, init) : new Response(null, { status: 503 });
    await comparePrices(input, { now, fetcher, fallbackFetcher: fetcher });
    expect(f).not.toHaveBeenCalled();
  });

  it("applies the local bank limit even when the connector's USD amount has no upper bound", async () => {
    const q = { ...input, destinationCountry: "GH", destinationCurrency: "GHS" };
    const high = calculator({}, {
      method: "local bank transfer", rate: "200",
      fees: { fixed: "$1.00", variable_percent: "0.75%", total: "$6.97" },
      they_receive: { amount: "157,706.00", currency: "GHS", estimate: true },
    });
    expect(await poplinInvoicePrice(q, high, now)).toBeNull();
    expect(high).toHaveBeenCalledTimes(2);
  });

  it("avoids requests outside the reviewed local invoice routes", async () => {
    const f = calculator();
    for (const q of [{ ...input, context: { ...input.context, direction: "receive" as const } },
      { ...input, context: { ...input.context, profile: "personal" as const } },
      { ...input, context: { ...input.context, purpose: "salary" as const } },
      { ...input, context: { ...input.context, paymentMethod: "wire" as const } },
      { ...input, context: { ...input.context, country: "GB" } },
      { ...input, destinationCountry: "NP", destinationCurrency: "NPR" },
      { ...input, destinationCountry: "PK" }, { ...input, amount: 99 }, { ...input, amount: 10_001 }]) {
      expect(await poplinInvoicePrice(q, f, now)).toBeNull();
    }
    expect(f).not.toHaveBeenCalled();
  });
});
