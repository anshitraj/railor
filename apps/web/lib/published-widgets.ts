import "server-only";
import { and, desc, eq, sql } from "drizzle-orm";
import { ensureMigrated, getDb, savedSearches } from "@railor/database";
import { z } from "zod";
import { apiTierFor } from "./plans";
import { getEntitlement } from "./entitlements";
import { widgetConfig, type PublishedWidget } from "./comparison-widget";

export const isWidget = sql`${savedSearches.query}->>'kind' = 'comparison_widget'`;
export async function listWidgets(org: string): Promise<PublishedWidget[]> {
  const rows = await (await getDb()).select({ id: savedSearches.id, query: savedSearches.query }).from(savedSearches)
    .where(and(isWidget, eq(savedSearches.organizationId, org))).orderBy(desc(savedSearches.createdAt));
  return rows.flatMap(row => {
    const result = widgetConfig.safeParse(row.query);
    return result.success ? [{ id: row.id, config: result.data }] : [];
  });
}

// No session or workspace data goes into an external frame. Recheck entitlement on every load.
export async function readWidget(id: string) {
  if (!z.string().uuid().safeParse(id).success) return null;
  await ensureMigrated();
  const [widget] = await (await getDb()).select({ org: savedSearches.organizationId, query: savedSearches.query })
    .from(savedSearches).where(and(isWidget, eq(savedSearches.id,id))).limit(1);
  if (!widget || apiTierFor((await getEntitlement(widget.org)).plan) === "free") return null;
  return widgetConfig.safeParse(widget.query).data ?? null;
}
