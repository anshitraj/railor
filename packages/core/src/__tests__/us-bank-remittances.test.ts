import { describe, expect, it, vi } from "vitest";
import { comparePrices, type PriceCheckInput } from "../pricing.js";
import { ofxPublicPrice, remitlyPublicPrice, usBankRemittanceRows, worldRemitPublicPrice, xoomPublicPrice } from "../public-pricing/us-bank-remittances.js";

const now = new Date("2026-11-19T20:00:00Z");
const input: PriceCheckInput = {
  sourceCurrency: "USD", destinationCurrency: "SGD", destinationCountry: "SG", amount: 1000,
  context: { country: "IN", profile: "personal", direction: "receive", purpose: "personal", paymentMethod: "local_bank" },
};
const money = (amount: string, currencyCode: string) => ({ rawValue: amount, currencyCode });

function providerFetch(destinationCountry = "SG", method = "ACH") {
  return vi.fn<typeof fetch>(async (url, options) => {
    if (String(url).startsWith("https://www.xoom.com/singapore/")) {
      return new Response(null, { headers: { "set-cookie": "CSRF=guest-session; Secure; Path=/" } });
    }
    if (String(url).endsWith("/wapi/guest-app/remittance")) {
      expect(new Headers(options?.headers).get("cookie")).toBe("CSRF=guest-session");
      return Response.json({
        sourceCurrency: "USD", destinationCurrency: "SGD", destinationCountry,
        quote: { pricing: [{
          paymentType: { type: method }, disbursementType: "DEPOSIT",
          sendAmount: money("1000.00", "USD"), receiveAmount: money("1253.30", "SGD"),
          feeAmount: money("4.99", "USD"), fxRate: { rate: "1.2533" }, tags: [{ type: "BEST_RATE" }],
        }] },
      });
    }
    return new Response(null, { status: 503 });
  });
}

