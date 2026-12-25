import { describe, expect, it, vi } from "vitest";
import { comparePrices, type PriceCheckInput } from "../pricing.js";
import { businessSendEvidence, REMITBEE_BUSINESS, TRANSFERGO_BUSINESS } from "../public-pricing/business-send.js";
import { isActionableCompleteQuote } from "../public-pricing/live-completeness.js";
import { atlanticMoneyPublicPrice, transferGoPublicPrice } from "../public-pricing/retail-calculators.js";
import { remitlyBusinessPrice } from "../public-pricing/us-bank-remittances.js";

const now = new Date("2026-10-13T09:00:00.000Z");
const stamp = now.toISOString();
const offline: typeof fetch = async () => new Response(null, { status: 503 });
const applies = { partial: false, costComplete: true, profileAssessment: { status: "unconfirmed", priceApplicable: true } };
const held = { partial: true, profileAssessment: { status: "unconfirmed", priceApplicable: false } };

function send(from: string, country: string, to: string, destinationCountry: string, amount = 1000): PriceCheckInput {
  return { sourceCurrency: from, destinationCurrency: to, destinationCountry, amount,
    context: { country, profile: "business", purpose: "services", direction: "send" } };
}

/** Synthetic Wise quote. The rate only has to agree with the payout. */
function wise(input: PriceCheckInput, rate: number, option = {}): typeof fetch {
  const terms = { sourceCurrency: input.sourceCurrency, targetCurrency: input.destinationCurrency, sourceAmount: input.amount };
  return async url => String(url).endsWith("/v3/quotes") ? Response.json({ ...terms, rate, paymentOptions: [{
    ...terms, targetAmount: (input.amount - 5) * rate, payIn: "BANK_TRANSFER", payOut: "BANK_TRANSFER",
    allowedProfileTypes: ["PERSONAL", "BUSINESS"], disabled: false, fee: { total: 5 }, ...option,
  }] }) : offline(url);
}
const priced = async (input: PriceCheckInput, slug: string, fetcher: typeof fetch, at = now) =>
  (await comparePrices(input, { fetcher, now: at })).rows.find(row => row.providerSlug === slug && row.basis !== "market_estimate");

describe("CurrencyFair published transfer-out fee", () => {
  it("never invents a source deduction or net payout from a reference rate", async () => {
    for (const [from,country,to,destination] of [["USD","US","EUR","DE"],["AUD","AU","GBP","GB"],["EUR","DE","PHP","PH"]] as const) {
      const input = send(from, country, to, destination);
      const row = await priced(input, "currencyfair", wise(input, 1.2), new Date("2026-12-26"));
      expect(row).toMatchObject({ basis:"published", feeAmount:3, feeCurrency:"EUR", recipientAmount:null,
        delivery:null, partial:true, rate:null, costComplete:false });
      expect(row?.rateSource).toBeUndefined();
      expect(row?.shortfall).toBeNull();
    }
  });
  it("omits unsupported deposit currencies", async () => {
    const input = send("JPY","JP","EUR","DE");
    expect(await priced(input,"currencyfair",offline)).toBeUndefined();
  });
});

