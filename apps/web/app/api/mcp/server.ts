import { NextResponse } from "next/server";
import { MCP_PROMPTS, mcpPrompt } from "../../../lib/mcp-prompts";
import { ApiError, authenticate, recordUsage, type PublicApiContext } from "../../../lib/api-auth";
import { keyForAccessToken, OAUTH_SCOPE, protectedResourceMetadataUrl, TOKEN_PREFIX } from "../../../lib/oauth-server";
import { MCP_PROTOCOL_VERSIONS, MCP_SERVER_VERSION } from "../../../lib/mcp-meta";
import { RAILOR_TOOLS, ToolError, callRailorTool, isRailorTool, type RailorToolName } from "../../../lib/railor-tools";
import { getPriceHistory, historyNeedsSignIn, priceHistoryTool } from "../../../lib/mcp-price-history";
import { HISTORY_CHART_HTML, HISTORY_CHART_META, HISTORY_CHART_MIME, HISTORY_CHART_URI, historyChartResource } from "../../../lib/mcp-history-chart";
import { withProviderLinks } from "../../../lib/mcp-provider-links";

// Only MCP clients choose a response view. The in-app agent formats the full
// result itself and relies on its benchmarks and compliance details.
const TOOLS = [...RAILOR_TOOLS.map(tool => tool.name === "compare_prices" ? {
  ...tool,
  description: "Which payment provider delivers the most for this amount? Compare payouts, fees and transfer times for the same sender or recipient. Use view=compact with customer context. Only compare prices, never rank references. Published prices are calculated estimates. Use view=full for fee details, offers and account requirements.",
  inputSchema: {
    ...tool.inputSchema,
    properties: {
      ...tool.inputSchema.properties,
      view: {
        type: "string", enum: ["compact", "full"], default: "full",
        description: "Compact shows up to eight current quotes, eight totals from published fees and eight unranked references. Full returns all available details.",
      },
    },
  },
} : tool), priceHistoryTool] as const;

// Review new tools before exposing them on the anonymous plugin endpoint.
const PUBLIC_NAMES = new Set<string>([
  "compare_prices", "stablecoin_offramps", "check_provider_price",
  "search_corridors", "check_eligibility", "search_providers", "compare_providers",
  "get_provider_capabilities", "get_provider_changes", "get_kyb_requirements",
  "get_supported_countries", "get_supported_currencies", "convert_currency",
] satisfies RailorToolName[]);
const securitySchemes = [{ type: "noauth" }] as const;
const PUBLIC_TOOLS = TOOLS.filter(tool => PUBLIC_NAMES.has(tool.name))
  .map(tool => ({ ...tool, securitySchemes, _meta: { securitySchemes } }));

type Endpoint = "standard" | "public";

/** Tool arguments are a few hundred bytes. The middleware checks a declared length; this also covers a body sent without one. */
const MAX_BODY_BYTES = 64 * 1024;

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
const toolText = (value: unknown, isError: boolean) => ({ content: [{ type: "text", text: typeof value === "string" ? value : JSON.stringify(value) }], isError });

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

/**
 * Tools allow anonymous access. Price history beyond 7 days checks the authenticated
 * workspace tier at call time. Challenge expired OAuth tokens so clients can reconnect.
 */
async function challenge(request: Request, id: JsonRpcId): Promise<NextResponse | null> {
  const presented = (request.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, "").trim();
  if (presented.startsWith(TOKEN_PREFIX) && !(await keyForAccessToken(presented))) {
    return rpcError(id, -32001, "That access token has expired or was revoked. Reconnect the app.", 401, { "WWW-Authenticate": bearerChallenge("invalid_token") });
  }
  return null;
}

async function handleToolCall(request: Request, message: JsonRpcMessage, endpoint: Endpoint) {
  const id = message.id ?? null;
  const name = message.params?.name;
  const publicOnly = endpoint === "public";
  if (publicOnly && (typeof name !== "string" || !PUBLIC_NAMES.has(name))) {
    return rpcError(id, -32602, "Unknown public tool.");
  }
  let ctx: PublicApiContext;
  try {
    if (publicOnly) {
      // Use the same network allowance as anonymous MCP without ever passing
      // credentials, cookies, query parameters or a workspace to the tool.
      const headers = new Headers();
      const chain = request.headers.get("x-forwarded-for");
      if (chain) headers.set("x-forwarded-for", chain);
      ctx = await authenticate(new Request(new URL("/", request.url), { headers }), { anonymous: true });
    } else {
      ctx = await authenticate(request, { oauth: true, anonymous: true });
    }
  } catch (error) {
    if (publicOnly) {
      if (error instanceof ApiError && error.status === 429) {
        const wait = error.headers?.["Retry-After"];
        return rpcResult(id, toolText(wait ? `Request limit reached. Retry in ${wait} seconds.` : "Request limit reached. Try again later.", true));
      }
      return rpcResult(id, toolText("Public tools are temporarily unavailable. Try again later.", true));
    }
    const status = error instanceof ApiError ? error.status : 401;
    // Over the limit: the agent should read why, and how to get more, as the tool's own answer.
    if (status === 429) return rpcResult(id, toolText((error as Error).message, true));
    return rpcError(id, -32001, (error as Error).message, status, status === 401 ? { "WWW-Authenticate": bearerChallenge("invalid_token") } : undefined);
  }
  const args = (message.params?.arguments ?? {}) as Record<string, unknown>;
  if (name !== priceHistoryTool.name && !isRailorTool(name)) return rpcError(id, -32602, `Unknown tool: ${String(name)}`);
  // Let clients discover and use public tools before asking for workspace consent.
  if (name === priceHistoryTool.name && historyNeedsSignIn(args, ctx.tier)) {
    return rpcError(id, -32001, "Sign in to a Business or Enterprise Railor workspace for 30 or 90 days of price history, or set days to 7.", 401,
      { "WWW-Authenticate": bearerChallenge() });
  }

  const started = Date.now();
  const used = (status: number) => recordUsage(ctx, `mcp:${name}`, "POST", status, Date.now() - started);
  try {
    if (name === priceHistoryTool.name) {
      const { answer, chart } = await getPriceHistory(args, ctx);
      await used(200);
      return rpcResult(id, { ...toolText(answer, false), _meta: { [HISTORY_CHART_META]: chart } });
    }
    const result = await callRailorTool(name, args, publicOnly
      ? { organizationId: null, paidWork: false }
      : { organizationId: ctx.organizationId, paidWork: ctx.verifiedChecks });
    await used(200);
    return rpcResult(id, toolText(withProviderLinks(name, result), false));
  } catch (error) {
    await used(error instanceof ToolError ? 400 : 500);
    if (error instanceof ToolError) return rpcResult(id, toolText(error.message, true));
    console.error(JSON.stringify({ event: "mcp_tool_failed", tool: name, requestId: ctx.requestId, errorType: error instanceof Error ? error.name : "UnknownError" }));
    return rpcResult(id, toolText(`Railor could not complete ${name}. Try again shortly.`, true));
  }
}

