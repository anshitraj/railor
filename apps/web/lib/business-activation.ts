import "server-only";
import { createHash, randomUUID } from "node:crypto";
import { and, eq, gt, isNotNull, isNull, sql } from "drizzle-orm";
import {
  auditLogs, businessAccessRequests, businessVerifications as checks, getDb,
  organizationMembers, organizations,
} from "@railor/database";
import { validateWorkEmail } from "./business-rules";
import { createWorkEmailOtp, verifyWorkEmailOtp } from "./business-otp";
import { checkPublicWebsite } from "./business-verification";
import { sendMail } from "./mail";
import { consumeLimit } from "./rate-limit";
import { listUserWorkspaces } from "./invites";
import { workspaceSlots } from "./workspace-profile";
import { lockWorkspaceSlots } from "./workspace-slots";

const hour = 3_600_000;
const codeLifetime = 600_000;
const resendDelay = 60_000;
const error = (message: string, http = 400) => ({ status: "error", error: message, http } as const);
const expired = error("Verification expired. Verify your work email again.", 410);
const taken = error("This company already has a workspace. Ask its owner to invite you.", 409);
const occupied = error("You already have a Business workspace. Open it from the workspace menu.", 409);
const digest = (value: string) => createHash("sha256").update(value).digest("hex");
const emailDomain = (row: { workEmail: string }) => row.workEmail.split("@")[1]!;

export async function getBusinessProgress(userId: string) {
  const db = await getDb();
  const [row] = await db.select().from(checks).where(and(eq(checks.userId, userId), gt(checks.expiresAt, new Date())));
  if (!row) return null;
  if (!row.emailVerifiedAt) {
    if (!row.codeHash || row.attempts >= 5) return null;
    const resendIn = Math.max(0, Math.ceil((row.expiresAt.getTime() - codeLifetime + resendDelay - Date.now()) / 1000));
    return { workEmail: row.workEmail, resendIn };
  }
  return { workEmail: row.workEmail, domain: emailDomain(row), verified: Boolean(row.domainVerifiedAt) };
}

export async function sendWorkCode(userId: string, address: string) {
  const identity = validateWorkEmail(address);
  if (!identity.ok) return error(identity.reason);
  const { business } = workspaceSlots(await listUserWorkspaces(userId));
  if (business && (business.businessStatus !== null || business.role !== "owner")) return occupied;
  const { email } = identity;
  if (!await consumeLimit("business-email-minute", userId + ":" + email, 1, resendDelay)
    || !await consumeLimit("business-email-user", userId, 6, hour)
    || !await consumeLimit("business-email-address", email, 6, hour)) {
    return error("Too many codes requested. Wait before trying again.", 429);
  }
  const { code, codeHash } = await createWorkEmailOtp(userId, email);
  const db = await getDb();
  const challenge = randomUUID();
  const fields = { challenge, workEmail: email, codeHash, expiresAt: new Date(Date.now() + codeLifetime),
    attempts: 0, emailVerifiedAt: null, domainVerifiedAt: null };
  await db.insert(checks).values({ userId, ...fields })
    .onConflictDoUpdate({ target: checks.userId, set: fields });
  const mail = await sendMail({
    to: email,
    subject: "Verify your Railor work email",
    text: [code, "Enter this code in Railor to verify your work email. It expires in 10 minutes.",
      "If you didn’t request this code, ignore this email. Never share the code."].join("\n\n"),
  });
  if (!mail.sent) {
    await db.delete(checks).where(and(eq(checks.userId, userId), eq(checks.challenge, challenge)));
    return error("We couldn’t send the email. Try again in a minute.", 503);
  }
  return { status: "sent" } as const;
}

export async function confirmWorkCode(userId: string, email: string, code: string) {
  const db = await getDb();
  return db.transaction(async tx => {
    const [row] = await tx.select().from(checks).where(and(eq(checks.userId, userId),
      eq(checks.workEmail, email), gt(checks.expiresAt, new Date()))).for("update");
    if (!row?.codeHash || row.emailVerifiedAt || row.attempts >= 5) return expired;
    if (!await verifyWorkEmailOtp(row.codeHash, userId, email, code)) {
      const attempts = row.attempts + 1;
      await tx.update(checks).set({ attempts, codeHash: attempts >= 5 ? null : row.codeHash })
        .where(eq(checks.userId, userId));
      return attempts >= 5 ? error("Too many attempts. Request a new code.", 410)
        : error("That code doesn’t match. Try again.");
    }
    if (await domainTaken(tx, emailDomain(row))) return taken;
    await tx.update(checks).set({ codeHash: null, emailVerifiedAt: new Date(),
      expiresAt: new Date(Date.now() + 48 * hour) }).where(eq(checks.userId, userId));
    return { status: "verify_domain", domain: emailDomain(row) } as const;
  });
}

