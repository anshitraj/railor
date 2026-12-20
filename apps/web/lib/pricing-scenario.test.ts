import { describe, expect, it } from "vitest";
import { positionLimits, scenario, type Quote } from "./market-benchmark";
import { comparableFee, comparableRate, simulatePricing, type PricingInput } from "./pricing-scenario";

const quote = (slug: string, payout: number, props: Partial<Quote> = {}): Quote => ({
  name: slug, slug, payout, date: "2026-05-01", basis: "live_public", url: null, bps: null,
  feeCurrency: "USD", fee: 1000 - payout, rate: 1, ...props,
});
const peers = [quote("second", 940), quote("best", 980), quote("third", 930)];
const base: PricingInput = {
  from: "USD", to: "EUR", amount: 1000, current: 960, peers,
  target: { kind: "first" }, volume: 1000, fundingRate: 1, contribution: 25,
};
function calculate(overrides: Partial<PricingInput> = {}) {
  const result = simulatePricing({ ...base, ...overrides });
  if (!result.ok) throw new Error(result.error);
  return result;
}

describe("what-if pricing", () => {
  it("matches the existing cost, rank and floor calculation without shocks", () => {
    const result = calculate({ minimum: 10 });
    const original = scenario(960, 980, peers, base)!;
    const limits = positionLimits(960, peers, base, 10)!;
    expect(result).toMatchObject({ ...original, ...limits, proposed: 980, beforeMonthly: 25000,
      afterMonthly: 5000, monthlyDelta: -20000, breakEvenVolume: 5000 });
  });

  it("ranks against one competitor, re-sorts projected peers and preserves observed inputs", () => {
    const q = Object.freeze(quote("only", 970));
    expect(calculate({ peers: [q] })).toMatchObject({ beforeRank: 2, afterRank: 1 });
    const result = calculate({ competitor: { slug: "second", kind: "payout", pct: 10 } });
    expect(result.peers.map(p => p.slug)).toEqual(["second", "best", "third"]);
    expect(result.peers[0]).toMatchObject({ payout: 1034, rate: null, fee: null });
    expect(result.proposed).toBe(1034);
    expect(peers.map(p => p.payout)).toEqual([940, 980, 930]);
  });

  it("models a competitor fee cut during FX stress and an explicit volume increase once each", () => {
    const result = calculate({ competitor: { slug: "best", kind: "fee", pct: -20 }, fxPct: -3, demandPct: 10 });
    expect(result.peers[0]).toMatchObject({ payout: 954.48, rate: 0.97, fee: 16 });
    expect(result).toMatchObject({ beforeRank: 2, afterRank: 1, proposed: 954.48, increment: -5.52,
      projectedVolume: 1100, breakEvenVolume: 25000, extraTransfers: 23900 });
    expect(result.cost).toBeCloseTo(24);
    expect(result.after).toBeCloseTo(1);
    expect(result.monthlyCost).toBeCloseTo(26400);
    expect(result.monthlyDelta).toBeCloseTo(-23900);
    expect(result.lift).toBeCloseTo(24);
  });

  it("distinguishes locking a payout from holding its FX spread", () => {
    const options: PricingInput = { ...base, target: { kind: "payout", value: 960 }, fxPct: -10 };
    expect(calculate(options)).toMatchObject({ proposed: 864, cost: 0, after: 25, afterRank: 2, monthlyDelta: 0 });
    const fixed = calculate({ ...options, trackFx: false });
    expect(fixed).toMatchObject({ proposed: 960, increment: 0, afterRank: 1, breakEvenVolume: null, extraTransfers: null });
    expect(fixed.cost).toBeCloseTo(960 / 0.9 - 960);
    expect(fixed.after).toBeLessThan(0);
  });

  it("uses the scenario market for rank targets, rounding the median upward to the nearest cent", () => {
    expect(calculate({ target: { kind: "third" }, competitor: { slug: "all", kind: "payout", pct: 10 } }))
      .toMatchObject({ proposed: 1023, afterRank: 3 });
    expect(calculate({ target: { kind: "median" }, peers: [quote("one", 970), quote("two", 975.01)] }))
      .toMatchObject({ proposed: 972.51, afterRank: 2 });
    expect(calculate({ target: { kind: "hold" }, fxPct: 10 }))
      .toMatchObject({ beforeRank: 2, afterRank: 2, proposed: 1034 });
    expect(calculate({ peers: [quote("one", 970), quote("two", 970)] }))
      .toMatchObject({ beforeRank: 3, afterRank: 1, hold: null });
  });

  it("finds the best tie within the margin floor after funding changes and rounds the cap down", () => {
    const target = { kind: "affordable" } as const;
    const result = calculate({ target, minimum: 5.001, fxPct: -10 });
    expect(result).toMatchObject({ cap: 881.99, affordable: { payout: 864, rank: 2 }, proposed: 864 });
    const locked = calculate({ target: { kind: "payout", value: 960 }, trackFx: false, minimum: 5.001, fxPct: -10 });
    expect(locked.affordable?.payout).toBe(result.proposed);
    expect(calculate({ target, minimum: 5, fxPct: -10 }))
      .toMatchObject({ cap: 882, affordable: { payout: 882, rank: 1 }, proposed: 882 });
    expect(calculate({ target, minimum: 30 })).toMatchObject({ cap: 955, proposed: 955, after: 30 });
    expect(simulatePricing({ ...base, target, minimum: 1000 })).toMatchObject({ ok: false });
  });

  it("keeps every affordable recommendation within its floor, even when funding and demand both move", () => {
    const minimum = 3.42;
    for (const fxPct of [-24.5, -3, 0, 5.3, 11]) {
      for (const fundingRate of [0.105, 0.93755, 1.22, 100]) {
        const options: PricingInput = { ...base, fxPct, fundingRate, minimum, demandPct: -37, target: { kind: "affordable" } };
        const result = calculate(options);
        expect(result.after!).toBeGreaterThanOrEqual(minimum - 1e-8);
        const marginAt = (payout: number) => base.contribution! + base.current / fundingRate - payout / result.fundingRate!;
        expect(marginAt(result.cap!)).toBeGreaterThanOrEqual(minimum - 1e-8);
        expect(marginAt(result.cap! + 0.01)).toBeLessThan(minimum);
        expect(result.afterMonthly).toBeCloseTo(marginAt(result.proposed) * 630);
        expect(result.breakEvenVolume! * result.after!).toBeGreaterThanOrEqual(result.beforeMonthly! - 1e-8);
        expect((result.breakEvenVolume! - 1) * result.after!).toBeLessThan(result.beforeMonthly!);
      }
    }
  });

  it("leaves missing costs and volume unknown, keeps ranking and honors entered margin", () => {
    expect(calculate({ fundingRate: undefined, volume: undefined }))
      .toMatchObject({ afterRank: 1, cost: null, after: null, afterMonthly: null, cap: null, extraTransfers: null });
    expect(calculate({ contribution: undefined }))
      .toMatchObject({ beforeMonthly: null, afterMonthly: null, cost: 20, monthlyCost: 20000, lift: null });
    expect(calculate({ contribution: 20 })).toMatchObject({ after: 0, breakEvenVolume: null, extraTransfers: null });
  });

  it("rounds projected transfers to whole counts, and rounds break-even up", () => {
    const target = { kind: "payout", value: 970 } as const;
    expect(calculate({ target, volume: 11, demandPct: 5 }))
      .toMatchObject({ projectedVolume: 12, breakEvenVolume: 19, extraTransfers: 7 });
    expect(calculate({ target, demandPct: -100 }))
      .toMatchObject({ projectedVolume: 0, monthlyCost: 0, monthlyDelta: -25000, breakEvenVolume: 1667, extraTransfers: 1667 });
    expect(calculate({ target, demandPct: 75 })).toMatchObject({ extraTransfers: 0, monthlyDelta: 1250 });
  });
});

