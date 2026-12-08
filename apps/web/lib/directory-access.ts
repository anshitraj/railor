import "server-only";
import type { SessionContext } from "./auth";
import { getEntitlement } from "./entitlements";
import { canUseDirectory } from "./plans";

/** Whether this person's active workspace may open the provider directory. */
export async function hasDirectoryAccess(session: SessionContext): Promise<boolean> {
  if (session.user.isAdmin) return true;
  if (!session.organization) return false;
  const { plan } = await getEntitlement(session.organization.id);
  return canUseDirectory(plan, false);
}
