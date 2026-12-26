import { afterEach, describe, expect, it, vi } from "vitest";
import { comparePrices, type PriceCheckInput, type PriceRow } from "../pricing.js";
import { airwallexBankEvidence, airwallexBankPrice, hasAirwallexBankPrice } from "../public-pricing/airwallex-east.js";
import { clearSharedCache } from "../public-pricing/shared-cache.js";

const now = new Date("2026-12-27T14:10:00Z");
const observed = now.getTime() - 30_000;
const send = (destinationCurrency = "PHP", destinationCountry = "PH", from = "USD"): PriceCheckInput => ({
  amount: 1000, sourceCurrency: from, destinationCurrency, destinationCountry,
  context: { country: from === "EUR" ? "DE" : from === "MYR" ? "MY" : "US", direction: "send", purpose: "services", profile: "business" },
});

function calculator(rate = 60, replace = {}) {
  return vi.fn<typeof fetch>(async url => {
    const request = new URL(String(url));
    const get = (key: string) => request.searchParams.get(key)!;
    const sellAmount = Number(get("sellAmount"));
    const to = get("buyCcy");
    const scale = to === "JPY" || to === "VND" ? 1 : 100;
    return Response.json({
      ccyPair: get("sellCcy") + to, sellAmount, buyAmount: Math.round(rate * sellAmount * scale) / scale,
      clientRate: rate, awxRate: rate / (1 - Number(get("feePercent")) / 100), createdAt: observed, ...replace,
    });
  });
}
afterEach(clearSharedCache);

