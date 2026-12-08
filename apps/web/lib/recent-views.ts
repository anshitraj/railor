export const MAX_RECENT_HISTORY = 10;
export const RECENT_VIEWS_STORAGE_KEY = "railor:recent-views:v1";

export type RecentHistoryKind =
  | "price_check"
  | "corridor"
  | "provider"
  | "map"
  | "compare"
  | "invoice"
  | "payroll"
  | "saved"
  | "ask"
  | "workspace";

export interface RecentHistoryItem {
  id: string;
  href: string;
  kind: RecentHistoryKind;
  title: string;
  subtitle: string;
  viewedAt: string;
  providerSlug?: string;
  source: "browser" | "workspace";
}

function titleCaseSlug(slug: string): string {
  return slug
    .replace(/[-_]+/g, " ")
    .replace(/\b\w/g, (c) => c.toUpperCase())
    .trim();
}

/**
 * Turns a visited `/app/*` pathname + search string into a structured recent-view entry.
 * Returns null for History itself, auth/settings noise, or non-workspace routes.
 */
export function describeVisitedRoute(
  pathname: string,
  search = "",
  viewedAt = new Date().toISOString(),
): RecentHistoryItem | null {
  if (!pathname.startsWith("/app")) return null;
  if (
    pathname === "/app/payments" ||
    pathname.startsWith("/app/payments/") ||
    pathname.startsWith("/app/admin")
  ) {
    return null;
  }

  const params = new URLSearchParams(search.startsWith("?") ? search.slice(1) : search);
  const href = search ? `${pathname}${search.startsWith("?") ? search : `?${search}`}` : pathname;

  if (pathname === "/app/prices") {
    const from = params.get("from")?.toUpperCase();
    const to = params.get("to")?.toUpperCase();
    const amount = params.get("amount");
    const pair = from && to ? `${from} → ${to}` : "Convert currencies";
    const subtitle =
      from && to
        ? amount
          ? `Live rate & provider comparison for ${Number(amount).toLocaleString("en-US")} ${from}`
          : `Live rate & provider comparison for ${from} to ${to}`
        : "Checked live cross-border rates & provider quotes";
    return {
      id: `browser:${href}`,
      href,
      kind: "price_check",
      title: from && to ? `Price check · ${pair}` : "Convert currencies",
      subtitle,
      viewedAt,
      source: "browser",
    };
  }

  if (pathname === "/app/directory") {
    const q = params.get("q")?.trim();
    return {
      id: `browser:${href}`,
      href,
      kind: "provider",
      title: q ? `Provider directory · ${q}` : "Provider directory",
      subtitle: q
        ? "Filtered payment providers, rails & fee schedules"
        : "Browsed payment providers, banks & stablecoin rails",
      viewedAt,
      source: "browser",
    };
  }

  if (pathname.startsWith("/app/directory/")) {
    const rawSlug = pathname.replace("/app/directory/", "").split("/")[0]?.trim();
    if (!rawSlug) return null;
    let slug = rawSlug;
    try {
      slug = decodeURIComponent(rawSlug);
    } catch {
      // Keep raw slug when percent-encoding is malformed.
    }
    const name = titleCaseSlug(slug);
    return {
      id: `browser:/app/directory/${rawSlug}`,
      href: `/app/directory/${rawSlug}`,
      kind: "provider",
      title: name,
      subtitle: "Provider directory",
      viewedAt,
      providerSlug: slug,
      source: "browser",
    };
  }

  if (pathname.startsWith("/app/providers/")) {
    const slug = pathname.replace("/app/providers/", "").split("/")[0]?.trim();
    if (!slug) return null;
    const name = titleCaseSlug(slug);
    return {
      id: `browser:/app/providers/${slug}`,
      href: `/app/providers/${slug}`,
      kind: "provider",
      title: name,
      subtitle: "Inspected provider profile, corridors & compliance",
      viewedAt,
      providerSlug: slug,
      source: "browser",
    };
  }

  if (pathname === "/app/corridors") {
    const q = params.get("q")?.trim();
    const saved = params.get("saved")?.trim();
    return {
      id: `browser:${href}`,
      href,
      kind: "corridor",
      title: q ? `Why this route · ${q}` : saved ? "Why this saved route" : "Why this route",
      subtitle: q
        ? "Corporate route feasibility, blockers & unlock levers"
        : "Analyzed company corridor compatibility & blockers",
      viewedAt,
      source: "browser",
    };
  }

  if (pathname === "/app/map") {
    return {
      id: "browser:/app/map",
      href: "/app/map",
      kind: "map",
      title: "3D Global Route Map",
      subtitle: "Explored interactive global payment corridors",
      viewedAt,
      source: "browser",
    };
  }

  if (pathname === "/app/compare") {
    return {
      id: `browser:${href}`,
      href,
      kind: "compare",
      title: "Compare providers",
      subtitle: "Side-by-side provider fees, rails & limits",
      viewedAt,
      source: "browser",
    };
  }

  if (pathname === "/app/freelancer") {
    return {
      id: "browser:/app/freelancer",
      href: "/app/freelancer",
      kind: "invoice",
      title: "Invoice route",
      subtitle: "Checked freelancer / export invoice receiving rails",
      viewedAt,
      source: "browser",
    };
  }

  if (pathname === "/app/payroll") {
    return {
      id: "browser:/app/payroll",
      href: "/app/payroll",
      kind: "payroll",
      title: "Payroll pricing",
      subtitle: "Analyzed multi-country payroll payout costs",
      viewedAt,
      source: "browser",
    };
  }

  if (pathname === "/app/saved") {
    return {
      id: "browser:/app/saved",
      href: "/app/saved",
      kind: "saved",
      title: "Saved routes",
      subtitle: "Reviewed bookmarked corridors & rate alerts",
      viewedAt,
      source: "browser",
    };
  }

  if (pathname === "/app/ask") {
    return {
      id: "browser:/app/ask",
      href: "/app/ask",
      kind: "ask",
      title: "Ask Metabolic",
      subtitle: "Cross-border payments research session",
      viewedAt,
      source: "browser",
    };
  }

  if (pathname === "/app") {
    return {
      id: "browser:/app",
      href: "/app",
      kind: "workspace",
      title: "Dashboard home",
      subtitle: "Workspace overview & quick tools",
      viewedAt,
      source: "browser",
    };
  }

  const segment = pathname.replace(/^\/app\//, "").split("/")[0] ?? "";
  if (!segment) return null;
  return {
    id: `browser:${pathname}`,
    href: pathname,
    kind: "workspace",
    title: titleCaseSlug(segment),
    subtitle: "Visited in Railor workspace",
    viewedAt,
    source: "browser",
  };
}

/** Reads up to the last 10 recently viewed items stored in the browser. */
export function readBrowserRecentViews(): RecentHistoryItem[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(RECENT_VIEWS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (item): item is RecentHistoryItem =>
          Boolean(item && typeof item.href === "string" && typeof item.title === "string" && typeof item.viewedAt === "string"),
      )
      .slice(0, MAX_RECENT_HISTORY);
  } catch {
    return [];
  }
}

