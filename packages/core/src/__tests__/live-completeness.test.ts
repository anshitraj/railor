import { describe, expect, it, vi } from "vitest";
import { comparePrices, type PriceCheckInput, type PriceRow } from "../pricing.js";
import { isActionableCompleteQuote, isCompleteLivePublicQuote } from "../public-pricing/live-completeness.js";
import {
  dcomPublicPrice,
  felixPagoPublicPrice,
  internetowyKantorPublicPrice,
  pangeaPublicPrice,
  paysendPublicPrice,
  remitbeePublicPrice,
} from "../public-pricing/retail-calculators.js";
import { clearSharedCache } from "../public-pricing/shared-cache.js";
import { usBankRemittanceRows } from "../public-pricing/us-bank-remittances.js";

const now = new Date("2026-12-16T08:00:00Z");

const baseLiveRow = (over: Partial<PriceRow>): PriceRow => ({
  providerSlug: "western-union",
  providerName: "Western Union",
  basis: "live_public",
  recipientAmount: 19_620,
  feeAmount: 0,
  feeCurrency: "USD",
  rate: 19.62,
  totalCostPct: null,
  partial: true,
  delivery: "Minutes to 1 business day",
  observedAt: now.toISOString(),
  source: { label: "Western Union", url: "https://www.westernunion.com/" },
  missing: ["Confirm your chosen funding method, taxes and delivery speed at checkout."],
  notes: [],
  ...over,
});

describe("live quote completeness", () => {
  it("treats all-in live public calculators as complete even with checkout reminders or unconfirmed non-India profile assessments", () => {
    for (const slug of [
      "remitly", "xoom", "western-union", "world-remit", "paysend", "ofx",
      "sendwave", "lemfi", "transfergo", "atlantic-money", "singx", "moneymatch",
      "koronapay", "remitbee", "internetowykantor", "dcom",
    ]) {
      const row = baseLiveRow({
        providerSlug: slug,
        profileAssessment: {
          status: "unconfirmed",
          reasons: ["No verified rules for this account holder, country and payment product yet."],
          verification: [],
          fees: "",
          limits: "",
          corridors: "",
          settlement: [],
          documents: [],
          purpose: "",
          priceApplicable: false,
          sources: [],
          reviewedAt: null,
        },
      });
      expect(isCompleteLivePublicQuote(row), slug).toBe(true);
      expect(isActionableCompleteQuote(row), slug).toBe(true);
    }

    // Wise with costComplete: true and unconfirmed non-India send assessment stays complete.
    const wiseNonIndia = baseLiveRow({
      providerSlug: "wise",
      providerName: "Wise",
      feeAmount: 5.5,
      partial: true,
      costComplete: true,
      missing: [],
      profileAssessment: {
        status: "unconfirmed",
        reasons: ["No verified rules"],
        verification: [],
        fees: "",
        limits: "",
        corridors: "",
        settlement: [],
        documents: [],
        purpose: "",
        priceApplicable: false,
        sources: [],
        reviewedAt: null,
      },
    });
    expect(isCompleteLivePublicQuote(wiseNonIndia)).toBe(true);
  });

  it("rejects FX-only, rate-only, disabled Wise, and ineligible live quotes", () => {
    expect(isCompleteLivePublicQuote(baseLiveRow({ providerSlug: "revolut", feeAmount: 0, missing: [] }))).toBe(false);
    expect(isCompleteLivePublicQuote(baseLiveRow({ providerSlug: "wise", partial: true, costComplete: false, missing: [] }))).toBe(false);
    expect(isCompleteLivePublicQuote(baseLiveRow({ providerSlug: "bitso", feeAmount: null, missing: ["Bitso trading fee"] }))).toBe(false);
    expect(isCompleteLivePublicQuote(baseLiveRow({ providerSlug: "pangea", feeAmount: null, missing: ["Pangea transfer fee"] }))).toBe(false);
    expect(isCompleteLivePublicQuote(baseLiveRow({ providerSlug: "felix-pago", feeAmount: null, missing: ["Félix Pago transfer fee"] }))).toBe(false);
    expect(isCompleteLivePublicQuote(baseLiveRow({ providerSlug: "taptap-send", feeAmount: null, missing: ["Taptap Send doesn’t publish a fee for this route."] }))).toBe(false);
    expect(isCompleteLivePublicQuote(baseLiveRow({ providerSlug: "internetowykantor", feeAmount: null, missing: ["International non-SEPA wire payout fee"] }))).toBe(false);
    expect(isCompleteLivePublicQuote(baseLiveRow({ providerSlug: "remitly", missing: ["Route availability"] }))).toBe(false);
    expect(isCompleteLivePublicQuote(baseLiveRow({
      providerSlug: "remitly",
      profileAssessment: {
        status: "not_supported",
        reasons: ["Not available"],
        verification: [],
        fees: "",
        limits: "",
        corridors: "",
        settlement: [],
        documents: [],
        purpose: "",
        priceApplicable: false,
        sources: [],
        reviewedAt: null,
      },
    }))).toBe(false);
    expect(isCompleteLivePublicQuote(baseLiveRow({ basis: "published", partial: true }))).toBe(false);
    expect(isCompleteLivePublicQuote(baseLiveRow({ basis: "market_estimate", partial: false }))).toBe(false);
  });

  it("respects explicit cost gaps and invalid values even when other flags look complete", () => {
    for (const change of [
      { costComplete: false }, { recipientAmount: Infinity }, { rate: Infinity }, { feeAmount: NaN },
      { missing: ["Transfer fee"] }, { providerSlug: "revolut" },
    ]) {
      const row = baseLiveRow({ costComplete: true, partial: false, ...change });
      expect(isCompleteLivePublicQuote(row)).toBe(false);
      expect(isActionableCompleteQuote(row)).toBe(false);
    }
    expect(isActionableCompleteQuote(baseLiveRow({ basis: "exact", partial: true }))).toBe(false);
  });
});

