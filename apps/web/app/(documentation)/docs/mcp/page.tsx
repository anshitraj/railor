import { MCP_PROMPTS } from "../../../../lib/mcp-prompts";
import { DocsHeader } from "../../../../components/docs/docs-header";
import { Step } from "../../../../components/docs/guide";
import { Screen } from "../../../../components/docs/screens";
import { Snippet } from "../../../../components/docs/snippet";
import { pageMetadata, siteOrigin } from "../../../../lib/seo";
import { API_TIERS } from "../../../../lib/plans";
import { clientConfig, cursorInstallUrl } from "../../../../lib/developer-setup";
import { personalIndia, wiseBusinessGermany, wiseBusinessIndia } from "../../../../lib/public-price-examples";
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
  ["get_provider_changes", "Reviewed changes and edited provider pages, newest first."],
  ["get_kyb_requirements", "Normalized onboarding requirements."],
  ["get_supported_countries", "Countries indexed by Railor."],
  ["get_supported_currencies", "Fiat currencies and stablecoins indexed by Railor."],
  ["convert_currency", "Convert an amount before fees, with a source and timestamp. Omit the amount to check one unit."],
  ["get_price_history", "Historical payouts, gaps to mid-market and a chart. 7 days for everyone, 30 and 90 days for Business and Enterprise workspaces."],
];


