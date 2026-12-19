import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
vi.mock("server-only", () => ({}));
vi.mock("./alerting", () => ({ backfillWatchlistAlerts: vi.fn(async () => 0) }));
const directory = mkdtempSync(join(tmpdir(), "railor-entitlements-"));
process.env.PGLITE_DATA_DIR = directory;
process.env.DATABASE_URL = "";
const { ensureMigrated, getDb, getDbHandle, organizations, organizationEntitlements } = await import("@railor/database");
const { eq } = await import("drizzle-orm");
const { reservePlanUse, countApiRequest, getEntitlement, getWorkspaceApiUsage } = await import("./entitlements");
const { API_TIERS, apiTierFor } = await import("./plans");
const { consumeLimit } = await import("./rate-limit");
const { createWatchlist, getOwnedWatchlist } = await import("./watchlists");
let org: string;
let other: string;
beforeAll(async () => {
  await ensureMigrated();
  const db = await getDb();
  const rows = await db.insert(organizations).values([{ name: "Test", slug: "quota-test" }, { name: "Other", slug: "other-test" }]).returning();
  org = rows[0]!.id; other = rows[1]!.id;
}, 30_000);
afterAll(async () => { await (await getDbHandle()).close(); rmSync(directory, { recursive: true, force: true }); });

describe("shared production limits", () => {
  it("allows only the configured burst under concurrent requests", async () => {
    const outcomes = await Promise.all(Array.from({ length: 10 }, () => consumeLimit("test", "same-client", 3, 3_600_000)));
    expect(outcomes.filter(Boolean)).toHaveLength(3);
  });
  it("counts every key toward the workspace's month, and holds a key's own cap under concurrency", async () => {
    const results = await Promise.all(Array.from({ length: 6 }, () => countApiRequest(org, "capped-key", 2)));
    expect(results.filter(Boolean)).toHaveLength(2);
    expect(await countApiRequest(org, "open-key", null)).toBe(true);
    expect(await countApiRequest(other, "other-key", null)).toBe(true);
    expect(await getWorkspaceApiUsage(org)).toMatchObject({ used: 3, tier: "free", limits: API_TIERS.free });
  });
  it("shares the calendar-month API quota across keys and enforces scan limits", async () => {
    const db = await getDb();
    const [workspace] = await db.insert(organizations).values({ name: "Solo", slug: "solo-quota" }).returning();
    const id = workspace!.id;
    expect(await countApiRequest(id, "solo-1", null, 1)).toBe(true);
    expect(await countApiRequest(id, "solo-2", null, 1)).toBe(false);
    expect(await reservePlanUse(id, "scans")).toBe(false);
    await db.insert(organizationEntitlements).values({ organizationId: id, plan: "freelancer", validUntil: new Date(Date.now() + 60_000) });
    expect(await reservePlanUse(id, "payroll")).toBe(false);
    const requests = await Promise.all(Array.from({ length: 12 }, () => reservePlanUse(id, "scans")));
    expect(requests.filter(Boolean)).toHaveLength(10);
  });
  it("enforces monitor quota, keeps creation idempotent, and isolates tenants", async () => {
    const first = await createWatchlist(org, null, { target_type: "country", target_id: "IN" });
    expect(first.row.channelEmail).toBe(false);
    expect((await createWatchlist(org, null, { target_type: "country", target_id: "IN" })).created).toBe(false);
    await expect(createWatchlist(org, null, { target_type: "country", target_id: "AE" })).rejects.toMatchObject({ code: "monitor_limit" });
    await expect(getOwnedWatchlist(other, first.row.id)).rejects.toMatchObject({ status: 404 });
  });
  it("applies manual activation and expiry immediately without deleting saved data", async () => {
    const db = await getDb();
    await db.insert(organizationEntitlements).values({ organizationId: org, plan: "founding", validUntil: new Date(Date.now() + 86_400_000) });
    expect(apiTierFor((await getEntitlement(org)).plan)).toBe("business"); // Founding keeps Business limits.
    const watch = await createWatchlist(org, null, { target_type: "country", target_id: "AE", channel_email: true });
    expect(watch.row.channelEmail).toBe(true);
    await db.update(organizationEntitlements).set({ validUntil: new Date(Date.now() - 1000) }).where(eq(organizationEntitlements.organizationId, org));
    expect((await getEntitlement(org)).plan).toBe("free");
    expect(apiTierFor((await getEntitlement(org)).plan)).toBe("free");
    expect((await getOwnedWatchlist(org, watch.row.id)).id).toBe(watch.row.id);
  });
});
