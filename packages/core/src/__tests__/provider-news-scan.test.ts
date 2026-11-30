/**
 * The provider news scan against a throwaway PGlite database (migration 0040
 * included), with the news search and the model mocked: no network, no keys.
 */
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

const dataDir = mkdtempSync(join(tmpdir(), "railor-provider-news-test-"));
process.env.PGLITE_DATA_DIR = dataDir;
process.env.DATABASE_URL = "";
process.env.TAVILY_API_KEY = "test";
process.env.GEMINI_API_KEY = "test";

const articles = [
  { title: "ED searches Aspora over FEMA", url: "https://www.news.example/ed-aspora?utm_source=x", snippet: "The Enforcement Directorate searched Aspora.", publishedAt: "2026-11-30T05:00:00.000Z", query: "q" },
  { title: "Aspora raided by ED", url: "https://other.example/aspora", snippet: "Raid.", publishedAt: "2026-11-30T06:00:00.000Z", query: "q" },
  { title: "Wise launches a card", url: "https://news.example/wise-card", snippet: "Launch.", publishedAt: null, query: "q" },
];
const searchNews = vi.fn(async () => articles);
vi.mock("../provider-news/search.js", async (original) => ({ ...(await original<typeof import("../provider-news/search.js")>()), searchNews }));

const triageArticles = vi.fn();
vi.mock("../provider-news/triage.js", async (original) => {
  const actual = await original<typeof import("../provider-news/triage.js")>();
  return { ...actual, triageArticles };
});

const { getDb, getDbHandle, providers, providerAlerts, providerNewsItems, ensureMigrated } = await import("@railor/database");
const { eq } = await import("drizzle-orm");
const { runProviderNewsScan, loadLiveProviderAlerts } = await import("../provider-news/scan.js");
const { parseTriage } = await import("../provider-news/triage.js");

const finding = (indexes: number[]) => ({ findings: [{
  articles: indexes, providerName: "Aspora", kind: "regulatory_action", label: "Under ED investigation", title: "ED FEMA searches at Aspora",
  regime: "IN · ED / FEMA", detail: "News reports say the ED searched Aspora.", currencies: ["INR"], countries: ["IN"], eventDate: "2026-11-27", confidence: 85, quote: "searched Aspora",
}] });

beforeAll(async () => {
  await ensureMigrated();
  const db = await getDb();
  await db.insert(providers).values({ slug: "aspora", name: "Aspora", isDemo: false, category: "Remittance", description: "test" }).onConflictDoNothing();
});

afterAll(async () => {
  const { close } = await getDbHandle();
  await close();
  rmSync(dataDir, { recursive: true, force: true });
});

beforeEach(() => { searchNews.mockClear(); triageArticles.mockReset(); });

describe("runProviderNewsScan", () => {
  it("saves one draft per event, remembers what it read and never publishes", async () => {
    triageArticles.mockImplementation(async (batch, known, now) => parseTriage(finding([0, 1]), batch, known, now));
    const now = new Date("2026-11-30T12:00:00Z");
    const run = await runProviderNewsScan({ queries: ["a", "b"], now });
    expect(run.status).toBe("ok");
    expect(run.articles).toBe(3);
    expect(run.created).toHaveLength(1);
    const db = await getDb();
    const [alert] = await db.select().from(providerAlerts);
    expect(alert!.status).toBe("draft");
    expect(alert!.providerSlug).toBe("aspora");
    expect(alert!.sources).toHaveLength(2);
    expect(alert!.sourceUrl).toBe("https://news.example/ed-aspora");
    const read = await db.select().from(providerNewsItems);
    expect(read).toHaveLength(3);
    expect(read.filter((item) => item.relevant)).toHaveLength(2);
    expect(await loadLiveProviderAlerts(now)).toEqual([]);
  });

  it("skips articles it has read and adds new sources to the same event", async () => {
    articles.push({ title: "More on the Aspora raid", url: "https://third.example/aspora", snippet: "More.", publishedAt: null, query: "q" });
    triageArticles.mockImplementation(async (batch, known, now) => {
      expect(batch.map((article: { url: string }) => article.url)).toEqual(["https://third.example/aspora"]);
      return parseTriage(finding([0]), batch, known, now);
    });
    const run = await runProviderNewsScan({ queries: ["a"], now: new Date("2026-11-30T23:00:00Z") });
    expect(run.newArticles).toBe(1);
    expect(run.created).toHaveLength(0);
    expect(run.merged).toBe(1);
    const db = await getDb();
    const [alert] = await db.select().from(providerAlerts);
    expect(alert!.sources).toHaveLength(3);
  });

  it("shows an approved alert until it expires", async () => {
    const db = await getDb();
    const [alert] = await db.select().from(providerAlerts);
    await db.update(providerAlerts).set({ status: "live", reviewedAt: new Date("2026-11-30T13:00:00Z") }).where(eq(providerAlerts.id, alert!.id));
    const live = await loadLiveProviderAlerts(new Date("2026-12-01T00:00:00Z"));
    expect(live).toEqual([expect.objectContaining({ slug: "aspora", status: "alert", label: "Under ED investigation", currencies: ["INR"], updatedAt: "2026-11-30" })]);
    expect(await loadLiveProviderAlerts(new Date(alert!.expiresAt!.getTime() + 1000))).toEqual([]);
  });

  it("does nothing without a search key", async () => {
    const saved = { tavily: process.env.TAVILY_API_KEY, firecrawl: process.env.FIRECRAWL_API_KEY };
    delete process.env.TAVILY_API_KEY;
    delete process.env.FIRECRAWL_API_KEY;
    const run = await runProviderNewsScan({ queries: ["a"] });
    process.env.TAVILY_API_KEY = saved.tavily;
    if (saved.firecrawl !== undefined) process.env.FIRECRAWL_API_KEY = saved.firecrawl;
    expect(run.status).toBe("not_configured");
    expect(searchNews).not.toHaveBeenCalled();
  });
});
