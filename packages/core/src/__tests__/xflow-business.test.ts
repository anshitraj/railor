import { describe, expect, it, vi } from "vitest";
import { comparePrices, type PriceCheckInput, type PriceRow } from "../pricing.js";
import { xflowBusinessEvidence, xflowBusinessPrice } from "../public-pricing/xflow-business.js";

const now = new Date("2026-12-26T21:35:00Z");
const request: PriceCheckInput = {
  sourceCurrency: "USD", destinationCurrency: "INR", destinationCountry: "IN", amount: 8_000,
  context: { direction: "send", profile: "business", purpose: "services", country: "US", paymentMethod: "local_bank" },
};

// Synthetic. The rounded display rate differs from the one underlying the net payout.
const fake = (changes: Record<string, unknown> = {}) => vi.fn<typeof fetch>(async () => Response.json({
  calculator: {
    amountInputlabel: "USD Amount", currency: "INR", lastUpdatedAtText: "December 27, 2026, 03:00 IST",
    xflowFxRateText: "75.0000", xflowConvertedAmountText: "597,600.16", ...changes,
  },
}));

describe("US business invoice paid by ACH to an Indian supplier on Xflow Growth", () => {
  it("uses the calculator’s own net deposit and India timestamp without subtracting its FX fee twice", async () => {
    const fetcher = fake();
    const row = await xflowBusinessPrice(request, fetcher, now);
    const url = new URL(String(fetcher.mock.calls[0]?.[0]));
    expect(url.origin + url.pathname).toBe("https://www.xflowpay.com/api/send-money-calculator");
    expect(Object.fromEntries(url.searchParams)).toEqual({ path: "/send-money/usa-to-india", amount: "8000" });
    expect(row).toMatchObject({
      basis: "live_public", senderCountry: "US", side: "payer", feeAmount: 32, feeCurrency: "USD", rate: 597600.16 / 7968,
      product: { id: "xflow:us-in-ach-growth" }, recipientAmount: 597600.16, fundingLabel: "ACH",
      observedAt: "2026-12-26T21:30:00.000Z", expiresAt: "2026-12-26T21:45:00.000Z",
    });
    expect(xflowBusinessEvidence(request, row!)?.bankFunding?.url).toBe("https://www.xflowpay.com/blog/transfer-money-to-india-without-fees");
    const changed: Partial<PriceRow>[] = [
      { source: { label: "Unrelated account", url: "https://example.test/" } },
      { product: { id: "xflow:starter", label: "Starter" } }, { fundingLabel: "Wire" }, { senderCountry: "GB" },
      { feeAmount: 0 }, { recipientAmount: 600000 }, { side: "recipient" }, { reportedDiscount: true },
      { observedMethods: { payIn: "", payOut: "Wallet" } }, { optionScope: { ...row!.optionScope!, amount: 9000 } },
    ];
    for (const change of changed) expect(xflowBusinessEvidence(request, { ...row!, ...change })).toBeNull();
  });

  it("does not price the flat fee, custom bands, other accounts, other countries or payroll", async () => {
    const fetcher = fake();
    const variants: Partial<PriceCheckInput>[] = [
      { amount: 1000 }, { amount: 5000 }, { amount: 8000.001 }, { amount: 10000.01 },
      { destinationCountry: undefined }, { destinationCountry: "US" }, { destinationCurrency: "USD" }, { sourceCurrency: "EUR" },
      { context: { ...request.context!, purpose: "salary" } }, { context: { ...request.context!, direction: "receive" } },
      { context: { ...request.context!, paymentMethod: "wire" } }, { context: { ...request.context!, paymentMethod: "card" } },
      { context: { ...request.context!, profile: "personal" } }, { context: { ...request.context!, country: "CA" } },
    ];
    for (const change of variants) expect(await xflowBusinessPrice({ ...request, ...change }, fetcher, now)).toBeNull();
    expect(fetcher).not.toHaveBeenCalled();
  });

  it.each([
    { currency: "EUR" }, { amountInputlabel: "GBP Amount" }, { xflowFxRateText: "75" },
    { xflowConvertedAmountText: "600,000.00" }, { xflowConvertedAmountText: "597,600.42" },
    { xflowConvertedAmountText: "597600USD" }, { xflowConvertedAmountText: "0.00" },
    { lastUpdatedAtText: "December 27, 2026, 02:50 IST" }, { lastUpdatedAtText: "December 27, 2026, 03:10 IST" },
    { lastUpdatedAtText: "December 27, 2026, 03:00 GMT" }, { lastUpdatedAtText: null },
  ])("rejects a mismatched, gross, stale or invalid response %j", async changes => {
    expect(await xflowBusinessPrice(request, fake(changes), now)).toBeNull();
  });
});

describe("verified Xflow supplier invoices in the sender comparison", () => {
  async function prices(sourceCurrency: string, country: string, reference = 75) {
    const calc = fake({ amountInputlabel: sourceCurrency + " Amount",
      xflowConvertedAmountText: sourceCurrency === "USD" ? "597,600.16" : "596,400.16" });
    const fetcher: typeof fetch = async url => {
      const endpoint = new URL(String(url));
      if (endpoint.hostname === "www.xflowpay.com") return calc(url);
      if (endpoint.hostname === "api.frankfurter.dev" && reference)
        return Response.json([{ base: sourceCurrency, quote: "INR", date: "2026-12-26", rate: reference }]);
      return new Response(null, { status: 503 });
    };
    const input = { ...request, sourceCurrency, context: { ...request.context!, country } };
    const { rows } = await comparePrices(input, { fetcher, fallbackFetcher: fetcher, now });
    return rows.find(row => row.providerSlug === "xflow" && row.basis === "live_public");
  }

  it.each([
    ["USD", "US", "ACH", "Growth", 32, 597600.16, "usa"],
    ["GBP", "GB", "Faster Payments", "Starter", 48, 596400.16, "uk"],
    ["CAD", "CA", "EFT", "Starter", 48, 596400.16, "canada"],
  ] as const)("prices %s on its own verified local rail and invoice plan", async (currency, country, bank, plan, fee, payout, path) => {
    const row = await prices(currency, country);
    expect(row).toMatchObject({
      senderCountry: country, partial: false, costComplete: true, feeAmount: fee, feeCurrency: currency,
      profileAssessment: { priceApplicable: true }, recipientAmount: payout, fundingLabel: bank,
      source: { url: "https://www.xflowpay.com/send-money/" + path + "-to-india" },
    });
    expect(row!.providerName).toContain(plan);
  });

  it("does not rank prices that are missing an independent benchmark or conflict with it", async () => {
    expect(await prices("USD", "US", 0)).toBeUndefined();
    expect(await prices("GBP", "GB", 88)).toBeUndefined();
  });
});
