import { describe, expect, it } from "vitest";
import { comparePrices, type PriceCheckInput } from "../pricing.js";
import { MERCURY_WIRE, mercuryWireFee, TELEXOO_MARGIN, telexooMargin, VEEM_WIRE, veemWireFee, IBANI_RATES, ibaniMargin, EASNER_FEES, ENJAZ_PK, STC_WU, VENN_PRICING, WIO_TARIFF, HUBPAY_TIERS, MAYBANK_BIZ, MAYBANK_PERSONAL } from "../public-pricing/business-fees.js";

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
  it("shows Mercury conversion costs on outgoing US business wires with a bank delivery limit", async () => {
    const base = payment("USD", "INR", "IN", 1234.56);
    const quoted = await fee({ ...base, context: { ...base.context!, paymentMethod: "wire" } }, "mercury");
    expect(quoted).toMatchObject({ feeCurrency: "USD", feeAmount: 12.35, source: { url: MERCURY_WIRE },
      delivery: "Up to 5 business days", paymentMethods: ["wire"], publishedFeeKind: "conversion" });
    expect(quoted?.feeBreakdown).toContain("1% currency conversion");
    expect(await fee(payment("USD", "GHS", "GH", 1000), "mercury")).toBeUndefined();
  });

  it("matches only Mercury's outgoing local currencies to the corresponding destination", () => {
    for (const pair of ("AE-AED AR-ARS AU-AUD BM-BMD BR-BRL BW-BWP CA-CAD CH-CHF CL-CLP CN-CNY CZ-CZK DK-DKK " +
      "BG-EUR DE-EUR FR-EUR GB-GBP HK-HKD HU-HUF ID-IDR IL-ILS IN-INR IS-ISK JP-JPY KR-KRW KY-KYD MA-MAD " +
      "MU-MUR MX-MXN MY-MYR NO-NOK NZ-NZD PH-PHP PL-PLN RO-RON SA-SAR SE-SEK SG-SGD TH-THB TR-TRY TW-TWD TZ-TZS ZA-ZAR").split(" ")) {
      const [country, currency] = pair.split("-");
      expect(mercuryWireFee(payment("USD", currency!, country!, 875.44))?.amount, pair).toBe(8.75);
    }
    for (const pair of "CO-COP DO-DOP GH-GHS BD-BDT PK-PKR NP-NPR VN-VND LK-LKR NG-NGN KE-KES IN-GBP US-USD GB-EUR IN-USD".split(" ")) {
      const [country, currency] = pair.split("-");
      expect(mercuryWireFee(payment("USD", currency!, country!, 1500)), pair).toBeNull();
    }
    const base = payment("USD", "EUR", "NL", 500);
    for (const patch of [{ country: "GB" }, { profile: "personal" }, { direction: "receive" },
      { purpose: "personal" }, { paymentMethod: "local_bank" }, { paymentMethod: "card" }] as const) {
      expect(mercuryWireFee({ ...base, context: { ...base.context!, ...patch } })).toBeNull();
    }
    for (const amount of [0, 0.01, -5, 9.873, Infinity, NaN]) expect(mercuryWireFee({ ...base, amount })).toBeNull();
    for (const patch of [{ context: undefined }, { sourceCurrency: "CAD" }, { destinationCountry: undefined }]) {
      expect(mercuryWireFee({ ...base, ...patch })).toBeNull();
    }
  });

  it.each([
    ["IN","INR"], ["PK","PKR"], ["JP","JPY"], ["PH","PHP"], ["VN","VND"],
    ["SG","SGD"], ["AE","AED"], ["DE","EUR"], ["GB","GBP"], ["CA","CAD"],
    ["AU","AUD"], ["MX","MXN"], ["BR","BRL"], ["CO","COP"], ["KE","KES"],
    ["BD","BDT"], ["LK","LKR"], ["NP","NPR"], ["ZA","ZAR"], ["ID","IDR"],
  ])("scopes the Veem wire charge and window to %s bank accounts in %s", async (country, currency) => {
    const base = payment("USD", currency, country, 1_000);
    const quoted = await fee(base, "veem");
    expect(quoted).toMatchObject({ feeCurrency: "USD", feeAmount: 0, source: { url: VEEM_WIRE },
      delivery: "1–6 business days", paymentMethods: ["wire"] });
    expect(quoted?.feeBreakdown).toContain("Veem applies its own FX rate");
    expect(veemWireFee({ ...base, destinationCurrency: "USD" })).toBeNull();
  });

  it("rejects domestic ACH, wallet, unverified currencies, wrong profiles and subminimum amounts", () => {
    const base = payment("USD", "MXN", "MX", 10_000);
    const ctx = base.context!;
    expect(veemWireFee({ ...base, context: { ...ctx, paymentMethod: "wire" } })?.amount).toBe(0);
    expect(veemWireFee({ ...base, amount: 50 })?.amount).toBe(0);
    expect(veemWireFee(payment("USD", "PHP", "PH", 10))?.amount).toBe(0);
    expect(veemWireFee(payment("USD", "PHP", "PH", 9.99))).toBeNull();
    for (const amount of [49.99, NaN, Infinity, 51.001]) expect(veemWireFee({ ...base, amount })).toBeNull();
    for (const [country, currency] of [["GH","GHS"], ["DO","DOP"], ["NG","NGN"], ["IN","GBP"], ["SG","EUR"], ["US","USD"]] as const) {
      expect(veemWireFee(payment("USD", currency, country, 1000))).toBeNull();
    }
    for (const patch of [{ country: "CA" }, { direction: "receive" }, { profile: "personal" },
      { purpose: "personal" }, { paymentMethod: "local_bank" }, { paymentMethod: "transfer_service" }] as const) {
      expect(veemWireFee({ ...base, context: { ...ctx, ...patch } })).toBeNull();
    }
  });

  it.each([[999.99, 10], [1000, 4.20], [49_999.99, 210], [50_000, 195], [100_000, 350], [250_000, 625]])(
    "shows the included Telexoo margin for CHF %s without adding a transfer fee", async (amount, cost) => {
      const base = payment("CHF", "USD", "US", amount);
      const transfer = { ...base, context: { ...base.context!, country: "CH" } };
      const quoted = await fee(transfer, "telexoo");
      expect(quoted).toMatchObject({ feeCurrency: "CHF", feeAmount: cost, source: { url: TELEXOO_MARGIN },
        delivery: null, feeItems: [{ amount: cost, includedInRate: true }] });
      expect(quoted?.feeBreakdown).toContain("shared charges");
    });

  it("excludes private Swiss pricing, unrelated destinations and incompatible methods", () => {
    const ctx = { country: "CH", profile: "personal", purpose: "personal", direction: "send" } as const;
    const base = { ...payment("CHF", "USD", "US", 1000), context: ctx };
    expect(telexooMargin(base)?.amount).toBe(4.2);
    for (const amount of [0, 999.991, 500_000, NaN]) expect(telexooMargin({ ...base, amount })).toBeNull();
    expect(telexooMargin({ ...base, destinationCurrency: "EUR", destinationCountry: "DE" })).toBeNull();
    expect(telexooMargin({ ...base, context: { ...ctx, country: "US" } })).toBeNull();
    expect(telexooMargin({ ...base, context: { ...ctx, paymentMethod: "wire" } })).toBeNull();
  });

  it.each([
    [775.25, 3.10, "0.40"], [1_000, 4, "0.40"], [9_999.99, 40, "0.40"],
    [10_000.01, 35, "0.35"], [50_010, 150.03, "0.30"], [125_000, 250, "0.20"], [320_000, 480, "0.15"],
  ] as const)("shows ibani's included margin on CHF %s without suggesting a net USD credit", async (amount, cost, pct) => {
    const base = payment("CHF", "USD", "US", amount);
    const quoted = await fee({ ...base, context: { ...base.context!, country: "CH" } }, "ibani");
    expect(quoted).toMatchObject({ feeCurrency: "CHF", feeAmount: cost, source: { url: IBANI_RATES }, delivery: null,
      feeItems: [{ amount: cost, includedInRate: true, label: "FX margin (" + pct + "%)" }] });
    expect(quoted?.feeBreakdown).toContain("No separate transfer fee");
  });

  it("requires a supported Swiss sender, destination, amount and bank method for ibani", () => {
    const ctx = { country: "CH", profile: "personal", purpose: "personal", direction: "send" } as const;
    const good = { ...payment("CHF", "GBP", "GB", 2_000), context: ctx };
    expect(ibaniMargin(good)?.amount).toBe(8);
    expect(ibaniMargin({ ...good, destinationCountry: "DE", destinationCurrency: "EUR" })?.amount).toBe(8);
    for (const amount of [0, 0.01, 10_000, 50_000, 100_000, 250_000, 1_000_000, 2_000_000, 300.009, NaN]) {
      expect(ibaniMargin({ ...good, amount })).toBeNull();
    }
    for (const bad of [{ sourceCurrency: "EUR" }, { destinationCountry: "US" }, { destinationCurrency: "USD" },
      { destinationCurrency: "EUR", destinationCountry: "US" }, { destinationCountry: undefined },
      { context: { ...ctx, country: "FR" } }, { context: { ...ctx, direction: "receive" as const } },
      { context: { ...ctx, paymentMethod: "card" as const } }, { context: { ...ctx, purpose: "services" as const } },
      { context: { ...ctx, profile: "business" as const } }]) expect(ibaniMargin({ ...good, ...bad })).toBeNull();
  });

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

