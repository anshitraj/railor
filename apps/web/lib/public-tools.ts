/** Only these workspace destinations have a public counterpart. Keep workspace IDs and file links private. */
export const toolPaths = {
  "/app/prices": "/prices",
  "/app/compare": "/tools/compare",
  "/app/developers/widget": "/tools/fx-widget",
  "/app/fx": "/tools/fx-monitor",
  "/app/intelligence": "/tools/pricing-intelligence",
  "/app/payroll": "/tools/payroll",
  "/app/audit": "/tools/payment-audit",
  "/app/freelancer": "/tools/transfer-check",
  "/app/saved": "/tools/rate-alerts",
  "/app/map": "/tools/route-map",
  "/app/changes": "/changes",
  "/app/directory": "/providers",
  "/app/business": "/business",
} as const;

type ToolPath = keyof typeof toolPaths;

const route = ["from", "to", "amount", "profile"];
const fields: Partial<Record<ToolPath, string[]>> = {
  "/app/prices": [...route, "provider", "mode", "country", "destinationCountry", "direction", "market", "purpose", "paymentMethod", "asset", "network", "dest", "side"],
  "/app/developers/widget": [...route, "layout", "theme", "orientation"],
  "/app/compare": ["type", "a", "b", "providers", "from", "to"],
  "/app/freelancer": ["from", "amount", "currency", "method"],
  "/app/fx": route,
  "/app/intelligence": route,
};

function toolQuery(path: ToolPath, search: string) {
  const allowed = fields[path];
  const result = new URLSearchParams();
  if (allowed) {
    for (const [key, value] of new URLSearchParams(search)) {
      if (allowed.includes(key) && !result.has(key) && value.length <= 160) result.append(key, value);
    }
  }
  return result;
}

export function publicToolHref(path: string, search = "") {
  if (!Object.hasOwn(toolPaths, path)) return null;
  const target = toolPaths[path as ToolPath];
  const params = new URLSearchParams(search);
  if (path === "/app/freelancer" && params.has("invoice")) return null;
  params.delete("_rsc");
  if (path === "/app/saved" && params.size) return null;
  const query = toolQuery(path as ToolPath, search);
  return query.size ? target + "?" + query : target;
}

/** Public menus go directly to the tool. Signed-in members keep their workspace shortcuts. */
export function toolHref(href: string, signedIn: boolean) {
  if (signedIn || !href.startsWith("/app/")) return href;
  const [path, search] = href.split("?");
  return publicToolHref(path!, search) ?? href;
}

export function workspaceForTool(path: string, search = "") {
  const workspace = (Object.keys(toolPaths) as ToolPath[]).find(key => toolPaths[key] === path);
  if (!workspace) return null;
  const query = toolQuery(workspace, search);
  if (path === "/tools/fx-widget" && !query.has("layout")) query.set("layout", "chart");
  return query.size ? workspace + "?" + query : workspace;
}
