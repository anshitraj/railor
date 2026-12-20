"use client";

import Link from "next/link";
import { PendingLink } from "./pending-link";
import { usePathname, useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useState, type CSSProperties, type ReactNode } from "react";
import { COMING_SOON } from "../../lib/coming-soon";
import { CommandPalette } from "@railor/ui/command-palette";
import {
  ArrowLeftRight,
  ArrowUpRight,
  ChevronsLeft,
  ChevronsRight,
  LockKeyhole,
  LogIn,
  Menu,
  Wallet,
  X,
} from "lucide-react";
import { StageBadge, cn, useModalFocus, type CommandItem } from "@railor/ui";
import { RailorMark, RailorLogo } from "../brand";
import { ProviderLogo } from "./provider-logo";
import { workspaceArea } from "../../lib/workspace-navigation";
import { WorkspaceMenu } from "./workspace-menu";
import { isApprovedBusinessPath, visibleWorkspaceLink, workspaceHome, type WorkspaceOption } from "../../lib/workspace-profile";
import { UserAvatar } from "./user-avatar";
import { GuestGate, signUpHref, type GateTarget } from "./guest-gate";
import { MobileGlassNav } from "./mobile-glass-nav";
import { NavGlyph, type NavIconKey } from "./nav-icons";
import mobileStyles from "./mobile-navigation.module.css";
import walletStyles from "./wallet/wallet.module.css";
import { formatCents, WALLET_CHANGED } from "../../lib/wallet-options";
import { createDashboardPreview } from "../../lib/dashboard-preview";
import { DashboardPreview, HistoryScope } from "./result-history";
import { AGENT_NAME, AGENT_PRODUCTS } from "../../lib/agent/brand";
import sidebarStyles from "./workspace-sidebar.module.css";

interface NavItem {
  href: string;
  label: string;
  glyph: NavIconKey;
  stage?: "beta" | "soon";
  /** Only shown when the signed-in user is an operator/admin account. */
  adminOnly?: boolean;
  /** Sunday opens the invite form until a code is redeemed. */
  inviteOnly?: boolean;
  /** Only the exact path counts as active (the Overview root would otherwise match every page). */
  exact?: boolean;
  /** Kept for the breadcrumb, but not offered in the menus: the page isn't needed yet. */
  hidden?: boolean;
}

const DEVELOPER_LINKS: NavItem[] = [
  { href: "/app/developers", label: "API keys", glyph: "developers", exact: true },
  { href: "/docs/sdks", label: "SDKs", glyph: "developers", hidden: true },
  { href: "/app/developers/ai", label: "MCP & AI tools", glyph: "ask" },
  { href: "/app/developers/widget", label: "Widget library", glyph: "developers" },
  { href: "/app/intelligence", label: "Pricing intelligence", glyph: "compare" },
  { href: "/app/developers/usage", label: "Usage", glyph: "compare" },
  { href: "/app/connectors", label: "Connectors", glyph: "connectors" },
];

/** Every workspace page, grouped by area — used by the command palette and the breadcrumb. */
export const NAV_GROUPS: Array<{ title: string | null; glyph?: NavIconKey; items: NavItem[] }> = [
  { title: "Personal", items: [
    { href: "/app/ask", label: `Ask ${AGENT_NAME}`, glyph: "ask", stage: "beta", adminOnly: true },
    { href: "/app/saved", label: "Saved routes", glyph: "saved" },
  ] },
  { title: "Business", items: [
    { href: "/app/sunday", label: AGENT_PRODUCTS.sunday.name, glyph: "compare", stage: "beta", inviteOnly: true },
  ] },
  { title: "Transfer", glyph: "convert", items: [
    { href: "/app/prices", label: "Compare transfers", glyph: "convert" },
    { href: "/app/freelancer", label: "Get paid", glyph: "invoice" },
    { href: "/app/payroll", label: "Payroll pricing", glyph: "payroll" },
  ] },
  { title: "Routes", glyph: "find-route", items: [
    { href: "/app/compare", label: "Compare providers", glyph: "compare" },
    { href: "/app/map", label: "Route map", glyph: "map" },
  ] },
  { title: "Company", glyph: "company", items: [
    { href: "/app/directory", label: "Provider directory", glyph: "directory" },
    { href: "/app/fx", label: "FX monitor", glyph: "activity" },
    { href: "/app/audit", label: "Payment audit", glyph: "company" },
    { href: "/app/policies", label: "Company rules", glyph: "company", ...(COMING_SOON.rules ? { stage: "soon" as const } : {}) },
    { href: "/app/approvals", label: "Needs review", glyph: "company", ...(COMING_SOON.approvals ? { stage: "soon" as const } : {}) },
    { href: "/app/decisions", label: "Check history", glyph: "activity" },
  ] },
  { title: "History", glyph: "activity", items: [
    { href: "/app/payments", label: "History", glyph: "activity" },
    { href: "/app/changes", label: "Changes", glyph: "activity" },
    { href: "/app/monitoring", label: "Monitoring", glyph: "activity", hidden: true },
    { href: "/app/evidence", label: "Evidence", glyph: "invoice", hidden: true },
  ] },
  { title: "Developers", glyph: "developers", items: DEVELOPER_LINKS },
];

