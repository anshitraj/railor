import { describe, expect, it, vi } from "vitest";
import { comparePrices, type PriceCheckInput } from "../pricing.js";
import { airwallexBankDetails, airwallexPublicReference, computeAirwallexFees } from "../public-pricing/airwallex.js";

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
    ["GHS","GH"], ["ALL","AL"], ["EGP","EG"], ["JMD","JM"], ["JOD","JO"], ["KWD","KW"],
    ["MUR","MU"], ["OMR","OM"], ["QAR","QA"], ["SAR","SA"], ["RSD","RS"], ["TZS","TZ"], ["TND","TN"],
  ])("keeps US business %s SWIFT rates separate from local fees and eligible payouts", async (destinationCurrency, destinationCountry) => {
    const route = { ...input, destinationCurrency, destinationCountry };
    const fetcher = vi.fn<typeof fetch>(async () => Response.json({ ccyPair: "USD" + destinationCurrency,
      sellAmount: 1000, buyAmount: 9900, clientRate: 9.9, awxRate: 10, createdAt: now.getTime() }));
    const quote = await airwallexPublicReference(route, fetcher, now);
    expect(quote).toMatchObject({ product: { id: "airwallex:us-swift-fx" }, rate: 9.9, feeAmount: null,
      recipientAmount: 9900, partial: true, costComplete: false, fundingLabel: "SWIFT wire",
      delivery: "Up to 3 business days", expiresAt: new Date(now.getTime() + 300_000).toISOString() });
    expect(quote?.paymentMethods).not.toContain("local_bank");
    expect(computeAirwallexFees("US", "USD", destinationCurrency, 1000)).toBeNull();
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
    ["AED", "AE", "2–3 business days"], ["AUD", "AU", "Up to 2 business days"],
    ["BRL", "BR", "Up to 1 business day"], ["CAD", "CA", "Up to 1 business day"],
    ["COP", "CO", "1–2 business days"], ["EUR", "DE", "Up to 2 business days"],
    ["IDR", "ID", "Up to 2 business days"], ["JPY", "JP", "Up to 1 business day"],
    ["KES", "KE", "Up to 1 business day"], ["LKR", "LK", "Up to 1 business day"],
    ["MYR", "MY", "Up to 2 business days"], ["NGN", "NG", "2–3 business days"],
    ["NPR", "NP", "Up to 1 business day"], ["PLN", "PL", "Up to 1 business day"],
  ])("uses the published payout duration only for the reviewed %s destination", async (destinationCurrency, destinationCountry, duration) => {
    const major = ["GBP","JPY","AUD","CAD","EUR"].includes(destinationCurrency);
    const rate = major ? 9.95 : 9.9;
    const fetcher = vi.fn<typeof fetch>(async () => Response.json({ ccyPair: "USD" + destinationCurrency,
      sellAmount: 1000, buyAmount: 1000 * rate, clientRate: rate, awxRate: 10, createdAt: now.getTime() }));
    const quote = await airwallexPublicReference({ ...input, destinationCurrency, destinationCountry }, fetcher, now);
    expect(quote?.delivery).toBe(duration);
    expect(quote?.notes.join(" ")).toContain("payout-network/bank-accounts/");
    expect(quote).toMatchObject({ partial: true, costComplete: false });
    if (destinationCurrency === "BDT") expect(quote?.missing?.[0]).toContain("individual recipients");
    if (destinationCurrency === "JPY") expect(quote?.missing?.[0]).toContain("advance registration");
    if (destinationCurrency === "LKR") expect(quote?.missing?.[0]).toContain("invoice");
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

  it("keeps the UK to Ghana SWIFT reference unranked, without a local fee", async () => {
    const fetcher = vi.fn<typeof fetch>(async () => Response.json({
      ccyPair: "GBPGHS", sellAmount: 1000, buyAmount: 9900, clientRate: 9.9, awxRate: 10, createdAt: now.getTime(),
    }));
    const route = { ...input, sourceCurrency: "GBP", destinationCurrency: "GHS", destinationCountry: "GH",
      context: { ...input.context, country: "GB" } };
    expect(await airwallexPublicReference(route, fetcher, now)).toMatchObject({
      senderCountry: "GB", product: { id: "airwallex:gb-swift-fx" }, recipientAmount: 9900,
      feeAmount: null, costComplete: false, partial: true, source: { url: expect.stringMatching(/bank-accounts\/ghana$/) },
    });
    expect(await airwallexPublicReference({ ...route, context: { ...route.context, country: "XX" } }, fetcher, now)).toBeNull();
    expect(fetcher).toHaveBeenCalledOnce();
  });

  it.each([["MZN","MZ"], ["TWD","TW"], ["UAH","UA"], ["UGX","UG"]])(
    "skips FX without evidence of a bank payout in %s", async (destinationCurrency, destinationCountry) => {
      const fetcher = vi.fn<typeof fetch>();
      expect(await airwallexPublicReference({ ...input, destinationCurrency, destinationCountry }, fetcher, now)).toBeNull();
      expect(computeAirwallexFees("US", "USD", destinationCurrency, 1000)).toBeNull();
      expect(fetcher).not.toHaveBeenCalled();
    },
  );

  it("uses the German sender tariff and local Moroccan bank window only for the reviewed pair", async () => {
    const fetcher = vi.fn<typeof fetch>(async () => Response.json({
      ccyPair: "EURMAD", sellAmount: 1000, buyAmount: 9900, clientRate: 9.9, awxRate: 10, createdAt: now.getTime(),
    }));
    const route = { ...input, sourceCurrency: "EUR", destinationCurrency: "MAD", destinationCountry: "MA",
      context: { ...input.context, country: "DE" } };
    expect(await airwallexPublicReference(route, fetcher, now)).toMatchObject({
      senderCountry: "DE", feeAmount: 10, feeCurrency: "EUR", recipientAmount: 9900,
      delivery: "1–2 business days", partial: true, costComplete: false,
    });
    for (const mismatch of [{ destinationCountry: "FR" }, { context: { ...route.context, country: "FR" } },
      { context: { ...route.context, paymentMethod: "wire" as const } }]) {
      expect(await airwallexPublicReference({ ...route, ...mismatch }, fetcher, now)).toBeNull();
    }
    expect(fetcher).toHaveBeenCalledOnce();
  });

  it.each([
    ["JP", "JPY", 1, 1_000_000], ["KE", "KES", 1, 999_999], ["LK", "LKR", 100, 15_000_000],
    ["NP", "NPR", 10, 1_000_000], ["PL", "PLN", 1, 150_000], ["VN", "VND", 10_000, 499_999_999],
    ["CA", "CAD", 1, 2_000_000], ["ID", "IDR", 1, 1_000_000_000], ["MY", "MYR", 1, 200_000_000],
  ] as const)("checks %s bank limits on the destination amount", (destinationCountry, destinationCurrency, min, max) => {
    const route = { ...input, destinationCountry, destinationCurrency };
    if (min > 1) expect(airwallexBankDetails(route, min - 1, 1000)?.unavailable).toBe(true);
    for (const payout of [min,max]) expect(airwallexBankDetails(route, payout, 1000)?.unavailable).toBe(false);
    expect(airwallexBankDetails(route, max + 1, 1000)?.unavailable).toBe(true);
    expect(airwallexBankDetails({ ...route, context: { ...input.context, paymentMethod: "wire" } }, max, 1000)).toBeNull();
  });

  it("accounts for the bank scheme and discloses payout restrictions", () => {
    const local = (destinationCountry: string, destinationCurrency: string, payout: number, principal = 1000) =>
      airwallexBankDetails({ ...input, destinationCountry, destinationCurrency }, payout, principal);
    expect(local("ID", "IDR", 300_000_001)?.conditions[0]).toContain("selected");
    expect(local("KE", "KES", 540, 4.99)?.unavailable).toBe(true);
    expect(local("KE", "KES", 555, 5)?.unavailable).toBe(false);
    expect(local("MY", "MYR", 10_000)?.duration).toBe("Up to 2 business days");
    expect(local("MY", "MYR", 10_001)?.duration).toBe("Up to 1 business day");
    expect(local("MY", "MYR", 10_001)?.conditions[0]).toContain("RENTAS");
    expect(local("VN", "VND", 10_000)?.duration).toBe("Up to 1 business day");
    const nextDay = { ...input, sourceCurrency: "GBP", destinationCountry: "US", destinationCurrency: "USD",
      context: { ...input.context, country: "GB" } };
    expect(airwallexBankDetails(nextDay, 1200, 1000)?.duration).toBe("1–2 business days");
  });

  it("keeps the local duration and limits when falling back to published pricing", async () => {
    const route = { ...input, destinationCountry: "JP", destinationCurrency: "JPY" };
    const fallback = async (rate: number) => {
      const fetcher: typeof fetch = async url => String(url).includes("api.wise.com/v3/quotes") ? Response.json({
        sourceCurrency: "USD", targetCurrency: "JPY", sourceAmount: 1000, rate, expirationTime: "2026-11-18T15:56:00Z",
        paymentOptions: [{ payIn: "BANK_TRANSFER", payOut: "BANK_TRANSFER", disabled: false,
          sourceAmount: 1000, targetAmount: 995 * rate, fee: { total: 5 } }],
      }) : new Response(null, { status: 503 });
      return comparePrices(route, { fetcher, now });
    };
    const shown = (await fallback(100)).rows.find(r => r.providerSlug === "airwallex");
    expect(shown).toMatchObject({ basis: "published", delivery: "Up to 1 business day", partial: true });
    expect(shown?.missing?.[0]).toContain("advance registration");
    const blocked = await fallback(2000);
    expect(blocked.rows.some(r => r.providerSlug === "airwallex")).toBe(false);
    expect(blocked.unavailable.find(r => r.providerSlug === "airwallex")?.reason).toContain("limits");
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

  it("keeps Germany's transfer fees separate from French terms and leaves ambiguous amounts unpriced", () => {
    expect(computeAirwallexFees("FR", "EUR", "JPY", 1000)?.localFeeInSource).toBe(0);
    expect(computeAirwallexFees("DE", "EUR", "JPY", 1000)?.localFeeInSource).toBe(7);
    expect(computeAirwallexFees("DE", "EUR", "MAD", 1000)?.schedule.localFeePublished).toBe(false);
    expect(computeAirwallexFees("DE", "EUR", "MAD", 1000)?.feeBreakdown).not.toContain("€0.00 local");
  });

  it("applies Germany's Explore FX margin after the €2 local INR payout fee", async () => {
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
      recipientAmount: 99525.82,
      feeAmount: 11.98,
      feeCurrency: "EUR",
      rate: 99.725266,
      partial: true,
    });
    expect(row?.feeBreakdown).toContain("1.00% FX margin (€9.98)");
    expect(row?.feeBreakdown).toContain("€2.00 local INR fee");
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
