import { describe, expect, it } from "vitest";
import { comparePrices, type PriceCheckInput } from "../pricing.js";
import { ofxPublicPrice } from "../public-pricing/us-bank-remittances.js";
import { RELAY_LOCAL, RELAY_SWIFT, VERTO_UK, VERTO_WORLD, relayBankFee, vertoBankFee } from "../public-pricing/business-fees.js";

const now = new Date("2026-12-26T03:00:00Z");
function input(to = "EUR", destination = "DE", method?: "local_bank" | "wire" | "card"): PriceCheckInput {
  return { amount: 726, sourceCurrency: "USD", destinationCountry: destination, destinationCurrency: to,
    context: { country: "US", profile: "business", purpose: "services", direction: "send", paymentMethod: method } };
}
const offline: typeof fetch = async () => new Response(null, { status: 503 });

describe("Mari Business standard fees", () => {
  it.each([
    ["MYR", "MY", "wire", 3], ["PHP", "PH", "wire", 3],
    ["INR", "IN", "local_bank", 3], ["INR", "IN", "wire", 28],
    ["IDR", "ID", "local_bank", 3], ["CAD", "CA", "wire", 7],
  ] as const)("keeps %s %s %s separate from any promotion or FX payout", async (to, country, method, fee) => {
    const q = input(to, country, method);
    const request = { ...q, sourceCurrency: "SGD", context: { ...q.context!, country: "SG" } };
    const result = await comparePrices(request, { fetcher: offline, now });
    expect(result.rows.find(row => row.providerSlug === "maribank")).toMatchObject({
      basis: "published", feeCurrency: "SGD", feeAmount: fee, paymentMethods: [method],
      recipientAmount: null, rate: null, partial: true, costComplete: false,
    });
    const wrong = await comparePrices({ ...request, destinationCountry: "SG" }, { fetcher: offline, now });
    expect(wrong.rows.some(row => row.providerSlug === "maribank")).toBe(false);
  });
});

describe("business account fees", () => {
  it.each([["EUR", "DE"], ["CAD", "CA"], ["GBP", "GB"], ["AUD", "AU"]])("quotes %s on the requested network and links directly to its own tariff", async (currency, country) => {
    for (const method of ["local_bank", "wire"] as const) {
      const result = await comparePrices(input(currency, country, method), { fetcher: offline, now });
      const local = method === "local_bank";
      const row = result.rows.find(r => r.providerSlug === "relay");
      expect(row).toMatchObject({ feeAmount: local ? 5 : 25, feeCurrency: "USD", side: "payer",
        paymentMethods: [method], partial: true, costComplete: false, rate: null, recipientAmount: null, publishedFeeOnly: true,
        source: { url: local ? RELAY_LOCAL : RELAY_SWIFT } });
      expect(row?.feeBreakdown).toContain(local ? "Local Network" : "SWIFT");
    }
  });
  it("keeps UAE business and personal tariffs, VAT and evidence separate from the bank FX board", async () => {
    const business = { ...input("PHP", "PH"), sourceCurrency: "AED", context: { ...input().context!, country: "AE" } };
    const personal = { ...business, context: { ...business.context, profile: "personal" as const, purpose: "personal" as const } };
    const row = async (request: PriceCheckInput) =>
      (await comparePrices(request, { fetcher: offline, now })).rows.find(r => r.providerSlug === "ruya");
    expect(await row(business)).toMatchObject({ feeCurrency: "AED", feeAmount: 42, taxIncluded: true, rate: null,
      recipientAmount: null, publishedFeeOnly: true, source: { url: "https://ruyabank.ae/en/pages/Business-international-remittance" } });
    expect(await row(personal)).toMatchObject({ feeAmount: 10.5, product: { id: "ruya:personal" } });
    expect(await row({ ...personal, destinationCountry: "PK", destinationCurrency: "PKR" })).toMatchObject({ feeAmount: 10.5 });
    expect(await row({ ...business, destinationCountry: "PK", destinationCurrency: "PKR" })).toBeUndefined();
    expect(await row({ ...business, destinationCountry: "DE" })).toBeUndefined();
    expect(await row({ ...personal, amount: 10 })).toBeUndefined();
  });

  it("never offers local fees on SWIFT-only, mismatched or unsupported destinations", () => {
    expect(relayBankFee(input("JPY", "JP"))?.sourceUrl).toBe(RELAY_SWIFT);
    for (const item of [input("JPY","JP","local_bank"),input("INR","IN"),input("PHP","PH"),input("EUR","CA"),
      input("GBP","GB","card"),{ ...input(), sourceCurrency: "GBP" }]) expect(relayBankFee(item)).toBeNull();
  });
  it("separates payment fees from a contracted FX rate and restricts the funding currency", async () => {
    const gb = { ...input("PHP","PH"), sourceCurrency: "GBP", context: { ...input().context!, country: "GB" } };
    const { rows } = await comparePrices(gb, { fetcher: offline, now });
    expect(rows.find(r => r.providerSlug === "verto")).toMatchObject({ source: { url: VERTO_UK }, feeAmount: 0,
      feeCurrency: "GBP", rate: null, recipientAmount: null, partial: true, costComplete: false, publishedFeeOnly: true });
    expect(vertoBankFee(input("EUR", "DE", "wire"))).toMatchObject({ amount: 20, currency: "USD", sourceUrl: VERTO_WORLD });
    expect(vertoBankFee({ ...input(), sourceCurrency: "INR" })).toBeNull();
    expect(vertoBankFee(input("NPR", "NP"))).toBeNull();
    const personal = { ...input(), context: { ...input().context!, profile: "personal" as const, purpose: "personal" as const } };
    expect(vertoBankFee(personal)).toBeNull();
    expect(relayBankFee(personal)).toBeNull();
  });
});

