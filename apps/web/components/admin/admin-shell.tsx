"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import {
  Activity,
  ChartColumn,
  ArrowUpRight,
  Banknote,
  Building2,
  ClipboardCheck,
  FileClock,
  Globe2,
  HandCoins,
  KeyRound,
  LayoutDashboard,
  LayoutGrid,
  LogOut,
  MailPlus,
  Megaphone,
  Menu,
  Newspaper,
  Plug,
  Radar,
  ScrollText,
  ShieldAlert,
  X,
  type LucideIcon,
} from "lucide-react";
import { cn, useModalFocus } from "@railor/ui";
import { adminRouteHref, mainAppHref } from "../../lib/admin-host";
import { ADMIN_TOOLS } from "../../lib/admin-tools";
import { RailorMark } from "../marketing/nav";
import { RailorLogo } from "../brand";

interface NavItem {
  href: string;
  label: string;
  icon: LucideIcon;
  exact?: boolean;
  badgeKey?: "unknownPayments" | "pendingReview" | "newsDrafts" | "discoveryPending";
  countPill?: number;
}

const NAV_GROUPS: ReadonlyArray<{ label: string; items: readonly NavItem[] }> = [
  {
    label: "Command",
    items: [
      { href: "/admin", label: "Overview", icon: LayoutDashboard, exact: true },
      { href: "/admin/tools", label: "All tools", icon: LayoutGrid, countPill: ADMIN_TOOLS.length },
    ],
  },
  {
    label: "Money & Risk",
    items: [
      { href: "/admin/payments", label: "Payments ops", icon: Banknote, badgeKey: "unknownPayments" },
      { href: "/admin/organizations", label: "Organizations", icon: Building2 },
      { href: "/admin/providers", label: "Providers", icon: Plug },
      { href: "/admin/access", label: "Plan access", icon: KeyRound },
    ],
  },
  {
    label: "Data & Intelligence",
    items: [
      { href: "/admin/review", label: "Review queue", icon: ClipboardCheck, badgeKey: "pendingReview" },
      { href: "/admin/fees", label: "Fee changes", icon: FileClock },
      { href: "/admin/alerts", label: "Provider news", icon: Newspaper, badgeKey: "newsDrafts" },
      { href: "/admin/discovery", label: "Web discovery", icon: Radar, badgeKey: "discoveryPending" },
      { href: "/admin/research", label: "Country research", icon: Globe2 },
    ],
  },
  {
    label: "Growth & Audit",
    items: [
      { href: "/admin/aeo", label: "AI visibility", icon: Radar },
      { href: "/admin/visitors", label: "Visitors", icon: ChartColumn },
      { href: "/admin/widgets", label: "Widget requests", icon: MailPlus },
      { href: "/admin/invites", label: "Sunday invites", icon: MailPlus },
      { href: "/admin/promotions", label: "Promotions", icon: Megaphone },
      { href: "/admin/affiliates", label: "Partner links", icon: HandCoins },
      { href: "/admin/usage", label: "Usage & demand", icon: Activity },
      { href: "/admin/audit", label: "Audit log", icon: ScrollText },
    ],
  },
];

const ALL_NAV_ITEMS = NAV_GROUPS.flatMap((g) => g.items);

export interface AdminShellAlerts {
  unknownPayments: number;
  pendingReview: number;
  newsDrafts?: number;
  discoveryPending?: number;
  paused: boolean;
}