export default function McpDocs() {
  const base = siteOrigin();
  return <>
    <DocsHeader eyebrow="Developers" title="MCP & AI tools">
      Connect an assistant to Railor with the Model Context Protocol (MCP). Ask it to check prices, provider coverage and requirements. These tools are read-only.
    </DocsHeader>
    <Step n={1} title="Choose a client" id="client">
      <p>Open <a href="/app/developers/ai">Developers → MCP &amp; AI tools</a> and select your assistant for workspace access. For public access without a key, use the manual setup below. See <a href="#cursor">Cursor</a> or <a href="#gemini">Google Gemini and Gemini CLI</a> for client instructions.</p>
      <Screen name="ai" eager>Choose the client where you want to use Railor. The next screen shows its connection steps.</Screen>
    </Step>
    <Step n={2} title="Connect to Railor" id="install">
      <p>For manual setup, use <code>{base}/api/mcp</code> as the HTTP server URL. Choose the configuration format for your client.</p>
      <Snippet variants={[
        { language:"claude", label:"Claude Code", code:`claude mcp add --transport http railor ${base}/api/mcp` },
        { language:"bash", label:"Codex", code:`codex mcp add railor --url ${base}/api/mcp` },
        { language:"json", label:"mcp.json", code:JSON.stringify({mcpServers:{railor:{url: base + "/api/mcp"}}}, null, 2) },
        { language:"json", label:"Cursor", code:JSON.stringify(clientConfig("Cursor", base), null, 2) },
        { language:"json", label:"Gemini CLI", code:JSON.stringify(clientConfig("Gemini CLI", base), null, 2) },
        { language:"json", label:"Antigravity", code:JSON.stringify({mcpServers:{railor:{serverUrl: base + "/api/mcp"}}}, null, 2) },
      ]} />
      <p>Public network limits are {API_TIERS.anonymous.perMinute} requests per minute and {API_TIERS.anonymous.perDay} per day. Supported shared assistant networks have separate <a href="/docs/api#limits">rate limits</a>.</p>
    </Step>
    <Step n={3} title="Try a question" id="ask-your-agent">
      <ul>{MCP_PROMPTS.slice(0, 3).map(prompt => <li key={prompt.name}>{prompt.description}</li>)}</ul>
      <p>Clients with a prompt menu can call <code>prompts/list</code> for all {MCP_PROMPTS.length} examples.
        Use <code>prompts/get</code> to open one. Where supported, set <code>amount</code> to a decimal string such as <code>125.50</code>.</p>
      <p>The public plugin endpoint at <code>{base}/api/mcp/public</code> ignores credentials and omits the history tool. Use <code>{base}/api/mcp</code> for the free seven-day history.</p>
      <blockquote className="manual-note">Which providers support a business in India sending USDC on Base to an AED account in the UAE? Show each source, verification date and any outstanding checks.</blockquote>
      <p>Check that the answer distinguishes confirmed routes from those that need more information. Ask for the underlying evidence when a source is missing.</p>
    </Step>
    <Step title="Current transfer prices" id="current-prices">
      <p>Open a live comparison to check the payout, fee and collection time for a transfer from the US.</p>
      <ul>
        {[personalIndia, wiseBusinessGermany, wiseBusinessIndia].map(example => (
          <li key={example.href}><a href={example.href}>{example.label}</a></li>
        ))}
      </ul>
      <p>For a conversion such as “How much is £500 in euros?”, call <code>convert_currency</code> with
        {" "}<code>source_currency</code> GBP, <code>destination_currency</code> EUR and <code>amount</code> 500.
        The result excludes fees. For a daily rate, <code>published_on</code> gives the date of the rate, and <code>observed_at</code> records when Railor read it.</p>
      <p>Use <code>compare_prices</code> with <code>view</code> set to <code>compact</code> for a short response. Include the sender or recipient profile to check which prices apply.</p>
      <Snippet variants={[{ language: "json", label: "Tool arguments", code: JSON.stringify({
        source_currency: "USD", destination_currency: "EUR", destination_country: "DE", amount: 1000,
        context: { profile: "business", country: "US", direction: "send", purpose: "services" },
        view: "compact",
      }, null, 2) }]} />
      <p><code>prices</code> lists up to eight comparable payouts, highest first. <code>published_prices</code> lists up to eight totals worked out from published fees, so compare those only with each other. <code>references</code> lists up to eight public estimates in alphabetical order. Keep them out of rankings and confirm eligibility with the provider. Without a profile you get references only.</p>
      <p>Check each source, observation time and payment method. Set <code>fresh</code> to <code>true</code> to request a new check. For promotional terms, partial prices and full provider details, set <code>view</code> to <code>full</code> or omit it.</p>
      <p><code>provider_url</code> opens the provider through Railor. Railor may earn a commission if someone signs up. Prices and their order never depend on it.</p>
    </Step>
    <Step title="Cursor" id="cursor">
      <p><a href={cursorInstallUrl(base)}>Install Railor in Cursor</a> and review the server URL. To install manually, merge the Cursor configuration above into <code>~/.cursor/mcp.json</code> or your project’s <code>.cursor/mcp.json</code>.</p>
      <p>Enable Railor in MCP settings. In Agent chat, ask for a USD to EUR comparison and check the source links. The <a href="https://github.com/anshitraj/railor/tree/main/integrations/cursor-plugin">Cursor plugin</a> contains the same server configuration.</p>
    </Step>
    <Step title="Google Gemini and Gemini CLI" id="gemini">
      <p>In <a href="https://gemini.google.com/app">Gemini on the web</a>, open Settings → Connected Apps → Custom apps → Add a custom app. Paste <code>{base}/api/mcp</code> and choose Next. Leave advanced credentials blank. Approve sign-in if prompted, then select Railor with <code>@</code> in chat.</p>
      <p>If your account lacks <a href="https://support.google.com/gemini/answer/17209137">Google’s custom apps feature</a>, use Gemini CLI. Merge the Gemini CLI configuration above into <code>~/.gemini/settings.json</code> or run the command below. Restart the CLI and use <code>/mcp list</code> to check the connection.</p>
      <Snippet variants={[{ language: "bash", label: "Gemini CLI", code: `gemini mcp add --transport http --scope user railor ${base}/api/mcp` }]} />
      <p>From a Railor checkout you can also install the <a href="https://github.com/anshitraj/railor/tree/main/integrations/gemini-extension">Gemini extension</a> with <code>gemini extensions install ./integrations/gemini-extension</code>. Choose one installation method.</p>
    </Step>
    <Step title="Workspace access in Cursor and Gemini CLI" id="workspace">
      <p>For 30 or 90 days of historical pricing, approve OAuth if prompted or set <code>RAILOR_API_KEY</code> privately for the client process. For key access replace the public Railor entry with the matching entry below, keep the variable reference intact and restart the client.</p>
      <Snippet variants={([ "Cursor", "Gemini CLI" ] as const).map(client => ({
        language: "json", label: client, code: JSON.stringify(clientConfig(client, base, true), null, 2),
      }))} />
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
    <Step title="Historical pricing" id="history">
      <p>The last 7 days work without a key. For 30 or 90 days, connect a Business or Enterprise workspace with OAuth or a Railor API key.</p>
      <blockquote className="manual-note">For a business sending 1,000 USD to EUR over the last 7 days, which provider quoted the highest payout most often? Show the days compared and the daily quotes with sources.</blockquote>
      <p>Call <code>get_price_history</code> with the exact send amount. Set <code>days</code> to 7, 30 or 90 UTC days. If you leave it out, you get 30 days with a Business or Enterprise workspace and 7 days otherwise.</p>
      <Snippet variants={[{ language: "json", label: "Tool arguments", code: JSON.stringify({
        source_currency: "USD", destination_currency: "EUR", amount: 1000, days: 7, profile: "business", basis: "both",
      }, null, 2) }]} />
      <p>Choose <code>business</code>, <code>personal</code> or <code>freelancer</code> as the profile. Filter by <code>live_public</code> or <code>published</code> to separate public quotes from published terms. The default includes both.</p>
      <p>The first call lists up to 10 providers. Repeat it with <code>provider</code> set to a returned slug for up to 30 dated payouts, rates, fees and available source links. Pass <code>next_offset</code> as <code>offset</code> until it is null.</p>
      <p>Assistants that support MCP Apps show the answer as a chart with up to four providers and the mid-market value. A gap in a line is a day with no recorded price.</p>
      <p>Only days with recorded quotes appear. Tied providers each count as highest when at least two providers quoted that day. A positive gap means the quoted payout fell below mid-market. The report excludes settlement data.</p>
    </Step>
    <Step title="Available tools" id="tools">
      <dl className="manual-terms">{TOOLS.map(([name, summary]) =>
        <div key={name}><dt><code>{name}</code></dt><dd>{summary}</dd></div>)}</dl>
    </Step>
  </>;
}