export async function mcpPost(request: Request, endpoint: Endpoint) {
  let message: JsonRpcMessage;
  try {
    const body = await request.text();
    if (Buffer.byteLength(body) > MAX_BODY_BYTES) return rpcError(null, -32600, "Request too large.", 413);
    message = JSON.parse(body);
  } catch {
    return rpcError(null, -32700, "Parse error", 400);
  }
  if (!message || typeof message !== "object" || Array.isArray(message)) return rpcError(null, -32600, "Send one JSON-RPC request per POST.", 400);
  const id = message.id ?? null;

  // A notification or a response from the client: acknowledged, nothing to return.
  if (message.id === undefined || message.method === undefined) return new NextResponse(null, { status: 202 });
  const denied = endpoint === "standard" && await challenge(request, id);
  if (denied) return denied;

  switch (message.method) {
    case "initialize": {
      const requested = String(message.params?.protocolVersion ?? "");
      const protocolVersion = (MCP_PROTOCOL_VERSIONS as readonly string[]).includes(requested) ? requested : MCP_PROTOCOL_VERSIONS[0];
      return rpcResult(id, {
        protocolVersion,
        capabilities: { tools: { listChanged: false }, prompts: { listChanged: false }, ...(endpoint === "public" ? {} : { resources: { listChanged: false } }) },
        serverInfo: { name: "railor", title: "Railor", version: MCP_SERVER_VERSION },
        instructions: endpoint === "public"
          ? "Use convert_currency to check exchange rates and amounts before fees. Compare public transfer prices with compare_prices using view=compact and customer context. Use view=full for details. Cite the source and collection time. Compare published_prices only with each other. These estimates use published fees. Keep unconfirmed references out of rankings. Missing values are unknown."
          : "Railor compares cross-border payment prices and maps provider capabilities. Use convert_currency for conversions before fees. Cite the source and observation time. Treat missing values as unknown. Start with compare_prices using view=compact and customer context for current payouts. Compare published_prices only with each other. These estimates use published fees. Label references as unconfirmed and never rank them. Use view=full for details, get_price_history for recorded payouts over the last 7 days for everyone or 30 and 90 days for Business or Enterprise workspaces, stablecoin_offramps for USDT/USDC to a bank, and the catalog tools for eligibility and requirements.",
      });
    }
    case "ping":
      return rpcResult(id, {});
    case "tools/list":
      return rpcResult(id, { tools: endpoint === "public" ? PUBLIC_TOOLS : TOOLS });
    case "tools/call":
      return handleToolCall(request, message, endpoint);
    case "resources/list":
      return rpcResult(id, { resources: endpoint === "public" ? [] : [historyChartResource] });
    case "resources/read":
      // The chart belongs to price history, which the public endpoint leaves out.
      if (endpoint === "public" || message.params?.uri !== HISTORY_CHART_URI) return rpcError(id, -32002, "Resource not found");
      return rpcResult(id, { contents: [{ uri: HISTORY_CHART_URI, mimeType: HISTORY_CHART_MIME, text: HISTORY_CHART_HTML, _meta: { ui: { prefersBorder: true } } }] });
    case "prompts/list":
      return rpcResult(id, { prompts: MCP_PROMPTS });
    case "prompts/get": {
      const prompt = mcpPrompt(message.params);
      return prompt ? rpcResult(id, prompt) : rpcError(id, -32602, "Unknown prompt or invalid arguments.");
    }
    default:
      return rpcError(id, -32601, `Method not found: ${message.method}`);
  }
}

/** No server-initiated stream: a client asking for SSE is told to POST instead, as the spec allows. */
export async function mcpGet(request: Request, endpoint: Endpoint) {
  if ((request.headers.get("accept") ?? "").includes("text/event-stream")) {
    return new NextResponse(null, { status: 405, headers: { Allow: "POST" } });
  }
  return NextResponse.json({
    name: "railor",
    version: MCP_SERVER_VERSION,
    transport: "streamable-http",
    protocol_versions: MCP_PROTOCOL_VERSIONS,
    prompts: MCP_PROMPTS.map(prompt => prompt.name),
    tools: (endpoint === "public" ? PUBLIC_TOOLS : TOOLS).map((t) => t.name),
    docs: "/docs/mcp",
  });
}

export async function mcpDelete() {
  return new NextResponse(null, { status: 405, headers: { Allow: "POST" } });
}