describe("new live public calculators and adapter fixes", () => {
  const canada: PriceCheckInput = {
    sourceCurrency: "CAD", destinationCurrency: "INR", destinationCountry: "IN", amount: 1000,
    context: { country: "CA", profile: "business", direction: "send", purpose: "services" },
  };
  const snapshot = (minutes: number, status = "HIT") => {
    const serverTime = new Date(now.getTime() - minutes * 60_000).toISOString();
    const pageProps = { serverTime, countries: [{ iso2: "IN", currency_code: "INR", rate: 2, special_rate: 3 }] };
    return new Response('<script id="__NEXT_DATA__">' + JSON.stringify({ props: { pageProps } }) + '</script>',
      { headers: { "x-nextjs-cache": status } });
  };

  it("shares a single RemitBee refresh and preserves the new provider timestamp", async () => {
    clearSharedCache();
    const read = vi.fn<typeof fetch>().mockResolvedValueOnce(snapshot(16, "STALE")).mockResolvedValueOnce(snapshot(2));
    try {
      const result = await Promise.all([1000, 10_000].map(amount => remitbeePublicPrice({ ...canada, amount }, read, now)));
      expect(read).toHaveBeenCalledTimes(2);
      expect(read.mock.calls[0]![1]!.signal).toBe(read.mock.calls[1]![1]!.signal);
      for (const call of read.mock.calls) expect(call[0]).toBe("https://www.remitbee.com/business-money-transfers");
      expect(result.map(row => row?.recipientAmount)).toEqual([2000, 20_000]);
      expect(result[0]).toMatchObject({ basis: "published", rate: 2,
        observedAt: new Date(now.getTime() - 120_000).toISOString(),
        expiresAt: new Date(now.getTime() + 13 * 60_000).toISOString() });
    } finally { clearSharedCache(); }
  });

  it("does not refresh a refused, malformed, unmarked or already current response", async () => {
    for (const response of [new Response(null, { status: 429 }), new Response("no feed"), snapshot(16), snapshot(-5)]) {
      const read = vi.fn<typeof fetch>().mockResolvedValueOnce(response);
      expect(await remitbeePublicPrice(canada, read, now, false)).toBeNull();
      expect(read).toHaveBeenCalledOnce();
    }
    const read = vi.fn<typeof fetch>().mockResolvedValueOnce(snapshot(1, "STALE"));
    expect(await remitbeePublicPrice(canada, read, now, false)).toMatchObject({ basis: "published" });
    expect(read).toHaveBeenCalledOnce();
  });

  it("leaves the price unavailable if the second RemitBee snapshot has also expired", async () => {
    const read = vi.fn<typeof fetch>().mockResolvedValueOnce(snapshot(30, "STALE")).mockResolvedValueOnce(snapshot(15, "STALE"));
    expect(await remitbeePublicPrice(canada, read, now, false)).toBeNull();
    expect(read).toHaveBeenCalledTimes(2);
  });

  it("reads RemitBee live CAD rates + official CAD 0 (>=500) / CAD 2.99 (<500) EFT/Interac fee", async () => {
    const html = `<html><script id="__NEXT_DATA__" type="application/json">${JSON.stringify({
      props: {
        pageProps: {
          serverTime: now.toISOString(),
          countries: [
            { iso2: "IN", country_to: "India", currency_code: "INR", rate: "65.50", special_rate: "66.10", special_rate_transfer_amount_limit: "500.00" },
            { iso2: "DE", country_to: "Germany", currency_code: "EUR", rate: "0.6450", special_rate: null },
          ],
        },
      },
    })}</script></html>`;
    const fetcher = vi.fn<typeof fetch>(async () => new Response(html, { status: 200 }));
    const caIn1000: PriceCheckInput = {
      sourceCurrency: "CAD", destinationCurrency: "INR", destinationCountry: "IN", amount: 1000,
      context: { profile: "personal", purpose: "personal", direction: "send", country: "CA" },
    };
    const freeRow = await remitbeePublicPrice(caIn1000, fetcher, now, false);
    expect(freeRow).toMatchObject({
      basis: "published", observedAt: now.toISOString(), rateSource: { url: "https://www.remitbee.com/send-money/india", observedAt: now.toISOString() },
      providerSlug: "remitbee", feeAmount: 0, feeCurrency: "CAD", rate: 65.5, recipientAmount: 65_500, partial: false,
    });
    expect(freeRow?.notes.join(" ")).toContain("66.1");
    const business = await remitbeePublicPrice({ ...caIn1000,
      context: { ...caIn1000.context!, profile: "business", purpose: "services" } }, fetcher, now, false);
    expect(fetcher.mock.calls[1]?.[0]).toBe("https://www.remitbee.com/business-money-transfers");
    expect(business?.basis).toBe("published");
    expect(business?.observedMethods).toBeUndefined();
    expect(await remitbeePublicPrice(caIn1000, fetcher, new Date(now.getTime() + 86_400_000), false)).toBeNull();

    const paidRow = await remitbeePublicPrice({ ...caIn1000, amount: 200 }, fetcher, now, false);
    expect(paidRow).toMatchObject({
      providerSlug: "remitbee", feeAmount: 2.99, feeCurrency: "CAD", rate: 65.5, recipientAmount: 12_904.16, partial: false,
    });

    expect(await remitbeePublicPrice({ ...caIn1000, amount: 5 }, fetcher, now, false)).toBeNull();
  });

  it("reads InternetowyKantor.pl live brief with 0-fee PLN/EUR SEPA and partial non-SEPA payouts", async () => {
    const brief = [
      { pair: "EUR_PLN", ts: now.toISOString(), directExchangeOffers: { forexNow: 4.45, sellNow: 4.47, buyNow: 4.43 } },
      { pair: "GBP_EUR", ts: now.toISOString(), directExchangeOffers: { forexNow: 1.19, sellNow: 1.195, buyNow: 1.185 } },
      { pair: "EUR_USD", ts: now.toISOString(), directExchangeOffers: { forexNow: 1.09, sellNow: 1.095, buyNow: 1.085 } },
      { pair: "RUB_PLN", ts: now.toISOString(), directExchangeOffers: { forexNow: 0.04, sellNow: 0.045, buyNow: 0.035 } },
    ];
    const fetcher = vi.fn<typeof fetch>(async () => Response.json(brief));
    const eurPln: PriceCheckInput = {
      sourceCurrency: "EUR", destinationCurrency: "PLN", destinationCountry: "PL", amount: 1000,
      context: { profile: "personal", purpose: "personal", direction: "send", country: "DE" },
    };
    expect(await internetowyKantorPublicPrice(eurPln, fetcher, now, false)).toMatchObject({
      providerSlug: "internetowykantor", rate: 4.43, feeAmount: 0, recipientAmount: 4430, partial: false,
    });
    expect(await internetowyKantorPublicPrice({ ...eurPln, sourceCurrency: "GBP", destinationCurrency: "EUR", destinationCountry: "DE", context: { ...eurPln.context!, country: "GB" } }, fetcher, now, false)).toMatchObject({
      providerSlug: "internetowykantor", rate: 1.185, feeAmount: 0, recipientAmount: 1185, partial: false,
    });
    expect(await internetowyKantorPublicPrice({ ...eurPln, destinationCurrency: "USD", destinationCountry: "US" }, fetcher, now, false)).toMatchObject({
      providerSlug: "internetowykantor", rate: 1.085, feeAmount: null, recipientAmount: 1085, partial: true,
    });
    expect(await internetowyKantorPublicPrice({ ...eurPln, sourceCurrency: "RUB" }, fetcher, now, false)).toBeNull();
  });

  it("reads DCOM Money Express live JPY rates + verbatim fee tiers and keeps USD rate-only", async () => {
    const html = `<table>
      <tr><td>Philippines Peso (PHP)</td><td>PHP 0.396000</td><td>JPY 2.525253</td></tr>
      <tr><td>India Rupee (INR)</td><td>INR 0.563629</td><td>JPY 1.774217</td></tr>
      <tr><td>United States Dollar (USD)</td><td>USD 0.006115</td><td>JPY 163.5322</td></tr>
    </table>`;
    const fetcher = vi.fn<typeof fetch>(async () => new Response(html, { status: 200 }));
    const jpPhp: PriceCheckInput = {
      sourceCurrency: "JPY", destinationCurrency: "PHP", destinationCountry: "PH", amount: 100_000,
      context: { profile: "personal", purpose: "personal", direction: "send", country: "JP" },
    };
    expect(await dcomPublicPrice(jpPhp, fetcher, now, false)).toMatchObject({
      providerSlug: "dcom", feeAmount: 1000, feeCurrency: "JPY", rate: 0.396, recipientAmount: 39_204, partial: false,
    });
    expect(await dcomPublicPrice({ ...jpPhp, destinationCurrency: "INR", destinationCountry: "IN", amount: 50_000 }, fetcher, now, false)).toMatchObject({
      providerSlug: "dcom", feeAmount: 800, feeCurrency: "JPY", partial: false,
    });
    expect(await dcomPublicPrice({ ...jpPhp, destinationCurrency: "USD", destinationCountry: "US", amount: 100_000 }, fetcher, now, false)).toMatchObject({
      providerSlug: "dcom", feeAmount: null, feeCurrency: "JPY", rate: 0.006115, recipientAmount: 611.5, partial: true,
    });
  });

  it("reads Pangea and Félix Pago live standard FX rates as honest rate-only quotes", async () => {
    const usMx: PriceCheckInput = {
      sourceCurrency: "USD", destinationCurrency: "MXN", destinationCountry: "MX", amount: 1000,
      context: { profile: "personal", purpose: "personal", direction: "send", country: "US" },
    };
    const pangeaFetcher = vi.fn<typeof fetch>(async () => Response.json({
      SendingAmount: { Amount: "1000.00", Currency: "USD" },
      ReceivingAmount: { Amount: "20100", Currency: "MXN" },
      StandardRate: { Rate: "19.62" },
      PromotionalRate: { Rate: "20.58" },
    }));
    const pgRow = await pangeaPublicPrice(usMx, pangeaFetcher, now);
    expect(pgRow).toMatchObject({
      providerSlug: "pangea", rate: 19.62, recipientAmount: 19_620, feeAmount: null, partial: true,
    });
    expect(pgRow?.notes.join(" ")).toContain("20.58");

    const felixFetcher = vi.fn<typeof fetch>(async () => Response.json({
      rates: { MXN: { base: "19.57", promo_txn_1: "20.28" } },
    }));
    const fpRow = await felixPagoPublicPrice(usMx, felixFetcher, now, false);
    expect(fpRow).toMatchObject({
      providerSlug: "felix-pago", rate: 19.57, recipientAmount: 19_570, feeAmount: null, partial: true,
    });
    expect(fpRow?.notes.join(" ")).toContain("20.28");
  });

  it("rescales Paysend preview quotes using appliedTariffTo when appliedTariffFrom is null", async () => {
    const fetcher = vi.fn<typeof fetch>(async () => Response.json({
      _extra: {
        calculator: {
          transaction: {
            amountToBeDebited: 1200,
            amountToBeCredited: 23_740.2,
            currencyToBeDebited: "USD",
            currencyToBeCredited: "MXN",
            conversionRate: 19.8,
            commissionAmount: 0.99,
            commissionCurrency: "USD",
            appliedTariffFrom: null,
            appliedTariffTo: [{ percent: 0, fix: 0.99, minAmount: 10, maxAmount: 10000 }],
          },
        },
      },
    }));
    const usMx: PriceCheckInput = {
      sourceCurrency: "USD", destinationCurrency: "MXN", destinationCountry: "MX", amount: 1000,
      context: { profile: "personal", purpose: "personal", direction: "send", country: "US" },
    };
    expect(await paysendPublicPrice(usMx, fetcher, now)).toMatchObject({
      providerSlug: "paysend", feeAmount: 0.99, rate: 19.8, recipientAmount: 19_780.4, partial: true, costComplete: false,
    });
  });

  it("accepts Remitly US debit-funded default quotes and runs live calculators for unscoped comparePrices", async () => {
    const debitFetcher: typeof fetch = async (url) => {
      if (String(url).includes("api.remitly.com")) {
        return Response.json({
          estimate: {
            conduit: { source_country: "USA", target_country: "MEX", source_currency: { alpha3: "USD" }, target_currency: { alpha3: "MXN" } },
            pay_in_method: "DEBIT", pay_out_method: "BANK_DEPOSIT",
            send_amount: "1000.00", receive_amount: "19850.00", total_charge_amount: "1001.99",
            exchange_rate: { base_rate: "19.85", promotional_exchange_rate: null, capped_promotional_exchange_rate_amount: null },
            fee: { total_fee_amount: "1.99" }, discount: null, tax_details: null,
          },
        });
      }
      if (String(url).includes("api.wise.com/v3/quotes")) {
        return Response.json({
          sourceAmount: 1000, sourceCurrency: "USD", targetCurrency: "MXN", rate: 20.0,
          expirationTime: "2026-12-16T08:30:00Z",
          paymentOptions: [{ payIn: "BANK_TRANSFER", payOut: "BANK_TRANSFER", disabled: false, sourceAmount: 1000, targetAmount: 19_880, fee: { total: 6 } }],
        });
      }
      return new Response(null, { status: 404 });
    };

    const bankRows = await usBankRemittanceRows("MXN", 1000, debitFetcher, now);
    expect(bankRows).toEqual([expect.objectContaining({
      providerSlug: "remitly", fundingLabel: "US debit card", paymentMethods: ["card", "transfer_service"], feeAmount: 1.99,
    })]);

    const unscoped = await comparePrices({ sourceCurrency: "USD", destinationCurrency: "MXN", amount: 1000 }, { fetcher: debitFetcher, now });
    expect(unscoped.input.context).toBeUndefined();
    expect(unscoped.rows.some((r) => r.providerSlug === "wise")).toBe(true);
    expect(unscoped.rows.some((r) => r.providerSlug === "remitly" && r.basis === "live_public")).toBe(true);
  });
});
