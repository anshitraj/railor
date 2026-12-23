import { describe, expect, it, vi } from "vitest";
import { fetchBdtHistory, parseBdtHistory } from "../public-pricing/bdt-history.js";

const now = new Date("2026-01-04T18:00:00Z");
const dates = ["2025-12-28", "2025-12-29", "2025-12-30", "2025-12-31", "2026-01-01", "2026-01-02", "2026-01-03"];
const week = dates.map((date, index) => ({ time: `${date}T03:00:00Z`, rate: 3 + index }));
const entry = (id = "ria", samples: unknown[] = week) => ({
  provider_id: id, provider: "Synthetic label", snapshots_oldest_first: samples,
});
const body = (providers: unknown[] = [entry()]) => ({
  schema_version: 3, currency: "GBP", unit: "BDT per 1 GBP", generated_at: now.toISOString(), providers,
});
const parse = (value: unknown) => parseBdtHistory(value, "GBP", now);

describe("BDT provider history", () => {
  it("keeps the last observation on each completed UTC date and preserves its source time", () => {
    const latest = { time: "2026-01-04T00:30:00+01:00", rate: 77 };
    const data = body([entry("taptapsend", [
      { time: "2025-12-27T23:59:59Z", rate: 99 }, latest, ...week.slice().reverse(),
      { time: "2026-01-04T00:00:00Z", rate: 100 },
    ])]);
    const result = parse(data);
    expect(result).toEqual([{
      providerSlug: "taptap-send", providerName: "Synthetic label",
      sourceCurrency: "GBP", destinationCurrency: "BDT",
      sourceUrl: "https://bdt-rates.com/api/v1/history/gbp.json",
      observations: week.map((sample, i) => ({
        date: dates[i], observedAt: i === 6 ? latest.time : sample.time, rate: i === 6 ? latest.rate : sample.rate,
      })),
    }]);
  });

  it("never fills gaps from another provider, repeated samples, summaries or adjacent dates", () => {
    const first = entry("ria", [...week.slice(1), ...week.slice(1)]);
    const second = entry("wise", week.slice(0, 6));
    expect(parse(body([{ ...first, summary: { latest: 5 } }, second]))).toEqual([]);
  });

  it("ignores unknown IDs and malformed samples without losing unrelated complete series", () => {
    const invalid = [null, 0, -1, "5", Infinity].map(rate => ({ ...week[0], rate }));
    const data = body([
      null, entry("unknown"), entry("ria", [...invalid, { time: dates[0], rate: 8 }, ...week.slice(1)]),
      entry("acemoney"), entry("acemoney"),
    ]);
    expect(parse(data).map(row => row.providerSlug)).toEqual(["ace-money-transfer"]);
  });

  it("rejects inconsistent metadata and observations after file generation", () => {
    for (const bad of [
      { currency: "USD" }, { schema_version: 0 }, { unit: "GBP per 1 BDT" },
      { generated_at: "2025-12-25T12:00:00Z" }, { generated_at: "" },
    ]) expect(parse({ ...body(), ...bad })).toEqual([]);
  });

  it("keeps the two Bahraini exchange houses distinct", () => {
    const file = { ...body([entry("bfc"), entry("zenj")]), currency: "BHD", unit: "BDT per 1 BHD" };
    expect(parseBdtHistory(file, "BHD", now).map(item => item.providerSlug))
      .toEqual(["bahrain-financing-company", "zenj-exchange-co"]);
  });

  it("requests all providers once, enforcing the source's hourly ceiling", async () => {
    const get = vi.fn(async () => Response.json(body([entry(), entry("moneygram")])));
    expect(await fetchBdtHistory("../GBP", now, get)).toEqual([]);
    expect(await fetchBdtHistory("GBP", now, get)).toHaveLength(2);
    expect(await fetchBdtHistory("GBP", now, get)).toEqual([]);
    expect(get).toHaveBeenCalledTimes(1);
    expect(get).toHaveBeenCalledWith("https://bdt-rates.com/api/v1/history/gbp.json",
      expect.objectContaining({ headers: expect.objectContaining({ "User-Agent": expect.stringContaining("Railor") }) }));
  });

  it("does not retry a failed request or emit substitute prices", async () => {
    const get = vi.fn(async () => new Response(null, { status: 429 }));
    expect(await fetchBdtHistory("EUR", now, get)).toEqual([]);
    expect(get).toHaveBeenCalledTimes(1);
    expect(await fetchBdtHistory("USD", now, async () => { throw new Error("offline"); })).toEqual([]);
  });
});