describe("US bank-funded remittances", () => {
  it("shows checked prices before a 6.5 second straggler, then includes the late quote without refetching", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(now);
    try {
      const fetcher = vi.fn<typeof fetch>(async url => {
        if (String(url).endsWith("/v3/quotes")) return Response.json({
          rate: 90, sourceCurrency: "USD", expirationTime: new Date(+now + 60_000).toISOString(),
          paymentOptions: [{ payIn: "BANK_TRANSFER", payOut: "BANK_TRANSFER", sourceAmount: 1000, targetAmount: 89550, fee: { total: 5 } }],
        });
        if (String(url).startsWith("https://api.ofx.com/")) {
          await new Promise(resolve => setTimeout(resolve, 6500));
          return Response.json({ CustomerRate: 89, CustomerAmount: 89000, Fee: 0, DeliveryCountry: "India" });
        }
        return new Response(null, { status: 503 });
      });
      const deliver = vi.fn();
      const complete = comparePrices({ ...input, destinationCountry: "IN", destinationCurrency: "INR" }, {
        fetcher, firstPrices: { deliver },
      });
      await vi.advanceTimersByTimeAsync(100);
      expect(deliver).toHaveBeenCalledOnce();
      const first = deliver.mock.calls[0]![0];
      expect(first.rows).toEqual([expect.objectContaining({ providerSlug: "wise", recipientAmount: 89550, feeAmount: 5, shortfall: null })]);
      await vi.advanceTimersByTimeAsync(6400);
      const result = await complete;
      expect(result.rows.some(row => row.providerSlug === "ofx")).toBe(true);
      expect(result.rows.find(row => row.providerSlug === "wise" && row.basis === "live_public")).toMatchObject({ recipientAmount: 89550, feeAmount: 5 });
      expect(fetcher.mock.calls.filter(([url]) => String(url).endsWith("/v3/quotes"))).toHaveLength(1);
    } finally {
      vi.useRealTimers();
    }
  });

  it("includes a sub-second OFX Corporate response in the initial business send check", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(now);
    try {
      const fetcher = vi.fn<typeof fetch>(async url => {
        if (!String(url).includes("/OFX/spotrate/Corporate/USD/EUR/1000")) return new Response(null, { status: 503 });
        await new Promise(resolve => setTimeout(resolve, 800));
        return Response.json({ CustomerRate: 0.9, CustomerAmount: 900, Fee: 0 });
      });
      const deferPublicQuote = vi.fn();
      const first = comparePrices({
        ...input, destinationCurrency: "EUR", destinationCountry: "DE",
        context: { profile: "business", country: "US", direction: "send", purpose: "services" },
      }, { fetcher, deferPublicQuote });
      await vi.advanceTimersByTimeAsync(800);
      expect((await first).rows.find(row => row.providerSlug === "ofx")).toMatchObject({
        basis: "live_public", partial: true, costComplete: false, recipientAmount: 900,
      });
      expect(deferPublicQuote).not.toHaveBeenCalled();
    } finally {
      vi.useRealTimers();
    }
  });

  it.each([
    ["personal", "send", 180],
    ["business", "receive", 180],
    ["business", "send", 1_200],
  ] as const)("bounds the OFX wait for %s %s and reuses late quotes on matching refresh", async (profile, direction, deadline) => {
    vi.useFakeTimers();
    vi.setSystemTime(now);
    const { clearSharedCache } = await import("../public-pricing/shared-cache.js");
    clearSharedCache();
    try {
      const check: PriceCheckInput = {
        ...input, destinationCurrency: "INR", destinationCountry: "IN",
        context: { profile, country: direction === "send" ? "US" : "IN", direction, purpose: profile === "personal" ? "personal" : "services", paymentMethod: "local_bank" },
      };
      let finish!: (response: Response) => void;
      const pending = new Promise<Response>(resolve => { finish = resolve; });
      const fetcher = vi.fn<typeof fetch>(async url => String(url).startsWith("https://api.ofx.com/") ? pending : new Response(null, { status: 503 }));
      vi.stubGlobal("fetch", fetcher);
      const deferPublicQuote = vi.fn<(pending: Promise<void>) => void>();
      const deps = { deferPublicQuote, fallbackFetcher: fetcher };
      const first = comparePrices(check, deps);
      await vi.advanceTimersByTimeAsync(deadline - 1);
      expect(deferPublicQuote).not.toHaveBeenCalled();
      await vi.advanceTimersByTimeAsync(1);
      const initial = await first;
      expect(initial.rows.some(row => row.providerSlug === "ofx" && row.basis === "live_public")).toBe(false);
      expect(initial.unavailable).toContainEqual(expect.objectContaining({ providerSlug: "ofx", reason: expect.stringContaining("pending") }));
      expect(deferPublicQuote).toHaveBeenCalledOnce();
      const repeat = await comparePrices(check, deps);
      expect(repeat.rows.some(row => row.providerSlug === "ofx" && row.basis === "live_public")).toBe(false);
      finish(Response.json({ CustomerRate: 88.9741, CustomerAmount: 88_974.10, Fee: 5, DeliveryCountry: "India" }));
      await deferPublicQuote.mock.calls[0]![0];
      const refreshed = await comparePrices(check, deps);
      expect(refreshed.rows.filter(row => row.providerSlug === "ofx")).toEqual([expect.objectContaining({
        rate: 88.9741, recipientAmount: 88_529.23, feeAmount: 5, observedAt: now.toISOString(), partial: true,
      })]);
      expect(fetcher.mock.calls.filter(([url]) => String(url).startsWith("https://api.ofx.com/"))).toHaveLength(1);
    } finally {
      clearSharedCache();
      vi.unstubAllGlobals();
      vi.useRealTimers();
    }
  });

  it("reads the OFX US calculator for the requested INR amount and preserves unknown funding charges", async () => {
    const fetcher: typeof fetch = async url => String(url) === "https://api.ofx.com/PublicSite.ApiService/OFX/spotrate/Individual/USD/INR/1000"
      ? Response.json({ CustomerRate: 88.9741, CustomerAmount: 88_974.10, Fee: 5, DeliveryCountry: "India" })
      : new Response(null, { status: 404 });
    expect(await ofxPublicPrice({ ...input, destinationCurrency: "INR", destinationCountry: "IN" }, fetcher, now)).toMatchObject({
      providerSlug: "ofx", rate: 88.9741, recipientAmount: 88_529.23, feeAmount: 5, partial: true, costComplete: false,
    });
  });

  it("reads WorldRemit's calculator for a bank deposit before funding is selected", async () => {
    const fetcher: typeof fetch = async (url, options) => {
      if (String(url) !== "https://api.worldremit.com/graphql") return new Response(null, { status: 404 });
      expect(JSON.parse(String(options?.body)).variables).toEqual({
        amount: 1000, sendCountry: "US", sendCurrency: "USD", receiveCountry: "IN", receiveCurrency: "INR",
      });
      return Response.json({ data: { createCalculation: { errors: [], calculation: {
        id: null, send: { currency: "USD", amount: 1000 }, receive: { currency: "INR", amount: 92_156 },
        rounding: { receiveRoundingSeed: 1 }, exchangeRate: { value: 92.1557, crossedOutValue: null },
        informativeSummary: { fee: { value: { amount: 0.99, currency: "USD" } }, discount: null, appliedPromotions: null, totalToPay: { amount: 1000.99 } },
      } } } });
    };
    let release!: () => void;
    const slow = new Promise<void>(resolve => { release = resolve; });
    const preview = vi.fn();
    const complete = usBankRemittanceRows("INR", 1000, async (url, options) => {
      if (!String(url).includes("worldremit.com")) await slow;
      return fetcher(url, options);
    }, now, preview);
    try {
      await vi.waitFor(() => expect(preview).toHaveBeenCalledWith(expect.objectContaining({
        providerSlug: "world-remit", recipientAmount: 92_064.77, feeAmount: 0.99,
      })));
    } finally {
      release();
    }
    expect(await complete).toEqual([expect.objectContaining({
      providerSlug: "world-remit", recipientAmount: 92_064.77, feeAmount: 0.99, partial: true, costComplete: false,
      observedMethods: { payIn: "", payOut: "Bank deposit" },
    })]);
  });

  it("keeps the Cameroon USD to XAF total past the promotion cap with an unspecified delivery method", async () => {
    const fetcher: typeof fetch = async url => String(url).includes("remitly.com") ? Response.json({ estimate: {
      conduit: { source_country: "USA", target_country: "CMR", source_currency: { alpha3: "USD" }, target_currency: { alpha3: "XAF" } },
      pay_in_method: "BANK", pay_out_method: "", send_amount: "1000.00", receive_amount: "591020.00", total_charge_amount: "1000.00",
      exchange_rate: { base_rate: "585.10", capped_promotional_exchange_rate_amount: "500.00", promotional_exchange_rate: "596.94" },
      fee: { total_fee_amount: "0.00" }, discount: null, tax_details: null,
    } }) : new Response(null, { status: 404 });
    expect(await usBankRemittanceRows("XAF", 1000, fetcher, now)).toEqual([expect.objectContaining({
      providerSlug: "remitly", recipientAmount: 591020, feeAmount: 0,
      publicOffer: expect.objectContaining({ payoutMethod: "Confirm payout method at checkout" }),
    })]);
  });

  it("keeps Remitly's bank-funded quote across the welcome-rate cap with Brazil tax and discount", async () => {
    const fetcher: typeof fetch = async url => {
      if (!String(url).includes("remitly.com")) return new Response(null, { status: 404 });
      return Response.json({ estimate: {
        conduit: { source_country: "USA", target_country: "BRA", source_currency: { alpha3: "USD" }, target_currency: { alpha3: "BRL" } },
        pay_in_method: "BANK", pay_out_method: "BANK_DEPOSIT", send_amount: "1000.00",
        receive_amount: "5988.08", total_charge_amount: "1003.89",
        exchange_rate: { base_rate: "5.8536", capped_promotional_exchange_rate_amount: "750.00", promotional_exchange_rate: "6.0329" },
        fee: { total_fee_amount: "3.99" }, discount: { fee_discount_amount: "3.99", send_discount_amount: "0.00" },
        tax_details: [{ amount: "3.89", type: "IOF" }],
      } });
    };
    const rows = await usBankRemittanceRows("BRL", 1000, fetcher, now);
    expect(rows).toEqual([expect.objectContaining({
      providerSlug: "remitly", recipientAmount: 5964.79, feeAmount: 3.89,
      publicOffer: expect.objectContaining({ standardRate: 5.8536, standardFee: 7.88 }),
      feeItems: [
        { label: "Provider fee", amount: 3.99 },
        { label: "Fee discount", amount: -3.99 },
        { label: "IOF", amount: 3.89, tax: true },
      ],
      taxIncluded: true, taxNote: expect.stringContaining("3.89 IOF"), partial: true,
    })]);
  });

  it("uses the disabled anonymous INR bank amount only as a conditional reference for a sender in India", async () => {
    const fetcher: typeof fetch = async (url, options) => {
      if (!String(url).includes("/v3/quotes")) return new Response(null, { status: 404 });
      const { sourceAmount } = JSON.parse(String(options?.body));
      return Response.json({ sourceCurrency: "INR", rate: 0.01, paymentOptions: [
        { payIn: "BANK_TRANSFER", payOut: "BANK_TRANSFER", sourceAmount, targetAmount: 987, disabled: true, fee: { total: 1300 } },
        { payIn: "BALANCE", payOut: "BANK_TRANSFER", sourceAmount, targetAmount: 988, disabled: true, fee: { total: 1200 } },
      ] });
    };
    const result = await comparePrices({ sourceCurrency: "INR", destinationCurrency: "USD", amount: 100000, context: { country: "IN", profile: "personal", direction: "send", purpose: "personal", paymentMethod: "local_bank" } }, { fetcher, now });
    expect(result.rows.find(row => row.providerSlug === "wise")).toMatchObject({
      recipientAmount: 987, feeAmount: 1300, partial: true, costComplete: false, source: { url: "https://wise.com/in/send-money/send-money-to-the-usa" },
    });
  });

  it("keeps the exact bank-funded SGD reference in the local-bank view without ranking it", async () => {
    const result = await comparePrices(input, { fetcher: providerFetch(), now });
    expect(result.rows).toEqual(expect.arrayContaining([expect.objectContaining({
      providerSlug: "xoom", recipientAmount: 1247.05, feeAmount: 4.99,
      partial: true, costComplete: false, shortfall: null,
    })]));
    expect(result.rows.find(row => row.providerSlug === "xoom")?.publicOffer).toBeUndefined();
  });

  it("rejects a response priced for another country or funding method", async () => {
    for (const fetcher of [providerFetch("IN"), providerFetch("SG", "CARD")]) {
      const result = await comparePrices(input, { fetcher, now });
      expect(result.rows.some(row => row.providerSlug === "xoom")).toBe(false);
    }
  });

  it("skips personal quote sources for business and wire-transfer requests", async () => {
    for (const context of [{ ...input.context!, profile: "business" as const, purpose: "services" as const },
      { ...input.context!, paymentMethod: "wire" as const }]) {
      const fetcher = providerFetch();
      await comparePrices({ ...input, context }, { fetcher, now });
      expect(fetcher.mock.calls.some(([url]) => String(url).includes("xoom.com"))).toBe(false);
    }
  });

  it("accepts Xoom's documented payout shape with local rounding and preserves the funding fee", async () => {
    const fetcher = vi.fn<typeof fetch>(async (url, options) => {
      if (String(url).includes("remitly.com")) return new Response(null, { status: 404 });
      if (String(url).includes("/vietnam/send-money")) return new Response(null, { headers: { "set-cookie": "CSRF=guest-session; Secure; Path=/" } });
      expect(JSON.parse(String(options?.body)).variables).toMatchObject({ destinationCountry: "VN", destinationCurrency: "VND", amount: "1000" });
      return Response.json({
        sourceCurrency: "USD", destinationCurrency: "VND", destinationCountry: "VN", validations: [],
        quote: { pricing: [{
          paymentType: { type: "ACH" }, disbursementType: "DEPOSIT",
          sendAmount: money("1000.00", "USD"), receiveAmount: money("24955300.00", "VND"),
          feeAmount: money("2.99", "USD"), fxRate: { rate: "24955.3388" }, tags: [{ type: "BEST_RATE" }],
        }] },
      });
    });
    const rows = await usBankRemittanceRows("VND", 1000, fetcher, now);
    expect(rows).toEqual([expect.objectContaining({ providerSlug: "xoom", recipientAmount: 24880683.54, feeAmount: 2.99, partial: true })]);
    expect(fetcher.mock.calls.filter(([u]) => String(u).includes("xoom.com"))).toHaveLength(2);
  });

  it("omits an amount-specific Xoom payout the provider marks unavailable", async () => {
    const fetcher = vi.fn<typeof fetch>(async (url) => String(url).includes("remitly.com")
      ? new Response(null, { status: 404 })
      : String(url).includes("/kenya/send-money")
      ? new Response(null, { headers: { "set-cookie": "CSRF=guest-session; Secure; Path=/" } })
      : Response.json({
        sourceCurrency: "USD", destinationCurrency: "KES", destinationCountry: "KE",
        quote: { pricing: [{
          paymentType: { type: "ACH" }, disbursementType: "DEPOSIT",
          sendAmount: money("1000.00", "USD"), receiveAmount: money("124975.00", "KES"),
          feeAmount: money("2.99", "USD"), fxRate: { rate: "124.975" }, validations: [{ code: "unsupportedAmount" }],
        }] },
      }));
    expect(await usBankRemittanceRows("KES", 1000, fetcher, now)).toEqual([]);
  });

  it("reads OFX and WorldRemit public calculators across multi-country non-US corridors", async () => {
    const ofxFetcher: typeof fetch = async (url) => String(url) === "https://api.ofx.com/PublicSite.ApiService/OFX/spotrate/Individual/GBP/INR/1000"
      ? Response.json({ CustomerRate: 112.4, CustomerAmount: 112400, Fee: 0, DeliveryCountry: "India" })
      : new Response(null, { status: 404 });
    const gbIn: PriceCheckInput = {
      sourceCurrency: "GBP", destinationCurrency: "INR", destinationCountry: "IN", amount: 1000,
      context: { profile: "personal", purpose: "personal", direction: "send", country: "GB", paymentMethod: "local_bank" },
    };
    expect(await ofxPublicPrice(gbIn, ofxFetcher, now)).toMatchObject({ providerSlug: "ofx", recipientAmount: 112400, feeAmount: 0, partial: true });

    const wrFetcher: typeof fetch = async (url, options) => {
      expect(String(url)).toBe("https://api.worldremit.com/graphql");
      expect(JSON.parse(String(options?.body)).variables).toEqual({
        amount: 500, sendCountry: "GB", sendCurrency: "GBP", receiveCountry: "NG", receiveCurrency: "NGN",
      });
      return Response.json({ data: { createCalculation: { errors: [], calculation: {
        id: null, send: { currency: "GBP", amount: 500 }, receive: { currency: "NGN", amount: 985000 },
        rounding: { receiveRoundingSeed: 1 }, exchangeRate: { value: 1970, crossedOutValue: null },
        informativeSummary: { fee: { value: { amount: 2.99, currency: "GBP" } }, discount: null, appliedPromotions: null, totalToPay: { amount: 502.99 } },
      } } } });
    };
    const gbNg: PriceCheckInput = {
      sourceCurrency: "GBP", destinationCurrency: "NGN", destinationCountry: "NG", amount: 500,
      context: { profile: "personal", purpose: "personal", direction: "send", country: "GB", paymentMethod: "transfer_service" },
    };
    expect(await worldRemitPublicPrice(gbNg, wrFetcher, now)).toMatchObject({ providerSlug: "world-remit", recipientAmount: 979109.7, feeAmount: 2.99, partial: true });

    const remitlyFetcher: typeof fetch = async (url) => {
      expect(String(url)).toContain("conduit=GBR%3AGBP-IND%3AINR");
      return Response.json({
        estimate: {
          conduit: {
            source_country: "GBR", target_country: "IND",
            source_currency: { alpha3: "GBP" }, target_currency: { alpha3: "INR" },
          },
          pay_in_method: "DEBIT", pay_out_method: "BANK_DEPOSIT",
          send_amount: "1000.00", receive_amount: "120500.00", total_charge_amount: "1000.00",
          exchange_rate: { base_rate: "120.50", promotional_exchange_rate: null, capped_promotional_exchange_rate_amount: null },
          fee: { total_fee_amount: "0.00" }, discount: null, tax_details: null,
        },
      });
    };
    expect(await remitlyPublicPrice(gbIn, remitlyFetcher, now)).toMatchObject({
      providerSlug: "remitly", recipientAmount: 120500, feeAmount: 0, feeCurrency: "GBP", rate: 120.5, partial: true,
    });
  });

  it("handles Remitly null fee_discount_amount + first-transfer send discount (USD->PKR)", async () => {
    const fetcher: typeof fetch = async (url) => String(url).includes("remitly.com")
      ? Response.json({
        estimate: {
          conduit: { source_country: "USA", target_country: "PAK", source_currency: { alpha3: "USD" }, target_currency: { alpha3: "PKR" } },
          pay_in_method: "BANK", pay_out_method: "BANK_DEPOSIT",
          send_amount: "1000.00", receive_amount: "279500.00", total_charge_amount: "980.00",
          exchange_rate: { base_rate: "279.50", promotional_exchange_rate: null, capped_promotional_exchange_rate_amount: null },
          fee: { total_fee_amount: "0.00" },
          discount: { fee_discount_amount: null, send_discount_amount: "20.00" },
          tax_details: null,
        },
      })
      : new Response(null, { status: 404 });
    const rows = await usBankRemittanceRows("PKR", 1000, fetcher, now);
    expect(rows).toEqual([expect.objectContaining({
      providerSlug: "remitly", recipientAmount: 279500, feeAmount: 0, rate: 279.5, partial: true,
      publicOffer: expect.objectContaining({ kind: "first_transfer", checkoutCredit: 20 }),
    })]);
  });

  it("queries OFX Corporate endpoint for business profiles", async () => {
    const ofxFetcher = vi.fn<typeof fetch>(async (url) => String(url) === "https://api.ofx.com/PublicSite.ApiService/OFX/spotrate/Corporate/USD/INR/5000"
      ? Response.json({ CustomerRate: 91.8, CustomerAmount: 459000, Fee: 0, DeliveryCountry: "India", DeliveryTime: 2 })
      : new Response(null, { status: 404 }));
    const bizIn: PriceCheckInput = {
      sourceCurrency: "USD", destinationCurrency: "INR", destinationCountry: "IN", amount: 5000,
      context: { profile: "business", purpose: "services", direction: "send", country: "US", paymentMethod: "local_bank" },
    };
    const row = await ofxPublicPrice(bizIn, ofxFetcher, now);
    expect(row).toMatchObject({ providerSlug: "ofx", recipientAmount: 459000, feeAmount: 0, delivery: "1–2 business days", partial: true });
    expect(row?.providerName).toContain("Business");
  });

  it("reads multi-origin Xoom quotes for non-US senders (GB->PK bank deposit)", async () => {
    const fetcher = vi.fn<typeof fetch>(async (url, options) => {
      if (String(url).startsWith("https://www.xoom.com/pakistan/send-money?locale=en-gb")) {
        return new Response(null, { headers: { "set-cookie": "CSRF=gb-session; Secure; Path=/" } });
      }
      if (String(url).endsWith("/wapi/guest-app/remittance")) {
        const body = JSON.parse(String(options?.body));
        expect(body.variables).toMatchObject({ sourceCurrency: "GBP", destinationCountry: "PK", destinationCurrency: "PKR" });
        return Response.json({
          sourceCurrency: "GBP", destinationCurrency: "PKR", destinationCountry: "PK",
          quote: { pricing: [{
            paymentType: { type: "DEBIT_CARD" }, disbursementType: "DEPOSIT",
            sendAmount: money("1000.00", "GBP"), receiveAmount: money("366000.00", "PKR"),
            feeAmount: money("0.00", "GBP"), fxRate: { rate: "366.00" }, tags: [],
          }] },
        });
      }
      return new Response(null, { status: 404 });
    });
    const gbPk: PriceCheckInput = {
      sourceCurrency: "GBP", destinationCurrency: "PKR", destinationCountry: "PK", amount: 1000,
      context: { profile: "personal", purpose: "personal", direction: "send", country: "GB", paymentMethod: "local_bank" },
    };
    expect(await xoomPublicPrice(gbPk, fetcher, now)).toMatchObject({
      providerSlug: "xoom", recipientAmount: 366000, feeAmount: 0, feeCurrency: "GBP", partial: true,
    });
  });

  it("supports expanded global Remitly JP->AE and OFX JP->AED corridors", async () => {
    const remFetcher = vi.fn<typeof fetch>(async (url) => {
      expect(String(url)).toContain("conduit=JPN%3AJPY-ARE%3AAED");
      return Response.json({
        estimate: {
          conduit: {
            source_country: "JPN", target_country: "ARE",
            source_currency: { alpha3: "JPY" }, target_currency: { alpha3: "AED" },
          },
          pay_in_method: "BANK", pay_out_method: "BANK_DEPOSIT",
          send_amount: "10000", receive_amount: "219.50", total_charge_amount: "10340",
          exchange_rate: { base_rate: "0.02195" },
          fee: { total_fee_amount: "340" },
        },
      });
    });
    const jpAe: PriceCheckInput = {
      sourceCurrency: "JPY", destinationCurrency: "AED", destinationCountry: "AE", amount: 10000,
      context: { profile: "personal", purpose: "personal", direction: "send", country: "JP", paymentMethod: "local_bank" },
    };
    expect(await remitlyPublicPrice(jpAe, remFetcher, now)).toMatchObject({
      providerSlug: "remitly", senderCountry: "JP", feeAmount: 340, feeCurrency: "JPY", recipientAmount: 212.04,
    });

    const ofxFetcher = vi.fn<typeof fetch>(async (url) => String(url) === "https://api.ofx.com/PublicSite.ApiService/OFX/spotrate/Corporate/JPY/AED/10000"
      ? Response.json({ CustomerRate: 0.021886, CustomerAmount: 218.86, Fee: 1500, DeliveryTime: 1 })
      : new Response(null, { status: 404 }));
    expect(await ofxPublicPrice({
      sourceCurrency: "JPY", destinationCurrency: "AED", destinationCountry: "AE", amount: 10000,
      context: { profile: "business", purpose: "services", direction: "send", country: "JP", paymentMethod: "local_bank" },
    }, ofxFetcher, now)).toMatchObject({
      providerSlug: "ofx", senderCountry: "JP", feeAmount: 1500, feeCurrency: "JPY", recipientAmount: 186.03,
    });
  });

  it("supports expanded emerging Remitly/Xoom corridors, representative EUR receive origins, and unscoped USD fallback", async () => {
    // 1. Remitly EUR receive -> BO (BOB) resolves via representative Eurozone origin DE
    const remEurBoFetcher = vi.fn<typeof fetch>(async (url) => {
      expect(String(url)).toContain("conduit=DEU%3AEUR-BOL%3ABOB");
      return Response.json({
        estimate: {
          conduit: { source_country: "DEU", target_country: "BOL", source_currency: { alpha3: "EUR" }, target_currency: { alpha3: "BOB" } },
          pay_in_method: "BANK", pay_out_method: "BANK_DEPOSIT",
          send_amount: "1000.00", receive_amount: "12100.00", total_charge_amount: "1001.99",
          exchange_rate: { base_rate: "12.10" },
          fee: { total_fee_amount: "1.99" },
        },
      });
    });
    const remEurBo = await remitlyPublicPrice({
      sourceCurrency: "EUR", destinationCurrency: "BOB", destinationCountry: "BO", amount: 1000,
      context: { profile: "personal", purpose: "personal", direction: "receive", country: "BO" },
    }, remEurBoFetcher, now);
    expect(remEurBo).toMatchObject({ providerSlug: "remitly", senderCountry: "DE", feeAmount: 1.99, feeCurrency: "EUR" });
    expect(remEurBo?.notes.some((n) => n.includes("Germany (DE)"))).toBe(true);

    // 2. Remitly unscoped GBP -> USD still resolves cleanly to US despite EC/SV/PA/ZW USD targets
    const remGbUsdFetcher = vi.fn<typeof fetch>(async (url) => {
      expect(String(url)).toContain("conduit=GBR%3AGBP-USA%3AUSD");
      return Response.json({
        estimate: {
          conduit: { source_country: "GBR", target_country: "USA", source_currency: { alpha3: "GBP" }, target_currency: { alpha3: "USD" } },
          pay_in_method: "BANK", pay_out_method: "BANK_DEPOSIT",
          send_amount: "1000.00", receive_amount: "1260.00", total_charge_amount: "1002.99",
          exchange_rate: { base_rate: "1.26" },
          fee: { total_fee_amount: "2.99" },
        },
      });
    });
    expect(await remitlyPublicPrice({
      sourceCurrency: "GBP", destinationCurrency: "USD", amount: 1000,
      context: { profile: "personal", purpose: "personal", direction: "send", country: "GB" },
    }, remGbUsdFetcher, now)).toMatchObject({ providerSlug: "remitly", senderCountry: "GB", feeAmount: 2.99 });

    // 3. Xoom EUR receive -> BO (BOB) resolves via representative Eurozone origin DE
    const xoomFetcher = vi.fn<typeof fetch>(async (url, options) => {
      if (String(url).startsWith("https://www.xoom.com/bolivia/send-money?locale=en-de")) {
        return new Response(null, { headers: { "set-cookie": "CSRF=de-session; Secure; Path=/" } });
      }
      if (String(url).endsWith("/wapi/guest-app/remittance")) {
        const body = JSON.parse(String(options?.body));
        expect(body.variables).toMatchObject({ sourceCurrency: "EUR", destinationCountry: "BO", destinationCurrency: "BOB" });
        return Response.json({
          sourceCurrency: "EUR", destinationCurrency: "BOB", destinationCountry: "BO",
          quote: { pricing: [{
            paymentType: { type: "DEBIT_CARD" }, disbursementType: "PICKUP",
            sendAmount: money("1000.00", "EUR"), receiveAmount: money("12200.00", "BOB"),
            feeAmount: money("2.99", "EUR"), fxRate: { rate: "12.20" }, tags: [],
          }] },
        });
      }
      return new Response(null, { status: 404 });
    });
    const xoomRow = await xoomPublicPrice({
      sourceCurrency: "EUR", destinationCurrency: "BOB", destinationCountry: "BO", amount: 1000,
      context: { profile: "personal", purpose: "personal", direction: "receive", country: "BO" },
    }, xoomFetcher, now);
    expect(xoomRow).toMatchObject({ providerSlug: "xoom", senderCountry: "DE", feeAmount: 2.99, feeCurrency: "EUR" });
    expect(xoomRow?.notes.some((n) => n.includes("Germany (DE)"))).toBe(true);

    // 4. WorldRemit EUR receive -> ET (ETB) resolves via representative Eurozone origin DE
    const wrFetcher = vi.fn<typeof fetch>(async (_url, options) => {
      const body = JSON.parse(String(options?.body));
      expect(body.variables).toMatchObject({ sendCountry: "DE", sendCurrency: "EUR", receiveCountry: "ET", receiveCurrency: "ETB" });
      return Response.json({ data: { createCalculation: { errors: [], calculation: {
        send: { currency: "EUR", amount: 1000 }, receive: { currency: "ETB", amount: 185000 },
        rounding: { receiveRoundingSeed: 1 }, exchangeRate: { value: 185 },
        informativeSummary: { fee: { value: { amount: 2.99, currency: "EUR" } }, totalToPay: { amount: 1002.99 } },
      } } } });
    });
    const wrRow = await worldRemitPublicPrice({
      sourceCurrency: "EUR", destinationCurrency: "ETB", destinationCountry: "ET", amount: 1000,
      context: { profile: "personal", purpose: "personal", direction: "receive", country: "ET" },
    }, wrFetcher, now);
    expect(wrRow).toMatchObject({ providerSlug: "world-remit", senderCountry: "DE", feeAmount: 2.99 });
  });
});
