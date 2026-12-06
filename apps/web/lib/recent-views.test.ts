import { describe, expect, it } from "vitest";
import {
  MAX_RECENT_HISTORY,
  describeVisitedRoute,
  mergeRecentHistory,
  type RecentHistoryItem,
} from "./recent-views";

describe("recent views history", () => {
  it("describes price checks, provider profiles, corridors, and skips /app/payments itself", () => {
    expect(describeVisitedRoute("/app/payments")).toBeNull();
    expect(describeVisitedRoute("/app/payments/pay_123")).toBeNull();

    const price = describeVisitedRoute("/app/prices", "?from=USD&to=INR&amount=1000", "2026-12-06T12:00:00Z");
    expect(price).toMatchObject({
      kind: "price_check",
      title: "Price check · USD → INR",
      href: "/app/prices?from=USD&to=INR&amount=1000",
    });

    const provider = describeVisitedRoute("/app/providers/dashx", "", "2026-12-06T12:01:00Z");
    expect(provider).toMatchObject({
      kind: "provider",
      title: "Dashx",
      providerSlug: "dashx",
    });

    const corridor = describeVisitedRoute("/app/corridors", "?q=Singapore+to+UAE", "2026-12-06T12:02:00Z");
    expect(corridor).toMatchObject({
      kind: "corridor",
      title: "Why this route · Singapore to UAE",
    });
  });

  it("merges browser + workspace items, deduplicates by href, sorts newest first, and strictly caps to last 10", () => {
    const makeItem = (idx: number, source: "browser" | "workspace", ts: string, href?: string): RecentHistoryItem => ({
      id: `${source}:${idx}`,
      href: href ?? `/app/providers/p-${idx}`,
      kind: "provider",
      title: `Provider ${idx}`,
      subtitle: "Inspected",
      viewedAt: ts,
      source,
    });

    const browserItems = Array.from({ length: 8 }, (_, i) =>
      makeItem(i, "browser", new Date(Date.UTC(2026, 11, 6, 10, i)).toISOString()),
    );
    const serverItems = [
      // Duplicate of p-7 with an older timestamp — should keep browser's newer timestamp
      makeItem(7, "workspace", new Date(Date.UTC(2026, 11, 6, 9, 0)).toISOString()),
      ...Array.from({ length: 6 }, (_, i) =>
        makeItem(100 + i, "workspace", new Date(Date.UTC(2026, 11, 6, 11, i)).toISOString()),
      ),
    ];

    const merged = mergeRecentHistory(browserItems, serverItems);
    expect(merged).toHaveLength(MAX_RECENT_HISTORY);
    expect(MAX_RECENT_HISTORY).toBe(10);
    // Newest item should be Provider 105 (11:05)
    expect(merged[0]?.title).toBe("Provider 105");
    // No duplicate hrefs
    const hrefs = merged.map((m) => m.href);
    expect(new Set(hrefs).size).toBe(hrefs.length);
  });
});
