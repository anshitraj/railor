import { redirect } from "next/navigation";
import { and, desc, eq, inArray } from "drizzle-orm";
import { apiKeys, getDb, rateLimitBuckets } from "@railor/database";
import { getUsageByEndpoint, getUsageDailySeries } from "@railor/core";
import { getSession } from "../../../lib/auth";
import { monthlyLimits } from "../../../lib/plans";
import { getWorkspaceApiUsage } from "../../../lib/entitlements";
import { appOrigin } from "../../../lib/security";
import type { KeyRow } from "../../../components/app/developer-portal";

/** Everything the Developers pages share: the workspace's keys, quota and usage. */
export async function loadDeveloperData() {
  const session = await getSession();
  if (!session?.organization) redirect("/login");
  const org = session.organization;

  const db = await getDb();
  const canManage = session.role === "owner" || session.role === "admin";
  const { today, since, limits, entitlement, used } = await getWorkspaceApiUsage(org.id);
  const [rows, usage, dailySeries] = await Promise.all([
    db.select().from(apiKeys).where(eq(apiKeys.organizationId, org.id)).orderBy(desc(apiKeys.createdAt)),
    getUsageByEndpoint(org.id),
    getUsageDailySeries(org.id, 30),
  ]);

  // Every active key gets its own count, so a test-only workspace still shows real numbers.
  // Every request counts; an owner may also set a monthly cap on one key.
  const activeKeys = rows.filter((k) => !k.revokedAt);
  const counters = await db.select().from(rateLimitBuckets)
    .where(and(eq(rateLimitBuckets.windowStart, since), inArray(rateLimitBuckets.key, activeKeys.map((k) => `api-month-key:${k.id}`))));
  const usageByKey = new Map(counters.map((row) => [row.key.replace("api-month-key:", ""), row.count]));

  const primaryKey = activeKeys.find((k) => k.mode === "live") ?? activeKeys.find((k) => k.mode === "test");
  const quota = primaryKey ? { today, used, perMonth: monthlyLimits(entitlement.plan).api, perDay: limits.perDay, perMinute: limits.perMinute, tier: limits.name, mode: primaryKey.mode } : null;

  const keys: KeyRow[] = rows.map((k) => ({
    id: k.id,
    label: k.label,
    mode: k.mode,
    prefix: k.prefix,
    secret: null,
    lastUsedAt: k.lastUsedAt?.toISOString() ?? null,
    createdAt: k.createdAt.toISOString(),
    revoked: Boolean(k.revokedAt),
    monthlyUsed: k.revokedAt ? null : (usageByKey.get(k.id) ?? 0),
    monthlyCap: k.revokedAt ? null : k.monthlyRequestCap,
  }));

  return { baseUrl: appOrigin(), canManage, keys, usage, dailySeries, quota };
}
