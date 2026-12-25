import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import path from "node:path";

const state = vi.hoisted(() => ({ db: null as any, admin: false, signedIn: false, sessionError: false }));
vi.mock("server-only", () => ({}));
vi.mock("@railor/database", async (original) => ({ ...await original<typeof import("@railor/database")>(), getDb: async () => state.db }));
vi.mock("./auth", () => ({ getSession: async () => {
  if (state.sessionError) throw new Error("session unavailable");
  return state.signedIn ? { user: { isAdmin: state.admin } } : null;
} }));
vi.mock("./rate-limit", () => ({ consumeLimit: async () => true, requestIdentity: (request: Request) => request.headers.get("x-forwarded-for") ?? "anonymous" }));

const database = await import("@railor/database");
const visits = await import("./visits");
const comparisons = await import("./comparison-report");
const route = await import("../app/api/visit/route");
const client = new PGlite();

const PHONE = "Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/141.0 Mobile Safari/537.36";
const post = (body: unknown, headers: Record<string, string> = {}) => route.POST(new Request("https://www.railor.xyz/api/visit", {
  method: "POST", headers: { "user-agent": PHONE, "x-forwarded-for": "203.0.113.7", "content-type": "application/json", ...headers }, body: JSON.stringify(body),
}));
const stored = () => state.db.select().from(database.siteVisits);

beforeAll(async () => {
  state.db = drizzle(client);
  await migrate(state.db, { migrationsFolder: path.resolve(__dirname, "../../../packages/database/drizzle") });
}, 120_000);
afterAll(async () => { await client.close(); });
beforeEach(async () => {
  state.admin = false;
  state.sessionError = false;
  state.signedIn = false;
  await state.db.delete(database.siteVisits);
  await state.db.delete(database.comparisonChecks);
});

describe("what is stored", () => {
  it("drops queries and secret links, and refuses private areas", () => {
    expect(visits.countedPath("/prices?amount=500#x")).toBe("/prices");
    expect(visits.countedPath("/invite/abc123def")).toBe("/invite/:id");
    expect(visits.countedPath("/compare/Xy7")).toBe("/compare/:id");
    expect(visits.countedPath("/app/decisions/2b1f0c9a-1111-2222-3333-444455556666")).toBe("/app/decisions/:id");
    expect(visits.countedPath("/guides/best-money-transfer-services")).toBe("/guides/best-money-transfer-services");
    expect(visits.countedPath("/")).toBe("/");
    for (const bad of ["/admin/visitors", "/api/visit", "//evil.example", "prices", 7, null]) expect(visits.countedPath(bad)).toBeNull();
  });

  it("keeps only the host of another site", () => {
    expect(visits.referrerHost("https://t.co/AbC?x=1")).toBe("t.co");
    expect(visits.referrerHost("https://www.google.com/")).toBe("google.com");
    expect(visits.referrerHost("https://www.railor.xyz/prices")).toBeNull();
    expect(visits.referrerHost("nonsense")).toBeNull();
    expect(visits.referrerHost("https://railor-mcp/")).toBeNull();
    expect(visits.referrerHost("https://railor-api/")).toBeNull();
  });

  it("counts browsers, not scripts", () => {
    expect(visits.isPersonAgent(PHONE)).toBe(true);
    expect(visits.isPersonAgent("curl/8.4.0")).toBe(false);
    expect(visits.isPersonAgent("Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)")).toBe(false);
  });

  it("gives one person one code a day and a different one the next", () => {
    const noon = new Date("2026-12-11T06:30:00Z");
    expect(visits.visitorCode("203.0.113.7", PHONE, noon)).toBe(visits.visitorCode("203.0.113.7", PHONE, new Date("2026-12-11T18:00:00Z")));
    // 18:31 UTC is already the next day in India.
    expect(visits.visitorCode("203.0.113.7", PHONE, noon)).not.toBe(visits.visitorCode("203.0.113.7", PHONE, new Date("2026-12-11T18:31:00Z")));
    expect(visits.istDayStart(noon).toISOString()).toBe("2026-12-10T18:30:00.000Z");
  });
});

