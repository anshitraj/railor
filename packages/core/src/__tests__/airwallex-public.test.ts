import { describe, expect, it, vi } from "vitest";
import { comparePrices, type PriceCheckInput } from "../pricing.js";
import { airwallexPublicReference, computeAirwallexFees } from "../public-pricing/airwallex.js";

const now = new Date("2026-11-18T15:26:00Z");
const input = {
  sourceCurrency: "USD", destinationCurrency: "INR", destinationCountry: "IN", amount: 1000,
  context: { country: "US", profile: "business", direction: "send", purpose: "services" },
} satisfies PriceCheckInput;
// Direct USD->INR with 1.00% FX margin applied: clientRate = awxRate * 0.99
const usdInrResponse = {
  ccyPair: "USDINR", sellAmount: 1000, buyAmount: 92487.64,
  clientRate: 92.487641, awxRate: 93.42186, createdAt: now.getTime(),
};

describe("Airwallex's public FX reference and exact regional fee schedules", () => {
  it.each([
    ["DOP","DO"], ["GTQ","GT"], ["HNL","HN"], ["CRC","CR"], ["AZN","AZ"],
    ["AMD","AM"], ["GEL","GE"], ["ISK","IS"], ["KZT","KZ"],
  ])("keeps US business %s SWIFT rates separate from local fees and eligible payouts", async (destinationCurrency, destinationCountry) => {
    const route = { ...input, destinationCurrency, destinationCountry };
    const fetcher = vi.fn<typeof fetch>(async () => Response.json({ ccyPair: "USD" + destinationCurrency,
      sellAmount: 1000, buyAmount: 9900, clientRate: 9.9, awxRate: 10, createdAt: now.getTime() }));
    const quote = await airwallexPublicReference(route, fetcher, now);
    expect(quote).toMatchObject({ product: { id: "airwallex:us-swift-fx" }, rate: 9.9, feeAmount: null,
      recipientAmount: 9900, partial: true, costComplete: false, fundingLabel: "SWIFT wire",
      delivery: "Up to 3 business days", expiresAt: new Date(now.getTime() + 300_000).toISOString() });
    expect(quote?.paymentMethods).not.toContain("local_bank");
    expect(quote?.missing?.join(" ")).toContain("SWIFT");
    for (const invalid of [{ destinationCountry: "US" }, { destinationCountry: undefined },
      { context: { ...input.context, paymentMethod: "local_bank" as const } },
      { context: { ...input.context, direction: "receive" as const } },
      { context: { ...input.context, profile: "personal" as const } },
      { destinationCurrency: "UZS", destinationCountry: "UZ" }]) {
      expect(await airwallexPublicReference({ ...route, ...invalid }, fetcher, now)).toBeNull();
    }
    expect(fetcher).toHaveBeenCalledTimes(1);
  });

  it.each([
    ["ZAR", "ZA", "1–2 business days"], ["GBP", "GB", "Up to 1 business day"],
    ["INR", "IN", "Up to 2 business days"], ["BDT", "BD", "1–2 business days"],
  ])("uses the published payout duration only for the reviewed %s destination", async (destinationCurrency, destinationCountry, duration) => {
    const major = destinationCurrency === "GBP";
    const rate = major ? 9.95 : 9.9;
    const fetcher = vi.fn<typeof fetch>(async () => Response.json({ ccyPair: "USD" + destinationCurrency,
      sellAmount: 1000, buyAmount: 1000 * rate, clientRate: rate, awxRate: 10, createdAt: now.getTime() }));
    const quote = await airwallexPublicReference({ ...input, destinationCurrency, destinationCountry }, fetcher, now);
    expect(quote?.delivery).toBe(duration);
    expect(quote?.notes.join(" ")).toContain("payout-network/bank-accounts/");
    if (destinationCurrency === "BDT") expect(quote?.missing?.[0]).toContain("individual recipients");
    const other = await airwallexPublicReference({ ...input, destinationCurrency, destinationCountry: undefined }, fetcher, now);
    expect(other?.delivery).toBeNull();
  });

  it.each([
    ["ARS", "AR"], ["BOB", "BO"], ["UYU", "UY"], ["PYG", "PY"], ["MAD", "MA"],
    ["MWK", "MW"], ["RWF", "RW"], ["XAF", "CM"], ["GMD", "GM"], ["ZMW", "ZM"],
  ])("reads the US business %s indicative rate without promoting it to a complete payout", async (destinationCurrency, destinationCountry) => {
    const fetcher = vi.fn<typeof fetch>(async () => Response.json({
      ccyPair: "USD" + destinationCurrency, sellAmount: 1000, buyAmount: 9900,
      clientRate: 9.9, awxRate: 10, createdAt: now.getTime(),
    }));
    const quote = await airwallexPublicReference({ ...input, destinationCurrency, destinationCountry }, fetcher, now);
    expect(fetcher.mock.calls[0]?.[0]).toContain("sellCcy=USD&buyCcy=" + destinationCurrency + "&feePercent=1");
    expect(quote).toMatchObject({
      basis: "live_public", partial: true, costComplete: false, senderCountry: "US", rate: 9.9,
      recipientAmount: destinationCurrency === "ARS" ? 9880.2 : 9850.5,
    });
    expect(quote?.missing?.length).toBeGreaterThan(0);
    expect(quote?.optionScope).toBeUndefined();
    if (destinationCurrency === "ARS") expect(quote).toMatchObject({ taxIncluded: false, taxNote: expect.stringContaining("1.20%") });
    if (destinationCurrency === "XAF") expect(quote?.missing?.join(" ")).toContain("compliance");
  });

  it("skips unsupported directions, countries, funding methods and amounts before requesting US-only rates", async () => {
    const fetcher = vi.fn<typeof fetch>();
    const route = { ...input, destinationCurrency: "GMD", destinationCountry: "GM" };
    const cases: PriceCheckInput[] = [
      { ...route, amount: 19 }, { ...route, amount: 25_001 },
      { ...route, sourceCurrency: "GMD", destinationCurrency: "USD", destinationCountry: "US" },
      { ...route, sourceCurrency: "CAD" }, { ...route, destinationCountry: undefined },
      { ...route, context: { ...input.context, country: "CA" } },
      { ...route, context: { ...input.context, direction: "receive" } },
      { ...route, context: { ...input.context, paymentMethod: "card" } },
      { ...route, context: { ...input.context, profile: "personal", purpose: "personal" } },
      { ...route, destinationCurrency: "XAF", destinationCountry: "GA" },
      { ...route, destinationCurrency: "RWF", destinationCountry: "RW", amount: 10_000_001 },
    ];
    for (const candidate of cases) expect(await airwallexPublicReference(candidate, fetcher, now)).toBeNull();
    expect(fetcher).not.toHaveBeenCalled();
  });

  it("rejects a Zambia estimate above the local payout maximum", async () => {
    const fetcher = vi.fn<typeof fetch>(async () => Response.json({
      ccyPair: "USDZMW", sellAmount: 6_000_000, buyAmount: 59_400_000,
      clientRate: 9.9, awxRate: 10, createdAt: now.getTime(),
    }));
    expect(await airwallexPublicReference({
      ...input, destinationCurrency: "ZMW", destinationCountry: "ZM", amount: 6_000_000,
    }, fetcher, now)).toBeNull();
  });

  it("applies EU 1.00% FX margin and €0 local payout fee for EUR -> INR", async () => {
    const fetcher = vi.fn<typeof fetch>(async () => Response.json({
      ccyPair: "EURINR", sellAmount: 1000, buyAmount: 99725.27,
      clientRate: 99.725266, awxRate: 100.732592, createdAt: now.getTime(),
    }));
    const row = await airwallexPublicReference({
      sourceCurrency: "EUR", destinationCurrency: "INR", destinationCountry: "IN", amount: 1000,
      context: { country: "DE", profile: "business", direction: "send", purpose: "services" },
    }, fetcher, now);
    expect(fetcher.mock.calls[0]?.[0]).toContain("sellAmount=1000&sellCcy=EUR&buyCcy=INR&feePercent=1");
    expect(row).toMatchObject({
      providerSlug: "airwallex",
      recipientAmount: 99725.27,
      feeAmount: 10,
      feeCurrency: "EUR",
      rate: 99.725266,
      partial: true,
    });
    expect(row?.feeBreakdown).toContain("1.00% FX margin (€10.00)");
    expect(row?.feeBreakdown).toContain("€0.00 local payout");
  });

  it("reads the inverse EURUSD rate with 0.50% FX margin and $1 US local EUR fee", async () => {
    // Inverse EURUSD with 0.50% margin: clientRate = awxRate * 1.005 = 1.097108 * 1.005 = 1.102594
    const fetcher = vi.fn<typeof fetch>(async () => Response.json({
      ccyPair: "EURUSD", sellAmount: 1000, buyAmount: 906.95,
      clientRate: 1.102594, awxRate: 1.097108, createdAt: now.getTime(),
    }));
    const row = await airwallexPublicReference({ ...input, destinationCurrency: "EUR", destinationCountry: "DE" }, fetcher, now);
    expect(fetcher.mock.calls[0]?.[0]).toContain("sellAmount=1000&sellCcy=USD&buyCcy=EUR&feePercent=0.5");
    // $1 local EUR fee deducted before conversion: (1000 - 1) / 1.102594 = 906.05; FX fee = round2(999 * 0.005) = 5.00; total fee = $6.00
    expect(row).toMatchObject({
      recipientAmount: 906.05,
      feeAmount: 6,
      feeCurrency: "USD",
      partial: true,
    });
    expect(row?.rate).toBeCloseTo(1 / 1.102594, 5);
    expect(row?.feeBreakdown).toContain("0.50% FX margin ($5.00)");
    expect(row?.feeBreakdown).toContain("$1.00 local EUR fee (0 on Grow+)");
  });

  it("applies US 1.00% FX margin + $2 local INR payout fee in comparePrices without outranking complete quotes", async () => {
    const fetcher = vi.fn<typeof fetch>(async (url) => String(url).includes("airwallex.com/api/fx/") ? Response.json(usdInrResponse) : new Response(null, { status: 503 }));
    const result = await comparePrices(input, { fetcher, now });
    const row = result.rows.find(item => item.providerSlug === "airwallex");
    // $2 local INR fee deducted from principal -> 998 * 92.487641 = 92302.67; FX margin 1% on 998 = 9.98; total fee = 11.98
    expect(row).toMatchObject({
      basis: "live_public",
      fundingLabel: "Bank transfer",
      partial: true,
      costComplete: false,
      feeAmount: 11.98,
      feeCurrency: "USD",
      recipientAmount: 92302.67,
      shortfall: null,
      totalCostPct: null,
    });
    expect(fetcher.mock.calls.find(([url]) => String(url).includes("airwallex"))?.[0]).toContain("sellAmount=1000&sellCcy=USD&buyCcy=INR&feePercent=1");
  });

  it("does not fetch a US sender reference for an Indian recipient or another funding rail", async () => {
    const fetcher = vi.fn<typeof fetch>();
    await expect(airwallexPublicReference({ ...input, context: { ...input.context, country: "IN", direction: "receive" } }, fetcher, now)).resolves.toBeNull();
    await expect(airwallexPublicReference({ ...input, context: { ...input.context, paymentMethod: "wire" } }, fetcher, now)).resolves.toBeNull();
    expect(fetcher).not.toHaveBeenCalled();
  });

  it.each([
    { ccyPair: "USDGBP" },
    { sellAmount: 999 },
    { buyAmount: 91000 },
    { clientRate: 93.42186 }, // un-marked-up rate rejected when 1.00% margin was requested
    { createdAt: now.getTime() - 301_000 },
  ])("rejects a stale or mismatched response: %j", async (patch) => {
    const fetcher = vi.fn<typeof fetch>(async () => Response.json({ ...usdInrResponse, ...patch }));
    await expect(airwallexPublicReference(input, fetcher, now)).resolves.toBeNull();
  });

  it("supports UK GBP -> INR (£2 local fee + 1.00% FX margin) and GBP -> EUR (£0 SEPA local fee + 0.50% FX margin)", async () => {
    const gbpInrFetcher = vi.fn<typeof fetch>(async () => Response.json({
      ccyPair: "GBPINR", sellAmount: 1000, buyAmount: 119900.1,
      clientRate: 119.9001, awxRate: 121.111212, createdAt: now.getTime(),
    }));
    const gbpInr = await airwallexPublicReference({
      sourceCurrency: "GBP", destinationCurrency: "INR", destinationCountry: "IN", amount: 1000,
      context: { country: "GB", profile: "business", direction: "send", purpose: "services" },
    }, gbpInrFetcher, now);
    expect(gbpInr).toMatchObject({
      providerSlug: "airwallex",
      feeAmount: 11.98,
      feeCurrency: "GBP",
      recipientAmount: 119660.3,
      rate: 119.9001,
      partial: true,
    });

    const gbpEurFetcher = vi.fn<typeof fetch>(async () => Response.json({
      ccyPair: "EURGBP", sellAmount: 1000, buyAmount: 1188.43,
      clientRate: 0.841448, awxRate: 0.837262, createdAt: now.getTime(),
    }));
    const gbpEur = await airwallexPublicReference({
      sourceCurrency: "GBP", destinationCurrency: "EUR", destinationCountry: "DE", amount: 1000,
      context: { country: "GB", profile: "business", direction: "send", purpose: "services" },
    }, gbpEurFetcher, now);
    expect(gbpEur).toMatchObject({
      providerSlug: "airwallex",
      feeAmount: 5,
      feeCurrency: "GBP",
      recipientAmount: 1188.43,
      partial: true,
    });
    expect(gbpEur?.rate).toBeCloseTo(1 / 0.841448, 4);
  });

  it("computes exact regional schedules for Singapore, Canada, CNY payouts, and cross-currency billing", () => {
    // Singapore: 0.40% majors, 0.60% other currencies, $0 local payout
    expect(computeAirwallexFees("SG", "SGD", "INR", 1000)).toMatchObject({
      feeAmount: 6, feeCurrency: "SGD", localFeeInSource: 0, fxFeeAmount: 6,
    });
    expect(computeAirwallexFees("SG", "SGD", "USD", 1000)).toMatchObject({
      feeAmount: 4, feeCurrency: "SGD", localFeeInSource: 0, fxFeeAmount: 4,
    });

    // Canada: C$3 local INR fee + 1.00% FX margin on C$997 = C$12.97
    expect(computeAirwallexFees("CA", "CAD", "INR", 1000)).toMatchObject({
      feeAmount: 12.97, feeCurrency: "CAD", localFeeInSource: 3, fxFeeAmount: 9.97,
    });

    // CNY: 0.50% major FX margin + 0.10% CNY payout fee
    expect(computeAirwallexFees("DE", "EUR", "CNY", 1000)).toMatchObject({
      feeAmount: 6, feeCurrency: "EUR", localFeeInSource: 1, fxFeeAmount: 5,
    });

    // Cross-currency billing (US entity sending EUR -> INR): never fabricates USD->EUR conversion
    const cross = computeAirwallexFees("US", "EUR", "INR", 1000);
    expect(cross).toMatchObject({
      feeAmount: 10,
      feeCurrency: "EUR",
      localFeeInSource: 0,
      unconvertedLocalFee: { amount: 2, currency: "USD", waivedOnGrowPlus: true },
    });
    expect(cross?.feeBreakdown).toContain("$2.00 local INR fee");
  });
});
