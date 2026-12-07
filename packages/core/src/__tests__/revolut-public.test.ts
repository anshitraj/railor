import { describe, expect, it, vi } from "vitest";
import { revolutMinorUnitDecimals, revolutPublicReference } from "../public-pricing/revolut.js";
import { comparePrices } from "../pricing.js";

const now = new Date("2026-10-07T00:00:00Z");
const input = { sourceCurrency: "USD", destinationCurrency: "INR", amount: 10000 };
// Real ISO 4217 minor-unit shape of Revolut's anonymous converter response (USD=2dp, INR=2dp: 10000 USD -> 1000000 cents).
const fixture = () => ({
  sender: { amount: 1_000_000, currency: "USD" },
  recipient: { amount: 96_185_570, currency: "INR" },
  rate: { from: "USD", to: "INR", rate: 96.18557006327628, timestamp: now.getTime() },
  plans: [{ id: "STANDARD", fees: { total: { amount: 0, currency: "USD" } } }],
});
const response = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });

describe("Revolut public FX reference", () => {
  it("uses ISO 4217 minor units for 0-, 2-, and 3-decimal currencies, labels the region and keeps transfer costs incomplete", async () => {
    const fetcher = vi.fn(async () => response(fixture()));
    const row = await revolutPublicReference(input, fetcher, now);
    const [url, init] = fetcher.mock.calls[0]! as unknown as [string, RequestInit];
    expect(new URL(url).searchParams.get("country")).toBe("GB");
    expect(new URL(url).searchParams.get("amount")).toBe("1000000");
    expect(init.headers).toEqual({ "Accept-Language": "en", Accept: "application/json" });
    expect(row).toMatchObject({ providerSlug: "revolut", basis: "live_public", fundingLabel: "Revolut balance", partial: true, recipientAmount: 961855.7, feeAmount: 0 });
    expect(row.providerName).toContain("UK Standard");
    expect(row.observedAt).toBe(now.toISOString());
    expect(row.notes.join(" ")).toContain("India-registered");
  });

  it("scales zero-decimal (JPY) and three-decimal (KWD) currencies accurately without 100x/10x inflation", async () => {
    expect(revolutMinorUnitDecimals("JPY")).toBe(0);
    expect(revolutMinorUnitDecimals("KRW")).toBe(0);
    expect(revolutMinorUnitDecimals("VND")).toBe(0);
    expect(revolutMinorUnitDecimals("HUF")).toBe(2);
    expect(revolutMinorUnitDecimals("IDR")).toBe(2);
    expect(revolutMinorUnitDecimals("KWD")).toBe(3);

    // Real live response observed for 1,000 JPY -> AED in Japan: recipient.amount=2277 fils (= 22.77 AED), fee=10 JPY.
    const jpyToAedFetcher = vi.fn<typeof fetch>(async () => response({
      sender: { amount: 1000, currency: "JPY" },
      recipient: { amount: 2277, currency: "AED" },
      rate: { from: "JPY", to: "AED", rate: 0.0227749374408413, timestamp: now.getTime() },
      plans: [{ id: "STANDARD", fees: { total: { amount: 10, currency: "JPY" } } }],
    }));
    const jpyRow = await revolutPublicReference({
      sourceCurrency: "JPY", destinationCurrency: "AED", amount: 1000,
      context: { profile: "personal", country: "JP", direction: "send", purpose: "personal" },
    }, jpyToAedFetcher, now);
    expect(new URL(String(jpyToAedFetcher.mock.calls[0]![0])).searchParams.get("amount")).toBe("1000");
    expect(jpyRow.recipientAmount).toBe(22.54);
    expect(jpyRow.feeAmount).toBe(10);

    // USD (2dp) -> JPY (0dp): 1,000 USD -> 160,050 JPY (100000 cents sent, 160050 yen returned, 1000 cents fee = $10).
    const usdToJpyFetcher = vi.fn<typeof fetch>(async () => response({
      sender: { amount: 100_000, currency: "USD" },
      recipient: { amount: 160_050, currency: "JPY" },
      rate: { from: "USD", to: "JPY", rate: 160.0504, timestamp: now.getTime() },
      plans: [{ id: "STANDARD", fees: { total: { amount: 1000, currency: "USD" } } }],
    }));
    const usdJpyRow = await revolutPublicReference({ sourceCurrency: "USD", destinationCurrency: "JPY", amount: 1000 }, usdToJpyFetcher, now);
    expect(new URL(String(usdToJpyFetcher.mock.calls[0]![0])).searchParams.get("amount")).toBe("100000");
    expect(usdJpyRow.recipientAmount).toBe(158_449.5);
    expect(usdJpyRow.feeAmount).toBe(10);

    // USD (2dp) -> KWD (3dp): 1,000 USD -> 308.745 KWD (308745 fils returned).
    const usdToKwdFetcher = vi.fn(async () => response({
      sender: { amount: 100_000, currency: "USD" },
      recipient: { amount: 308_745, currency: "KWD" },
      rate: { from: "USD", to: "KWD", rate: 0.3087457, timestamp: now.getTime() },
      plans: [{ id: "STANDARD", fees: { total: { amount: 0, currency: "USD" } } }],
    }));
    const usdKwdRow = await revolutPublicReference({ sourceCurrency: "USD", destinationCurrency: "KWD", amount: 1000 }, usdToKwdFetcher, now);
    expect(usdKwdRow.recipientAmount).toBe(308.75);
    expect(usdKwdRow.feeAmount).toBe(0);

    // Reject a mis-scaled recipient payload (e.g. 100x too high vs reported rate).
    const corruptFetcher = vi.fn(async () => response({
      sender: { amount: 1000, currency: "JPY" },
      recipient: { amount: 227_700, currency: "AED" },
      rate: { from: "JPY", to: "AED", rate: 0.02277, timestamp: now.getTime() },
      plans: [{ id: "STANDARD", fees: { total: { amount: 10, currency: "JPY" } } }],
    }));
    await expect(revolutPublicReference({ sourceCurrency: "JPY", destinationCurrency: "AED", amount: 1000 }, corruptFetcher, now)).rejects.toThrow();
  });

  it.each(["wrong currency", "wrong amount", "stale rate", "future rate", "missing Standard plan", "invalid rate"])("rejects %s instead of fabricating a quote", async (scenario) => {
    const body = fixture();
    if (scenario === "wrong currency") body.recipient.currency = "EUR";
    if (scenario === "wrong amount") body.sender.amount = 1000;
    if (scenario === "stale rate") body.rate.timestamp -= 10 * 60_000;
    if (scenario === "future rate") body.rate.timestamp += 2 * 60_000;
    if (scenario === "missing Standard plan") body.plans[0]!.id = "PREMIUM";
    if (scenario === "invalid rate") body.rate.rate = -1;
    await expect(revolutPublicReference(input, async () => response(body), now)).rejects.toThrow();
  });

  it("never ranks an FX-only public reference as the best complete transfer price", async () => {
    const fetcher: typeof fetch = async (url) => {
      if (String(url).includes("revolut.com")) return response({ ...fixture(), recipient: { amount: 96_500_000, currency: "INR" } });
      return response({ rate: 96, sourceCurrency: "USD", paymentOptions: [{ payIn: "BANK_TRANSFER", payOut: "BANK_TRANSFER", disabled: false, targetAmount: 950000, fee: { total: 100 } }] });
    };
    const result = await comparePrices(input, { fetcher, now });
    const row = result.rows.find((r) => r.providerSlug === "revolut")!;
    expect(row).toMatchObject({ partial: true, shortfall: null, totalCostPct: null });
    expect(result.rows[0]!.providerSlug).not.toBe("revolut");
  });

  it("quarantines corrupt >15% above-mid-market public quotes out of comparePrices rankings", async () => {
    const fetcher: typeof fetch = async (url) => {
      if (String(url).includes("api.wise.com/v4/comparisons")) {
        return response({
          amount: 1000, sourceCurrency: "JPY", targetCurrency: "AED",
          providers: [{
            alias: "broken-feed", name: "Broken Feed",
            quotes: [{ rate: 2.277, fee: 0, receivedAmount: 2277, dateCollected: now.toISOString(), sourceCountry: "JP", targetCountry: "AE" }],
          }],
        });
      }
      if (String(url).includes("api.wise.com/v3/quotes")) {
        return response({ rate: 0.02286, sourceCurrency: "JPY", paymentOptions: [{ payIn: "BANK_TRANSFER", payOut: "BANK_TRANSFER", disabled: false, targetAmount: 13.62, fee: { total: 404 } }] });
      }
      return response({}, 404);
    };
    const result = await comparePrices({ sourceCurrency: "JPY", destinationCurrency: "AED", amount: 1000, includeMarket: true }, { fetcher, now });
    expect(result.rows.some((r) => r.providerSlug === "market:broken-feed")).toBe(false);
    expect(result.unavailable.some((u) => u.providerSlug === "market:broken-feed")).toBe(true);
    // Wise's high-fee small transfer (404 JPY fee on 1,000 JPY = 59.6% payout) is explained by its stated fee and kept!
    expect(result.rows.some((r) => r.providerSlug === "wise" && r.recipientAmount === 13.62)).toBe(true);
  });

  it("is never compared for a sender outside the UK, and says why", async () => {
    const fetcher: typeof fetch = async (url) => String(url).includes("revolut.com")
      ? response(fixture())
      : response({ rate: 96, sourceCurrency: "USD", paymentOptions: [{ payIn: "BANK_TRANSFER", payOut: "BANK_TRANSFER", disabled: false, targetAmount: 950000, fee: { total: 100 } }] });
    const send = (country: string) => comparePrices({ ...input, context: { profile: "business", country, direction: "send", purpose: "salary" } }, { fetcher, now });
    const india = (await send("IN")).rows.find((r) => r.providerSlug === "revolut")!;
    expect(india).toMatchObject({ senderCountry: "GB", partial: true, shortfall: null });
    expect(india.profileAssessment).toMatchObject({ status: "not_supported", priceApplicable: false });
    expect(india.profileAssessment!.reasons[0]).toContain("customers in the United Kingdom. A sender in India can't get it");
    expect((await send("GB")).rows.find((r) => r.providerSlug === "revolut")!.profileAssessment?.status).toBe("unconfirmed");
  });

  it("preserves other prices when the public website blocks a request", async () => {
    const fetcher: typeof fetch = async (url) => String(url).includes("revolut.com")
      ? response({}, 403)
      : response({ rate: 96, sourceCurrency: "USD", paymentOptions: [{ payIn: "BANK_TRANSFER", payOut: "BANK_TRANSFER", disabled: false, targetAmount: 950000, fee: { total: 100 } }] });
    const result = await comparePrices(input, { fetcher, now });
    expect(result.rows.some((row) => row.providerSlug === "wise")).toBe(true);
    expect(result.rows.some((row) => row.providerSlug === "revolut")).toBe(false);
    expect(result.unavailable.find((row) => row.providerSlug === "revolut")).toBeDefined();
  });

  it("queries the sender's country when Revolut operates in US, EU, AU, SG or CH", async () => {
    const fetcher = vi.fn(async () => response(fixture()));
    const row = await revolutPublicReference({ ...input, context: { profile: "personal", country: "US", direction: "send", purpose: "personal" } }, fetcher, now);
    const [url] = fetcher.mock.calls[0]! as unknown as [string];
    expect(new URL(url).searchParams.get("country")).toBe("US");
    expect(row.senderCountry).toBe("US");
    expect(row.providerName).toContain("US Standard");
  });

  it("accepts weekend market-closed timestamps when fxWeekend is active while rejecting weekday staleness", async () => {
    const sunday = new Date("2026-11-29T12:00:00Z"); // Sunday
    const fridayClose = new Date("2026-11-27T21:55:00Z").getTime();
    const weekendBody = {
      sender: { amount: 1_000_000, currency: "USD" },
      recipient: { amount: 96_185_570, currency: "INR" },
      rate: { from: "USD", to: "INR", rate: 96.18557, timestamp: fridayClose },
      plans: [{ id: "STANDARD", fees: { total: { amount: 10_000, currency: "USD" }, fxWeekend: { amount: 10_000, currency: "USD" } } }],
    };
    const row = await revolutPublicReference(input, async () => response(weekendBody), sunday);
    expect(row).toMatchObject({ providerSlug: "revolut", recipientAmount: 952237.14, feeAmount: 100 });
  });
});
