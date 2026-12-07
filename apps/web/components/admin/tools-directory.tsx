"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import {
  Activity,
  ArrowUpRight,
  Banknote,
  Bot,
  Building2,
  CheckCircle2,
  ClipboardCheck,
  Code2,
  Coins,
  Compass,
  FileClock,
  Globe2,
  KeyRound,
  LayoutDashboard,
  Map as MapIcon,
  Megaphone,
  Newspaper,
  Plug,
  Radar,
  ReceiptText,
  ScrollText,
  Search,
  ShieldCheck,
  Sparkles,
  Users,
  Wallet,
  X,
  type LucideIcon,
} from "lucide-react";
import { adminRouteHref, mainAppHref } from "../../lib/admin-host";
import {
  ADMIN_TOOL_CATEGORIES,
  ADMIN_TOOLS,
  type AdminToolBadgeKey,
  type AdminToolCategory,
  type AdminToolItem,
} from "../../lib/admin-tools";

const ICONS: Record<AdminToolItem["icon"], LucideIcon> = {
  layout: LayoutDashboard,
  banknote: Banknote,
  building: Building2,
  plug: Plug,
  megaphone: Megaphone,
  clipboard: ClipboardCheck,
  fileclock: FileClock,
  newspaper: Newspaper,
  radar: Radar,
  globe: Globe2,
  activity: Activity,
  scroll: ScrollText,
  key: KeyRound,
  sparkles: Sparkles,
  bot: Bot,
  shield: ShieldCheck,
  check: CheckCircle2,
  coins: Coins,
  compass: Compass,
  receipt: ReceiptText,
  users: Users,
  wallet: Wallet,
  code: Code2,
  map: MapIcon,
};

const STATUS_STYLE: Record<AdminToolItem["status"], string> = {
  "Admin Console": "border-slate-200 bg-slate-100 text-slate-700",
  "Invite only": "border-[#6c5ce7]/30 bg-[#f1efff] text-[#4a3bc4]",
  "Admin Preview": "border-[#ff7a3d]/30 bg-[#fff3ec] text-[#c94a1f]",
  Live: "border-emerald-200 bg-emerald-50 text-emerald-700",
};

interface ToolsDirectoryProps {
  onAdminHost: boolean;
  mainOrigin: string;
  badges: Partial<Record<AdminToolBadgeKey, number>>;
}