/** Records a viewed item at the front of the list, deduplicating by href and capping strictly at 10. */
export function recordRecentView(pathname: string, search = ""): RecentHistoryItem[] {
  if (typeof window === "undefined") return [];
  const nextItem = describeVisitedRoute(pathname, search);
  if (!nextItem) return readBrowserRecentViews();
  const existing = readBrowserRecentViews().filter((item) => item.href !== nextItem.href);
  const updated = [nextItem, ...existing].slice(0, MAX_RECENT_HISTORY);
  try {
    window.localStorage.setItem(RECENT_VIEWS_STORAGE_KEY, JSON.stringify(updated));
  } catch {
    // Ignore storage quota / private mode errors.
  }
  return updated;
}

export function clearBrowserRecentViews(): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem(RECENT_VIEWS_STORAGE_KEY);
  } catch {
    // Ignore storage errors.
  }
}

/**
 * Merges browser recent views with server-side recent workspace activity,
 * deduplicates by href (keeping the newest timestamp), sorts newest-first,
 * and strictly caps to the last 10 items.
 */
export function mergeRecentHistory(
  browserItems: RecentHistoryItem[],
  serverItems: RecentHistoryItem[],
  limit = MAX_RECENT_HISTORY,
): RecentHistoryItem[] {
  const byHref = new Map<string, RecentHistoryItem>();
  for (const item of [...browserItems, ...serverItems]) {
    const current = byHref.get(item.href);
    if (!current || Date.parse(item.viewedAt) > Date.parse(current.viewedAt)) {
      byHref.set(item.href, item);
    }
  }
  return [...byHref.values()]
    .sort((a, b) => (Date.parse(b.viewedAt) || 0) - (Date.parse(a.viewedAt) || 0))
    .slice(0, limit);
}
