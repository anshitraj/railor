import { describe, expect, it, vi } from "vitest";
import type { PriceCheckResult } from "@railor/core";
import {
  MAX_RECENT_HISTORY,
  providerResult, answerHistory, comparisonResult,
  recentComparisons, saveResult, readBrowserResults, clearResults, clearedThrough,
  mergeRecentHistory,
  type RecentHistoryItem,
} from "./recent-views";

describe("result history", () => {
  it("saves the payout and pricing basis only when a visible result exists", () => {
    const query = new URLSearchParams("from=USD&to=INR&amount=100");
    const result = {
      input: { amount: 100, sourceCurrency: "USD", destinationCurrency: "INR" },
      rows: [{ providerSlug: "wise", providerName: "Wise", recipientAmount: 8500, basis: "published" }],
    } as PriceCheckResult;
    expect(comparisonResult(result, query)).toMatchObject({
      href: "/app/prices?" + query, providerSlug: "wise",
      subtitle: expect.stringContaining("8,500.00 INR"), title: expect.stringContaining("100 USD"),
    });
    expect(comparisonResult({ ...result, rows: [] }, query)).toBeNull();
    expect(comparisonResult({ ...result, rows: [{ ...result.rows[0]!, expiresAt: new Date(0).toISOString() }] }, query)).toBeNull();
  });

  it("records the displayed provider, currency precision and public pricing source", () => {
    const query = new URLSearchParams("from=USD&to=INR&amount=100&provider=sample");
    const result = {
      input: { amount: 100, sourceCurrency: "USD", destinationCurrency: "INR" },
      rows: [
        { providerSlug: "other", providerName: "Other", recipientAmount: 8500, basis: "published" },
        { providerSlug: "sample", providerName: "Sample", recipientAmount: 8501.7, basis: "live_public" },
      ],
    } as PriceCheckResult;
    expect(comparisonResult(result, query, result.rows[1])).toMatchObject({
      href: "/app/prices?" + query, providerSlug: "sample", providerName: "Sample",
      subtitle: "Sample · 8,501.70 INR · Public quote",
    });
  });

  it("keeps results and clear times separate for each user and workspace", () => {
    const data = new Map<string, string>();
    vi.stubGlobal("localStorage", {
      getItem: (key: string) => data.get(key) ?? null,
      setItem: (key: string, value: string) => data.set(key, value),
      removeItem: (key: string) => data.delete(key),
    });
    try {
      const summary = providerResult("wise", "Wise", "USD", "INR", 500)!;
      saveResult("one:alex", summary);
      expect(readBrowserResults("one:alex")).toHaveLength(1);
      expect(readBrowserResults("two:alex")).toEqual([]);
      expect(readBrowserResults("one:lee")).toEqual([]);
      saveResult("two:alex", summary);
      const href = "/app/prices?from=USD&to=INR&amount=125.5";
      const check = { ...summary, kind: "price_check" as const, href };
      saveResult("one:alex", check);
      saveResult("one:alex", { ...check, href: href.replace("125.5", "Infinity") });
      saveResult("one:alex", { ...check, href: href.replace("INR", "USD") });
      expect(recentComparisons("one:alex")).toEqual([{ from: "USD", to: "INR", amount: 125.5, href }]);
      expect(recentComparisons("two:alex")).toEqual([]);
      clearResults("one:alex", 100);
      expect(recentComparisons("one:alex")).toEqual([]);
      expect(readBrowserResults("one:alex")).toEqual([]);
      expect(clearedThrough("one:alex")).toBe(100);
      expect(clearedThrough("two:alex")).toBe(0);
      expect(readBrowserResults("two:alex")).toHaveLength(1);
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("keeps the exact Wise transfer and avoids inventing missing amounts", () => {
    expect(providerResult("wise", "Wise", "USD", "INR", 1520)?.href)
      .toBe("/go/wise?from=USD&to=INR&amount=1520");
    expect(providerResult("wise", "Wise", "USD", "INR", NaN)).toBeNull();
    expect(providerResult("unknown-provider-xyz", "Unknown", "USD", "INR", 100)).toBeNull();
  });

  it("only surfaces completed AI answers with a link to the original turn", () => {
    const turn = { question: "How much arrives?", id: "q1", answer: { headline: "Result" }, startedAt: 1000 };
    const items = answerHistory([{ turns: [
      { ...turn, status: "running" }, { ...turn, status: "error" }, { ...turn, status: "done", answer: undefined },
      { ...turn, status: "done" },
    ] }], "ask");
    expect(items).toMatchObject([{ title: turn.question, subtitle: "Result", href: "/app/ask?turn=q1" }]);
    expect(answerHistory([], "ask")).toEqual([]);
  });

  it("updates the same comparison when a provider is picked and keeps different amounts", () => {
    const item = { kind: "price_check", title: "USD to INR", subtitle: "Quote", source: "browser" } as const;
    const rows = ["amount=100", "amount=100&provider=wise", "amount=300"].map((params, i) => ({
      ...item, id: String(i), href: "/app/prices?from=USD&to=INR&" + params,
      viewedAt: new Date(1000 + i).toISOString(),
    }));
    expect(mergeRecentHistory(rows, []).map(r => r.id)).toEqual(["2", "1"]);
  });

  it("keeps distinct payroll submissions with the same destination", () => {
    const entry = { kind: "payroll", title: "Payroll pricing", subtitle: "1 payout", href: "/app/payroll",
      source: "browser", viewedAt: new Date().toISOString() } as const;
    expect(mergeRecentHistory([{ ...entry, id: "1" }, { ...entry, id: "2" }], [])).toHaveLength(2);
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
