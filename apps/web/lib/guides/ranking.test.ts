import { describe, expect, it } from "vitest";
import type { PriceCheckResult, PriceRow } from "@railor/core";
import { comparisonColumns } from "./comparison";
import { rankProviders } from "./ranking";

const NOW = Date.parse("2026-11-25T12:00:00Z");

const row = (providerSlug: string, providerName: string, recipientAmount: number | null, extra: Partial<PriceRow> = {}): PriceRow => ({
  // Fictional providers can have complete schedules but are not verified live adapters.
  providerSlug, providerName, basis: "published", recipientAmount, feeAmount: 0, feeCurrency: "USD", rate: 92, totalCostPct: 0.01, partial: false,
  delivery: "Minutes", observedAt: "2026-11-25T11:58:00Z", source: { label: "Provider calculator" }, notes: [], ...extra,
});

const result = (rows: PriceRow[], extra: Partial<PriceCheckResult> = {}) => ({
  input: { sourceCurrency: "USD", destinationCurrency: "INR", amount: 1000, includeMarket: true },
  rows,
  generatedAt: "2026-11-25T12:00:00Z",
  reference: null,
  ...extra,
} as unknown as PriceCheckResult);

describe("ranking the providers for a guide", () => {
  it("never ranks a rate-only provider, a promo, or a stale or incomplete quote as a payout", () => {
    const providers = rankProviders(result([
      row("nala", "Rate example", 99_999, { basis: "live_public", feeAmount: null }),
      row("wise", "Complete example", 91_234, { basis: "live_public", feeAmount: 7 }),
      row("xoom", "Expired example", 98_765, { basis: "live_public", observedAt: "2026-11-24T11:00:00Z" }),
      row("discount", "Promo example", 94_512, { reportedDiscount: true }),
      row("partial", "Missing cost", 95_654, { costComplete: false }),
      row("fx", "Unknown spread", 97_654, { partial: true }),
    ]), NOW);
    expect(providers.filter(p => p.comparable)).toMatchObject([{ slug: "wise", fee: "7 USD", collected: "Collected 25 Nov, 11:58 UTC" }]);
    expect(providers.find(p => p.slug === "nala")).toMatchObject({ comparable: false, label: "Rate only", fee: null });
    expect(providers.map(p => p.slug)).not.toContain("xoom");
    expect(providers.map(p => p.slug)).not.toContain("fx");
  });

  it("orders by what arrives, and puts dated estimates after every current price", () => {
    const ranked = rankProviders(result([
      row("a", "Provider A", 92_000),
      row("estimate", "Estimate Co", 99_000, { basis: "market_estimate", observedAt: "2026-11-25T11:00:00Z" }),
      row("b", "Provider B", 93_000),
    ]), NOW);
    const slugs = ranked.map((provider) => provider.slug);
    expect(slugs.slice(0, 2)).toEqual(["b", "a"]);
    // A dated estimate never outranks a current price, however large it is.
    if (slugs.includes("estimate")) expect(slugs.at(-1)).toBe("estimate");
  });

  it("lists a provider once, keeps the best of its rows and caps the list", () => {
    const rows = Array.from({ length: 14 }, (_, index) => row(`p${index}`, `Provider ${index}`, 90_000 + index));
    rows.push(row("p3", "Provider 3 · second product", 95_000));
    const ranked = rankProviders(result(rows), NOW, 10);
    expect(ranked).toHaveLength(10);
    expect(ranked.filter((provider) => provider.slug === "p3")).toHaveLength(1);
    expect(ranked[0]).toMatchObject({ slug: "p3", amount: 95_000 });
  });

  it("drops rows with no amount, and marks an offer as an offer", () => {
    const ranked = rankProviders(result([
      row("none", "No Price", null),
      row("promo", "Promo", 93_500, { publicOffer: { kind: "first_transfer", fundingMethod: "ACH", payoutMethod: "Bank account", displayUntil: "2026-11-26T12:00:00Z" } }),
    ]), NOW);
    expect(ranked.map((provider) => provider.slug)).toEqual(["promo"]);
    expect(ranked[0]).toMatchObject({ offer: true, label: "First-transfer offer" });
  });

  const firstTransfer: Partial<PriceRow> = { publicOffer: { kind: "first_transfer", fundingMethod: "ACH", payoutMethod: "Bank account", displayUntil: "2026-11-26T12:00:00Z" } };

  it("never puts a one-time offer above a regular price, even a dated one", () => {
    const ranked = rankProviders(result([
      row("promo", "Promo", 93_500, firstTransfer),
      row("steady", "Steady", 92_000),
    ]), NOW);
    expect(ranked.map((provider) => provider.slug)).toEqual(["steady", "promo"]);
  });

  it("lists a provider at its regular price when it also has an offer", () => {
    const ranked = rankProviders(result([
      row("a", "Provider A", 93_500, firstTransfer),
      row("a", "Provider A", 92_000),
    ]), NOW);
    expect(ranked).toHaveLength(1);
    expect(ranked[0]).toMatchObject({ amount: 92_000, offer: false });
  });

  it("keeps offers on a full list", () => {
    const rows = Array.from({ length: 12 }, (_, index) => row(`p${index}`, `Provider ${index}`, 90_000 + index));
    rows.push(row("promo", "Promo", 93_500, firstTransfer));
    const ranked = rankProviders(result(rows), NOW, 10);
    expect(ranked).toHaveLength(10);
    expect(ranked[0]).toMatchObject({ slug: "p11", offer: false });
    expect(ranked.at(-1)).toMatchObject({ slug: "promo", offer: true });
  });

  it("shows a cost only when every cost is known", () => {
    const ranked = rankProviders(result([row("known", "Known", 93_000), row("partial", "Partial", 92_000, { partial: true, feeAmount: 5 })]), NOW);
    expect(ranked.find((provider) => provider.slug === "known")!.costPct).toBe(0.01);
    expect(ranked.find((provider) => provider.slug === "partial")!.costPct).toBeNull();
  });

  it("keeps live/complete quotes ahead of partial published references and populates delivery fallback", () => {
    const ranked = rankProviders(result([
      row("hiwipay", "HiWiPay", 1083.12, { basis: "published", partial: true, feeCurrency: "INR", feeAmount: 50, rate: 0.0108312, delivery: null }),
      row("wise", "Wise", 1075.00, { basis: "live_public", partial: false, feeCurrency: "INR", feeAmount: 650, rate: 0.01082, delivery: "Same day" }),
    ], { input: { sourceCurrency: "INR", destinationCurrency: "USD", amount: 100_000, includeMarket: true } as PriceCheckResult["input"] }), NOW);
    expect(ranked.map((p) => p.slug)).toEqual(["wise", "hiwipay"]);
    expect(ranked[1]!.delivery).toBe("1–2 business days");
  });
});

