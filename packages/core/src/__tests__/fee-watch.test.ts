/**
 * The fee watch against a throwaway PGlite DB, with both page readers mocked: no network, no live data.
 */
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

const dataDir = mkdtempSync(join(tmpdir(), "railor-fee-watch-test-"));
process.env.PGLITE_DATA_DIR = dataDir;
process.env.DATABASE_URL = "";

const { changeEvents, ensureMigrated, getDb, getDbHandle, providers, sourceDocuments } = await import("@railor/database");
const { eq } = await import("drizzle-orm");
const { compareFees, listFeeChanges, readFees, registerFeePages, reviewFeeChange, runFeeWatch, feeWatchStatus } = await import("../fee-watch/index.js");

const PAGE = `# Pricing

## Fees
| Method | Fee |
| --- | --- |
| Bank transfer | $2.99 |
| Card | 3.5% |

Conversion fee: 1.2% on every payout, minimum USD 5.

Exchange rate: 1 USD = 93.0421 INR
You send $1,000 and they receive ₹93,042.
We are up to 90% cheaper than banks.
`;

beforeAll(async () => {
  await ensureMigrated();
  const db = await getDb();
  await db.insert(providers).values([
    { slug: "fee-a", name: "Fee A", isDemo: false, category: "Test", description: "test" },
    { slug: "fee-b", name: "Fee B", isDemo: false, category: "Test", description: "test" },
  ]);
}, 30_000);

afterAll(async () => {
  const { close } = await getDbHandle();
  await close();
  rmSync(dataDir, { recursive: true, force: true });
});

beforeEach(() => {
  vi.stubEnv("EXA_API_KEY", "exa-test");
  vi.stubEnv("FIRECRAWL_API_KEY", "fc-test");
});
afterEach(() => {
  vi.unstubAllEnvs();
});

/** A fake of both readers: each URL answers with the text given for it, or fails. */
function web(exa: Record<string, { text?: string; source?: string }>, firecrawl: Record<string, string> = {}) {
  const calls: Array<{ host: string; body: Record<string, unknown> }> = [];
  const fetcher = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    const body = JSON.parse(String(init?.body)) as Record<string, unknown>;
    calls.push({ host: new URL(url).host, body });
    if (url.startsWith("https://api.exa.ai/")) {
      const urls = body.urls as string[];
      return Response.json({
        results: urls.filter((u) => exa[u]?.text).map((u) => ({ id: u, url: u, text: exa[u]!.text })),
        statuses: urls.map((u) => (exa[u] ? { id: u, status: "success", source: exa[u]!.source ?? "crawled" } : { id: u, status: "error", error: { tag: "CRAWL_NOT_FOUND" } })),
      });
    }
    const markdown = firecrawl[body.url as string];
    return markdown ? Response.json({ success: true, data: { markdown } }) : new Response("no", { status: 500 });
  }) as typeof fetch;
  return { fetcher, calls };
}

describe("reading fees from a page", () => {
  it("keeps stated charges and drops rates, worked examples and marketing", () => {
    const fees = readFees(PAGE);
    expect(fees.tokens).toEqual(["$2.99", "1.2%", "3.5%", "USD5"]);
    expect(fees.lines.join("\n")).not.toMatch(/93\.0421|they receive|cheaper/);
  });

  it("sees no change when the same charges are reordered or reworded", () => {
    const reworded = "## Charges\nMinimum fee USD5.\nThe conversion fee is 1.2 %.\nCard fee 3.50%\nBank transfer fee $2.99";
    expect(compareFees(readFees(PAGE), readFees(reworded))).toBeNull();
  });

  it("keeps the cents on money so figures read as the page writes them", () => {
    expect(readFees("Transfer fee $3.50, or USD 5.00 for wires. Card fee 3.50%.").tokens).toEqual(["$3.50", "3.5%", "USD5"]);
  });

  it("reports the figures that appeared and vanished, with their lines", () => {
    const difference = compareFees(readFees(PAGE), readFees(PAGE.replace("$2.99", "$3.99")));
    expect(difference).toMatchObject({ added: ["$3.99"], removed: ["$2.99"] });
    expect(difference!.newLines[0]).toContain("$3.99");
    expect(difference!.oldLines[0]).toContain("$2.99");
  });
});

