import type { CorridorQuery } from "@railor/types";
import { onboardingCustomerType } from "./onboarding";

/** First requests reflect saved intent; unspecified currencies stay unspecified. */
export function developerExampleQuery(workspace: { building?: string | null; entityCountry?: string | null; targetCountries?: string[] | null; settlementCurrencies?: string[] | null }, saved: Partial<CorridorQuery> = {}): Record<string, unknown> {
  const destinationCountry = saved.destinationCountry ?? workspace.targetCountries?.[0] ?? "AE";
  const marketIndex = workspace.targetCountries?.indexOf(destinationCountry) ?? -1;
  const currency = marketIndex >= 0 ? workspace.settlementCurrencies?.[marketIndex] ?? workspace.settlementCurrencies?.[0]
    : !workspace.targetCountries?.length ? workspace.settlementCurrencies?.[0] : undefined;
  const query = {
    entityCountry: workspace.entityCountry ?? "IN",
    customerType: onboardingCustomerType(workspace.building ?? undefined),
    destinationCountry,
    sourceAsset: saved.sourceCurrency ? undefined : "USDC",
    destinationCurrency: currency,
    ...saved,
  };
  return Object.fromEntries(Object.entries(query).filter(([, value]) => value !== undefined && value !== null)
    .map(([key, value]) => [key === "sourceAsset" ? "asset" : key.replace(/[A-Z]/g, letter => `_${letter.toLowerCase()}`), value]));
}

/** The first API request: the same comparison the agent prompt asks for (1,000 USD to INR, personal, from the US). */
export const PRICE_EXAMPLE = {
  source_currency: "USD",
  destination_currency: "INR",
  amount: 1000,
  context: { profile: "personal", country: "US", direction: "send", purpose: "personal", paymentMethod: "local_bank" },
} as const;

export const SETUP_CLIENTS = ["Claude", "ChatGPT", "Google Gemini", "Cursor", "Gemini CLI", "Claude Code", "Codex", "VS Code", "Any MCP client"] as const;
export type SetupClient = typeof SETUP_CLIENTS[number];
/** Chat apps connect by signing in to Railor (OAuth); there is no key to paste. */
export const OAUTH_CLIENTS: readonly SetupClient[] = ["Claude", "ChatGPT", "Google Gemini"];
export const usesOAuth = (client: SetupClient) => OAUTH_CLIENTS.includes(client);
/** Setting up an agent lives on the Connect via AI page. */
export const AGENT_SETUP_PATH = "/app/developers/ai";
export const AGENT_KEY_PLACEHOLDER = "YOUR_RAILOR_API_KEY";
export const AGENT_FIRST_REQUEST = "Use Railor to compare sending 1,000 USD to INR as a personal transfer from the United States, funded by local bank transfer. Show the source for each price and flag any fee that still needs confirmation.";

export const MCP_CLIENT_INSTRUCTIONS: Record<SetupClient, string> = {
  Claude: "In Claude, open Customize → Connectors → Add custom connector. Enter the server URL and leave the client ID and secret empty. Choose Connect, sign in to Railor and approve.",
  ChatGPT: "In ChatGPT, turn on Developer mode in Settings (menu names change between versions), then add a custom connector: paste the server URL, set Authentication to OAuth and leave the client ID and secret empty. Choose Connect, sign in to Railor and approve.",
  "Claude Code": "Run the command in your terminal, then use /mcp in Claude Code to check the connection.",
  Codex: "Run both lines in your terminal. Launch Codex from that same terminal so it can read the environment variable.",
  "Google Gemini": "On gemini.google.com open Settings → Connected Apps → Custom apps → Add a custom app. Enter the server URL and select Next. Leave advanced credentials blank. Approve Railor sign-in if prompted. Choose @Railor in chat. If custom apps are unavailable, use Gemini CLI.",
  Cursor: "Set RAILOR_API_KEY in your private environment and restart Cursor. Merge the entry into ~/.cursor/mcp.json or .cursor/mcp.json, then enable railor in MCP settings.",
  "Gemini CLI": "Set RAILOR_API_KEY in your private environment. Merge the entry into ~/.gemini/settings.json, restart Gemini CLI and run /mcp list.",
  "VS Code": "Add the Railor entry to your project's .vscode/mcp.json, then start the server from the editor. Merge it with any existing servers.",
  "Any MCP client": "Add a Streamable HTTP server in your client's MCP settings and set the Authorization request header.",
};

export function mcpEndpoint(baseUrl: string) {
  return `${baseUrl.replace(/\/$/, "")}/api/mcp`;
}

export function cursorInstallUrl(baseUrl: string) {
  const config = btoa(JSON.stringify({ url: mcpEndpoint(baseUrl) }));
  return `cursor://anysphere.cursor-deeplink/mcp/install?name=railor&config=${encodeURIComponent(config)}`;
}

