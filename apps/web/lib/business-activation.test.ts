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
const { getBusinessProgress } = await import("./business-activation");
const { createOrganizationForUser } = await import("./org");
const { POST: decide } = await import("../app/api/admin/business-requests/[id]/route");
const { acceptInvite } = await import("./invites");
const client = new PGlite();
const db = drizzle(client, { schema: tables.schema });
const workEmail = "owner@synthetic-corp.dev";
const companyDomain = "synthetic-corp.dev";
const admin = { id: "", email: "operator@example.invalid", isAdmin: true };
const user = { id: "", email: "owner@example.invalid", isAdmin: false };
let personal: typeof tables.organizations.$inferSelect;
const login = () => state.session.mockResolvedValue({ user, role: "owner", organization: personal });
const apply = (step: string, fields = {}) => POST(new Request("https://local.invalid/api/business/apply", {
  method: "POST", headers: { "content-type": "application/json" },
  body: JSON.stringify({ step, workEmail, ...fields }),
}));
async function requestCode() {
  state.mail.mockResolvedValue({ sent: true });
  const result = await apply("send");
  expect(await result.json()).toEqual({ status: "sent" });
  const mail = state.mail.mock.calls.at(-1)![0];
  expect(mail.to).toBe(workEmail);
  return mail.text.slice(0, 6) as string;
}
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
  it("requires an authenticated account and rejects non-work addresses and forged steps", async () => {
    state.session.mockResolvedValueOnce(null);
    expect((await apply("send")).status).toBe(401);
    expect((await apply("send", { workEmail: "person@gmail.com" })).status).toBe(400);
    expect((await apply("email", { inviteCode: "ignored" })).status).toBe(400);
    expect((await apply("domain")).status).toBe(410);
    expect((await apply("finish", { teamSize: "1-5" })).status).toBe(410);
    expect(state.dns).not.toHaveBeenCalled();
    expect(state.mail).not.toHaveBeenCalled();
  });

  it("fails closed on delivery errors, wrong addresses, expired codes, and repeated guesses", async () => {
    state.mail.mockResolvedValueOnce({ sent: false });
    expect((await apply("send")).status).toBe(503);
    expect(await db.select().from(tables.businessVerifications)).toHaveLength(0);
    const code = await requestCode();
    expect((await apply("email", { code, workEmail: "another@" + companyDomain })).status).toBe(410);
    const wrong = code === "000000" ? "123456" : "000000";
    for (let i = 1; i <= 5; i++) {
      expect((await apply("email", { code: wrong })).status).toBe(i === 5 ? 410 : 400);
    }
    expect((await apply("email", { code })).status).toBe(410);
    const expired = await requestCode();
    await db.update(tables.businessVerifications).set({ expiresAt: new Date(0) });
    expect((await apply("email", { code: expired })).status).toBe(410);
  });

  it("binds both proofs to one account, resumes DNS, and creates at most one company", async () => {
    const first = await requestCode();
    expect(await getBusinessProgress(user.id)).toEqual({ workEmail, resendIn: expect.any(Number) });
    const code = await requestCode();
    if (code !== first) expect((await apply("email", { code: first })).status).toBe(400);
    state.session.mockResolvedValueOnce({ user: admin, organization: personal });
    expect((await apply("email", { code })).status).toBe(410);
    const challenge = await apply("email", { code });
    const data = await challenge.json();
    expect(data.host).toBe("_railor." + companyDomain);
    expect(data.value).toMatch(/^railor-verification=[a-f0-9]{64}$/);
    expect((await apply("email", { code })).status).toBe(410);
    expect(await getBusinessProgress(user.id)).toMatchObject({ verified: false, host: data.host });
    expect((await apply("finish", { teamSize: "1-5" })).status).toBe(410);
    state.dns.mockResolvedValueOnce([[data.value + "wrong"]]);
    expect(await (await apply("domain")).json()).toEqual({ status: "waiting" });
    expect(await db.select().from(tables.organizations)).toHaveLength(1);
    expect(state.setActive).not.toHaveBeenCalled();
    state.dns.mockResolvedValue([[data.value.slice(0, 10), data.value.slice(10)]]);
    state.session.mockResolvedValueOnce({ user: admin, organization: personal });
    expect((await apply("domain")).status).toBe(410);
    expect(await (await apply("domain")).json()).toEqual({ status: "verified" });
    expect(await getBusinessProgress(user.id)).toMatchObject({ verified: true });
    expect((await apply("finish", { teamSize: "1-5", workEmail: "other@elsewhere.dev" })).status).toBe(410);
    const finish = () => apply("finish", { teamSize: "1-5", returnTo: "https://outside.invalid" });
    const results = await Promise.all([finish(), finish()]);
    expect(results.map(r => r.status).sort()).toEqual([201, 409]);
    expect((await results.find(r => r.status === 201)!.json()).destination).toBe("/app/prices");
    expect(await getBusinessProgress(user.id)).toBeNull();
    const id = state.setActive.mock.calls[0]![0];
    const [business] = await db.select().from(tables.organizations).where(eq(tables.organizations.id, id));
    expect(business).toMatchObject({ businessStatus: "approved", companyDomain, building: "payments" });
    expect((await apply("send", { workEmail: "second@another-company.dev" })).status).toBe(409);
    expect((await db.select().from(tables.organizations).where(eq(tables.organizations.id, personal.id)))[0]).toEqual(personal);
    expect((await switchWorkspace(admin.id)).ok).toBe(false);
    expect(await switchWorkspace(id)).toEqual({ ok: true, data: "/app/business" });
    state.session.mockResolvedValue({ user, role: "owner", organization: business });
    expect(await openPersonalWorkspace()).toEqual({ ok: true, data: "/app/prices?direction=receive" });
    expect(state.setActive).toHaveBeenLastCalledWith(personal.id);
    expect((await createOrganizationForUser(user.id, user.email)).id).toBe(personal.id);
    expect(await db.select().from(tables.organizations)).toHaveLength(2);
    state.session.mockResolvedValue({ user: admin, organization: personal });
    expect((await apply("email", { code: await requestCode() })).status).toBe(409);
    login();
  });

  it("keeps the first Personal workspace on parallel signups and blocks a second team", async () => {
    const accounts = await Promise.all([1, 2].map(() => createOrganizationForUser(admin.id, admin.email, "Personal")));
    expect(accounts[0]!.id).toBe(accounts[1]!.id);
    const [other] = await db.insert(tables.organizations).values({
      name: "Another", slug: "another", building: "payments", businessStatus: "approved",
    }).returning();
    await db.insert(tables.invites).values([user, admin].map(account => ({
      token: account.id, email: account.email, organizationId: other!.id, expiresAt: new Date(Date.now() + 60000),
    })));
    await expect(acceptInvite(user.id, user)).rejects.toThrow("already belong");
    await expect(acceptInvite(admin.id, admin)).resolves.toEqual({ organizationId: other!.id });
    const [pending] = await db.select().from(tables.invites).where(eq(tables.invites.token, user.id));
    expect(pending!.acceptedAt).toBeNull();
  });
  it("prevents approving a stale application into a second Business workspace", async () => {
    const [request] = await db.insert(tables.businessAccessRequests).values({
      organizationId: personal.id, userId: user.id, companyName: "Pending", workEmail: "test@pending-studio.dev",
      companyDomain: "pending-studio.dev", teamSize: "1-5",
    }).returning();
    state.session.mockResolvedValueOnce({ user: admin });
    const response = await decide(new Request("https://local.invalid/api/admin/business-requests", {
      method: "POST", body: JSON.stringify({ action: "approve" }),
    }), { params: Promise.resolve({ id: request!.id }) });
    expect(response.status).toBe(409);
    expect((await db.select().from(tables.organizations).where(eq(tables.organizations.id, personal.id)))[0]).toEqual(personal);
  });

  it("verifies an existing legacy company in place and preserves the Personal slot", async () => {
    const [owner] = await db.insert(tables.users).values({ email: "founder@legacy-studio.dev" }).returning();
    const [legacy] = await db.insert(tables.organizations).values({
      name: "Legacy Studio", slug: "legacy", building: "payments", businessStatus: null,
    }).returning();
    await db.insert(tables.organizationMembers).values({ userId: owner!.id, organizationId: legacy!.id, role: "owner" });
    state.session.mockResolvedValue({ user: owner, organization: legacy, role: "owner" });
    const address = owner!.email;
    expect((await apply("send", { workEmail: address })).status).toBe(200);
    const code = state.mail.mock.calls.at(-1)![0].text.slice(0, 6);
    const proof = await (await apply("email", { workEmail: address, code })).json();
    state.dns.mockResolvedValueOnce([[proof.value]]);
    expect(await (await apply("domain", { workEmail: address })).json()).toEqual({ status: "verified" });
    const result = await apply("finish", { workEmail: address, teamSize: "6-20", selectedPlan: "business" });
    expect((await result.json()).destination).toBe("/app/wallet?plan=business");
    expect(state.setActive).toHaveBeenLastCalledWith(legacy!.id);
    const accounts = await db.select().from(tables.organizationMembers).where(eq(tables.organizationMembers.userId, owner!.id));
    expect(accounts).toHaveLength(1);
    const first = await createOrganizationForUser(owner!.id, address, "Personal");
    expect(first.id).not.toBe(legacy!.id);
    expect((await createOrganizationForUser(owner!.id, address)).id).toBe(first.id);
    login();
  });
});
