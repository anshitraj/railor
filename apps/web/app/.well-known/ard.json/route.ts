import { DISCOVERY_HEADERS, ardManifest } from "../../../lib/agent-discovery";

export const dynamic = "force-dynamic";

/** ARD v0.91: where agents look to learn what this domain offers them. */
export function GET() {
  return Response.json(ardManifest(), { headers: DISCOVERY_HEADERS });
}
export function OPTIONS() { return new Response(null, { status: 204, headers: DISCOVERY_HEADERS }); }
