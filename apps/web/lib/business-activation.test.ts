import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import { eq } from "drizzle-orm";
import path from "node:path";

const state = vi.hoisted(() => ({
  db: null as any, dns: vi.fn(), search: vi.fn(), fallback: vi.fn(), session: vi.fn(), setActive: vi.fn(), mail: vi.fn(),
}));
vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("next/headers", () => ({ headers: async () => new Headers({ "x-railor-admin-host": "1" }) }));
vi.mock("next/navigation", () => ({ redirect: (url: string) => { throw new Error(url); } }));
vi.mock("./auth", () => ({ getSession: state.session, requireSession: state.session, setActiveOrganization: state.setActive, hashApiKey: vi.fn() }));
vi.mock("./demo", () => ({ DEMO_EMAIL: "demo@example.invalid" }));
vi.mock("./rate-limit", () => ({ consumeLimit: async () => true }));
vi.mock("./mail", () => ({ sendMail: state.mail }));
vi.mock("node:dns", () => ({ promises: { lookup: state.dns } }));
vi.mock("./agent/web", () => ({ exaSearch: state.search, firecrawlSearch: state.fallback }));
vi.mock("@railor/database", async original => ({
  ...await original<typeof import("@railor/database")>(), getDb: async () => state.db, ensureMigrated: async () => undefined,
}));

