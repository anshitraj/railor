import { createHash } from "node:crypto";

/**
 * The sign-in cookie. In production its name carries the `__Host-` prefix: browsers then refuse any
 * `Domain`, so the session is never sent to another railor.xyz subdomain and none of them can overwrite it.
 * Browsers only accept the prefix over HTTPS, so local development uses the plain name.
 */
const LEGACY_SESSION_COOKIE = "railor_session";
export const sessionCookieName = () => process.env.NODE_ENV === "production" ? `__Host-${LEGACY_SESSION_COOKIE}` : LEGACY_SESSION_COOKIE;

/** The old cookie, which was shared with every railor.xyz subdomain. Null where the name never changed. */
export const legacySessionCookieName = () => process.env.NODE_ENV === "production" ? LEGACY_SESSION_COOKIE : null;

type CookieReader = { get(name: string): { value: string } | undefined };

/** The visitor's sign-in token. People who signed in before the rename keep their session until it expires. */
export function readSessionToken(cookies: CookieReader): string | undefined {
  const legacy = legacySessionCookieName();
  return cookies.get(sessionCookieName())?.value || (legacy ? cookies.get(legacy)?.value : undefined) || undefined;
}

const HASHED = "sha256:";

/** What the database stores in place of a sign-in token, so a copy of the table signs nobody in. */
export const storedSessionToken = (token: string) => HASHED + createHash("sha256").update(token).digest("hex");

/**
 * Every value a sign-in token may be stored under. Sessions from before hashing hold the token itself.
 * A cookie carrying a stored hash matches nothing, or the hash alone would sign its reader in.
 */
export function sessionLookupKeys(token: string): string[] {
  return token.startsWith(HASHED) ? [] : [storedSessionToken(token), token];
}
