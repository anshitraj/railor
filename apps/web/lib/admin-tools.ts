export type AdminToolCategory = "operations" | "intelligence" | "preview" | "product";

export type AdminToolBadgeKey = "unknownPayments" | "pendingReview" | "newsDrafts" | "discoveryPending";

export interface AdminToolItem {
  id: string;
  name: string;
  tagline: string;
  description: string;
  href: string;
  /** "admin" stays on admin.railor.xyz (clean path); "app" opens on the main Railor app origin. */
  scope: "admin" | "app";
  category: AdminToolCategory;
  status: "Live" | "Admin Console" | "Admin Preview" | "Invite only";
  icon:
    | "layout"
    | "banknote"
    | "building"
    | "plug"
    | "megaphone"
    | "clipboard"
    | "fileclock"
    | "newspaper"
    | "radar"
    | "globe"
    | "activity"
    | "scroll"
    | "key"
    | "sparkles"
    | "bot"
    | "shield"
    | "check"
    | "coins"
    | "compass"
    | "receipt"
    | "users"
    | "wallet"
    | "code"
    | "map";
  featured?: boolean;
  badgeKey?: AdminToolBadgeKey;
}

export const ADMIN_TOOL_CATEGORIES: ReadonlyArray<{
  id: AdminToolCategory;
  label: string;
  description: string;
}> = [
  {
    id: "operations",
    label: "Operations & Risk",
    description: "Live money controls, workspaces, payout readiness, plans, and append-only audit logs.",
  },
  {
    id: "intelligence",
    label: "Data & Intelligence",
    description: "Fee monitoring, crawler review queues, Gemini web discovery, news alerts, and demand analytics.",
  },
  {
    id: "preview",
    label: "Admin-Only Previews",
    description: "Unreleased AI agents and company workflow tools unlocked exclusively for Railor operators.",
  },
  {
    id: "product",
    label: "Live Customer Tools",
    description: "All production customer-facing calculators, 3D corridor globe, payroll, freelancer, and developer apps.",
  },
];

