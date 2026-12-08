import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { loadProviderNavigation } from "@railor/core";
import { getSession } from "../../lib/auth";
import { DEMO_EMAIL } from "../../lib/demo";
import { getSavedCorridors } from "../../lib/org";
import { shellWalletBalance } from "../../lib/wallet";
import { getWorkspaceApiUsage } from "../../lib/entitlements";
import { canUseDirectory, planName } from "../../lib/plans";
import { isFeatureClosed } from "../../lib/coming-soon";
import { AppShell } from "../../components/app/shell";
import { hasCompanyAccess } from "../../lib/workspace-profile";
import { getSundayAccess } from "../../lib/sunday-access";

export const dynamic = "force-dynamic";

/** The one workspace page a visitor can use without an account. */
const GUEST_PATH = "/app/prices";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const session = await getSession();
  if (!session) {
    // The Convert currencies page is open to everyone, inside the same shell. Everything else asks them to sign in.
    if ((await headers()).get("x-railor-path") !== GUEST_PATH) redirect("/login");
    return (
      <AppShell guest isAdmin={false} orgName="" userEmail="" company={false} planUsage={{ name: "Free", used: 0, limit: 0, accessUntil: null }} palette={[]}>
        {children}
      </AppShell>
    );
  }
  if (!session.organization) redirect("/welcome");

  const [providers, corridors, walletBalanceCents, { entitlement, used }, sunday] = await Promise.all([
    loadProviderNavigation(),
    getSavedCorridors(session.organization.id),
    // First signed-in visit also grants the one-time signup credit.
    shellWalletBalance(session.organization.id, session.user.id),
    getWorkspaceApiUsage(session.organization.id),
    getSundayAccess(session.user, session.organization),
  ]);

  const company = hasCompanyAccess(session.organization, session.user.isAdmin);
  // Without the directory, a provider search result opens that provider's profile instead.
  const providerPath = canUseDirectory(entitlement.plan, session.user.isAdmin) ? "/app/directory" : "/app/providers";
  const palette = [
    ...corridors.map((c) => ({
      id: `corridor:${c.id}`,
      label: c.label,
      group: "Corridor",
      href: `/app/corridors?saved=${c.id}`,
    })),
    ...providers.map((p) => ({
      id: `provider:${p.slug}`,
      label: p.name,
      group: "Provider",
      hint: p.category,
      href: `${providerPath}/${p.slug}`,
    })),
    { id: "action:directory", label: "Browse provider directory", group: "Action", href: "/app/directory", keywords: "directory providers catalog alliance search banks stablecoins kyc" },
    { id: "action:new-corridor", label: "New corridor search", group: "Action", href: "/app/corridors", keywords: "route search find" },
    { id: "action:prices", label: "Compare prices (fees & FX)", group: "Action", href: "/app/prices", keywords: "price fee fx rate cheapest wise airwallex skydo payzoll compare cost" },
    { id: "action:gateways", label: "Compare payment gateway fees", group: "Action", href: "/app/prices?mode=gateways", keywords: "gateway upi card processing merchant fees settlement razorpay cashfree dodo paystack flutterwave accept payments" },
    { id: "action:gateway-compare", label: "Compare two payment gateways", group: "Action", href: "/app/compare?type=gateways", keywords: "versus vs cashfree razorpay paystack paystrax stripe share card" },
    { id: "action:invoice", label: "Upload an invoice · Freelancer", group: "Action", href: "/app/freelancer", keywords: "freelancer invoice get paid receive reconciliation receipt client" },
    { id: "action:history", label: "View payment history", group: "Action", href: "/app/payments", keywords: "history payments transactions activity status sandbox live" },
    { id: "action:connect", label: "Connect a provider account", group: "Action", href: "/app/settings/connections", keywords: "credentials api key sandbox production circle bridge" },
    { id: "action:routing", label: "Routing settings", group: "Action", href: "/app/routing", keywords: "fallback preset preferred providers" },
    { id: "action:audit", label: "Audit payments against the bank statement", group: "Action", href: "/app/audit", keywords: "audit reconcile bank statement csv excel short paid missing duplicate" },
    { id: "action:payroll", label: "Price payroll payouts", group: "Action", href: "/app/payroll", keywords: "payroll salary employees excel csv sheet cheapest" },
    { id: "action:evaluate", label: "Check a payment against your rules", group: "Action", href: "/app/decisions", keywords: "decision evaluate policy rule check" },
    ...(isFeatureClosed("rules", session.user.isAdmin) ? [] : [{ id: "action:policy", label: "Set company rules", group: "Action" as const, href: "/app/policies", keywords: "policy guardrails approvals limits create" }]),
    { id: "action:compare", label: "Compare providers", group: "Action", href: "/app/compare", keywords: "diff side by side" },
    { id: "action:keys", label: "Create or reveal API key", group: "Developer", href: "/app/developers", keywords: "token test live" },
    { id: "docs:start", label: "Docs — Getting started", group: "Docs", href: "/docs" },
    { id: "docs:api", label: "Docs — API reference", group: "Docs", href: "/docs/api" },
    { id: "docs:sdks", label: "Docs — SDKs", group: "Docs", href: "/docs/sdks" },
    { id: "docs:mcp", label: "Docs — MCP server", group: "Docs", href: "/docs/mcp" },
    { id: "docs:cli", label: "Docs — CLI", group: "Docs", href: "/docs/cli" },
  ];

  return (
    <AppShell
      orgName={session.organization.name}
      userEmail={session.user.email}
      userName={session.user.name}
      userAvatar={session.user.avatarUrl}
      isDemo={session.user.email === DEMO_EMAIL}
      isAdmin={session.user.isAdmin}
      company={company}
      sundayInvited={sunday.allowed}
      walletBalanceCents={walletBalanceCents}
      planUsage={{
        name: planName(entitlement.plan),
        used,
        limit: entitlement.limits.apiRequests,
        accessUntil: entitlement.plan === "free" || !entitlement.validUntil ? null :
          new Intl.DateTimeFormat("en", { dateStyle: "medium", timeZone: "UTC" }).format(entitlement.validUntil),
      }}
      palette={palette}
    >
      {children}
    </AppShell>
  );
}
