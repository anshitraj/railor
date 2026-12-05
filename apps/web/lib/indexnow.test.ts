import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { GET as indexNowKeyRoute } from "../app/indexnow-key.txt/route";
import { GET as indexNowCronGet, POST as indexNowCronPost } from "../app/api/internal/indexnow/route";
import { buildIndexNowPayload, getIndexNowKey, INDEXNOW_ENDPOINT, submitIndexNow } from "./indexnow";
import { absoluteUrl } from "./seo";

describe("IndexNow verification and submission", () => {
  afterEach(() => vi.unstubAllEnvs());

  it("validates INDEXNOW_KEY and serves /indexnow-key.txt only when configured", async () => {
    vi.stubEnv("INDEXNOW_KEY", "");
    expect(getIndexNowKey()).toBeNull();
    expect(indexNowKeyRoute().status).toBe(404);

    vi.stubEnv("INDEXNOW_KEY", "bad");
    expect(getIndexNowKey()).toBeNull();

    const validKey = "a1b2c3d4e5f67890a1b2c3d4e5f67890";
    vi.stubEnv("INDEXNOW_KEY", validKey);
    expect(getIndexNowKey()).toBe(validKey);
    const res = indexNowKeyRoute();
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toContain("text/plain");
    expect(await res.text()).toBe(validKey);
  });

  it("deduplicates same-host URLs and drops cross-host or invalid URLs", () => {
    const key = "a1b2c3d4e5f67890a1b2c3d4e5f67890";
    const u1 = absoluteUrl("/guides/how-to-send-money-abroad");
    const u2 = absoluteUrl("/prices");
    const payload = buildIndexNowPayload(
      [u1, u2, u1, "https://evil.example.com/phish", "not-a-url"],
      key,
    );
    expect(payload.key).toBe(key);
    expect(payload.keyLocation).toBe(absoluteUrl("/indexnow-key.txt"));
    expect(payload.urlList).toEqual([u1, u2]);
  });

  it("submits IndexNow payloads without ever returning the raw key", async () => {
    vi.stubEnv("INDEXNOW_KEY", "");
    const unconfigured = await submitIndexNow([absoluteUrl("/")]);
    expect(unconfigured.configured).toBe(false);
    expect(unconfigured.ok).toBe(false);

    const key = "1234567890abcdef1234567890abcdef";
    vi.stubEnv("INDEXNOW_KEY", key);
    const mockFetch = vi.fn(async () => new Response(null, { status: 202 })) as unknown as typeof fetch;

    const result = await submitIndexNow([absoluteUrl("/"), absoluteUrl("/llms.txt")], mockFetch);
    expect(result.configured).toBe(true);
    expect(result.ok).toBe(true);
    expect(result.status).toBe(202);
    expect(result.submitted).toBe(2);
    expect(result.batches).toBe(1);
    expect(JSON.stringify(result)).not.toContain(key);
    expect(mockFetch).toHaveBeenCalledWith(
      INDEXNOW_ENDPOINT,
      expect.objectContaining({ method: "POST" }),
    );
  });

  it("protects /api/internal/indexnow with cronGuard and submits sitemap + llms URLs when authorized", async () => {
    vi.stubEnv("CRON_SECRET", "top-secret-cron-token");
    vi.stubEnv("INDEXNOW_KEY", "abcdef1234567890abcdef1234567890");

    const unauthorized = await indexNowCronGet(new Request("https://www.railor.xyz/api/internal/indexnow"));
    expect(unauthorized.status).toBe(401);

    const fetchSpy = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValue(new Response(null, { status: 200 }));

    try {
      const getRes = await indexNowCronGet(
        new Request("https://www.railor.xyz/api/internal/indexnow", {
          headers: { authorization: "Bearer top-secret-cron-token" },
        }),
      );
      expect(getRes.status).toBe(200);
      const getJson = (await getRes.json()) as { ok: boolean; submitted: number };
      expect(getJson.ok).toBe(true);
      expect(getJson.submitted).toBeGreaterThan(100);

      const postRes = await indexNowCronPost(
        new Request("https://www.railor.xyz/api/internal/indexnow", {
          method: "POST",
          headers: {
            authorization: "Bearer top-secret-cron-token",
            "content-type": "application/json",
          },
          body: JSON.stringify({ urls: [absoluteUrl("/guides/how-to-send-money-abroad")] }),
        }),
      );
      expect(postRes.status).toBe(200);
      const postJson = (await postRes.json()) as { ok: boolean; submitted: number };
      expect(postJson.ok).toBe(true);
      expect(postJson.submitted).toBe(1);
    } finally {
      fetchSpy.mockRestore();
    }
  });
});
