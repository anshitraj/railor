import {
  BookOpen, Bookmark, ChartNoAxesCombined, CircleDollarSign, Code2, CreditCard,
  FileJson, History, KeyRound, Bot, LifeBuoy, Package, Plug, Route,
  ShieldCheck, Terminal, Zap, type LucideIcon,
} from "lucide-react";

export interface DocsLink {
  label: string;
  href: string;
  icon: LucideIcon;
  hint: string;
  topics?: Record<string, string>;
}

export const DOCS_NAV: { label: string; links: DocsLink[] }[] = [
  { label: "Get started", links: [
    { label: "Overview", href: "/docs", icon: BookOpen, hint: "Explore Railor documentation" },
    { label: "Quickstart", href: "/docs/quickstart", icon: Zap, hint: "Make your first API request with cURL, TypeScript or Python",
      topics: { "search-for-providers": "Search for providers", "read-the-result": "Read a JSON response" } },
  ] },
  { label: "Using Railor", links: [
    { label: "Compare prices", href: "/docs/compare", icon: ChartNoAxesCombined, hint: "Check how much your recipient gets",
      topics: { comparison: "Compare a transfer", results: "Read a quote" } },
    { label: "Saved routes", href: "/docs/saved", icon: Bookmark, hint: "Save currency pairs and set rate alerts",
      topics: { alerts: "Set a rate alert" } },
    { label: "History and activity", href: "/docs/history", icon: History, hint: "Find recent results and weekly price checks",
      topics: { history: "Resume a comparison", activity: "Weekly chart", breakdown: "Activity breakdown" } },
    { label: "Provider eligibility", href: "/docs/guides", icon: Route, hint: "Check a corridor and read the evidence",
      topics: { "evaluate-a-corridor": "Evaluate a corridor", "read-a-verdict": "Read a verdict and check requirements" } },
    { label: "Pricing & sources", href: "/docs/pricing", icon: CircleDollarSign, hint: "Verify exchange rates and provider fees",
      topics: { sources: "Source types", calculations: "Calculate FX costs in basis points", "india-payout-sources": "India payouts and public APIs", ranking: "Recommended providers", routing: "Routing", freshness: "Rate freshness", "provider-coverage": "Search provider coverage and sources", features: "Provider features", "community-discovery": "Corridor discovery" } },
    { label: "Payments", href: "/docs/payments", icon: CreditCard, hint: "Track existing payments and handle timeouts",
      topics: { "payment-states": "Payment states and reconciliation", webhooks: "Verify webhook signatures", "sandbox-scenarios": "Sandbox scenarios", "price-check": "Price check API fields" } },
  ] },
  { label: "Developers", links: [
    { label: "API keys", href: "/docs/keys", icon: KeyRound, hint: "Create a key and check API usage",
      topics: { usage: "View API usage and quota", replace: "Replace or revoke a key" } },
    { label: "API reference", href: "/docs/api", icon: Code2, hint: "REST endpoints, authentication and errors",
      topics: { authentication: "Authentication with a bearer token", endpoints: "Browse API endpoints", limits: "Rate limits and HTTP 429", errors: "Error codes and retries" } },
    { label: "SDKs", href: "/docs/sdks", icon: Package, hint: "Use the TypeScript and Python clients",
      topics: { install: "Install SDKs from source", "quick-start": "Run an SDK search", methods: "SDK method reference" } },
    { label: "CLI", href: "/docs/cli", icon: Terminal, hint: "Search from the command line",
      topics: { commands: "CLI commands and watchlists" } },
    { label: "MCP & AI tools", href: "/docs/mcp", icon: Plug, hint: "Connect Claude, ChatGPT, Codex or other assistants",
      topics: { install: "Set up an MCP client", tools: "MCP tool list", oauth: "Sign in with OAuth" } },
  ] },
  { label: "Resources", links: [
    { label: "Changelog", href: "/docs/changelog", icon: History, hint: "Read release notes" },
    { label: "OpenAPI schema", href: "/openapi.json", icon: FileJson, hint: "Download the API specification" },
    { label: "Trust center", href: "/company/trust", icon: ShieldCheck, hint: "See how evidence is verified" },
    { label: "Help center", href: "/help", icon: LifeBuoy, hint: "Find answers and get support" },
    { label: "AI resources", href: "/docs#ai-resources", icon: Bot, hint: "Markdown, llms.txt, llmsa.txt and llms-full.txt" },
  ] },
];

export const DOCS_PAGES = DOCS_NAV.flatMap(group => group.links).filter(page => page.href.startsWith("/docs") && !page.href.includes("#"));
const index = DOCS_NAV.flatMap(group => group.links.flatMap(page => [
  page, ...Object.entries(page.topics ?? {}).map(([id, label]) => ({
    label, icon: page.icon, href: page.href + "#" + id, hint: page.label,
  })),
]));

export function searchDocs(query: string) {
  if (!query.trim()) return DOCS_PAGES;
  const words = query.trim().toLowerCase().split(/\s+/);
  return index.filter(page => words.every(word =>
    [page.label, page.hint, page.href].join(" ").toLowerCase().includes(word)));
}