describe("Wise business sends", () => {
  it.each([
    ["GBP", "GB", "NZD", "NZ", 2.1], ["USD", "US", "PHP", "PH", 58], ["GBP", "GB", "NGN", "NG", 1850], ["CAD", "CA", "EUR", "DE", 0.62],
    ["JPY", "JP", "AED", "AE", 0.024], ["USD", "US", "BRL", "BR", 5.4], ["USD", "US", "KES", "KE", 129],
    ["USD", "US", "LKR", "LK", 250],
  ] as const)("counts a %s (%s) to %s (%s) price that Wise offers to businesses", async (from, country, to, destination, rate) => {
    const input = send(from, country, to, destination);
    const row = await priced(input, "wise", wise(input, rate));
    expect(row).toMatchObject({ ...applies, requestedProfile: "business", feeAmount: 5 });
    expect(row!.profileAssessment!.sources.at(-1)?.url).toMatch(/^https:\/\/wise\.com\/help\/articles\/\w+\/guide-to-/);
    expect(row!.profileAssessment!.reasons[0]).toContain("business senders");
    expect(isActionableCompleteQuote(row!)).toBe(true);
  });

  it.each([
    { allowedProfileTypes: ["PERSONAL"] }, { allowedProfileTypes: undefined }, { disabled: true }, { payIn: "BALANCE" },
    { payIn: "DEBIT" }, { fee: {} }, { fee: { total: 5, discount: 1 } }, { targetAmount: 50_000 },
  ])("keeps a personal, disabled, discounted or incomplete option out %j", async option => {
    const input = send("USD", "US", "PHP", "PH");
    const row = await priced(input, "wise", wise(input, 58, option));
    if (row) expect(row).toMatchObject(held);
  });

  it("needs the quote itself to name the bank when a local bank payment is asked for", async () => {
    const input = send("USD", "US", "PHP", "PH");
    const byBank = { ...input, context: { ...input.context!, paymentMethod: "local_bank" as const } };
    expect(await priced(byBank, "wise", wise(byBank, 58))).toMatchObject(applies);
    const byCard = await priced(byBank, "wise", wise(byBank, 58, { payIn: "DEBIT" }));
    expect(byCard?.profileAssessment?.priceApplicable).not.toBe(true);
  });

  it("does not carry a business price to a sender or recipient in another country", async () => {
    for (const input of [send("USD", "SG", "PHP", "PH"), send("USD", "US", "PHP", "US")]) {
      expect(await priced(input, "wise", wise(input, 58))).toMatchObject(held);
    }
  });

  it("counts a salary, because Wise says businesses pay employees with these transfers", async () => {
    const input = send("USD", "US", "PHP", "PH");
    const salary = { ...input, context: { ...input.context!, purpose: "salary" as const } };
    const row = await priced(salary, "wise", wise(salary, 58));
    expect(row).toMatchObject(applies);
    expect(row!.profileAssessment!.sources.map(source => source.url)).toContain("https://wise.com/gb/business/payroll");
    expect(isActionableCompleteQuote(row!)).toBe(true);
    const services = await priced(input, "wise", wise(input, 58));
    expect(services!.profileAssessment!.sources.map(source => source.url)).not.toContain("https://wise.com/gb/business/payroll");
    // The country rules still hold: no business payments to PKR, and only from the company's own country.
    const pakistan = { ...salary, destinationCurrency: "PKR", destinationCountry: "PK" };
    expect((await priced(pakistan, "wise", wise(pakistan, 280)))!.profileAssessment!.status).toBe("not_supported");
    const elsewhere = { ...salary, context: { ...salary.context, country: "SG" } };
    expect(await priced(elsewhere, "wise", wise(elsewhere, 58))).toMatchObject(held);
  });

  it("applies to service and salary payments only and leaves personal sends to their own rule", async () => {
    const input = send("USD", "US", "PHP", "PH");
    const goods = { ...input, context: { ...input.context!, purpose: "goods" as const } };
    expect(await priced(goods, "wise", wise(goods, 58))).toMatchObject(held);
    const personal = { ...input, context: { ...input.context!, profile: "personal" as const, purpose: "personal" as const } };
    // USD to PHP now has reviewed personal terms. It must still reject a business-only option.
    expect(await priced(personal, "wise", wise(personal, 58, { allowedProfileTypes: ["BUSINESS"] }))).toBeUndefined();
    expect(await priced(personal, "wise", wise(personal, 58))).toMatchObject({ ...applies, requestedProfile: "personal" });
  });

  it("reports PKR as unavailable, because Wise says it can't carry business payments there", async () => {
    const input = send("USD", "US", "PKR", "PK");
    const row = await priced(input, "wise", wise(input, 280));
    expect(row).toMatchObject({ partial: true, profileAssessment: { status: "not_supported", priceApplicable: false } });
    expect(row!.profileAssessment!.sources[0]?.url).toContain("what-currencies-can-i-send");
    expect(isActionableCompleteQuote(row!)).toBe(false);
  });

  it("leaves COP unconfirmed while Wise's pages disagree", async () => {
    const input = send("USD", "US", "COP", "CO");
    expect(await priced(input, "wise", wise(input, 3800))).toMatchObject(held);
  });

  it.each([
    ["KES", "KE", 129, 7_000, 10_000], ["BRL", "BR", 5.4, 3_000, 3_001], ["INR", "IN", 90, 16_000, 20_000],
    ["LKR", "LK", 300, 16_605, 16_606],
  ] as const)("stops at the published %s ceiling for one business transfer", async (to, country, rate, allowed, over) => {
    const within = send("USD", "US", to, country, allowed), above = send("USD", "US", to, country, over);
    expect(await priced(within, "wise", wise(within, rate))).toMatchObject(applies);
    expect(await priced(above, "wise", wise(above, rate))).toMatchObject(held);
  });
});

