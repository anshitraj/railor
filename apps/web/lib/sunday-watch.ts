import "server-only";
import { hasSundayMember } from "./sunday-access";
import { and, desc, eq, gte, inArray, isNull, lt, sql } from "drizzle-orm";
import { ensureMigrated, getDb, quoteSnapshots, sundayAlerts, sundayWatches, users, type SundayAlert, type SundayWatch } from "@railor/database";
import { corridorLabel, detectMovesAllAmounts, partnerSavings, standingsAllAmounts, type Corridor, type CorridorStanding, type DetectedAlert, type PartnerCost, type PartnerSaving, type SnapshotRow, type WatchSpec } from "./sunday-watch-rules";

/**
 * Sunday watch: a company names itself, its rivals and its corridors once, and
 * Sunday tells it every day what moved, using Railor's daily price snapshots.
 */

export const WATCH_PROFILES = ["business", "personal"] as const;
export type WatchProfile = (typeof WATCH_PROFILES)[number];
export const THRESHOLD_CHOICES = [5, 10, 25] as const;
const MAX_CORRIDORS = 6;
const MAX_RIVALS = 8;
const MAX_PARTNERS = 12;

export interface WatchInput {
  companySlug: string;
  companyName: string;
  rivals: string[];
  corridors: Corridor[];
  profile: WatchProfile;
  thresholdBps: number;
  emailEnabled: boolean;
  partners?: PartnerCost[];
}

const day = (d: Date) => d.toISOString().slice(0, 10);

/** Corridors Railor priced in the last week for a profile, each with the providers it priced. */
export async function watchOptions(profile: WatchProfile): Promise<Array<Corridor & { providers: Array<{ slug: string; name: string }> }>> {
  await ensureMigrated();
  const db = await getDb();
  const since = day(new Date(Date.now() - 7 * 86_400_000));
  const rows = await db
    .selectDistinct({
      from: quoteSnapshots.sourceCurrency,
      to: quoteSnapshots.destinationCurrency,
      slug: quoteSnapshots.providerSlug,
      name: quoteSnapshots.providerName,
    })
    .from(quoteSnapshots)
    .where(and(eq(quoteSnapshots.profile, profile), gte(quoteSnapshots.observedOn, since)));
  const byPair = new Map<string, Corridor & { providers: Map<string, string> }>();
  for (const row of rows) {
    const key = `${row.from}-${row.to}`;
    const pair = byPair.get(key) ?? { from: row.from, to: row.to, providers: new Map<string, string>() };
    pair.providers.set(row.slug, row.name);
    byPair.set(key, pair);
  }
  return [...byPair.values()]
    .map((p) => ({ from: p.from, to: p.to, providers: [...p.providers].map(([slug, name]) => ({ slug, name })).sort((a, b) => a.name.localeCompare(b.name)) }))
    .sort((a, b) => b.providers.length - a.providers.length || corridorLabel(a).localeCompare(corridorLabel(b)));
}

export async function getWatch(organizationId: string): Promise<SundayWatch | null> {
  await ensureMigrated();
  const db = await getDb();
  const [row] = await db.select().from(sundayWatches).where(eq(sundayWatches.organizationId, organizationId)).limit(1);
  return row ?? null;
}

export function cleanWatchInput(input: WatchInput): WatchInput {
  const corridors: Corridor[] = [];
  const seen = new Set<string>();
  for (const c of input.corridors) {
    const from = c.from.trim().toUpperCase();
    const to = c.to.trim().toUpperCase();
    if (!/^[A-Z]{3,4}$/.test(from) || !/^[A-Z]{3}$/.test(to) || from === to || seen.has(`${from}-${to}`)) continue;
    seen.add(`${from}-${to}`);
    corridors.push({ from, to });
  }
  // Empty when the company isn't a provider Railor prices (it buys payouts): Sunday then watches the market for it.
  const companySlug = input.companySlug.trim().toLowerCase();
  const rivals = [...new Set(input.rivals.map((r) => r.trim().toLowerCase()).filter((r) => r && r !== companySlug))];
  return {
    companySlug,
    companyName: input.companyName.trim().slice(0, 120) || companySlug,
    rivals: rivals.slice(0, MAX_RIVALS),
    corridors: corridors.slice(0, MAX_CORRIDORS),
    profile: WATCH_PROFILES.includes(input.profile) ? input.profile : "business",
    thresholdBps: Math.min(500, Math.max(1, Math.round(input.thresholdBps || 10))),
    emailEnabled: input.emailEnabled,
    partners: cleanPartners(input.partners ?? []),
  };
}

const clamp = (value: unknown, min: number, max: number) => {
  const n = Number(value);
  return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : min;
};

