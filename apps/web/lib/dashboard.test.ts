import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import type { PriceRow } from "@railor/core";
import { changePct, dailySeries, dayRange, extraFound, greeting, median, summaryLine, topShares } from "./dashboard-metrics";

const state = vi.hoisted(() => ({ db: null as any }));
vi.mock("server-only", () => ({}));
vi.mock("@railor/database", async (original) => ({ ...await original<typeof import("@railor/database")>(), getDb: async () => state.db }));

const database = await import("@railor/database");
const activity = await import("./activity");
const dashboard = await import("./dashboard");
const { dashboardUpdates, rotateUpdates, ROTATION_MS, activeNewsDraft, awaitingChangeReview, changeStatus } = await import("./provider-updates");
const client = new PGlite();
const DAY = 86_400_000;
const NOW = new Date("2026-11-26T12:00:00Z");

const row = (slug: string, recipientAmount: number | null, extra: Partial<PriceRow> = {}) =>
  ({ providerSlug: slug, providerName: slug.toUpperCase(), basis: "published", recipientAmount, notes: [], ...extra }) as unknown as PriceRow;
const result = (rows: PriceRow[], amount = 1000) => ({ input: { sourceCurrency: "USD", destinationCurrency: "INR", amount }, rows }) as any;

async function workspace() {
  const [org] = await state.db.insert(database.organizations).values({ name: "Dash", slug: `dash-${randomUUID().slice(0, 8)}` }).returning();
  const [user] = await state.db.insert(database.users).values({ email: `${randomUUID().slice(0, 8)}@test.invalid` }).returning();
  return { org: org.id as string, user: user.id as string };
}

beforeAll(async () => {
  state.db = drizzle(client, { schema: database.schema });
  await migrate(state.db, { migrationsFolder: path.resolve("../../packages/database/drizzle") });
}, 30000);
afterAll(async () => { await client.close(); });

describe("dashboard arithmetic", () => {
  it("counts each series per day over a fixed window and drops anything outside it", () => {
    const days = dayRange(3, NOW);
    expect(days).toEqual(["2026-11-24", "2026-11-25", "2026-11-26"]);
    const series = dailySeries({ checks: [NOW, NOW, new Date(NOW.getTime() - DAY)], visits: [new Date(NOW.getTime() - 9 * DAY)], payments: [NOW] }, 3, NOW);
    expect(series.map((point) => [point.checks, point.visits, point.payments])).toEqual([[0, 0, 0], [1, 0, 0], [2, 0, 1]]);
  });

  it("keeps the biggest groups and folds the rest into Other", () => {
    const items = ["a", "a", "a", "b", "b", "c", "d", "e", "f"].map((key) => ({ key, label: key.toUpperCase() }));
    expect(topShares(items, 3)).toEqual([
      { key: "a", label: "A", count: 3 }, { key: "b", label: "B", count: 2 }, { key: "c", label: "C", count: 1 }, { key: "other", label: "Other", count: 3 },
    ]);
    expect(topShares(items.slice(0, 7), 3).map((share) => share.key)).toEqual(["a", "b", "c", "d"]);
  });

  it("measures change only when there is a previous period, and finds the extra over the middle option", () => {
    expect(changePct(15, 10)).toBe(50);
    expect(changePct(3, 0)).toBeNull();
    expect(median([3, 1, 2])).toBe(2);
    expect(median([4, 1, 2, 3])).toBe(2.5);
    const found = extraFound([
      { from: "USD", to: "INR", amount: 1000, best: 92_100, median: 91_600, options: 5 },
      { from: "USD", to: "INR", amount: 500, best: 46_050, median: 45_800, options: 4 },
      { from: "USD", to: "EUR", amount: 100, best: 92, median: 91, options: 3 },
      { from: "USD", to: "INR", amount: 100, best: 9_200, median: 9_200, options: 1 },
    ]);
    expect(found).toEqual({ currency: "INR", amount: 750, checks: 2 });
    expect(extraFound([])).toBeNull();
  });

  it("greets by the workspace's clock and summarises only what the page shows", () => {
    expect(greeting(new Date("2026-11-26T03:00:00Z"), "Asia/Kolkata")).toBe("Good morning");
    expect(greeting(new Date("2026-11-26T14:00:00Z"), "Asia/Kolkata")).toBe("Good evening");
    expect(summaryLine({ needs: 2, checks: 14, topRoute: "USD → INR", payments: 1 })).toBe("2 things need you · 14 price checks in the last 7 days, mostly USD → INR · 1 payment in the last 7 days.");
    expect(summaryLine({ needs: 0, checks: 0, topRoute: null, payments: 0 })).toBe("Compare a transfer to start your activity history.");
  });
});