describe("published international bank and business account charges", () => {
  const request = (from: "MYR" | "AED", to: string, country: string, amount = 618): PriceCheckInput => ({
    ...payment(from, to, country, amount),
    context: { country: from === "MYR" ? "MY" : "AE", profile: "business", direction: "send", purpose: "services" },
  });
  const retail = (input: PriceCheckInput): PriceCheckInput => ({
    ...input, context: { ...input.context!, profile: "personal", purpose: "personal" },
  });

  it("taxes the Maybank online service once and keeps foreign agent charges separate", async () => {
    const wire = request("MYR", "AED", "AE", 3430);
    const row = await fee(wire, "maybank");
    expect(row).toMatchObject({ feeAmount: 10.8, feeCurrency: "MYR", source: { url: MAYBANK_BIZ },
      product: { id: "maybank:ftt-business" }, paymentMethods: ["wire"], taxIncluded: true });
    expect(row?.feeBreakdown).toContain("8% SST");
    expect(row?.feeBreakdown).toContain("AED 35");
    expect(await fee(retail(wire), "maybank")).toMatchObject({ source: { url: MAYBANK_PERSONAL }, feeAmount: 10.8 });
    expect((await fee(request("MYR", "EUR", "DE"), "maybank"))?.feeBreakdown).not.toContain("AED 35");
    expect(await fee(request("MYR", "AED", "AE", 11.79), "maybank")).toBeUndefined();
    expect(await fee(request("MYR", "AED", "AE", 150_001), "maybank")).toBeUndefined();
    expect(await fee(retail(request("MYR", "AED", "AE", 50_000)), "maybank")).toBeUndefined();
    expect((await fee(retail(request("MYR", "AED", "AE", 49_999)), "maybank"))?.feeAmount).toBe(10.8);
    expect((await fee(request("MYR", "AED", "AE", 150_000), "maybank"))?.feeAmount).toBe(10.8);
    for (const profile of ["freelancer", "sole_proprietor"] as const)
      expect(await fee({ ...wire, context: { ...wire.context!, profile } }, "maybank")).toBeUndefined();
  });

  it.each([["INR","IN",56.5], ["SAR","SA",79.5], ["GBP","GB",115.5], ["EUR","DE",115.5],
    ["USD","US",115.5], ["CNY","CN",115.5]] as const)("adds the AED-account charge for a sender-paid %s wire", async (to, country, amount) => {
    const row = await fee(request("AED", to, country), "wio");
    expect(row).toMatchObject({ feeAmount: amount, feeCurrency: "AED", source: { url: WIO_TARIFF }, taxIncluded: true,
      product: { id: "wio:essential-swift-our" }, paymentMethods: ["wire"] });
    expect(row?.feeBreakdown).toContain("correspondent fee");
  });

  it.each([["PHP","PH"], ["INR","IN"], ["PKR","PK"]] as const)("reports the Hubpay Scale sender-paid plan for %s without inventing a payout", async (to, country) => {
    const row = await fee(request("AED", to, country), "hubpay");
    expect(row).toMatchObject({ feeAmount: 68.25, feeCurrency: "AED", paymentMethods: ["transfer_service"],
      taxIncluded: true, product: { id: "hubpay:scale-sender" }, source: { url: HUBPAY_TIERS } });
    expect(row?.feeBreakdown).toContain("5% VAT");
  });

  it("never mixes up the bank, sender, destination, subscription, payment network or recipient profile", async () => {
    const valid = request("AED", "INR", "IN");
    for (const slug of ["hubpay", "wio", "maybank"]) {
      const req = slug === "maybank" ? request("MYR", "INR", "IN") : valid;
      for (const bad of [{ country: "AU" }, { paymentMethod: "card" }, { paymentMethod: "local_bank" },
        { direction: "receive" }, { purpose: "salary" }] as const) {
        expect(await fee({ ...req, context: { ...req.context!, ...bad } }, slug)).toBeUndefined();
      }
      expect(await fee({ ...req, destinationCountry: "DE" }, slug)).toBeUndefined();
      expect(await fee({ ...req, amount: 10 }, slug)).toBeUndefined();
      if (slug !== "maybank") expect(await fee(retail(req), slug)).toBeUndefined();
    }
    expect(await fee(request("AED", "PHP", "PH"), "wio")).toBeUndefined();
    expect(await fee(request("AED", "PKR", "PK"), "wio")).toBeUndefined();
  });
});

