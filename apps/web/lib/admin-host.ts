/**
 * Dedicated admin subdomain support (`admin.railor.xyz` in production,
 * `admin.localhost:3000` in local dev, or an explicit `ADMIN_ORIGIN`).
 *
 * Pure helpers so middleware, layouts, client components, and tests share
 * identical host detection and path rewriting rules.
 */

export const DEFAULT_ADMIN_HOSTNAME = "admin.railor.xyz";

/** Paths that stay rooted at `/` even on `admin.railor.xyz` (APIs, auth callbacks, static assets). */
const PASSTHROUGH_PREFIXES = [
  "/api/",
  "/auth/",
  "/_next/",
  "/v1/",
  "/.well-known/",
  "/brand/",
  "/images/",
  "/geo/",
  "/flags/",
  "/oauth/",
  "/ingest/",
] as const;

const PASSTHROUGH_EXACT = new Set([
  "/robots.txt",
  "/favicon.ico",
  "/sitemap.xml",
]);

/** Strips optional `:port` and normalizes a Host / X-Forwarded-Host header to lowercase hostname. */
export function normalizeHostname(host: string | null | undefined): string {
  if (!host) return "";
  const first = host.split(",")[0]?.trim().toLowerCase() ?? "";
  if (!first) return "";
  if (first.startsWith("[")) {
    const end = first.indexOf("]");
    return end >= 0 ? first.slice(0, end + 1) : first;
  }
  return first.split(":")[0] ?? "";
}

/** Configured admin hostname from `ADMIN_ORIGIN` or `ADMIN_HOST`, falling back to `admin.railor.xyz`. */
export function configuredAdminHostname(): string {
  const originRaw = process.env.ADMIN_ORIGIN?.trim();
  if (originRaw) {
    try {
      return new URL(originRaw).hostname.toLowerCase();
    } catch {
      /* ignore malformed ADMIN_ORIGIN */
    }
  }
  const hostRaw = process.env.ADMIN_HOST?.trim();
  if (hostRaw) return normalizeHostname(hostRaw) || DEFAULT_ADMIN_HOSTNAME;
  return DEFAULT_ADMIN_HOSTNAME;
}

/**
 * True when the incoming request targets the dedicated admin subdomain:
 * - `admin.railor.xyz` (or configured `ADMIN_ORIGIN` / `ADMIN_HOST`)
 * - `admin.localhost` (and `admin.*.localhost`) for local development
 */
export function isAdminHost(host: string | null | undefined): boolean {
  const hostname = normalizeHostname(host);
  if (!hostname) return false;
  if (hostname === DEFAULT_ADMIN_HOSTNAME) return true;
  if (hostname === configuredAdminHostname()) return true;
  if (hostname === "admin.localhost" || (hostname.startsWith("admin.") && hostname.endsWith(".localhost"))) {
    return true;
  }
  return false;
}

/**
 * Canonical origin for the admin subdomain when configured or on `railor.xyz`.
 * Falls back to `https://admin.railor.xyz` for display/links on production railor.xyz.
 */
export function adminPublicOrigin(fallbackOrigin?: string): string {
  const raw = process.env.ADMIN_ORIGIN?.trim();
  if (raw) {
    try {
      return new URL(raw).origin;
    } catch {
      /* ignore */
    }
  }
  const host = configuredAdminHostname();
  if (fallbackOrigin) {
    try {
      const parsed = new URL(fallbackOrigin);
      if (parsed.hostname === "localhost" || parsed.hostname === "127.0.0.1") {
        return `${parsed.protocol}//admin.localhost${parsed.port ? `:${parsed.port}` : ""}`;
      }
      if (parsed.hostname === "railor.xyz" || parsed.hostname.endsWith(".railor.xyz")) {
        return `https://${host}`;
      }
    } catch {
      /* ignore */
    }
  }
  return `https://${host}`;
}

/**
 * Shared cookie domain so a session issued on `admin.railor.xyz` also unlocks
 * admin-gated product surfaces on `www.railor.xyz` (and vice versa).
 * Returns `undefined` (host-only cookie) on localhost and non-railor.xyz hosts.
 */
export function sharedSessionCookieDomain(host: string | null | undefined): string | undefined {
  const explicit = process.env.SESSION_COOKIE_DOMAIN?.trim().toLowerCase();
  if (explicit && /^\.?[a-z0-9.-]+\.[a-z]{2,}$/i.test(explicit)) return explicit;
  const hostname = normalizeHostname(host);
  if (hostname === "railor.xyz" || hostname.endsWith(".railor.xyz")) {
    return ".railor.xyz";
  }
  return undefined;
}

/**
 * Rewrites a pathname received on `admin.railor.xyz` into Next.js's internal `/admin/*` route tree.
 * Returns `null` when no rewrite is needed (APIs, auth routes, static assets, or already `/admin*`).
 */
export function rewriteAdminSubdomainPath(pathname: string): string | null {
  if (PASSTHROUGH_EXACT.has(pathname)) return null;
  if (PASSTHROUGH_PREFIXES.some((prefix) => pathname.startsWith(prefix))) return null;
  if (pathname === "/admin" || pathname.startsWith("/admin/")) return null;
  if (pathname === "/") return "/admin";
  return `/admin${pathname.startsWith("/") ? pathname : `/${pathname}`}`;
}

/**
 * Formats an internal `/admin/*` link cleanly for the current host:
 * - On `admin.railor.xyz`: `/admin` -> `/`, `/admin/payments` -> `/payments`, `/admin/login` -> `/login`
 * - On `www.railor.xyz` or `localhost:3000`: keeps `/admin`, `/admin/payments`, `/admin/login`
 */
export function adminRouteHref(adminPath: string, onAdminHost: boolean): string {
  const clean = adminPath.startsWith("/") ? adminPath : `/${adminPath}`;
  if (!onAdminHost) return clean;
  if (clean === "/admin") return "/";
  if (clean.startsWith("/admin/")) return clean.slice("/admin".length) || "/";
  if (clean.startsWith("/admin?")) return `/${clean.slice("/admin".length)}`;
  return clean;
}

/**
 * Formats a link from the admin console to a customer workspace route (`/app/*`).
 * On `admin.railor.xyz`, links to the main Railor origin so `/app/*` doesn't get rewritten under `/admin`.
 */
export function mainAppHref(appPath: string, onAdminHost: boolean, mainOrigin: string): string {
  const clean = appPath.startsWith("/") ? appPath : `/${appPath}`;
  if (!onAdminHost) return clean;
  return `${mainOrigin.replace(/\/+$/, "")}${clean}`;
}

/**
 * Resolves the main Railor app origin for links from the admin host.
 * Preserves the active port when running locally on `admin.localhost:<port>`.
 */
export function resolveMainOrigin(requestHost: string | null | undefined, configuredOrigin: string): string {
  const first = requestHost?.split(",")[0]?.trim() ?? "";
  const localMatch = first.match(/^admin\.(?:[a-z0-9-]+\.)?localhost(?::(\d+))?$/i);
  if (localMatch) {
    return `http://localhost${localMatch[1] ? `:${localMatch[1]}` : ""}`;
  }
  return configuredOrigin;
}