describe("OFX country-specific cost and timing", () => {
  const response = (country?: string, days = 3): typeof fetch => async () =>
    Response.json({ CustomerRate: 2, CustomerAmount: 1452, Fee: 9, DeliveryCountry: country, DeliveryTime: days });
  it("does not transplant a UK payment fee or delivery window to a German account", async () => {
    expect(await ofxPublicPrice(input(), response("UK"), now)).toMatchObject({
      rate: 2, recipientAmount: 1452, delivery: null, paymentMethods: [], feeAmount: null, costComplete: false, partial: true,
    });
    expect((await ofxPublicPrice(input(), response("UK"), now))?.feeBreakdown).toBeUndefined();
  });
  it("keeps delivery windows only when a named destination matches and the duration is valid", async () => {
    expect(await ofxPublicPrice(input(), response("Germany"), now)).toMatchObject({ feeAmount: 9, delivery: "1–3 business days", costComplete: false });
    expect(await ofxPublicPrice(input("GBP", "GB"), response("UK", 1), now)).toMatchObject({ delivery: "1 business day" });
    for (const fetcher of [response(), response("DE", 0), response("DE", 1.25), response("DE", 60)])
      expect((await ofxPublicPrice(input(), fetcher, now))?.delivery).toBeNull();
  });
});

describe("published fees without provider FX", () => {
  const read = async (item: PriceCheckInput, slug: string) =>
    (await comparePrices(item, { fetcher: offline, now })).rows.find(row => row.providerSlug === slug);
  const feeOnly = { recipientAmount: null, rate: null, partial: true, publishedFeeOnly: true, costComplete: false };
  const saudi: PriceCheckInput = { ...input("PKR","PK"), sourceCurrency: "SAR", amount: 200,
    context: { country: "SA", profile: "personal", purpose: "personal", direction: "send" } };

  it("requires a qualifying personal app transfer before showing zero D360 fees", async () => {
    for (const [to, country] of [["PKR", "PK"], ["PHP", "PH"]] as const) {
      const item = { ...saudi, destinationCurrency: to, destinationCountry: country };
      const quote = await read(item, "d360");
      expect(quote).toMatchObject({ ...feeOnly, feeCurrency: "SAR", feeAmount: 0,
        source: { url: "https://d360.com/en/personal/international-transfers" } });
      expect(quote?.feeBreakdown).toContain("SAR 200");
      expect(quote?.feeItems).toBeUndefined();
    }
    const ctx = saudi.context!;
    for (const item of [
      { ...saudi, amount: 199.99 }, { ...saudi, destinationCountry: "PH" },
      { ...saudi, destinationCurrency: "AED", destinationCountry: "AE" },
      { ...saudi, context: { ...ctx, direction: "receive" as const } },
      { ...saudi, context: { ...ctx, profile: "business" as const, purpose: "services" as const } },
      { ...saudi, context: { ...ctx, paymentMethod: "wire" as const } },
    ]) expect(await read(item, "d360")).toBeUndefined();
  });

  it("isolates a Japanese corporate wire from consumer transfers and optional bank charges", async () => {
    const jp: PriceCheckInput = { ...input("USD","US","wire"), sourceCurrency: "JPY", amount: 43_000,
      context: { ...input().context!, country: "JP", paymentMethod: "wire" } };
    for (const [to,country] of [["USD","US"], ["GBP","GB"], ["AED","AE"]] as const) {
      const quote = await read({ ...jp, destinationCurrency: to, destinationCountry: country }, "rakuten-bank");
      expect(quote).toMatchObject({ ...feeOnly, feeAmount: 1_000, feeCurrency: "JPY", paymentMethods: ["wire"] });
      expect(quote?.feeBreakdown).toContain("if the sender covers intermediary charges");
    }
    for (const item of [
      { ...jp, amount: 1_000 }, { ...jp, amount: 30_000_000 }, { ...jp, amount: 33_571.5 },
      { ...jp, destinationCountry: "CA" }, { ...jp, sourceCurrency: "USD", destinationCurrency: "GBP" },
      { ...jp, context: { ...jp.context!, profile: "personal" as const, purpose: "personal" as const } },
      { ...jp, context: { ...jp.context!, paymentMethod: "local_bank" as const } },
    ]) expect(await read(item, "rakuten-bank")).toBeUndefined();
  });

  it.each([["GBP","GB"], ["EUR","DE"]])("keeps the standard %s fee separate from rate protection", async (from, sender) => {
    const item = { ...input("INR", "IN"), sourceCurrency: from, context: { ...input().context!, country: sender } };
    const row = await read(item, "atlantic-money");
    expect(row).toMatchObject({ ...feeOnly, feeAmount: 3, feeCurrency: from,
      source: { url: "https://atlantic.money/" + (sender === "GB" ? "gb" : "eu") + "/en/business" } });
    expect(row?.feeBreakdown).toContain("0.1%");
    expect(await read({ ...item, destinationCountry: "FR" }, "atlantic-money")).toBeUndefined();
    expect(await read({ ...item, amount: 3 }, "atlantic-money")).toBeUndefined();
    expect(await read({ ...item, context: { ...item.context, paymentMethod: "wire" } }, "atlantic-money")).toBeUndefined();
  });
});
