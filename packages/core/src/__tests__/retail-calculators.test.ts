import { describe, expect, it, vi } from "vitest";
import { comparePrices, type PriceCheckInput } from "../pricing.js";
import { atlanticMoneyPublicPrice, bitsoPublicPrice, bookMyForexPublicPrice, careemPublicPrice, flutterwaveSendPublicPrice, instaremPublicPrice, kambistaPublicPrice, koronaPayPublicPrice, lemfiPublicPrice, moneyMatchPublicPrice, nalaPublicPrice, orbitRemitPublicPrice, pandaRemitPublicPrice, paysendPublicPrice, profeePublicPrice, rextiePublicPrice, riaPublicPrice, sendwavePublicPrice, singxPublicPrice, smilesRemitPublicPrice, transferGoPublicPrice, walutomatPublicPrice, westernUnionPublicPrice } from "../public-pricing/retail-calculators.js";
import { isCompleteLivePublicQuote } from "../public-pricing/live-completeness.js";
import { shared, clearSharedCache } from "../public-pricing/shared-cache.js";

const now = new Date("2026-11-19T13:00:00Z");
const input: PriceCheckInput = { sourceCurrency: "USD", destinationCurrency: "GHS", destinationCountry: "GH", amount: 1000,
  context: { profile: "personal", purpose: "personal", direction: "send", country: "US", paymentMethod: "transfer_service" } };

const sendwave = { effectiveExchangeRate: "11.77", effectiveSendAmount: "1000.00", effectiveFeeAmount: "0.00",
  payAmount: "1000.00", receiveAmount: "11770.00", campaignsApplied: [], sendBonusAmount: "0" };
const careem = { destinationCountry: "IN", destinationCurrency: "INR", rate: 25.44, fee: 5, minAmount: 10,
  maxAmount: 150000, estimatedTime: "Money should arrive within 1 hour" };

