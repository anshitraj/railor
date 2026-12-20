"use client";

import Link from "next/link";
import { useState } from "react";
import { PendingLink } from "./pending-link";
import type { WorkspaceArea } from "../../lib/workspace-navigation";
import { NavGlyph, type NavIconKey } from "./nav-icons";
import mobileStyles from "./mobile-navigation.module.css";

interface MobileTab {
  id: "saved" | "convert" | "compare" | "activity";
  href: string;
  label: string;
  glyph: NavIconKey;
}

const MOBILE_TABS: MobileTab[] = [
  { id: "convert", href: "/app/prices", label: "Convert", glyph: "convert" },
  { id: "compare", href: "/app/compare", label: "Compare", glyph: "compare" },
  { id: "saved", href: "/app/saved", label: "Saved", glyph: "saved" },
  { id: "activity", href: "/app/payments", label: "History", glyph: "activity" },
];

export interface MobileGlassNavProps {
  pathname: string;
  area: WorkspaceArea;
  mobileOpen: boolean;
  hidden: boolean;
  lock: (href: string) => boolean;
  onAskToSignIn: (item: { href: string; label: string }) => void;
  onOpenMore: () => void;
}

function resolveActiveIndex(pathname: string, area: WorkspaceArea, mobileOpen: boolean): number {
  if (mobileOpen) return 4;
  if (pathname === "/app" || pathname === "/app/prices") return 0;
  if (area === "Routes") return 1;
  if (area === "Saved") return 2;
  if (area === "History") return 3;
  return 4;
}

export function MobileGlassNav({
  pathname,
  area,
  mobileOpen,
  hidden,
  lock,
  onAskToSignIn,
  onOpenMore,
}: MobileGlassNavProps) {
  const [intent, setIntent] = useState<string>();
  const activeIndex = resolveActiveIndex(pathname, area, mobileOpen);

  return (
    <nav aria-label="Mobile navigation" hidden={hidden} className={mobileStyles.bottomNav}>
      <div className={mobileStyles.navGrid}>
        {MOBILE_TABS.map((item, idx) => {
          const active = idx === activeIndex;
          const inner = (
            <>
              <span className={mobileStyles.icon}>
                <NavGlyph name={item.glyph} active={active} tone="light" size={20} />
              </span>
              <span>{item.label}</span>
            </>
          );
          return lock(item.href) ? (
            <button key={item.id} type="button" aria-haspopup="dialog" className={mobileStyles.item}
              onClick={() => onAskToSignIn({ href: item.href, label: item.label })}>
              {inner}
            </button>
          ) : (
            <Link key={item.id} href={item.href} prefetch={intent === item.href ? null : false}
              onTouchStart={() => setIntent(item.href)} onFocus={() => setIntent(item.href)} aria-current={active ? "page" : undefined} className={mobileStyles.item}>
              {inner}
              <PendingLink />
            </Link>
          );
        })}
        <button type="button" onClick={onOpenMore} aria-label="More workspace destinations"
          aria-expanded={mobileOpen} aria-controls="workspace-navigation"
          data-active={activeIndex === 4 || undefined} className={mobileStyles.item}>
          <span className={mobileStyles.icon}>
            <NavGlyph name="more" active={activeIndex === 4} tone="light" size={20} />
          </span>
          <span>More</span>
        </button>
      </div>
    </nav>
  );
}