describe("POST /api/visit", () => {
  it("stores a view without the address or browser string", async () => {
    const response = await post({ path: "/prices?amount=1", referrer: "https://t.co/xyz" });
    expect(response.status).toBe(204);
    const [row] = await stored();
    expect(row).toMatchObject({ path: "/prices", referrer: "t.co", device: "phone", signedIn: false });
    expect(JSON.stringify(row)).not.toContain("203.0.113.7");
    expect(JSON.stringify(row)).not.toContain("Mozilla");
  });

  it("tells provider links from an AI assistant or the API apart, and only those", async () => {
    const claude = "https://claude.ai/";
    await post({ path: "/go/wise", referrer: claude, via: "mcp" });
    await post({ path: "/go/wise", referrer: claude, via: "https://evil.example" });
    await post({ path: "/go/wise", referrer: claude, via: "constructor" });
    await post({ path: "/prices", referrer: claude, via: "mcp" });
    await post({ path: "/go/xe", via: "api" });
    expect((await stored()).map((row: { path: string; referrer: string | null }) => [row.path, row.referrer])).toEqual([
      ["/go/wise", "railor-mcp"], ["/go/wise", "claude.ai"], ["/go/wise", "claude.ai"], ["/prices", "claude.ai"], ["/go/xe", "railor-api"],
    ]);
  });

  it("counts provider clicks from people who are not signed in", async () => {
    const start = new Date(Date.now() - 60_000);
    await post({ path: "/go/wise", via: "mcp" });
    await post({ path: "/go/Wise" });
    await post({ path: "/go/xe?amount=1234&to=GBP", via: "api" });
    await post({ path: "/go/wise/extra", via: "mcp" });
    await post({ path: "/go/not-a-known-provider", via: "api" });
    await post({ path: "/go/wise", via: "mcp" }, { dnt: "1" });
    await post({ path: "/go/wise", via: "api" }, { "sec-gpc": "1" });
    await post({ path: "/guides/wise" });
    state.signedIn = true;
    await post({ path: "/go/wise", via: "mcp" });
    await visits.recordVisit({ ip: "1.1.1.1", userAgent: PHONE, path: "/go/xe", referrer: null, signedIn: false, at: new Date(start.getTime() - 1000) });
    const clicks = await visits.loadProviderClicks(start);
    expect(clicks.sort((a, b) => a.slug.localeCompare(b.slug))).toEqual([
      { slug: "wise", signedOut: 2, assistants: 2, api: 0 }, { slug: "xe", signedOut: 1, assistants: 0, api: 1 },
    ]);
  });

  it("does not count a failed session lookup as a guest provider click", async () => {
    state.sessionError = true;
    expect((await post({ path: "/go/wise", via: "mcp" })).status).toBe(204);
    expect(await stored()).toHaveLength(0);
  });

  it("leaves out bots, Do Not Track, the operator and junk", async () => {
    await post({ path: "/" }, { "user-agent": "python-requests/2.31" });
    await post({ path: "/" }, { dnt: "1" });
    await post({ path: "/" }, { "sec-gpc": "1" });
    await post({ path: "/admin" });
    state.signedIn = true; state.admin = true;
    await post({ path: "/" });
    expect(await stored()).toHaveLength(0);
  });
});