describe("recording activity", () => {
  it("keeps only the figures a dashboard needs from a comparison", () => {
    const data = activity.priceCheckData(result([row("wise", 92_000), row("dashx", 92_100), row("bank", 90_000), row("nope", null), row("blocked", 99_999, { profileAssessment: { status: "not_supported" } } as Partial<PriceRow>)]));
    expect(data).toEqual({ from: "USD", to: "INR", amount: 1000, best: 92_100, bestProvider: "DASHX", median: 92_000, options: 3 });
  });

  it("records a check once while someone is still typing the same amount", async () => {
    const { org, user } = await workspace();
    expect(await activity.recordPriceCheck(org, user, result([row("wise", 92_000)]), NOW)).toBe(true);
    expect(await activity.recordPriceCheck(org, user, result([row("wise", 92_000)]), new Date(NOW.getTime() + 60_000))).toBe(false);
    expect(await activity.recordPriceCheck(org, user, result([row("wise", 46_000)], 500), new Date(NOW.getTime() + 60_000))).toBe(true);
  });

  it("builds the dashboard from what the workspace recorded, and nothing from other workspaces", async () => {
    const { org, user } = await workspace();
    const other = await workspace();
    const events = database.productEvents;
    const check = (to: string, best: number, median: number, daysAgo: number) => ({
      organizationId: org, actorId: user, kind: "price_checked", targetId: `USD-${to}:1000`,
      data: { from: "USD", to, amount: 1000, best, bestProvider: "Wise", median, options: 3 }, createdAt: new Date(NOW.getTime() - daysAgo * DAY),
    });
    await state.db.insert(events).values([
      check("INR", 92_100, 91_900, 1), check("INR", 92_000, 91_800, 2), check("EUR", 920, 915, 3), check("INR", 91_000, 90_000, 10), check("INR", 90_500, 90_000, 20),
      { organizationId: org, actorId: user, kind: "provider_opened", targetId: "wise", data: { provider: "wise", name: "Wise", from: "USD", to: "INR" }, createdAt: new Date(NOW.getTime() - DAY) },
      { ...check("GBP", 1, 1, 1), organizationId: other.org },
    ]);
    const [recipient] = await state.db.insert(database.beneficiaries).values({ organizationId: org, label: "Synthetic recipient", holderType: "business", holderName: "Fixture only", country: "IN", currency: "INR", method: "in_bank", displayHint: "•••• 1234", encryptedDetails: "test-only-not-an-account", fingerprint: "fixture" }).returning();
    await state.db.insert(database.payments).values({
      organizationId: org, beneficiaryId: recipient.id, mode: "test", status: "awaiting_funds", intent: {}, amount: "2400", sourceCurrency: "USD", destinationCurrency: "INR",
      destinationCountry: "IN", selectedProvider: "wise", reference: "R1", idempotencyKey: randomUUID(), requestHash: "h", createdAt: new Date(NOW.getTime() - 2 * DAY),
    } as any);

    const data = await dashboard.loadDashboard(org, NOW);
    expect(data.days).toBe(7);
    expect(data.daily).toHaveLength(7);
    expect(data.checks).toEqual({ value: 3, previous: 1, change: 200 });
    expect(data.visits.value).toBe(1);
    expect(data.routes).toEqual([{ key: "USD-INR", label: "USD → INR", count: 2 }, { key: "USD-EUR", label: "USD → EUR", count: 1 }]);
    expect(data.topRoute).toEqual({ from: "USD", to: "INR" });
    expect(data.extra).toEqual({ currency: "INR", amount: 400, checks: 2 });
    expect(data.providers).toEqual([{ key: "wise", label: "Wise", count: 2 }]);
    expect(data.payments.value).toBe(1);
    expect(data.stuckPayments.map((payment) => payment.status)).toEqual(["awaiting_funds"]);
    expect(data.daily.reduce((sum, day) => sum + day.checks, 0)).toBe(3);
    expect(data.timeline[0]?.title).toMatch(/Compared 1,000 USD → INR|Went to Wise/);
    expect(data.timeline[0]?.providerSlug).toBe("wise");
    expect(data.timeline[0]?.providerName).toBe("Wise");
    expect(data.timeline.some((item) => item.title.includes("GBP"))).toBe(false);
  });

  it("maps provider display names to logo slugs for Activity timeline rows", () => {
    expect(dashboard.providerSlugFromName("Wise")).toBe("wise");
    expect(dashboard.providerSlugFromName("Skydo")).toBe("skydo");
    expect(dashboard.providerSlugFromName("DashX")).toBe("dashx");
    expect(dashboard.providerSlugFromName("Ria Money Transfer")).toBe("ria");
    expect(dashboard.providerSlugFromName("HDFC Bank")).toBe("hdfc-bank");
    expect(dashboard.providerSlugFromName(null)).toBeNull();
  });
});

