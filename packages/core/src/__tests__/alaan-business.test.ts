import { afterEach, describe, expect, it, vi } from "vitest";
import { comparePrices, type PriceCheckInput } from "../pricing.js";
import { alaanPublicPrice } from "../public-pricing/alaan.js";
import { businessSendEvidence } from "../public-pricing/business-send.js";
import { isActionableCompleteQuote } from "../public-pricing/live-completeness.js";
import { clearSharedCache } from "../public-pricing/shared-cache.js";

const now = new Date("2026-12-26T08:12:00Z");
const stamp = "26 December 2026 at 08:04 UTC";
const send = (amount = 1000, to = "INR", country = "IN"): PriceCheckInput => ({
  sourceCurrency: "AED", destinationCurrency: to, destinationCountry: country, amount,
  context: { country: "AE", direction: "send", profile: "business", purpose: "services" },
});

// Synthetic 2.243117 rate. The headline and the two-decimal deposit differ
// enough that multiplying the rounded form rate produces the wrong result.
const html = (to = "INR") => [
  "Alaan's business payments product for supplier invoices from the company's AED account",
  "with no transfer fee and no correspondent banks.",
  "1 AED = 2.243117 INR Live rate, as of " + stamp + ".",
  "Rate you get: 1 AED = 2.2431 INR",
  "Transfer fee $0 with SuperPay currency_exchange Exchange rate 1 AED = 2.2431 INR",
  "1 AED is 2.243117 INR as of " + stamp + ". Your rate sending AED with Alaan today, margin included.",
  "AED to INR conversion table AED INR 100 AED 224.31 INR 1,000 AED 2,243.12 INR",
  "INR to AED Updated " + stamp + " .",
].join(" ").replaceAll("INR", to);
const page = (body: string) => new Response(body, { headers: { "content-type": "text/html" } });
function mock(to: string, rate: number | null) {
  return vi.fn<typeof fetch>(async url => {
    const endpoint = new URL(String(url));
    if (endpoint.hostname === "www.alaan.com") return page(html(to));
    if (rate && endpoint.hostname === "api.frankfurter.dev")
      return Response.json([{ base: "AED", quote: to, date: "2026-12-26", rate }]);
    return new Response(null, { status: 503 });
  });
}

afterEach(clearSharedCache);

