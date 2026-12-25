/**
 * Facts about the MCP server that more than one place states: the server itself
 * (app/api/mcp) and the discovery documents that point agents at it. Kept here so
 * they can't drift apart.
 */
export const MCP_PATH = "/api/mcp";

/** Newest first. The client's version is echoed when supported; otherwise the newest. */
export const MCP_PROTOCOL_VERSIONS = ["2025-06-18", "2025-03-26", "2024-11-05"] as const;

export const MCP_SERVER_VERSION = "0.6.0";

/** The tools `tools/list` returns, in the same order (lib/agent-discovery.test.ts holds them to it). */
export const MCP_TOOL_NAMES = [
  "compare_prices",
  "stablecoin_offramps",
  "check_provider_price",
  "search_corridors",
  "check_eligibility",
  "search_providers",
  "compare_providers",
  "get_provider_capabilities",
  "get_provider_changes",
  "get_kyb_requirements",
  "get_supported_countries",
  "get_supported_currencies",
  "convert_currency",
  "get_price_history",
] as const;