const PERSONAL_TOOLS: NavItem[] = [
    { href: "/app/prices", label: "Compare transfers", glyph: "convert" },
    { href: "/app/compare", label: "Compare providers", glyph: "compare" },
    { href: "/app/map", label: "Route map", glyph: "map" },
    { href: "/app/saved", label: "Saved routes", glyph: "saved" },
    { href: "/app/ask", label: `Ask ${AGENT_NAME}`, glyph: "ask", stage: COMING_SOON.ask ? "soon" : "beta" },
    { href: "/app/payments", label: "History", glyph: "activity" },
];
const BUSINESS_TOOLS: NavItem[] = [
    { href: "/app/fx", label: "FX monitor", glyph: "activity" },
    { href: "/app/sunday", label: AGENT_PRODUCTS.sunday.name, glyph: "compare", stage: "beta", inviteOnly: true },
    { href: "/app/payroll", label: "Payroll pricing", glyph: "payroll" },
    { href: "/app/audit", label: "Payment audit", glyph: "company" },
    { href: "/app/directory", label: "Provider directory", glyph: "directory" },
];

function sidebarGroups(options: {
  developer: boolean; home: string; guest: boolean; freelancer: boolean; company: boolean; companyTools: boolean;
}): { title: string; items: NavItem[] }[] {
  const { developer, home, guest, freelancer, company, companyTools } = options;
  if (developer && !guest) return [
    { title: "Workspace", items: [{ href: home, label: "Back to workspace", glyph: "home" }] },
    { title: "Developer console", items: [...DEVELOPER_LINKS, { href: "/docs", label: "Documentation", glyph: "help" }] },
  ];
  const workspace = [...PERSONAL_TOOLS];
  if (company) workspace.unshift({ href: "/app/business", label: "Overview", glyph: "home", exact: true });
  if (!guest && !companyTools) {
    const getPaid: NavItem = { href: "/app/freelancer", label: "Get paid", glyph: "invoice" };
    if (freelancer) workspace.unshift(getPaid);
    else workspace.push(getPaid);
    workspace.push({ href: "/app/settings#alerts", label: "Rate alerts", glyph: "activity" });
  }
  const business = guest || companyTools ? [...BUSINESS_TOOLS] : [];
  if (company) business.splice(1, 0, { href: "/app/intelligence", label: "Pricing intelligence", glyph: "compare" });
  if (company) business.push({ href: "/app/settings#dashboard", label: "Team", glyph: "company" });
  return [
    { title: guest ? "Personal" : "Workspace", items: workspace },
    { title: "Business", items: business },
    { title: "Build", items: [{ href: "/app/developers", label: "Developers", glyph: "developers" }] },
  ];
}

function isPrimaryNavActive(pathname: string, sidebarArea: string, item: NavItem) {
  if (item.exact) {
    if (pathname === item.href) return true;
  } else if (pathname === item.href || pathname.startsWith(`${item.href}/`)) {
    return true;
  }
  if (item.href === "/app/audit" && sidebarArea === "Company" && !isApprovedBusinessPath(pathname)) return true;
  if (item.href === "/app/payments" && sidebarArea === "History") return true;
  return sidebarArea === item.label;
}