describe("retail publisher calculators", () => {
  it("shows the checked Sendwave price separately from account approval", async () => {
    const fetcher = vi.fn<typeof fetch>(async url => {
      if (new URL(String(url)).host !== "www.sendwave.com") return new Response(null, { status: 404 });
      expect(new URL(String(url)).searchParams).toEqual(new URLSearchParams(
        "amountType=SEND&amount=1000&sendCurrency=USD&receiveCurrency=GHS&sendCountryIso2=us&receiveCountryIso2=gh&locale=en"));
      return Response.json(sendwave);
    });
    const result = await comparePrices(input, { fetcher, now });
    expect(result.rows.find(row => row.providerSlug === "sendwave")).toMatchObject({
      recipientAmount: 11770, feeAmount: 0, costComplete: true, partial: false, shortfall: null,
      profileAssessment: { status: "unconfirmed", priceApplicable: true },
    });
    expect(await sendwavePublicPrice(input, async () => Response.json({ ...sendwave, payAmount: "1001.00" }), now)).toBeNull();
    expect(await sendwavePublicPrice({ ...input, context: { ...input.context!, paymentMethod: "local_bank" } }, fetcher, now)).toBeNull();
  });

  it("reads a standard no-fee LemFi rate and suppresses a stale or promotional payload", async () => {
    const payload = [null, { data: 2 }, ["ShallowReactive", 3], { "currency-converter-v-0-0-0": 4 },
      { failure: 5, ageMs: 6, quote: 7 }, null, 0, { baseRate: 8, rate: 8, stale: 9, promotion: 5, fee: 10 },
      "11.77", false, { min: 6, max: 6, minTransactionAmount: 6 }];
    const fetcher = async () => new Response(`1 USD = 11.77 GHS<script id="__NUXT_DATA__">${JSON.stringify(payload)}</script>`);
    expect(await lemfiPublicPrice(input, fetcher, now)).toMatchObject({ recipientAmount: 11770, feeAmount: 0, partial: true });
    payload[9] = true;
    expect(await lemfiPublicPrice(input, fetcher, now)).toBeNull();
  });

  it("keeps Careem's fixed widget fee as evidence and requires the right payout country", async () => {
    const fetcher = async () => Response.json([careem, { ...careem, destinationCountry: "LB", destinationCurrency: "USD" }]);
    const route = { ...input, sourceCurrency: "AED", destinationCurrency: "INR", destinationCountry: "IN", context: { ...input.context!, country: "AE" } };
    expect(await careemPublicPrice(route, fetcher, now, false)).toMatchObject({ rate: 25.44, recipientAmount: 25440, feeAmount: null, feeBreakdown: expect.stringContaining("AED 5") });
    expect(await careemPublicPrice({ ...route, destinationCurrency: "USD", destinationCountry: "US" }, fetcher, now, false)).toBeNull();
    expect(await careemPublicPrice({ ...route, amount: 5 }, fetcher, now, false)).toBeNull();
  });

  it("reads Instarem's public calculator across supported currencies and respects regular fees", async () => {
    const fetcher = vi.fn<typeof fetch>(async (url) => {
      expect(String(url)).toContain("www.instarem.com/api/v1/public/transaction/computed-value");
      return Response.json({
        success: true,
        data: {
          source_currency: "SGD",
          destination_currency: "INR",
          gross_source_amount: 1000,
          destination_amount: 64250,
          fx_rate: 64.5,
          instarem_fx_rate: 64.5,
          transaction_fee_amount: 3.88,
          regular_transaction_fee_amount: 3.88,
          first_instarem_transaction: false,
          fx_rate_last_updated: "2026-11-19T12:55:00Z",
        },
      });
    });
    const route: PriceCheckInput = {
      sourceCurrency: "SGD", destinationCurrency: "INR", destinationCountry: "IN", amount: 1000,
      context: { profile: "personal", purpose: "personal", direction: "send", country: "SG", paymentMethod: "transfer_service" },
    };
    expect(await instaremPublicPrice(route, fetcher, now)).toMatchObject({
      providerSlug: "instarem",
      observedAt: "2026-11-19T12:55:00.000Z",
      rate: 64.5,
      recipientAmount: 64250,
      feeAmount: 3.88,
      partial: true,
    });
  });

  it("never replaces an old, invalid or future Instarem observation with the request time", async () => {
    const request = { ...input, destinationCurrency: "INR", destinationCountry: "IN" };
    const sample = (stamp: string, origin = "US") => instaremPublicPrice(request, async () => Response.json({
      success: true, data: {
        country_code: origin, source_currency: "USD", destination_currency: "INR", gross_source_amount: 1000,
        destination_amount: 89100, transaction_fee_amount: 10, fx_rate: 90, fx_rate_last_updated: stamp,
      },
    }), now);
    expect(await sample("2026-11-19T12:05:00Z")).toMatchObject({
      observedAt: "2026-11-19T12:05:00.000Z", expiresAt: "2026-11-19T13:05:00.000Z",
    });
    for (const stamp of ["bad date", "2026-11-19T09:30:00Z", "2026-11-19T13:30:00Z"]) {
      expect(await sample(stamp)).toBeNull();
    }
    expect(await sample(now.toISOString(), "GB")).toBeNull();
  });

  it("respects the Atlantic Money deadline, fee currency and selected delivery service", async () => {
    const request = { ...input, sourceCurrency: "GBP", destinationCurrency: "EUR", destinationCountry: "DE",
      context: { ...input.context!, country: "GB" } };
    const sample = (expiresAt: string, currency = "GBP", service = "standard", type = "live") =>
      atlanticMoneyPublicPrice(request, async () => Response.json({ payload: { results: [{
        deliveryOption: { type: service }, sourceMoney: { amount: "1000", currency: { code: "GBP" } },
        destinationMoney: { amount: "1196.40", currency: { code: "EUR" } },
        totalFee: { amount: "3", currency: { code: currency } }, quote: { rate: "1.2", expiresAt, type },
      }] } }), now);
    const deadline = "2026-11-19T13:01:00.000Z";
    expect(await sample(deadline)).toMatchObject({ expiresAt: deadline });
    expect(await sample(now.toISOString())).toBeNull();
    expect(await sample("invalid")).toBeNull();
    expect(await sample(deadline, "EUR")).toBeNull();
    expect(await sample(deadline, "GBP", "express")).toBeNull();
    expect(await sample(deadline, "GBP", "standard", "frozen")).toMatchObject({ costComplete: false });
  });

  it("supports expanded Sendwave and LemFi corridors such as US to India and UK to Nigeria", async () => {
    const swFetcher = vi.fn<typeof fetch>(async () => Response.json({
      effectiveExchangeRate: "88.50", effectiveSendAmount: "1000.00", effectiveFeeAmount: "0.00",
      payAmount: "1000.00", receiveAmount: "88500.00", campaignsApplied: [], sendBonusAmount: "0",
    }));
    const usIn: PriceCheckInput = {
      sourceCurrency: "USD", destinationCurrency: "INR", destinationCountry: "IN", amount: 1000,
      context: { profile: "personal", purpose: "personal", direction: "send", country: "US", paymentMethod: "transfer_service" },
    };
    expect(await sendwavePublicPrice(usIn, swFetcher, now)).toMatchObject({ providerSlug: "sendwave", recipientAmount: 88500 });

    const lemPayload = [null, { data: 2 }, ["ShallowReactive", 3], { "currency-converter-v-0-0-0": 4 },
      { failure: 5, ageMs: 6, quote: 7 }, null, 0, { baseRate: 8, rate: 8, stale: 9, promotion: 5, fee: 10 },
      "1950.5", false, { min: 6, max: 6, minTransactionAmount: 6 }];
    const lemFetcher = vi.fn<typeof fetch>(async (url) => {
      expect(String(url)).toBe("https://lemfi.com/en-gb/international-money-transfer/nigeria");
      return new Response(`1 GBP = 1950.5 NGN<script id="__NUXT_DATA__">${JSON.stringify(lemPayload)}</script>`);
    });
    const gbNg: PriceCheckInput = {
      sourceCurrency: "GBP", destinationCurrency: "NGN", destinationCountry: "NG", amount: 100,
      context: { profile: "personal", purpose: "personal", direction: "send", country: "GB", paymentMethod: "transfer_service" },
    };
    expect(await lemfiPublicPrice(gbNg, lemFetcher, now)).toMatchObject({ providerSlug: "lemfi", recipientAmount: 195050, feeAmount: 0 });
  });

  it("reads Ria Money Transfer's public calculator, marks promo offers, and respects send limits", async () => {
    const jwt = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.test-ria-session";
    const riaFetcher = vi.fn<typeof fetch>(async (url) => {
      if (String(url).includes("/Authorization/session")) {
        return Response.json({ authToken: { jwtToken: jwt } });
      }
      if (String(url).includes("/MoneyTransferCalculator/Calculate")) {
        return Response.json({
          model: {
            transferDetails: {
              selections: {
                countryTo: "IN",
                currencyFrom: "USD",
                currencyTo: "INR",
                amountFrom: 1000,
                paymentMethod: "BankAccount",
                deliveryMethod: "BankDeposit",
              },
              calculations: {
                amountFrom: 1000,
                amountTo: 93627.7,
                exchangeRate: 92.64,
                exchangeRatePromo: 93.6277,
                transferFee: 0,
                totalFeesAndTaxes: 0,
                taxAmount: 0,
                sendAmountLimit: { minimumSendFromAmount: 1, maximumSendFromAmount: 49999 },
              },
            },
          },
        });
      }
      return new Response(null, { status: 404 });
    });
    const usIn: PriceCheckInput = {
      sourceCurrency: "USD", destinationCurrency: "INR", destinationCountry: "IN", amount: 1000,
      context: { profile: "personal", purpose: "personal", direction: "send", country: "US", paymentMethod: "transfer_service" },
    };
    const promo = await riaPublicPrice(usIn, riaFetcher, now, false);
    expect(promo?.observedMethods).toEqual({ payIn: "Bank account", payOut: "Bank deposit" });
    expect(promo).toMatchObject({
      providerSlug: "ria",
      basis: "live_public",
      recipientAmount: 93627.7,
      feeAmount: 0,
      feeCurrency: "USD",
      rate: 93.6277,
      partial: true,
      publicOffer: { kind: "first_transfer", standardRate: 92.64, standardFee: 0 },
    });
    expect(promo?.notes.join(" ")).toContain("92.64");

    // Standard non-promo quote (GB -> IN)
    const gbFetcher = vi.fn<typeof fetch>(async (url) => {
      if (String(url).includes("/Authorization/session")) return Response.json({ authToken: { jwtToken: jwt } });
      return Response.json({
        model: {
          transferDetails: {
            selections: {
              countryTo: "IN",
              currencyFrom: "GBP",
              currencyTo: "INR",
              amountFrom: 500,
              paymentMethod: "BankAccount",
              deliveryMethod: "BankDeposit",
            },
            calculations: {
              amountFrom: 500,
              amountTo: 55000,
              exchangeRate: 110,
              exchangeRatePromo: null,
              transferFee: 2.99,
              totalFeesAndTaxes: 2.99,
              taxAmount: 0,
              sendAmountLimit: { minimumSendFromAmount: 1, maximumSendFromAmount: 8000 },
            },
          },
        },
      });
    });
    const gbIn: PriceCheckInput = {
      sourceCurrency: "GBP", destinationCurrency: "INR", destinationCountry: "IN", amount: 500,
      context: { profile: "personal", purpose: "personal", direction: "send", country: "GB", paymentMethod: "transfer_service" },
    };
    const standard = await riaPublicPrice(gbIn, gbFetcher, now, false);
    expect(standard).toMatchObject({ providerSlug: "ria", recipientAmount: 54671.1, feeAmount: 2.99, feeCurrency: "GBP", rate: 110 });
    expect(standard?.publicOffer).toBeUndefined();

    // Above max send limit -> null
    const overLimitFetcher = vi.fn<typeof fetch>(async (url) => {
      if (String(url).includes("/Authorization/session")) return Response.json({ authToken: { jwtToken: jwt } });
      return Response.json({
        model: {
          transferDetails: {
            selections: { countryTo: "IN", currencyFrom: "GBP", currencyTo: "INR", amountFrom: 10000, paymentMethod:"BankAccount", deliveryMethod:"BankDeposit" },
            calculations: { amountFrom: 10000, amountTo: 1100000, exchangeRate: 110, exchangeRatePromo: null, transferFee: 2.99, totalFeesAndTaxes: 2.99, sendAmountLimit: { minimumSendFromAmount: 1, maximumSendFromAmount: 8000 } },
          },
        },
      });
    });
    expect(await riaPublicPrice({ ...gbIn, amount: 10000 }, overLimitFetcher, now, false)).toBeNull();
  });

  it("distinguishes Ria's selected rate, conflicting selections and non-reconciling receipts", async () => {
    const args: PriceCheckInput = { ...input, destinationCurrency: "INR", destinationCountry: "IN" };
    const quote = (amountTo: number, paymentMethod = "BankAccount", deliveryMethod = "BankDeposit") => riaPublicPrice(args, async url => {
      if (String(url).includes("/Authorization/session")) return Response.json({ authToken: { jwtToken: "synthetic-test-quote-only" } });
      return Response.json({ model: { transferDetails: {
        selections: { countryTo:"IN", currencyFrom:"USD", currencyTo:"INR", amountFrom:1000, paymentMethod:paymentMethod || undefined, deliveryMethod:deliveryMethod || undefined },
        calculations: { amountFrom:1000, amountTo, exchangeRate:80, exchangeRatePromo:80.01, transferFee:2, totalFeesAndTaxes:2 },
      } } });
    }, now, false);
    expect((await quote(80000))?.publicOffer).toBeUndefined();
    expect(await quote(80010)).toMatchObject({ rate:80.01, publicOffer:{ standardRate:80 } });
    expect(await quote(80001)).toBeNull();
    expect(await quote(80000,"Card")).toBeNull();
    expect(await quote(80000,"")).toBeNull();
    expect(await quote(80000,"BankAccount","")).toBeNull();
  });

  it("requires direct-bank Western Union receipt and total debit for whole-unit rounding evidence", async () => {
    const args:PriceCheckInput={...input,sourceCurrency:"GBP",destinationCurrency:"INR",destinationCountry:"IN",
      context:{...input.context!,country:"GB",paymentMethod:"local_bank"}};
    const catalog = (gross:number, received:number, code="TR", base=2) => westernUnionPublicPrice(args, async () =>
      Response.json({services_groups:[{ service:"500",pay_groups:[
        {fund_in:"PA",send_amount:1000,fx_rate:80,receive_amount:80000,gross_fee:0},
        {fund_in:code,send_amount:1000,fx_rate:80.0002,receive_amount:received,gross_fee:2,gross_amount:gross,base_fee:base},
      ]}]}),now);
    expect(await catalog(1002,80001)).toMatchObject({ rate:80.0002, recipientAmount:79841,
      payoutRounding:{kind:"whole_up",received:80001,gross:1002},observedMethods:{payIn:"Bank transfer",payOut:"Bank deposit"} });
    expect((await catalog(1003,80001))?.payoutRounding).toBeUndefined();
    expect((await catalog(1002,80002))?.payoutRounding).toBeUndefined();
    expect((await catalog(1002,80001,"GP"))?.observedMethods?.payIn).toBe("");
    expect((await catalog(1002,80001,"TR",3))?.reportedDiscount).toBe(true);
  });

  it("reads Western Union's price catalog and prefers Direct to Bank with bank-account funding", async () => {
    const wuFetcher = vi.fn<typeof fetch>(async () => Response.json({
      services_groups: [
        {
          service: "000", service_name: "Money In Minutes", fund_out: "000", speed_days: 1,
          pay_groups: [{ fund_in: "CC", fx_rate: 91.0294, send_amount: 1000, receive_amount: 91030, gross_fee: 35.99, min_amount: 0, max_amount: 50000 }],
        },
        {
          service: "500", service_name: "Direct to Bank", fund_out: "500", speed_days: 1,
          pay_groups: [
            { fund_in: "CC", fx_rate: 91.0294, send_amount: 1000, receive_amount: 91030, gross_fee: 30, min_amount: 0, max_amount: 50000 },
            { fund_in: "AC", fx_rate: 91.8603, send_amount: 1000, receive_amount: 91861, gross_fee: 0, min_amount: 0, max_amount: 50000 },
          ],
        },
      ],
    }));
    const usIn: PriceCheckInput = {
      sourceCurrency: "USD", destinationCurrency: "INR", destinationCountry: "IN", amount: 1000,
      context: { profile: "personal", purpose: "personal", direction: "send", country: "US", paymentMethod: "transfer_service" },
    };
    const row = await westernUnionPublicPrice(usIn, wuFetcher, now);
    expect(row).toMatchObject({
      providerSlug: "western-union", basis: "live_public", recipientAmount: 91861, feeAmount: 0, feeCurrency: "USD", rate: 91.8603, partial: true,
    });
    expect(row?.product?.label).toContain("Direct to Bank");
  });

  it("reads TransferGo's booking quotes across UK/EU corridors for personal and business senders", async () => {
    const tgFetcher = vi.fn<typeof fetch>(async () => Response.json({
      options: [{
        code: "bank-accountIdentifier",
        isDefault: true,
        availability: { isAvailable: true, maxAmount: { value: "1000000.00" } },
        promotion: { isApplied: false },
        visibility: { estimateLabel: "in_one_business_day" },
        rate: { value: "120.96187" },
        fee: { value: "3.99" },
        sendingAmount: { value: "1000.00" },
        receivingAmount: { value: "120479.22" },
      }],
    }));
    const gbIn: PriceCheckInput = {
      sourceCurrency: "GBP", destinationCurrency: "INR", destinationCountry: "IN", amount: 1000,
      context: { profile: "business", purpose: "services", direction: "send", country: "GB", paymentMethod: "local_bank" },
    };
    expect(await transferGoPublicPrice(gbIn, tgFetcher, now)).toMatchObject({
      providerSlug: "transfergo", recipientAmount: 120479.22, feeAmount: 3.99, feeCurrency: "GBP", rate: 120.96187, delivery: "1 business day",
      observedMethods:{payIn:"Bank transfer",payOut:""},
    });
  });

  it("requests TransferGo Business and preserves the actual payout channel and total spend", async () => {
    const route: PriceCheckInput = { sourceCurrency: "GBP", destinationCurrency: "KES", destinationCountry: "KE", amount: 200,
      context: { country: "GB", profile: "business", purpose: "services", direction: "send" } };
    const option = {
      code: "bank-mobileWallet", corridor: { fromCountry: "GB", toCountry: "KE" },
      payIn: { code: "bank" }, payOut: { code: "mobileWallet", supportedTypes: ["myself", "personal"] }, availability: { isAvailable: true },
      visibility: { estimateLabel: "in_minutes" }, rate: { value: "10", fromCurrency: "GBP", toCurrency: "KES" },
      fee: { value: "2", currency: "GBP" }, sendingAmount: { value: "200", currency: "GBP" },
      totalSendingAmount: { value: "200", currency: "GBP" }, receivingAmount: { value: "1980", currency: "KES" },
    };
    const fetcher = vi.fn<typeof fetch>(async () => Response.json({ options: [option] }));
    expect(await transferGoPublicPrice(route, fetcher, now)).toMatchObject({
      product: { id: "transfergo:gb-ke-business" }, recipientAmount: 1980, delivery: "Minutes", requestedProfile: "business",
      observedMethods: { payIn: "Bank transfer", payOut: "Mobile wallet" }, partial: true,
    });
    expect(String(fetcher.mock.calls[0]?.[0])).toContain("business=1");
    expect(await transferGoPublicPrice({ ...route, destinationCountry: "BD", destinationCurrency: "BDT" }, fetcher, now)).toBeNull();
    expect(fetcher).toHaveBeenCalledTimes(1);
    for (const context of [
      { ...route.context!, profile: "personal" as const, purpose: "personal" as const },
      { ...route.context!, direction: "receive" as const, country: "KE" },
    ]) {
      const row = await transferGoPublicPrice({ ...route, context }, fetcher, now);
      expect(String(fetcher.mock.calls.at(-1)?.[0])).not.toContain("business=");
      expect(row?.requestedProfile).toBeUndefined();
    }
    const read = (patch: object) => transferGoPublicPrice(route, async () => Response.json({ options: [{ ...option, ...patch }] }), now);
    expect(await read({})).toMatchObject({ costComplete: false, missing: [expect.stringContaining("individuals only")] });
    expect((await read({}))?.optionScope).toBeUndefined();
    expect(await read({ payOut: { code: "mobileWallet", supportedTypes: ["myself"] } })).toBeNull();
    expect(await read({ totalSendingAmount: { value: 200, currency: "USD" } })).toBeNull();
    expect(await read({ totalSendingAmount: { value: 220, currency: "GBP" } })).toBeNull();
    expect(await read({ receivingAmount: { value: 1980, currency: "INR" } })).toBeNull();
    expect((await read({ totalSendingAmount: null }))?.optionScope).toBeUndefined();
    expect((await read({ promotion: { isApplied: true } }))?.reportedDiscount).toBe(true);
  });

  it("uses explicit TransferGo bank rails and excludes conflicting countries, methods and currencies",async()=>{
    const gbPl:PriceCheckInput={sourceCurrency:"GBP",destinationCurrency:"PLN",destinationCountry:"PL",amount:1000,
      context:{profile:"business",purpose:"services",direction:"send",country:"GB",paymentMethod:"local_bank"}};
    const quote={code:"tink-iban",payIn:{code:"tink"},payOut:{code:"iban"},corridor:{fromCountry:"GB",toCountry:"PL"},
      availability:{isAvailable:true},rate:{value:"5",fromCurrency:"GBP",toCurrency:"PLN"},
      fee:{value:"2",currency:"GBP",valueBeforeDiscount:"5"},sendingAmount:{value:"1000"},receivingAmount:{value:"4990"}};
    const read=(overrides:object)=>transferGoPublicPrice(gbPl,async()=>Response.json({options:[{...quote,...overrides}]}),now);
    expect(await read({})).toMatchObject({observedMethods:{payIn:"Bank transfer",payOut:"Bank deposit"},
      feeItems:[{amount:5},{amount:-3}]});
    expect(await read({payOut:{code:"accountIdentifier"},code:"tink-accountIdentifier"})).toMatchObject({observedMethods:{payOut:""}});
    expect(await read({code:"card-iban"})).toBeNull();
    expect(await read({corridor:{fromCountry:"DE",toCountry:"PL"}})).toBeNull();
    expect(await read({fee:{value:"2",currency:"EUR"}})).toBeNull();
    expect(await read({rate:{value:"5",toCurrency:"EUR"}})).toBeNull();
  });

  it("reads NALA's first-party live FX feed, BookMyForex outward INR TT card, and Rextie Peru USD/PEN quotes", async () => {
    const nalaFetcher = vi.fn<typeof fetch>(async () => Response.json({
      data: [
        { source_currency: "GBP", destination_currency: "INR", rate: "120.38", provider_name: "Western Union", created_at: "2026-11-19T12:55:00Z" },
        { source_currency: "GBP", destination_currency: "INR", rate: "121.56", provider_name: "NALA", created_at: "2026-11-19T12:55:00Z" },
      ],
    }));
    const gbIn: PriceCheckInput = {
      sourceCurrency: "GBP", destinationCurrency: "INR", destinationCountry: "IN", amount: 1000,
      context: { profile: "personal", purpose: "personal", direction: "send", country: "GB", paymentMethod: "transfer_service" },
    };
    expect(await nalaPublicPrice(gbIn, nalaFetcher, now, false)).toMatchObject({
      providerSlug: "nala", rate: 121.56, recipientAmount: 121560, feeAmount: null, partial: true,
    });

    const bmfFetcher = vi.fn<typeof fetch>(async () => Response.json({
      type: "success",
      result: [{ currency_code: "USD", btt: "93.6202" }],
    }));
    const inUs: PriceCheckInput = {
      sourceCurrency: "INR", destinationCurrency: "USD", destinationCountry: "US", amount: 100000,
      context: { profile: "personal", purpose: "personal", direction: "send", country: "IN", paymentMethod: "local_bank" },
    };
    const bmf = await bookMyForexPublicPrice(inUs, bmfFetcher, now, false);
    expect(bmf).toMatchObject({ providerSlug: "bookmyforex", recipientAmount: 1068.15, feeAmount: null, partial: true });

    const rextieFetcher = vi.fn<typeof fetch>(async () => Response.json({
      source_currency: "USD", target_currency: "PEN", source_amount: "1000.00", target_amount: "3455.50",
      fx_rate_buy: "3.4555", fx_rate_sell: "3.4855", valid_until: "2026-11-19T13:05:00Z", min_amount: "0.00", max_amount: "10000000.00",
    }));
    const usPe: PriceCheckInput = {
      sourceCurrency: "USD", destinationCurrency: "PEN", destinationCountry: "PE", amount: 1000,
      context: { profile: "personal", purpose: "personal", direction: "send", country: "PE", paymentMethod: "local_bank" },
    };
    expect(await rextiePublicPrice(usPe, rextieFetcher, now)).toMatchObject({
      providerSlug: "rextie", recipientAmount: 3455.5, feeAmount: 0, rate: 3.4555, partial: true,
    });

    const walFetcher = vi.fn<typeof fetch>(async () => Response.json([
      { pair: "EUR_PLN", bestOffers: { bid_now: 4.4758, ask_now: 4.4794 } },
    ]));
    const plEur: PriceCheckInput = {
      sourceCurrency: "EUR", destinationCurrency: "PLN", destinationCountry: "PL", amount: 1000,
      context: { profile: "personal", purpose: "personal", direction: "send", country: "PL", paymentMethod: "local_bank" },
    };
    expect(await walutomatPublicPrice(plEur, walFetcher, now, false)).toMatchObject({
      providerSlug: "walutomat", rate: 4.4758, feeAmount: 2, recipientAmount: 4466.85, partial: true,
    });

    const bitsoFetcher = vi.fn<typeof fetch>(async () => Response.json({
      success: true,
      payload: [{ book: "usd_mxn", bid: "19.712", ask: "19.713", created_at: "2026-11-19T12:55:00Z" }],
    }));
    const usMx: PriceCheckInput = {
      sourceCurrency: "USD", destinationCurrency: "MXN", destinationCountry: "MX", amount: 1000,
      context: { profile: "personal", purpose: "personal", direction: "send", country: "US", paymentMethod: "local_bank" },
    };
    expect(await bitsoPublicPrice(usMx, bitsoFetcher, now, false)).toMatchObject({
      providerSlug: "bitso", rate: 19.712, recipientAmount: 19712, feeAmount: null, partial: true,
    });
  });

  it("reads Atlantic Money, Send by Flutterwave, and SingX live public APIs across personal and business corridors", async () => {
    const atlanticFetcher = vi.fn<typeof fetch>(async () => Response.json({
      payload: {
        results: [{
          deliveryOption: { type: "standard", isInstant: false, deliveryDate: "2026-11-21T16:00:00Z" },
          sourceMoney: { amount: "1000", currency: { code: "GBP" } },
          destinationMoney: { amount: "1193.37", currency: { code: "EUR" } },
          totalFee: { amount: "3", currency: { code: "GBP" } },
          quote: { rate: "1.19696", expiresAt: "2026-11-19T13:15:00Z", type: "live" },
        }],
      },
    }));
    const gbEur: PriceCheckInput = {
      sourceCurrency: "GBP", destinationCurrency: "EUR", destinationCountry: "DE", amount: 1000,
      context: { profile: "business", purpose: "services", direction: "send", country: "GB", paymentMethod: "local_bank" },
    };
    expect(await atlanticMoneyPublicPrice(gbEur, atlanticFetcher, now)).toMatchObject({
      providerSlug: "atlantic-money", delivery: "2 days 3 hrs", recipientAmount: 1193.37, feeAmount: 3, feeCurrency: "GBP", rate: 1.19696, partial: true,
    });

    const flwFetcher = vi.fn<typeof fetch>(async (url) => {
      if (String(url).includes("/config/countrypairs/")) {
        return Response.json({
          data: [{ fromCountryIso: "GB", toCountryIso: "NG", fromCurrencyCode: "GBP", toCurrencyCode: "NGN", fees: [{ feetype: "Flat", fee: 0 }] }],
        });
      }
      return Response.json({
        succeeded: true,
        servertime: "2026-11-19T13:00:00Z",
        data: { fromCurrency: "GBP", toCurrency: "NGN", fromAmount: 1000, toAmount: 1869782.68, minAmount: 1, rate: 1869.782683 },
      });
    });
    const gbNg: PriceCheckInput = {
      sourceCurrency: "GBP", destinationCurrency: "NGN", destinationCountry: "NG", amount: 1000,
      context: { profile: "personal", purpose: "personal", direction: "send", country: "GB", paymentMethod: "transfer_service" },
    };
    expect(await flutterwaveSendPublicPrice(gbNg, flwFetcher, now, false)).toMatchObject({
      providerSlug: "flutterwave", recipientAmount: 1869782.68, feeAmount: 0, rate: 1869.782683, partial: true,
    });

    const singxFetcher = vi.fn<typeof fetch>(async () => Response.json({
      exchangeRate: 72.029, singxFee: 4, totalPayable: 1004, errors: [],
    }));
    const sgIn: PriceCheckInput = {
      sourceCurrency: "SGD", destinationCurrency: "INR", destinationCountry: "IN", amount: 1000,
      context: { profile: "business", purpose: "services", direction: "send", country: "SG", paymentMethod: "local_bank" },
    };
    expect(await singxPublicPrice(sgIn, singxFetcher, now)).toMatchObject({
      providerSlug: "singx", providerName: "SingX Business", recipientAmount: 71740.88, feeAmount: 4, rate: 72.029, partial: true,
    });
  });

  it("preserves Sendwave intro-rate campaigns as first-transfer offers and reads LemFi threshold zero-fee corridors (Pakistan)", async () => {
    const swPromoFetcher = vi.fn<typeof fetch>(async () => Response.json({
      baseExchangeRate: "276.05", baseFeeAmount: "0.00",
      effectiveExchangeRate: "277.43", effectiveFeeAmount: "0.00",
      effectiveSendAmount: "1000.00", payAmount: "1000.00", receiveAmount: "277430.00",
      sendBonusAmount: "0", campaignsApplied: [{ code: "NEW", description: "Intro Rate Discount" }],
    }));
    const usPk: PriceCheckInput = {
      sourceCurrency: "USD", destinationCurrency: "PKR", destinationCountry: "PK", amount: 1000,
      context: { profile: "personal", purpose: "personal", direction: "send", country: "US", paymentMethod: "transfer_service" },
    };
    const swRow = await sendwavePublicPrice(usPk, swPromoFetcher, now);
    expect(swRow).toMatchObject({ providerSlug: "sendwave", recipientAmount: 277430, feeAmount: 0, publicOffer: { kind: "first_transfer", standardRate: 276.05, standardFee: 0 } });

    const lemPkPayload = [null, { data: 2 }, ["ShallowReactive", 3], { "currency-converter-v-0-0-0": 4 },
      { failure: 5, ageMs: 6, quote: 7 }, null, 0, { baseRate: 8, rate: 8, stale: 9, promotion: 5, fee: 10 },
      "276.07", false, { min: 11, max: 6, minTransactionAmount: 12 }, 1.99, 200];
    const lemPkFetcher = vi.fn<typeof fetch>(async () => new Response(`1 USD = 276.07 PKR<script id="__NUXT_DATA__">${JSON.stringify(lemPkPayload)}</script>`));
    expect(await lemfiPublicPrice(usPk, lemPkFetcher, now)).toMatchObject({ providerSlug: "lemfi", recipientAmount: 276070, feeAmount: 0 });
    expect(await lemfiPublicPrice({ ...usPk, amount: 100 }, lemPkFetcher, now)).toMatchObject({ providerSlug: "lemfi", recipientAmount: 27057.62, feeAmount: 1.99 });
  });

  it("reads PandaRemit live FX rates, KoronaPay live European tariffs, and Kambista Peru USD/PEN quotes", async () => {
    const pandaFetcher = vi.fn<typeof fetch>(async () => Response.json({
      code: 0, suc: true,
      model: { code: "USD", target: "INR", pandaRate: "92.26400000", huiOut: "92.26400000", batchId: "FX20261129223012" },
    }));
    const usIn: PriceCheckInput = {
      sourceCurrency: "USD", destinationCurrency: "INR", destinationCountry: "IN", amount: 1000,
      context: { profile: "personal", purpose: "personal", direction: "send", country: "US", paymentMethod: "local_bank" },
    };
    expect(await pandaRemitPublicPrice(usIn, pandaFetcher, now)).toMatchObject({
      providerSlug: "pandaremit", basis: "live_public", recipientAmount: 92264, feeAmount: null, rate: 92.264, partial: true,
    });

    const kpFetcher = vi.fn<typeof fetch>(async () => Response.json([{
      sendingCurrency: { code: "GBP" },
      receivingCurrency: { code: "TRY" },
      sendingAmount: 100000,
      sendingAmountWithoutCommission: 99905,
      sendingCommission: 95,
      receivingAmount: 6015021,
      exchangeRate: 60.2074,
    }]));
    const gbTr: PriceCheckInput = {
      sourceCurrency: "GBP", destinationCurrency: "TRY", destinationCountry: "TR", amount: 1000,
      context: { profile: "personal", purpose: "personal", direction: "send", country: "GB", paymentMethod: "transfer_service" },
    };
    expect(await koronaPayPublicPrice(gbTr, kpFetcher, now)).toMatchObject({
      providerSlug: "koronapay", basis: "live_public", recipientAmount: 60150.21, feeAmount: 0.95, feeCurrency: "GBP", partial: true,
      observedMethods: { payIn: "Debit card", payOut: "Card" },
    });

    const kambistaFetcher = vi.fn<typeof fetch>(async () => Response.json({
      rate: 3.436, exchange: 3436, data: { operate: true },
    }));
    const usPe: PriceCheckInput = {
      sourceCurrency: "USD", destinationCurrency: "PEN", destinationCountry: "PE", amount: 1000,
      context: { profile: "personal", purpose: "personal", direction: "send", country: "US", paymentMethod: "local_bank" },
    };
    expect(await kambistaPublicPrice(usPe, kambistaFetcher, now)).toMatchObject({
      providerSlug: "kambista", basis: "live_public", recipientAmount: 3436, feeAmount: 0, rate: 3.436, partial: true,
    });
  });

  it("reads Paysend global calculator quotes, rejects GBP->CNY fallbacks, and reads MoneyMatch and Smiles Japan", async () => {
    const psFetcher = vi.fn<typeof fetch>(async () => Response.json({
      _extra: {
        calculator: {
          transaction: {
            amountToBeDebited: "1000.00",
            amountToBeCredited: "4660.72",
            currencyToBeDebited: "GBP",
            currencyToBeCredited: "AED",
            conversionRate: "4.665387",
            commissionAmount: 1,
            commissionCurrency: "GBP",
            bonusSpecialCommission: null,
            bonusSpecialRate: false,
          },
          error: null,
        },
      },
    }));
    const gbAe: PriceCheckInput = {
      sourceCurrency: "GBP", destinationCurrency: "AED", destinationCountry: "AE", amount: 1000,
      context: { profile: "personal", purpose: "personal", direction: "send", country: "GB", paymentMethod: "local_bank" },
    };
    expect(await paysendPublicPrice(gbAe, psFetcher, now)).toMatchObject({
      providerSlug: "paysend", basis: "live_public", recipientAmount: 4660.72, feeAmount: 1, feeCurrency: "GBP", rate: 4.665387, partial: true,
    });
    // Reject mismatched GBP->CNY fallback returned by Paysend for unsupported routes.
    const psFallback = vi.fn<typeof fetch>(async () => Response.json({
      _extra: { calculator: { transaction: { amountToBeDebited: "1000.00", amountToBeCredited: "8645.52", currencyToBeDebited: "GBP", currencyToBeCredited: "CNY", conversionRate: "8.645518", commissionAmount: 4.9, commissionCurrency: "GBP" } } },
    }));
    expect(await paysendPublicPrice(gbAe, psFallback, now)).toBeNull();

    // MoneyMatch Malaysia MYR -> AED for Business & Personal
    const mmFetcher = vi.fn<typeof fetch>(async (url) => {
      if (String(url).includes("/utility/rate/MYR/AED")) return new Response("0.8466588");
      if (String(url).includes("/fees?from=MYR&to=AED")) return new Response("10");
      return new Response(null, { status: 404 });
    });
    const myAeBiz: PriceCheckInput = {
      sourceCurrency: "MYR", destinationCurrency: "AED", destinationCountry: "AE", amount: 1000,
      context: { profile: "business", purpose: "services", direction: "send", country: "MY", paymentMethod: "local_bank" },
    };
    expect(await moneyMatchPublicPrice(myAeBiz, mmFetcher, now)).toMatchObject({
      providerSlug: "moneymatch", providerName: "MoneyMatch Business", basis: "live_public", recipientAmount: 838.19, feeAmount: 10, feeCurrency: "MYR", partial: true,
    });
    const charge = (fee: string) => moneyMatchPublicPrice(myAeBiz, async url =>
      String(url).includes("/fees?") ? new Response(fee) : new Response("0.8"), now);
    expect(await charge("   ")).toBeNull();
    expect(await charge("0")).toMatchObject({ feeAmount: 0, recipientAmount: 800 });

    // Smiles Japan JPY -> USD rate table
    const smilesFetcher = vi.fn<typeof fetch>(async () => new Response(
      `<a href="https://www.smileswallet.com/japan/exchange-rates/jpy-to-usd/" class="exchange_rate">0.0062 USD</a>`,
    ));
    const jpUs: PriceCheckInput = {
      sourceCurrency: "JPY", destinationCurrency: "USD", destinationCountry: "US", amount: 10000,
      context: { profile: "personal", purpose: "personal", direction: "send", country: "JP", paymentMethod: "local_bank" },
    };
    expect(await smilesRemitPublicPrice(jpUs, smilesFetcher, now, false)).toMatchObject({
      providerSlug: "smiles-remit", basis: "live_public", recipientAmount: 62, feeAmount: null, rate: 0.0062, partial: true,
    });

    // Expanded global corridors: PandaRemit JPY -> AED
    const pandaJpAe = vi.fn<typeof fetch>(async () => Response.json({
      code: 0, model: { code: "JPY", target: "AED", huiOut: "0.02217700" },
    }));
    expect(await pandaRemitPublicPrice({
      sourceCurrency: "JPY", destinationCurrency: "AED", destinationCountry: "AE", amount: 1000,
      context: { profile: "personal", purpose: "personal", direction: "send", country: "JP", paymentMethod: "local_bank" },
    }, pandaJpAe, now)).toMatchObject({
      providerSlug: "pandaremit", recipientAmount: 22.18, rate: 0.022177,
    });
  });

  it("reads OrbitRemit standard rate + live fee as a complete quote and rejects unsupported GBP origin", async () => {
    const orbitFetcher = vi.fn<typeof fetch>(async (url) => {
      if (String(url).includes("/api/rates")) {
        return Response.json({
          type: "success",
          data: {
            data: {
              attributes: {
                send_currency: "AUD",
                payout_currency: "NPR",
                send_amount: "1000.00",
                payout_amount: "94500.00",
                rate: "94.50",
                promotion_rate: "95.50",
                standard_rate: "94.00",
                standard_payout_amount: "94000.00",
                created_at: "2026-11-19 12:59:30",
              },
            },
          },
        });
      }
      return Response.json({
        status: "success",
        data: { fee: "4.00", send_currency: "AUD", payout_currency: "NPR" },
      });
    });
    const auNp: PriceCheckInput = {
      sourceCurrency: "AUD", destinationCurrency: "NPR", destinationCountry: "NP", amount: 1000,
      context: { profile: "personal", purpose: "personal", direction: "send", country: "AU", paymentMethod: "local_bank" },
    };
    const row = await orbitRemitPublicPrice(auNp, orbitFetcher, now);
    expect(row).toMatchObject({
      providerSlug: "orbitremit",
      observedMethods: { payIn: "", payOut: "Bank deposit" },
      basis: "live_public",
      rate: 94,
      feeAmount: 4,
      feeCurrency: "AUD",
      recipientAmount: 93624,
    });
    expect(isCompleteLivePublicQuote(row!)).toBe(true);

    // GBP origin is rejected without issuing network requests.
    const gbNp: PriceCheckInput = {
      sourceCurrency: "GBP", destinationCurrency: "NPR", destinationCountry: "NP", amount: 1000,
      context: { profile: "personal", purpose: "personal", direction: "send", country: "GB", paymentMethod: "local_bank" },
    };
    const callsBefore = orbitFetcher.mock.calls.length;
    expect(await orbitRemitPublicPrice(gbNp, orbitFetcher, now)).toBeNull();
    expect(orbitFetcher.mock.calls.length).toBe(callsBefore);
  });

  it("reads Profee live exchange rates across EUR/ISK origins while keeping feeAmount null honestly", async () => {
    const profeeFetcher = vi.fn<typeof fetch>(async () => Response.json({
      status: { code: "OK" },
      body: { rate: 117.25, from: "EUR", to: "RSD" },
    }));
    const deRs: PriceCheckInput = {
      sourceCurrency: "EUR", destinationCurrency: "RSD", destinationCountry: "RS", amount: 1000,
      context: { profile: "personal", purpose: "personal", direction: "send", country: "DE", paymentMethod: "card" },
    };
    const row = await profeePublicPrice(deRs, profeeFetcher, now);
    expect(row).toMatchObject({
      providerSlug: "profee",
      basis: "live_public",
      rate: 117.25,
      feeAmount: null,
      recipientAmount: 117250,
    });
    expect(isCompleteLivePublicQuote(row!)).toBe(false);
    // Rejects mismatched currency payload
    const wrong = vi.fn<typeof fetch>(async () => Response.json({
      status: { code: "OK" },
      body: { rate: 117.25, from: "EUR", to: "USD" },
    }));
    expect(await profeePublicPrice(deRs, wrong, now)).toBeNull();
  });

  it("bypasses shared TTL cache on explicit fresh refresh after the coalesce window", async () => {
    clearSharedCache();
    vi.useFakeTimers();
    try {
      vi.setSystemTime(new Date("2026-12-19T00:00:00Z"));
      let calls = 0;
      const load = async () => ++calls;

      expect(await shared("test:fresh-key", 60_000, load, false)).toBe(1);
      // Within 60s TTL, non-fresh call returns cached value
      vi.advanceTimersByTime(10_000);
      expect(await shared("test:fresh-key", 60_000, load, false)).toBe(1);
      // Explicit fresh refresh after 3s coalesce window refetches live data
      expect(await shared("test:fresh-key", 60_000, load, true)).toBe(2);
      // Immediate double-click within 3s still coalesces
      vi.advanceTimersByTime(1_000);
      expect(await shared("test:fresh-key", 60_000, load, true)).toBe(2);
    } finally {
      vi.useRealTimers();
      clearSharedCache();
    }
  });

  it("supports expanded Western Union origins/destinations, USD disambiguation, Paysend DZ, MoneyMatch KHR, Sendwave UZ, TransferGo IS, and Profee BWP", async () => {
    // 1. Western Union: BR -> IN (new BRL origin) + USD receive -> IN (still resolves origin US despite PA:USD) + GBP -> USD unscoped (still resolves US)
    const wuFetcher = vi.fn<typeof fetch>(async (_url, init) => {
      const body = JSON.parse(String(init?.body));
      const { cty_iso2_ext: orig, curr_iso3: fromCcy, send_amount: amt } = body.sender;
      const { cty_iso2: dest, curr_iso3: toCcy } = body.receiver;
      if (orig === "BR" && dest === "IN" && fromCcy === "BRL" && toCcy === "INR") {
        return Response.json({ services_groups: [{ service: "500", service_name: "Direct to Bank", pay_groups: [{ fund_in: "BT", fx_rate: 16.1, send_amount: amt, receive_amount: amt * 16.1, gross_fee: 15 }] }] });
      }
      if (orig === "US" && dest === "AL" && fromCcy === "USD" && toCcy === "ALL") {
        return Response.json({ services_groups: [{ service: "500", service_name: "Direct to Bank", pay_groups: [{ fund_in: "AC", fx_rate: 80.4, send_amount: amt, receive_amount: amt * 80.4, gross_fee: 0.99 }] }] });
      }
      if (orig === "US" && dest === "IN" && fromCcy === "USD" && toCcy === "INR") {
        return Response.json({ services_groups: [{ service: "500", service_name: "Direct to Bank", pay_groups: [{ fund_in: "AC", fx_rate: 86.2, send_amount: amt, receive_amount: amt * 86.2, gross_fee: 1.99 }] }] });
      }
      if (orig === "GB" && dest === "US" && fromCcy === "GBP" && toCcy === "USD") {
        return Response.json({ services_groups: [{ service: "500", service_name: "Direct to Bank", pay_groups: [{ fund_in: "BT", fx_rate: 1.26, send_amount: amt, receive_amount: amt * 1.26, gross_fee: 1.9 }] }] });
      }
      return new Response(null, { status: 404 });
    });

    const wuBrIn = await westernUnionPublicPrice({
      sourceCurrency: "BRL", destinationCurrency: "INR", destinationCountry: "IN", amount: 1000,
      context: { profile: "personal", purpose: "personal", direction: "send", country: "BR" },
    }, wuFetcher, now);
    expect(wuBrIn).toMatchObject({ providerSlug: "western-union", senderCountry: "BR", feeAmount: 15, feeCurrency: "BRL" });
    expect(isCompleteLivePublicQuote(wuBrIn!)).toBe(true);

    const wuUsAl = await westernUnionPublicPrice({
      sourceCurrency: "USD", destinationCurrency: "ALL", destinationCountry: "AL", amount: 1000,
      context: { profile: "personal", purpose: "personal", direction: "send", country: "US" },
    }, wuFetcher, now);
    expect(wuUsAl).toMatchObject({ providerSlug: "western-union", senderCountry: "US", feeAmount: 0.99 });
    expect(isCompleteLivePublicQuote(wuUsAl!)).toBe(true);

    const wuUsdReceiveIn = await westernUnionPublicPrice({
      sourceCurrency: "USD", destinationCurrency: "INR", destinationCountry: "IN", amount: 1000,
      context: { profile: "personal", purpose: "personal", direction: "receive", country: "IN" },
    }, wuFetcher, now);
    expect(wuUsdReceiveIn).toMatchObject({ providerSlug: "western-union", senderCountry: "US" });

    const wuGbUsdUnscoped = await westernUnionPublicPrice({
      sourceCurrency: "GBP", destinationCurrency: "USD", amount: 1000,
      context: { profile: "personal", purpose: "personal", direction: "send", country: "GB" },
    }, wuFetcher, now);
    expect(wuGbUsdUnscoped).toMatchObject({ providerSlug: "western-union", senderCountry: "GB" });

    // 2. Paysend GB -> DZ (DZD)
    const psFetcher = vi.fn<typeof fetch>(async () => Response.json({
      _extra: { calculator: { transaction: {
        amountToBeDebited: "1000.00", amountToBeCredited: "177292.30",
        currencyToBeDebited: "GBP", currencyToBeCredited: "DZD",
        conversionRate: "177.2923", commissionAmount: "1.00", commissionCurrency: "GBP",
      } } },
    }));
    const psRow = await paysendPublicPrice({
      sourceCurrency: "GBP", destinationCurrency: "DZD", destinationCountry: "DZ", amount: 1000,
      context: { profile: "personal", purpose: "personal", direction: "send", country: "GB" },
    }, psFetcher, now);
    expect(psRow).toMatchObject({ providerSlug: "paysend", senderCountry: "GB", feeAmount: 1 });
    expect(isCompleteLivePublicQuote(psRow!)).toBe(true);

    // 3. MoneyMatch MY -> KHR (business)
    const mmFetcher = vi.fn<typeof fetch>(async (url) =>
      String(url).includes("/utility/rate/") ? new Response("951.39") : new Response("8"));
    const mmRow = await moneyMatchPublicPrice({
      sourceCurrency: "MYR", destinationCurrency: "KHR", destinationCountry: "KH", amount: 1000,
      context: { profile: "business", purpose: "services", direction: "send", country: "MY" },
    }, mmFetcher, now);
    expect(mmRow).toMatchObject({ providerSlug: "moneymatch", feeAmount: 8, feeCurrency: "MYR" });
    expect(isCompleteLivePublicQuote(mmRow!)).toBe(true);

    // 4. Sendwave US -> UZ (UZS)
    const swFetcher = vi.fn<typeof fetch>(async () => Response.json({
      effectiveExchangeRate: "11945.39", effectiveSendAmount: "1000.00", effectiveFeeAmount: "0.00",
      payAmount: "1000.00", receiveAmount: "11945390.00", campaignsApplied: [], sendBonusAmount: "0",
    }));
    const swRow = await sendwavePublicPrice({
      sourceCurrency: "USD", destinationCurrency: "UZS", destinationCountry: "UZ", amount: 1000,
      context: { profile: "personal", purpose: "personal", direction: "send", country: "US" },
    }, swFetcher, now);
    expect(swRow).toMatchObject({ providerSlug: "sendwave", feeAmount: 0, rate: 11945.39 });
    expect(isCompleteLivePublicQuote(swRow!)).toBe(true);

    // 5. TransferGo IS -> IN (ISK origin)
    const tgFetcher = vi.fn<typeof fetch>(async () => Response.json({
      options: [{
        code: "bank-standard", isDefault: true, availability: { isAvailable: true },
        rate: { value: "0.71393" }, fee: { value: "0" }, sendingAmount: { value: "50000" }, receivingAmount: { value: "35696.5" },
      }],
    }));
    const tgRow = await transferGoPublicPrice({
      sourceCurrency: "ISK", destinationCurrency: "INR", destinationCountry: "IN", amount: 50000,
      context: { profile: "personal", purpose: "personal", direction: "send", country: "IS" },
    }, tgFetcher, now);
    expect(tgRow).toMatchObject({ providerSlug: "transfergo", senderCountry: "IS", recipientAmount: 35696.5 });
    expect(isCompleteLivePublicQuote(tgRow!)).toBe(true);

    // 6. Profee DE -> BWP (new African currency)
    const pfFetcher = vi.fn<typeof fetch>(async () => Response.json({ status: { code: "OK" }, body: { rate: 15.41, from: "EUR", to: "BWP" } }));
    const pfRow = await profeePublicPrice({
      sourceCurrency: "EUR", destinationCurrency: "BWP", destinationCountry: "BW", amount: 1000,
      context: { profile: "personal", purpose: "personal", direction: "send", country: "DE" },
    }, pfFetcher, now);
    expect(pfRow).toMatchObject({ providerSlug: "profee", feeAmount: null, recipientAmount: 15410 });
  });
});
