import { NextResponse, type NextRequest } from "next/server";
import { appOrigin, requestOrigin } from "./lib/security";
import { adminPublicOrigin, isAdminHost, rewriteAdminSubdomainPath } from "./lib/admin-host";
import { canonicalRedirectEnabled } from "./lib/deploy-env";
import { isPrivatePath } from "./lib/seo";
import { isBlockedCrawler, isBrowserOnlyPath, isSameSiteBrowserRequest } from "./lib/bot-guard";
import { edgeGeoCountry } from "./lib/ip-country-header";
import { publicToolHref } from "./lib/public-tools";

/**
 * A cookie-authenticated API call must come from this site: the canonical origin, or the origin the request
 * itself was made to (a browser on another site can only ever send its own origin). A misconfigured or
 * missing APP_ORIGIN therefore degrades to the same-origin check instead of failing every request.
 */
function originAllowed(request: NextRequest): boolean {
  const origin = request.headers.get("origin");
  if (!origin) return false;
  if (origin === request.nextUrl.origin) return true;
  // The address the browser actually used (a cross-site page cannot set the Host header of its request).
  const host = request.headers.get("host");
  const proto = (request.headers.get("x-forwarded-proto") ?? request.nextUrl.protocol.replace(":", "")).split(",")[0]?.trim();
  if (host && proto && origin === `${proto}://${host}`) return true;
  try {
    if (origin === appOrigin()) return true;
  } catch { /* ignore */ }
  try {
    if (origin === adminPublicOrigin()) return true;
  } catch { /* ignore */ }
  return false;
}

/** /v1 takes bearer keys only and sets no cookies, so other sites may call it from a browser and read the limit headers. */
const V1_CORS: Record<string, string> = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, PATCH, DELETE, OPTIONS",
  "Access-Control-Allow-Headers": "Authorization, Content-Type, Idempotency-Key",
  "Access-Control-Expose-Headers": "RateLimit-Limit, RateLimit-Remaining, RateLimit-Reset, X-RateLimit-Limit, X-RateLimit-Remaining, X-RateLimit-Reset, X-RateLimit-Limit-Day, X-RateLimit-Remaining-Day, X-Railor-Tier, Retry-After",
  "Access-Control-Max-Age": "86400",
};

