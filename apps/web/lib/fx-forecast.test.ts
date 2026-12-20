import { describe, expect, it } from "vitest";
import { forecastFx, type ForecastInput } from "./fx-forecast";

const DAY = 86_400_000;
const date = (base: string, offset: number) =>
  new Date(Date.parse(base) + offset * DAY).toISOString().slice(0, 10);
const asOf = "2026-04-15"; // Wednesday
const series = (count: number, end = asOf) => Array.from({ length: count }, (_, i) => ({
  date: date(end, i + 1 - count),
  reference: 1000 + ((i * 13) % 17) + 4 * Math.sin(i),
}));
const input: ForecastInput = { amount: 1000, days: series(30), asOf, horizon: 7 };
const simulate = (options: Partial<ForecastInput> = {}) => forecastFx({ ...input, ...options });

describe("reference exchange-rate forecast", () => {
  it("aligns an unrounded rate and a proportional payout with the selected UTC snapshot", () => {
    const days = series(30).map(d => ({ ...d, midMarketRate: d.reference / 1e9, midMarket: 0 }));
    const result = simulate({ days, payout: 25 });
    const rate = days.at(-1)!.midMarketRate;
    expect(result).toMatchObject({
      ok: true, asOf, referenceDate: asOf, sample: 21, paths: 4096, available: [1, 7], spot: rate,
    });
    expect(result.points).toHaveLength(8);
    expect(result.points[0]).toEqual({
      date: asOf, low: rate, median: rate, high: rate, payout: { low: 25, median: 25, high: 25 },
    });
    for (const [i, p] of result.points.entries()) {
      expect(p.date).toBe(date(asOf, i));
      expect(p.low).toBeGreaterThan(0);
      expect(p.low).toBeLessThanOrEqual(p.median);
      expect(p.median).toBeLessThanOrEqual(p.high);
      for (const percentile of ["low", "median", "high"] as const) {
        expect(p.payout![percentile]).toBeCloseTo(25 * p[percentile] / rate, 10);
      }
    }
    expect(result.points[7]!.low).toBeLessThan(result.points[7]!.high);
  });

  it("uses reference totals per source unit without inferring a payout", () => {
    const result = simulate();
    expect(result.spot).toBe(input.days.at(-1)!.reference! / input.amount);
    expect(result.points.every(p => p.payout === null)).toBe(true);
    expect(result.coverage).toBeNull();
  });

  it("is stable under reordering, identical duplicates and future data, including in the rolling check", () => {
    const days = series(90);
    const original = simulate({ days });
    const future = { date: date(asOf, 1), reference: 100000 };
    expect(simulate({ days: [future, days[3]!, ...days].reverse() })).toEqual(original);
    expect(original.coverage?.total).toBe(12);
    const long = simulate({ days, horizon: 30 });
    expect(long.available).toEqual([1, 7, 14, 30]);
    expect(long.points.slice(0, 8)).toEqual(original.points);
    expect(long.points).toHaveLength(31);
  });

  it("checks realized rates against forecasts made using only the history then available", () => {
    const days = series(38);
    let matched = 0;
    let total = 0;
    for (const [i, actual] of days.entries()) {
      if (i < 7 || [0, 6].includes(new Date(actual.date).getUTCDay())) continue;
      const forecast = simulate({ days: days.slice(0, i - 6), asOf: days[i - 7]!.date });
      if (!forecast.ok) continue;
      const p = forecast.points.at(-1)!;
      if (actual.reference / 1000 >= p.low && actual.reference / 1000 <= p.high) matched++;
      total++;
    }
    expect(total).toBeGreaterThanOrEqual(3);
    expect(simulate({ days }).coverage).toEqual({ total, matched });
  });

  it("uses Friday over a missing weekend, keeps weekend paths flat and rejects a weekend-only horizon", () => {
    const days = series(30, "2026-04-17");
    const result = simulate({ days, asOf: "2026-04-18" });
    expect(result).toMatchObject({ ok: true, referenceDate: "2026-04-17", available: [7] });
    const [sat, sun, mon] = result.points;
    expect(sun).toEqual({ ...sat, date: "2026-04-19" });
    expect(mon!.high).toBeGreaterThan(mon!.low);
    expect(simulate({ days, asOf: "2026-04-17", horizon: 1 })).toMatchObject({ ok: false, available: [7] });
    expect(simulate({ days, asOf: "2026-04-17", today: "2026-04-20" }).ok).toBe(true);
    expect(simulate({ days, asOf: "2026-04-17", today: "2026-04-21" }).ok).toBe(false);
  });

  it("counts no artificial movements across missing weekdays or conflicting duplicate dates", () => {
    const days = series(30);
    const missing = days.filter(d => d.date !== "2026-04-08");
    const conflict = [...days, { date: "2026-04-08", reference: 5 }];
    expect(simulate({ days: missing }).sample).toBe(19);
    expect(simulate({ days: conflict })).toEqual(simulate({ days: missing }));
    expect(simulate({ days: days.filter(d => ![0, 6].includes(new Date(d.date).getUTCDay())) })).toEqual(simulate());
  });

  it("withholds thin, flat, discontinuous, corrupt or overly long forecasts", () => {
    const days = series(30);
    for (const options of [
      { days: series(7) },
      { days: days.map(d => ({ ...d, reference: 1000 })) },
      { days: days.map(d => ({ ...d, reference: d.date === "2026-04-08" ? 5 : d.reference })) },
      { days: series(90).filter((_, i) => i % 3 !== 1) },
      { days: days.slice(0, -1) },
      { days: [...days.slice(0, -1), { date: asOf, reference: 0 }] },
      { asOf: "2026-02-31" }, { today: "2026-04-14" }, { today: "2026-04-18" },
      { amount: 0 }, { amount: Infinity }, { payout: NaN }, { payout: -1 },
      { horizon: 30 as const },
    ]) {
      expect(simulate(options)).toMatchObject({
        ok: false, reason: expect.any(String), paths: 0, points: [], coverage: null,
      });
    }
    expect(simulate({ horizon: 14 }).available).toEqual([1, 7]);
  });
});
