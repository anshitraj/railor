"use server";

import { and, eq, isNull } from "drizzle-orm";
import { headers } from "next/headers";
import { adminRouteHref, isAdminHost } from "../../../lib/admin-host";
import { sendMail } from "../../../lib/mail";
import { appOrigin } from "../../../lib/security";
import { issueFeatureInvite, inviteDigest } from "../../../lib/feature-invites";
import { validateWorkEmail } from "../../../lib/business-rules";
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
  return sendInvitation(form, "sunday");
}

export async function inviteToBusiness(form: FormData) {
  return sendInvitation(form, "business");
}

async function sendInvitation(form: FormData, feature: "sunday" | "business") {
  const session = await operator();
  const parsed = Invite.safeParse({ email: form.get("email"), company: form.get("company") });
  const h = await headers();
  const onAdminHost = h.get("x-railor-admin-host") === "1" || isAdminHost(h.get("x-forwarded-host") ?? h.get("host"));
  const page = adminRouteHref("/admin/invites", onAdminHost);
  if (!parsed.success) redirect(page + "?error=invalid");
  const { email, company } = parsed.data;
  const origin = appOrigin();
  if (feature === "business" && (email.length > 254 || !validateWorkEmail(email).ok)) redirect(page + "?error=work-email");
  const code = await issueFeatureInvite(feature, session.user, email, company);
  if (!code) redirect(page + "?notice=active");
  const result = await sendMail({
    to: email,
    subject: feature === "business" ? "Your Railor Business invitation" : "Your Railor Sunday invitation",
    text: feature === "business" ? [
      "Set up a separate Railor Business workspace for " + company + ".",
      "Sign in to Railor, then enter this work email and the code below. You will need access to your company’s DNS settings.",
      origin + "/welcome?setup=business",
      code,
      "This invitation expires in 7 days and works once. Please keep it private.",
    ].join("\n\n") : [
      "A Railor admin invited you to Sunday, Railor’s AI analyst for fintech teams.",
      "Sign in with this email address and select Unlock Sunday.",
      origin + "/sunday/invite#code=" + code,
      "You can also open Sunday in Railor and enter this code manually.",
      code,
      "This invitation expires in 7 days and works once. Please keep it private.",
    ].join("\n\n"),
  });
  if (!result.sent && feature === "business") {
    const db = await getDb();
    await db.update(featureInvites).set({ codeHash: null, codeExpiresAt: null, revokedAt: new Date() })
      .where(and(eq(featureInvites.feature, feature), eq(featureInvites.email, email),
        eq(featureInvites.codeHash, inviteDigest(code.replaceAll("-", ""))), isNull(featureInvites.redeemedAt)));
  }
  revalidatePath("/admin/invites");
  redirect(page + (result.sent ? "?notice=sent" : "?error=mail"));
}

export async function revokeSundayInvite(form: FormData) {
  return revokeInvite(form, "sunday");
}

export async function revokeBusinessInvite(form: FormData) {
  return revokeInvite(form, "business");
}

async function revokeInvite(form: FormData, feature: "sunday" | "business") {
  const session = await operator();
  const id = z.string().uuid().parse(form.get("id"));
  const db = await getDb();
  const [row] = await db
    .update(featureInvites)
    .set({ revokedAt: new Date(), updatedAt: new Date(), codeHash: null, codeExpiresAt: null })
    .where(and(eq(featureInvites.id, id), eq(featureInvites.feature, feature), feature === "business" ? isNull(featureInvites.redeemedAt) : undefined))
    .returning({ email: featureInvites.email });
  if (row) await db.insert(auditLogs).values({ actorId: session.user.id, action: "feature_invite.revoked", target: row.email, metadata: { feature } });
  revalidatePath("/admin/invites");
  revalidatePath("/app", "layout");
}
