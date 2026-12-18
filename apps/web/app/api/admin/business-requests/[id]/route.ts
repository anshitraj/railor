import { and, eq, ne, sql } from "drizzle-orm";
import { z } from "zod";
import { businessAccessRequests, ensureMigrated, getDb, organizationMembers, organizations } from "@railor/database";
import { lockWorkspaceSlots } from "../../../../../lib/workspace-slots";
import { getSession } from "../../../../../lib/auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const Body = z.object({
  action: z.enum(["approve", "reject"]),
  reviewNote: z.string().trim().max(500).optional(),
});

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json", "cache-control": "private, no-store" },
  });

/** POST /api/admin/business-requests/:id — approves or rejects a company application (admin-only). */
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await getSession();
  if (!session) return json({ error: "Sign in required." }, 401);
  if (!session.user.isAdmin) return json({ error: "Admin access required." }, 403);

  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) return json({ error: "Invalid request id." }, 400);

  let input: z.infer<typeof Body>;
  try {
    input = Body.parse(await request.json());
  } catch (error) {
    const message = error instanceof z.ZodError ? error.issues[0]?.message : null;
    return json({ error: message ?? "Send action: approve or reject." }, 400);
  }

  await ensureMigrated();
  const db = await getDb();
  const [existing] = await db
    .select()
    .from(businessAccessRequests)
    .where(eq(businessAccessRequests.id, id))
    .limit(1);

  if (!existing) return json({ error: "Request not found." }, 404);

  const now = new Date();
  const nextStatus = input.action === "approve" ? "approved" : "rejected";

  return db.transaction(async tx => {
    if (input.action === "approve") {
      // Older pending requests predate self-service setup. Check every member before changing the workspace type.
      const members = await tx.select({ id: organizationMembers.userId }).from(organizationMembers)
        .where(eq(organizationMembers.organizationId, existing.organizationId)).orderBy(organizationMembers.userId);
      for (const member of members) {
        const { business } = await lockWorkspaceSlots(tx, member.id);
        if (business && business.id !== existing.organizationId) {
          return json({ error: "A member already has another Business workspace." }, 409);
        }
      }
      await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${existing.companyDomain}))`);
      const [other] = await tx.select({ id: organizations.id }).from(organizations)
        .where(and(eq(organizations.companyDomain, existing.companyDomain),
          eq(organizations.businessStatus, "approved"), ne(organizations.id, existing.organizationId))).limit(1);
      if (other) return json({ error: "This domain already has a Business workspace." }, 409);
    }
    await tx.update(businessAccessRequests).set({
      status: nextStatus, reviewedBy: session.user.id, reviewedAt: now,
      reviewNote: input.reviewNote ?? null, updatedAt: now,
    }).where(eq(businessAccessRequests.id, id));
    await tx.update(organizations).set({
      businessStatus: nextStatus,
      ...(input.action === "approve" ? {
        name: existing.companyName, companyDomain: existing.companyDomain, teamSize: existing.teamSize,
        building: "payments", businessApprovedAt: now, businessApprovedBy: session.user.id,
      } : {}),
      updatedAt: now,
    }).where(eq(organizations.id, existing.organizationId));
    return json({ ok: true, id, status: nextStatus });
  });
}
