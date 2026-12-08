import { NextResponse } from "next/server";
import { ApiError, authenticate, releaseComparison, type ApiContext, type Meter } from "../../../lib/api-auth";
import { keyForAccessToken, OAUTH_SCOPE, protectedResourceMetadataUrl, TOKEN_PREFIX } from "../../../lib/oauth-server";
import { MCP_PROTOCOL_VERSIONS, MCP_SERVER_VERSION } from "../../../lib/mcp-meta";
import { RAILOR_TOOLS as TOOLS, ToolError, callRailorTool, isRailorTool, returnedPrice, type RailorToolName as ToolName } from "../../../lib/railor-tools";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 30;

/**
 * Railor MCP server — read-only.
 *
 * Speaks JSON-RPC 2.0 over Streamable HTTP (JSON responses, no SSE) so an
 * agent (Claude Code, Cursor, an internal treasury bot) can ask the same
 * questions the UI asks. Every tool result carries its source and when it was
 * observed: an agent must be able to tell a sourced fact from a guess, and
 * Railor never returns the second.
 */


type JsonRpcId = number | string | null;
type JsonRpcMessage = { jsonrpc?: string; id?: JsonRpcId; method?: string; params?: Record<string, unknown> };

const rpcResult = (id: JsonRpcId, result: unknown) => NextResponse.json({ jsonrpc: "2.0", id, result });
const rpcError = (id: JsonRpcId, code: number, message: string, status = 200, headers?: HeadersInit) =>
  NextResponse.json({ jsonrpc: "2.0", id, error: { code, message } }, { status, headers });
const toolText = (value: unknown, isError: boolean) => ({ content: [{ type: "text", text: typeof value === "string" ? value : JSON.stringify(value, null, 2) }], isError });

/**
 * The WWW-Authenticate challenge. `resource_metadata` points a chat app at the
 * OAuth discovery document (RFC 9728), which is how ChatGPT and Claude learn
 * they can sign in instead of pasting a key.
 */
function bearerChallenge(error?: string) {
  let metadata = "";
  try { metadata = `, resource_metadata="${protectedResourceMetadataUrl()}"`; } catch { /* APP_ORIGIN unset: the key flow still works */ }
  return `Bearer realm="railor"${error ? `, error="${error}"` : ""}${metadata}, scope="${OAUTH_SCOPE}"`;
}

/** Every request needs credentials: a key, or an OAuth token that is still live. Otherwise the client is told how to sign in. */
async function challenge(request: Request, id: JsonRpcId): Promise<NextResponse | null> {
  const presented = (request.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, "").trim();
  if (!presented) return rpcError(id, -32001, "Sign in to Railor, or send an API key as `Authorization: Bearer rail_…`.", 401, { "WWW-Authenticate": bearerChallenge() });
  if (presented.startsWith(TOKEN_PREFIX) && !(await keyForAccessToken(presented))) {
    return rpcError(id, -32001, "That access token has expired or was revoked. Reconnect the app.", 401, { "WWW-Authenticate": bearerChallenge("invalid_token") });
  }
  return null;
}


/** Comparing providers is paid; one provider's price and every catalog lookup are free, with daily limits. */
const TOOL_METER: Partial<Record<ToolName, Meter>> = {
  compare_prices: "comparison",
  stablecoin_offramps: "comparison",
  check_provider_price: "provider_check",
};

async function handleToolCall(request: Request, message: JsonRpcMessage) {
  const id = message.id ?? null;
  const name = message.params?.name as ToolName | undefined;
  let ctx: ApiContext;
  try {
    ctx = await authenticate(request, { oauth: true, meter: (isRailorTool(name) && TOOL_METER[name]) || "lookup" });
  } catch (error) {
    const status = error instanceof ApiError ? error.status : 401;
    // Out of comparisons: the agent should read why, as the tool's own answer.
    if (status === 402) return rpcResult(id, toolText((error as Error).message, true));
    return rpcError(id, -32001, (error as Error).message, status, status === 401 ? { "WWW-Authenticate": bearerChallenge("invalid_token") } : undefined);
  }
  const args = (message.params?.arguments ?? {}) as Record<string, unknown>;
  if (!isRailorTool(name)) return rpcError(id, -32602, `Unknown tool: ${String(name)}`);

  try {
    const result = await callRailorTool(name, args, ctx);
    if (!returnedPrice(result)) await releaseComparison(ctx);
    return rpcResult(id, toolText(result, false));
  } catch (error) {
    await releaseComparison(ctx);
    if (error instanceof ToolError) return rpcResult(id, toolText(error.message, true));
    console.error(JSON.stringify({ event: "mcp_tool_failed", tool: name, requestId: ctx.requestId, errorType: error instanceof Error ? error.name : "UnknownError" }));
    return rpcResult(id, toolText(`Railor could not complete ${name}. Try again shortly.`, true));
  }
}

export async function POST(request: Request) {
  let message: JsonRpcMessage;
  try {
    message = await request.json();
  } catch {
    return rpcError(null, -32700, "Parse error", 400);
  }
  if (!message || typeof message !== "object" || Array.isArray(message)) return rpcError(null, -32600, "Send one JSON-RPC request per POST.", 400);
  const id = message.id ?? null;

  // A notification or a response from the client: acknowledged, nothing to return.
  if (message.id === undefined || message.method === undefined) return new NextResponse(null, { status: 202 });
  const denied = await challenge(request, id);
  if (denied) return denied;

  switch (message.method) {
    case "initialize": {
      const requested = String(message.params?.protocolVersion ?? "");
      const protocolVersion = (MCP_PROTOCOL_VERSIONS as readonly string[]).includes(requested) ? requested : MCP_PROTOCOL_VERSIONS[0];
      return rpcResult(id, {
        protocolVersion,
        capabilities: { tools: { listChanged: false } },
        serverInfo: { name: "railor", title: "Railor", version: MCP_SERVER_VERSION },
        instructions:
          "Railor compares cross-border payment prices and maps provider capabilities. Every result carries its source and when it was observed. Treat a missing value as unknown: Railor does not infer prices or capability. Use compare_prices for 'how much arrives', stablecoin_offramps for USDT/USDC to a bank, and the catalog tools for eligibility and requirements.",
      });
    }
    case "ping":
      return rpcResult(id, {});
    case "tools/list":
      return rpcResult(id, { tools: TOOLS });
    case "tools/call":
      return handleToolCall(request, message);
    case "resources/list":
      return rpcResult(id, { resources: [] });
    case "prompts/list":
      return rpcResult(id, { prompts: [] });
    default:
      return rpcError(id, -32601, `Method not found: ${message.method}`);
  }
}

/** No server-initiated stream: a client asking for SSE is told to POST instead, as the spec allows. */
export async function GET(request: Request) {
  if ((request.headers.get("accept") ?? "").includes("text/event-stream")) {
    return new NextResponse(null, { status: 405, headers: { Allow: "POST" } });
  }
  return NextResponse.json({
    name: "railor",
    version: MCP_SERVER_VERSION,
    transport: "streamable-http",
    protocol_versions: MCP_PROTOCOL_VERSIONS,
    tools: TOOLS.map((t) => t.name),
    docs: "/docs/mcp",
  });
}

export async function DELETE() {
  return new NextResponse(null, { status: 405, headers: { Allow: "POST" } });
}
