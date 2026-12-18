import "server-only";
import type { SessionContext } from "./auth";
import { hasApprovedBusinessAccess } from "./workspace-profile";

export function hasDirectoryAccess(session: SessionContext) {
  return hasApprovedBusinessAccess(session.organization);
}