export function ToolsDirectory({ onAdminHost, mainOrigin, badges }: ToolsDirectoryProps) {
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState<AdminToolCategory | "all">("all");

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return ADMIN_TOOLS.filter((tool) => {
      if (category !== "all" && tool.category !== category) return false;
      if (!q) return true;
      return `${tool.name} ${tool.tagline} ${tool.description} ${tool.status} ${tool.href}`.toLowerCase().includes(q);
    });
  }, [query, category]);

  const sections = useMemo(() => {
    const cats = category === "all" ? ADMIN_TOOL_CATEGORIES : ADMIN_TOOL_CATEGORIES.filter((c) => c.id === category);
    return cats
      .map((cat) => ({
        ...cat,
        tools: filtered.filter((t) => t.category === cat.id),
      }))
      .filter((section) => section.tools.length > 0);
  }, [category, filtered]);

  return (
    <div className="flex flex-col gap-6">
      {/* Search + Category filter toolbar */}
      <div className="flex flex-col gap-3 rounded-2xl border border-[var(--color-line)] bg-[var(--color-surface)] p-4 shadow-[0_1px_2px_rgba(15,23,42,0.04)] sm:flex-row sm:items-center sm:justify-between">
        <div className="relative flex flex-1 items-center">
          <Search size={15} className="pointer-events-none absolute left-3.5 text-[var(--color-faint)]" aria-hidden />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search 25 tools (Switchman, globe, payroll…)"
            aria-label="Search Railor tools"
            className="h-10 w-full rounded-xl border border-[var(--color-line)] bg-[var(--color-paper)] pl-9 pr-8 text-[13.5px] outline-none transition focus:border-[var(--color-ink)] focus:bg-white"
          />
          {query ? (
            <button
              type="button"
              onClick={() => setQuery("")}
              aria-label="Clear search"
              className="absolute right-2.5 grid size-6 place-items-center rounded-md text-[var(--color-muted)] hover:bg-[var(--color-sand)]"
            >
              <X size={13} />
            </button>
          ) : null}
        </div>
        <div className="flex flex-wrap gap-1.5" role="tablist" aria-label="Tool categories">
          {([
            { id: "all", label: `All (${ADMIN_TOOLS.length})` },
            ...ADMIN_TOOL_CATEGORIES.map((c) => ({
              id: c.id,
              label: `${c.label.split(" ")[0]} (${ADMIN_TOOLS.filter((t) => t.category === c.id).length})`,
            })),
          ] as const).map((tab) => {
            const active = category === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setCategory(tab.id)}
                className={`min-h-9 rounded-full border px-3.5 text-[12px] font-semibold transition ${
                  active
                    ? "border-[var(--color-ink)] bg-[var(--color-ink)] text-white"
                    : "border-[var(--color-line)] bg-[var(--color-paper)] text-[var(--color-ink-soft)] hover:border-[var(--color-line-strong)]"
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Grouped Tool Cards */}
      {sections.length ? (
        sections.map((section) => (
          <section key={section.id} className="flex flex-col gap-3">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <div>
                <h2 className="text-[16px] font-semibold tracking-[-0.02em] text-[var(--color-ink)]">
                  {section.label}{" "}
                  <span className="font-mono text-[12.5px] font-normal text-[var(--color-muted)]">
                    · {section.tools.length}
                  </span>
                </h2>
                <p className="text-[12.5px] text-[var(--color-muted)]">{section.description}</p>
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
              {section.tools.map((tool) => {
                const Icon = ICONS[tool.icon];
                const badgeCount = tool.badgeKey ? badges[tool.badgeKey] ?? 0 : 0;
                const href =
                  tool.scope === "admin"
                    ? adminRouteHref(tool.href, onAdminHost)
                    : mainAppHref(tool.href, onAdminHost, mainOrigin);
                const external = tool.scope === "app" && onAdminHost;

                const cardBody = (
                  <>
                    <div className="flex items-start justify-between gap-2">
                      <span className="grid size-10 shrink-0 place-items-center rounded-xl border border-[var(--color-line)] bg-[var(--color-paper)] text-[var(--color-ink)] transition group-hover:border-[#ff7a3d]/40 group-hover:bg-[#fff4ee] group-hover:text-[#c94a1f]">
                        <Icon size={18} aria-hidden />
                      </span>
                      <div className="flex items-center gap-1.5">
                        {badgeCount > 0 ? (
                          <span className="rounded-full bg-[#ff7a3d] px-2 py-0.5 font-mono text-[11px] font-bold text-white tabular">
                            {badgeCount} pending
                          </span>
                        ) : null}
                        <span className={`rounded-full border px-2 py-0.5 text-[11px] font-semibold ${STATUS_STYLE[tool.status]}`}>
                          {tool.status}
                        </span>
                      </div>
                    </div>

                    <div className="mt-1">
                      <h3 className="flex items-center gap-1.5 text-[14.5px] font-semibold text-[var(--color-ink)] group-hover:text-[#c94a1f]">
                        {tool.name}
                        <ArrowUpRight
                          size={14}
                          className="shrink-0 opacity-45 transition group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:opacity-100"
                          aria-hidden
                        />
                      </h3>
                      <p className="mt-0.5 font-mono text-[11.5px] text-[var(--color-faint)]">{tool.tagline}</p>
                      <p className="mt-2 text-[12.5px] leading-relaxed text-[var(--color-muted)]">{tool.description}</p>
                    </div>

                    <div className="mt-auto flex items-center justify-between border-t border-[var(--color-line)] pt-2.5 font-mono text-[11px] text-[var(--color-faint)]">
                      <span className="truncate">{tool.href}</span>
                      <span className="shrink-0 font-sans text-[11.5px] font-semibold text-[var(--color-ink-soft)] group-hover:text-[#c94a1f]">
                        Open →
                      </span>
                    </div>
                  </>
                );

                const className =
                  "group flex flex-col gap-2.5 rounded-2xl border border-[var(--color-line)] bg-[var(--color-surface)] p-4 transition hover:-translate-y-0.5 hover:border-[var(--color-line-strong)] hover:shadow-[0_14px_30px_-20px_rgba(15,23,42,0.3)]";

                return external ? (
                  <a key={tool.id} href={href} target="_blank" rel="noreferrer noopener" className={className}>
                    {cardBody}
                  </a>
                ) : (
                  <Link key={tool.id} href={href} className={className}>
                    {cardBody}
                  </Link>
                );
              })}
            </div>
          </section>
        ))
      ) : (
        <div className="rounded-2xl border border-dashed border-[var(--color-line-strong)] bg-[var(--color-surface)] p-10 text-center">
          <p className="text-[14px] font-semibold text-[var(--color-ink)]">No tools match “{query}”</p>
          <p className="mt-1 text-[13px] text-[var(--color-muted)]">Try searching for payments, globe, payroll, fees, Switchman, or discovery.</p>
          <button
            type="button"
            onClick={() => {
              setQuery("");
              setCategory("all");
            }}
            className="mt-4 rounded-full bg-[var(--color-ink)] px-4 py-2 text-[12.5px] font-semibold text-white"
          >
            Show all tools
          </button>
        </div>
      )}
    </div>
  );
}
