import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

const directory = mkdtempSync(join(tmpdir(), "railor-sunday-"));
process.env.PGLITE_DATA_DIR = directory;
process.env.DATABASE_URL = "";
const { ensureMigrated, featureInvites, getDb, getDbHandle } = await import("@railor/database");
const { eq } = await import("drizzle-orm");
const { getSundayAccess } = await import("./sunday-access");
const { spellCompany } = await import("./agent/engine");

const company = { name: "Acme Payments", building: "marketplace" };
const personal = { name: "Priya Sharma", building: "freelancer" };

beforeAll(async () => {
  await ensureMigrated();
  const db = await getDb();
  await db.insert(featureInvites).values({ feature: "sunday", email: "pm@skydo.test", companyName: "Skydo" });
}, 120_000);

afterAll(async () => {
  await (await getDbHandle()).close();
  rmSync(directory, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
});

describe("Sunday is invite only", () => {
  it("stays shut without an invite", async () => {
    expect(await getSundayAccess({ email: "someone@else.test", isAdmin: false }, company)).toEqual({ allowed: false, company: null });
  });

  it("opens for the invited email, whatever its casing, under the invite's company", async () => {
    expect(await getSundayAccess({ email: "PM@Skydo.test", isAdmin: false }, personal)).toEqual({ allowed: true, company: "Skydo" });
  });

  it("lets operators in, naming the workspace only when it is a company", async () => {
    expect(await getSundayAccess({ email: "ops@railor.test", isAdmin: true }, company)).toEqual({ allowed: true, company: "Acme Payments" });
    expect(await getSundayAccess({ email: "ops@railor.test", isAdmin: true }, personal)).toEqual({ allowed: true, company: null });
  });

  it("shuts again when the invite is revoked", async () => {
    const db = await getDb();
    await db.update(featureInvites).set({ revokedAt: new Date() }).where(eq(featureInvites.email, "pm@skydo.test"));
    expect((await getSundayAccess({ email: "pm@skydo.test", isAdmin: false }, company)).allowed).toBe(false);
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