describe("dashboard widget data", () => {
  it("uses the same seven calendar days as the chart, including at the cutoff", async () => {
    const { org, user } = await workspace();
    await state.db.insert(database.productEvents).values(["2026-11-19T23:59Z", "2026-11-20T00:00Z", "2026-11-26T01:00Z"].map(at => ({
      organizationId: org, actorId: user, kind: "price_checked", targetId: "test",
      data: { from: "USD", to: "EUR", amount: 10, options: 0 }, createdAt: new Date(at),
    })));
    const data = await dashboard.loadDashboard(org, NOW);
    expect(data.checks).toEqual({ value: 2, previous: 1, change: 100 });
    expect(data.daily.reduce((total, day) => total + day.checks, 0)).toEqual(data.checks.value);
  });

  it("rotates four unique providers on the six-hour boundary without inventing updates", () => {
    const items = Array.from({ length: 8 }, (_, i) => ({
      id: String(i), providerName: "Test", providerSlug: "test-" + i, summary: "Updated", detectedAt: NOW,
    }));
    const first = rotateUpdates(items, NOW);
    expect(first).toHaveLength(4);
    expect(rotateUpdates(items, new Date(+NOW + ROTATION_MS - 1))).toEqual(first);
    expect(rotateUpdates(items, new Date(+NOW + ROTATION_MS)).some(item => first.includes(item))).toBe(false);
    expect(rotateUpdates(items.slice(0, 2), NOW)).toEqual(items.slice(0, 2));
    const four = items.slice(0, 4);
    expect(rotateUpdates(four, NOW)).not.toEqual(rotateUpdates(four, new Date(+NOW + ROTATION_MS)));
    expect(new Set(rotateUpdates(items.slice(0, 5), NOW)).size).toBe(4);
  });

  it("leaves expired drafts in history without counting them as pending admin work", async () => {
    const alerts = database.providerAlerts;
    await state.db.insert(alerts).values([new Date(0), null, new Date("2099-01-01"), null].map((expiresAt, i) => ({
      providerSlug: "test", providerName: "Test", status: i === 3 ? "dismissed" : "draft", severity: "caution",
      kind: "other", label: "Test", title: "Example", regime: "test", detail: "Example",
      sourceLabel: "Test", sourceUrl: "https://example.test", fingerprint: "sample-" + i, expiresAt,
    })));
    const pending = await state.db.select().from(alerts).where(activeNewsDraft);
    expect(pending.map((row: { fingerprint: string }) => row.fingerprint).sort()).toEqual(["sample-1", "sample-2"]);
    expect(await state.db.select().from(alerts)).toHaveLength(4);
  });

  it("keeps old page notices out of admin review and excludes unverified proposals, rejected and demo updates", async () => {
    const events = database.changeEvents;
    const providers = await state.db.insert(database.providers).values(Array.from({ length: 7 }, (_, index) => ({
      slug: "fixture-" + index, name: "Provider " + index, category: "Test", description: "Fixture", isDemo: index === 6,
    }))).returning();
    const event = (index: number, status: string, field = "content_hash") => ({
      providerId: providers[index].id, summary: "Update " + index, confidence: "0.95", reviewStatus: status,
      kind: field === "content_hash" ? "documentation_changed" : "limit_changed", field, detectedAt: NOW,
    });
    await state.db.insert(events).values([
      event(0, "pending"), event(1, "auto_published"), event(2, "approved", "limit"),
      { ...event(2, "approved", "limit"), detectedAt: new Date(+NOW - DAY), summary: "Older" },
      event(3, "pending", "limit"), event(4, "rejected"), event(5, "approved", "limit"), event(6, "approved"),
    ]);
    const items = await dashboardUpdates(NOW);
    expect(items.map(item => item.providerSlug).sort()).toEqual(["fixture-0", "fixture-1", "fixture-2", "fixture-5"]);
    expect(items.map(item => item.summary)).not.toContain("Older");
    const queue = await state.db.select().from(events).where(awaitingChangeReview);
    expect(queue.map((item: { field: string }) => item.field)).toEqual(["limit"]);
    await state.db.insert(events).values([
      { ...event(3, "pending", "limit"), detectedAt: new Date(+NOW - DAY) },
      { ...event(3, "pending", "limit"), currentValue: "different" },
    ]);
    const distinct = await state.db.select().from(events).where(awaitingChangeReview);
    expect(distinct).toHaveLength(2);
    expect(distinct.every((row: { detectedAt: Date }) => +row.detectedAt === +NOW)).toBe(true);
    await state.db.insert(events).values({ ...event(3, "rejected", "limit"), detectedAt: new Date(+NOW + DAY) });
    const remaining = await state.db.select().from(events).where(awaitingChangeReview);
    expect(remaining).toHaveLength(1);
    expect(remaining[0]?.currentValue).toBe("different");
    expect(changeStatus({ kind: "documentation_changed", field: "content_hash", reviewStatus: "rejected" })).toBe("rejected");
    expect(changeStatus({ kind: "documentation_changed", field: "content_hash", reviewStatus: "pending" })).toBe("auto_published");
  });
});
