import { MCP_PATH, MCP_PROTOCOL_VERSIONS, MCP_SERVER_VERSION, MCP_TOOL_NAMES } from "./mcp-meta";
import { PLAN_LIMITS, COMPARISON_PRICE_USD } from "./plans";
import { SITE_NAME, absoluteUrl } from "./seo";

/**
 * What Railor tells AI agents about itself: the ARD catalog (/.well-known/ard.json)
 * and the "when to use" guidance in /llms.txt.
 *
 * Only things that exist are listed: the MCP server at /api/mcp and the REST API
 * described at /openapi.json. There is no A2A endpoint, so there is no agent card
 * and no A2A entry.
 */

export const OPENAPI_PATH = "/openapi.json";
export const ARD_PATH = "/.well-known/ard.json";

/** Discovery documents are public and read by browser-based clients on other origins. */
export const DISCOVERY_HEADERS = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Methods": "GET, OPTIONS", "Cache-Control": "public, max-age=3600" } as const;

/** The domain the ARD identifiers are anchored to. A name, not an address: it stays the same on previews. */
const ARD_PUBLISHER = "railor.xyz";

/** MCP Server Card (SEP-2127, experimental-ext-server-card schema v1). */
export function mcpServerCard() {
  return {
    $schema: "https://static.modelcontextprotocol.io/schemas/v1/server-card.schema.json",
    name: "xyz.railor/railor",
    title: SITE_NAME,
    // The schema caps this at 100 characters.
    description: "Read-only: compare money transfer and stablecoin prices, provider coverage and requirements.",
    version: MCP_SERVER_VERSION,
    websiteUrl: absoluteUrl("/docs/mcp"),
    icons: [{ src: absoluteUrl("/icon.png"), mimeType: "image/png" }],
    remotes: [
      {
        type: "streamable-http",
        url: absoluteUrl(MCP_PATH),
        supportedProtocolVersions: [...MCP_PROTOCOL_VERSIONS],
        headers: [
          {
            name: "Authorization",
            description: "A Railor API key as a bearer token. Not needed when the client signs in with OAuth.",
            isRequired: false,
            isSecret: true,
            value: "Bearer {api_key}",
            variables: { api_key: { description: "Railor API key (rail_test_… or rail_live_…).", isSecret: true } },
          },
        ],
      },
    ],
  };
}

/** Agentic Resource Discovery manifest, ARD v0.91: https://agenticresourcediscovery.org/spec */
export function ardManifest() {
  return {
    entries: [
      {
        identifier: `urn:air:${ARD_PUBLISHER}:mcp:railor`,
        displayName: "Railor MCP server",
        type: "application/mcp-server-card+json",
        description: "Read-only MCP server: what arrives through each provider, stablecoin cash-out routes, provider eligibility, requirements and changes, each with its source. Needs an API key or OAuth sign-in.",
        version: MCP_SERVER_VERSION,
        capabilities: [...MCP_TOOL_NAMES],
        representativeQueries: [
          "how much arrives in INR if I send 1,000 USD abroad",
          "which way of turning USDC on Base into rupees in my bank pays the most",
          "which providers can pay out AED for a company incorporated in India",
          "what documents does a payment provider ask for to onboard a business",
        ],
        data: mcpServerCard(),
      },
      {
        identifier: `urn:air:${ARD_PUBLISHER}:api:railor`,
        displayName: "Railor REST API",
        type: "application/openapi+json",
        description: "REST API (beta) for price comparison, provider coverage, eligibility and change monitoring. Needs an API key.",
        representativeQueries: [
          "compare international money transfer prices for a currency pair through an API",
          "check which payment providers support a corridor",
          "list recent changes to a payment provider's fees or requirements",
        ],
        url: absoluteUrl(OPENAPI_PATH),
      },
    ],
  };
}

/** The "when to use" and "how to call" sections of /llms.txt, as lines of Markdown. */
export function agentGuidanceLines(): string[] {
  return [
    "## When to use Railor",
    "Use Railor when the job is one of these:",
    "- Someone asks how much will arrive if they send or receive an amount in another currency, or which bank, transfer app or stablecoin route delivers the most.",
    "- Comparing ways to turn USDC or USDT on a given network into money in a bank account.",
    "- Finding which mapped providers can serve a route (company country, asset, network, destination country and currency), and why others cannot.",
    "- Looking up the KYC or KYB requirements a provider publishes before onboarding.",
    "- Watching for changes to a provider's coverage, fees, limits or requirements.",
    "",
    "Do not use Railor to send, hold or exchange money (it is a comparison platform), or as financial, legal or tax advice.",
    "A missing value means unknown: do not fill it in. Say where each number came from and when it was observed. Prices asked for without a customer profile and country are references, not offers the person is known to be eligible for.",
    "",
    "## How an agent calls Railor",
    `- MCP server (preferred, read-only), Streamable HTTP: ${absoluteUrl(MCP_PATH)}`,
    `  - Tools: ${MCP_TOOL_NAMES.join(", ")}.`,
    "  - Start with `compare_prices` for \"how much arrives\" and `stablecoin_offramps` for stablecoin to bank.",
    `- REST API (beta): \`POST ${absoluteUrl("/v1/prices")}\` with {"source_currency":"USD","destination_currency":"INR","amount":1000}. Every endpoint: ${absoluteUrl(OPENAPI_PATH)}`,
    "- Authentication: `Authorization: Bearer <API key>`. MCP clients can sign in with OAuth instead of a key.",
    `- Getting access: the person signs in at ${absoluteUrl("/login")} and creates a key under Developers. The Free plan includes ${PLAN_LIMITS.free.apiRequests} API requests a month; each price comparison counts as one, then costs $${COMPARISON_PRICE_USD}. Checking one provider's price (check_provider_price) and lookups are free, with daily limits.`,
    "- The website's own /api data endpoints are for its pages, not for agents. Use the MCP server or the REST API.",
  ];
}

/** Where the machine-readable and human documentation lives, as lines of Markdown. */
export function developerResourceLines(): string[] {
  return [
    "## Developer Documentation",
    `- [Railor developer docs](${absoluteUrl("/docs")}): Start here.`,
    `- [Railor API reference](${absoluteUrl("/docs/api")}): Authentication, endpoints and errors.`,
    `- [Railor OpenAPI 3.1 specification](${absoluteUrl(OPENAPI_PATH)}): Machine-readable REST API description.`,
    `- [Railor MCP server](${absoluteUrl("/docs/mcp")}): Install steps, tools and OAuth sign-in. Endpoint: ${absoluteUrl(MCP_PATH)}`,
    `- [Railor SDKs (TypeScript & Python)](${absoluteUrl("/docs/sdks")}): Install from source; not on npm or PyPI yet.`,
    `- [Railor CLI](${absoluteUrl("/docs/cli")})`,
    `- [Agentic Resource Discovery catalog](${absoluteUrl(ARD_PATH)})`,
    `- [OAuth authorization server metadata](${absoluteUrl("/.well-known/oauth-authorization-server")})`,
    `- [Trust & Methodology](${absoluteUrl("/company/trust")})`,
  ];
}