describe("comparisonColumns", () => {
  it("ranks live quotes before partial references, avoids false 0.00% markup, and resolves delivery fallback", () => {
    const { columns } = comparisonColumns(
      result([
        row("hiwipay", "HiWiPay", 1083.12, { basis: "published", partial: true, feeCurrency: "INR", feeAmount: 0, rate: 0.0108312, delivery: null }),
        row("wise", "Wise", 1074.50, { basis: "live_public", partial: false, feeCurrency: "INR", feeAmount: 650, rate: 0.010815, delivery: null }),
      ], {
        input: { sourceCurrency: "INR", destinationCurrency: "USD", amount: 100_000, includeMarket: true } as PriceCheckResult["input"],
        reference: { rate: 0.0108312, source: "Wise", observedAt: "2026-11-25T11:58:00Z" },
      }),
      NOW,
      "INR",
      "USD",
      100_000,
    );

    expect(columns.map((c) => c.slug)).toEqual(["wise", "hiwipay"]);
    expect(columns[0]!.partial).toBe(false);
    expect(columns[0]!.delivery).toBe("Seconds to 2 working days");

    expect(columns[1]!.partial).toBe(true);
    expect(columns[1]!.receives).toContain("(ref.)");
    expect(columns[1]!.fee).toContain("+ FX spread");
    expect(columns[1]!.rate).toContain("(ref.)");
    expect(columns[1]!.markup).toBe("Quoted by provider");
    expect(columns[1]!.delivery).toBe("1–2 business days");
  });
});
