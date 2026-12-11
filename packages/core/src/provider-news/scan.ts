/**
 * The provider news scan, run every 12 hours from Railor's own server:
 * search the last day's news, skip articles already read, have Gemini sort
 * the rest, and save what matters as DRAFT alerts for an operator to review.
 * It never publishes an alert, and it never edits the text of one a person
 * has already looked at: new articles about the same event only add sources.
 */
import { and, eq, inArray, lt, sql } from "drizzle-orm";
import { getDb, providerAlerts, providerNewsItems, providers } from "@railor/database";
import type { ComplianceRule } from "../public-pricing/provider-compliance.js";
import { canonicalUrl, NEWS_QUERIES, newsSearchConfigured, searchNews, type NewsArticle } from "./search.js";
import { triageArticles, type DraftAlert, type KnownProvider } from "./triage.js";
import { geminiConfigured } from "../gemini-client.js";

export interface ProviderNewsScanResult {
  status: "ok" | "not_configured";
  message?: string;
  queries: number;
  articles: number;
  newArticles: number;
  created: Array<{ id: string; providerName: string; label: string; matched: boolean }>;
  merged: number;
  expired: number;
  errors: string[];
}

/** Below this the model isn't sure the articles describe the event; not worth a reviewer's time. */
const MIN_CONFIDENCE = 40;
const BATCH = 15;

async function inBatches<T, R>(items: readonly T[], size: number, run: (item: T) => Promise<R>): Promise<PromiseSettledResult<R>[]> {
  const results: PromiseSettledResult<R>[] = [];
  for (let start = 0; start < items.length; start += size) {
    results.push(...await Promise.allSettled(items.slice(start, start + size).map(run)));
  }
  return results;
}

