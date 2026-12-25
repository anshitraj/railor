/**
 * Railor's own visitor counter: what is stored for one page view, and what the admin page reads back.
 *
 * No cookie and no address. A visitor is a keyed one-way code of (day, IP, browser), so the same person
 * counts once a day and cannot be linked from one day to the next. Days are Indian days (IST).
 */
import "server-only";
import { createHmac, randomBytes } from "node:crypto";
import { and, count, countDistinct, desc, gte, isNotNull, like, lt, sql } from "drizzle-orm";
import { comparisonChecks, getDb, siteVisits, users } from "@railor/database";
import type { GoSource } from "./provider-go";
import { providerSite } from "./provider-sites";

export const VISIT_KEEP_DAYS = 180;
const DAY_MS = 86_400_000;
const IST_MS = 5.5 * 60 * 60 * 1000;
// Without a configured secret the codes still work, but differ between servers and restarts.
const fallbackSecret = randomBytes(32).toString("hex");

/** "2026-12-11" for the Indian day that contains this moment. */
export function istDay(at: Date): string {
  return new Date(at.getTime() + IST_MS).toISOString().slice(0, 10);
}

/** The moment an Indian day began, `daysBack` days before the one containing `at`. */
export function istDayStart(at: Date, daysBack = 0): Date {
  return new Date(Date.parse(`${istDay(at)}T00:00:00Z`) - IST_MS - daysBack * DAY_MS);
}

const AUTOMATED = /(?<!cu)bot|crawl|spider|slurp|curl|wget|python|headless|lighthouse|monitor|uptime|preview|facebookexternalhit|whatsapp\/|https?:\/\//i;

/** Only ordinary browsers are counted. */
export function isPersonAgent(userAgent: string): boolean {
  return /Mozilla\/5\.0/.test(userAgent) && !AUTOMATED.test(userAgent);
}

export function deviceFor(userAgent: string): "phone" | "computer" {
  return /Mobile|Android|iPhone|iPad/i.test(userAgent) ? "phone" : "computer";
}

const UNCOUNTED = ["/admin", "/api", "/auth", "/oauth", "/ingest", "/monitoring"];
/** Pages whose next segment is a secret link. */
const TOKEN_PARENTS = new Set(["invite", "compare"]);

