import { afterEach, describe, expect, it, vi } from "vitest";
import { comparePrices, type PriceCheckInput } from "../pricing.js";
import { altitudeBusinessEvidence, altitudeBusinessPrice } from "../public-pricing/altitude-latam.js";
import { clearSharedCache } from "../public-pricing/shared-cache.js";

const asOf = "2026-12-24T12:00:00.000Z";
const now = new Date("2026-12-24T12:00:30Z");
const request = {
  amount: 1000, sourceCurrency: "USD", destinationCurrency: "MXN", destinationCountry: "MX",
  context: { country: "US", direction: "send", profile: "business", purpose: "services", paymentMethod: "local_bank" },
} as const;
const sample = { asOf, mid: 20, rate: 19.92, markupBps: 40 };
function calculator(change = {}) {
  return vi.fn<typeof fetch>(async () => Response.json({ ...sample, ...change }));
}

afterEach(clearSharedCache);

describe("Altitude US business payments", () => {
  it.each([
    ["MXN", "MX", "SPEI", 1000, 20, 40, 19920],
    ["MXN", "MX", "SPEI", 10000, 20, 40, 199200],
    ["BRL", "BR", "Pix", 1000, 5, 40, 4980],
    ["COP", "CO", "Bre-B", 1000, 3000, 60, 2982000],
  ] as const)("applies the included conversion charge once for %s via %s (%s)", async (to, code, method, amount, mid, bps, receipt) => {
    const q = { ...request, amount, destinationCurrency: to, destinationCountry: code };
    const read = calculator({ mid, rate: mid * (1 - bps / 10_000), markupBps: bps });
    const row = await altitudeBusinessPrice(q, read, now);
    expect(read).toHaveBeenCalledWith("https://altitude.xyz/api/fx-rate?to=" + to,
      expect.objectContaining({ redirect: "error", credentials: "omit" }));
    expect(row).toMatchObject({
      basis: "published", side: "payer", partial: false, fundingLabel: "ACH", taxIncluded: null,
      recipientAmount: receipt, feeAmount: amount * bps / 10_000, feeCurrency: "USD",
      feeItems: [{ includedInRate: true, amount: amount * bps / 10_000 }],
      product: { label: "Altitude Business · ACH to " + method },
      observedAt: asOf, expiresAt: "2026-12-24T12:03:00.000Z", delivery: null,
    });
    expect(row?.notes.join(" ")).toContain("USDC");
    expect(row?.observedMethods).toBeUndefined();
    expect(altitudeBusinessEvidence(q, row!)?.bankFunding?.url).toContain("receive-funds");
    for (const change of [{ rate: mid }, { feeItems: [] }, { feeAmount: 0 }, { reportedDiscount: true },
      { observedMethods: { payIn: "Balance", payOut: "Bank deposit" } },
      { observedMethods: { payIn: "ACH", payOut: "Cash pickup" } },
      { recipientAmount: receipt + 1 }, { expiresAt: asOf }, { fundingLabel: "Wire" }])
      expect(altitudeBusinessEvidence(q, { ...row!, ...change })).toBeNull();
  });

  it("shares a currency reading across amounts without renewing the provider timestamp", async () => {
    const read = calculator();
    await altitudeBusinessPrice(request, read, now, true);
    const second = await altitudeBusinessPrice({ ...request, amount: 100.01 }, read, now, true);
    expect(second?.recipientAmount).toBe(1992.2);
    expect(second?.observedAt).toBe(asOf);
    expect(await altitudeBusinessPrice(request, read, new Date("2026-12-24T12:03:00Z"), true)).toBeNull();
    expect(read).toHaveBeenCalledTimes(1);
  });

  it("rejects a change of rail or an amount below the local minimum", async () => {
    const cop = { ...request, destinationCountry: "CO", destinationCurrency: "COP", amount: 10000 };
    expect(await altitudeBusinessPrice(cop, calculator({ mid: 3000, rate: 2982, markupBps: 60 }), now)).toBeNull();
    expect(await altitudeBusinessPrice(request, calculator({ mid: 0.1, rate: 0.0996 }), now)).toBeNull();
  });

  it("makes no requests for unreviewed accounts, instructions and currency pairs", async () => {
    const read = calculator();
    const others: PriceCheckInput[] = [
      { ...request, sourceCurrency: "CAD" }, { ...request, destinationCountry: "CO" },
      { ...request, destinationCurrency: "DOP", destinationCountry: "DO" }, { ...request, amount: 1100.001 },
      { ...request, context: { ...request.context, direction: "receive" } },
      { ...request, context: { ...request.context, country: "CA" } },
      { ...request, context: { ...request.context, profile: "personal" } },
      { ...request, context: { ...request.context, purpose: "salary" } },
      { ...request, context: { ...request.context, paymentMethod: "wire" } },
    ];
    for (const q of others) expect(await altitudeBusinessPrice(q, read, now)).toBeNull();
    expect(read).not.toHaveBeenCalled();
  });

  it.each([{ rate: 20 }, { markupBps: 60, rate: 19.88 }, { mid: "20" }, { rate: -1 }, { fee: 1 },
    { asOf: null }, { asOf: "2026-12-24T12:01:00Z" }, { asOf: "2026-12-24T11:50:00Z" }])(
    "withholds stale or inconsistent board %j", async change => {
      expect(await altitudeBusinessPrice(request, calculator(change), now)).toBeNull();
    });

  it("honors a calculator pause across markets", async () => {
    const read = vi.fn<typeof fetch>(async () => new Response(null, { status: 429, headers: { "retry-after": "300" } }));
    expect(await altitudeBusinessPrice(request, read, now)).toBeNull();
    expect(await altitudeBusinessPrice({ ...request, destinationCurrency: "BRL", destinationCountry: "BR" }, read, now)).toBeNull();
    expect(read).toHaveBeenCalledTimes(1);
  });

  it.each([20, 30, null])("only compares the published receipt with corroborating FX (%s)", async rate => {
    const read: typeof fetch = async url => {
      if (String(url) === "https://altitude.xyz/api/fx-rate?to=MXN") return Response.json(sample);
      if (rate && String(url).startsWith("https://api.frankfurter.dev/"))
        return Response.json([{ base: "USD", quote: "MXN", date: "2026-12-24", rate }]);
      return new Response(null, { status: 503 });
    };
    const result = await comparePrices(request, { now, fetcher: read, fallbackFetcher: read });
    const rows = result.rows.filter(row => row.providerSlug === "altitude");
    if (rate !== 20) expect(rows).toHaveLength(0);
    else {
      expect(rows).toHaveLength(1);
      expect(rows[0]).toMatchObject({ basis: "published", costComplete: true, partial: false,
        recipientAmount: 19920, profileAssessment: { priceApplicable: true } });
    }
  });
});