describe("Personal bank funding and payout guides", () => {
  function person(from: string, country: string, to: string, destination: string, amount: number): PriceCheckInput {
    return { ...send(from, country, to, destination, amount),
      context: { country, profile: "personal", direction: "send", purpose: "personal", paymentMethod: "local_bank" } };
  }
  it.each([
    ["JPY", "JP", "GBP", "GB", 50000, .01], ["JPY", "JP", "USD", "US", 50000, .01],
    ["JPY", "JP", "AED", "AE", 50000, .02], ["CHF", "CH", "USD", "US", 1000, 1.15],
    ["SGD", "SG", "MYR", "MY", 1000, 3], ["MYR", "MY", "AED", "AE", 5000, .8],
    ["AED", "AE", "INR", "IN", 5000, 20], ["AED", "AE", "PKR", "PK", 5000, 70],
    ["AED", "AE", "PHP", "PH", 5000, 17], ["GBP", "GB", "PKR", "PK", 1000, 300],
    ["USD", "US", "LKR", "LK", 1000, 250], ["USD", "US", "PKR", "PK", 1000, 260],
  ] as const)("links %s from %s to %s in %s to both country guides", async (from, country, to, destination, amount, rate) => {
    const input = person(from, country, to, destination, amount);
    const row = await priced(input, "wise", wise(input, rate));
    expect(row).toMatchObject(applies);
    expect(row!.profileAssessment!.sources.map(s => s.url)).toEqual(expect.arrayContaining([
      expect.stringContaining("/guide-to-" + from.toLowerCase() + "-transfers"),
      expect.stringContaining("/guide-to-" + to.toLowerCase() + "-transfers"),
    ]));
    expect(row!.profileAssessment!.verification.join(" ")).not.toHaveLength(0);
    expect(row!.profileAssessment!.reviewedAt).toBe("2026-12-25");
    expect(isActionableCompleteQuote(row!)).toBe(true);
  });

  it("needs matching UAE bank funding, country, profile and payout, even when a rate exists", async () => {
    const input = person("AED", "AE", "PHP", "PH", 5000);
    for (const terms of [{ disabled: true }, { payIn: "BALANCE" }, { allowedProfileTypes: undefined },
        { payOut: "SWIFT" }, { fee: { total: 5, discount: 1 } }]) {
      const row = await priced(input, "wise", wise(input, 17, terms));
      expect(row?.profileAssessment?.priceApplicable).not.toBe(true);
    }
    for (const other of [{ ...input, destinationCountry: "US" }, { ...input, destinationCountry: undefined },
      person("AED", "JP", "PHP", "PH", 5000), person("AED", "AE", "USD", "US", 5000)]) {
      expect((await priced(other, "wise", wise(input, 17)))?.profileAssessment?.priceApplicable).not.toBe(true);
    }
  });

  it.each([
    ["MYR", "MY", "AED", "AE", 5001, 1], ["SGD", "SG", "MYR", "MY", 5000, 3],
    ["CHF", "CH", "USD", "US", 900005, 1.5], ["USD", "US", "LKR", "LK", 16606, 300],
    ["AED", "AE", "PKR", "PK", 500006, 70], ["JPY", "JP", "AED", "AE", 150000001, .02],
  ] as const)("holds back %s from %s to %s when a local limit is exceeded", async (from, country, to, destination, amount, rate) => {
    const input = person(from, country, to, destination, amount);
    expect((await priced(input, "wise", wise(input, rate)))?.profileAssessment?.priceApplicable).not.toBe(true);
  });

  it("respects Wise's route restrictions when a matching bank calculator still returns a price", async () => {
    for (const input of [person("USD", "US", "GHS", "GH", 1000), send("GBP", "GB", "GHS", "GH"),
      send("AED", "AE", "PHP", "PH"), send("MYR", "MY", "AED", "AE")]) {
      const row = await priced(input, "wise", wise(input, 10));
      expect(row).toMatchObject({ partial: true, profileAssessment: { status: "not_supported", priceApplicable: false } });
      expect(row!.profileAssessment!.sources[0]?.url).toContain("wise.com/help/articles/");
    }
  });
});

