import "server-only";
import { createHash, randomBytes } from "node:crypto";
import { isNotNull, isNull, or } from "drizzle-orm";
import { auditLogs, featureInvites, getDb } from "@railor/database";

export const inviteDigest = (code: string) => createHash("sha256").update(code).digest("hex");

export async function issueFeatureInvite(feature: "sunday" | "business", admin: { id: string; isAdmin: boolean }, email: string, company: string) {
  if (!admin.isAdmin) throw new Error("Forbidden");
  const db = await getDb();
  const code = randomBytes(10).toString("hex").toUpperCase();
  const now = new Date();
  const fields = {
    companyName: company, invitedBy: admin.id, revokedAt: null, updatedAt: now,
    codeHash: inviteDigest(code), codeExpiresAt: new Date(now.getTime() + 7 * 86400000),
    redeemedAt: null, redeemedBy: null,
  };
  return db.transaction(async tx => {
    const [invite] = await tx.insert(featureInvites).values({ feature, email, ...fields })
      .onConflictDoUpdate({
        target: [featureInvites.feature, featureInvites.email], set: fields,
        // Reissuing a pending code invalidates the old code. Never reset an active account on resend.
        setWhere: or(isNull(featureInvites.redeemedAt), isNotNull(featureInvites.revokedAt)),
      }).returning({ id: featureInvites.id });
    if (!invite) return null;
    await tx.insert(auditLogs).values({ actorId: admin.id, action: "feature_invite.issued", target: email, metadata: { feature, company } });
    return code.match(/.{4}/g)!.join("-");
  });
}
