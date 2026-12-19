import { and, eq, isNull } from "drizzle-orm";
import { z } from "zod";
import { getDb, organizations, users } from "@railor/database";
import { getSession } from "../../../../lib/auth";
import { lockWorkspaceSlots } from "../../../../lib/workspace-slots";
import { isDefaultPersonalName } from "../../../../lib/workspace-name";

const input = z.object({
  workspaceId: z.string().uuid(),
  name: z.string().trim().min(1).max(80).regex(/^\P{Cc}+$/u).regex(/\p{L}/u),
}).strict();
const error = (message: string, status: number) => Response.json({ error: message }, { status });

export async function POST(request: Request) {
  if (request.headers.get("content-type")?.split(";")[0]?.trim().toLowerCase() !== "application/json") {
    return error("Expected JSON.", 415);
  }
  const session = await getSession();
  if (!session) return error("Sign in to continue.", 401);
  const parsed = input.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return error("Enter a name with at least one letter and up to 80 characters.", 400);
  const { workspaceId, name } = parsed.data;
  if (session.organization?.id !== workspaceId || session.role !== "owner") {
    return error("Your workspace changed. Refresh and try again.", 403);
  }

  const db = await getDb();
  const saved = await db.transaction(async tx => {
    const { personal, profileName } = await lockWorkspaceSlots(tx, session.user.id);
    if (personal?.id !== workspaceId || personal.role !== "owner") return false;
    const generated = isDefaultPersonalName(personal.name, { email: session.user.email, name: profileName });
    const [updated] = await tx.update(organizations)
      .set({ onboardingStep: 1, ...(generated && { name }) })
      .where(and(eq(organizations.id, workspaceId), eq(organizations.name, personal.name),
        eq(organizations.onboardingStep, 0), isNull(organizations.onboardingCompletedAt)))
      .returning({ id: organizations.id });
    if (!updated) return false;
    await tx.update(users).set({ name }).where(eq(users.id, session.user.id));
    return true;
  });
  return saved ? Response.json({ ok: true }) : error("Setup has changed. Refresh to continue.", 409);
}
