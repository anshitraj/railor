import { desc, eq } from "drizzle-orm";
import { z } from "zod";
import { businessAccessRequests, ensureMigrated, getDb, organizations } from "@railor/database";
import { getSession } from "../../../../lib/auth";
import { consumeLimit } from "../../../../lib/rate-limit";
import { businessReviewContactEmail, verifyBusinessIdentity } from "../../../../lib/business-verification";
import { appOrigin } from "../../../../lib/security";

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
});

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json", "cache-control": "private, no-store" },
  });

/** Returns the current workspace's latest business access request, if any. */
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
    contactEmail: businessReviewContactEmail(),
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
 * POST /api/business/apply — submits a verified company application (during Business
 * onboarding or when a Personal user applies from a locked Company feature).
 * Validates company email + live DNS domain before recording; non-admin accounts
 * stay in "pending" until reviewed and approved by a Railor admin.
 */
export async function POST(request: Request) {
  const session = await getSession();
  if (!session?.organization) return json({ error: "Sign in to apply for a Business account." }, 401);

  if (!(await consumeLimit("business_apply", `org:${session.organization.id}`, 10, 3_600_000))) {
    return json({ error: "Too many submissions. Please wait a bit before trying again." }, 429);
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

  await ensureMigrated();
  const db = await getDb();
  const orgId = session.organization.id;
  const autoApprove = session.user.isAdmin || session.organization.businessStatus === "approved";
  const nextStatus = autoApprove ? "approved" : "pending";
  const now = new Date();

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
      selectedPlan: input.selectedPlan ?? "free",
      note: input.note ?? null,
      status: nextStatus,
      ...(autoApprove ? { reviewedBy: session.user.id, reviewedAt: now, reviewNote: "Auto-approved" } : {}),
    })
    .returning();

  // Keep non-approved applicants on Personal building so Company features stay gated until admin approval.
  await db
    .update(organizations)
    .set({
      name: input.companyName,
      companyDomain: verified.domain,
      teamSize: input.teamSize,
      referralSource: input.referralSource ?? session.organization.referralSource ?? undefined,
      businessStatus: nextStatus,
      ...(autoApprove
        ? {
            building: "payments",
            businessApprovedAt: now,
            businessApprovedBy: session.user.id,
            onboardingCompletedAt: session.organization.onboardingCompletedAt ?? now,
          }
        : {
            building: session.organization.building === "freelancer" ? "freelancer" : "personal",
            onboardingCompletedAt: session.organization.onboardingCompletedAt ?? now,
          }),
      updatedAt: now,
    })
    .where(eq(organizations.id, orgId));

  // Best-effort admin notification email if SMTP/Resend is configured.
  const adminEmail = businessReviewContactEmail();
  if (!autoApprove) {
    void notifyAdmin({
      to: adminEmail,
      companyName: input.companyName,
      companyDomain: verified.domain,
      workEmail: verified.email,
      teamSize: input.teamSize,
      selectedPlan: input.selectedPlan ?? "free",
      referralSource: input.referralSource ?? "Not specified",
      note: input.note ?? "",
      reviewUrl: `${appOrigin()}/app/admin/business-requests`,
    });
  }

  return json(
    {
      ok: true,
      status: nextStatus,
      requestId: created?.id ?? null,
      companyName: input.companyName,
      companyDomain: verified.domain,
      workEmail: verified.email,
      contactEmail: adminEmail,
    },
    201,
  );
}

async function notifyAdmin(info: {
  to: string;
  companyName: string;
  companyDomain: string;
  workEmail: string;
  teamSize: string;
  selectedPlan: string;
  referralSource: string;
  note: string;
  reviewUrl: string;
}) {
  try {
    const { sendMail } = await import("../../../../lib/mail");
    await sendMail({
      to: info.to,
      subject: `New Railor Business request: ${info.companyName} (${info.companyDomain})`,
      text: [
        `Company: ${info.companyName}`,
        `Domain (DNS verified): ${info.companyDomain}`,
        `Work email: ${info.workEmail}`,
        `Team size: ${info.teamSize}`,
        `Plan interest: ${info.selectedPlan}`,
        `Heard about us: ${info.referralSource}`,
        info.note ? `Note: ${info.note}` : null,
        "",
        `Review & approve: ${info.reviewUrl}`,
      ]
        .filter((line) => line !== null)
        .join("\n"),
    });
  } catch {
    /* mail is optional */
  }
}
