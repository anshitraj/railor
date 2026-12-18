import { and, desc, eq, gt, inArray, isNull, not, or, sql } from "drizzle-orm";
import { changeEvents, getDb, providerAlerts, providers, sourceDocuments } from "@railor/database";

export const ROTATION_MS = 6 * 60 * 60 * 1000;

// Older monitor runs queued raw page edits alongside substantive proposals.
// Treat only those notices as automatic without rewriting their review history.
const pageEdit = and(eq(changeEvents.kind, "documentation_changed"), eq(changeEvents.field, "content_hash"))!;

// A crawl can report the same proposal every day. Keep the latest observation
// from each source, including decisions so resolving it doesn't resurrect copies.
// Preserve every evidence record and separate conflicting values and scopes.
export const awaitingChangeReview = and(
  eq(changeEvents.reviewStatus, "pending"),
  not(pageEdit),
  sql`${changeEvents.id} in (
    select distinct on (
      provider_id, kind, field, previous_value, current_value, affects,
      coalesce(source_document_id, evidence_id), summary, confidence
    ) id
    from change_events
    where not (kind = 'documentation_changed' and field = 'content_hash')
    order by provider_id, kind, field, previous_value, current_value, affects,
      coalesce(source_document_id, evidence_id), summary, confidence, detected_at desc, id desc
  )`,
);

export const activeNewsDraft = and(
  eq(providerAlerts.status, "draft"),
  or(isNull(providerAlerts.expiresAt), gt(providerAlerts.expiresAt, sql`now()`)),
)!;

export function changeStatus(change: Pick<typeof changeEvents.$inferSelect, "kind" | "field" | "reviewStatus">) {
  return change.reviewStatus === "pending" && change.kind === "documentation_changed" && change.field === "content_hash"
    ? "auto_published" : change.reviewStatus;
}

export type ProviderUpdate = {
  id: string;
  providerName: string;
  providerSlug: string;
  summary: string;
  detectedAt: Date;
};

// Keep the same four within a UTC slot. Advance by a page, including for pools
// of five to seven where a partial overlap between slots is unavoidable.
export function rotateUpdates(items: ProviderUpdate[], now: Date) {
  if (items.length < 4) return items;
  const step = items.length === 4 ? 1 : 4;
  const start = (Math.floor(now.getTime() / ROTATION_MS) * step) % items.length;
  return [...items.slice(start), ...items.slice(0, start)].slice(0, 4);
}

export async function dashboardUpdates(now: Date) {
  const db = await getDb();
  // Prefer one update per provider. Fill remaining slots with older events
  // only if fewer than four providers have a published notice.
  const ranked = db.select({
    position: sql<number>`row_number() over (partition by ${providers.id} order by ${changeEvents.detectedAt} desc, ${changeEvents.id} desc)`.mapWith(Number).as("position"),
    id: changeEvents.id,
    providerName: providers.name,
    providerSlug: providers.slug,
    summary: sql<string>`case when ${pageEdit}
      then coalesce(nullif(${sourceDocuments.title}, ''), 'Provider documentation') || ' was updated. Check the latest terms.'
      else ${changeEvents.summary} end`.as("notice"),
    detectedAt: changeEvents.detectedAt,
  }).from(changeEvents)
    .innerJoin(providers, eq(changeEvents.providerId, providers.id))
    .leftJoin(sourceDocuments, eq(sourceDocuments.id, changeEvents.sourceDocumentId))
    .where(and(eq(providers.isDemo, false), or(
      inArray(changeEvents.reviewStatus, ["approved", "auto_published"]),
      and(eq(changeEvents.reviewStatus, "pending"), pageEdit),
    )))
    .as("ranked");
  const items = await db.select().from(ranked)
    .orderBy(ranked.position, desc(ranked.detectedAt), ranked.providerSlug).limit(16);
  const distinct = items.filter(item => item.position === 1);
  return rotateUpdates(distinct.length >= 4 ? distinct : items, now);
}