export async function runProviderNewsScan(options: { queries?: readonly string[]; days?: number; now?: Date } = {}): Promise<ProviderNewsScanResult> {
  const queries = options.queries ?? NEWS_QUERIES;
  const now = options.now ?? new Date();
  const empty = { queries: queries.length, articles: 0, newArticles: 0, created: [], merged: 0, expired: 0, errors: [] };
  if (!newsSearchConfigured()) return { status: "not_configured", message: "Set TAVILY_API_KEY or FIRECRAWL_API_KEY.", ...empty };
  if (!geminiConfigured()) return { status: "not_configured", message: "Set GEMINI_API_KEY.", ...empty };

  const db = await getDb();
  const errors: string[] = [];

  // An alert past its end date stops showing; mark it resolved so the queue says so too.
  const expired = await db.update(providerAlerts).set({ status: "resolved", updatedAt: now })
    .where(and(eq(providerAlerts.status, "live"), lt(providerAlerts.expiresAt, now))).returning({ id: providerAlerts.id });

  const searched = await inBatches(queries, 3, (query) => searchNews(query, options.days ?? 1));
  const byUrl = new Map<string, NewsArticle>();
  searched.forEach((result, index) => {
    if (result.status === "rejected") { errors.push(`search "${queries[index]}": ${(result.reason as Error).message}`.slice(0, 300)); return; }
    for (const article of result.value) {
      const url = canonicalUrl(article.url);
      if (url && !byUrl.has(url)) byUrl.set(url, { ...article, url });
    }
  });
  const articles = [...byUrl.values()];
  const seen = articles.length
    ? new Set((await db.select({ url: providerNewsItems.url }).from(providerNewsItems).where(inArray(providerNewsItems.url, articles.map((article) => article.url)))).map((row) => row.url))
    : new Set<string>();
  const fresh = articles.filter((article) => !seen.has(article.url));
  if (!fresh.length) return { status: "ok", ...empty, articles: articles.length, expired: expired.length, errors };

  const known: KnownProvider[] = await db.select({ slug: providers.slug, name: providers.name }).from(providers).where(eq(providers.isDemo, false));

  const drafts: DraftAlert[] = [];
  const batches: NewsArticle[][] = [];
  for (let start = 0; start < fresh.length; start += BATCH) batches.push(fresh.slice(start, start + BATCH));
  const read: NewsArticle[] = [];
  for (const batch of batches) {
    try {
      drafts.push(...(await triageArticles(batch, known, now)).filter((draft) => draft.confidence >= MIN_CONFIDENCE));
      read.push(...batch);
    } catch (error) {
      errors.push(`triage: ${(error as Error).message}`.slice(0, 300));
    }
  }

  const created: ProviderNewsScanResult["created"] = [];
  let merged = 0;
  const alertOfUrl = new Map<string, { id: string; slug: string }>();
  for (const draft of drafts) {
    const [existing] = await db.select({ id: providerAlerts.id, sources: providerAlerts.sources, confidence: providerAlerts.confidence })
      .from(providerAlerts).where(eq(providerAlerts.fingerprint, draft.fingerprint)).limit(1);
    let id: string;
    if (existing) {
      const known = new Set(existing.sources.map((source) => source.url));
      const added = draft.sources.filter((source) => !known.has(source.url));
      await db.update(providerAlerts).set({ sources: [...existing.sources, ...added], confidence: Math.max(existing.confidence, draft.confidence), updatedAt: now })
        .where(eq(providerAlerts.id, existing.id));
      id = existing.id;
      merged += 1;
    } else {
      const first = draft.sources[0]!;
      const [row] = await db.insert(providerAlerts).values({
        providerSlug: draft.providerSlug, providerName: draft.providerName, status: "draft", severity: draft.severity, kind: draft.kind,
        label: draft.label, title: draft.title, regime: draft.regime, detail: draft.detail,
        extra: draft.matched ? null : "Railor doesn’t list this provider yet: check the name before approving.",
        currencies: draft.currencies, countries: draft.countries,
        sourceLabel: first.publisher ? `${first.publisher}${first.publishedAt ? ` (${first.publishedAt.slice(0, 10)})` : ""}` : first.title,
        sourceUrl: first.url, sources: draft.sources, fingerprint: draft.fingerprint, confidence: draft.confidence,
        eventDate: draft.eventDate, expiresAt: new Date(draft.expiresAt), foundAt: now,
      }).onConflictDoNothing({ target: providerAlerts.fingerprint }).returning({ id: providerAlerts.id });
      if (!row) continue;
      id = row.id;
      created.push({ id, providerName: draft.providerName, label: draft.label, matched: draft.matched });
    }
    for (const source of draft.sources) alertOfUrl.set(source.url, { id, slug: draft.providerSlug });
  }

  // Only articles the model actually read are remembered; a failed batch is tried again next run.
  if (read.length) {
    await db.insert(providerNewsItems).values(read.map((article) => {
      const alert = alertOfUrl.get(article.url);
      return {
        url: article.url, title: article.title.slice(0, 500), publishedAt: article.publishedAt ? new Date(article.publishedAt) : null,
        providerSlug: alert?.slug ?? null, alertId: alert?.id ?? null, relevant: Boolean(alert), seenAt: now,
      };
    })).onConflictDoNothing();
  }
  // Keep the read-list to about two months: older stories won't come back as "last 24 hours".
  await db.delete(providerNewsItems).where(lt(providerNewsItems.seenAt, sql`now() - interval '60 days'`));

  return { status: "ok", queries: queries.length, articles: articles.length, newArticles: fresh.length, created, merged, expired: expired.length, errors };
}

/** Reviewed alerts that are showing now, as compliance rules the price pages already understand. */
export async function loadLiveProviderAlerts(now = new Date()): Promise<ComplianceRule[]> {
  const db = await getDb();
  const rows = await db.select().from(providerAlerts).where(eq(providerAlerts.status, "live"));
  return rows.filter((row) => !row.expiresAt || row.expiresAt > now).map(alertRowToRule);
}

export function alertRowToRule(row: typeof providerAlerts.$inferSelect): ComplianceRule {
  return {
    slug: row.providerSlug,
    status: row.severity === "alert" ? "alert" : "caution",
    label: row.label,
    title: row.title,
    regime: row.regime,
    detail: row.detail,
    ...(row.extra ? { extra: row.extra } : {}),
    sourceLabel: row.sourceLabel,
    sourceUrl: row.sourceUrl,
    updatedAt: (row.reviewedAt ?? row.updatedAt).toISOString().slice(0, 10),
    ...(row.currencies.length ? { currencies: row.currencies } : {}),
    ...(row.countries.length ? { countries: row.countries } : {}),
  };
}
