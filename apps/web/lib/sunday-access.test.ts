import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("next/headers", () => ({ headers: async () => new Headers({ "x-railor-admin-host": "1" }) }));
vi.mock("next/navigation", () => ({ redirect: (path: string) => { throw new Error(path); } }));
const session = vi.fn();
const limit = vi.fn(async () => true);
const mail = vi.fn(async (_message: { to: string; text: string }) => ({ sent: true }));
vi.mock("./auth", () => ({ requireSession: session, hashApiKey: vi.fn() }));
vi.mock("./mail", () => ({ sendMail: mail }));
vi.mock("./rate-limit", () => ({ consumeLimit: limit }));

const directory = mkdtempSync(join(tmpdir(), "railor-sunday-"));
process.env.PGLITE_DATA_DIR = directory;
process.env.DATABASE_URL = "";
const { apiKeys, organizations, organizationMembers, users, ensureMigrated, featureInvites, getDb, getDbHandle } = await import("@railor/database");
const { eq } = await import("drizzle-orm");
const { getSundayAccess, issueSundayInvite, redeemSundayCode, hasSundayMember } = await import("./sunday-access");
const { spellCompany } = await import("./agent/engine");

const admin = { id: "", email: "admin@acme.test", isAdmin: true };
const recipient = { id: "", email: "member@acme.test", isAdmin: false };

beforeAll(async () => {
  await ensureMigrated();
  const db = await getDb();
  for (const account of [admin, recipient]) {
    const [row] = await db.insert(users).values({ email: account.email, isAdmin: account.isAdmin }).returning();
    if (!row) throw new Error("Missing account fixture");
    account.id = row.id;
  }
}, 120_000);