export function cleanPartners(partners: PartnerCost[]): PartnerCost[] {
  return partners
    .map((p) => ({
      from: String(p.from ?? "").trim().toUpperCase(),
      to: String(p.to ?? "").trim().toUpperCase(),
      name: String(p.name ?? "").trim().slice(0, 80),
      feeBps: Math.round(clamp(p.feeBps, 0, 2_000)),
      fxMarkupBps: Math.round(clamp(p.fxMarkupBps, 0, 2_000)),
      fixedFee: Math.round(clamp(p.fixedFee, 0, 100_000) * 100) / 100,
      monthlyVolume: Math.round(clamp(p.monthlyVolume, 0, 10_000_000_000)),
      typicalAmount: Math.round(clamp(p.typicalAmount, 0, 100_000_000)),
    }))
    .filter((p) => p.name && /^[A-Z]{3,4}$/.test(p.from) && /^[A-Z]{3}$/.test(p.to) && p.from !== p.to)
    .slice(0, MAX_PARTNERS);
}

export async function saveWatch(organizationId: string, userId: string, raw: WatchInput): Promise<SundayWatch> {
  const { partners, ...input } = cleanWatchInput(raw);
  await ensureMigrated();
  const db = await getDb();
  // A save that says nothing about partners (the editor, "Watch these daily") keeps the ones already entered.
  const keepPartners = raw.partners === undefined;
  const [row] = await db
    .insert(sundayWatches)
    .values({ organizationId, createdBy: userId, ...input, partners: partners ?? [] })
    .onConflictDoUpdate({ target: sundayWatches.organizationId, set: { ...input, ...(keepPartners ? {} : { partners }), createdBy: userId, updatedAt: new Date() } })
    .returning();
  return row!;
}

/** Replaces the payout partners on an existing watch. Null when there is no watch. */
export async function savePartners(organizationId: string, partners: PartnerCost[]): Promise<SundayWatch | null> {
  await ensureMigrated();
  const db = await getDb();
  const [row] = await db
    .update(sundayWatches)
    .set({ partners: cleanPartners(partners), updatedAt: new Date() })
    .where(eq(sundayWatches.organizationId, organizationId))
    .returning();
  return row ?? null;
}

export async function deleteWatch(organizationId: string): Promise<void> {
  await ensureMigrated();
  const db = await getDb();
  await db.delete(sundayWatches).where(eq(sundayWatches.organizationId, organizationId));
}

export async function listAlerts(organizationId: string, limit = 20): Promise<SundayAlert[]> {
  await ensureMigrated();
  const db = await getDb();
  return db.select().from(sundayAlerts).where(eq(sundayAlerts.organizationId, organizationId)).orderBy(desc(sundayAlerts.observedOn), desc(sundayAlerts.createdAt)).limit(limit);
}

export async function markAlertsRead(organizationId: string): Promise<void> {
  await ensureMigrated();
  const db = await getDb();
  await db.update(sundayAlerts).set({ readAt: new Date() }).where(and(eq(sundayAlerts.organizationId, organizationId), isNull(sundayAlerts.readAt)));
}

/** The two most recent days Railor priced a corridor for a profile, and the rows on each. */
async function lastTwoDays(corridor: Corridor, profile: string, onOrBefore?: string) {
  const db = await getDb();
  const where = [eq(quoteSnapshots.sourceCurrency, corridor.from), eq(quoteSnapshots.destinationCurrency, corridor.to), eq(quoteSnapshots.profile, profile)];
  if (onOrBefore) where.push(lt(quoteSnapshots.observedOn, day(new Date(Date.parse(`${onOrBefore}T00:00:00Z`) + 86_400_000))));
  const days = await db
    .selectDistinct({ on: quoteSnapshots.observedOn })
    .from(quoteSnapshots)
    .where(and(...where))
    .orderBy(desc(quoteSnapshots.observedOn))
    .limit(2);
  if (!days.length) return null;
  const wanted = days.map((d) => d.on);
  const rows = await db
    .select({
      on: quoteSnapshots.observedOn,
      providerSlug: quoteSnapshots.providerSlug,
      providerName: quoteSnapshots.providerName,
      amount: quoteSnapshots.amount,
      recipientAmount: quoteSnapshots.recipientAmount,
      mid: quoteSnapshots.midMarketRate,
    })
    .from(quoteSnapshots)
    .where(and(...where, inArray(quoteSnapshots.observedOn, wanted)));
  const toRow = (r: (typeof rows)[number]): SnapshotRow => ({ providerSlug: r.providerSlug, providerName: r.providerName, amount: Number(r.amount), recipientAmount: Number(r.recipientAmount), midMarketRate: r.mid == null ? null : Number(r.mid) });
  const current = wanted[0]!;
  const previous = wanted[1] ?? null;
  return {
    current,
    previous,
    currentRows: rows.filter((r) => r.on === current).map(toRow),
    previousRows: previous ? rows.filter((r) => r.on === previous).map(toRow) : [],
  };
}

const specOf = (watch: SundayWatch): WatchSpec => ({ companySlug: watch.companySlug, companyName: watch.companyName, rivals: watch.rivals, thresholdBps: watch.thresholdBps });

