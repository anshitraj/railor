import { afterEach, describe, expect, it, vi } from "vitest";
import { parseTrm } from "./colombia-trm";
import { trmSource } from "./colombia";

vi.mock("server-only", () => ({}));
const start = Date.parse("2026-02-17T05:00:00Z");
const modified = new Date(start - 3_600_000).toUTCString();
const row = (first: string, last: string, value = "777.51") => ({
  valor: value, unidad: "COP", vigenciadesde: first + "T00:00:00.000", vigenciahasta: last + "T00:00:00.000",
});
const today = row("2026-02-17", "2026-02-20");
const yesterday = row("2026-02-16", "2026-02-16", "612.6");
const tomorrow = row("2026-02-21", "2026-02-21", "998");
const series = [tomorrow, today, yesterday];
const response = (body: unknown = series, override: Record<string,string> = {}) =>
  new Response(JSON.stringify(body), { headers: { "Content-Type": "application/json;charset=utf-8", "Last-Modified": modified, ...override } });

afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); vi.resetModules(); });

describe("Colombian TRM", () => {
  it("uses the exact inclusive Bogotá interval and never uses a future preview or fills a missing day", () => {
    const report = parseTrm(series, modified, start);
    expect(report).toEqual({ updated: "2026-02-16", expiresAt: Date.parse("2026-02-21T05:00Z"), intervals: [
      { from: "2026-02-17", through: "2026-02-20", rate: "777.51" },
      { from: "2026-02-16", through: "2026-02-16", rate: "612.6" },
    ] });
    expect(parseTrm(series, modified, start - 1)?.intervals).toHaveLength(1);
    expect(parseTrm(series, modified, report!.expiresAt - 1)).toEqual(report);
    expect(parseTrm(series, modified, report!.expiresAt)?.intervals[0]?.rate).toBe("998");
    for (const rows of [[tomorrow], [yesterday], [tomorrow, yesterday]]) {
      expect(parseTrm(rows, modified, start)).toBeNull();
    }
    expect(parseTrm([today], modified, report!.expiresAt)).toBeNull();
  });
  it("rejects unexpected units, duplicate days, overlapping or invalid periods, wrong precision and unknown revision dates", () => {
    for (const bad of [null, {}, [], [null], Array(9).fill(today), [today, today], [yesterday, today],
      [today, row("2026-02-15", "2026-02-17")], [row("2026-02-15", "2026-02-29")],
      [row("2026-02-17", "2026-02-16")], [{ ...today, unidad: "USD" }], [row("2026-02-01", "2026-02-27")],
      [{ ...today, vigenciahasta: "2026-02-18T14:00:00.000" }],
      ...["", "100.123", "1.234,56", "1234 MXN", "0", "1234e2", "-500", 500, null].map(valor => [{ ...today, valor }])]) {
      expect(parseTrm(bad, modified, start)).toBeNull();
    }
    for (const stamp of [null, "", "yesterday", "2026-02-16", new Date(start + 1_000).toUTCString(),
      new Date(start - 12 * 86_400_000).toUTCString()]) expect(parseTrm([today], stamp, start)).toBeNull();
  });
  it("preserves the five newest published values and discards additional fields", () => {
    const values = Array.from({ length: 8 }, (_, i) => {
      const date = "2026-02-" + (17 - i);
      return { ...row(date, date), other: "synthetic" };
    });
    const out = parseTrm(values, modified, start);
    expect(out?.intervals).toHaveLength(5);
    expect(out?.intervals[4]?.from).toBe("2026-02-13");
    expect(JSON.stringify(out)).not.toContain("other");
  });
  it("uses one anonymous, fixed upstream read and bounds caching by the published expiry", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    const end = Date.parse("2026-02-21T05:00Z");
    vi.setSystemTime(end - 10_000);
    const upstream = vi.fn().mockResolvedValueOnce(response([today])).mockResolvedValueOnce(response([today]));
    vi.stubGlobal("fetch", upstream);
    const { GET } = await import("../app/api/prices/colombia/route");
    const [r, again] = await Promise.all([GET(), GET()]);
    expect(r.headers.get("cache-control")).toBe("private, no-store");
    const payload = await r.json();
    expect(payload).toEqual(await again.json());
    expect(payload).toMatchObject({ base: "COP", currency: "USD", indicative: true,
      source: trmSource, report: { updated: "2026-02-16", expiresAt: end } });
    expect(upstream).toHaveBeenCalledTimes(1);
    expect(upstream).toHaveBeenCalledWith("https://www.datos.gov.co/resource/32sa-8pi3.json?$limit=8&$order=vigenciadesde%20DESC",
      expect.objectContaining({ redirect: "error", headers: { Accept: "application/json" } }));
    vi.setSystemTime(end);
    expect((await (await GET()).json()).report).toBeNull();
    expect(upstream).toHaveBeenCalledTimes(2);
  });
  it("bounds bad responses, coalesces failed lookups, and recovers without retaining expired prices", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(start);
    const invalid = [response(series, { "Content-Type": "text/html" }), response(series, { "Last-Modified": "" }),
      response(series, { "Content-Length": "99000" }), response("x".repeat(16_385)), new Response("{}", { status: 503 }),
      new Response("{{", { headers: { "Content-Type": "application/json" } })];
    const upstream = vi.fn();
    for (const r of invalid) upstream.mockResolvedValueOnce(r);
    upstream.mockRejectedValueOnce(new Error("network")).mockResolvedValueOnce(response());
    vi.stubGlobal("fetch", upstream);
    const { colombiaTrm } = await import("./colombia-trm");
    for (let i = 0; i <= invalid.length; i++) {
      expect(await colombiaTrm()).toBeNull();
      expect(await colombiaTrm()).toBeNull();
      expect(upstream).toHaveBeenCalledTimes(i + 1);
      vi.setSystemTime(Date.now() + 60_001);
    }
    expect((await colombiaTrm())?.intervals[0]?.rate).toBe(today.valor);
  });
});
