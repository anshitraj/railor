import "server-only";

import { inviteDigest, issueFeatureInvite } from "./feature-invites";
import { and, eq, gt, isNotNull, isNull } from "drizzle-orm";
import { apiKeys, auditLogs, ensureMigrated, featureInvites, getDb, organizationMembers, users } from "@railor/database";

export interface SundayAccess {
  allowed: boolean;
  company: string | null;
}

type Account = { id: string; email: string };
const emailOf = (user: Account) => user.email.trim().toLowerCase();

export async function issueSundayInvite(admin: Account & { isAdmin: boolean }, email: string, company: string) {
  return issueFeatureInvite("sunday", admin, email, company);
}

export async function redeemSundayCode(user: Account, input: string) {
  const code = input.trim().replace(/[\s-]/g, "").toUpperCase();
  if (!/^[0-9A-F]{20}$/.test(code)) return false;
  const db = await getDb();
  return db.transaction(async tx => {
    const now = new Date();
    const [used] = await tx.update(featureInvites)
      .set({ redeemedBy: user.id, redeemedAt: now, updatedAt: now, codeHash: null, codeExpiresAt: null })
      .where(and(
        eq(featureInvites.feature, "sunday"), eq(featureInvites.email, emailOf(user)),
        isNotNull(featureInvites.invitedBy), isNull(featureInvites.revokedAt), isNull(featureInvites.redeemedAt),
        eq(featureInvites.codeHash, inviteDigest(code)), gt(featureInvites.codeExpiresAt, now),
      )).returning({ id: featureInvites.id });
    if (!used) return false;
    await tx.insert(auditLogs).values({ actorId: user.id, action: "feature_invite.redeemed", target: used.id, metadata: { feature: "sunday" } });
    return true;
  });
}

// Administration and Sunday access are separate permissions.
export async function getSundayAccess(user: Account): Promise<SundayAccess> {
  try {
    await ensureMigrated();
    const db = await getDb();
    const [row] = await db.select({ company: featureInvites.companyName }).from(featureInvites)
      .where(and(eq(featureInvites.feature, "sunday"), eq(featureInvites.email, emailOf(user)),
        eq(featureInvites.redeemedBy, user.id), isNotNull(featureInvites.redeemedAt), isNull(featureInvites.revokedAt)))
      .limit(1);
    if (row) return { allowed: true, company: row.company };
  } catch {
    console.error("[sunday] Invite lookup unavailable");
  }
  return { allowed: false, company: null };
}

// Workspace keys and scheduled jobs must still belong to an invited member.
export async function hasSundayMember(organizationId: string, principal: { userId: string } | { keyId: string }) {
  const db = await getDb();
  const member = "userId" in principal ? eq(users.id, principal.userId) :
    eq(users.id, db.select({ id: apiKeys.createdBy }).from(apiKeys).where(and(
      eq(apiKeys.id, principal.keyId), eq(apiKeys.organizationId, organizationId), isNull(apiKeys.revokedAt)
    )));
  const [user] = await db.select({ id: users.id, email: users.email }).from(users)
    .innerJoin(organizationMembers, eq(organizationMembers.userId, users.id))
    .where(and(member, eq(organizationMembers.organizationId, organizationId))).limit(1);
  return user ? (await getSundayAccess(user)).allowed : false;
}
