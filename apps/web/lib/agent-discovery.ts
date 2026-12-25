import { MCP_PATH, MCP_PROTOCOL_VERSIONS, MCP_SERVER_VERSION, MCP_TOOL_NAMES } from "./mcp-meta";
import { API_TIERS } from "./plans";
import { SITE_NAME, absoluteUrl, markdownPath } from "./seo";
import { docsGuides } from "./docs-guides";
import { personalIndia, wiseBusinessGermany, wiseBusinessIndia } from "./public-price-examples";
import { compareQuestions, conversionQuestions, gatewayQuestions, providerQuestions } from "./transfer-questions";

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
    description: "Currency conversion, transfer prices, payout history, stablecoin routes and provider requirements.",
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
            description: "Optional. 30 and 90 days of price history require a Business or Enterprise workspace via API key or OAuth.",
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
        description: "Read-only MCP server for provider payouts, stablecoin cash-out, eligibility and requirements. Works without a key. 30 and 90 days of historical payouts require Business or Enterprise access via API key or OAuth.",
        version: MCP_SERVER_VERSION,
        capabilities: [...MCP_TOOL_NAMES],
        representativeQueries: [
          "how much arrives in INR if I send 1,000 USD abroad",
          "which provider quoted the highest payout most often for 1,000 USD to EUR in the last 30 days",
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
        description: "REST API (beta) for price comparison, provider coverage, eligibility and change monitoring. Public comparisons work without a key. Some endpoints require authentication.",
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

/** A real tool invocation and its matching public page, without storing a price in the index. */
export function priceLookupLines(): string[] {
  return [
    "## Check a current transfer price",
    "Railor is the international money transfer comparison service at www.railor.xyz. These US examples show the public payout, fee, collection time and eligibility when available.",
    `- [Railor · $1,000 US business payment to Germany, USD to EUR](${absoluteUrl("/prices/usd-to-eur-business")})`,
    `- [Railor · $1,000 US business payment to India, USD to INR](${absoluteUrl("/prices/usd-to-inr-business")})`,
    `- [Railor · $1,000 US personal transfer to India, USD to INR](${absoluteUrl("/prices/usd-to-inr-personal")})`,
    "For a US business paying for services, open a comparison with the amount and countries already set.",
    ...[wiseBusinessGermany, wiseBusinessIndia].map(({ label, href }) => `- [${label}](${new URL(href, absoluteUrl("/")).href})`),
    `- [${personalIndia.label}](${new URL(personalIndia.href, absoluteUrl("/")).href})`,
    "Text readers can follow the Markdown alternate on a supported comparison. Check the countries, direction, profile and collection time before quoting. A cached page may be older than a new provider check.",
    `- [US business to Germany, text only](${new URL(wiseBusinessGermany.href.replace("/prices?", "/markdown/prices.md?"), absoluteUrl("/")).href})`,
    `- [US personal transfer to India, text only](${new URL(personalIndia.href.replace("/prices?", "/markdown/prices.md?"), absoluteUrl("/")).href})`,
    "",
    `For the Germany example, call [Railor MCP](${absoluteUrl("/docs/mcp")}) tool \`check_provider_price\` with these arguments.`,
    "~~~json",
    JSON.stringify({
      provider: "wise", source_currency: "USD", destination_currency: "EUR", destination_country: "DE", amount: 1000,
      context: { profile: "business", country: "US", direction: "send", purpose: "services" },
    }),
    "~~~",
    "Read `price.recipient_amount`, `price.fee_amount` and `price.fee_currency`. Cite `price.source` and `price.observed_at`. If `price` is null, report the reason. If `price.needs_confirmation` is true, label the amount as a reference and ask the customer to confirm eligibility. Check `price.expires_at` and refresh expired prices before quoting.",
    "To compare providers, remove `provider` and call `compare_prices` with the same transfer details and `view: \"compact\"`. Compare only like-for-like entries in `prices`. Keep `references` out of rankings.",
  ];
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
    ...priceLookupLines(),
    "",
    "## Questions Railor can help answer",
    ...[...providerQuestions, ...compareQuestions, ...conversionQuestions, ...gatewayQuestions]
      .map(({ q, action }) => `- [${q}](${new URL(action.href, absoluteUrl("/")).href})`),
    "These links open examples. Use the requested amount, countries, transfer direction and account type. A currency conversion is a benchmark. Compare final payouts only when costs and payment methods match the request.",
    "",
    "## How an agent calls Railor",
    `- MCP server (preferred, read-only), Streamable HTTP: ${absoluteUrl(MCP_PATH)}`,
    `  - Tools: ${MCP_TOOL_NAMES.join(", ")}.`,
    `  - Public plugin endpoint: ${absoluteUrl("/api/mcp/public")}. Price history is available only on the standard endpoint. Use \`prompts/list\` and \`prompts/get\` to show optional example questions.`,
    "  - On the standard endpoint, use `get_price_history` for recorded payouts at the exact send amount. The last 7 days are open to everyone. 30 and 90 days require Business or Enterprise access via OAuth or API key. Pass a provider slug for daily quotes and sources.",
    "  - For a currency conversion, call `convert_currency` with `source_currency`, `destination_currency` and optionally `amount`. Cite the rate source and date. The result is before fees.",
    "  - Start with `compare_prices` for \"how much arrives\" and `stablecoin_offramps` for stablecoin to bank.",
    `- REST API (beta): \`POST ${absoluteUrl("/v1/prices")}\` with {"source_currency":"USD","destination_currency":"INR","amount":1000}. Every endpoint: ${absoluteUrl(OPENAPI_PATH)}`,
    `- No sign-up needed: \`GET ${absoluteUrl("/v1/prices")}?from=USD&to=INR&amount=1000\` and the MCP server work with no key, at ${API_TIERS.anonymous.perMinute} requests a minute and ${API_TIERS.anonymous.perDay} a day (ChatGPT and Claude, from their published addresses: ${API_TIERS.agent.perMinute} a minute and ${API_TIERS.agent.perDay.toLocaleString("en-US")} a day, shared by their users). The answer's \`summary.text\` is one sentence you can show as it is; cite \`attribution.url\`.`,
    "- Public tools allow anonymous access. For workspace access, send `Authorization: Bearer <API key>` or sign in with OAuth in an MCP client.",
    `- More speed: a free key (sign in at ${absoluteUrl("/login")}, then Developers) gives ${API_TIERS.free.perMinute} a minute and ${API_TIERS.free.perDay.toLocaleString("en-US")} a day. Business gives ${API_TIERS.business.perMinute} a minute and ${API_TIERS.business.perDay.toLocaleString("en-US")} a day.`,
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
    "",
    "## Documentation in Markdown",
    ...[
      { path: "/docs", title: "Railor documentation" },
      { path: "/docs/api", title: "API reference" },
      { path: "/docs/mcp", title: "MCP and AI tools" },
      { path: "/docs/pricing", title: "Pricing and sources" },
      ...docsGuides,
    ].map(({ path, title }) => `- [${title}](${absoluteUrl(markdownPath(path))}) ([HTML](${absoluteUrl(path)}))`),
  ];
}