describe("comparison analytics", () => {
  const check = () => ({ id: crypto.randomUUID(), from: "USD", to: "INR" });
  it("joins a preview, result and first click even if beacons arrive out of order", async () => {
    const first = check();
    const event = (fields: object) => post({ comparison: { ...first, ...fields } });
    await event({ stage: "full", outcome: "multiple" });
    await event({ stage: "quick", outcome: "one" });
    await event({ stage: "start", outcome: "pending" });
    await event({ stage: "open", outcome: "multiple", provider: "wise" });
    await event({ stage: "open", outcome: "multiple", provider: "other" });
    await post({ comparison: { ...check(), stage: "full", outcome: "none" } });
    state.signedIn = true;
    await post({ comparison: { ...check(), from: "EUR", stage: "full", outcome: "failed" } });
    await post({ comparison: { ...check(), stage: "quick", outcome: "one" } });
    await post({ comparison: { ...check(), stage: "start", outcome: "pending" } });
    const report = await comparisons.loadComparisonReport();
    expect(report.all).toMatchObject({ starts: 5, visitors: 1, complete: 2, multiple: 1, empty: 1, failed: 1, opens: 1, usefulOpens: 1 });
    expect(report.providers).toEqual([{ provider: "wise", opens: 1 }]);
    expect(report.routes[0]).toMatchObject({ pair: "USD → INR", starts: 4, multiple: 1 });
    expect(report.audiences.find(row => row.signedIn)?.starts).toBe(3);
    expect(await stored()).toHaveLength(0);
    await visits.pruneVisits(new Date(Date.now() + 181 * 86_400_000));
    expect(await state.db.select().from(database.comparisonChecks)).toHaveLength(0);
  });

  it("rejects sensitive extra fields, malformed providers, bots, admin traffic and opt-outs", async () => {
    const comparison = { ...check(), stage: "open", outcome: "one", provider: "wise" };
    await post({ comparison: { ...comparison, amount: 1234 } });
    await post({ comparison: { ...comparison, provider: "hello@example.com" } });
    await post({ comparison }, { "user-agent": "curl/8" });
    await post({ comparison }, { "sec-gpc": "1" });
    await post({ comparison }, { dnt: "1" });
    state.admin = state.signedIn = true;
    await post({ comparison });
    expect(await state.db.select().from(database.comparisonChecks)).toHaveLength(0);
  });
});

describe("the admin report", () => {
  it("counts people per Indian day, with sources, pages and new accounts", async () => {
    const now = new Date("2026-12-11T12:00:00Z");
    const visit = (ip: string, page: string, at: Date, referrer: string | null = null) => visits.recordVisit({ ip, userAgent: PHONE, path: page, referrer, signedIn: false, at });
    await visit("1.1.1.1", "/", new Date("2026-12-11T11:58:00Z"), "t.co");
    await visit("1.1.1.1", "/prices", new Date("2026-12-11T11:59:00Z"));
    await visit("2.2.2.2", "/", new Date("2026-12-11T05:00:00Z"), "t.co");
    await visit("3.3.3.3", "/", new Date("2026-12-10T05:00:00Z"));
    await visit("4.4.4.4", "/", new Date("2026-01-01T05:00:00Z"));
    await state.db.insert(database.users).values({ email: "new-visitor@example.com", createdAt: new Date("2026-12-11T07:00:00Z") });

    const report = await visits.loadVisitorReport(now);
    expect(report.now).toBe(1);
    expect(report.days).toHaveLength(30);
    expect(report.days[0]).toEqual({ day: "2026-12-11", visitors: 2, views: 3, signups: 1 });
    expect(report.days[1]).toMatchObject({ day: "2026-12-10", visitors: 1, views: 1 });
    // 12:00 UTC is 5:30 pm in India.
    expect(report.hours).toHaveLength(168);
    expect(report.hours.at(-1)).toEqual({ hour: "2026-12-11T17", visitors: 1, views: 2 });
    expect(report.hours.find((h) => h.hour === "2026-12-11T10")).toMatchObject({ visitors: 1, views: 1 });
    expect(report.hours.reduce((sum, h) => sum + h.views, 0)).toBe(4);
    expect(report.sources).toEqual([{ label: "t.co", visitors: 2 }]);
    expect(report.pages[0]).toEqual({ label: "/", visitors: 3 });
    expect(report.devices).toEqual([{ label: "phone", visitors: 3 }]);
    expect(await visits.pruneVisits(now)).toBe(1);
  });
});
