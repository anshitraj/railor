import { z } from "zod";
import { getSession, setActiveOrganization } from "../../../../lib/auth";
import { listUserWorkspaces } from "../../../../lib/invites";
import { findOrCreatePersonal } from "../../../../lib/org";
import { workspaceHome } from "../../../../lib/workspace-profile";

const target = z.union([
  z.object({ organizationId: z.string().uuid() }).strict(),
  z.object({ personal: z.literal(true) }).strict(),
]);

const reply = (body: { destination: string } | { error: string }, status = 200) =>
  Response.json(body, { status, headers: { "Cache-Control": "private, no-store" } });

/** A switch must not render the old page again under the new workspace. */
export async function POST(request: Request) {
  if (request.headers.get("content-type")?.split(";")[0]?.trim().toLowerCase() !== "application/json") {
    return reply({ error: "Expected JSON." }, 415);
  }
  const session = await getSession();
  if (!session) return reply({ error: "Your session expired. Sign in again." }, 401);
  const input = target.safeParse(await request.json().catch(() => null));
  if (!input.success) return reply({ error: "Choose a workspace." }, 400);
  const choice = input.data;
  const { user } = session;
  if (!session.organization) return reply({ error: "Finish setting up your workspace first." }, 409);

  // Personal creation takes a user lock and reuses the existing slot on retries.
  const workspace = "personal" in choice
    ? await findOrCreatePersonal(user.id, user.email)
    : (await listUserWorkspaces(user.id)).find(item => item.id === choice.organizationId);
  if (!workspace) return reply({ error: "You're not a member of that workspace." }, 403);
  await setActiveOrganization(workspace.id);
  return reply({ destination: workspaceHome(workspace) });
}