export function AdminShell({
  email,
  alerts,
  onAdminHost = false,
  mainOrigin = "https://www.railor.xyz",
  children,
}: {
  email: string;
  alerts: AdminShellAlerts;
  onAdminHost?: boolean;
  mainOrigin?: string;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const drawerRef = useModalFocus<HTMLElement>(open, () => setOpen(false));

  useEffect(() => setOpen(false), [pathname]);
  useEffect(() => {
    const desktop = window.matchMedia("(min-width: 768px)");
    const closeOnDesktop = () => {
      if (desktop.matches) setOpen(false);
    };
    desktop.addEventListener("change", closeOnDesktop);
    return () => desktop.removeEventListener("change", closeOnDesktop);
  }, []);

  const isActive = (item: NavItem) => {
    const target = adminRouteHref(item.href, onAdminHost);
    if (item.exact) {
      return pathname === target || pathname === item.href;
    }
    return (
      pathname === target ||
      pathname.startsWith(`${target}/`) ||
      pathname === item.href ||
      pathname.startsWith(`${item.href}/`)
    );
  };

  const currentNav = ALL_NAV_ITEMS.find(isActive) ?? ALL_NAV_ITEMS[0]!;
  const badgeCounts: Record<NonNullable<NavItem["badgeKey"]>, number> = {
    unknownPayments: alerts.unknownPayments,
    pendingReview: alerts.pendingReview,
    newsDrafts: alerts.newsDrafts ?? 0,
    discoveryPending: alerts.discoveryPending ?? 0,
  };
  const totalAttention =
    alerts.unknownPayments + alerts.pendingReview + (alerts.newsDrafts ?? 0) + (alerts.discoveryPending ?? 0);

  const overviewHref = adminRouteHref("/admin", onAdminHost);
  const toolsHref = adminRouteHref("/admin/tools", onAdminHost);
  const appHref = mainAppHref("/app", onAdminHost, mainOrigin);
  const signOutNext = adminRouteHref("/admin/login", onAdminHost);

  return (
    <div className="admin-frame flex min-h-dvh bg-[#f5f3ee] text-[var(--color-ink)]">
      {open ? (
        <button
          type="button"
          aria-label="Close menu"
          onClick={() => setOpen(false)}
          className="fixed inset-0 z-40 bg-black/45 backdrop-blur-[2px] md:hidden"
        />
      ) : null}

      <aside
        ref={drawerRef}
        role={open ? "dialog" : undefined}
        aria-modal={open || undefined}
        aria-label="Operations menu"
        tabIndex={-1}
        className={cn(
          "workspace-sidebar fixed inset-y-0 left-0 z-50 flex h-dvh w-[264px] flex-col border-r border-white/10 bg-[#0b0f18] bg-[radial-gradient(120%_45%_at_0%_0%,rgba(255,122,61,0.14),transparent_65%)] px-3.5 py-4 text-white transition-[transform,visibility] md:sticky md:top-0 md:visible md:translate-x-0",
          open ? "visible translate-x-0" : "invisible -translate-x-full",
        )}
      >
        {/* Brand + subdomain pill */}
        <div className="mb-3 flex items-center gap-2 px-2 py-1">
          <Link href={overviewHref} aria-label="Railor operations overview" className="flex items-center gap-2">
            <RailorLogo tone="light" height={28} priority />
          </Link>
          <span className="rounded-md border border-[#ff7a3d]/35 bg-[#ff7a3d]/15 px-1.5 py-0.5 font-mono text-[10px] font-bold uppercase tracking-[0.14em] text-[#ff9f72]">
            Admin
          </span>
          <button
            type="button"
            aria-label="Close menu"
            onClick={() => setOpen(false)}
            className="ml-auto grid size-8 place-items-center rounded-lg text-slate-400 hover:bg-white/10 hover:text-white md:hidden"
          >
            <X size={17} />
          </button>
        </div>

        <div className="mb-3 flex items-center justify-between rounded-xl border border-white/10 bg-white/[0.04] px-2.5 py-1.5 font-mono text-[11px] text-slate-300">
          <span className="inline-flex items-center gap-1.5 truncate">
            <span className={`size-1.5 rounded-full ${alerts.paused ? "bg-rose-500" : "bg-emerald-400"}`} />
            admin.railor.xyz
          </span>
          <span className="text-[10px] uppercase tracking-wider text-slate-500">Ops</span>
        </div>

        {alerts.paused ? (
          <Link
            href={adminRouteHref("/admin/payments", onAdminHost)}
            className="mb-3 flex items-center gap-2 rounded-xl border border-rose-500/40 bg-rose-600/90 px-3 py-2 text-[12px] font-semibold text-white shadow-sm"
          >
            <ShieldAlert size={15} aria-hidden className="shrink-0" />
            <span>Payments paused platform-wide</span>
          </Link>
        ) : null}

        {/* Grouped Navigation */}
        <nav
          aria-label="Operations"
          className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto overscroll-contain pr-1 [color-scheme:dark] [scrollbar-color:rgba(255,255,255,0.16)_transparent] [scrollbar-width:thin]"
        >
          {NAV_GROUPS.map((group) => (
            <div key={group.label} className="flex flex-col gap-0.5">
              <p className="px-2.5 pb-0.5 font-mono text-[10px] font-semibold uppercase tracking-[0.16em] text-slate-500">
                {group.label}
              </p>
              {group.items.map((item) => {
                const active = isActive(item);
                const badgeCount = item.badgeKey ? badgeCounts[item.badgeKey] : 0;
                const href = adminRouteHref(item.href, onAdminHost);
                return (
                  <Link
                    key={item.href}
                    href={href}
                    onClick={() => setOpen(false)}
                    aria-current={active ? "page" : undefined}
                    className={cn(
                      "flex min-h-8 items-center gap-2.5 rounded-xl px-2.5 py-1.5 text-[13px] transition-colors",
                      active
                        ? "bg-white/[0.12] font-semibold text-white shadow-[inset_0_0_0_1px_rgba(255,255,255,0.1)]"
                        : "text-slate-300/80 hover:bg-white/[0.06] hover:text-white",
                    )}
                  >
                    <item.icon
                      size={15}
                      aria-hidden
                      className={active ? "text-[#ff8a50]" : "text-slate-400"}
                    />
                    <span className="flex-1 truncate">{item.label}</span>
                    {badgeCount > 0 ? (
                      <span className="rounded-full bg-[#ff7a3d] px-1.5 py-0.5 font-mono text-[10.5px] font-bold leading-none text-[#170c05] tabular">
                        {badgeCount}
                      </span>
                    ) : item.countPill ? (
                      <span className="rounded-full bg-white/10 px-1.5 py-0.5 font-mono text-[10.5px] font-semibold leading-none text-slate-300 tabular">
                        {item.countPill}
                      </span>
                    ) : null}
                  </Link>
                );
              })}
            </div>
          ))}
        </nav>

        {/* Operator Profile + Sign Out */}
        <div className="mt-3 flex flex-col gap-2.5 border-t border-white/10 pt-3">
          <div className="flex items-center gap-2.5 px-1">
            <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-[#ff7a3d]/20 font-mono text-[12px] font-bold uppercase text-[#ff9f72]">
              {email.charAt(0)}
            </span>
            <div className="min-w-0 flex-1">
              <p className="truncate text-[12.5px] font-semibold text-white">{email}</p>
              <p className="font-mono text-[10.5px] text-slate-400">Authorized operator</p>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-1.5">
            {onAdminHost ? (
              <a
                href={appHref}
                target="_blank"
                rel="noreferrer noopener"
                className="inline-flex min-h-8 items-center justify-center gap-1 rounded-lg border border-white/12 bg-white/[0.04] px-2 text-[11.5px] font-semibold text-slate-200 transition hover:bg-white/[0.1]"
              >
                Railor app <ArrowUpRight size={12} aria-hidden />
              </a>
            ) : (
              <Link
                href="/app"
                className="inline-flex min-h-8 items-center justify-center gap-1 rounded-lg border border-white/12 bg-white/[0.04] px-2 text-[11.5px] font-semibold text-slate-200 transition hover:bg-white/[0.1]"
              >
                Railor app <ArrowUpRight size={12} aria-hidden />
              </Link>
            )}
            <form action="/api/auth/signout" method="post" className="contents">
              <input type="hidden" name="next" value={signOutNext} />
              <button
                type="submit"
                className="inline-flex min-h-8 items-center justify-center gap-1 rounded-lg border border-white/12 bg-white/[0.04] px-2 text-[11.5px] font-semibold text-slate-300 transition hover:border-rose-400/40 hover:bg-rose-500/15 hover:text-rose-200"
              >
                <LogOut size={12} aria-hidden />
                Sign out
              </button>
            </form>
          </div>
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        {/* Sticky Executive Top Command Bar */}
        <header className="workspace-topbar sticky top-0 z-30 flex min-h-[64px] items-center gap-3 border-b border-[#e5e0d6] bg-[#faf8f4]/90 px-4 py-2.5 backdrop-blur-md sm:px-8">
          <button
            type="button"
            aria-label="Open menu"
            aria-expanded={open}
            onClick={() => setOpen(true)}
            className="grid size-9 place-items-center rounded-xl border border-[var(--color-line)] bg-white hover:bg-[var(--color-sand)] md:hidden"
          >
            <Menu size={18} />
          </button>
          <Link href={overviewHref} aria-label="Railor operations overview" className="shrink-0 md:hidden">
            <RailorMark size={22} />
          </Link>

          <div className="flex min-w-0 items-center gap-2 text-[12.5px]">
            <span className="hidden rounded-md border border-[#e5e0d6] bg-white px-2 py-0.5 font-mono text-[11px] font-semibold text-[var(--color-muted)] sm:inline">
              admin.railor.xyz
            </span>
            <span aria-hidden className="hidden text-[var(--color-faint)] sm:inline">/</span>
            <span className="truncate font-semibold text-[var(--color-ink)]">{currentNav.label}</span>
          </div>

          <div className="ml-auto flex items-center gap-2">
            {/* Live Health Status Pill */}
            <Link
              href={alerts.paused ? adminRouteHref("/admin/payments", onAdminHost) : totalAttention > 0 ? overviewHref : toolsHref}
              className={cn(
                "hidden items-center gap-1.5 rounded-full border px-3 py-1 text-[11.5px] font-semibold transition sm:inline-flex",
                alerts.paused
                  ? "border-rose-300 bg-rose-50 text-rose-700"
                  : totalAttention > 0
                    ? "border-amber-300 bg-amber-50 text-amber-800"
                    : "border-emerald-200 bg-emerald-50 text-emerald-700",
              )}
            >
              <span
                className={cn(
                  "size-1.5 rounded-full",
                  alerts.paused ? "bg-rose-600" : totalAttention > 0 ? "bg-amber-500" : "bg-emerald-500",
                )}
              />
              {alerts.paused
                ? "Payments paused"
                : totalAttention > 0
                  ? `${totalAttention} ${totalAttention === 1 ? "item" : "items"} to review`
                  : "All systems normal"}
            </Link>

            <Link
              href={toolsHref}
              className="inline-flex min-h-9 items-center gap-1.5 rounded-xl border border-[var(--color-line-strong)] bg-white px-3 text-[12px] font-semibold text-[var(--color-ink)] shadow-[0_1px_2px_rgba(15,23,42,0.04)] transition hover:border-[var(--color-ink)]"
            >
              <LayoutGrid size={13} aria-hidden className="text-[#c94a1f]" />
              <span>All tools</span>
            </Link>

            {onAdminHost ? (
              <a
                href={appHref}
                target="_blank"
                rel="noreferrer noopener"
                className="hidden min-h-9 items-center gap-1 rounded-xl bg-[var(--color-ink)] px-3 text-[12px] font-semibold text-white transition hover:bg-[#2a2520] sm:inline-flex"
              >
                Dashboard <ArrowUpRight size={13} aria-hidden />
              </a>
            ) : (
              <Link
                href="/app"
                className="hidden min-h-9 items-center gap-1 rounded-xl bg-[var(--color-ink)] px-3 text-[12px] font-semibold text-white transition hover:bg-[#2a2520] sm:inline-flex"
              >
                Dashboard <ArrowUpRight size={13} aria-hidden />
              </Link>
            )}
          </div>
        </header>

        <main id="main" className="min-w-0 flex-1 px-4 py-6 sm:px-8 sm:py-8">
          <div key={pathname} className="railor-page-in mx-auto flex max-w-[1280px] flex-col gap-6">
            {children}
          </div>
        </main>
      </div>
    </div>
  );
}

export function AdminHeader({
  eyebrow = "Railor Operations",
  title,
  description,
  action,
}: {
  eyebrow?: string;
  title: string;
  description: string;
  action?: React.ReactNode;
}) {
  return (
    <header className="flex flex-wrap items-end justify-between gap-4 border-b border-[#e5e0d6] pb-5">
      <div className="max-w-2xl">
        <p className="inline-flex items-center gap-2 font-mono text-[11px] font-semibold uppercase tracking-[0.16em] text-[#c94a1f]">
          <span className="h-px w-4 bg-[#ff7a3d]" aria-hidden />
          {eyebrow}
        </p>
        <h1 className="mt-1.5 font-display text-[clamp(1.75rem,3vw,2.4rem)] font-semibold leading-[1.08] tracking-[-0.03em] text-[var(--color-ink)]">
          {title}
        </h1>
        <p className="mt-1.5 text-[13.5px] leading-relaxed text-[var(--color-muted)]">{description}</p>
      </div>
      {action ? <div className="flex shrink-0 flex-wrap items-center gap-2">{action}</div> : null}
    </header>
  );
}
