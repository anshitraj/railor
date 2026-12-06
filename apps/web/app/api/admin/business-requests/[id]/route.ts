import { eq } from "drizzle-orm";
import { z } from "zod";
import { businessAccessRequests, ensureMigrated, getDb, organizations } from "@railor/database";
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

  await db
    .update(businessAccessRequests)
    .set({
      status: nextStatus,
      reviewedBy: session.user.id,
      reviewedAt: now,
      reviewNote: input.reviewNote ?? null,
      updatedAt: now,
    })
    .where(eq(businessAccessRequests.id, id));

  await db
    .update(organizations)
    .set({
      businessStatus: nextStatus,
      ...(input.action === "approve"
        ? {
            name: existing.companyName,
            companyDomain: existing.companyDomain,
            teamSize: existing.teamSize,
            building: "payments",
            businessApprovedAt: now,
            businessApprovedBy: session.user.id,
          }
        : {}),
      updatedAt: now,
    })
    .where(eq(organizations.id, existing.organizationId));

  return json({ ok: true, id, status: nextStatus });
}