describe("Remitly business sends", () => {
  const page = (slug: string) => `https://www.remitly.com/us/en/business/send-money-to-${slug}`;
  /** Synthetic calculator reply. Remitly adds its fee on top of the amount sent. */
  const estimate = (iso3: string, currency: string, amount: number, rate: number, changes: Record<string, unknown> = {}, fee = 0) => ({
    conduit: { source_country: "USA", target_country: iso3, source_currency: { alpha3: "USD" }, target_currency: { alpha3: currency } },
    pay_in_method: "BANK", pay_out_method: "BANK_DEPOSIT", send_amount: amount.toFixed(2), receive_amount: (amount * rate).toFixed(2),
    total_charge_amount: (amount + fee).toFixed(2), exchange_rate: { base_rate: String(rate), promotional_exchange_rate: null, capped_promotional_exchange_rate_amount: null },
    fee: { total_fee_amount: fee.toFixed(2) }, discount: { fee_discount_amount: null, send_discount_amount: "0.00" }, tax_details: null, ...changes,
  });
  const api = (reply: object) => vi.fn<typeof fetch>(async url => String(url).includes("api.remitly.com") ? Response.json({ estimate: reply }) : offline(url));
  const asked = (fetcher: ReturnType<typeof api>) => fetcher.mock.calls.map(([url]) => String(url)).filter(url => url.includes("api.remitly.com"));
  const manila = send("USD", "US", "PHP", "PH");

  it("asks for the everyday business price and counts it from a bank account to a bank account", async () => {
    const fetcher = api(estimate("PHL", "PHP", 1000, 62));
    const row = await priced(manila, "remitly", fetcher);
    expect(row).toMatchObject({ ...applies, providerName: "Remitly Business", feeAmount: 0, rate: 62, recipientAmount: 62_000, senderCountry: "US",
      requestedProfile: "business", optionScope: { from: "USD", to: "PHP", amount: 1000, profile: "business" }, source: { url: page("philippines") } });
    expect(isActionableCompleteQuote(row!)).toBe(true);
    expect(row!.profileAssessment!.sources.at(-1)?.url).toBe(page("philippines"));
    expect(row!.profileAssessment!.verification[0]).toContain("USD 300,000");
    expect(asked(fetcher)).toHaveLength(1);
    const query = new URL(asked(fetcher)[0]!).searchParams;
    expect([query.get("customer_segment"), query.get("strict_promo"), query.get("conduit")]).toEqual(["BUSINESS", "true", "USA:USD-PHL:PHP"]);
    const byBank = { ...manila, context: { ...manila.context!, paymentMethod: "local_bank" as const } };
    expect(await priced(byBank, "remitly", api(estimate("PHL", "PHP", 1000, 62)))).toMatchObject(applies);
  });

  it("takes the fee out of the same budget", async () => {
    expect(await priced(manila, "remitly", api(estimate("PHL", "PHP", 1000, 62, {}, 4)))).toMatchObject({ ...applies, feeAmount: 4, recipientAmount: 61_752 });
  });

  it.each([
    ["INR", "IN", "IND", 92.5, "india"], ["PKR", "PK", "PAK", 274, "pakistan"], ["COP", "CO", "COL", 3450, "colombia"],
  ] as const)("counts %s without a named payout, because the page has one price for all of them", async (currency, country, iso3, rate, slug) => {
    const row = await priced(send("USD", "US", currency, country), "remitly", api(estimate(iso3, currency, 1000, rate, { pay_out_method: "" })));
    expect(row).toMatchObject({ ...applies, source: { url: page(slug) } });
    expect(row!.notes?.join(" ")).toContain("one price for every payout method");
  });

  it("needs a named bank deposit where the page charges by payout method", async () => {
    expect(await priced(manila, "remitly", api(estimate("PHL", "PHP", 1000, 62, { pay_out_method: "" })))).toMatchObject(held);
  });

  it.each([
    { exchange_rate: { base_rate: "62", promotional_exchange_rate: "63.5", capped_promotional_exchange_rate_amount: "1000.00" } },
    { exchange_rate: { base_rate: null } }, { discount: { fee_discount_amount: "2.00" } }, { discount: { send_discount_amount: "50.00" } },
    { tax_details: [{ amount: "10.00", type: "TAX" }] }, { pay_in_method: "DEBIT" }, { pay_out_method: "CASH_PICKUP" }, { pay_out_method: "MOBILE_MONEY" },
    { send_amount: "999.00" }, { total_charge_amount: "1005.00" }, { receive_amount: "63500.00" },
    { conduit: { source_country: "USA", target_country: "MEX", source_currency: { alpha3: "USD" }, target_currency: { alpha3: "MXN" } } },
  ])("leaves out an offer, another payment method or a price that doesn't add up %j", async changes => {
    expect(await priced(manila, "remitly", api(estimate("PHL", "PHP", 1000, 62, changes)))).toBeUndefined();
  });

  it("counts a salary, says payroll is separate, and leaves goods unconfirmed", async () => {
    const paid = (purpose: "salary" | "goods") => priced({ ...manila, context: { ...manila.context!, purpose } }, "remitly", api(estimate("PHL", "PHP", 1000, 62)));
    const salary = await paid("salary");
    expect(salary).toMatchObject(applies);
    expect(salary!.profileAssessment!.sources.map(source => source.url).join(" ")).toContain("how-to-make-international-business-payments");
    expect(salary!.profileAssessment!.verification[0]).toContain("run payroll and tax separately");
    expect(await paid("goods")).toMatchObject(held);
  });

  it("stops at the published maximum for one transfer", async () => {
    expect(await priced({ ...manila, amount: 300_000 }, "remitly", api(estimate("PHL", "PHP", 300_000, 62)))).toMatchObject(applies);
    expect(await priced({ ...manila, amount: 300_001 }, "remitly", api(estimate("PHL", "PHP", 300_001, 62)))).toMatchObject(held);
  });

  it("asks only for a US business paying a country with a business page", async () => {
    const fetcher = api(estimate("PHL", "PHP", 1000, 62));
    for (const input of [send("USD", "SG", "PHP", "PH"), send("GBP", "GB", "PHP", "PH"), send("USD", "US", "VND", "VN"), send("USD", "US", "USD", "DO"),
      { ...manila, context: { ...manila.context!, paymentMethod: "card" as const } }, { ...manila, context: { ...manila.context!, profile: "freelancer" as const } }]) {
      expect(await remitlyBusinessPrice(input, fetcher, now)).toBeNull();
    }
    expect(fetcher).not.toHaveBeenCalled();
  });

  it("keeps an answered price until it expires when Remitly is too busy to repeat it", async () => {
    vi.useFakeTimers({ toFake: ["Date"], now: new Date("2019-01-01T00:00:00Z") });
    try {
      const input = { ...manila, amount: 1234 };
      const busy = vi.fn<typeof fetch>(async url => String(url).includes("api.remitly.com") ? new Response(null, { status: 429 }) : offline(url));
      const later = (minutes: number) => new Date(now.getTime() + minutes * 60_000);
      const salary = { ...input, context: { ...input.context!, purpose: "salary" as const } };
      expect(await priced(salary, "remitly", api(estimate("PHL", "PHP", 1234, 62)))).toMatchObject(applies);
      const again = await priced(input, "remitly", busy, later(14));
      expect(again).toMatchObject({ ...applies, observedAt: stamp, recipientAmount: 76_508 });
      // A supplier check never inherits the salary wording from the earlier one.
      expect(again!.profileAssessment!.verification[0]).not.toContain("payroll");
      expect(await priced(input, "remitly", busy, later(16))).toBeUndefined();
      expect(await priced({ ...input, amount: 1235 }, "remitly", busy, later(1))).toBeUndefined();
      expect(busy.mock.calls.filter(([url]) => String(url).includes("api.remitly.com"))).toHaveLength(1);
    } finally {
      vi.useRealTimers();
    }
  });

  it("waits a minute after Remitly says it was asked too often", async () => {
    // A past clock keeps the pause from reaching the other tests.
    vi.useFakeTimers({ toFake: ["Date"], now: new Date("2020-01-01T00:00:00Z") });
    try {
      const busy = vi.fn<typeof fetch>(async () => new Response(null, { status: 429 }));
      const input = { ...manila, amount: 1500 };
      expect(await remitlyBusinessPrice(input, busy, now)).toBeNull();
      const ready = api(estimate("PHL", "PHP", 1500, 62));
      expect(await remitlyBusinessPrice(input, ready, now)).toBeNull();
      expect(ready).not.toHaveBeenCalled();
      vi.setSystemTime(new Date("2020-01-01T00:01:01Z"));
      expect(await remitlyBusinessPrice(input, ready, now)).toMatchObject({ rate: 62 });
    } finally {
      vi.useRealTimers();
    }
  });
});

