import { desc, eq } from "drizzle-orm";
import { businessAccessRequests, ensureMigrated, getDb, users } from "@railor/database";
import { getSession } from "../../../../lib/auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json", "cache-control": "private, no-store" },
  });

/** GET /api/admin/business-requests — lists all Business access applications (admin-only). */
export async function GET() {
  const session = await getSession();
  if (!session) return json({ error: "Sign in required." }, 401);
  if (!session.user.isAdmin) return json({ error: "Admin access required." }, 403);

  await ensureMigrated();
  const db = await getDb();
  const rows = await db
    .select({
      id: businessAccessRequests.id,
      organizationId: businessAccessRequests.organizationId,
      workEmail: businessAccessRequests.workEmail,
      companyName: businessAccessRequests.companyName,
      companyDomain: businessAccessRequests.companyDomain,
      domainVerified: businessAccessRequests.domainVerified,
      teamSize: businessAccessRequests.teamSize,
      referralSource: businessAccessRequests.referralSource,
      selectedPlan: businessAccessRequests.selectedPlan,
      note: businessAccessRequests.note,
      status: businessAccessRequests.status,
      reviewNote: businessAccessRequests.reviewNote,
      reviewedAt: businessAccessRequests.reviewedAt,
      createdAt: businessAccessRequests.createdAt,
      accountEmail: users.email,
      accountName: users.name,
    })
    .from(businessAccessRequests)
    .leftJoin(users, eq(businessAccessRequests.userId, users.id))
    .orderBy(desc(businessAccessRequests.createdAt))
    .limit(100);

  return json({ requests: rows });
}
