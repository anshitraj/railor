/**
 * Daily watch on the pages behind Railor's published prices. A page whose stated figures change is
 * put in front of a person; nothing here edits a price or publishes anything.
 *
 * Findings are kept in `source_snapshots`, not `change_events`: pending change events are visible to
 * the public (API, provider pages), and an unreviewed "fee changed" must not be.
 *
 * Watched pages are `source_documents` rows with parser "fee_watch" and enabled = false. The flag
 * keeps the older raw-page watcher and the ingestion worker, which both act only on enabled rows,
 * from fetching them and raising public events.
 */
import { createHash } from "node:crypto";
import { and, desc, eq, inArray, isNull, lte, or, sql } from "drizzle-orm";
import { getDb, providers, sourceDocuments, sourceSnapshots } from "@railor/database";
import { compareFees, readFees, type FeeReading } from "./lines.js";
import { configuredReaders, readWithExa, readWithFirecrawl, type PageRead, type Reader } from "./readers.js";

export const FEE_WATCH_PARSER = "fee_watch";
const KIND = "fee_watch";
/** A little under a day, so a daily run at the same hour always finds the page due. */
const EVERY_HOURS = 20;

export interface FeePage {
  slug: string;
  url: string;
  title: string;
}

interface FeeSnapshot {
  kind: typeof KIND;
  reader: Reader;
  tokens: string[];
  review?: "pending" | "real" | "ignored";
  added?: string[];
  removed?: string[];
  newLines?: string[];
  oldLines?: string[];
  reviewedBy?: string;
  reviewedAt?: string;
}

const isFeeSnapshot = sql`(${sourceSnapshots.rawPayload}->>'kind') = ${KIND}`;
const isPending = sql`(${sourceSnapshots.rawPayload}->>'review') = 'pending'`;
const watched = eq(sourceDocuments.parser, FEE_WATCH_PARSER);