describe("Airwallex domestic funding and local business payouts", () => {
  it.each([
    ["PHP", "PH", 1, 65.5], ["IDR", "ID", 1, 16_100], ["VND", "VN", 2, 25_123.45],
    ["NPR", "NP", 2, 133.33], ["LKR", "LK", 2, 300.12], ["MXN", "MX", 1, 19.05],
    ["JPY", "JP", 7, 142.88], ["KES", "KE", 2, 121.12],
  ] as const)("prices the exact net principal in %s and includes the FX margin only once", async (to, country, fee, rate) => {
    const input = send(to, country);
    const fn = calculator(rate);
    const row = await airwallexBankPrice(input, fn, now);
    const principal = input.amount - fee;
    const deposit = to === "KES" ? Math.floor(principal * rate) :
      ["JPY", "VND"].includes(to) ? Math.round(principal * rate) : Math.round(principal * rate * 100) / 100;
    expect(row).toMatchObject({
      providerSlug: "airwallex", basis: "published", partial: false, feeAmount: fee, feeCurrency: "USD",
      recipientAmount: deposit, rate, fundingLabel: "US bank transfer (ACH)",
      source: { url: "https://www.airwallex.com/en-us/terms/fee-schedule" },
      observedAt: new Date(observed).toISOString(), expiresAt: new Date(observed + 300_000).toISOString(),
      optionScope: { from: "USD", to, amount: input.amount, profile: "business", selection: "published_band" },
    });
    const query = new URL(String(fn.mock.calls[0]![0]));
    expect(query.searchParams.get("sellAmount")).toBe(String(principal));
    expect(query.searchParams.get("feePercent")).toBe(to === "JPY" ? "0.5" : "1");
    expect(fn).toHaveBeenCalledOnce();
    expect(row!.observedMethods).toBeUndefined();
    expect(airwallexBankEvidence(input, row!)?.bankFunding?.label).toContain("ACH");
    if (to === "JPY") expect(row!.notes.join(" ")).toContain("registration");
    if (to === "PHP") expect(row!.notes.join(" ")).toContain("PESONet");
  });

  it("uses the German Explore fee instead of the French schedule and requires SEPA funding", async () => {
    const input = send("JPY", "JP", "EUR");
    const row = (await airwallexBankPrice(input, calculator(180), now))!;
    expect(row).toMatchObject({ senderCountry: "DE", feeAmount: 7, feeCurrency: "EUR", recipientAmount: 993 * 180,
      source: { url: "https://www.airwallex.com/de-de/terms/fee-schedule-non-french-customers" } });
    expect(airwallexBankEvidence(input, row)?.bankFunding?.label).toContain("SEPA");
    expect(airwallexBankEvidence(input, { ...row, feeAmount: 0 })).toBeNull();
    expect(airwallexBankEvidence(send("JPY", "JP"), row)).toBeNull();
  });

  it("uses a Malaysian business bank transfer, zero local fee and the inverse AEDMYR client rate", async () => {
    const input = { ...send("AED", "AE", "MYR"), amount: 5000 };
    const calc = calculator(0.8, { ccyPair: "AEDMYR", clientRate: 1.25, awxRate: 1.25 / 1.006 });
    const row = (await airwallexBankPrice(input, calc, now))!;
    expect(row).toMatchObject({ senderCountry: "MY", basis: "published", feeAmount: 0, feeCurrency: "MYR",
      rate: 0.8, recipientAmount: 4000, fundingLabel: "Bank transfer (DuitNow)", delivery: "2–3 business days" });
    expect(airwallexBankEvidence(input, row)?.bankFunding?.label).toContain("DuitNow");
    expect(await airwallexBankPrice(input, calculator(0.8), now)).toBeNull();
  });

  it.each([
    ["USD", "PHP", "PH", 60, 1], ["EUR", "JPY", "JP", 160, 7], ["MYR", "AED", "AE", 0.8, 0],
  ] as const)("compares %s to %s as a published estimate only within the independent reference range",
    async (from, to, country, rate, fee) => {
      const input = send(to, country, from);
      const fx = from === "MYR" ? calculator(rate, { ccyPair: "AEDMYR", clientRate: 1.25, awxRate: 1.25 / 1.006 }) : calculator(rate);
      const request = (reference: number): typeof fetch => async url => {
        const { hostname } = new URL(String(url));
        if (hostname === "www.airwallex.com") return fx(url);
        if (hostname === "api.frankfurter.dev") return Response.json([{ base: from, quote: to, date: "2026-12-27", rate: reference }]);
        return new Response(null, { status: 503 });
      };
      const run = async (reference: number) => {
        clearSharedCache();
        const fetcher = request(reference);
        const result = await comparePrices(input, { now, fetcher, fallbackFetcher: fetcher });
        return result.rows.filter(row => row.providerSlug === "airwallex");
      };
      const good = await run(rate * 1.01);
      expect(good).toHaveLength(1);
      expect(good[0]).toMatchObject({ basis: "published", costComplete: true, partial: false, feeAmount: fee,
        recipientAmount: (1000 - fee) * rate, profileAssessment: { priceApplicable: true } });
      expect(fx).toHaveBeenCalledOnce();
      const bad = await run(rate * 2);
      expect(bad.some(row => row.costComplete)).toBe(false);
    });

  it("does not request quotes for other origins, methods, products, taxes, unsupported rails or invalid amounts", async () => {
    const input = send();
    const calc = calculator();
    for (const q of [
      send("PKR", "PK"), send("BDT", "BD"), send("COP", "CO"), send("BRL", "BR"), send("DOP", "DO"),
      send("AED", "AE"), send("PHP", "PH", "MYR"), send("MAD", "MA", "EUR"), send("PHP", "US"), send("PHP", "PH", "EUR"),
      ...[99, 500.111, 10_001, Infinity, NaN].map(amount => ({ ...input, amount })),
      ...[{ country: "CA" }, { direction: "receive" }, { profile: "personal" }, { purpose: "salary" },
        { paymentMethod: "wire" }, { paymentMethod: "card" }].map(change =>
        ({ ...input, context: { ...input.context!, ...change } }) as PriceCheckInput),
    ]) {
      expect(hasAirwallexBankPrice(q)).toBe(false);
      expect(await airwallexBankPrice(q, calc, now)).toBeNull();
    }
    expect(calc).not.toHaveBeenCalled();
  });

  it("rejects stale, unscoped, discounted, unexpected and inconsistent FX responses", async () => {
    for (const change of [
      { ccyPair: "USDSGD" }, { ccyPair: "PHPUSD" }, { sellAmount: 1000 }, { buyAmount: 12 },
      { buyAmount: 59940.001 }, { createdAt: now.getTime() + 60_001 }, { createdAt: now.getTime() - 300_000 },
      { discount: 1 }, { clientRate: 0 }, { awxRate: 60 }, { clientRate: 60.1 },
    ]) expect(await airwallexBankPrice(send(), calculator(60, change), now)).toBeNull();
    for (const [to, country, rate] of [["JPY", "JP", 1010], ["IDR", "ID", 310_000],
      ["LKR", "LK", 0.05], ["VND", "VN", 8], ["NPR", "NP", 1100]] as const) {
      expect(await airwallexBankPrice(send(to, country), calculator(rate), now)).toBeNull();
    }
  });

  it("will not attest to a modified amount, rail, fee, product, plan or timestamp", async () => {
    const input = send();
    const row = (await airwallexBankPrice(input, calculator(), now))!;
    const changes: Partial<PriceRow>[] = [
      { basis: "live_public" }, { partial: true }, { source: { url: "https://example.org", label: "test" } },
      { feeAmount: 0 }, { recipientAmount: 59_941 }, { fundingLabel: "Balance" }, { senderCountry: "DE" },
      { observedAt: now.toISOString() }, { expiresAt: now.toISOString() }, { paymentMethods: ["wire"] },
      { reportedDiscount: true }, { rateSource: { ...row.rateSource!, url: "https://example.org" } },
      { product: { id: "airwallex:us-public-fx", label: "FX" } }, { optionScope: { ...row.optionScope!, amount: 1 } },
    ];
    for (const change of changes) expect(airwallexBankEvidence(input, { ...row, ...change })).toBeNull();
    expect(airwallexBankEvidence({ ...input, amount: 1010 }, row)).toBeNull();
  });

  it("respects a pause across local routes", async () => {
    const read = vi.fn<typeof fetch>(async () => new Response(null, { status: 429 }));
    expect(await airwallexBankPrice(send(), read, now)).toBeNull();
    expect(await airwallexBankPrice(send("MXN", "MX"), read, now)).toBeNull();
    expect(read).toHaveBeenCalledOnce();
  });
});
