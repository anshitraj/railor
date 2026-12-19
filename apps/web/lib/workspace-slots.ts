import "server-only";
import { eq } from "drizzle-orm";
import { type RailorDb, organizationMembers, organizations, users } from "@railor/database";
import { workspaceSlots } from "./workspace-profile";

/** Take this user lock inside the transaction before adding any membership. */
export async function lockWorkspaceSlots(tx: RailorDb, userId: string) {
  const [user] = await tx.select({ name: users.name }).from(users).where(eq(users.id, userId)).for("update");
  const rows = await tx.select({ org: organizations, role: organizationMembers.role })
    .from(organizationMembers).innerJoin(organizations, eq(organizations.id, organizationMembers.organizationId))
    .where(eq(organizationMembers.userId, userId));
  return { ...workspaceSlots(rows.map(({ org, role }) => ({ ...org, role }))), profileName: user?.name };
}