/** Starts watching up to `limit` more pages, in the order given. Pages of unknown providers are reported, not added. */
export async function registerFeePages(pages: FeePage[], options: { limit?: number } = {}) {
  const db = await getDb();
  const unique = [...new Map(pages.filter((page) => /^https:\/\//.test(page.url)).map((page) => [`${page.slug} ${page.url}`, page])).values()];
  const slugs = [...new Set(unique.map((page) => page.slug))];
  const known = slugs.length ? await db.select({ id: providers.id, slug: providers.slug }).from(providers).where(inArray(providers.slug, slugs)) : [];
  const idBySlug = new Map(known.map((row) => [row.slug, row.id]));
  const limit = options.limit ?? Number.POSITIVE_INFINITY;
  let added = 0;
  let already = 0;
  let remaining = 0;
  for (const page of unique) {
    const providerId = idBySlug.get(page.slug);
    if (!providerId) continue;
    const [existing] = await db.select({ id: sourceDocuments.id, parser: sourceDocuments.parser }).from(sourceDocuments)
      .where(and(eq(sourceDocuments.providerId, providerId), eq(sourceDocuments.url, page.url))).limit(1);
    if (existing?.parser === FEE_WATCH_PARSER) { already += 1; continue; }
    if (added >= limit) { remaining += 1; continue; }
    const watching = { parser: FEE_WATCH_PARSER, sourceType: "pricing" as const, enabled: false, crawlFrequencyHours: EVERY_HOURS, nextCheckAt: null, failureCount: 0, lastError: null };
    if (existing) await db.update(sourceDocuments).set(watching).where(eq(sourceDocuments.id, existing.id));
    else await db.insert(sourceDocuments).values({ ...watching, providerId, url: page.url, title: page.title });
    added += 1;
  }
  return { added, already, remaining, missingProviders: slugs.filter((slug) => !idBySlug.has(slug)).sort() };
}

export interface FeeWatchSummary {
  status: "ok" | "not_configured";
  checked: number;
  baseline: number;
  unchanged: number;
  changed: number;
  unreadable: number;
  /** Pages still due when the run stopped, because of its page or time limit. */
  remaining: number;
}

export async function runFeeWatch(options: { limit?: number; budgetMs?: number; now?: Date; fetcher?: typeof fetch; pace?: boolean } = {}): Promise<FeeWatchSummary> {
  const readers = configuredReaders();
  const summary: FeeWatchSummary = { status: readers.length ? "ok" : "not_configured", checked: 0, baseline: 0, unchanged: 0, changed: 0, unreadable: 0, remaining: 0 };
  if (!readers.length) return summary;
  const now = options.now ?? new Date();
  const started = Date.now();
  const fetcher = options.fetcher ?? fetch;
  const db = await getDb();
  const dueFilter = and(watched, or(isNull(sourceDocuments.nextCheckAt), lte(sourceDocuments.nextCheckAt, now)));
  const due = await db.select({ id: sourceDocuments.id, url: sourceDocuments.url, failures: sourceDocuments.failureCount }).from(sourceDocuments)
    .where(dueFilter).orderBy(sql`${sourceDocuments.nextCheckAt} asc nulls first`).limit(options.limit ?? 500);
  const nextCheckAt = new Date(now.getTime() + EVERY_HOURS * 3_600_000);

  for (let start = 0; start < due.length; start += 10) {
    if (options.budgetMs !== undefined && Date.now() - started >= options.budgetMs) break;
    const batch = due.slice(start, start + 10);
    const exa = readers.includes("exa") ? await readWithExa(batch.map((doc) => doc.url), fetcher) : new Map<string, PageRead>();
    for (const doc of batch) {
      // Stop mid-batch too: the Firecrawl backup is paced and can take far longer than Exa.
      if (options.budgetMs !== undefined && Date.now() - started >= options.budgetMs) break;
      const found = await readPage(doc.url, exa.get(doc.url), readers, fetcher, options.pace ?? true);
      summary.checked += 1;
      if ("error" in found) {
        summary.unreadable += 1;
        await db.update(sourceDocuments).set({ lastCheckedAt: now, nextCheckAt, failureCount: doc.failures + 1, lastError: found.error }).where(eq(sourceDocuments.id, doc.id));
        continue;
      }
      summary[await record(doc.id, found.reader, found.fees)] += 1;
      await db.update(sourceDocuments).set({ lastCheckedAt: now, nextCheckAt, failureCount: 0, lastError: null, contentHash: signature(found.fees) }).where(eq(sourceDocuments.id, doc.id));
    }
  }
  const [left] = await db.select({ n: sql<number>`count(*)::int` }).from(sourceDocuments).where(dueFilter);
  summary.remaining = left?.n ?? 0;
  return summary;
}

/** Exa first; Firecrawl when Exa has no fresh text or its text states no figures. */
async function readPage(url: string, exa: PageRead | undefined, readers: Reader[], fetcher: typeof fetch, pace: boolean): Promise<{ reader: Reader; fees: FeeReading } | { error: string }> {
  const problems: string[] = [];
  if (exa) {
    const fees = exa.text ? readFees(exa.text) : null;
    if (fees?.tokens.length) return { reader: "exa", fees };
    problems.push(exa.error ?? "Exa: no fee figures found on the page");
  }
  if (readers.includes("firecrawl")) {
    const page = await readWithFirecrawl(url, fetcher, pace);
    const fees = page.text ? readFees(page.text) : null;
    if (fees?.tokens.length) return { reader: "firecrawl", fees };
    problems.push(page.error ?? "Firecrawl: no fee figures found on the page");
  }
  return { error: problems.join("; ") };
}

const signature = (fees: FeeReading) => createHash("sha256").update(fees.tokens.join("|")).digest("hex");

/** Compares with the last reading by the same reader: two readers lay a page out differently. */
async function record(documentId: string, reader: Reader, fees: FeeReading): Promise<"baseline" | "unchanged" | "changed"> {
  const db = await getDb();
  const [previous] = await db.select({ payload: sourceSnapshots.rawPayload, text: sourceSnapshots.extractedText }).from(sourceSnapshots)
    .where(and(eq(sourceSnapshots.sourceDocumentId, documentId), isFeeSnapshot, sql`(${sourceSnapshots.rawPayload}->>'reader') = ${reader}`))
    .orderBy(desc(sourceSnapshots.fetchedAt)).limit(1);
  const hash = signature(fees);
  const snapshot = { sourceDocumentId: documentId, contentHash: hash, extractedText: fees.lines.join("\n") };
  const payload: FeeSnapshot = { kind: KIND, reader, tokens: fees.tokens };
  if (!previous) {
    await db.insert(sourceSnapshots).values({ ...snapshot, rawPayload: payload });
    return "baseline";
  }
  const difference = compareFees({ tokens: (previous.payload as FeeSnapshot).tokens, lines: (previous.text ?? "").split("\n") }, fees);
  if (!difference) return "unchanged";
  // A page that flips between two versions must not queue the same question twice.
  const [waiting] = await db.select({ id: sourceSnapshots.id }).from(sourceSnapshots)
    .where(and(eq(sourceSnapshots.sourceDocumentId, documentId), isFeeSnapshot, isPending, eq(sourceSnapshots.contentHash, hash))).limit(1);
  await db.insert(sourceSnapshots).values({ ...snapshot, rawPayload: waiting ? payload : { ...payload, ...difference, review: "pending" } });
  return waiting ? "unchanged" : "changed";
}

export interface FeeChange {
  id: string;
  providerSlug: string;
  providerName: string;
  url: string;
  reader: Reader;
  detectedAt: Date;
  added: string[];
  removed: string[];
  newLines: string[];
  oldLines: string[];
}

export async function listFeeChanges(limit = 100): Promise<FeeChange[]> {
  const db = await getDb();
  const rows = await db.select({ id: sourceSnapshots.id, providerSlug: providers.slug, providerName: providers.name, url: sourceDocuments.url, detectedAt: sourceSnapshots.fetchedAt, payload: sourceSnapshots.rawPayload })
    .from(sourceSnapshots)
    .innerJoin(sourceDocuments, eq(sourceSnapshots.sourceDocumentId, sourceDocuments.id))
    .innerJoin(providers, eq(sourceDocuments.providerId, providers.id))
    .where(and(isFeeSnapshot, isPending))
    .orderBy(desc(sourceSnapshots.fetchedAt)).limit(limit);
  return rows.map(({ payload, ...row }) => {
    const found = payload as FeeSnapshot;
    return { ...row, reader: found.reader, added: found.added ?? [], removed: found.removed ?? [], newLines: found.newLines ?? [], oldLines: found.oldLines ?? [] };
  });
}

/** Records a person's answer. False when the change was already answered or doesn't exist. */
export async function reviewFeeChange(id: string, decision: "real" | "ignored", reviewerId: string): Promise<boolean> {
  const db = await getDb();
  const [row] = await db.select({ payload: sourceSnapshots.rawPayload }).from(sourceSnapshots).where(and(eq(sourceSnapshots.id, id), isFeeSnapshot, isPending)).limit(1);
  if (!row) return false;
  await db.update(sourceSnapshots)
    .set({ rawPayload: { ...(row.payload as FeeSnapshot), review: decision, reviewedBy: reviewerId, reviewedAt: new Date().toISOString() } })
    .where(eq(sourceSnapshots.id, id));
  return true;
}

export async function feeWatchStatus() {
  const db = await getDb();
  const dayAgo = new Date(Date.now() - 86_400_000).toISOString();
  const [totals] = await db.select({
    pages: sql<number>`count(*)::int`,
    checkedLastDay: sql<number>`(count(*) filter (where ${sourceDocuments.lastCheckedAt} > ${dayAgo}::timestamptz))::int`,
    unreadable: sql<number>`(count(*) filter (where ${sourceDocuments.failureCount} > 0))::int`,
  }).from(sourceDocuments).where(watched);
  const problems = await db.select({ providerName: providers.name, url: sourceDocuments.url, error: sourceDocuments.lastError, failures: sourceDocuments.failureCount })
    .from(sourceDocuments).innerJoin(providers, eq(sourceDocuments.providerId, providers.id))
    .where(and(watched, sql`${sourceDocuments.failureCount} > 0`))
    .orderBy(desc(sourceDocuments.failureCount)).limit(50);
  return { readers: configuredReaders(), pages: totals?.pages ?? 0, checkedLastDay: totals?.checkedLastDay ?? 0, unreadable: totals?.unreadable ?? 0, problems };
}