export function middleware(request: NextRequest) {
  const path = request.nextUrl.pathname;
  const requestHost = request.headers.get("x-forwarded-host") ?? request.headers.get("host") ?? request.nextUrl.host;
  const adminHost = isAdminHost(requestHost);
  // Crawlers that train models or harvest data are refused everywhere except robots.txt, which tells them so.
  if (path !== "/robots.txt" && isBlockedCrawler(request.headers.get("user-agent"))) {
    return new NextResponse("Automated collection of this site is not permitted.", { status: 403, headers: { "Cache-Control": "private, no-store", "Content-Type": "text/plain; charset=utf-8" } });
  }
  // The data endpoints behind the price page answer pages of this site, not scripts.
  if (isBrowserOnlyPath(path) && !isSameSiteBrowserRequest(request.headers, [request.nextUrl.host, request.headers.get("host"), request.headers.get("x-forwarded-host")]) && !originAllowed(request)) {
    return NextResponse.json({ error: "browser_only", message: "This endpoint serves the Railor website. For programmatic access, use the Railor API." }, { status: 403, headers: { "Cache-Control": "private, no-store" } });
  }
  // Trailing-slash redirects are off so the analytics proxy can use paths like /ingest/e/. Everything else keeps one URL per page.
  if (path.length > 1 && path.endsWith("/") && !path.startsWith("/ingest/") && request.method === "GET") {
    // A plain URL: request.nextUrl remembers the trailing slash and would redirect to itself forever.
    // Leading slashes collapse to one so the target can never read as another host.
    const clean = new URL(requestOrigin(request));
    clean.pathname = path.replace(/^\/+/, "/").replace(/\/+$/, "") || "/";
    clean.search = request.nextUrl.search;
    return NextResponse.redirect(clean, 308);
  }
  const mutating = !["GET", "HEAD", "OPTIONS"].includes(request.method);
  // OAuth discovery, registration and token exchange are called by other servers, so like the API they stay on the host they were sent to.
  const api = path.startsWith("/api/") || path.startsWith("/v1/") || path.startsWith("/.well-known/") || path === "/oauth/token" || path === "/oauth/register";
  // Canonicalize pages and auth before issuing host-bound cookies. API requests
  // stay on their original host: fetch drops bearer credentials across hosts.
  // Dedicated admin subdomain (`admin.railor.xyz`) keeps its own host.
  if (path.startsWith("/v1/") && request.method === "OPTIONS") {
    return new NextResponse(null, { status: 204, headers: V1_CORS });
  }
  if (!adminHost && canonicalRedirectEnabled() && (!api || path.startsWith("/api/auth/"))) {
    try {
      const canonical = new URL(appOrigin());
      if (requestOrigin(request) !== canonical.origin) {
        canonical.pathname = path; canonical.search = request.nextUrl.search;
        const response = NextResponse.redirect(canonical, 308);
        if (path.startsWith("/api/auth/")) response.headers.set("Cache-Control", "private, no-store");
        return response;
      }
    } catch { /* Readiness reports invalid configuration; same-origin requests remain usable. */ }
  }
  // Resolve old bookmarks before the public layout renders and preloads links.
  if (!adminHost && path === "/tools" && (request.method === "GET" || request.method === "HEAD")) {
    return NextResponse.redirect(new URL("/tools/currency-converter", requestOrigin(request)), 307);
  }
  if (mutating && api) {
    const length = request.headers.get("content-length");
    const uploadRoute = path === "/api/freelancer/extract" || path === "/api/payroll/extract";
    const maxBytes = uploadRoute ? 4 * 1024 * 1024 + 65_536 : 65_536;
    if (length && (!/^\d+$/.test(length) || Number(length) > maxBytes)) {
      return NextResponse.json({ error: "request_too_large" }, { status: 413 });
    }
    // /v1 uses bearer authentication exclusively. Cookie BFF routes require the canonical origin.
    const serviceRoute = path.startsWith("/api/internal/") || path.startsWith("/api/webhooks/") || path === "/api/mcp" || path === "/api/mcp/public" || path === "/api/connector/poll" || path === "/api/alerts/unsubscribe";
    if (path.startsWith("/api/") && !serviceRoute && !originAllowed(request)) {
      return NextResponse.json({ error: "invalid_origin" }, { status: 403 });
    }
  }
  // Provider logos are public, cacheable images with their own sandboxed CSP (set by the route).
  if (path.startsWith("/api/logos/")) {
    const response = NextResponse.next();
    response.headers.set("X-Content-Type-Options", "nosniff");
    return response;
  }
  const nonce = btoa(crypto.randomUUID());
  // Only the standalone public comparison frame may appear on a publisher's site.
  const widget = !adminHost && /^\/embed\/compare\/[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(path);
  const policy = [
    "default-src 'self'", `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${process.env.NODE_ENV !== "production" ? " 'unsafe-eval'" : ""}`,
    "style-src 'self' 'unsafe-inline'", "img-src 'self' data: https:", "font-src 'self' data:",
    "connect-src 'self'", "worker-src 'self' blob:", "object-src 'none'", "base-uri 'self'", "form-action 'self'",
    widget ? "frame-ancestors 'self' https:" : "frame-ancestors 'none'",
  ].join("; ");
  const rewrittenAdminPath = adminHost ? rewriteAdminSubdomainPath(path) : null;
  const effectivePath = rewrittenAdminPath ?? path;
  const headers = new Headers(request.headers);
  headers.delete("x-railor-ip-country");
  headers.delete("x-railor-admin-host");
  const geoCountry = edgeGeoCountry(request.headers);
  if (geoCountry) headers.set("x-railor-ip-country", geoCountry);
  headers.set("x-nonce", nonce);
  // Layouts receive no searchParams. Carry only the destination of a known public tool.
  headers.set("x-railor-path", effectivePath);
  headers.delete("x-railor-public-tool");
  const tool = !adminHost && publicToolHref(effectivePath, request.nextUrl.search);
  if (tool) headers.set("x-railor-public-tool", tool);
  if (adminHost) headers.set("x-railor-admin-host", "1");
  headers.set("Content-Security-Policy", policy);
  const response = rewrittenAdminPath
    ? NextResponse.rewrite(Object.assign(request.nextUrl.clone(), { pathname: rewrittenAdminPath }), { request: { headers } })
    : NextResponse.next({ request: { headers } });
  response.headers.set("Content-Security-Policy", policy);
  if (!widget) response.headers.set("X-Frame-Options", "DENY");
  else {
    response.headers.set("X-Robots-Tag", "noindex, nofollow");
    response.headers.set("Cache-Control", "private, no-store");
  }
  if (path.startsWith("/v1/")) for (const [name, value] of Object.entries(V1_CORS)) response.headers.set(name, value);
  response.headers.set("X-Content-Type-Options", "nosniff");
  response.headers.set("Referrer-Policy", "strict-origin-when-cross-origin");
  response.headers.set("Permissions-Policy", "camera=(), microphone=(), geolocation=(), payment=()");
  // Browsers must never downgrade a Railor session to plain HTTP (production only: localhost is http).
  if (process.env.NODE_ENV === "production") response.headers.set("Strict-Transport-Security", "max-age=31536000; includeSubDomains");
  // The product itself is never search content. A header covers pages and route handlers alike, and
  // robots.txt leaves sign-in, setup, invites and shared comparisons crawlable so this header can be read.
  if (adminHost || isPrivatePath(effectivePath)) response.headers.set("X-Robots-Tag", "noindex, nofollow");
  // Two public, same-for-everyone price feeds set their own caching so repeats don't run a function.
  const publicFeed = request.method === "GET" && (path === "/api/prices/ticker" || path === "/api/prices/promotions");
  if (!publicFeed && (adminHost || api || effectivePath.startsWith("/app") || effectivePath.startsWith("/admin") || effectivePath.startsWith("/auth"))) {
    response.headers.set("Cache-Control", "private, no-store");
  }
  return response;
}

export const config = { matcher: ["/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|webp|avif|gif|mp4|webm|woff|woff2)$).*)"] };