export function clientConfig(client: "Cursor" | "Gemini CLI", baseUrl: string, withKey = false) {
  const url = mcpEndpoint(baseUrl);
  const transport = client === "Cursor" ? { url } : { httpUrl: url };
  const token = client === "Cursor" ? "${env:RAILOR_API_KEY}" : "${RAILOR_API_KEY}";
  return { mcpServers: { railor: { ...transport, ...(withKey ? { headers: { Authorization: "Bearer " + token } } : {}) } } };
}

export function usesKeyVariable(client: SetupClient) {
  return client === "Cursor" || client === "Gemini CLI";
}

export function agentSetupPrompt(client: SetupClient, baseUrl: string) {
  const endpoint = mcpEndpoint(baseUrl);
  if (usesKeyVariable(client) || client === "Google Gemini") {
    return `Help me connect Railor to ${client} at ${endpoint} over Streamable HTTP. ${MCP_CLIENT_INSTRUCTIONS[client]} Keep credentials out of chat and source control. Confirm get_price_history is listed, then use compare_prices to compare sending 1,000 USD to EUR and cite the sources.`;
  }
  return `Help me connect Railor to ${client}. Railor compares cross-border transfer prices and provider coverage.

${usesOAuth(client) ? `Use the Streamable HTTP MCP endpoint ${endpoint}. ${client} signs in to Railor with OAuth when I connect, so there is no key to paste.` : `Use the Streamable HTTP MCP endpoint ${endpoint} with an Authorization: Bearer header. Show me where to enter my Railor API key in my client or local environment. Keep the key out of this conversation and source control.`}

Once Railor is connected, check that its tools are available. Then guide me through a read-only price comparison using compare_prices. Include the pricing source and any unconfirmed fees.`;
}

export function setupSnippet(client: SetupClient, baseUrl: string, key: string, powershell = true) {
  const url = mcpEndpoint(baseUrl);
  if (usesKeyVariable(client)) return JSON.stringify(clientConfig(client, baseUrl, true), null, 2);
  if (client === "Google Gemini") return url;
  if (usesOAuth(client)) return `Server URL: ${url}\nAuthentication: OAuth (leave the client ID and secret empty)`;
  if (client === "Any MCP client") return `Server URL: ${url}\nAuthorization: Bearer ${key}`;
  if (client === "Claude Code") return `claude mcp add --transport http railor "${url}" --header "Authorization: Bearer ${key}"`;
  if (client === "Codex") return `${powershell ? `$env:RAILOR_KEY = '${key}'` : `export RAILOR_KEY='${key}'`}\ncodex mcp add railor --url "${url}" --bearer-token-env-var RAILOR_KEY`;
  return JSON.stringify(client === "VS Code" ? { servers: { railor: { type: "http", url, headers: { Authorization: `Bearer ${key}` } } } } : { mcpServers: { railor: { url, headers: { Authorization: `Bearer ${key}` } } } }, null, 2);
}

/** One prompt that works in any agent that can edit its own MCP settings: it detects the client and wires Railor up. */
export function universalAgentPrompt(baseUrl: string, key: string = AGENT_KEY_PLACEHOLDER) {
  const endpoint = mcpEndpoint(baseUrl);
  return `Connect Railor to this AI tool so I can compare cross-border transfer prices and provider coverage from here.

Railor is a remote MCP server (Streamable HTTP):
- URL: ${endpoint}
- Authentication: HTTP header "Authorization: Bearer ${key}"

Please do the following:
1. Work out which client you are running in (for example Claude Code, Codex, Cursor or VS Code) and add Railor to that client's MCP configuration. Merge it with any servers already configured; do not overwrite them.
2. Keep the key out of source control. Put it in an environment variable or a user-level config file, never in a file that is committed.
3. Reload or restart MCP servers if your client needs it, then confirm the Railor tools are listed.
4. Run one read-only check with compare_prices: 1,000 USD to INR as a personal transfer from the United States, funded by local bank transfer. Show the source for each price and flag any fee that still needs confirmation.

If you cannot edit configuration yourself, give me the exact steps for my client instead.`;
}

export interface SendTarget {
  name: string;
  /** Opens the tool with the prompt already in the box, or only opens the app after the prompt is copied. */
  prefilled: boolean;
  href: (prompt: string) => string;
}

/**
 * Where "Send this prompt to" goes. The prompt never contains a key: it travels in a link,
 * and links end up in browser history and the destination's servers.
 */
export const SEND_TARGETS: readonly SendTarget[] = [
  { name: "Google Gemini", prefilled: false, href: () => "https://gemini.google.com/app" },
  { name: "ChatGPT", prefilled: true, href: (prompt) => `https://chatgpt.com/?q=${encodeURIComponent(prompt)}` },
  { name: "Claude", prefilled: true, href: (prompt) => `https://claude.ai/new?q=${encodeURIComponent(prompt)}` },
  { name: "Cursor", prefilled: true, href: (prompt) => `https://cursor.com/link/prompt?text=${encodeURIComponent(prompt)}` },
  { name: "Antigravity", prefilled: false, href: () => "antigravity://" },
  { name: "VS Code", prefilled: false, href: () => "vscode://" },
];