describe("TransferGo business sends", () => {
  const input = send("EUR", "DE", "PLN", "PL");
  const token = (route: object) => ["h", Buffer.from(JSON.stringify({ transferRoute: route })).toString("base64url"), "s"].join(".");
  const option = {
    code: "bank-iban", corridor: { fromCountry: "DE", toCountry: "PL" }, payIn: { code: "bank" },
    payOut: { code: "iban", supportedTypes: ["myself", "personal", "business"] }, availability: { isAvailable: true },
    promotion: { isApplied: false, isFxDiscountApplied: false }, swiftOurFee: { selected: false },
    rate: { value: "4.4", fromCurrency: "EUR", toCurrency: "PLN" }, fee: { value: "0.00", valueBeforeDiscount: "0.00", currency: "EUR" },
    sendingAmount: { value: "1000.00" }, receivingAmount: { value: "4400.00" }, bookingToken: token({ senderType: "business" }),
  };
  const api = (changes = {}) => vi.fn<typeof fetch>(async url => String(url).includes("transfergo.com")
    ? Response.json({ options: [{ ...option, ...changes }] }) : offline(url));

  it("requests the business price and counts it when the quote names a business sender", async () => {
    const fetcher = api();
    expect(await priced(input, "transfergo", fetcher)).toMatchObject({ ...applies, feeAmount: 0, recipientAmount: 4400,
      requestedProfile: "business", optionScope: { from: "EUR", to: "PLN", amount: 1000, profile: "business" }, source: { url: TRANSFERGO_BUSINESS } });
    const asked = fetcher.mock.calls.map(([url]) => String(url)).find(url => url.includes("transfergo.com"))!;
    expect(new URL(asked).searchParams.get("business")).toBe("1");
  });

  it.each([{ profile: "personal", purpose: "personal" }, { profile: "sole_proprietor", purpose: "services" }] as const)("keeps the $profile request and its evidence unchanged", async who => {
    const fetcher = api();
    const row = await transferGoPublicPrice({ ...input, context: { ...input.context!, ...who } }, fetcher, now);
    expect(new URL(String(fetcher.mock.calls[0]![0])).searchParams.has("business")).toBe(false);
    expect(row?.requestedProfile).toBeUndefined();
    expect(row?.optionScope).toBeUndefined();
    expect(row?.source.url).toBe("https://www.transfergo.com/en/pricing");
  });

  it("never serves a cached personal quote to a business, or the reverse", async () => {
    const reply = api();
    vi.stubGlobal("fetch", reply);
    try {
      const personal = { ...input, context: { ...input.context!, profile: "personal" as const, purpose: "personal" as const } };
      const read = async (request: PriceCheckInput) => (await comparePrices(request, { now })).rows.find(row => row.providerSlug === "transfergo");
      expect((await read(personal))?.requestedProfile).toBeUndefined();
      expect(await read(input)).toMatchObject({ ...applies, requestedProfile: "business" });
      expect((await read(personal))?.requestedProfile).toBeUndefined();
      expect(reply.mock.calls.filter(([url]) => String(url).includes("transfergo.com"))).toHaveLength(2);
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it.each([
    { bookingToken: token({ senderType: "personal" }) }, { bookingToken: undefined }, { bookingToken: "not-a-token" },
    { payOut: { code: "iban", supportedTypes: ["myself", "personal"] } }, { payOut: { code: "iban" } },
    { promotion: { isApplied: true } }, { promotion: { isApplied: false, isFxDiscountApplied: true } }, { promotion: undefined },
    { fee: { value: "0.00", valueBeforeDiscount: "2.00", currency: "EUR" } },
    { swiftOurFee: { selected: true } }, { corridor: undefined }, { rate: { value: "4.4" } },
    { code: "bank-vgsCard", payOut: { code: "vgsCard", supportedTypes: ["business"] } },
    { code: "card-iban", payIn: { code: "card" } },
  ])("keeps a quote without business terms out %j", async changes => {
    expect(await priced(input, "transfergo", api(changes))).toMatchObject(held);
  });

  it("recognises the local bank payouts of Pakistan and Nigeria only in those countries", async () => {
    const read = (country: string, currency: string, code: string) => transferGoPublicPrice(send("GBP", "GB", currency, country), async () =>
      Response.json({ options: [{ ...option, code: `bank-${code}`, corridor: { fromCountry: "GB", toCountry: country },
        payOut: { code, supportedTypes: ["business"] }, rate: { value: "4.4", fromCurrency: "GBP", toCurrency: currency },
        fee: { value: "0.00", currency: "GBP" } }] }), now);
    expect(await read("PK", "PKR", "pkAccount")).toMatchObject({ observedMethods: { payOut: "Bank deposit" }, optionScope: { profile: "business" } });
    expect(await read("NG", "NGN", "ngLocalAccountNgn")).toMatchObject({ observedMethods: { payOut: "Bank deposit" } });
    const other = await read("PL", "PLN", "pkAccount");
    expect(other).toMatchObject({ observedMethods: { payOut: "" } });
    expect(other?.optionScope).toBeUndefined();
  });
});

describe("Atlantic Money business sends", () => {
  const input = send("GBP", "GB", "EUR", "DE");
  const estimate = (fee = "3", type = "live"): typeof fetch => async url => String(url).includes("atlantic.money")
    ? Response.json({ payload: { results: [{
      checks: [], entryMode: "source", fixedFee: { amount: fee, currency: { code: "GBP" } },
      fixedFeeWithoutPromo: { amount: fee, currency: { code: "GBP" } },
      deliveryOption: { type: "standard" }, sourceMoney: { amount: String(input.amount), currency: { code: "GBP" } },
      destinationMoney: { amount: String((input.amount - Number(fee)) * 1.2), currency: { code: "EUR" } },
      totalFee: { amount: fee, currency: { code: "GBP" } }, quote: { rate: "1.2", expiresAt: "2026-10-13T09:10:00Z", type },
    }] } }) : offline(url);

  it("counts the flat fee published for businesses at the live rate", async () => {
    expect(await priced(input, "atlantic-money", estimate())).toMatchObject({ ...applies, feeAmount: 3, recipientAmount: 1196.4,
      source: { url: "https://atlantic.money/gb/en/business" } });
    // Its pages say nothing about paying employees.
    expect(await priced({ ...input, context: { ...input.context!, purpose: "salary" } }, "atlantic-money", estimate())).toMatchObject(held);
    const personal = await atlanticMoneyPublicPrice({ ...input, context: { ...input.context!, profile: "personal", purpose: "personal" } }, estimate(), now);
    expect(personal?.source.url).toBe("https://atlantic.money/gb/en/");
  });

  it("applies to a local bank payment, the only funding it accepts, and never to a card or wire", async () => {
    const paid = (paymentMethod: "local_bank" | "card" | "wire") => priced({ ...input, context: { ...input.context!, paymentMethod } }, "atlantic-money", estimate());
    const byBank = await paid("local_bank");
    expect(byBank).toMatchObject(applies);
    expect(byBank!.profileAssessment!.sources.map(source => source.url)).toEqual(expect.arrayContaining([
      "https://atlantic.money/gb/en/business", expect.stringContaining("support.atlantic.money")]));
    for (const method of ["card", "wire"] as const) expect((await paid(method))?.profileAssessment?.priceApplicable).not.toBe(true);
  });

  it("prices only the countries it pays out to in that currency", async () => {
    // The estimate names currencies only, so it would answer for any country.
    for (const profile of ["business", "personal"] as const) {
      const to = (destinationCountry: string) => atlanticMoneyPublicPrice({ ...input, destinationCountry,
        context: { ...input.context!, profile, purpose: profile === "business" ? "services" : "personal" } }, estimate(), now);
      expect(await to("FR")).not.toBeNull();
      for (const country of ["IN", "CH", "US"]) expect(await to(country)).toBeNull();
    }
    const elsewhere = await comparePrices({ ...input, destinationCountry: "IN" }, { fetcher: estimate(), now });
    expect(elsewhere.rows.filter(row => row.providerSlug === "atlantic-money" && row.profileAssessment?.priceApplicable)).toEqual([]);
  });

  it("keeps a frozen rate or a different fee out", async () => {
    expect(await priced(input, "atlantic-money", estimate("3", "frozen"))).toMatchObject({ ...held, costComplete: false });
    expect(await priced(input, "atlantic-money", estimate("0"))).toMatchObject(held);
  });
});

describe("RemitBee Business sends", () => {
  const feed = (page = REMITBEE_BUSINESS): typeof fetch => async url => String(url) === page
    ? new Response(`<script id="__NEXT_DATA__" type="application/json">${JSON.stringify({ props: { pageProps: {
      serverTime: stamp, countries: [{ iso2: "PH", currency_code: "PHP", rate: "40", special_rate: "41" }] } } })}</script>`) : offline(url);
  const input = (amount: number) => send("CAD", "CA", "PHP", "PH", amount);

  it.each([[1000, 40_000], [100_000, 4_000_000]])("counts the business rate with the published free bank funding for CAD %d", async (amount, recipientAmount) => {
    expect(await priced(input(amount), "remitbee", feed())).toMatchObject({ ...applies, basis: "published", feeAmount: 0, recipientAmount });
  });

  it("applies its free bank funding to a local bank payment, never to a card", async () => {
    const paid = (paymentMethod: "local_bank" | "card") => priced({ ...input(1000), context: { ...input(1000).context!, paymentMethod } }, "remitbee", feed());
    expect(await paid("local_bank")).toMatchObject(applies);
    expect((await paid("card"))?.profileAssessment?.priceApplicable).not.toBe(true);
  });

  it.each([400, 150_000])("keeps CAD %d out, below the free tier or over the daily ceiling", async amount => {
    expect(await priced(input(amount), "remitbee", feed())).toMatchObject(held);
  });

  it("never uses the personal page or an old reading for a business", async () => {
    expect((await priced(input(1000), "remitbee", feed("https://www.remitbee.com/send-money/india")))?.profileAssessment?.priceApplicable).not.toBe(true);
    const late = await priced(input(1000), "remitbee", feed(), new Date(now.getTime() + 3 * 3_600_000));
    expect(late?.profileAssessment?.priceApplicable).not.toBe(true);
  });
});

describe("other providers on a business send", () => {
  it.each(["xoom", "ofx", "orbitremit", "western-union", "instarem", "airwallex", "revolut"])("finds no business evidence for %s", providerSlug => {
    const input = send("USD", "US", "PHP", "PH");
    // Even a row that claims the business profile needs a reviewed source.
    expect(businessSendEvidence(input, {
      providerSlug, providerName: providerSlug, basis: "live_public", partial: false, costComplete: true, senderCountry: "US",
      rate: 58, feeAmount: 1, feeCurrency: "USD", recipientAmount: 57_942, totalCostPct: null, delivery: null,
      requestedProfile: "business", optionScope: { from: "USD", to: "PHP", amount: 1000, profile: "business" },
      observedMethods: { payIn: "Bank transfer", payOut: "Bank deposit" }, observedAt: stamp,
      source: { label: "Test calculator", url: "https://example.com" }, notes: [],
    }, 1000)).toBeNull();
  });
});