export async function checkDomain(userId: string, email: string, domain: string) {
  const db = await getDb();
  const [row] = await db.select().from(checks).where(and(eq(checks.userId, userId), eq(checks.workEmail, email),
    isNotNull(checks.emailVerifiedAt), gt(checks.expiresAt, new Date())));
  if (!row) return expired;
  const identity = validateWorkEmail(row.workEmail);
  if (!identity.ok || identity.emailDomain !== domain) return error("Use the domain from your verified work email.");
  if (await domainTaken(db, domain)) return taken;
  if (row.domainVerifiedAt) return { status: "verified", domain } as const;
  const website = await checkPublicWebsite(domain);
  if (website === "unresolved") return error("We couldn’t find a public website at this domain.", 422);
  if (website === "unavailable") return error("Domain checks are temporarily unavailable. Try again.", 503);
  if (website === "unlisted") return error("We couldn’t find this website in search results yet.", 422);
  // Never apply an in-flight result to a replacement email verification.
  const [verified] = await db.update(checks).set({ domainVerifiedAt: new Date() })
    .where(and(eq(checks.userId, userId), eq(checks.challenge, row.challenge), gt(checks.expiresAt, new Date())))
    .returning({ userId: checks.userId });
  return verified ? { status: "verified", domain } as const : expired;
}

async function domainTaken(db: Awaited<ReturnType<typeof getDb>>, domain: string) {
  const [existing] = await db.select({ id: organizations.id }).from(organizations)
    .where(and(eq(organizations.companyDomain, domain), eq(organizations.businessStatus, "approved"))).limit(1);
  return Boolean(existing);
}

type Application = { workEmail: string; teamSize: string; selectedPlan: "free" | "business" };
export async function activateBusiness(userId: string, input: Application) {
  const db = await getDb();
  return db.transaction(async tx => {
    const { business } = await lockWorkspaceSlots(tx, userId);
    if (business && (business.businessStatus !== null || business.role !== "owner")) return occupied;
    const [row] = await tx.select().from(checks).where(and(eq(checks.userId, userId),
      eq(checks.workEmail, input.workEmail), isNotNull(checks.emailVerifiedAt),
      isNotNull(checks.domainVerifiedAt), gt(checks.expiresAt, new Date()))).for("update");
    if (!row) return expired;
    const domain = emailDomain(row);
    // Serialize domain claims across users, including upgrades of pre-verification companies.
    await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${domain}))`);
    if (await domainTaken(tx, domain)) return taken;
    const now = new Date();
    const fields = {
      companyDomain: domain, emailDomain: domain, building: "payments", teamSize: input.teamSize,
      businessStatus: "approved", businessApprovedAt: now, onboardingStep: 5, onboardingCompletedAt: now,
    };
    const [org] = business
      ? await tx.update(organizations).set(fields)
        .where(and(eq(organizations.id, business.id), isNull(organizations.businessStatus))).returning()
      : await tx.insert(organizations).values({ ...fields, name: domain, slug: "business-" + digest(domain).slice(0, 32) })
        .onConflictDoNothing({ target: organizations.slug }).returning();
    if (!org) return business ? occupied : taken;
    if (!business) await tx.insert(organizationMembers).values({ userId, organizationId: org.id, role: "owner" });
    await tx.insert(businessAccessRequests).values({
      organizationId: org.id, userId, companyName: org.name, workEmail: row.workEmail,
      companyDomain: domain, domainVerified: true, teamSize: input.teamSize, selectedPlan: input.selectedPlan,
      status: "approved", reviewedAt: now, reviewNote: "Verified work email matched a publicly listed company website",
    });
    await tx.insert(auditLogs).values({ actorId: userId, organizationId: org.id,
      target: org.id, action: "business.verified" });
    await tx.delete(checks).where(eq(checks.userId, userId));
    return { status: "approved", organizationId: org.id } as const;
  });
}
