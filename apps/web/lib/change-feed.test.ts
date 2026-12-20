import { expect, it, vi } from "vitest";
import { loadFeedItems } from "./change-feed";

const feed = vi.hoisted(() => vi.fn());
vi.mock("server-only", () => ({}));
vi.mock("@railor/core", () => ({ loadChangeFeed: feed }));
vi.mock("./provider-updates", () => ({ changeStatus: () => "approved" }));

it("groups document checks and keeps raw fields and URLs off the client", async () => {
  feed.mockResolvedValue(["content_hash", "content_hash", "network:tron", "asset:USDC"].map((field, id) => ({
    providerName: "Sample", providerSlug: "sample", change: { field, id, kind: "documentation_changed",
      detectedAt: new Date("2026-01-01"), previousValue: "old", currentValue: "new",
      affects: { sourceUrl: "https://example.com" }, summary: field, confidence: 1 },
  })));
  const result = await loadFeedItems(10);
  expect(feed).toHaveBeenCalledWith(expect.objectContaining({ excludeDemo: true }));
  expect(result.providersMonitored).toBe(1);
  expect(result.items).toHaveLength(3);
  expect(JSON.stringify(result)).not.toMatch(/content_hash|network:|asset:|example.com/);
  expect(result.items[2]?.summary).toContain("USDC");
});
