import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  session: vi.fn(),
  allow: vi.fn(async () => true),
  record: vi.fn(async () => undefined),
  check: vi.fn(async () => ({ rows: [] })),
}));
vi.mock("next/server", () => ({ NextResponse: Response, after: (run: () => void) => run() }));
vi.mock("../../../lib/activity", () => ({ recordPriceCheck: mocks.record }));
vi.mock("../../../lib/auth", () => ({ getSession: mocks.session }));
vi.mock("../../../lib/pricing", () => ({ parsePriceQuery: () => ({}), runPriceCheck: mocks.check }));
vi.mock("../../../lib/rate-limit", () => ({ requestIdentity: () => "guest", consumeLimit: mocks.allow }));

import { GET } from "./route";
import { packConverter } from "../../../lib/pack-converter";
import { fetchPrices } from "../../../lib/price-stream";
import { converterDirectory, converterResult } from "../../../lib/converter-result";
import type { PriceCheckResult } from "@railor/core";

describe("workspace comparison history", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.session.mockResolvedValue({ user: { id: "account" }, organization: { id: "workspace" } });
  });
  it("does not start a price check when the counter is unavailable", async () => {
    mocks.allow.mockRejectedValueOnce(new Error("unavailable"));
    const response = await GET(new Request("https://example.org/api/prices"));
    expect(response.status).toBe(503);
    expect(response.headers.get("retry-after")).toBe("5");
    expect(mocks.check).not.toHaveBeenCalled();
    expect(mocks.record).not.toHaveBeenCalled();
  });
  it.each(["intent=poll", "view=quick", "view=quick&intent=poll"])("returns prices without logging %s", async query => {
    const response = await GET(new Request("https://example.org/api/prices?" + query));
    expect(response.status).toBe(200);
    expect(mocks.check).toHaveBeenCalledOnce();
    expect(mocks.record).not.toHaveBeenCalled();
  });
  it.each(["", "view=quick&intent=compare"])("keeps explicit comparisons for signed-in accounts only (%s)", async query => {
    const request = new Request("https://example.org/api/prices?" + query);
    await GET(request);
    mocks.session.mockResolvedValue(null);
    await GET(request);
    expect(mocks.record).toHaveBeenCalledExactlyOnceWith("workspace", "account", { rows: [] });
  });
});

describe("converter transport", () => {
  const candidate = { providerSlug: "sample", providerName: "Sample", feeEvidence: [{ summary: "Sample fee" }] };
  const result = {
    input: { amount: 1000 }, rows: [{ providerName: "Sample", recipientAmount: 123.45 }],
    marketCoverage: { providers: [], allProviders: [candidate] },
  } as unknown as PriceCheckResult;

  it("retains each price and candidate detail without changing the source result", () => {
    const converted = converterResult(result);
    expect(converted.rows).toBe(result.rows);
    expect(converted.marketCoverage).toBeUndefined();
    expect(converterDirectory(converted)).toEqual([candidate]);
    expect(converterDirectory(result)).toEqual([candidate]);
    expect(converterDirectory(converterResult({ ...result, marketCoverage: {
      ...result.marketCoverage!, providers: [result.marketCoverage!.allProviders![0]!], allProviders: undefined,
    } }))).toEqual([candidate]);
  });

  it("flushes plain NDJSON preview before completing the full price check", async () => {
    mocks.session.mockResolvedValue(null);
    let finish!: () => void;
    const complete = new Promise<void>(resolve => { finish = resolve; });
    mocks.check.mockImplementationOnce(async (...args: unknown[]) => {
      (args[2] as { onFirstPrices: (first: unknown) => void }).onFirstPrices({ rows: result.rows });
      await complete;
      return { rows: [] };
    });
    const response = await GET(new Request("https://example.org/api/prices?view=converter", {
      headers: { accept: "application/x-ndjson", "accept-encoding": "br, gzip, deflate" },
    }));
    expect(response.headers.has("content-encoding")).toBe(false);
    const reader = response.body!.pipeThrough(new TextDecoderStream()).getReader();
    let text = "";
    try {
      while (!text.includes("\n")) {
        const chunk = await reader.read();
        if (chunk.done) break;
        text += chunk.value;
      }
      expect(JSON.parse(text)).toEqual({ first: { rows: result.rows } });
    } finally { finish(); }
    for (;;) {
      const chunk = await reader.read();
      if (chunk.done) break;
      text += chunk.value;
    }
    expect(JSON.parse(text.split("\n")[1]!)).toEqual({ result: { rows: [] } });
  });

  it("ships the directory separately from immediately usable server-rendered prices", async () => {
    const plain = converterResult(result);
    const directory = [{ ...candidate, providerName: "Synthetic ₹ – Δ" }];
    const packed = await packConverter({ ...plain, candidateDirectory: JSON.stringify(directory) });
    expect(packed.candidateDirectory).toBeUndefined();
    expect(packed.directoryGzip).toBeTruthy();
    expect(packed.rows).toBe(result.rows);
    const decoded = converterDirectory(packed);
    expect(decoded).toEqual(directory);
    expect(converterDirectory(packed)).toBe(decoded);
    expect(await packConverter({ ...plain, candidateDirectory: undefined })).toEqual({ ...plain, candidateDirectory: undefined });
  });

  it("round-trips a compressed directory with the real browser decoder", async () => {
    mocks.session.mockResolvedValue(null);
    mocks.check.mockResolvedValueOnce(result as unknown as { rows: never[] });
    const response = await GET(new Request("https://example.org/api/prices?view=converter&directory=gzip", {
      headers: { accept: "application/x-ndjson", "accept-encoding": "gzip" },
    }));
    expect(response.headers.has("content-encoding")).toBe(false);
    vi.stubGlobal("fetch", vi.fn(async () => response));
    try {
      const prices = await fetchPrices("/api/prices", new AbortController().signal, vi.fn());
      expect(prices.rows).toEqual(result.rows);
      expect(prices).toHaveProperty("directoryGzip");
      expect(prices).not.toHaveProperty("candidateDirectory");
      expect(converterDirectory(prices)).toEqual([candidate]);
    } finally { vi.unstubAllGlobals(); }
  });

  it("respects clients that decline gzip", async () => {
    mocks.session.mockResolvedValue(null);
    const response = await GET(new Request("https://example.org/api/prices", {
      headers: { accept: "application/x-ndjson", "accept-encoding": "br, gzip;q=0" },
    }));
    expect(response.headers.has("content-encoding")).toBe(false);
    expect(response.headers.get("cache-control")).toContain("no-store");
    expect(await response.json()).toEqual({ result: { rows: [] } });
  });

  it("forwards fresh=1 to runPriceCheck so manual refresh bypasses server caches", async () => {
    mocks.session.mockResolvedValue(null);
    const response = await GET(new Request("https://example.org/api/prices?fresh=1"));
    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("private, no-store");
    expect(mocks.check).toHaveBeenCalledWith(
      null,
      expect.anything(),
      expect.objectContaining({ fresh: true }),
    );
  });
});
