import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import path from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import { billingCheckouts, organizations, walletEntries } from "@railor/database";
import { loadSettingsAlerts, loadTransactions } from "./activity";

const client = new PGlite();
const db = drizzle(client);
let workspaceId: string;

vi.mock("server-only", () => ({}));
vi.mock("@railor/database", async original => ({
  ...await original<typeof import("@railor/database")>(), getDb: async () => db,
}));
vi.mock("../../../lib/auth", () => ({
  requireSession: async () => ({ organization: { id: workspaceId }, user: { id: "example" }, role: "member" }),
}));
vi.mock("../../../lib/rate-alerts", () => ({ listSavedPairsWithAlerts: vi.fn() }));

beforeAll(async () => {
  await migrate(db, { migrationsFolder: path.resolve("../../packages/database/drizzle") });
  const [current, other] = await db.insert(organizations).values([
    { name: "Example", slug: "example" }, { name: "Other", slug: "other" },
  ]).returning();
  workspaceId = current!.id;
  const old = new Date(Date.now() - 45 * 86_400_000);
  await db.insert(walletEntries).values(Array.from({ length: 10 }, (_, i) => ({
    organizationId: i === 9 ? other!.id : workspaceId, kind: "usage" as const, amountCents: -10,
    label: "Entry " + i, idempotencyKey: "example-" + i, createdAt: old,
  })));
  const plan = { organizationId: workspaceId, purpose: "plan", provider: "dodo", plan: "plus", amountCents: 900, chargeCents: 600, status: "paid" } as const;
  await db.insert(billingCheckouts).values([
    plan, { ...plan, organizationId: other!.id }, { ...plan, purpose: "top_up", plan: null },
  ]);
}, 45000);

afterAll(async () => { await client.close(); });

describe("Settings activity", () => {
  it("rejects stale workspace links before reading activity", async () => {
    await expect(loadSettingsAlerts("other")).rejects.toThrow("Workspace changed");
    await expect(loadTransactions("other", "plans", "all", 0)).rejects.toThrow("Workspace changed");
    await expect(loadTransactions(workspaceId, "wallet", "all", -1)).rejects.toThrow("Invalid page");
  });

  it("paginates only this workspace in ledger order and respects date filters", async () => {
    const first = await loadTransactions(workspaceId, "wallet", "all", 0);
    expect(first.more).toBe(true);
    expect(first.entries).toHaveLength(8);
    expect(first.entries[0]?.label).toBe("Entry 8");
    expect(await loadTransactions(workspaceId, "wallet", "all", 1)).toMatchObject({ more: false, entries: [{ label: "Entry 0" }] });
    expect((await loadTransactions(workspaceId, "wallet", "30d", 0)).entries).toEqual([]);
  });

  it("shows the discounted plan amount and excludes top-ups and checkout metadata", async () => {
    const { entries } = await loadTransactions(workspaceId, "plans", "all", 0);
    expect(entries).toEqual([{ id: expect.any(String), createdAt: expect.any(String), amountCents: 600, label: "Personal plan", status: "paid" }]);
  });
});
