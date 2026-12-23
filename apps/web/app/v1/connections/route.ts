import type { UnifiedConnectionStatus } from "@railor/core";
import { snake } from "../../../lib/api-auth";
import { v1Route } from "../../../lib/v1";
import { getConnectableProviders, getConnectionCredentials } from "../../../lib/connections";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Check = UnifiedConnectionStatus & { status: "connected" | "not_connected" | "unavailable" };

/** Check only the key's environment. A provider outage must not hide healthy connections. */
export const GET = v1Route("/v1/connections", "GET", async (context) => {
  const environment = context.mode === "live" ? "production" : "sandbox";
  const rows = await getConnectableProviders(context.organizationId);
  const results = await Promise.all(rows.map(async ({ provider, connections, adapter }): Promise<Check> => {
    const result = (status: Check["status"], detail: string): Check => ({
      providerSlug: provider.slug, providerName: provider.name, status,
      connected: status === "connected", detail, checkedAt: new Date().toISOString(),
    });
    if (!connections.some(c => c.environment === environment && c.status === "connected")) {
      return result("not_connected", "Not connected in this environment.");
    }
    if (!adapter) return result("unavailable", "Connection checks are unavailable for this provider.");
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
      const credentials = await getConnectionCredentials(context.organizationId, provider.id, environment);
      if (!credentials) return result("not_connected", "No credentials available.");
      const check = await Promise.race([
        adapter.testConnection(credentials),
        new Promise<never>((_, reject) => {
          timer = setTimeout(() => reject(new Error("Timed out")), 8000);
        }),
      ]);
      return result(check.ok ? "connected" : "not_connected", check.detail);
    } catch {
      return result("unavailable", "Could not verify this connection. Try again later.");
    } finally {
      clearTimeout(timer);
    }
  }));
  return {
    headers: { "Cache-Control": "private, no-store" },
    body: {
      object: "connection_status_list", request_id: context.requestId, environment,
      data: results.map(r => snake({ ...r })),
      counts: {
        connected: results.filter(r => r.connected).length,
        // Preserve the original binary totals. Unavailable is a subset of not_connected.
        not_connected: results.filter(r => !r.connected).length,
        unavailable: results.filter(r => r.status === "unavailable").length,
      },
      generated_at: new Date().toISOString(),
    },
  };
});
