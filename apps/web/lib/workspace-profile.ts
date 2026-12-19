/** These workspace features require explicit business approval, independent of the subscription. */
export function hasApprovedBusinessAccess(org: { businessStatus?: string | null } | null | undefined) {
  return org?.businessStatus === "approved";
}

export function canEditFxMonitor(org: { businessStatus?: string | null }, role: string | null) {
  return hasApprovedBusinessAccess(org) && ["owner", "admin", "member"].includes(role ?? "");
}

const APPROVED_BUSINESS_PATHS = ["/app/search", "/app/directory", "/app/fx"];
export const COMPANY_PATHS = ["/app/policies", "/app/decisions", "/app/approvals", "/app/audit", ...APPROVED_BUSINESS_PATHS];

export function isApprovedBusinessPath(href: string): boolean {
  const path = href.split(/[?#]/, 1)[0]!;
  return APPROVED_BUSINESS_PATHS.some((base) => path === base || path.startsWith(base + "/"));
}

const INDIVIDUAL = new Set(["personal", "freelancer", "freelancer_business"]);

/** A workspace that skipped the question is treated as a company, as onboarding assumes. */
export function isCompanyWorkspace(building?: string | null): boolean {
  return !INDIVIDUAL.has(building ?? "");
}

/**
 * Company rules, approvals, payroll and audit retain their existing access rules.
 * - Admin/operator accounts may use these tools.
 * - Explicitly approved business orgs unlock all company tools.
 * - Pending or rejected business applicants stay on Personal access until admin approval.
 * - Legacy company orgs without a businessStatus keep existing behavior.
 */
export function hasCompanyAccess(
  org: { building?: string | null; businessStatus?: string | null } | null | undefined,
  isAdmin = false,
): boolean {
  if (isAdmin) return true;
  if (!org) return false;
  if (org.businessStatus === "approved") return true;
  if (org.businessStatus === "pending" || org.businessStatus === "rejected" || org.businessStatus === "none") return false;
  return isCompanyWorkspace(org.building);
}

export function isCompanyPath(href: string): boolean {
  const path = href.split(/[?#]/, 1)[0]!;
  return COMPANY_PATHS.some((company) => path === company || path.startsWith(`${company}/`));
}

export type WorkspaceOption = {
  id: string;
  name: string;
  role: string;
  building: string | null;
  businessStatus: string | null;
  businessApprovedAt?: Date | null;
};

type Profile = Pick<WorkspaceOption, "building" | "businessStatus" | "businessApprovedAt">;

/** Revoking access must not turn the company's data into another Personal workspace. */
export function isBusinessWorkspace(item: Partial<Profile>) {
  return hasCompanyAccess(item) || Boolean(item.businessApprovedAt);
}

/** A Freelancer profile shares the Personal slot. A team membership uses Business. */
export function workspaceSlots<T extends Profile>(options: T[]) {
  return {
    personal: options.find(item => !isBusinessWorkspace(item)),
    business: options.find(item => isBusinessWorkspace(item)),
  };
}

export function workspaceHome(workspace: Pick<WorkspaceOption, "building" | "businessStatus">) {
  if (hasApprovedBusinessAccess(workspace)) return "/app/business";
  return workspace.building === "freelancer" ? "/app/prices?direction=receive" : "/app/prices";
}

export function visibleWorkspaceLink(href: string, approved: boolean, companyTools: boolean) {
  if (href.split(/[?#]/, 1)[0] === "/app/freelancer") return !approved && !companyTools;
  if (isApprovedBusinessPath(href) || href === "/app/business") return approved;
  return companyTools || !(isCompanyPath(href) || href === "/app/payroll" || href === "/app/sunday");
}
