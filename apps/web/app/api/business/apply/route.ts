import { desc, eq } from "drizzle-orm";
import { z } from "zod";
import { businessAccessRequests, ensureMigrated, getDb } from "@railor/database";
import { getSession, setActiveOrganization } from "../../../../lib/auth";
import { DEMO_EMAIL } from "../../../../lib/demo";
import { consumeLimit } from "../../../../lib/rate-limit";
import { activateBusiness, checkDomain, confirmWorkCode, sendWorkCode } from "../../../../lib/business-activation";
import { onboardingFinishPath } from "../../../../lib/security";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const workEmail = z.string().trim().toLowerCase().email().max(254).refine(value => !/[\r\n,;<>]/.test(value));
const ApplyBody = z.discriminatedUnion("step", [
  z.object({ step: z.literal("send"), workEmail }).strict(),
  z.object({ step: z.literal("email"), workEmail, code: z.string().regex(/^\d{6}$/) }).strict(),
  z.object({ step: z.literal("domain"), workEmail, domain: z.string().trim().toLowerCase().min(3).max(253) }).strict(),
  z.object({
    step: z.literal("finish"), workEmail,
    teamSize: z.enum(["1-5", "6-20", "21-50", "51-200", "200+"]),
    selectedPlan: z.enum(["free", "business"]).default("free"),
    returnTo: z.string().max(500).optional(),
  }).strict(),
]);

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
  const parsed = ApplyBody.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return json({ error: "Check your details and try again." }, 400);
  const input = parsed.data;
  const userId = session.user.id;
  if (!await consumeLimit("business_" + input.step, userId, 30, 3_600_000)) {
    return json({ error: "Too many checks. Please try later." }, 429);
  }
  if (input.step !== "finish") {
    const result = input.step === "send" ? await sendWorkCode(userId, input.workEmail)
      : input.step === "email" ? await confirmWorkCode(userId, input.workEmail, input.code)
      : await checkDomain(userId, input.workEmail, input.domain);
    return result.status === "error" ? json({ error: result.error }, result.http) : json(result);
  }
  const result = await activateBusiness(userId, input);
  if (result.status === "error") return json({ error: result.error }, result.http);

  await setActiveOrganization(result.organizationId);
  const destination = input.selectedPlan === "business" ? "/app/wallet?plan=business"
    : input.returnTo ? onboardingFinishPath(input.returnTo) : "/app/business";
  return json({ ok: true, status: "approved", destination }, 201);
}
