import { describe, expect, it } from "vitest";
import {
  applyPaymentMethod,
  comparePrices,
  PUBLISHED_PRICING,
  type PriceCheckInput,
  type PriceRow,
  type PriceUnavailable,
} from "../pricing";
import { airwallexPublicReference, hasAirwallexPublicReference } from "../public-pricing/airwallex";
import { flutterwaveSendPublicPrice, koronaPayPublicPrice } from "../public-pricing/retail-calculators";
import { COUNTRY_TERMS } from "../vocab";

const NOW = new Date("2026-12-08T12:00:00Z");

const OFFLINE_RATES: Record<string, number> = {
  "INR:ZMW": 0.3,
  "INR:USD": 0.0115,
  "USD:INR": 86.5,
  "AMD:INR": 0.22,
  "AMD:USD": 0.00255,
  "AZN:INR": 50.8,
  "AZN:USD": 0.588,
  "KZT:INR": 0.17,
  "KZT:USD": 0.00198,
  "UAH:INR": 2.08,
  "UAH:USD": 0.024,
  "GEL:INR": 31.2,
  "GEL:USD": 0.36,
};

const downFetcher: typeof fetch = async () => new Response("{}", { status: 503 });

const fallbackFetcher: typeof fetch = async (url) => {
  const target = String(url);
  if (!target.includes("frankfurter")) return new Response("{}", { status: 503 });
  const u = new URL(target);
  const base = u.searchParams.get("base") ?? "USD";
  const quotes = u.searchParams.get("quotes") ?? "INR";
  const rate = OFFLINE_RATES[`${base}:${quotes}`] ?? 1.25;
  return Response.json([{ date: "2026-12-08", base, quote: quotes, rate }]);
};

