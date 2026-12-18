import "server-only";
import { and, eq, gt, isNotNull, isNull } from "drizzle-orm";
import { auditLogs, businessAccessRequests, featureInvites, getDb, organizationMembers, organizations } from "@railor/database";
import { normalizeDomain, validateWorkEmail } from "./business-rules";
import { hasBusinessProof } from "./business-verification";
import { inviteDigest } from "./feature-invites";

type Application = {
  workEmail: string;
  inviteCode: string;
  companyDomain: string;
  teamSize: string;
  selectedPlan: "free" | "business";
};

const invalid = { status: "error", error: "Check your work email and invite code. The invitation may have expired or already been used." } as const;
const exists = { status: "error", error: "This domain already has a workspace. Ask its owner for a team invitation." } as const;

// The invitation is sent only to the work inbox. The public TXT value must never be a redeemable code.
export async function activateBusiness(userId: string, input: Application) {
  const identity = validateWorkEmail(input.workEmail, input.companyDomain);
  const domain = normalizeDomain(input.companyDomain);
  if (!identity.ok) return { status: "error", error: identity.reason } as const;
  if (!domain || identity.emailDomain !== domain || domain.length > 245) {
    return { status: "error", error: "Enter the exact domain after @ in your work email." } as const;
  }
  const code = input.inviteCode.replace(/[\s-]/g, "").toUpperCase();
  if (!/^[A-F0-9]{20}$/.test(code)) return invalid;
  const hash = inviteDigest(code);
  const db = await getDb();
  const usable = () => and(
    eq(featureInvites.feature, "business"), eq(featureInvites.email, identity.email),
    eq(featureInvites.codeHash, hash), isNotNull(featureInvites.invitedBy),
    isNull(featureInvites.revokedAt), isNull(featureInvites.redeemedAt), gt(featureInvites.codeExpiresAt, new Date()),
  );
  const [invite] = await db.select({ id: featureInvites.id, name: featureInvites.companyName })
    .from(featureInvites).where(usable()).limit(1);
  if (!invite) return invalid;
  const [existing] = await db.select({ id: organizations.id }).from(organizations)
    .where(and(eq(organizations.companyDomain, domain), eq(organizations.businessStatus, "approved"))).limit(1);
  if (existing) return exists;

  const host = "_railor." + domain;
  const value = "railor-verification=" + inviteDigest([hash, userId, invite.id, domain].join(":"));
  if (!(await hasBusinessProof(host, value))) {
    return { status: "verify_domain", host, value, companyName: invite.name } as const;
  }

  // Serialize simultaneous claims for a domain via the unique workspace slug. If any
  // insert fails the transaction also rolls back the one-time redemption.
  return db.transaction(async tx => {
    const now = new Date();
    const [claimed] = await tx.update(featureInvites)
      .set({ redeemedBy: userId, redeemedAt: now, updatedAt: now, codeHash: null, codeExpiresAt: null })
      .where(and(eq(featureInvites.id, invite.id), usable()))
      .returning({ owner: featureInvites.invitedBy });
    if (!claimed) return invalid;
    const [org] = await tx.insert(organizations).values({
      slug: "business-" + inviteDigest(domain).slice(0, 32),
      name: invite.name, companyDomain: domain, emailDomain: identity.emailDomain,
      building: "payments", teamSize: input.teamSize, businessStatus: "approved",
      businessApprovedBy: claimed.owner, businessApprovedAt: now, onboardingStep: 5, onboardingCompletedAt: now,
    }).onConflictDoNothing({ target: organizations.slug }).returning({ id: organizations.id });
    if (!org) throw new DomainClaimed();
    await tx.insert(organizationMembers).values({ userId, organizationId: org.id, role: "owner" });
    await tx.insert(businessAccessRequests).values({
      organizationId: org.id, userId, companyName: invite.name, workEmail: identity.email,
      companyDomain: domain, domainVerified: true, teamSize: input.teamSize, selectedPlan: input.selectedPlan,
      status: "approved", reviewedAt: now, reviewedBy: claimed.owner, reviewNote: "Work email invitation and DNS TXT confirmed",
    });
    await tx.insert(auditLogs).values({
      actorId: userId, organizationId: org.id, target: invite.id, action: "feature_invite.redeemed", metadata: { feature: "business" },
    });
    return { status: "approved", organizationId: org.id } as const;
  }).catch(error => {
    if (error instanceof DomainClaimed) return exists;
    throw error;
  });
}

class DomainClaimed extends Error {}
