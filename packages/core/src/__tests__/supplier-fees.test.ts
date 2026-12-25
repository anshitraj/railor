import { describe, expect, it } from "vitest";
import { comparePrices, type PriceCheckInput } from "../pricing.js";
import { EASNER_FEES, ENJAZ_PK, STC_WU, VENN_PRICING } from "../public-pricing/business-fees.js";

const now = new Date("2026-12-26T08:00:00Z");
function payment(from: string, to: string, destination: string, amount: number): PriceCheckInput {
  return { sourceCurrency: from, destinationCurrency: to, destinationCountry: destination, amount,
    context: from === "SAR" ? { country: "SA", profile: "personal", purpose: "personal", direction: "send" }
      : { country: from === "CAD" ? "CA" : "US", profile: "business", purpose: "services", direction: "send" } };
}
async function fee(input: PriceCheckInput, slug: string) {
  const fetcher: typeof fetch = async url => {
    const request = new URL(String(url));
    if (request.hostname !== "api.frankfurter.dev") return new Response(null, { status: 503 });
    return Response.json([{ base: request.searchParams.get("base"), quote: request.searchParams.get("quotes"),
      date: "2026-12-26", rate: 2 }]);
  };
  const result = await comparePrices(input, { fetcher, fallbackFetcher: fetcher, now });
  expect(result.reference?.rate).toBe(2);
  const row = result.rows.find(candidate => candidate.providerSlug === slug);
  if (row) {
    expect(row).toMatchObject({ basis: "published", side: "payer", rate: null, recipientAmount: null,
      costComplete: false, partial: true, publishedFeeOnly: true });
    expect(row.rateSource).toBeUndefined();
  }
  return row;
}

describe("account, supplier and app fees without a provider exchange rate", () => {
  it.each([
    ["INR", "IN"], ["PHP", "PH"], ["IDR", "ID"], ["LKR", "LK"], ["GBP", "GB"], ["EUR", "DE"],
    ["NGN", "NG"], ["KES", "KE"], ["ZAR", "ZA"], ["GHS", "GH"], ["MXN", "MX"], ["BRL", "BR"], ["COP", "CO"],
  ])("matches a US business supplier fee on an existing balance for %s", async (to, country) => {
    const row = await fee(payment("USD", to, country, 843.5), "easner");
    expect(row).toMatchObject({ feeCurrency: "USD", feeAmount: 8.44, taxIncluded: false, source: { url: EASNER_FEES },
      product: { id: "easner:ease-supplier" }, paymentMethods: ["transfer_service"] });
    expect(row?.feeBreakdown).toContain("existing USD balance");
  });

  it("never applies an existing balance fee to a fresh deposit or unsupported request", async () => {
    const usd = payment("USD", "INR", "IN", 1200);
    for (const input of [payment("USD", "INR", "PH", 1200), payment("USD", "AED", "AE", 1200),
      ...([{ profile: "personal" }, { country: "CA" }, { direction: "receive" }, { purpose: "salary" },
        { paymentMethod: "card" }, { paymentMethod: "local_bank" }] as const)
        .map(context => ({ ...usd, context: { ...usd.context!, ...context } }))])
      expect(await fee(input, "easner")).toBeUndefined();
  });

  it("keeps Essentials FX separate from the fee for each Canadian payment network", async () => {
    const euro = payment("CAD", "EUR", "DE", 818);
    expect(await fee(euro, "venn")).toMatchObject({ feeCurrency: "CAD", feeAmount: 2, source: { url: VENN_PRICING },
      paymentMethods: ["local_bank"], product: { id: "venn:essentials-local" } });
    expect(await fee({ ...euro, context: { ...euro.context!, paymentMethod: "wire" } }, "venn"))
      .toMatchObject({ feeCurrency: "CAD", feeAmount: 10, paymentMethods: ["wire"] });
    const india = await fee(payment("CAD", "INR", "IN", 818), "venn");
    expect(india).toMatchObject({ feeCurrency: "CAD", feeAmount: 3.68, product: { id: "venn:essentials-fx" } });
    expect(india?.feeBreakdown).toContain("FX charge only");
    expect(await fee(payment("CAD", "INR", "PH", 818), "venn")).toBeUndefined();
    expect(await fee(payment("CAD", "MXN", "MX", 818), "venn")).toBeUndefined();
    expect(await fee({ ...euro, context: { ...euro.context!, paymentMethod: "card" } }, "venn")).toBeUndefined();
  });

  it.each([
    ["PKR", "PK", 374.99, 17.25], ["PKR", "PK", 375, 0], ["PKR", "PK", 604, 0],
    ["PHP", "PH", 604, 17.25], ["JOD", "JO", 604, 23],
  ] as const)("checks STC's destination-specific VAT and waiver for %s at %s, %d", async (to, country, amount, charge) => {
    expect(await fee(payment("SAR", to, country, amount), "stc-bank")).toMatchObject({
      feeAmount: charge, feeCurrency: "SAR", source: { url: STC_WU }, taxIncluded: true,
    });
  });

  it("does not confuse the Albilad app with a branch, Enjaz Easy, STC or a different destination", async () => {
    const pk = payment("SAR", "PKR", "PK", 303);
    expect(await fee(pk, "enjaz")).toMatchObject({ feeAmount: 0, feeCurrency: "SAR",
      product: { id: "enjaz:albilad-instant-pk" }, source: { url: ENJAZ_PK } });
    expect(await fee(payment("SAR", "PHP", "PH", 850), "enjaz")).toBeUndefined();
    for (const slug of ["enjaz", "stc-bank"]) {
      for (const input of [payment("SAR", "PKR", "PH", 850),
        ...([{ profile: "business" }, { country: "AE" }, { paymentMethod: "card" }, { purpose: "services" }] as const)
          .map(c => ({ ...pk, context: { ...pk.context!, ...c } }))])
        expect(await fee(input, slug)).toBeUndefined();
    }
  });
});
