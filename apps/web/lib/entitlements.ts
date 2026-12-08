import "server-only";
import { cache } from "react";
import { and, eq, inArray, or, sql } from "drizzle-orm";
import { monthStart } from "@railor/core";
import { debitWalletUsage, getDb, organizationEntitlements, organizations, rateLimitBuckets, type RailorDb } from "@railor/database";
import { COMPARISON_PRICE_USD, COMPARISONS_PER_CENT, effectivePlan, PLAN_LIMITS } from "./plans";

export async function getEntitlement(organizationId: string, db?: RailorDb) {
  const connection = db ?? await getDb();
  const [row] = await connection.select().from(organizationEntitlements).where(eq(organizationEntitlements.organizationId, organizationId)).limit(1);
  const plan = effectivePlan(row);
  return { plan, limits: PLAN_LIMITS[plan], validUntil: row?.validUntil ?? null, status: row?.status === "revoked" ? "revoked" : row && row.plan !== "free" && plan === "free" ? "expired" : "active" };
}

/** Uses the same monthly counter that enforces the workspace API allowance. */
export const getWorkspaceApiUsage = cache(async (organizationId: string) => {
  const db = await getDb();
  const since = monthStart();
  const [entitlement, [usage]] = await Promise.all([
    getEntitlement(organizationId, db),
    db.select({ count: rateLimitBuckets.count }).from(rateLimitBuckets)
      .where(and(eq(rateLimitBuckets.key, `api-month:${organizationId}`), eq(rateLimitBuckets.windowStart, since)))
      .limit(1),
  ]);
  return { entitlement, used: usage?.count ?? 0, since };
});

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
/** Window of the counters that never roll over: comparisons paid for from the wallet. */
const ALL_TIME = new Date(0);
const NEVER = new Date(Date.UTC(9999, 0, 1));

function addToCounter(db: RailorDb, key: string, windowStart: Date, expiresAt: Date, by = 1) {
  return db.insert(rateLimitBuckets).values({ key, windowStart, expiresAt, count: by })
    .onConflictDoUpdate({ target: [rateLimitBuckets.key, rateLimitBuckets.windowStart], set: { count: sql`${rateLimitBuckets.count} + ${by}` } });
}

export type ComparisonReservation =
  | { ok: true; release: () => Promise<void> }
  | { ok: false; reason: "key_cap" | "insufficient_balance" };

/**
 * Pays for one comparison: from the plan's monthly allowance first, then from
 * the wallet. One cent buys two comparisons; a half that was paid for and not
 * used stays for the next one. `release` gives the comparison back when the
 * call returned no price.
 */
export async function reserveComparison(organizationId: string, keyId: string, keyCap: number | null, requestId: string): Promise<ComparisonReservation> {
  return withOrgLock(organizationId, async (tx, entitlement): Promise<ComparisonReservation> => {
    const now = new Date();
    const month = monthStart(now);
    const orgKey = `api-month:${organizationId}`;
    const perKey = `api-month-key:${keyId}`;
    const usedKey = `payg-used:${organizationId}`;
    const centsKey = `payg-cents:${organizationId}`;
    const rows = await tx.select().from(rateLimitBuckets).where(or(
      and(eq(rateLimitBuckets.windowStart, month), inArray(rateLimitBuckets.key, [orgKey, perKey])),
      and(eq(rateLimitBuckets.windowStart, ALL_TIME), inArray(rateLimitBuckets.key, [usedKey, centsKey])),
    ));
    const count = (key: string) => rows.find((r) => r.key === key)?.count ?? 0;
    if (keyCap !== null && count(perKey) >= keyCap) return { ok: false, reason: "key_cap" };

    const fromPlan = count(orgKey) < entitlement.limits.apiRequests;
    if (fromPlan) {
      await addToCounter(tx, orgKey, month, nextMonth(now));
    } else {
      const owed = Math.ceil((count(usedKey) + 1) / COMPARISONS_PER_CENT) - count(centsKey);
      if (owed > 0) {
        const debit = await debitWalletUsage(tx, {
          organizationId,
          amountCents: owed,
          label: `API comparisons × ${owed * COMPARISONS_PER_CENT}`,
          reference: "api_comparison",
          idempotencyKey: `usage:api_comparison:${requestId}`,
          metadata: { unitPriceUsd: COMPARISON_PRICE_USD },
        });
        if (!debit.ok) return { ok: false, reason: "insufficient_balance" };
        await addToCounter(tx, centsKey, ALL_TIME, NEVER, owed);
      }
      await addToCounter(tx, usedKey, ALL_TIME, NEVER);
    }
    await addToCounter(tx, perKey, month, nextMonth(now));

    const taken: [string, Date][] = [fromPlan ? [orgKey, month] : [usedKey, ALL_TIME], [perKey, month]];
    return {
      ok: true,
      release: async () => {
        const db = await getDb();
        for (const [key, windowStart] of taken) {
          await db.update(rateLimitBuckets).set({ count: sql`greatest(${rateLimitBuckets.count} - 1, 0)` })
            .where(and(eq(rateLimitBuckets.key, key), eq(rateLimitBuckets.windowStart, windowStart)));
        }
      },
    };
  });
}

export async function consumeApiAllowance(organizationId: string, keyId: string, keyCap: number | null): Promise<boolean> {
  // Persistent counters survive usage-rollup pruning. Organization and optional per-key caps are atomic.
  return withOrgLock(organizationId, async (tx, entitlement) => {
    const now = new Date();
    const month = monthStart(now);
    const orgKey = `api-month:${organizationId}`;
    const perKey = `api-month-key:${keyId}`;
    const rows = await tx.select().from(rateLimitBuckets).where(sql`${rateLimitBuckets.windowStart} = ${month} and ${rateLimitBuckets.key} in (${orgKey}, ${perKey})`);
    if ((rows.find((r) => r.key === orgKey)?.count ?? 0) >= entitlement.limits.apiRequests ||
        (keyCap !== null && (rows.find((r) => r.key === perKey)?.count ?? 0) >= keyCap)) return false;
    for (const key of [orgKey, perKey]) await addToCounter(tx, key, month, nextMonth(now));
    return true;
  });
}
