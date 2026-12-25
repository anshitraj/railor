import { afterEach, describe, expect, it, vi } from "vitest";
import { ringgitPoint, ringgitRates } from "./ringgit-rates";
import { GET } from "../app/api/prices/ringgit/route";

vi.mock("server-only", () => ({}));

const date = "2026-03-18";
const now = Date.parse(date + "T09:05:00.000Z");
const point = (rate_type: string, amount: number, day = date) => ({
  date: day, rate_type, sgd: amount, aed: amount / 3, idr: amount / 10_000,
});
const rates = [point("selling", 3.6), point("middle", 3.45), point("buying", 3.3)];
const counter = [point("buying", 3.2), point("selling", 3.7)];

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("Malaysia government rate tables", () => {
  it("reads each published unit as ringgit and keeps the counter series separate", () => {
    expect(ringgitPoint("1700", "SGD", rates, now)).toEqual({ time: "1700", date, buying: 3.3, selling: 3.6, middle: 3.45 });
    expect(ringgitPoint("0900", "IDR", rates, now)?.selling).toBeCloseTo(.00036, 8);
    expect(ringgitPoint("1130", "SGD", counter, now)).toMatchObject({ middle: null, buying: 3.2, selling: 3.7 });
    expect(ringgitPoint("1130", "AED", counter, now)).toBeNull();
    expect(ringgitPoint("1130", "SGD", rates, now)).toBeNull();
    expect(ringgitPoint("1200", "SGD", counter, now)).toBeNull();
  });

  it("rejects incomplete, duplicate, inconsistent, mixed-day and stale tables", () => {
    for (const invalid of [
      null, {}, [], [null], [rates[0], rates[0], rates[2]], [point("buying", 3.3), point("selling", 3.7), point("middle", 3.5, "2026-03-17")],
      [point("selling", 3.1), ...rates.slice(1)], [point("selling", 5), ...rates.slice(1)],
      [point("selling", 3.4), ...rates.slice(1)], [point("ask", 3.5), ...rates.slice(1)],
      ...[null, 0, -1, "3.55", Infinity, NaN].map(sgd => [{ ...rates[0], sgd }, ...rates.slice(1)]),
      rates.map(t => ({ ...t, date: "2026-02-30" })),
    ]) expect(ringgitPoint("1200", "SGD", invalid, now)).toBeNull();
    expect(ringgitPoint("1700", "SGD", rates, Date.parse(date + "T08:59:59Z"))).toBeNull();
    expect(ringgitPoint("1700", "SGD", rates, Date.parse(date + "T09:00:00Z"))).not.toBeNull();
    expect(ringgitPoint("0900", "SGD", rates, Date.parse("2026-03-21T16:00:00Z"))).toBeNull();
  });

  it("coalesces by fixed dataset, ignores previous editions and isolates upstream failures", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(now);
    const upstream = vi.fn(async (url: string) => {
      if (url.includes("_1130")) return Response.json(counter);
      if (url.includes("_0900")) throw Error("upstream unavailable");
      if (url.includes("_1200")) return Response.json(rates.map(t => ({ ...t, date: "2026-03-17" })));
      return Response.json(rates);
    });
    vi.stubGlobal("fetch", upstream);
    const request = (query: string) => GET(new Request("https://example.invalid/api/prices/ringgit?" + query));
    for (const bad of ["", "currency=AED&currency=SGD", "currency=ZZZ", "currency=MYR", "currency=SGD/"])
      expect((await request(bad)).status).toBe(400);
    expect(upstream).not.toHaveBeenCalled();
    const [aed, sgd, res] = await Promise.all([
      ringgitRates("AED"), ringgitRates("SGD"), request("currency=sgd&amount=3456&profile=business"),
    ]);
    expect(upstream).toHaveBeenCalledTimes(4);
    expect(aed.map(p => p.time)).toEqual(["1700"]);
    expect(sgd.map(p => p.time)).toEqual(["1700", "1130"]);
    expect(await res.json()).toEqual({ base: "MYR", currency: "SGD", indicative: true, observations: sgd });
    expect(res.headers.get("cache-control")).toContain("max-age=300");
    for (const [url] of upstream.mock.calls) {
      const u = new URL(url);
      expect(u.origin + u.pathname).toBe("https://api.data.gov.my/data-catalogue/");
      expect([...u.searchParams.keys()]).toEqual(["id", "sort", "limit"]);
      expect(u.searchParams.get("id")).toMatch(/^exchangerates_daily_(0900|1130|1200|1700)$/);
      expect(u.searchParams.get("sort")).toBe("-date");
      expect(url).not.toMatch(/3456|sgd|business|aed/i);
    }
    vi.setSystemTime(now + 910_000);
    upstream.mockResolvedValue(new Response("<html>error</html>", { status: 503 }));
    const failed = await request("currency=AED");
    expect(upstream).toHaveBeenCalledTimes(7);
    expect((await failed.json()).observations).toEqual([]);
    expect(failed.headers.get("cache-control")).toContain("no-store");
  });
});