describe("Japanese bank deposits", () => {
  const transfer = (to: string, country: string, amount = 50_000): PriceCheckInput => ({
    sourceCurrency: "JPY", destinationCurrency: to, destinationCountry: country, amount,
    context: { country: "JP", direction: "send", purpose: "services", profile: "business", paymentMethod: "local_bank" },
  });

  it.each([["USD", "US"], ["GBP", "GB"], ["AED", "AE"], ["EUR", "DE"], ["SGD", "SG"], ["NGN", "NG"]])(
    "uses the %s account credit column for both profiles and never ranks an inferred conversion", async (to, country) => {
      const input = transfer(to, country);
      for (const changes of [{ profile: "personal", purpose: "personal" }, {}] as const) {
        const row = await fee({ ...input, context: { ...input.context!, ...changes } }, "sbi-remit");
        expect(row).toMatchObject({ feeAmount: 1500, feeCurrency: "JPY",
          source: { url: "https://www.remit.co.jp/en/kaigaisoukin/exchangeratecommission/commission/" },
          product: { id: "sbi-remit:jp-" + country.toLowerCase() + "-bank" } });
        expect(row?.feeBreakdown).toContain("bank account");
        expect(row?.feeBreakdown?.includes("excludes Scotland")).toBe(to === "GBP");
      }
    });

  it("handles funding, shared charges and the actual principal on both sides of a step", async () => {
    for (const [to, country] of [["CAD", "CA"], ["CHF", "CH"]] as const) {
      const row = await fee(transfer(to, country), "sbi-remit");
      expect(row?.feeAmount).toBe(4000);
      expect(row?.feeBreakdown).toContain("Shared charges");
    }
    for (const [to, country, amount, expected] of [["INR", "IN", 30500, 500], ["INR", "IN", 31001, 1000],
      ["NPR", "NP", 151501, 1500], ["PHP", "PH", 10480, 480], ["PHP", "PH", 10721, 720],
      ["PHP", "PH", 51000, 1000], ["IDR", "ID", 50880, 880], ["VND", "VN", 50460, 460],
      ["BDT", "BD", 42000, 1000], ["THB", "TH", 501480, 1480], ["THB", "TH", 501981, 1980]] as const)
      expect((await fee(transfer(to, country, amount), "sbi-remit"))?.feeAmount).toBe(expected);
    for (const q of [transfer("THB", "TH", 501481), transfer("INR", "IN", 30600), transfer("PHP", "PH", 10500), transfer("USD", "US", 1500),
      transfer("USD", "US", 1500.5), transfer("USD", "US", 1_000_001), transfer("USD", "PH"), transfer("GBP", "DE")])
      expect(await fee(q, "sbi-remit")).toBeUndefined();
    const request = transfer("USD", "US");
    for (const patch of [{ country: "US" }, { direction: "receive" }, { paymentMethod: "card" }, { purpose: "salary" },
      { profile: "personal" }, { profile: "freelancer" }] as const)
      expect(await fee({ ...request, context: { ...request.context!, ...patch } }, "sbi-remit")).toBeUndefined();
  });
});