export const ADMIN_TOOLS: readonly AdminToolItem[] = [
  // Operations & Risk
  {
    id: "overview",
    name: "Operations Overview",
    tagline: "Live platform health & KPIs",
    description: "Real-time workspace signups, 30-day API volume, payment outcomes, attention alerts, and recent operator activity.",
    href: "/admin",
    scope: "admin",
    category: "operations",
    status: "Admin Console",
    icon: "layout",
  },
  {
    id: "payments-ops",
    name: "Payments Ops & Kill Switch",
    tagline: "Global pause & unknown resolution",
    description: "Inspect every live and test payment across all workspaces, toggle the platform kill switch, and resolve unknown outcomes.",
    href: "/admin/payments",
    scope: "admin",
    category: "operations",
    status: "Admin Console",
    icon: "banknote",
    featured: true,
    badgeKey: "unknownPayments",
  },
  {
    id: "organizations",
    name: "Organizations & Live Limits",
    tagline: "Workspace controls & caps",
    description: "Search all workspaces, inspect plans and connections, and manage per-workspace live payment access and daily limits.",
    href: "/admin/organizations",
    scope: "admin",
    category: "operations",
    status: "Admin Console",
    icon: "building",
    featured: true,
  },
  {
    id: "providers",
    name: "Provider Payout Readiness",
    tagline: "Adapter approval & sandbox proof",
    description: "Review integrated payout adapters, sandbox completion counts, webhook verification, and live-money approval flags.",
    href: "/admin/providers",
    scope: "admin",
    category: "operations",
    status: "Admin Console",
    icon: "plug",
  },
  {
    id: "access",
    name: "Plan & Founding Access",
    tagline: "Manual entitlement activations",
    description: "Activate audited Plus, Pro, Business, or Founding entitlements after verifying external payment references.",
    href: "/admin/access",
    scope: "admin",
    category: "operations",
    status: "Admin Console",
    icon: "key",
  },
  {
    id: "audit",
    name: "Operator Audit Log",
    tagline: "Append-only security trail",
    description: "Search every operator and security-relevant action across the platform with actor email, target, metadata, and timestamp.",
    href: "/admin/audit",
    scope: "admin",
    category: "operations",
    status: "Admin Console",
    icon: "scroll",
  },

  // Intelligence & Data
  {
    id: "review-queue",
    name: "Review Queue & Source Registry",
    tagline: "Human-in-the-loop data changes",
    description: "Approve or reject detected provider capability changes and monitor failing source document crawlers.",
    href: "/admin/review",
    scope: "admin",
    category: "intelligence",
    status: "Admin Console",
    icon: "clipboard",
    featured: true,
    badgeKey: "pendingReview",
  },
  {
    id: "fee-watch",
    name: "Daily Fee Watch",
    tagline: "Automated pricing page diffs",
    description: "Track daily Exa and Firecrawl reads of published provider fee schedules and review side-by-side diffs.",
    href: "/admin/fees",
    scope: "admin",
    category: "intelligence",
    status: "Admin Console",
    icon: "fileclock",
    featured: true,
  },
  {
    id: "provider-news",
    name: "Provider News & Alerts",
    tagline: "Regulatory & outage scanner",
    description: "Run news scans for regulatory actions, outages, shutdowns, and fee updates; approve factual alerts to show on Railor.",
    href: "/admin/alerts",
    scope: "admin",
    category: "intelligence",
    status: "Admin Console",
    icon: "newspaper",
    badgeKey: "newsDrafts",
  },
  {
    id: "web-discovery",
    name: "Gemini Web Discovery",
    tagline: "Grounded provider & rail mining",
    description: "Queue corridor or company discovery runs backed by verbatim page verification and approve new provider candidates.",
    href: "/admin/discovery",
    scope: "admin",
    category: "intelligence",
    status: "Admin Console",
    icon: "radar",
    featured: true,
    badgeKey: "discoveryPending",
  },
  {
    id: "country-research",
    name: "Country Regulatory Research",
    tagline: "Rails, regulators & KYC regimes",
    description: "Refresh authoritative country profiles covering local clearing rails, routing codes, and compliance rules.",
    href: "/admin/research",
    scope: "admin",
    category: "intelligence",
    status: "Admin Console",
    icon: "globe",
  },
  {
    id: "promotions",
    name: "Promotions & Wallet Credits",
    tagline: "Offers, placements & promo codes",
    description: "Manage published provider offers, labelled corridor placements, Creem discount codes, and one-time wallet credit codes.",
    href: "/admin/promotions",
    scope: "admin",
    category: "intelligence",
    status: "Admin Console",
    icon: "megaphone",
  },
  {
    id: "aeo",
    name: "AI visibility",
    tagline: "Answers and citations",
    description: "Review buyer questions, AI citations, competitor mentions and signups from AI referrals.",
    href: "/admin/aeo",
    scope: "admin",
    category: "intelligence",
    status: "Admin Console",
    icon: "radar",
  },
  {
    id: "widget-requests",
    name: "Widget requests",
    tagline: "White-label follow-up",
    description: "Review customer logos and widget settings, check email delivery and reply to the contact.",
    href: "/admin/widgets",
    scope: "admin",
    category: "operations",
    status: "Admin Console",
    icon: "layout",
  },
  {
    id: "visitors",
    name: "Visitors",
    tagline: "Who came, from where",
    description: "Visitors and page views by day, where they came from, the pages they opened and new accounts.",
    href: "/admin/visitors",
    scope: "admin",
    category: "intelligence",
    status: "Admin Console",
    icon: "activity",
  },
  {
    id: "usage-demand",
    name: "Usage & Corridor Demand",
    tagline: "API traffic & search intent",
    description: "Inspect 30-day API usage per workspace, most-searched corridors, provider connection requests, and roadmap demand.",
    href: "/admin/usage",
    scope: "admin",
    category: "intelligence",
    status: "Admin Console",
    icon: "activity",
  },

  // Admin-Only Previews (gated behind COMING_SOON for customers, unlocked for admins)
  {
    id: "ask-metabolic",
    name: "Ask Metabolic / Switchman AI",
    tagline: "Parallel agent research & Ultron mode",
    description: "Internal multi-agent payment researcher with live tool timeline, source citations, and deep Ultron mode.",
    href: "/app/ask",
    scope: "app",
    category: "preview",
    status: "Admin Preview",
    icon: "sparkles",
    featured: true,
  },
  {
    id: "sunday-invites",
    name: "Sunday Invites",
    tagline: "Who can open Sunday, and for which company",
    description: "Email Sunday codes and links, review requests, and revoke access. Every change is audited.",
    href: "/admin/invites",
    scope: "admin",
    category: "preview",
    status: "Admin Console",
    icon: "sparkles",
  },
  {
    id: "sunday",
    name: "Sunday — Fintech Analyst",
    tagline: "Partners, clients, launches and competitor pricing for fintechs",
    description: "Price leader per corridor and amount, fee and FX-margin changes over time, launches, enforcement and user complaints — on the Metabolic engine.",
    href: "/app/sunday",
    scope: "app",
    category: "preview",
    status: "Invite only",
    icon: "sparkles",
  },
  {
    id: "company-rules",
    name: "Company Policy Rules",
    tagline: "Limits, allowlists & thresholds",
    description: "Configure treasury policies, allowed providers, corridor rules, and approval thresholds before releasing to teams.",
    href: "/app/policies",
    scope: "app",
    category: "preview",
    status: "Admin Preview",
    icon: "shield",
  },
  {
    id: "payment-approvals",
    name: "Payment Approvals Queue",
    tagline: "Dual-control sign-off workflow",
    description: "Test maker-checker approval queues for outbound payments requiring independent teammate sign-off.",
    href: "/app/approvals",
    scope: "app",
    category: "preview",
    status: "Admin Preview",
    icon: "check",
  },

  // Live Customer Product Tools
  {
    id: "live-prices",
    name: "Live Price Comparison",
    tagline: "Fiat FX, KYC & How to receive",
    description: "Real-time cross-border comparison engine with visual KYC document specimens, fees & limits, delivery, and receive guides.",
    href: "/app/prices",
    scope: "app",
    category: "product",
    status: "Live",
    icon: "coins",
    featured: true,
  },
  {
    id: "stablecoin-routes",
    name: "Stablecoin Cash-out & On-ramp",
    tagline: "USDT/USDC order books & VDA tax",
    description: "Live global and Indian exchange quotes, multi-chain DEX swaps, network support matrix, and India 30% VDA + 1% TDS calculator.",
    href: "/app/prices?mode=stablecoin",
    scope: "app",
    category: "product",
    status: "Live",
    icon: "coins",
  },
  {
    id: "world-globe",
    name: "3D Global Corridor Globe",
    tagline: "Dark WebGL 3D payment atlas",
    description: "Interactive rotatable & zoomable 3D WebGL globe plotting global corridors, fees, and one-click live pricing jumps.",
    href: "/app/map",
    scope: "app",
    category: "product",
    status: "Live",
    icon: "map",
    featured: true,
  },
  {
    id: "payroll-pricing",
    name: "Global Payroll Pricing",
    tagline: "Batch CSV & AI payslip import",
    description: "Upload payroll spreadsheets or payslips to price multi-currency team payouts and measure savings vs banks.",
    href: "/app/payroll",
    scope: "app",
    category: "product",
    status: "Live",
    icon: "users",
  },
  {
    id: "freelancer-workbench",
    name: "Freelancer Invoice Workbench",
    tagline: "Invoice scan & e-FIRA receive rails",
    description: "Extract client invoices and compare export-collection accounts (DashX, Skydo, Xflow, Wise, Infinity) with e-FIRA support.",
    href: "/app/freelancer",
    scope: "app",
    category: "product",
    status: "Live",
    icon: "receipt",
  },
  {
    id: "corridor-explorer",
    name: "Corridor Eligibility Explorer",
    tagline: "Natural search & compliance matrix",
    description: "Filter every indexed provider by entity country, destination, method, and documented evidence confidence.",
    href: "/app/corridors",
    scope: "app",
    category: "product",
    status: "Live",
    icon: "compass",
  },
  {
    id: "wallet-connections",
    name: "Wallet & Provider Connections",
    tagline: "Credits, billing & live adapters",
    description: "Inspect workspace wallet credits, Creem billing top-ups, and sandbox/production provider API connections.",
    href: "/app/wallet",
    scope: "app",
    category: "product",
    status: "Live",
    icon: "wallet",
  },
  {
    id: "developer-portal",
    name: "Developer API, Keys & AI MCP",
    tagline: "REST v1, webhooks & MCP server",
    description: "Manage API keys, inspect live developer usage, and connect Railor's MCP server to AI coding assistants.",
    href: "/app/developers",
    scope: "app",
    category: "product",
    status: "Live",
    icon: "code",
  },
];
