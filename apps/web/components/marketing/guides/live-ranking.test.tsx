import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import type { PriceRow } from "@railor/core";
import { UsdInrFeeTable } from "../seo/live-blocks";
import { LiveRanking } from "./live-ranking";

const loadPricePage = vi.hoisted(() => vi.fn());
vi.mock("../../../lib/pricing", () => ({ loadPricePage }));

function sample(complete: boolean) {
  const observedAt = new Date(Date.now() - 60_000).toISOString();
  const base = {
    basis: "live_public" as const, rate: 92, partial: false, feeCurrency: "USD", observedAt,
    source: { label: "Sample calculator" }, delivery: null, totalCostPct: 0.01, notes: [],
  };
  const rows: PriceRow[] = [
    { ...base, providerSlug: "nala", providerName: "Rate Example", feeAmount: null, recipientAmount: 99999 },
    ...(complete ? [{ ...base, providerSlug: "wise", providerName: "Wise", feeAmount: 5, recipientAmount: 91540 }] : []),
  ];
  const input = { amount: 1000, sourceCurrency: "USD", destinationCurrency: "INR" };
  loadPricePage.mockResolvedValue({ result: { input, rows, generatedAt: observedAt } });
}

describe("public guide and fee table", () => {
  it("renders only comparable amounts and ties the fee and collection time to the provider", async () => {
    sample(true);
    const guide = renderToStaticMarkup(await LiveRanking({ amount: 1000, signedIn: false }));
    const list = guide.match(/<ol\b[\s\S]*?<\/ol>/)?.[0] ?? "";
    expect(list).toContain("91,540.00");
    expect(list).toContain("Transfer fee 5 USD");
    expect(list).toContain("<time");
    expect(list).toContain("Collected");
    expect(list).not.toContain("Rate Example");
    expect(guide).toContain("Rate Example (Rate only)");
    expect(guide).toContain("/prices/usd-to-inr-personal");
    const fees = renderToStaticMarkup(await UsdInrFeeTable());
    expect(fees).toContain("91,540.00");
    expect(guide + fees).not.toContain("99,999");
  });

  it("shows no winner or sample amount when only a rate is available", async () => {
    sample(false);
    const guide = renderToStaticMarkup(await LiveRanking({ amount: 500, signedIn: false }));
    expect(guide).toContain("No comparable payout");
    expect(guide).not.toContain("<ol");
    expect(guide).not.toContain("/prices/usd-to-inr-personal");
    expect(renderToStaticMarkup(await UsdInrFeeTable())).not.toContain("<table");
  });
});
