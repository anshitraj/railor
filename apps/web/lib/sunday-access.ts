import { and, eq, isNull } from "drizzle-orm";
import { ensureMigrated, featureInvites, getDb } from "@railor/database";
import { isCompanyWorkspace } from "./workspace-profile";

export interface SundayAccess {
  allowed: boolean;
  /** The company Sunday writes for; null when Railor doesn't know one. */
  company: string | null;
}

/**
 * Sunday is invite only. Operators always get in. Everyone else needs an invite
 * for the email they signed in with (magic link and OAuth both prove it), and
 * that invite names their company. A failed lookup keeps the door shut.
 */
export async function getSundayAccess(
  user: { email: string; isAdmin: boolean },
  org: { name: string; building?: string | null } | null,
): Promise<SundayAccess> {
  let invited: string | null = null;
  try {
    await ensureMigrated();
    const db = await getDb();
    const [row] = await db
      .select({ company: featureInvites.companyName })
      .from(featureInvites)
      .where(and(eq(featureInvites.feature, "sunday"), eq(featureInvites.email, user.email.trim().toLowerCase()), isNull(featureInvites.revokedAt)))
      .limit(1);
    invited = row?.company ?? null;
  } catch (error) {
    console.error("[sunday] invite lookup failed", error);
  }
  if (!invited && !user.isAdmin) return { allowed: false, company: null };
  // A personal or freelancer workspace is named after a person, not a company.
  return { allowed: true, company: invited ?? (org && isCompanyWorkspace(org.building) ? org.name : null) };
}
