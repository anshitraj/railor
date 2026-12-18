/** Each page belongs to a single area in the sidebar, breadcrumb and mobile navigation. */
export const PRICE_PATHS = ["/app/prices", "/app/freelancer", "/app/payroll"];
export const ROUTE_PATHS = ["/app/corridors", "/app/providers", "/app/compare", "/app/map"];
export const RULE_PATHS = ["/app/directory", "/app/search", "/app/policies", "/app/decisions", "/app/approvals", "/app/audit", "/app/fx"];
export const ACTIVITY_PATHS = ["/app/payments", "/app/changes", "/app/monitoring", "/app/evidence", "/app/discovery", "/app/beneficiaries", "/app/readiness"];
export const DEVELOPER_PATHS = ["/app/developers", "/app/connectors", "/app/intelligence"];

export type WorkspaceArea = "Home" | "Saved" | "Transfer" | "Routes" | "Company" | "History" | "Developers" | "Personal" | "Business" | "Settings";

export const matchesPath = (pathname: string, path: string) => pathname === path || pathname.startsWith(`${path}/`);

export function workspaceArea(pathname: string): WorkspaceArea {
  if (pathname === "/app") return "Transfer";
  if (matchesPath(pathname, "/app/saved")) return "Saved";
  if (PRICE_PATHS.some((path) => matchesPath(pathname, path))) return "Transfer";
  if (ROUTE_PATHS.some((path) => matchesPath(pathname, path))) return "Routes";
  if (RULE_PATHS.some((path) => matchesPath(pathname, path))) return "Company";
  if (DEVELOPER_PATHS.some((path) => matchesPath(pathname, path))) return "Developers";
  if (ACTIVITY_PATHS.some((path) => matchesPath(pathname, path))) return "History";
  if (matchesPath(pathname, "/app/ask")) return "Personal";
  if (matchesPath(pathname, "/app/business") || matchesPath(pathname, "/app/sunday")) return "Business";
  return "Settings";
}
