import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fetchSources } from "./intel-exa";

vi.mock("server-only", () => ({}));

const first = "https://transfer.example/fees";
const second = "https://bank.example/fees";
const third = "https://other.example/fees";
const crawled = (id: string) => ({ id, status: "success", source: "crawled" });
const send = vi.fn<typeof fetch>();

beforeEach(() => {
  vi.stubEnv("EXA_API_KEY", "synthetic");
  vi.stubGlobal("fetch", send);
});

afterEach(() => {
  send.mockReset();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe("Pricing Intelligence public source reads", () => {
  it("sends one live request and associates reordered responses with the requested pages", async () => {
    send.mockResolvedValue(Response.json({
      results: [
        { url: second, text: "  Second  ", publishedDate: "unknown" },
        { url: first, id: "fixture", title: "  Provider  ", text: "First", publishedDate: "2026-02-14T00:00:00Z" },
        { url: third, text: "Unrequested" },
      ],
      statuses: [crawled(second), crawled(first), crawled(third)],
    }));
    expect(await fetchSources([first, second, first])).toEqual([
      { url: first, title: "Provider", text: "First", publishedAt: "2026-02-14T00:00:00.000Z" },
      { url: second, title: second, text: "Second", publishedAt: null },
    ]);
    expect(send).toHaveBeenCalledTimes(1);
    const [url, init] = send.mock.calls[0]!;
    expect(url).toBe("https://api.exa.ai/contents");
    expect(init).toMatchObject({ method: "POST", cache: "no-store", redirect: "error",
      headers: { "x-api-key": "synthetic" } });
    expect(JSON.parse(String(init?.body))).toMatchObject({
      urls: [first, second], maxAgeHours: 0, text: { maxCharacters: 40_000 },
    });
  });

  it("avoids external calls for private or oversized batches, empty inputs and missing keys", async () => {
    expect(await fetchSources([])).toEqual([]);
    expect(await fetchSources([first + "?token=fake", first + "#test", "https://bank.internal/",
      "https://localhost/", "https://127.0.0.1/", "http://bank.example/", "https://user@bank.example/",
      "https://[::1]/", "https://bank.example:444/fees", "bad"])).toEqual([]);
    expect(await fetchSources(Array.from({ length: 11 }, (_, i) => first + i))).toEqual([]);
    vi.stubEnv("EXA_API_KEY", "  ");
    expect(await fetchSources([first])).toEqual([]);
    expect(send).not.toHaveBeenCalled();
  });

  it("rejects redirected pages, failed reads, cached fallback and unconfirmed source states", async () => {
    for (const statuses of [[], [crawled(second)], [{ ...crawled(first), source:"cached" }],
      [{ ...crawled(first), status:"error" }], [crawled(first), crawled(first)]]) {
      send.mockResolvedValueOnce(Response.json({ statuses, results: [{ url: first, text: "Old" }] }));
      expect(await fetchSources([first])).toEqual([]);
    }
    send.mockResolvedValueOnce(Response.json({ statuses: [crawled(first), crawled(second)], results: [
      { id: first, url: third, text: "Wrong site" }, { url: second, text: "Correct page" },
    ] }));
    expect(await fetchSources([first, second])).toEqual([
      { url: second, title: second, text: "Correct page", publishedAt: null },
    ]);
  });

  it("rejects ambiguous pages and bounds stored text, title and downloaded content", async () => {
    const page = { url: first, text: "x".repeat(41_000), title: "a".repeat(310) };
    send.mockResolvedValueOnce(Response.json({ results: [page, page], statuses: [crawled(first)] }));
    expect(await fetchSources([first])).toEqual([]);
    send.mockResolvedValueOnce(Response.json({ results: [page], statuses: [crawled(first)] }));
    const [read] = await fetchSources([first]);
    expect(read?.text).toHaveLength(40_000);
    expect(read?.title).toHaveLength(300);
    send.mockResolvedValueOnce(Response.json({ results: [page], statuses: [crawled(first)], padding: "x".repeat(2_000_000) }));
    expect(await fetchSources([first])).toEqual([]);
  });

  it("never forwards transport errors, vendor error bodies or malformed results", async () => {
    send.mockRejectedValueOnce(new Error("synthetic failure"))
      .mockResolvedValueOnce(new Response("synthetic error", { status: 429 }))
      .mockResolvedValueOnce(new Response("bad JSON"))
      .mockResolvedValueOnce(Response.json({ results: [{ url: first, text: [] }], statuses: [crawled(first)] }));
    for (let n = 0; n < 4; n++) expect(await fetchSources([first])).toEqual([]);
    expect(send).toHaveBeenCalledTimes(4);
  });
});