describe("Alaan company supplier payments from an existing AED balance", () => {
  it.each([
    ["INR", "IN"], ["PKR", "PK"], ["PHP", "PH"], ["BDT", "BD"],
    ["EGP", "EG"], ["GBP", "GB"], ["USD", "US"], ["EUR", "DE"],
  ])("confirms the published %s deposit, retained margin and provenance", async (to, country) => {
    const fetcher = mock(to, 2.25);
    const input = send(1000, to, country);
    const { rows } = await comparePrices(input, { fetcher, fallbackFetcher: fetcher, now });
    const row = rows.find(r => r.providerSlug === "alaan");
    expect(row).toMatchObject({
      source: { url: "https://www.alaan.com/fx-calculator/aed-to-" + to.toLowerCase() },
      senderCountry: "AE", basis: "live_public", requestedProfile: "business",
      observedAt: "2026-12-26T08:04:00.000Z", expiresAt: "2026-12-26T08:34:00.000Z",
      product: { id: "alaan:ae-" + country.toLowerCase() + "-superpay" },
      feeCurrency: "AED", feeAmount: 0, rate: 2243.12 / 1000, recipientAmount: 2243.12,
      observedMethods: { payIn: "Balance", payOut: "Bank deposit" }, fundingLabel: "AED balance",
      costComplete: true, partial: false, profileAssessment: { priceApplicable: true, status: "unconfirmed" },
    });
    expect(isActionableCompleteQuote(row!)).toBe(true);
    const evidence = businessSendEvidence(input, row!, null);
    expect(evidence?.url).toBe("https://www.alaan.com/superpay");
    expect(evidence?.bankFunding).toBeUndefined();
    for (const edit of [
      { feeAmount: 1 }, { recipientAmount: 2243.1 }, { product: undefined }, { reportedDiscount: true },
      { source: { label: "Other", url: "https://example.invalid/" } }, { observedMethods: { payIn: "Card", payOut: "Bank deposit" } },
    ]) expect(businessSendEvidence(input, { ...row!, ...edit }, null)).toBeNull();
  });

  it("never sends the amount and shares one read across budgets without extending freshness", async () => {
    const fetcher = mock("INR", null);
    const read = (amount: number, date = now) => alaanPublicPrice(send(amount), fetcher, date, true, true);
    const [large, small, absent] = await Promise.all([read(1000), read(100), read(500)]);
    expect([large?.recipientAmount, small?.recipientAmount, absent]).toEqual([2243.12, 224.31, null]);
    expect(await read(100, new Date("2026-12-26T08:34:00Z"))).toBeNull();
    expect(await read(100, new Date("2026-12-26T08:03:59Z"))).toBeNull();
    expect(fetcher).toHaveBeenCalledTimes(1);
    expect(fetcher).toHaveBeenCalledWith("https://www.alaan.com/fx-calculator/aed-to-inr",
      expect.objectContaining({ redirect: "error", cache: "no-store" }));
  });

  it("skips unrelated requests before contacting the provider", async () => {
    const input = send();
    const fetcher = mock("INR", null);
    const variants = [
      send(0), send(10_001), send(999.99), send(100, "INR", "US"), send(100, "JPY", "JP"),
      { ...input, sourceCurrency: "USD" }, { ...input, context: undefined },
      ...([{ profile: "personal" }, { purpose: "salary" }, { direction: "receive" }, { country: "US" },
        { paymentMethod: "card" }, { paymentMethod: "local_bank" }] as const).map(c => ({ ...input, context: { ...input.context!, ...c } })),
    ];
    for (const v of variants) expect(await alaanPublicPrice(v, fetcher, now)).toBeNull();
    expect(fetcher).not.toHaveBeenCalled();
  });

  it("rejects damaged tables, contradictory rates, promotions and missing or inconsistent timestamps", async () => {
    for (const [part, change] of [
      ["2.243117", "2.243132"], ["2.2431 INR", "2.2431 USD"], ["2.2431 INR", "N/A"],
      ["2,243.12 INR", "2,243.10 INR"], ["224.31 INR", "224.31 AED"], ["224.31", "22431"],
      ["1,000 AED", "100 AED"], ["1,000 AED", "10,00 AED"], ["INR to AED Updated", "Updated"],
      ["margin included", "indicative rate derived"], ["$0", "$1"], ["supplier invoices", "first transfer"],
      ["Live rate, as of", "Cached"], ["08:04", "08:01"], ["Updated " + stamp, "Updated yesterday"],
    ] as const) {
      const edited = html().replace(part, change);
      expect(edited).not.toBe(html());
      expect(await alaanPublicPrice(send(), async () => page(edited), now), part).toBeNull();
    }
    for (const invalid of ["31 February 2026 at 08:04 UTC", "26 December 2026 at 07:64 UTC", "26 December 2026 at 08:04 PST"])
      expect(await alaanPublicPrice(send(), async () => page(html().replaceAll(stamp, invalid)), now)).toBeNull();
  });

  it.each([null, 2, 2.45])("requires a matching independent benchmark (%s)", async rate => {
    const fetcher = mock("INR", rate);
    const result = await comparePrices(send(), { fetcher, fallbackFetcher: fetcher, now });
    expect(result.rows.some(r => r.providerSlug === "alaan")).toBe(false);
  });

  it.each([408, 429, 503, "timeout"] as const)("keeps only the original dated table through a %s interruption", async status => {
    const clock = vi.spyOn(Date, "now").mockReturnValue(now.getTime());
    const fetcher = vi.fn<typeof fetch>(async () => {
      if (status === "timeout") throw new DOMException("Timeout", "TimeoutError");
      return new Response(null, { status });
    }).mockResolvedValueOnce(page(html()));
    const read = (amount: number, at = new Date(Date.now())) => alaanPublicPrice(send(amount), fetcher, at, true);
    try {
      const first = await read(1000);
      expect(first?.recipientAmount).toBe(2243.12);
      clock.mockReturnValue(now.getTime() + 61_000);
      expect(await read(1000)).toEqual(first);
      expect((await read(100))?.recipientAmount).toBe(224.31);
      expect(await read(500)).toBeNull();
      expect(fetcher).toHaveBeenCalledTimes(2);
      expect(await alaanPublicPrice(send(100, "PHP", "PH"), fetcher, new Date(Date.now()), true)).toBeNull();
      if (status === 429) expect(fetcher).toHaveBeenCalledTimes(2);
      expect(await read(1000, new Date(first!.expiresAt!))).toBeNull();
    } finally {
      clock.mockRestore();
    }
  });

  it.each([401, 403, 404, 200])("discards the table on a refusal or changed terms (%s)", async status => {
    const clock = vi.spyOn(Date, "now").mockReturnValue(now.getTime());
    const fetcher = vi.fn<typeof fetch>(async () => new Response(null, { status: 503 }))
      .mockResolvedValueOnce(page(html()))
      .mockResolvedValueOnce(status === 200 ? page(html().replace("no transfer fee", "a new fee")) : new Response(null, { status }));
    const read = () => alaanPublicPrice(send(), fetcher, new Date(Date.now()), true);
    try {
      expect(await read()).toBeTruthy();
      clock.mockReturnValue(now.getTime() + 61_000);
      expect(await read()).toBeNull();
      clock.mockReturnValue(now.getTime() + 81_000);
      expect(await read()).toBeNull();
      expect(fetcher).toHaveBeenCalledTimes(status === 401 || status === 403 ? 2 : 3);
    } finally {
      clock.mockRestore();
    }
  });

  it("backs off across currencies on a refusal and never substitutes an old page", async () => {
    const fetcher = vi.fn<typeof fetch>(async () => new Response(null, { status: 429 }));
    expect(await alaanPublicPrice(send(), fetcher, now)).toBeNull();
    expect(await alaanPublicPrice(send(100, "PHP", "PH"), fetcher, now)).toBeNull();
    expect(fetcher).toHaveBeenCalledTimes(1);
  });
});