/** The path as it is stored: no query, and nothing that identifies a person or opens a private link. */
export function countedPath(raw: unknown): string | null {
  if (typeof raw !== "string" || !raw.startsWith("/") || raw.startsWith("//")) return null;
  const path = raw.split(/[?#]/)[0]!.slice(0, 200);
  if (UNCOUNTED.some((prefix) => path === prefix || path.startsWith(`${prefix}/`))) return null;
  const parts = path.split("/").filter(Boolean);
  const clean = parts.map((part, i) =>
    (i > 0 && TOKEN_PARENTS.has(parts[i - 1]!)) || /^[0-9a-f]{8}-[0-9a-f-]{27}$/i.test(part) || (part.length >= 20 && /\d/.test(part))
      ? ":id" : part);
  return `/${clean.join("/")}`;
}

/** The linking site's host, or null for our own pages, nothing, or junk. */
export function referrerHost(raw: unknown): string | null {
  if (typeof raw !== "string" || !raw) return null;
  try {
    const url = new URL(raw);
    const host = url.hostname.replace(/^www\./, "").toLowerCase();
    if (!host || host === LINK_SOURCES.mcp || host === LINK_SOURCES.api || host === "localhost" || host === "railor.xyz" || host.endsWith(".railor.xyz")) return null;
    return host.slice(0, 80);
  } catch {
    return null;
  }
}

/** Stored in place of the linking site when Railor itself put the link in an AI assistant's or an API answer. */
const LINK_SOURCES: Partial<Record<string, string>> = { mcp: "railor-mcp", api: "railor-api" } satisfies Record<GoSource, string>;

export function linkSource(path: string, via: unknown): string | null {
  return /^\/go\/[a-z0-9-]+$/i.test(path) && typeof via === "string" && Object.hasOwn(LINK_SOURCES, via)
    ? LINK_SOURCES[via]! : null;
}

export function visitorCode(ip: string, userAgent: string, at: Date): string {
  const secret = process.env.CREDENTIALS_ENCRYPTION_KEY?.trim() || process.env.CRON_SECRET?.trim() || fallbackSecret;
  return createHmac("sha256", secret).update(`visit\n${istDay(at)}\n${ip}\n${userAgent}`).digest("base64url").slice(0, 22);
}

export async function recordVisit(visit: { ip: string; userAgent: string; path: string; referrer: string | null; signedIn: boolean; at?: Date }): Promise<void> {
  const at = visit.at ?? new Date();
  const db = await getDb();
  await db.insert(siteVisits).values({
    visitor: visitorCode(visit.ip, visit.userAgent, at),
    path: visit.path,
    referrer: visit.referrer,
    device: deviceFor(visit.userAgent),
    signedIn: visit.signedIn,
    createdAt: at,
  });
}

export interface VisitDay { day: string; visitors: number; views: number; signups: number }
/** One Indian clock hour, as "2026-12-11T14". */
export interface VisitHour { hour: string; visitors: number; views: number }
export const VISIT_CHART_HOURS = 168;
export interface VisitorReport {
  now: number;
  /** Newest first, one entry for each of the last 30 days, quiet days included. */
  days: VisitDay[];
  /** Oldest first, one entry for each of the last 168 hours; the last one is still counting. */
  hours: VisitHour[];
  pages: Array<{ label: string; visitors: number }>;
  sources: Array<{ label: string; visitors: number }>;
  devices: Array<{ label: string; visitors: number }>;
}

const istDate = (column: unknown) => sql<string>`to_char(${column} at time zone 'Asia/Kolkata', 'YYYY-MM-DD')`;

const istHour = (at: Date) => new Date(at.getTime() + IST_MS).toISOString().slice(0, 13);

export async function loadVisitorReport(at = new Date()): Promise<VisitorReport> {
  const db = await getDb();
  const month = istDayStart(at, 29);
  const week = istDayStart(at, 6);
  const day = istDate(siteVisits.createdAt);
  const hour = sql<string>`to_char(${siteVisits.createdAt} at time zone 'Asia/Kolkata', 'YYYY-MM-DD"T"HH24')`;
  // From the start of the oldest hour shown, so that hour is whole.
  const firstHour = new Date(Date.parse(`${istHour(at)}:00:00Z`) - IST_MS - (VISIT_CHART_HOURS - 1) * 3_600_000);
  const joined = istDate(users.createdAt);
  const people = countDistinct(siteVisits.visitor);
  const [[live], perDay, perHour, signups, pages, sources, devices] = await Promise.all([
    db.select({ n: people }).from(siteVisits).where(gte(siteVisits.createdAt, new Date(at.getTime() - 5 * 60_000))),
    db.select({ day, visitors: people, views: count() }).from(siteVisits).where(gte(siteVisits.createdAt, month)).groupBy(sql`1`),
    db.select({ hour, visitors: people, views: count() }).from(siteVisits).where(gte(siteVisits.createdAt, firstHour)).groupBy(sql`1`),
    db.select({ day: joined, n: count() }).from(users).where(gte(users.createdAt, month)).groupBy(sql`1`),
    db.select({ label: siteVisits.path, visitors: people }).from(siteVisits).where(gte(siteVisits.createdAt, week)).groupBy(siteVisits.path).orderBy(desc(people)).limit(15),
    db.select({ label: siteVisits.referrer, visitors: people }).from(siteVisits).where(and(gte(siteVisits.createdAt, week), isNotNull(siteVisits.referrer))).groupBy(siteVisits.referrer).orderBy(desc(people)).limit(10),
    db.select({ label: siteVisits.device, visitors: people }).from(siteVisits).where(gte(siteVisits.createdAt, week)).groupBy(siteVisits.device).orderBy(desc(people)),
  ]);
  const days: VisitDay[] = Array.from({ length: 30 }, (_, back) => {
    const key = istDay(new Date(at.getTime() - back * DAY_MS));
    const row = perDay.find((r) => r.day === key);
    return { day: key, visitors: row?.visitors ?? 0, views: row?.views ?? 0, signups: signups.find((r) => r.day === key)?.n ?? 0 };
  });
  const hours: VisitHour[] = Array.from({ length: VISIT_CHART_HOURS }, (_, i) => {
    const key = istHour(new Date(firstHour.getTime() + i * 3_600_000));
    const row = perHour.find((r) => r.hour === key);
    return { hour: key, visitors: row?.visitors ?? 0, views: row?.views ?? 0 };
  });
  return { now: live?.n ?? 0, days, hours, pages, sources: sources.map((r) => ({ label: r.label ?? "", visitors: r.visitors })), devices };
}

export interface ProviderClicks { slug: string; signedOut: number; assistants: number; api: number }

/**
 * Provider links followed since a moment, per provider, from the hand-off page's own visits. Signed-in clicks are
 * already kept per workspace (lib/activity.ts), so only signed-out visits add clicks. Source counts overlap the sign-in groups.
 */
export async function loadProviderClicks(since: Date): Promise<ProviderClicks[]> {
  const db = await getDb();
  const slug = sql<string>`lower(split_part(${siteVisits.path}, '/', 3))`;
  const rows = await db.select({
    slug,
    signedOut: sql<number>`(count(*) filter (where not ${siteVisits.signedIn}))::int`,
    assistants: sql<number>`(count(*) filter (where ${siteVisits.referrer} = ${LINK_SOURCES.mcp}))::int`,
    api: sql<number>`(count(*) filter (where ${siteVisits.referrer} = ${LINK_SOURCES.api}))::int`,
  }).from(siteVisits).where(and(gte(siteVisits.createdAt, since), like(siteVisits.path, "/go/%"),
    sql`${siteVisits.path} ~ '^/go/[a-zA-Z0-9-]+$'`)).groupBy(sql`1`);
  // A missing destination can still have a visit from the not-found page.
  return rows.filter(({ slug }) => Boolean(providerSite(slug)));
}

export async function pruneVisits(at = new Date()): Promise<number> {
  const db = await getDb();
  const cutoff = new Date(at.getTime() - VISIT_KEEP_DAYS * DAY_MS);
  await db.delete(comparisonChecks).where(lt(comparisonChecks.createdAt, cutoff));
  const gone = await db.delete(siteVisits).where(lt(siteVisits.createdAt, cutoff)).returning({ id: siteVisits.id });
  return gone.length;
}
