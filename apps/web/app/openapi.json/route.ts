import { DISCOVERY_HEADERS } from "../../lib/agent-discovery";
import { openApiDocument } from "../../lib/openapi";

export const dynamic = "force-dynamic";

/** The OpenAPI 3.1 description of the public REST API. */
export function GET() {
  return Response.json(openApiDocument(), { headers: DISCOVERY_HEADERS });
}
export function OPTIONS() { return new Response(null, { status: 204, headers: DISCOVERY_HEADERS }); }