afterAll(async () => {
  await (await getDbHandle()).close();
  rmSync(directory, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
});

describe("Sunday invitations", () => {
  it("sends a redeemable link only on admin approval and supports revocation", async () => {
    const { inviteToSunday, revokeSundayInvite } = await import("../app/admin/invites/actions");
    const { unlockSunday } = await import("../app/app/sunday/actions");
    const { rememberSundayInvite, takeSundayInvite } = await import("./sunday-invite-link");
    const store = new Map<string, string>();
    vi.stubGlobal("sessionStorage", {
      setItem: (key: string, value: string) => store.set(key, value),
      getItem: (key: string) => store.get(key),
      removeItem: (key: string) => store.delete(key),
    });
    vi.stubEnv("APP_ORIGIN", "https://app.acme.test");
    try {
      const db = await getDb();
      const [user] = await db.insert(users).values({ email: "invited@acme.test" }).returning();
      if (!user) throw new Error("Missing invitee fixture");
      const form = new FormData();
      form.set("email", user.email);
      form.set("company", "Acme");
      session.mockResolvedValue({ user, organization: {} });
      await expect(inviteToSunday(form)).rejects.toThrow("Forbidden");
      expect(mail).not.toHaveBeenCalled();
      session.mockResolvedValue({ user: admin });
      mail.mockResolvedValueOnce({ sent: false });
      await expect(inviteToSunday(form)).rejects.toThrow("/invites?error=mail");
      expect((await getSundayAccess(user)).allowed).toBe(false);
      await expect(inviteToSunday(form)).rejects.toThrow("/invites?notice=sent");
      const message = mail.mock.calls.at(-1)![0];
      expect(message.to).toBe(user.email);
      const link = new URL(message.text.split("\n").find(line => line.startsWith("https://"))!);
      expect(link.origin + link.pathname + link.search).toBe("https://app.acme.test/sunday/invite");
      rememberSundayInvite(link.hash);
      const code = takeSundayInvite();
      expect(Boolean(code) && message.text.split("\n").includes(code)).toBe(true);
      expect(takeSundayInvite()).toBe("");
      expect((await getSundayAccess(user)).allowed).toBe(false);
      session.mockResolvedValue({ user, organization: {} });
      limit.mockResolvedValueOnce(false);
      expect((await unlockSunday(code)).error).toMatch(/Too many/);
      expect((await unlockSunday(code)).error).toBeNull();
      expect((await getSundayAccess(user)).allowed).toBe(true);
      const [invite] = await db.select().from(featureInvites).where(eq(featureInvites.email, user.email));
      if (!invite) throw new Error("Missing invitation");
      expect(invite.codeHash).toBeNull();
      form.set("id", invite.id);
      await expect(revokeSundayInvite(form)).rejects.toThrow("Forbidden");
      session.mockResolvedValue({ user: admin });
      await revokeSundayInvite(form);
      expect((await getSundayAccess(user)).allowed).toBe(false);
    } finally {
      vi.unstubAllEnvs();
      vi.unstubAllGlobals();
    }
  });

  it("does not grant implicit access or allow non-admin issuance", async () => {
    expect((await getSundayAccess(admin)).allowed).toBe(false);
    await expect(issueSundayInvite(recipient, recipient.email, "Acme")).rejects.toThrow("Forbidden");
    const db = await getDb();
    await db.insert(featureInvites).values({ feature: "sunday", email: admin.email, invitedBy: admin.id, companyName: "Acme" });
    expect((await getSundayAccess(admin)).allowed).toBe(false);
  });

  it("requires the intended account, rejects replaced, expired and reused codes, and checks the key owner", async () => {
    const db = await getDb();
    const [org] = await db.insert(organizations).values({ name: "Acme", slug: "acme" }).returning();
    if (!org) throw new Error("Missing workspace fixture");
    const organizationId = org.id;
    await db.insert(organizationMembers).values([admin, recipient].map(user => ({ userId: user.id, organizationId })));
    const [key] = await db.insert(apiKeys).values({ organizationId, createdBy: recipient.id,
      mode: "test", label: "Local test", prefix: "test", keyHash: "synthetic" }).returning();
    if (!key) throw new Error("Missing key fixture");
    const issue = () => issueSundayInvite(admin, recipient.email, "Acme");
    const first = await issue();
    expect((await getSundayAccess(recipient)).allowed).toBe(false);
    expect(await hasSundayMember(organizationId, { keyId: key.id })).toBe(false);
    expect(await redeemSundayCode(admin, first!)).toBe(false);
    expect(await redeemSundayCode(recipient, "invalid")).toBe(false);
    const second = await issue();
    expect(await redeemSundayCode(recipient, first!)).toBe(false);
    await db.update(featureInvites).set({ codeExpiresAt: new Date(0) }).where(eq(featureInvites.email, recipient.email));
    expect(await redeemSundayCode(recipient, second!)).toBe(false);
    const current = await issue();
    expect(await redeemSundayCode(recipient, current!.toLowerCase().replaceAll("-", " "))).toBe(true);
    expect(await redeemSundayCode(recipient, current!)).toBe(false);
    expect(await issue()).toBeNull();
    expect(await getSundayAccess({ ...recipient, email: recipient.email.toUpperCase() })).toEqual({ allowed: true, company: "Acme" });
    expect((await getSundayAccess({ ...recipient, id: admin.id })).allowed).toBe(false);
    expect((await getSundayAccess({ ...recipient, email: admin.email })).allowed).toBe(false);
    expect(await hasSundayMember(organizationId, { userId: admin.id })).toBe(false);
    expect(await hasSundayMember(organizationId, { userId: recipient.id })).toBe(true);
    expect(await hasSundayMember(organizationId, { keyId: key.id })).toBe(true);
    await db.update(featureInvites).set({ revokedAt: new Date() }).where(eq(featureInvites.email, recipient.email));
    expect((await getSundayAccess(recipient)).allowed).toBe(false);
    expect(await hasSundayMember(organizationId, { keyId: key.id })).toBe(false);
    expect(await hasSundayMember(organizationId, { userId: recipient.id })).toBe(false);
    const replacement = await issue();
    expect((await getSundayAccess(recipient)).allowed).toBe(false);
    await db.update(featureInvites).set({ revokedAt: new Date() }).where(eq(featureInvites.email, recipient.email));
    expect(await redeemSundayCode(recipient, replacement!)).toBe(false);
  });
});

describe("the user's company name", () => {
  const answer = (name: string) => ({ brief: { company: name } }) as unknown as Parameters<typeof spellCompany>[0];

  it("is spelled as the invite spells it", () => {
    expect(spellCompany(answer("skydo"), "Skydo").brief?.company).toBe("Skydo");
  });

  it("is left alone when the question was about another company", () => {
    expect(spellCompany(answer("Wise"), "Skydo").brief?.company).toBe("Wise");
  });
});