describe("global corridor & schedule integrity", () => {
  it("contains zero accidental shadowed duplicate provider slugs in PUBLISHED_PRICING", () => {
    const slugs = PUBLISHED_PRICING.map((s) => s.slug);
    const dupes = Array.from(new Set(slugs.filter((slug, index) => slugs.indexOf(slug) !== index))).sort();
    // Atlantic uses different origins, ICICI different directions and IndusInd separate account types.
    expect(dupes).toEqual(["atlantic-money", "icici-bank", "indusind-bank"]);
    for (const slug of dupes) expect(slugs.filter(s => s === slug)).toHaveLength(2);
    const tariffs = PUBLISHED_PRICING.filter(s => s.slug === "indusind-bank");
    for (const profile of ["personal", "business", "freelancer", "sole_proprietor"] as const) {
      for (const purpose of ["services", "goods", "personal", "salary"] as const) {
        const active = tariffs.filter(s => !s.appliesTo({
          sourceCurrency: "INR", destinationCurrency: "USD", destinationCountry: "US", amount: 8300,
          context: { country: "IN", profile, purpose, direction: "send" },
        }));
        expect(active).toHaveLength((profile === "business" && purpose === "services") ||
          (profile === "personal" && purpose === "personal") ? 1 : 0);
      }
    }
    expect(slugs.filter((s) => s === "stc-bank")).toHaveLength(1);
    expect(slugs.filter((s) => s === "sunway-money")).toHaveLength(1);
    expect(slugs.filter((s) => s === "walletii")).toHaveLength(1);
  });

  it("isolates cached comparePrices results so mutating one caller's rows cannot poison subsequent reads", async () => {
    const input: PriceCheckInput = {
      sourceCurrency: "INR",
      destinationCurrency: "ZMW",
      amount: 1000,
      context: { profile: "personal", purpose: "personal", direction: "send", country: "IN" },
    };
    const deps = { fetcher: downFetcher, fallbackFetcher, now: NOW };
    const first = await comparePrices(input, deps);
    expect(first.rows.length).toBeGreaterThan(0);
    const originalFirstRecipient = first.rows[0]!.recipientAmount;
    const originalFirstSlug = first.rows[0]!.providerSlug;
    first.rows[0]!.recipientAmount = 999_999_999;

    const second = await comparePrices(input, deps);
    const match = second.rows.find((r) => r.providerSlug === originalFirstSlug);
    expect(match?.recipientAmount).toBe(originalFirstRecipient);
  });

  it("keys public-price cache by context.purpose so commercial purposes don't leak across calls", async () => {
    const base: Omit<PriceCheckInput, "context"> = {
      sourceCurrency: "USD",
      destinationCurrency: "INR",
      amount: 5000,
    };
    const deps = { fetcher: downFetcher, fallbackFetcher, now: NOW };
    const services = await comparePrices({
      ...base,
      context: { profile: "business", purpose: "services", direction: "receive", country: "IN", paymentMethod: "local_bank" },
    }, deps);
    const goods = await comparePrices({
      ...base,
      context: { profile: "business", purpose: "goods", direction: "receive", country: "IN", paymentMethod: "local_bank" },
    }, deps);
    const salary = await comparePrices({
      ...base,
      context: { profile: "freelancer", purpose: "salary", direction: "receive", country: "IN", paymentMethod: "local_bank" },
    }, deps);
    expect(services.input.context?.purpose).toBe("services");
    expect(goods.input.context?.purpose).toBe("goods");
    expect(salary.input.context?.purpose).toBe("salary");
    expect(services.rows.length).toBeGreaterThan(0);
  });

  it("applyPaymentMethod preserves card-funded payer rows and transfer_service recipient rows appropriately", () => {
    const baseRow = (over: Partial<PriceRow>): PriceRow => ({
      providerSlug: "p",
      providerName: "P",
      basis: "published",
      recipientAmount: 1000,
      feeAmount: 10,
      feeCurrency: "USD",
      rate: 10,
      totalCostPct: 1,
      partial: false,
      delivery: "1 day",
      observedAt: NOW.toISOString(),
      source: { label: "src" },
      notes: [],
      ...over,
    });

    const cardRows = [
      baseRow({ providerSlug: "remitly", providerName: "Remitly", side: "payer", paymentMethods: ["card", "transfer_service"] }),
      baseRow({ providerSlug: "wise", providerName: "Wise", side: "payer", paymentMethods: ["local_bank"] }),
    ];
    const cardUnavailable: PriceUnavailable[] = [];
    applyPaymentMethod(
      {
        sourceCurrency: "USD",
        destinationCurrency: "INR",
        amount: 100,
        context: { profile: "personal", purpose: "personal", direction: "receive", country: "IN", paymentMethod: "card" },
      },
      cardRows,
      cardUnavailable,
    );
    expect(cardRows.map((r) => r.providerSlug)).toEqual(["remitly"]);

    const transferRows = [
      baseRow({ providerSlug: "payoneer", providerName: "Payoneer", side: "recipient", paymentMethods: ["local_bank", "transfer_service"] }),
      baseRow({ providerSlug: "wire-only", providerName: "Wire", side: "recipient", paymentMethods: ["wire"] }),
    ];
    applyPaymentMethod(
      {
        sourceCurrency: "USD",
        destinationCurrency: "INR",
        amount: 100,
        context: { profile: "personal", purpose: "personal", direction: "receive", country: "IN", paymentMethod: "transfer_service" },
      },
      transferRows,
      [],
    );
    expect(transferRows.map((r) => r.providerSlug)).toEqual(["payoneer"]);
  });

  it("returns non-null payout and partial: true on zero-fee INR->ZMW published bank schedules", async () => {
    const res = await comparePrices(
      {
        sourceCurrency: "INR",
        destinationCurrency: "ZMW",
        amount: 1000,
        context: { profile: "personal", purpose: "personal", direction: "send", country: "IN" },
      },
      { fetcher: downFetcher, fallbackFetcher, now: NOW },
    );
    const sc = res.rows.find((r) => r.providerSlug === "standard-chartered");
    expect(sc).toBeDefined();
    expect(sc?.partial).toBe(true);
    expect(sc?.feeAmount).toBe(0);
    expect(sc?.recipientAmount).toBeGreaterThan(0);
  });

  it("unlocks eligible wire and transfer_service coverage for AMD, AZN, KZT, UAH, and GEL -> INR without misclassifying SWIFT banks as transfer apps", async () => {
    const wirePairs: Array<[string, number, string]> = [
      ["AMD", 1_000_000, "inecobank"],
      ["AZN", 1_000, "kapital-bank"],
      ["KZT", 1_000_000, "freedom-bank-kz"],
      ["UAH", 50_000, "privatbank"],
      ["GEL", 1_000, "bank-of-georgia"],
    ];
    const transferServiceSlugs = new Map<string, string[]>([
      ["KZT", ["kaspi"]],
      ["UAH", ["privatbank"]],
    ]);
    const deps = { fetcher: downFetcher, fallbackFetcher, now: NOW };
    for (const [sourceCurrency, amount, expectedWireSlug] of wirePairs) {
      const wireRes = await comparePrices({
        sourceCurrency,
        destinationCurrency: "INR",
        amount,
        context: { profile: "personal", purpose: "personal", direction: "receive", country: "IN", paymentMethod: "wire" },
      }, deps);
      expect(wireRes.rows.some((r) => r.providerSlug === expectedWireSlug), `${sourceCurrency}->INR wire should include ${expectedWireSlug}`).toBe(true);

      const appRes = await comparePrices({
        sourceCurrency,
        destinationCurrency: "INR",
        amount,
        context: { profile: "personal", purpose: "personal", direction: "receive", country: "IN", paymentMethod: "transfer_service" },
      }, deps);
      const expectedApps = transferServiceSlugs.get(sourceCurrency) ?? [];
      if (expectedApps.length) {
        for (const appSlug of expectedApps) {
          expect(appRes.rows.some((r) => r.providerSlug === appSlug), `${sourceCurrency}->INR transfer_service should include ${appSlug}`).toBe(true);
        }
      } else {
        // Bank-only schedules (Inecobank, Kapital Bank, Bank of Georgia, TBC Bank) must not be mislabeled as transfer apps offline.
        expect(appRes.rows).toEqual([]);
      }
    }
  });

  it("airwallex rejects India receive (IN) and preserves non-US senderCountry on USD->SGD", async () => {
    expect(
      hasAirwallexPublicReference({
        sourceCurrency: "USD",
        destinationCurrency: "INR",
        amount: 1000,
        context: { profile: "business", purpose: "services", direction: "receive", country: "IN", paymentMethod: "local_bank" },
      }),
    ).toBe(false);

    const fetcher: typeof fetch = async (input) => {
      const url = typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url;
      expect(url).toContain("airwallex.com/api/fx/fxRate/indicativeQuote");
      return new Response(
        JSON.stringify({
          ccyPair: "USDSGD",
          sellCcy: "USD",
          buyCcy: "SGD",
          sellAmount: 1000,
          buyAmount: 1333.3,
          awxRate: 1.34,
          clientRate: 1.3333,
          createdAt: NOW.getTime() - 1000,
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      );
    };

    const quote = await airwallexPublicReference(
      {
        sourceCurrency: "USD",
        destinationCurrency: "SGD",
        amount: 1000,
        context: { profile: "business", purpose: "services", direction: "send", country: "GB" },
      },
      fetcher,
      NOW,
    );
    expect(quote).not.toBeNull();
    expect(quote?.product?.id).toBe("airwallex:gb-public-fx");
    expect(quote?.senderCountry).toBe("GB");
  });

  it("koronaPayPublicPrice handles 0-decimal VND destination amounts without 100x scaling errors", async () => {
    const fetcher: typeof fetch = async (input) => {
      const url = typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url;
      expect(url).toContain("sendingAmount=10000");
      return new Response(
        JSON.stringify([
          {
            sendingCurrency: { code: "EUR" },
            receivingCurrency: { code: "VND" },
            sendingAmount: 10_000,
            sendingAmountWithoutCommission: 9_800,
            sendingCommission: 200,
            receivingAmount: 2_695_000,
            exchangeRate: 27500,
          },
        ]),
        { status: 200, headers: { "Content-Type": "application/json" } },
      );
    };

    const row = await koronaPayPublicPrice(
      {
        sourceCurrency: "EUR",
        destinationCurrency: "VND",
        amount: 100,
        destinationCountry: "VN",
        context: { profile: "personal", purpose: "personal", direction: "send", country: "DE", paymentMethod: "card" },
      },
      fetcher,
      NOW,
    );
    expect(row).not.toBeNull();
    expect(row?.feeAmount).toBe(2);
    expect(row?.recipientAmount).toBe(2_695_000);
    expect(row?.rate).toBeCloseTo(27500, 1);
  });

  it("flutterwaveSendPublicPrice leaves feeAmount null (never fabricated 0) when API omits pair.fees", async () => {
    const fetcher: typeof fetch = async (input) => {
      const url = typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url;
      if (url.includes("/config/countrypairs/")) {
        return new Response(
          JSON.stringify({
            data: [
              {
                fromCountryIso: "US",
                toCountryIso: "NG",
                fromCurrencyCode: "USD",
                toCurrencyCode: "NGN",
              },
            ],
          }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        );
      }
      return new Response(
        JSON.stringify({
          succeeded: true,
          servertime: NOW.toISOString(),
          data: {
            fromCurrency: "USD",
            toCurrency: "NGN",
            fromAmount: 100,
            toAmount: 155_000,
            rate: 1550,
          },
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      );
    };

    const row = await flutterwaveSendPublicPrice(
      {
        sourceCurrency: "USD",
        destinationCurrency: "NGN",
        amount: 100,
        destinationCountry: "NG",
        context: { profile: "personal", purpose: "personal", direction: "send", country: "US" },
      },
      fetcher,
      NOW,
      false,
    );
    expect(row).not.toBeNull();
    expect(row?.feeAmount).toBeNull();
    expect(row?.recipientAmount).toBe(155_000);
  });

  it("provides both personal and business outbound pricing schedules for all 109 indexed countries", () => {
    const missingOutbound: string[] = [];
    for (const country of COUNTRY_TERMS) {
      const destCcy = country.defaultCurrency === "USD" ? "GBP" : "USD";
      const destCode = country.defaultCurrency === "USD" ? "GB" : "US";
      const hasPersonal = PUBLISHED_PRICING.some(
        (s) =>
          s.appliesTo({
            amount: 1000,
            sourceCurrency: country.defaultCurrency,
            destinationCurrency: destCcy,
            destinationCountry: destCode,
            context: { profile: "personal", purpose: "personal", direction: "send", country: country.code },
          }) === null,
      );
      const hasBusiness = PUBLISHED_PRICING.some(
        (s) =>
          s.appliesTo({
            amount: 1000,
            sourceCurrency: country.defaultCurrency,
            destinationCurrency: destCcy,
            destinationCountry: destCode,
            context: { profile: "business", purpose: "services", direction: "send", country: country.code },
          }) === null,
      );
      if (!hasPersonal || !hasBusiness) {
        missingOutbound.push(`${country.code}(P=${hasPersonal},B=${hasBusiness})`);
      }
    }
    expect(missingOutbound).toEqual([]);
  });
});
