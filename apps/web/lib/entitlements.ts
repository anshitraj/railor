import "server-only";
import { cache } from "react";
import { eq, sql } from "drizzle-orm";
import { monthStart } from "@railor/core";
import { getDb, organizationEntitlements, organizations, rateLimitBuckets, type RailorDb } from "@railor/database";
import { API_TIERS, apiTierFor, effectivePlan, monthlyLimits, PLAN_LIMITS } from "./plans";
import { limitKey } from "./rate-limit";

export async function getEntitlement(organizationId: string, db?: RailorDb) {
  const connection = db ?? await getDb();
  const [row] = await connection.select().from(organizationEntitlements).where(eq(organizationEntitlements.organizationId, organizationId)).limit(1);
  const plan = effectivePlan(row);
  return { plan, trial: plan !== "free" && row?.activationReference === "trial", limits: PLAN_LIMITS[plan], validUntil: row?.validUntil ?? null, status: row?.status === "revoked" ? "revoked" : row && row.plan !== "free" && plan === "free" ? "expired" : "active" };
}

/** This month's requests, today's requests against the daily limit, and the workspace's API tier. */
export const getWorkspaceApiUsage = cache(async (organizationId: string) => {
  const db = await getDb();
  const since = monthStart();
  const day = Math.floor(Date.now() / DAY_MS) * DAY_MS;
  const [entitlement, rows] = await Promise.all([
    getEntitlement(organizationId, db),
    db.select({ key: rateLimitBuckets.key, windowStart: rateLimitBuckets.windowStart, count: rateLimitBuckets.count }).from(rateLimitBuckets)
      .where(sql`(${rateLimitBuckets.key} = ${`api-month:${organizationId}`} and ${rateLimitBuckets.windowStart} = ${since})
        or (${rateLimitBuckets.key} = ${limitKey("api-day", `org:${organizationId}`)} and ${rateLimitBuckets.windowStart} = ${new Date(day)})`),
  ]);
  const tier = apiTierFor(entitlement.plan);
  const count = (prefix: string) => rows.find((row) => row.key.startsWith(prefix))?.count ?? 0;
  return { entitlement, used: count("api-month:"), today: count("api-day:"), since, tier, limits: API_TIERS[tier] };
});

const DAY_MS = 86_400_000;

/** Serializes quota checks and resource creation against the organization's stable row. */
export async function withOrgLock<T>(organizationId: string, action: (db: RailorDb, entitlement: Awaited<ReturnType<typeof getEntitlement>>) => Promise<T>): Promise<T> {
  const db = await getDb();
  return db.transaction(async (tx) => {
    const [org] = await tx.select({ id: organizations.id }).from(organizations).where(eq(organizations.id, organizationId)).for("update");
    if (!org) throw new Error("Organization not found");
    return action(tx, await getEntitlement(organizationId, tx));
  });
}

const nextMonth = (now: Date) => new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1));

async function reserveMonth(db: RailorDb, key: string, month: Date, cap: number | null) {
  if (cap === 0) return false;
  const [row] = await db.insert(rateLimitBuckets).values({ key, windowStart: month, expiresAt: nextMonth(month), count: 1 })
    .onConflictDoUpdate({
      target: [rateLimitBuckets.key, rateLimitBuckets.windowStart],
      set: { count: sql`${rateLimitBuckets.count} + 1` },
      ...(cap === null ? {} : { setWhere: sql`${rateLimitBuckets.count} < ${cap}` }),
    }).returning({ count: rateLimitBuckets.count });
  return Boolean(row);
}

export async function reservePlanUse(organizationId: string, feature: "scans" | "payroll") {
  const db = await getDb();
  const { plan } = await getEntitlement(organizationId, db);
  const cap = monthlyLimits(plan)[feature];
  if (cap === null) return true;
  return reserveMonth(db, `plan-${feature}:${organizationId}`, monthStart(), cap);
}

/** A failed reservation must not consume the other counter. */
export async function countApiRequest(organizationId: string, keyId: string, keyCap: number | null, workspaceCap: number | null = 500): Promise<boolean> {
  const db = await getDb();
  const month = monthStart();
  const exhausted = new Error("Monthly cap reached");
  try {
    return await db.transaction(async tx => {
      if (!await reserveMonth(tx, `api-month:${organizationId}`, month, workspaceCap)) return false;
      if (!await reserveMonth(tx, `api-month-key:${keyId}`, month, keyCap)) throw exhausted;
      return true;
    });
  } catch (error) {
    if (error === exhausted) return false;
    throw error;
  }
}
