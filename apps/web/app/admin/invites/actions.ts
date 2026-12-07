"use server";

import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { auditLogs, featureInvites, getDb } from "@railor/database";
import { requireSession } from "../../../lib/auth";
import { consumeLimit } from "../../../lib/rate-limit";

async function operator() {
  const session = await requireSession();
  if (!session.user.isAdmin) throw new Error("Forbidden");
  if (!await consumeLimit("admin-invites", session.user.id, 120, 3_600_000)) throw new Error("Rate limited");
  return session;
}

const Invite = z.object({
  email: z.string().trim().toLowerCase().email().max(320),
  company: z.string().trim().min(2).max(80),
});

/** Opens Sunday for one email address. Inviting again updates the company name and undoes a revoke. */
export async function inviteToSunday(form: FormData) {
  const session = await operator();
  const parsed = Invite.safeParse({ email: form.get("email"), company: form.get("company") });
  if (!parsed.success) redirect("/admin/invites?error=invalid");
  const { email, company } = parsed.data;
  const db = await getDb();
  await db
    .insert(featureInvites)
    .values({ feature: "sunday", email, companyName: company, invitedBy: session.user.id })
    .onConflictDoUpdate({
      target: [featureInvites.feature, featureInvites.email],
      set: { companyName: company, invitedBy: session.user.id, revokedAt: null, updatedAt: new Date() },
    });
  await db.insert(auditLogs).values({ actorId: session.user.id, action: "feature_invite.granted", target: email, metadata: { feature: "sunday", company } });
  revalidatePath("/admin/invites");
}

export async function revokeSundayInvite(form: FormData) {
  const session = await operator();
  const id = z.string().uuid().parse(form.get("id"));
  const db = await getDb();
  const [row] = await db
    .update(featureInvites)
    .set({ revokedAt: new Date(), updatedAt: new Date() })
    .where(eq(featureInvites.id, id))
    .returning({ email: featureInvites.email });
  if (row) await db.insert(auditLogs).values({ actorId: session.user.id, action: "feature_invite.revoked", target: row.email, metadata: { feature: "sunday" } });
  revalidatePath("/admin/invites");
}
