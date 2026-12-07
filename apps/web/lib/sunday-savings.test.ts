import { describe, expect, it } from "vitest";
import { exportCsv } from "./sunday-export";
import { costBps, detectMovesAllAmounts, partnerCostBps, partnerSavings, standingsAllAmounts, toCsv, type PartnerCost, type SnapshotRow } from "./sunday-watch-rules";
import { parseBitsoBids, parseBitsoTakerFee, parseCoinsPhBids, rampSpreadBps, walkBids } from "./stablecoin-ramp-rules";

const row = (providerSlug: string, recipientAmount: number, amount: number, midMarketRate: number | null = 83.5): SnapshotRow => ({
  providerSlug, providerName: providerSlug[0]!.toUpperCase() + providerSlug.slice(1), amount, recipientAmount, midMarketRate,
});
const corridor = { from: "USD", to: "INR" };
const watch = { companySlug: "wise", companyName: "Wise", rivals: [], thresholdBps: 10 };
const partner: PartnerCost = { from: "USD", to: "INR", name: "My bank", feeBps: 50, fxMarkupBps: 50, fixedFee: 0, monthlyVolume: 1_000_000, typicalAmount: 10_000 };
const today = [row("wise", 83_000, 1_000), row("remitly", 82_900, 1_000), row("wise", 831_000, 10_000), row("remitly", 829_000, 10_000), row("wise", 8_300_000, 100_000)];

describe("Sunday at every send amount", () => {
  it("reports moves separately at each amount both days priced", () => {
    const before = [row("wise", 83_000, 1_000), row("remitly", 82_900, 1_000), row("wise", 831_000, 10_000), row("remitly", 829_000, 10_000)];
    const after = [row("wise", 83_000, 1_000), row("remitly", 82_900, 1_000), row("wise", 831_000, 10_000), row("remitly", 832_000, 10_000), row("wise", 8_300_000, 100_000)];
    const alerts = detectMovesAllAmounts(corridor, before, after, watch, { previous: "2026-12-06", current: "2026-12-07" });
    expect(alerts.map((a) => [a.kind, a.providerSlug, a.amount])).toEqual([
      ["price_move", "remitly", 10_000],
      ["new_leader", "remitly", 10_000],
    ]);
  });

  it("gives a standing per amount, smallest first", () => {
    expect(standingsAllAmounts(corridor, today, watch, "2026-12-07").map((s) => [s.amount, s.company?.rank, s.headroomBps])).toEqual([
      [1_000, 1, 12],
      [10_000, 1, 24],
      [100_000, 1, null],
    ]);
  });
});

describe("payout partner savings", () => {
  it("prices the partner's fee, flat fee and FX markup in bps", () => {
    expect(partnerCostBps(partner, 10_000)).toBe(100);
    expect(partnerCostBps({ feeBps: 0, fxMarkupBps: 0, fixedFee: 25 }, 1_000)).toBe(250);
    expect(costBps(10_000, 831_000, 83.5)).toBe(48);
  });

  it("compares the partner with the cheapest provider at the nearest priced amount", () => {
    expect(partnerSavings(partner, today, "2026-12-07")).toEqual({
      partner: "My bank",
      corridor: "USD→INR",
      from: "USD",
      pricedAmount: 10_000,
      observedOn: "2026-12-07",
      partnerBps: 100,
      best: { slug: "wise", name: "Wise", bps: 48 },
      savingBps: 52,
      monthlySaving: 5_200,
      annualSaving: 62_400,
    });
  });

  it("says when the partner already beats every public price, and gives nothing without a mid-market rate", () => {
    expect(partnerSavings({ ...partner, feeBps: 0, fxMarkupBps: 25 }, today, "2026-12-07")?.savingBps).toBe(-23);
    expect(partnerSavings(partner, today.map((r) => ({ ...r, midMarketRate: null })), "2026-12-07")).toBeNull();
  });
});

describe("exports", () => {
  it("writes CSV a spreadsheet can't run as a formula", () => {
    expect(toCsv(["a", "b"], [["x,y", '=HYPERLINK("e")'], [-5, null]])).toBe('a,b\r\n"x,y","\'=HYPERLINK(""e"")"\r\n-5,\r\n');
  });

  it("exports savings with the same fields the API returns", () => {
    const saving = partnerSavings(partner, today, "2026-12-07")!;
    expect(exportCsv("savings", { alerts: [], standing: [], savings: [saving] })).toBe(
      "observed_on,partner,corridor,priced_amount,partner_cost_bps,cheapest_provider,cheapest_cost_bps,saving_bps,monthly_saving,annual_saving,currency\r\n"
      + "2026-12-07,My bank,USD→INR,10000,100,Wise,48,52,5200,62400,USD\r\n",
    );
  });
});

describe("stablecoin off-ramp books", () => {
  it("walks the bids for the exact amount and takes the published fee", () => {
    expect(walkBids([[19.9, 1_000], [20, 500]], 1_000, 0.0078)).toEqual({ recipient: 19_794.39, averagePrice: 19.95, bestBid: 20 });
    expect(walkBids([[20, 500]], 1_000)).toBeNull();
    expect(rampSpreadBps(1_000, 83_000, 83.5)).toBe(60);
  });

  it("reads Bitso's and Coins.ph's public books", () => {
    expect(parseBitsoBids({ payload: { bids: [{ price: "19.754", amount: "65500" }, { price: "x", amount: "1" }] } })).toEqual([[19.754, 65_500]]);
    expect(parseBitsoTakerFee({ payload: [{ book: "btc_mxn", fees: { flat_rate: { taker: "0.0065" } } }, { book: "usdt_mxn", fees: { flat_rate: { taker: "0.0078" } } }] }, "usdt_mxn")).toBe(0.0078);
    expect(parseBitsoTakerFee({ payload: [] }, "usdt_mxn")).toBeNull();
    expect(parseCoinsPhBids({ bids: [["64.01", "206778.44"]] })).toEqual([[64.01, 206_778.44]]);
  });
});
