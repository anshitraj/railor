import { desc, eq } from "drizzle-orm";
import { z } from "zod";
import { businessAccessRequests, ensureMigrated, getDb } from "@railor/database";
import { getSession, setActiveOrganization } from "../../../../lib/auth";
import { DEMO_EMAIL } from "../../../../lib/demo";
import { consumeLimit } from "../../../../lib/rate-limit";
import { activateBusiness } from "../../../../lib/business-activation";
import { onboardingFinishPath } from "../../../../lib/security";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const ApplyBody = z.object({
  workEmail: z.string().trim().email().max(254),
  inviteCode: z.string().trim().min(1).max(48),
  companyDomain: z.string().trim().min(3).max(253),
  teamSize: z.enum(["1-5", "6-20", "21-50", "51-200", "200+"]),
  selectedPlan: z.enum(["free", "business"]).default("free"),
  returnTo: z.string().max(500).optional(),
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

  if (session.role !== "owner" && session.role !== "admin") return json({ error: "Workspace owner or admin required." }, 403);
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

export async function POST(request: Request) {
  const session = await getSession();
  if (!session?.organization) return json({ error: "Sign in first." }, 401);
  if (session.user.email === DEMO_EMAIL) return json({ error: "Sign in with your own account." }, 403);
  if (!request.headers.get("content-type")?.toLowerCase().startsWith("application/json")) {
    return json({ error: "Expected JSON." }, 415);
  }
  if (!(await consumeLimit("business_apply", "user:" + session.user.id, 30, 3_600_000))) {
    return json({ error: "Too many checks. Please try again later." }, 429);
  }
  const parsed = ApplyBody.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return json({ error: "Check your work email, invite code and domain." }, 400);
  const input = parsed.data;
  const result = await activateBusiness(session.user.id, input);
  if (result.status === "error") return json(result, 400);
  if (result.status === "verify_domain") return json(result, 202);

  await setActiveOrganization(result.organizationId);
  const destination = input.selectedPlan === "business" ? "/app/wallet?plan=business"
    : input.returnTo ? onboardingFinishPath(input.returnTo) : "/app/business";
  return json({ ok: true, status: "approved", destination }, 201);
}