const tables = await import("@railor/database");
const { POST } = await import("../app/api/business/apply/route");
const { POST: switchWorkspace } = await import("../app/api/workspaces/switch/route");
const { POST: confirmName } = await import("../app/api/onboarding/name/route");
const post = (body: unknown) => new Request("https://local.invalid/", {
  method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body),
});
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
  state.dns.mockResolvedValue([{ address: "192.0.2.41" }]);
  state.search.mockImplementation(async (domain: string) => ({ ok: true, value: [{ url: "https://www." + domain + "/about" }] }));
  state.fallback.mockResolvedValue([]);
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
    expect((await apply("domain")).status).toBe(400);
    expect((await apply("domain", { domain: companyDomain })).status).toBe(410);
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

  it("checks only the exact email domain and keeps unlisted or unavailable sites unverified", async () => {
    const code = await requestCode();
    expect((await apply("email", { code })).status).toBe(200);
    for (const domain of ["other-corp.dev", "studio." + companyDomain, companyDomain + ".other.dev", companyDomain + "/login"]) {
      expect((await apply("domain", { domain })).status).toBe(400);
    }
    expect(state.dns).not.toHaveBeenCalled();
    const lookup = () => apply("domain", { domain: companyDomain });
    state.dns.mockRejectedValueOnce(new Error("missing")).mockResolvedValueOnce([{ address: "127.0.0.1" }]);
    expect((await lookup()).status).toBe(422);
    expect(state.search).not.toHaveBeenCalled();
    state.search.mockResolvedValueOnce({ ok: true, value: [
      { url: "malformed" }, { url: "https://" + companyDomain + ".other.dev" },
      { url: "https://other.dev/" + companyDomain }, { url: "https://blog." + companyDomain },
    ] });
    expect((await lookup()).status).toBe(422);
    expect(state.search).toHaveBeenCalledWith(companyDomain, expect.objectContaining({ includeDomains: [companyDomain] }));
    expect(JSON.stringify(state.search.mock.calls)).not.toContain(workEmail);
    state.search.mockResolvedValueOnce({ ok: false, reason: "unavailable" });
    expect((await lookup()).status).toBe(503);
    expect(await getBusinessProgress(user.id)).toMatchObject({ verified: false });
    expect((await apply("finish", { teamSize: "1-5" })).status).toBe(410);
  });

  it("never applies a delayed lookup to a different email verification", async () => {
    const code = await requestCode();
    await apply("email", { code });
    state.search.mockImplementationOnce(async () => {
      await requestCode();
      return { ok: true, value: [{ url: "https://" + companyDomain }] };
    });
    expect((await apply("domain", { domain: companyDomain })).status).toBe(410);
    expect(await getBusinessProgress(user.id)).toHaveProperty("resendIn");
  });

  it("binds the domain check to the verified account, resumes it, and creates at most one company", async () => {
    const first = await requestCode();
    expect(await getBusinessProgress(user.id)).toEqual({ workEmail, resendIn: expect.any(Number) });
    const code = await requestCode();
    if (code !== first) expect((await apply("email", { code: first })).status).toBe(400);
    state.session.mockResolvedValueOnce({ user: admin, organization: personal });
    expect((await apply("email", { code })).status).toBe(410);
    const challenge = await apply("email", { code });
    const data = await challenge.json();
    expect(data).toEqual({ status: "verify_domain", domain: companyDomain });
    expect((await apply("email", { code })).status).toBe(410);
    expect(await getBusinessProgress(user.id)).toEqual({ workEmail, verified: false, domain: companyDomain });
    expect((await apply("finish", { teamSize: "1-5" })).status).toBe(410);
    expect(await db.select().from(tables.organizations)).toHaveLength(1);
    expect(state.setActive).not.toHaveBeenCalled();
    state.session.mockResolvedValueOnce({ user: admin, organization: personal });
    expect((await apply("domain", { domain: companyDomain })).status).toBe(410);
    state.search.mockResolvedValueOnce({ ok: true, value: [] });
    state.fallback.mockResolvedValueOnce([{ url: "https://" + companyDomain + "/" }]);
    const checked = await apply("domain", { domain: "  " + companyDomain.toUpperCase() + " " });
    expect(await checked.json()).toEqual({ status: "verified", domain: companyDomain });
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
    expect((await switchWorkspace(post({ organizationId: admin.id }))).status).toBe(403);
    expect((await switchWorkspace(post({ organizationId: id, personal: true }))).status).toBe(400);
    expect(await (await switchWorkspace(post({ organizationId: id }))).json()).toEqual({ destination: "/app/business" });
    state.session.mockResolvedValue({ user, role: "owner", organization: business });
    expect(await (await switchWorkspace(post({ personal: true }))).json()).toEqual({ destination: "/app/prices?direction=receive" });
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
    expect(proof.domain).toBe("legacy-studio.dev");
    expect(await (await apply("domain", { workEmail: address, domain: proof.domain })).json())
      .toEqual({ status: "verified", domain: proof.domain });
    const result = await apply("finish", { workEmail: address, teamSize: "6-20", selectedPlan: "business" });
    expect((await result.json()).destination).toBe("/app/wallet?plan=business");
    expect(state.setActive).toHaveBeenLastCalledWith(legacy!.id);
    const accounts = await db.select().from(tables.organizationMembers).where(eq(tables.organizationMembers.userId, owner!.id));
    expect(accounts).toHaveLength(1);
    state.session.mockResolvedValue({ user: owner, role: "owner", organization: legacy });
    const switched = await Promise.all([1, 2].map(() => switchWorkspace(post({ personal: true }))));
    for (const response of switched) expect(await response.json()).toEqual({ destination: "/app/prices" });
    const first = await createOrganizationForUser(owner!.id, address, "Personal");
    expect(state.setActive).toHaveBeenLastCalledWith(first.id);
    expect(first.id).not.toBe(legacy!.id);
    expect((await createOrganizationForUser(owner!.id, address)).id).toBe(first.id);
    login();
  });
  it("rejects expired and malformed switches without changing the workspace", async () => {
    state.setActive.mockClear();
    state.session.mockResolvedValueOnce(null);
    expect((await switchWorkspace(post({ personal: true }))).status).toBe(401);
    expect((await switchWorkspace(post({ organizationId: "bogus" }))).status).toBe(400);
    expect((await switchWorkspace(new Request("https://local.invalid", { method: "POST", body: "{}" }))).status).toBe(415);
    expect(state.setActive).not.toHaveBeenCalled();
  });

  it.each([undefined, "Office 27"])("saves a confirmed profile once and respects custom workspace name %s", async custom => {
    const [account] = await db.insert(tables.users).values({
      email: "lin.patel" + (custom ? "82" : "57") + "@example.invalid",
    }).returning();
    const workspace = await createOrganizationForUser(account!.id, account!.email, custom);
    expect(workspace.name).toBe(custom ?? "Lin Patel");
    const session = { user: account, role: "owner", organization: workspace };
    state.session.mockResolvedValue(session);
    const request = (name: string) => confirmName(post({ workspaceId: workspace.id, name }));
    state.session.mockResolvedValueOnce({ ...session, role: "member" });
    expect((await request("New name")).status).toBe(403);
    expect((await confirmName(post({ workspaceId: personal.id, name: "New name" }))).status).toBe(403);
    for (const bad of ["   ", "123", "a".repeat(81)]) expect((await request(bad)).status).toBe(400);
    expect((await request("  Lin García  ")).status).toBe(200);
    expect((await request("Stale name")).status).toBe(409);
    const [profile] = await db.select().from(tables.users).where(eq(tables.users.id, account!.id));
    expect(profile?.name).toBe("Lin García");
    const [saved] = await db.select().from(tables.organizations).where(eq(tables.organizations.id, workspace.id));
    expect(saved).toMatchObject({ name: custom ?? "Lin García", onboardingStep: 1 });
    login();
  });
});