/** A menu link; a feature that isn't open yet is shown, dimmed, and goes nowhere. */
function NavLink({ soon = false, locked = false, href, className, children, title, onClick, ...rest }: {
  soon?: boolean; locked?: boolean; href: string; className?: string; children: ReactNode; title?: string; onClick?: () => void; "aria-label"?: string; "aria-current"?: "page";
}) {
  // Let Next warm the shared layout up to the loading boundary on intent.
  const pathname = usePathname();
  const [warm, setWarm] = useState(false);
  const prepare = () => setWarm(true);
  // A visitor without an account: the item is shown, and asks them to sign in instead of opening.
  if (locked && !soon) return <button type="button" className={className} title={title} onClick={onClick} aria-haspopup="dialog" aria-label={rest["aria-label"]}>{children}</button>;
  if (soon) return <span className={className} aria-disabled="true" data-soon="true" title={title ?? "Coming soon"} style={{ cursor: "default", opacity: 0.55 }}>{children}</span>;
  if (href.startsWith(pathname + "#")) return <a href={href} className={className} title={title} onClick={onClick} {...rest}>{children}</a>;
  return <Link href={href} prefetch={warm ? null : false} onMouseEnter={prepare} onFocus={prepare} onTouchStart={prepare} className={className} title={title} onClick={onClick} {...rest}>{children}<PendingLink /></Link>;
}

function isActive(pathname: string, item: NavItem) {
  if (item.exact) return pathname === item.href;
  return pathname === item.href || pathname.startsWith(`${item.href}/`);
}

