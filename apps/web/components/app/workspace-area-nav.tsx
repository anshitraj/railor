"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";
import { matchesPath, workspaceArea, type WorkspaceArea } from "../../lib/workspace-navigation";
import { COMING_SOON } from "../../lib/coming-soon";

/** The tabs inside each workspace area: everything that lives there, one tap away. A tab can also cover other paths. */
const AREAS: Partial<Record<WorkspaceArea, Array<[label: string, href: string, also?: string[]]>>> = {
  Transfer: [["Compare & send", "/app/prices"], ["Receive money", "/app/freelancer"], ["Payroll pricing", "/app/payroll"]],
  Routes: [["Find a route", "/app/search"], ["Compare providers", "/app/compare"], ["Route map", "/app/map"]],
  Company: [["Payment audit", "/app/audit"], ...(COMING_SOON.rules && COMING_SOON.approvals ? [] : [["Rules & approvals", "/app/policies", ["/app/approvals", "/app/decisions"]] as [string, string, string[]]])],
  Activity: [["Payments", "/app/payments"], ["Changes", "/app/changes"], ["Monitoring", "/app/monitoring"], ["Evidence", "/app/evidence"]],
  Developers: [["API keys", "/app/developers"], ["Usage", "/app/developers/usage"], ["Connect via AI", "/app/developers/ai"], ["Connectors", "/app/connectors"]],
};

export function WorkspaceAreaNav() {
  const pathname = usePathname();
  const area = workspaceArea(pathname);
  const tabs = AREAS[area];
  const nav = useRef<HTMLElement>(null);
  // The most specific tab wins (e.g. /app/settings/connections over /app/settings).
  const active = tabs?.filter(([, href, also = []]) => [href, ...also].some((path) => matchesPath(pathname, path))).sort((a, b) => b[1].length - a[1].length)[0]?.[1];
  useEffect(() => {
    const list = nav.current;
    const current = list?.querySelector('[aria-current="page"]');
    if (!list || !current) return;
    const viewport = list.getBoundingClientRect();
    const tab = current.getBoundingClientRect();
    if (tab.left < viewport.left || tab.right > viewport.right) {
      list.scrollLeft += tab.left - viewport.left - (viewport.width - tab.width) / 2;
    }
  }, [active]);
  if (!tabs) return null;
  const hideOnMobile = matchesPath(pathname, "/app/prices");
  return (
    <nav ref={nav} aria-label={`${area} sections`} className="area-tabs" data-mobile-hidden={hideOnMobile ? "true" : undefined}>
      {tabs.map(([label, href]) => (
        <Link key={href} href={href} aria-current={href === active ? "page" : undefined} className="area-tab">{label}</Link>
      ))}
    </nav>
  );
}
