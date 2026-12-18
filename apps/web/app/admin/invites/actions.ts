"use server";

import { and, eq } from "drizzle-orm";
import { headers } from "next/headers";
import { adminRouteHref, isAdminHost } from "../../../lib/admin-host";
import { sendMail } from "../../../lib/mail";
import { appOrigin } from "../../../lib/security";
import { issueSundayInvite } from "../../../lib/sunday-access";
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

export async function inviteToSunday(form: FormData) {
  const session = await operator();
  const parsed = Invite.safeParse({ email: form.get("email"), company: form.get("company") });
  const h = await headers();
  const onAdminHost = h.get("x-railor-admin-host") === "1" || isAdminHost(h.get("x-forwarded-host") ?? h.get("host"));
  const page = adminRouteHref("/admin/invites", onAdminHost);
  if (!parsed.success) redirect(page + "?error=invalid");
  const { email, company } = parsed.data;
  const origin = appOrigin();
  const code = await issueSundayInvite(session.user, email, company);
  if (!code) redirect(page + "?notice=active");
  const result = await sendMail({
    to: email,
    subject: "Your Railor Sunday invitation",
    text: [
      "A Railor admin invited you to Sunday, Railor’s AI analyst for fintech teams.",
      "Sign in with this email address and select Unlock Sunday.",
      origin + "/sunday/invite#code=" + code,
      "You can also open Sunday in Railor and enter this code manually.",
      code,
      "This invitation expires in 7 days and works once. Please keep it private.",
    ].join("\n\n"),
  });
  revalidatePath("/admin/invites");
  redirect(page + (result.sent ? "?notice=sent" : "?error=mail"));
}

export async function revokeSundayInvite(form: FormData) {
  const session = await operator();
  const id = z.string().uuid().parse(form.get("id"));
  const db = await getDb();
  const [row] = await db
    .update(featureInvites)
    .set({ revokedAt: new Date(), updatedAt: new Date(), codeHash: null, codeExpiresAt: null })
    .where(and(eq(featureInvites.id, id), eq(featureInvites.feature, "sunday")))
    .returning({ email: featureInvites.email });
  if (row) await db.insert(auditLogs).values({ actorId: session.user.id, action: "feature_invite.revoked", target: row.email, metadata: { feature: "sunday" } });
  revalidatePath("/admin/invites");
  revalidatePath("/app", "layout");
}