export function AppShell({
  children,
  orgName,
  userEmail,
  userName = null,
  userAvatar = null,
  isDemo = false,
  isAdmin = false,
  sundayInvited = false,
  company = false,
  companyTools = company,
  workspaceId,
  workspaces = [],
  walletBalanceCents = null,
  planUsage,
  palette,
  guest = false,
  historyScope = "",
}: {
  children: React.ReactNode;
  orgName: string;
  userEmail: string;
  userName?: string | null;
  /** Google or GitHub profile photo. */
  userAvatar?: string | null;
  isDemo?: boolean;
  /** Operator/admin account: sees unreleased internal testing features. */
  isAdmin?: boolean;
  /** Holds a Sunday invite. */
  sundayInvited?: boolean;
  /** Explicit business approval for the provider directory and FX monitor. */
  company?: boolean;
  companyTools?: boolean;
  workspaceId?: string;
  workspaces?: WorkspaceOption[];
  /** Prepaid credit shown in the sidebar pill; null hides it (wallet unavailable). */
  walletBalanceCents?: number | null;
  planUsage: { name: string; used: number; limit: number; accessUntil: string | null };
  palette: Array<{ id: string; label: string; group: string; href: string; hint?: string; keywords?: string }>;
  /** A visitor without an account: only Compare transfers opens; the rest asks them to sign in. */
  guest?: boolean;
  historyScope?: string;
}) {
  const preview = useMemo(() => historyScope ? createDashboardPreview() : null, [historyScope]);
  const [gate, setGate] = useState<GateTarget | null>(null);
  const lock = (href: string) => guest && href !== "/app/prices";
  const askToSignIn = (target: GateTarget) => { setMobileOpen(false); setGate(target); };
  const pathname = usePathname();
  const router = useRouter();
  useEffect(() => {
    const refresh = () => router.refresh();
    window.addEventListener(WALLET_CHANGED, refresh);
    return () => window.removeEventListener(WALLET_CHANGED, refresh);
  }, [router]);
  const [signingOut, setSigningOut] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [keyboard, setKeyboard] = useState({ open: false, height: 0 });
  const drawerRef = useModalFocus<HTMLElement>(mobileOpen, () => setMobileOpen(false));
  const area = company && (pathname === "/app/intelligence" || pathname === "/app/fx") ? "Business" : workspaceArea(pathname);
  const current = workspaces.find(option => option.id === workspaceId);
  const home = current ? workspaceHome(current) : "/app/prices";
  const freelancer = current?.building === "freelancer" && !company;
  const { groups, primary } = useMemo(() => {
    const allowed = (item: NavItem) => {
      if (guest && (isApprovedBusinessPath(item.href) || item.href === "/app/freelancer")) return false;
      if (!guest && !visibleWorkspaceLink(item.href, company, companyTools)) return false;
      return isAdmin || !item.adminOnly;
    };
    const visible = <T extends { items: NavItem[] }>(group: T) => ({ ...group, items: group.items.filter(allowed) });
    return {
      groups: NAV_GROUPS.map(visible).filter(group => group.items.length > 0),
      primary: sidebarGroups({ developer: area === "Developers", home, guest, company, companyTools, freelancer })
        .map(visible).filter(group => group.items.length > 0),
    };
  }, [company, companyTools, isAdmin, area, guest, freelancer, home]);
  const currentGroup = NAV_GROUPS.find((group) => group.items.some((item) => isActive(pathname, item)));
  const walletActive = pathname === "/app/wallet" || pathname.startsWith("/app/wallet/");
  const corridorActive = pathname === "/app/corridors" || pathname.startsWith("/app/corridors/");
  const currentPage =
    currentGroup?.items.find((item) => isActive(pathname, item))?.label ??
    (pathname === "/app/business" ? "Overview" : walletActive ? "Wallet" : corridorActive ? "Why this route" : "Settings");
  const paymentAuditPath = pathname === "/app/audit" || pathname.startsWith("/app/audit/");
  const compact = collapsed && !mobileOpen;

  useEffect(() => setMobileOpen(false), [pathname]);
  useEffect(() => {
    const viewport = window.visualViewport;
    if (!viewport) return;
    let baselineHeight = window.innerHeight;
    let baselineWidth = window.innerWidth;
    const fit = () => {
      if (Math.abs(window.innerWidth - baselineWidth) > 80) { baselineHeight = window.innerHeight; baselineWidth = window.innerWidth; }
      const element = document.activeElement;
      const editing = element instanceof HTMLTextAreaElement || (element instanceof HTMLInputElement && !["checkbox", "radio", "button", "submit", "file", "range", "color", "hidden", "reset", "image"].includes(element.type)) || (element instanceof HTMLElement && element.isContentEditable);
      if (!editing) baselineHeight = window.innerHeight;
      const open = window.innerWidth < 768 && editing && Math.max(window.innerHeight, baselineHeight) - viewport.height > 120;
      const height = open ? Math.round(viewport.height) : 0;
      setKeyboard(current => current.open === open && current.height === height ? current : { open, height });
    };
    fit(); viewport.addEventListener("resize", fit); window.addEventListener("resize", fit); document.addEventListener("focusin", fit); document.addEventListener("focusout", fit);
    return () => { viewport.removeEventListener("resize", fit); window.removeEventListener("resize", fit); document.removeEventListener("focusin", fit); document.removeEventListener("focusout", fit); };
  }, []);
  useEffect(() => {
    const desktop = window.matchMedia("(min-width: 768px)");
    const closeOnDesktop = () => { if (desktop.matches) setMobileOpen(false); };
    desktop.addEventListener("change", closeOnDesktop);
    return () => desktop.removeEventListener("change", closeOnDesktop);
  }, []);

  // Collapsing is a per-viewer convenience; storage can be unavailable (private windows).
  useEffect(() => {
    try {
      setCollapsed(window.localStorage.getItem("railor.sidebar") === "collapsed");
    } catch {
      /* ignore */
    }
  }, []);
  const toggleCollapsed = () =>
    setCollapsed((v) => {
      try {
        window.localStorage.setItem("railor.sidebar", v ? "open" : "collapsed");
      } catch {
        /* ignore */
      }
      return !v;
    });

  const loadItems = useCallback(() => {
    const pageItems: typeof palette = groups.flatMap((g) => g.items).filter((item) => !item.hidden).map((item) => ({
      id: `page:${item.href}`,
      label: item.label,
      group: "Go to",
      href: item.href,
      keywords: item.href === "/app/fx" ? "fx monitor monitoring rates exchange rate alerts watchlist currency" : undefined,
    }));
    const navItems = NAV_GROUPS.flatMap((group) => group.items);
    const items: CommandItem[] = [...pageItems, ...palette.filter(p => visibleWorkspaceLink(p.href, company, companyTools) || (!guest && (p.href === "/app/payroll" || p.href === "/app/audit"))), { id: "page:/app/settings", label: "Settings", group: "Go to", href: "/app/settings" }, { id: "page:/help", label: "Help centre", group: "Go to", href: "/help", keywords: "support contact faq articles question" }, { id: "page:/app/wallet", label: "Wallet & billing", group: "Go to", href: "/app/wallet", keywords: "credit balance top up add money promo code billing history auto reload" }].map((p) => {
      const glyph: NavIconKey | undefined =
        p.id === "page:/app/wallet"
          ? "wallet"
          : p.id === "action:invite"
            ? "payroll"
            : p.id === "page:/app/settings"
              ? "settings"
              : p.id === "page:/help"
                ? "help"
                : navItems.find((item) => item.href === p.href || (!item.exact && p.href.startsWith(`${item.href}/`)))?.glyph;
      return {
        id: p.id,
        label: p.label,
        group: p.group,
        hint: p.hint,
        keywords: p.keywords,
        icon: p.group === "Provider"
          ? <ProviderLogo slug={p.id.replace(/^provider:/, "")} name={p.label} size={30} />
          : glyph ? <NavGlyph name={glyph} active size={17} tone="light" /> : undefined,
        run: () => {
          if (p.href.startsWith(pathname + "#")) window.location.hash = p.href.slice(pathname.length);
          else router.push(p.href);
        },
      };
    });
    const providerItems = items.filter((i) => i.group === "Provider");
    const featuredProviders = ["wise", "circle", "bridge"].flatMap((slug) => providerItems.find((i) => i.id === `provider:${slug}`) ?? []);
    const recent = [
      ...items.filter((i) => i.group === "Corridor").slice(0, 2),
      ...items.filter((i) => i.group === "Action").slice(0, 4),
      ...[...featuredProviders, ...providerItems.filter((i) => !featuredProviders.includes(i))].slice(0, 3),
    ];
    return { items, recent };
  }, [groups, palette, router, company, companyTools, guest, pathname]);

  const sidebarArea = area;
  const planActive = pathname === "/app/upgrade";
  const settingsActive = area === "Settings" && !walletActive && !planActive;

  return (
    <div className={cn("workspace-frame flex min-h-dvh bg-[var(--color-canvas)]", mobileStyles.frame)} style={{ ...(keyboard.open ? { "--workspace-mobile-nav-height": "0px", "--workspace-viewport-height": `${keyboard.height}px` } : {}) } as CSSProperties}>
      {mobileOpen ? (
        <button
          type="button"
          tabIndex={-1}
          aria-hidden="true"
          onClick={() => setMobileOpen(false)}
          className={sidebarStyles.scrim}
        />
      ) : null}

      <aside
        id="workspace-navigation"
        ref={drawerRef}
        role={mobileOpen ? "dialog" : undefined}
        aria-modal={mobileOpen || undefined}
        aria-label="Workspace menu"
        tabIndex={-1}
        className={cn("workspace-sidebar", sidebarStyles.sidebar)}
        data-open={mobileOpen}
        data-compact={compact}
      >
        <div className={sidebarStyles.brandRow}>
          <Link href={guest ? "/" : home} prefetch={false} aria-label={guest ? "Railor home" : "Workspace home"} className={sidebarStyles.brand} onClick={() => setMobileOpen(false)}>
            {compact ? <span className={sidebarStyles.mark}><RailorMark size={24} /></span> : <RailorLogo tone="light" height={34} />}
          </Link>
          <button type="button" onClick={() => setMobileOpen(false)} aria-label="Close menu" className={cn(sidebarStyles.control, sidebarStyles.close)}>
            <X size={19} aria-hidden />
          </button>
          <button
            type="button"
            onClick={toggleCollapsed}
            aria-label={compact ? "Expand sidebar" : "Collapse sidebar"}
            title={compact ? "Expand sidebar" : "Collapse sidebar"}
            className={cn(sidebarStyles.control, sidebarStyles.collapse)}
          >
            {compact ? <ChevronsRight size={16} aria-hidden /> : <ChevronsLeft size={16} aria-hidden />}
          </button>
        </div>

        {!guest && !isDemo && current && (
          <WorkspaceMenu key={current.id + ":" + mobileOpen} current={current} options={workspaces} compact={compact} onExpand={toggleCollapsed} />
        )}
        <nav aria-label="Workspace" className={sidebarStyles.nav}>
          {primary.map(({ title, items }) => (
            <div key={title} className={sidebarStyles.group}>
              {!compact && title !== "Workspace" && <p aria-hidden="true" className={sidebarStyles.groupTitle}>{title}</p>}
              <ul aria-label={title}>
                {items.map((item) => {
                  const active = isPrimaryNavActive(pathname, sidebarArea, item);
                  return (
                    <li key={item.href}>
                      <NavLink
                        soon={item.stage === "soon" && !isAdmin}
                        locked={lock(item.href)}
                        href={item.href}
                        title={compact ? item.label : undefined}
                        aria-label={compact ? item.label : undefined}
                        aria-current={active ? "page" : undefined}
                        className={sidebarStyles.link}
                        onClick={lock(item.href) ? () => askToSignIn(item) : () => setMobileOpen(false)}
                      >
                        {active && (
                          <span className={sidebarStyles.activePlate} aria-hidden />
                        )}
                        <span className={sidebarStyles.linkIcon}><NavGlyph name={item.glyph} active={active} tone="dark" size={18} /></span>
                        {!compact && <>
                          <span className={sidebarStyles.linkLabel}>{item.label}</span>
                          {item.inviteOnly && !sundayInvited ? <LockKeyhole size={14} aria-label="Invite only" /> : item.stage && <span className={sidebarStyles.stageBadge}><StageBadge stage={item.href === "/app/ask" && isAdmin ? "beta" : item.stage} /></span>}
                          {active && !item.stage && <ArrowUpRight className={sidebarStyles.currentArrow} size={14} aria-hidden />}
                        </>}
                      </NavLink>
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
        </nav>

        <div className={sidebarStyles.footer}>
          {guest ? (compact ? (
            <Link href={signUpHref("/app/prices")} className={sidebarStyles.link} title="Sign in" aria-label="Sign in">
              <span className={sidebarStyles.linkIcon}><NavGlyph name="sign-in" active tone="dark" size={18} /></span>
            </Link>
          ) : (
            <section className={sidebarStyles.plan} aria-label="Sign in">
              <div className={sidebarStyles.planRow}><strong>Free to start</strong></div>
              <p>Sign in to save routes, get rate alerts and open the rest of your workspace.</p>
              <Link href={signUpHref("/app/prices")} className={sidebarStyles.guestCta}>Sign in</Link>
            </section>
          )) : compact ? (
            <Link href="/app/upgrade" prefetch={false} className={sidebarStyles.link} title="Manage plan" aria-label="Manage plan" aria-current={planActive ? "page" : undefined}>
              <span className={sidebarStyles.linkIcon}><NavGlyph name="plan" active={planActive} tone="dark" size={18} /></span>
            </Link>
          ) : (
            <section className={sidebarStyles.plan} aria-label="Workspace plan">
              <div className={sidebarStyles.planRow}><strong>{planUsage.name} plan</strong><Link href="/app/upgrade" prefetch={false} aria-current={planActive ? "page" : undefined} onClick={() => setMobileOpen(false)}>Manage plan</Link></div>
              {area === "Developers" && <>
                <div className={sidebarStyles.planUsage}><span>API requests today</span><span>{planUsage.used.toLocaleString("en-US")} / {planUsage.limit.toLocaleString("en-US")}</span></div>
                <div className={sidebarStyles.planMeter} role="meter" aria-label="API requests used today" aria-valuemin={0} aria-valuemax={planUsage.limit} aria-valuenow={Math.min(planUsage.limit, planUsage.used)}>
                  <span style={{ width: `${Math.min(100, planUsage.used / planUsage.limit * 100)}%` }} />
                </div>
              </>}
              {planUsage.accessUntil ? <p>Access through {planUsage.accessUntil}</p> : null}
            </section>
          )}
          <Link
            href="/help" prefetch={false}
            title={compact ? "Help centre" : undefined}
            aria-label={compact ? "Help centre" : undefined}
            className={cn(sidebarStyles.link, sidebarStyles.settings)}
            onClick={() => setMobileOpen(false)}
          >
            <span className={sidebarStyles.linkIcon}><NavGlyph name="help" tone="dark" size={18} /></span>
            {!compact && <span className={sidebarStyles.linkLabel}>Help centre</span>}
          </Link>
          {walletBalanceCents !== null ? (
            <Link
              href="/app/wallet" prefetch={false}
              className={walletStyles.pillLink}
              data-compact={compact}
              aria-current={walletActive ? "page" : undefined}
              aria-label={`Wallet, ${formatCents(walletBalanceCents)} credit`}
              title={compact ? `Wallet ${formatCents(walletBalanceCents)}` : undefined}
              onClick={() => setMobileOpen(false)}
            >
              <PendingLink />
              <span className={walletStyles.pillIcon}><Wallet size={15} aria-hidden /></span>
              {!compact && <>
                <span className={walletStyles.pillLabel}>Wallet{" "}</span>
                <span className={walletStyles.pillAmount}>{formatCents(walletBalanceCents)}</span>
              </>}
            </Link>
          ) : null}
          {!guest && (
            compact ? (
              <Link
                href="/app/settings" prefetch={false}
                className={sidebarStyles.accountCompact}
                aria-current={settingsActive ? "page" : undefined}
                aria-label="Your profile and settings"
                title={`${userName ?? orgName} · Profile & settings`}
                onClick={() => setMobileOpen(false)}
              >
                <PendingLink />
                <UserAvatar src={userAvatar} name={userName} email={userEmail} size={32} />
              </Link>
            ) : (
              <Link
                href="/app/settings" prefetch={false}
                className={sidebarStyles.account}
                aria-current={settingsActive ? "page" : undefined}
                onClick={() => setMobileOpen(false)}
                aria-label="Your profile and settings"
              >
                <PendingLink />
                <UserAvatar src={userAvatar} name={userName} email={userEmail} size={32} />
                <span className={sidebarStyles.accountText}>
                  <strong title={userName ?? orgName}>{userName ?? orgName}</strong>
                  <small title={userEmail}>{userEmail}</small>
                </span>
              </Link>
            )
          )}
          {!guest && <form action="/api/auth/signout" method="post" onSubmit={() => setSigningOut(true)} className="md:hidden">
              <input type="hidden" name="next" value="/login?signedOut=1" />
            <button type="submit" disabled={signingOut} className={sidebarStyles.link}>
              <span className={sidebarStyles.linkIcon}><NavGlyph name="sign-out" tone="dark" size={18} /></span>
              <span className={sidebarStyles.linkLabel}>{signingOut ? "Signing out…" : "Sign out"}</span>
            </button>
          </form>}
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        {isDemo ? (
          <div className="flex flex-wrap items-center justify-center gap-x-2 gap-y-1 bg-[var(--color-action)] px-4 py-1.5 text-center text-[12.5px] font-medium text-white">
            <span>Demo workspace · shared and reset on each demo visit.</span>
            <Link href="/login" className="underline decoration-white/50 underline-offset-2 hover:decoration-white">
              Create a workspace →
            </Link>
          </div>
        ) : null}
        <header className="workspace-topbar sticky top-0 z-30 flex min-h-[72px] items-center gap-2 border-b border-[var(--color-line)] bg-[var(--color-paper)]/95 px-3 py-3 backdrop-blur sm:gap-3 sm:px-7">
          <button
            type="button"
            onClick={() => setMobileOpen(true)}
            aria-label="Open menu"
            aria-expanded={mobileOpen}
            aria-controls="workspace-navigation"
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-[var(--color-ink-soft)] hover:bg-[var(--color-sand)] md:hidden"
          >
            <Menu size={19} />
          </button>
          <Link href={guest ? "/" : "/app/prices"} prefetch={false} aria-label={guest ? "Railor home" : "Compare transfers"} className="mr-1 shrink-0 md:hidden"><RailorMark size={23} /></Link>
          <div className="mr-auto hidden min-w-0 items-center gap-2 text-[12px] lg:flex">
            {paymentAuditPath || pathname === "/app/payments" ? (
              <span className="truncate font-semibold">{currentPage}</span>
            ) : (
              <>
                <span className="text-[var(--color-muted)]">{pathname === "/app/sunday" && !company ? "Personal" : area === currentPage ? "Workspace" : area}</span>
                <span aria-hidden className="text-[var(--color-faint)]">/</span>
                <span className="truncate font-semibold">{currentPage}</span>
              </>
            )}
          </div>
          {!guest && <CommandPalette loadItems={loadItems} brand={<RailorMark size={22} />} />}
          <span className="flex-1 lg:hidden" />
          {guest ? (
            <Link
              href={signUpHref("/app/prices")}
              className="inline-flex min-h-10 shrink-0 items-center rounded-xl bg-[var(--color-action)] px-3.5 text-[12px] font-semibold text-white transition hover:bg-[var(--color-orange-deep)]"
            >
              <LogIn size={16} aria-hidden className="mr-2" />Sign in
            </Link>
          ) : (<>
            <Link
              href="/app/prices"
              prefetch={false}
              aria-label="New transfer"
              className="inline-flex min-h-10 shrink-0 items-center rounded-xl bg-[var(--color-action)] px-3 text-[12px] font-semibold text-white transition hover:bg-[var(--color-orange-deep)] sm:px-3.5"
            >
              <ArrowLeftRight size={16} aria-hidden className="mr-2" />
              <span className="sm:hidden">Transfer</span>
              <span className="hidden sm:inline">New transfer</span>
            </Link>
            <form action="/api/auth/signout" method="post" onSubmit={() => setSigningOut(true)} className="hidden md:block">
              <input type="hidden" name="next" value="/login?signedOut=1" />
              <button
                type="submit" disabled={signingOut}
                className="min-h-10 rounded-xl px-3 text-[12px] text-[var(--color-muted)] transition hover:bg-[var(--color-sand)] hover:text-[var(--color-ink)]"
              >
                {signingOut ? "Signing out…" : "Sign out"}
              </button>
            </form>
          </>)}
        </header>

        <main id="main" className={cn("min-w-0 flex-1 px-4 py-6 sm:px-7 sm:py-8", mobileStyles.main)}>
          <div className="mx-auto max-w-[1320px]">
            {area === "Developers" && (
              <nav aria-label="Developer tools" className="mb-6 flex gap-1 overflow-x-auto whitespace-nowrap border-b border-[var(--color-line)] pb-3 text-sm font-medium md:hidden">
                {DEVELOPER_LINKS.map(item => (
                  <Link key={item.href} href={item.href} prefetch={false} aria-current={isActive(pathname, item) ? "page" : undefined}
                    className="inline-flex min-h-10 items-center rounded-xl px-3 hover:bg-[var(--color-sand)] aria-[current=page]:bg-[var(--color-ink)] aria-[current=page]:text-white">
                    {item.label}
                  </Link>
                ))}
              </nav>
            )}
            <HistoryScope.Provider value={historyScope}>
              <DashboardPreview.Provider value={preview}>{children}</DashboardPreview.Provider>
            </HistoryScope.Provider>
          </div>
        </main>
      </div>
      <MobileGlassNav
        pathname={pathname}
        area={area}
        mobileOpen={mobileOpen}
        hidden={mobileOpen || keyboard.open}
        lock={lock}
        onAskToSignIn={askToSignIn}
        onOpenMore={() => setMobileOpen(true)}
      />
      <GuestGate target={gate} onClose={() => setGate(null)} />
    </div>
  );
}
