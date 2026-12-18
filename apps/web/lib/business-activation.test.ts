import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import { eq } from "drizzle-orm";
import path from "node:path";

const state = vi.hoisted(() => ({
  db: null as any, dns: vi.fn(), session: vi.fn(), setActive: vi.fn(), mail: vi.fn(),
}));
vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("next/headers", () => ({ headers: async () => new Headers({ "x-railor-admin-host": "1" }) }));
vi.mock("next/navigation", () => ({ redirect: (url: string) => { throw new Error(url); } }));
vi.mock("./auth", () => ({ getSession: state.session, requireSession: state.session, setActiveOrganization: state.setActive, hashApiKey: vi.fn() }));
vi.mock("./demo", () => ({ DEMO_EMAIL: "demo@example.invalid" }));
vi.mock("./rate-limit", () => ({ consumeLimit: async () => true }));
vi.mock("./mail", () => ({ sendMail: state.mail }));
vi.mock("node:dns", () => ({ promises: { resolveTxt: state.dns } }));
vi.mock("@railor/database", async original => ({
  ...await original<typeof import("@railor/database")>(), getDb: async () => state.db, ensureMigrated: async () => undefined,
}));

const tables = await import("@railor/database");
const { POST } = await import("../app/api/business/apply/route");
const { switchWorkspace, openPersonalWorkspace } = await import("../app/app/settings/actions");
const { inviteToBusiness, revokeBusinessInvite } = await import("../app/admin/invites/actions");
const { issueFeatureInvite } = await import("./feature-invites");
const client = new PGlite();
const db = drizzle(client, { schema: tables.schema });
const workEmail = "owner@synthetic-corp.dev";
const companyDomain = "synthetic-corp.dev";
const admin = { id: "", email: "operator@example.invalid", isAdmin: true };
const user = { id: "", email: "owner@example.invalid", isAdmin: false };
let personal: typeof tables.organizations.$inferSelect;
const login = () => state.session.mockResolvedValue({ user, role: "owner", organization: personal });
const apply = (inviteCode: string, fields = {}) => POST(new Request("https://local.invalid/api/business/apply", {
  method: "POST", headers: { "content-type": "application/json" },
  body: JSON.stringify({ inviteCode, workEmail, companyDomain, teamSize: "1-5", ...fields }),
}));
const form = () => {
  const data = new FormData();
  data.set("email", workEmail);
  data.set("company", "Test Company");
  return data;
};
beforeAll(async () => {
  state.db = db;
  const migrationsFolder = path.resolve("../../packages/database/drizzle");
  await migrate(db, { migrationsFolder });
  await migrate(db, { migrationsFolder });
  for (const account of [admin, user]) {
    const [row] = await db.insert(tables.users).values({ email: account.email, isAdmin: account.isAdmin }).returning();
    account.id = row!.id;
  }
  const [workspace] = await db.insert(tables.organizations).values({
    name: "Personal", slug: "synthetic-personal", building: "freelancer", businessStatus: "none",
  }).returning();
  personal = workspace!;
  await db.insert(tables.organizationMembers).values({ organizationId: personal.id, userId: user.id, role: "owner" });
  login();
}, 120_000);
afterAll(async () => { await client.close(); });

describe("Business onboarding and switching", () => {
  it("rejects missing or unrelated invites and cannot issue invitations as a normal user", async () => {
    await expect(inviteToBusiness(form())).rejects.toThrow("Forbidden");
    expect((await apply("")).status).toBe(400);
    const other = await issueFeatureInvite("sunday", admin, workEmail, "Test Company");
    expect((await apply(other!)).status).toBe(400);
    expect(state.dns).not.toHaveBeenCalled();
  });

  it("fails closed on a mail failure, revoked invitation, or expiration", async () => {
    state.session.mockResolvedValue({ user: admin });
    state.mail.mockResolvedValueOnce({ sent: false });
    await expect(inviteToBusiness(form())).rejects.toThrow("error=mail");
    const find = async () => (await db.select().from(tables.featureInvites).where(eq(tables.featureInvites.feature, "business")))[0]!;
    expect((await find()).codeHash).toBeNull();
    const expired = await issueFeatureInvite("business", admin, workEmail, "Test Company");
    await db.update(tables.featureInvites).set({ codeExpiresAt: new Date(0) }).where(eq(tables.featureInvites.feature, "business"));
    login();
    expect((await apply(expired!)).status).toBe(400);
    const code = await issueFeatureInvite("business", admin, workEmail, "Test Company");
    state.session.mockResolvedValue({ user: admin });
    const revoke = new FormData();
    revoke.set("id", (await find()).id);
    await revokeBusinessInvite(revoke);
    login();
    expect((await apply(code!)).status).toBe(400);
    expect(state.setActive).not.toHaveBeenCalled();
  });

  it("requires exact DNS proof, creates one separate company and switches only among memberships", async () => {
    state.session.mockResolvedValue({ user: admin });
    state.mail.mockResolvedValueOnce({ sent: true });
    await expect(inviteToBusiness(form())).rejects.toThrow("notice=sent");
    const code = state.mail.mock.calls.at(-1)![0].text.split("\n").find((line: string) => /^[A-F0-9-]{24}$/.test(line));
    expect(Boolean(code)).toBe(true);
    login();
    expect((await apply(code, { workEmail: "other@" + companyDomain })).status).toBe(400);
    expect((await apply(code, { companyDomain: "sub." + companyDomain })).status).toBe(400);
    state.dns.mockRejectedValueOnce(new Error("DNS unavailable"));
    const challenge = await apply(code);
    expect(challenge.status).toBe(202);
    const data = await challenge.json();
    expect(data.host).toBe("_railor." + companyDomain);
    state.dns.mockResolvedValueOnce([[data.value + "wrong"]]);
    expect((await apply(code)).status).toBe(202);
    expect(await db.select().from(tables.organizations)).toHaveLength(1);
    expect(state.setActive).not.toHaveBeenCalled();
    state.dns.mockResolvedValue([[data.value.slice(0, 10), data.value.slice(10)]]);
    state.session.mockResolvedValue({ user: admin, organization: personal });
    expect((await apply(code)).status).toBe(202);
    login();
    const result = await apply(code, { returnTo: "https://outside.invalid" });
    expect(result.status).toBe(201);
    expect((await result.json()).destination).toBe("/app/prices");
    const id = state.setActive.mock.calls[0]![0];
    const [business] = await db.select().from(tables.organizations).where(eq(tables.organizations.id, id));
    expect(business).toMatchObject({ businessStatus: "approved", companyDomain, building: "payments" });
    expect((await apply(code)).status).toBe(400);
    expect(await db.select().from(tables.organizations)).toHaveLength(2);
    expect((await db.select().from(tables.organizations).where(eq(tables.organizations.id, personal.id)))[0]).toEqual(personal);
    expect((await switchWorkspace(admin.id)).ok).toBe(false);
    expect(await switchWorkspace(id)).toEqual({ ok: true, data: "/app/business" });
    state.session.mockResolvedValue({ user, role: "owner", organization: business });
    expect(await openPersonalWorkspace()).toEqual({ ok: true, data: "/app/prices?direction=receive" });
    expect(state.setActive).toHaveBeenLastCalledWith(personal.id);
    expect(await db.select().from(tables.organizations)).toHaveLength(2);
    const second = "another@" + companyDomain;
    const duplicate = await issueFeatureInvite("business", admin, second, "Test Company");
    expect((await apply(duplicate!, { workEmail: second })).status).toBe(400);
  });
});
