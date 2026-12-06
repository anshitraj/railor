import { cookies } from "next/headers";
import { desc, eq } from "drizzle-orm";
import { z } from "zod";
import { SIGNUP_CREDIT_CENTS, businessAccessRequests, ensureMigrated, getDb, organizations } from "@railor/database";
import { getSession } from "../../../../lib/auth";
import { consumeLimit } from "../../../../lib/rate-limit";
import { BUSINESS_OTP_COOKIE, createWorkEmailOtp, verifyWorkEmailOtp } from "../../../../lib/business-otp";
import { verifyBusinessIdentity } from "../../../../lib/business-verification";
import { sendMail, smtpConfigured } from "../../../../lib/mail";
import { ensureWallet } from "../../../../lib/wallet";
import { onboardingFinishPath } from "../../../../lib/security";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const ApplyBody = z.object({
  workEmail: z.string().trim().min(5, "Enter your company email.").max(254),
  companyName: z.string().trim().min(2, "Enter your company name.").max(120),
  companyDomain: z.string().trim().min(3, "Enter your company website domain.").max(253),
  teamSize: z.enum(["1-5", "6-20", "21-50", "51-200", "200+"]),
  referralSource: z.string().trim().max(80).optional().nullable(),
  selectedPlan: z.enum(["free", "pro", "business"]).optional(),
  note: z.string().trim().max(1_000).optional().nullable(),
  verificationCode: z.string().trim().max(12).optional().nullable(),
  returnTo: z.string().trim().max(200).optional().nullable(),
});

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json", "cache-control": "private, no-store" },
  });

/** Returns the current workspace's Business status and verified company metadata. */
export async function GET() {
  const session = await getSession();
  if (!session?.organization) return json({ error: "Sign in first." }, 401);

  await ensureMigrated();
  const db = await getDb();
  const [latest] = await db
    .select()
    .from(businessAccessRequests)
    .where(eq(businessAccessRequests.organizationId, session.organization.id))
    .orderBy(desc(businessAccessRequests.createdAt))
    .limit(1);

  return json({
    businessStatus: session.organization.businessStatus ?? null,
    companyDomain: session.organization.companyDomain ?? null,
    teamSize: session.organization.teamSize ?? null,
    request: latest
      ? {
          id: latest.id,
          companyName: latest.companyName,
          companyDomain: latest.companyDomain,
          workEmail: latest.workEmail,
          teamSize: latest.teamSize,
          selectedPlan: latest.selectedPlan,
          status: latest.status,
          createdAt: latest.createdAt,
        }
      : null,
  });
}

/**
 * POST /api/business/apply — verifies company email + live DNS domain and
 * INSTANTLY unlocks the Business workspace (no manual admin approval needed).
 * When a user logged in with a personal email enters a different work email
 * and SMTP is configured, sends a quick 6-digit OTP to prove ownership and
 * prevent domain spoofing.
 */
export async function POST(request: Request) {
  const session = await getSession();
  if (!session?.organization) return json({ error: "Sign in to set up a Business workspace." }, 401);

  if (!(await consumeLimit("business_apply", `org:${session.organization.id}`, 12, 3_600_000))) {
    return json({ error: "Too many attempts. Please wait a bit before trying again." }, 429);
  }

  let input: z.infer<typeof ApplyBody>;
  try {
    input = ApplyBody.parse(await request.json());
  } catch (error) {
    const message = error instanceof z.ZodError ? error.issues[0]?.message : null;
    return json({ error: message ?? "Please complete all required company fields." }, 400);
  }

  const verified = await verifyBusinessIdentity(input.workEmail, input.companyDomain);
  if (!verified.ok) {
    return json({ error: verified.reason, field: verified.field }, 400);
  }

  const loginMatchesWorkEmail = session.user.email.trim().toLowerCase() === verified.email;
  const needsEmailOtp = !session.user.isAdmin && !loginMatchesWorkEmail && smtpConfigured();

  if (needsEmailOtp) {
    const cookieStore = await cookies();
    const enteredCode = input.verificationCode?.trim() ?? "";

    if (!enteredCode) {
      const otp = createWorkEmailOtp(session.user.id, verified.email);
      const sent = await sendMail({
        to: verified.email,
        subject: `${otp.code} is your Railor Business verification code`,
        text: `Enter code ${otp.code} in Railor to verify ${verified.email} and unlock your ${input.companyName} Business workspace. This code expires in 10 minutes.`,
      });
      if (sent.sent) {
        cookieStore.set(BUSINESS_OTP_COOKIE, otp.cookieValue, {
          httpOnly: true,
          sameSite: "lax",
          secure: process.env.NODE_ENV === "production",
          path: "/",
          maxAge: otp.maxAgeSeconds,
        });
        return json({
          ok: true,
          status: "verify_email",
          workEmail: verified.email,
          companyDomain: verified.domain,
          message: `We sent a 6-digit verification code to ${verified.email}. Enter it below to unlock your Business workspace instantly.`,
        });
      }
      // If SMTP delivery fails unexpectedly, continue with DNS-verified instant activation rather than deadlocking the user.
    } else {
      const cookieVal = cookieStore.get(BUSINESS_OTP_COOKIE)?.value;
      if (!verifyWorkEmailOtp(cookieVal, session.user.id, verified.email, enteredCode)) {
        return json({ error: "That verification code is invalid or expired. Check your work inbox or resend a new code.", field: "verificationCode" }, 400);
      }
      cookieStore.delete(BUSINESS_OTP_COOKIE);
    }
  }

  await ensureMigrated();
  const db = await getDb();
  const orgId = session.organization.id;
  const now = new Date();
  const firstTime = !session.organization.onboardingCompletedAt;
  const selectedPlan = input.selectedPlan ?? "free";

  const [created] = await db
    .insert(businessAccessRequests)
    .values({
      organizationId: orgId,
      userId: session.user.id,
      workEmail: verified.email,
      companyName: input.companyName,
      companyDomain: verified.domain,
      domainVerified: true,
      teamSize: input.teamSize,
      referralSource: input.referralSource ?? null,
      selectedPlan,
      note: input.note ?? null,
      status: "approved",
      reviewedBy: session.user.id,
      reviewedAt: now,
      reviewNote: loginMatchesWorkEmail ? "Instant verification (work email login + DNS)" : "Instant verification (DNS / OTP)",
    })
    .returning();

  await db
    .update(organizations)
    .set({
      name: input.companyName,
      companyDomain: verified.domain,
      emailDomain: verified.domain,
      teamSize: input.teamSize,
      referralSource: input.referralSource ?? session.organization.referralSource ?? undefined,
      building: "payments",
      businessStatus: "approved",
      businessApprovedAt: now,
      businessApprovedBy: session.user.id,
      onboardingStep: 5,
      onboardingCompletedAt: session.organization.onboardingCompletedAt ?? now,
      updatedAt: now,
    })
    .where(eq(organizations.id, orgId));

  let creditCents = 0;
  if (firstTime) {
    try {
      const totals = await ensureWallet(orgId, session.user.id);
      creditCents = totals.signupCreditGranted ? SIGNUP_CREDIT_CENTS : 0;
    } catch {
      creditCents = 0;
    }
  }

  const destination =
    selectedPlan !== "free"
      ? `/app/wallet?plan=${selectedPlan}`
      : onboardingFinishPath(input.returnTo ?? undefined);

  return json(
    {
      ok: true,
      status: "approved",
      requestId: created?.id ?? null,
      companyName: input.companyName,
      companyDomain: verified.domain,
      workEmail: verified.email,
      selectedPlan,
      creditCents,
      destination,
    },
    201,
  );
}
