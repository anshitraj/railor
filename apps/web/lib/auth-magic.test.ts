import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import path from "node:path";

const state = vi.hoisted(() => ({ db: null as any, cookies: new Map<string, { value: string; options: Record<string, unknown> }>() }));
vi.mock("server-only", () => ({}));
vi.mock("next/headers", () => ({ cookies: async () => ({
  get: (key: string) => state.cookies.get(key),
  set: (key: string, value: string, options: Record<string, unknown>) => state.cookies.set(key, { value, options }),
}) }));
vi.mock("@railor/database", async original => ({
  ...await original<typeof import("@railor/database")>(),
  getDb: async () => state.db, ensureMigrated: async () => undefined,
}));
const database = await import("@railor/database");
const auth = await import("./auth");
const client = new PGlite();

beforeAll(async () => {
  vi.stubEnv("NODE_ENV", "production"); vi.stubEnv("APP_ORIGIN", "https://www.railor.xyz");
  state.db = drizzle(client, { schema: database.schema });
  await migrate(state.db, { migrationsFolder: path.resolve("../../packages/database/drizzle") });
}, 30000);
afterEach(() => state.cookies.clear());
afterAll(async () => { await client.close(); vi.unstubAllEnvs(); });

describe("magic-link sessions against an isolated database", () => {
  it("creates a first-time user and a secure session, then refuses reuse", async () => {
    const link = await auth.createMagicLink("first-login@test.invalid", "/app");
    expect(new URL(link.url).origin).toBe("https://www.railor.xyz");
    const result = await auth.consumeMagicLink(link.token);
    expect(result).toMatchObject({ user: { email: "first-login@test.invalid" }, returnTo: "/app" });
    expect(state.cookies.get("__Host-railor_session")).toMatchObject({ options: { httpOnly: true, secure: true, sameSite: "lax", path: "/" } });
    expect(await auth.consumeMagicLink(link.token)).toBeNull();
  });

  it("allows just one redemption across the code and link, retaining the destination", async () => {
    const login = await auth.createMagicLink("login@example.invalid", "/invite/abc");
    expect(login.code).toMatch(/^\d{6}$/);
    const wrong = login.code === "000000" ? "000001" : "000000";
    expect(await auth.consumeLoginCode(login.challenge, wrong)).toBeNull();
    expect(await auth.consumeLoginCode("0".repeat(32), login.code)).toBeNull();
    expect(state.cookies.has("__Host-railor_session")).toBe(false);
    expect(await auth.consumeLoginCode(login.challenge, login.code)).toMatchObject({
      user: { email: "login@example.invalid" }, returnTo: "/invite/abc",
    });
    expect(state.cookies.has("__Host-railor_session")).toBe(true);
    expect(await auth.consumeMagicLink(login.token)).toBeNull();
    expect(await auth.consumeLoginCode(login.challenge, login.code)).toBeNull();
    const second = await auth.createMagicLink("login@example.invalid");
    expect(await auth.consumeMagicLink(second.token)).toBeTruthy();
    expect(await auth.consumeLoginCode(second.challenge, second.code)).toBeNull();
  });

  it("rejects expired codes and handles a simultaneous link click", async () => {
    const login = await auth.createMagicLink("race@example.invalid");
    const results = await Promise.all([auth.consumeLoginCode(login.challenge, login.code), auth.consumeMagicLink(login.token)]);
    expect(results.filter(Boolean)).toHaveLength(1);
    const expired = await auth.createMagicLink("expired@example.invalid");
    vi.useFakeTimers({ toFake: ["Date"] });
    try {
      vi.setSystemTime(Date.now() + 21 * 60_000);
      expect(await auth.consumeLoginCode(expired.challenge, expired.code)).toBeNull();
    } finally {
      vi.useRealTimers();
    }
  });

  it("refuses expired links without issuing a session", async () => {
    await state.db.insert(database.magicLinks).values({ token: "expired-fixture", email: "expired@test.invalid", expiresAt: new Date(Date.now() - 1000), returnTo: "/app" });
    expect(await auth.consumeMagicLink("expired-fixture")).toBeNull();
    expect(state.cookies.has("__Host-railor_session")).toBe(false);
  });

  it("allows only one concurrent consumption and keeps external redirects out", async () => {
    const link = await auth.createMagicLink("concurrent@test.invalid", "https://other.invalid");
    const results = await Promise.all([auth.consumeMagicLink(link.token), auth.consumeMagicLink(link.token)]);
    expect(results.filter(Boolean)).toHaveLength(1);
    expect(results.find(Boolean)?.returnTo).toBe("/welcome");
  });
});