/** Where the company stands today on each watched corridor. */
export async function watchStanding(watch: SundayWatch): Promise<CorridorStanding[]> {
  await ensureMigrated();
  const standings: CorridorStanding[] = [];
  for (const corridor of watch.corridors) {
    const data = await lastTwoDays(corridor, watch.profile);
    if (!data) continue;
    standings.push(...standingsAllAmounts(corridor, data.currentRows, specOf(watch), data.current));
  }
  return standings;
}

/** Finds and stores what moved on the latest priced day. Returns only alerts it had not stored before. */
export async function runWatch(watch: SundayWatch, onOrBefore?: string): Promise<SundayAlert[]> {
  await ensureMigrated();
  const db = await getDb();
  const fresh: SundayAlert[] = [];
  for (const corridor of watch.corridors) {
    const data = await lastTwoDays(corridor, watch.profile, onOrBefore);
    if (!data?.previous) continue;
    const detected: DetectedAlert[] = detectMovesAllAmounts(corridor, data.previousRows, data.currentRows, specOf(watch), { previous: data.previous, current: data.current });
    if (!detected.length) continue;
    const inserted = await db
      .insert(sundayAlerts)
      .values(detected.map((a) => ({
        watchId: watch.id,
        organizationId: watch.organizationId,
        observedOn: data.current,
        previousOn: data.previous!,
        kind: a.kind,
        providerSlug: a.providerSlug,
        providerName: a.providerName,
        corridor: a.corridor,
        amount: String(a.amount),
        beforeAmount: a.before == null ? null : String(a.before),
        afterAmount: a.after == null ? null : String(a.after),
        deltaBps: a.deltaBps,
        headline: a.headline,
        detail: a.detail,
      })))
      .onConflictDoNothing()
      .returning();
    fresh.push(...inserted);
  }
  await db.update(sundayWatches).set({ lastRunOn: day(new Date()) }).where(eq(sundayWatches.id, watch.id));
  return fresh;
}

export interface WatchRunSummary { watches: number; alerts: number; emailed: number; failed: number }

/** The daily job: every watch, then one email per company with what is new. */
export async function runAllWatches(send: (watch: SundayWatch, to: string, alerts: SundayAlert[], standing: CorridorStanding[]) => Promise<boolean>): Promise<WatchRunSummary> {
  await ensureMigrated();
  const db = await getDb();
  const watches = await db.select().from(sundayWatches);
  const summary: WatchRunSummary = { watches: watches.length, alerts: 0, emailed: 0, failed: 0 };
  for (const watch of watches) {
    try {
      if (!watch.createdBy || !await hasSundayMember(watch.organizationId, { userId: watch.createdBy })) continue;
      const alerts = await runWatch(watch);
      summary.alerts += alerts.length;
      if (!alerts.length || !watch.emailEnabled || !watch.createdBy) continue;
      const [owner] = await db.select({ email: users.email }).from(users).where(eq(users.id, watch.createdBy)).limit(1);
      if (!owner?.email) continue;
      const standing = await watchStanding(watch);
      if (await send(watch, owner.email, alerts, standing)) {
        summary.emailed += 1;
        await db.update(sundayAlerts).set({ emailedAt: new Date() }).where(inArray(sundayAlerts.id, alerts.map((a) => a.id)));
      }
    } catch (error) {
      summary.failed += 1;
      console.error(JSON.stringify({ event: "sunday_watch_failed", watch: watch.id, message: error instanceof Error ? error.message.slice(0, 200) : "unknown" }));
    }
  }
  return summary;
}

/** Unread alert count, for the badge on Sunday. */
export async function unreadAlerts(organizationId: string): Promise<number> {
  await ensureMigrated();
  const db = await getDb();
  const [row] = await db
    .select({ n: sql<number>`count(*)::int` })
    .from(sundayAlerts)
    .where(and(eq(sundayAlerts.organizationId, organizationId), isNull(sundayAlerts.readAt)));
  return row?.n ?? 0;
}

/** What the company would save on each partner corridor by moving to the cheapest provider Railor priced. */
export async function watchSavings(watch: SundayWatch): Promise<PartnerSaving[]> {
  await ensureMigrated();
  const out: PartnerSaving[] = [];
  for (const partner of watch.partners ?? []) {
    const data = await lastTwoDays(partner, watch.profile);
    if (!data) continue;
    const saving = partnerSavings(partner, data.currentRows, data.current);
    if (saving) out.push(saving);
  }
  return out.sort((a, b) => b.annualSaving - a.annualSaving);
}

/** The watch for an organization with everything Sunday shows about it, for the page, the API and exports. */
export async function watchReport(organizationId: string) {
  const watch = await getWatch(organizationId);
  if (!watch) return null;
  const [standing, alerts, savings] = await Promise.all([watchStanding(watch), listAlerts(organizationId, 200), watchSavings(watch)]);
  return { watch, standing, alerts, savings };
}