describe("fee and quoted rate scenarios", () => {
  it("applies a fee delta at the current quote rate and computes new rates on the net amount", () => {
    const own = { current: 864, ownFee: 40, ownRate: 0.9 };
    expect(calculate({ ...own, target: { kind: "fee", value: 30 } }))
      .toMatchObject({ proposed: 873, cost: 9, after: 16 });
    expect(calculate({ ...own, target: { kind: "rate", value: 0.92 } }))
      .toMatchObject({ proposed: 883.2, increment: 19.2 });
    expect(calculate({ ...own, ownRate: undefined, target: { kind: "fee", value: 0 } }))
      .toMatchObject({ proposed: 900 });
    expect(calculate({ target: { kind: "rate", value: 0.92 } })).toMatchObject({ proposed: 920 });
  });

  it("handles an explicitly free route separately from unknown or inconsistent fees", () => {
    const free = quote("no-fee", 1000);
    expect(comparableFee(free, 1000, "USD")).toBe(0);
    expect(comparableRate(free, 1000, "USD")).toBe(1);
    expect(calculate({ competitor: { kind: "fee", slug: "all", pct: -100 } }).peers.map(p => p.payout))
      .toEqual([1000, 1000, 1000]);
    for (const fields of [{ fee: null }, { feeCurrency: null }, { feeCurrency: "EUR" }, { fee: 1000 },
      { fee: -1 }, { rate: 0.94 }, { rate: null }]) {
      const bad = quote("missing", 960, fields);
      expect(comparableFee(bad, 1000, "USD")).toBeNull();
      expect(comparableRate(bad, 1000, "USD")).toBeNull();
      expect(simulatePricing({ ...base, peers: [...peers, bad], competitor: { kind: "fee", slug: "all", pct: -10 } }))
        .toMatchObject({ ok: false });
      expect(calculate({ peers: [...peers, bad], competitor: { kind: "fee", slug: "best", pct: -10 } }).proposed)
        .toBe(982);
    }
  });

  it("rejects invalid inputs and unmatched comparisons without reporting made-up numbers", () => {
    const invalid: Partial<PricingInput>[] = [
      { fxPct: -100 }, { demandPct: -100.1 }, { demandPct: 10, volume: undefined }, { volume: 10.1 },
      { volume: 0 }, { fundingRate: 0 }, { contribution: -1 }, { fundingRate: NaN }, { minimum: Infinity },
      { current: Number.MAX_VALUE }, { amount: 0 }, { amount: NaN }, { peers: [] }, { from: "EUR" },
      { peers: [quote("one", 10), quote("two", 10, { basis: "published" })] },
      { peers: [quote("one", 10), quote("two", 10, { date: "2026-03-01" })] },
      { peers: [quote("one", 10), quote("market:ONE", 12)] },
      { target: { kind: "fee", value: 12 } }, { ownFee: 5, ownRate: 11, target: { kind: "fee", value: 10 } },
      { target: { kind: "third" }, peers: [quote("one", 5)] }, { target: { kind: "rate", value: 0 } },
      { competitor: { kind: "fee", slug: "unknown", pct: 5 } }, { competitor: { kind: "payout", slug: "all", pct: -100 } },
      { target: { kind: "payout", value: Infinity } }, { target: { kind: "affordable" }, fundingRate: undefined },
    ];
    for (const input of invalid) expect(simulatePricing({ ...base, ...input })).toMatchObject({ ok: false });
  });
});