describe("watching registered pages", () => {
  const A = "https://fee-a.test/pricing";
  const B = "https://fee-b.test/pricing";
  const pages = [
    { slug: "fee-a", url: A, title: "Fee A pricing" },
    { slug: "fee-b", url: B, title: "Fee B pricing" },
    { slug: "nobody", url: "https://nobody.test/pricing", title: "Unknown provider" },
  ];
  const day = (n: number) => new Date(Date.UTC(2027, 0, n, 4));

  it("does nothing without a key", async () => {
    vi.stubEnv("EXA_API_KEY", "");
    vi.stubEnv("FIRECRAWL_API_KEY", "");
    expect(await runFeeWatch()).toMatchObject({ status: "not_configured", checked: 0 });
  });

  it("registers a trial batch, switched off for the older watcher and worker", async () => {
    expect(await registerFeePages(pages, { limit: 1 })).toEqual({ added: 1, already: 0, remaining: 1, missingProviders: ["nobody"] });
    expect(await registerFeePages(pages)).toMatchObject({ added: 1, already: 1, remaining: 0 });
    const db = await getDb();
    const rows = await db.select().from(sourceDocuments).where(eq(sourceDocuments.parser, "fee_watch"));
    expect(rows).toHaveLength(2);
    expect(rows.every((row) => row.enabled === false && row.sourceType === "pricing")).toBe(true);
  });

  it("records a baseline, using Firecrawl for the page Exa cannot read", async () => {
    const { fetcher, calls } = web({ [A]: { text: PAGE } }, { [B]: PAGE });
    expect(await runFeeWatch({ now: day(1), fetcher, pace: false })).toMatchObject({ checked: 2, baseline: 2, unreadable: 0, remaining: 0 });
    expect(calls[0]!.body.maxAgeHours).toBe(0);
    expect(calls.find((call) => call.host === "api.firecrawl.dev")!.body.maxAge).toBe(0);
    expect(await listFeeChanges()).toHaveLength(0);
  });

  it("queues one private question when a fee changes, and raises no public change event", async () => {
    const changed = PAGE.replace("3.5%", "3.9%");
    const { fetcher } = web({ [A]: { text: changed } }, { [B]: PAGE });
    expect(await runFeeWatch({ now: day(2), fetcher, pace: false })).toMatchObject({ checked: 2, changed: 1, unchanged: 1 });
    const [change] = await listFeeChanges();
    expect(change).toMatchObject({ providerName: "Fee A", url: A, reader: "exa", added: ["3.9%"], removed: ["3.5%"] });
    const db = await getDb();
    expect(await db.select().from(changeEvents)).toHaveLength(0);

    // The page flips back and forth: the same figures are not queued a second time.
    await runFeeWatch({ now: day(3), fetcher: web({ [A]: { text: PAGE } }, { [B]: PAGE }).fetcher, pace: false });
    await runFeeWatch({ now: day(4), fetcher: web({ [A]: { text: changed } }, { [B]: PAGE }).fetcher, pace: false });
    expect((await listFeeChanges()).filter((item) => item.added.includes("3.9%"))).toHaveLength(1);

    expect(await reviewFeeChange(change!.id, "real", "operator")).toBe(true);
    expect(await reviewFeeChange(change!.id, "ignored", "operator")).toBe(false);
  });

  it("treats a stored copy as unreadable rather than unchanged", async () => {
    const { fetcher } = web({ [A]: { text: PAGE, source: "cached" } });
    expect(await runFeeWatch({ now: day(5), fetcher, pace: false })).toMatchObject({ checked: 2, unreadable: 2, unchanged: 0 });
    const status = await feeWatchStatus();
    expect(status.pages).toBe(2);
    expect(status.problems.find((problem) => problem.url === A)!.error).toContain("stored copy");
  });
});
