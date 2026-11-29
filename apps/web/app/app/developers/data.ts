import { redirect } from "next/navigation";
import { desc, eq } from "drizzle-orm";
import { apiKeys, getDb } from "@railor/database";
import { getMonthlyUsageCount, getUsageByEndpoint, getUsageDailySeries } from "@railor/core";
import { getSession } from "../../../lib/auth";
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
  const { entitlement, used, since } = await getWorkspaceApiUsage(org.id);
  const keyLimit = (key: { monthlyRequestCap: number | null }) => Math.min(key.monthlyRequestCap ?? entitlement.limits.apiRequests, entitlement.limits.apiRequests);
  const [rows, usage, dailySeries] = await Promise.all([
    db.select().from(apiKeys).where(eq(apiKeys.organizationId, org.id)).orderBy(desc(apiKeys.createdAt)),
    getUsageByEndpoint(org.id),
    getUsageDailySeries(org.id, 30),
  ]);

  // Every active key gets its own count, so a test-only workspace still shows real numbers.
  const activeKeys = rows.filter((k) => !k.revokedAt);
  const usageByKey = new Map(
    await Promise.all(activeKeys.map(async (k) => [k.id, await getMonthlyUsageCount(k.id, since)] as const)),
  );

  const primaryKey = activeKeys.find((k) => k.mode === "live") ?? activeKeys.find((k) => k.mode === "test");
  const quota = primaryKey ? { used, cap: entitlement.limits.apiRequests, mode: primaryKey.mode } : null;

  const keys: KeyRow[] = rows.map((k) => ({
    id: k.id,
    label: k.label,
    mode: k.mode,
    prefix: k.prefix,
    secret: canManage ? k.revealableSecret : null,
    lastUsedAt: k.lastUsedAt?.toISOString() ?? null,
    createdAt: k.createdAt.toISOString(),
    revoked: Boolean(k.revokedAt),
    monthlyUsed: k.revokedAt ? null : (usageByKey.get(k.id) ?? 0),
    monthlyCap: k.revokedAt ? null : keyLimit(k),
  }));

  return { baseUrl: appOrigin(), canManage, keys, usage, dailySeries, quota };
}
