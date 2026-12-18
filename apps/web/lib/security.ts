/** Pure URL validation shared by redirects and tests. */
export function safeReturnPath(value: unknown, fallback = "/welcome"): string {
  if (typeof value !== "string" || value.length > 1500 || !value.startsWith("/") ||
      value.startsWith("//") || /[\\\u0000-\u0020\u007f]/.test(value)) return fallback;
  try {
    const decoded = decodeURIComponent(value);
    if (decoded.startsWith("//") || /[\\\u0000-\u001f\u007f]/.test(decoded)) return fallback;
    const url = new URL(value, "https://railor.invalid");
    return url.origin === "https://railor.invalid" ? `${url.pathname}${url.search}${url.hash}` : fallback;
  } catch { return fallback; }
}

/** Keep setup completion local and avoid redirecting into another auth flow. */
export function onboardingFinishPath(value: unknown): string {
  const path = safeReturnPath(value, "/app/prices");
  const pathname = new URL(path, "https://railor.invalid").pathname;
  if (pathname === "/app" || pathname === "/app/") return "/app/prices" + path.slice(pathname.length);
  return /^\/(welcome|login|auth|api)(\/|$)/.test(pathname) ? "/app/prices" : path;
}

/** First sign-in starts setup; completed users and invitations keep their destination. */
export function signInDestination(value: unknown, onboardingComplete: boolean): string {
  const path = safeReturnPath(value);
  const url = new URL(path, "https://railor.invalid");
  if (url.pathname.startsWith("/invite/")) return path;
  if (url.pathname === "/welcome") {
    if (!onboardingComplete || url.searchParams.get("setup") === "business") return path;
    if (url.searchParams.has("next")) return onboardingFinishPath(url.searchParams.get("next"));
    const query = url.searchParams.get("q");
    return query ? `/app/search?q=${encodeURIComponent(query)}` : "/app/prices";
  }
  return onboardingComplete ? onboardingFinishPath(path) : `/welcome?next=${encodeURIComponent(onboardingFinishPath(path))}`;
}

/**
 * The address the browser actually used. Self-hosted Next builds request.url from the address the server
 * listens on (0.0.0.0:8080 in a container), so redirects and same-origin checks read the headers instead.
 * A cross-site page cannot choose the Host header of the request it triggers.
 */
export function requestOrigin(request: { url: string; headers: Pick<Headers, "get"> }): string {
  const url = new URL(request.url);
  const host = request.headers.get("host")?.trim();
  const proto = request.headers.get("x-forwarded-proto")?.split(",")[0]?.trim() || url.protocol.replace(":", "");
  if (!host || !/^([a-z0-9.-]+|\[[0-9a-f:]+\])(:\d{1,5})?$/i.test(host) || (proto !== "http" && proto !== "https")) return url.origin;
  return new URL(`${proto}://${host}`).origin;
}

/** Platform hosts come from Vercel's environment, never from a caller's request. */
function platformOrigin(): string | null {
  const host = (process.env.VERCEL_ENV === "production" ? process.env.VERCEL_PROJECT_PRODUCTION_URL : process.env.VERCEL_URL)?.trim();
  return host && /^[a-z0-9.-]+(:\d+)?$/i.test(host) ? `https://${host}` : null;
}

export function appOrigin(): string {
  const raw = process.env.APP_ORIGIN?.trim() || platformOrigin() || (process.env.NODE_ENV !== "production" ? process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000" : "");
  const url = new URL(raw);
  if (url.username || url.password || url.pathname !== "/" || url.search || url.hash ||
      (process.env.NODE_ENV === "production" ? url.protocol !== "https:" : !["https:", "http:"].includes(url.protocol))) {
    throw new Error("APP_ORIGIN must be a canonical origin (HTTPS in production)");
  }
  return url.origin;
}

/** Where Enterprise "Contact us" goes; null when CONTACT_EMAIL is unset or malformed. */
export function contactEmail(): string | null {
  const value = process.env.CONTACT_EMAIL?.trim();
  return value && /^[^\s@<>"]+@[^\s@<>"]+\.[a-z]{2,}$/i.test(value) ? value : null;
}

