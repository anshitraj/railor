import { DocsHeader } from "../../../../components/docs/docs-header";
import { Step } from "../../../../components/docs/guide";
import { Screen } from "../../../../components/docs/screens";
import { Snippet } from "../../../../components/docs/snippet";
import { pageMetadata, siteOrigin } from "../../../../lib/seo";
import { API_TIERS } from "../../../../lib/plans";
export const metadata = pageMetadata({
  markdown: true,
  title: "MCP Server for Payment & FX Agents",
  description: "Connect AI agents to Railor's live currency price comparisons, stablecoin off-ramps, corridor eligibility and KYC documentation over MCP.",
  path: "/docs/mcp",
});
export const dynamic = "force-dynamic";

const TOOLS: Array<[string, string]> = [
  ["compare_prices", "What arrives through each provider for an amount, with each number labelled and sourced."],
  ["stablecoin_offramps", "Find routes from USDT or USDC to a bank account."],
  ["check_provider_price", "Get a quote for a single provider."],
  ["search_corridors", "Evaluate every mapped provider against a corridor."],
  ["check_eligibility", "Ask about one provider and get the reason, not just a verdict."],
  ["search_providers", "List providers filtered by product, asset or network."],
  ["compare_providers", "Line up 2–4 providers on the same capability rows."],
  ["get_provider_capabilities", "Full normalized capability set with evidence."],
  ["get_provider_changes", "Detected changes with review status."],
  ["get_kyb_requirements", "Normalized onboarding requirements."],
  ["get_supported_countries", "Countries indexed by Railor."],
  ["get_supported_currencies", "Fiat currencies and stablecoins indexed by Railor."],
];


export default function McpDocs() {
  const base = siteOrigin();
  return <>
    <DocsHeader eyebrow="Developers" title="MCP & AI tools">
      Connect an assistant to Railor with the Model Context Protocol (MCP). Ask it to check prices, provider coverage and requirements. These tools are read-only.
    </DocsHeader>
    <Step n={1} title="Choose a client" id="client">
      <p>Open <a href="/app/developers/ai">Developers → MCP &amp; AI tools</a> and select your assistant. The guided setup prepares a live workspace key when you continue. For public access without a key, use the manual setup below.</p>
      <Screen name="ai" eager>Choose the client where you want to use Railor. The next screen shows its connection steps.</Screen>
    </Step>
    <Step n={2} title="Connect to Railor" id="install">
      <p>For manual setup, use <code>{base}/api/mcp</code> as the HTTP server URL. Choose the configuration format for your client.</p>
      <Snippet variants={[
        { language:"claude", label:"Claude Code", code:`claude mcp add --transport http railor ${base}/api/mcp` },
        { language:"bash", label:"Codex", code:`codex mcp add railor --url ${base}/api/mcp` },
        { language:"json", label:"mcp.json", code:JSON.stringify({mcpServers:{railor:{url: base + "/api/mcp"}}}, null, 2) },
        { language:"json", label:"Antigravity", code:JSON.stringify({mcpServers:{railor:{serverUrl: base + "/api/mcp"}}}, null, 2) },
      ]} />
      <p>Public network limits are {API_TIERS.anonymous.perMinute} requests per minute and {API_TIERS.anonymous.perDay} per day. Supported shared assistant networks have separate <a href="/docs/api#limits">rate limits</a>.</p>
    </Step>
    <Step n={3} title="Try a question" id="ask-your-agent">
      <blockquote className="manual-note">Which providers support a business in India sending USDC on Base to an AED account in the UAE? Show each source, verification date and any outstanding checks.</blockquote>
      <p>Check that the answer distinguishes confirmed routes from those that need more information. Ask for the underlying evidence when a source is missing.</p>
    </Step>
    <Step title="Sign in with OAuth" id="oauth">
      <p>If your client supports bearer authentication, it can also send <code>Authorization: Bearer &lt;API key&gt;</code> using its private credential setting. Keep the key out of chat messages and shared configuration.</p>
      <p>For a client that supports OAuth, add the server URL as a custom connector. Choose OAuth, sign in to Railor and review the requested access. Clients that support dynamic registration can leave the client ID and secret blank.</p>
      <details className="manual-more">
        <summary>OAuth metadata for client developers</summary>
        <p>Resource metadata <code>{base}/.well-known/oauth-protected-resource/api/mcp</code></p>
        <p>Authorization server <code>{base}/.well-known/oauth-authorization-server</code></p>
        <p>Registration <code>{base}/oauth/register</code></p>
        <p>Railor also accepts client ID metadata documents. For a public comparison in ChatGPT or Claude, choose no authentication. Signing in applies your workspace limits.</p>
        <p>Use PKCE (S256) and the <code>prices:read</code> scope. Access tokens last one hour. Refresh tokens rotate on use.</p>
      </details>
    </Step>
    <Step title="Available tools" id="tools">
      <dl className="manual-terms">{TOOLS.map(([name, summary]) =>
        <div key={name}><dt><code>{name}</code></dt><dd>{summary}</dd></div>)}</dl>
    </Step>
  </>;
}
