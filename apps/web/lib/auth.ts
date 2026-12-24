import "server-only";
import { randomBytes, createHash, timingSafeEqual } from "node:crypto";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import { and, desc, eq, gt, inArray, isNull, like } from "drizzle-orm";
import { attribute } from "../aeo/store";
import { requestIdentityFromHeaders } from "./rate-limit";
import { appOrigin, safeReturnPath } from "./security";
import { sharedSessionCookieDomain } from "./admin-host";
import { legacySessionCookieName, readSessionToken, sessionCookieName, sessionLookupKeys, storedSessionToken } from "./session-cookie";
import { workspaceDisplayName } from "./workspace-name";
import { MAGIC_LINK_MINUTES } from "./auth-constants";
import { isOperatorAccount } from "./operators";
import {
  ensureMigrated,
  getDb,
  magicLinks,
  organizationMembers,
  organizations,
  sessions,
  users,
} from "@railor/database";

const ORG_COOKIE = "railor_org";
const SESSION_DAYS = 30;

export interface SessionUser {
  id: string;
  email: string;
  name: string | null;
  /** Profile photo from Google or GitHub sign-in, if any. */
  avatarUrl: string | null;
  isAdmin: boolean;
}

export interface SessionContext {
  user: SessionUser;
  organization: typeof organizations.$inferSelect | null;
  role: string | null;
}

const token = () => randomBytes(24).toString("base64url");

/** Email domains that say nothing about the company behind them. */
const PUBLIC_DOMAINS = new Set([
  "gmail.com",
  "googlemail.com",
  "outlook.com",
  "hotmail.com",
  "yahoo.com",
  "icloud.com",
  "proton.me",
  "protonmail.com",
]);

export function companyDomain(email: string): string | null {
  const domain = email.split("@")[1]?.toLowerCase();
  if (!domain || PUBLIC_DOMAINS.has(domain)) return null;
  return domain;
}

// The browser only gets the random lookup prefix. The full high-entropy link
// stays in the email. Both methods consume the same row, including under races.
function loginCode(value: string) {
  const digest = createHash("sha256").update("railor-login-code:" + value).digest();
  return String(digest.readUIntBE(0, 6) % 1_000_000).padStart(6, "0");
}

export async function consumeLoginCode(challenge: string, code: string) {
  if (!/^[a-f0-9]{32}$/.test(challenge) || !/^[0-9]{6}$/.test(code)) return null;
  await ensureMigrated();
  const db = await getDb();
  const [row] = await db.select({ token: magicLinks.token }).from(magicLinks)
    .where(and(like(magicLinks.token, challenge + ".%"), gt(magicLinks.expiresAt, new Date()), isNull(magicLinks.consumedAt)))
    .limit(1);
  if (!row || !timingSafeEqual(Buffer.from(code), Buffer.from(loginCode(row.token)))) return null;
  return consumeMagicLink(row.token);
}

export async function createMagicLink(email: string, returnTo?: string, originOverride?: string) {
  await ensureMigrated();
  const db = await getDb();
  const challenge = randomBytes(16).toString("hex");
  const value = challenge + "." + token();
  await db.insert(magicLinks).values({
    token: value,
    email: email.trim().toLowerCase(),
    returnTo: safeReturnPath(returnTo),
    expiresAt: new Date(Date.now() + MAGIC_LINK_MINUTES * 60_000),
  });
  const base = originOverride || appOrigin();
  return { token: value, challenge, code: loginCode(value), url: `${base}/auth/verify?token=${value}` };
}

/**
 * Consumes a magic link and starts a session. Single use: the row is stamped
 * before the session is issued, so a replayed link fails closed.
 */
export async function consumeMagicLink(value: string) {
  await ensureMigrated();
  const db = await getDb();
  const [link] = await db
    .update(magicLinks)
    .set({ consumedAt: new Date() })
    .where(and(eq(magicLinks.token, value), gt(magicLinks.expiresAt, new Date()), isNull(magicLinks.consumedAt)))
    .returning();

  if (!link) return null;

  const user = await findOrCreateUserByEmail(link.email);
  if (!user) return null;

  await startSession(user.id);
  return { user, returnTo: link.returnTo };
}

/** Shared by magic-link and OAuth sign-in so "who counts as the same user" never diverges between paths. */
export async function findOrCreateUserByEmail(email: string, name?: string | null, avatarUrl?: string | null) {
  await ensureMigrated();
  const db = await getDb();
  const normalized = email.trim().toLowerCase();
  let [user] = await db.select().from(users).where(eq(users.email, normalized)).limit(1);
  if (!user) {
    const created = await db.insert(users).values({ email: normalized, name: name ?? undefined, avatarUrl: avatarUrl ?? undefined }).onConflictDoNothing().returning({id:users.id});
    if (created.length) {
      try {
        const h=await headers();
        if (h.get("dnt")!=="1" && h.get("sec-gpc")!=="1") await attribute(requestIdentityFromHeaders(h),h.get("user-agent")??"",null,true);
      } catch { /* Measurement must never interrupt sign-in. */ }
    }
    [user] = await db.select().from(users).where(eq(users.email, normalized)).limit(1);
  } else if ((avatarUrl && avatarUrl !== user.avatarUrl && !user.avatarUrl?.startsWith("data:")) || (name && !user.name)) {
    // Signing in with Google or GitHub keeps the photo in step with that account,
    // unless the person uploaded their own; a name they set is never overwritten.
    const keepPhoto = Boolean(user.avatarUrl?.startsWith("data:"));
    const patch = { ...(avatarUrl && !keepPhoto ? { avatarUrl } : {}), ...(name && !user.name ? { name } : {}) };
    [user] = await db.update(users).set(patch).where(eq(users.id, user.id)).returning();
  }
  return user ?? null;
}

async function requestCookieDomain(): Promise<string | undefined> {
  if (process.env.NODE_ENV !== "production") return undefined;
  try {
    const h = await headers();
    return sharedSessionCookieDomain(h.get("x-forwarded-host") ?? h.get("host"));
  } catch {
    return undefined;
  }
}

/** Ends the session behind the visitor's cookie, wherever it is stored. */
async function deleteSession(value: string) {
  const db = await getDb();
  await db.delete(sessions).where(inArray(sessions.token, sessionLookupKeys(value)));
}

/** Clears the cookie that earlier versions shared across railor.xyz subdomains. */
async function clearLegacySessionCookie(jar: Awaited<ReturnType<typeof cookies>>) {
  const legacy = legacySessionCookieName();
  if (!legacy || !jar.get(legacy)) return;
  const domain = await requestCookieDomain();
  jar.set(legacy, "", { path: "/", ...(domain ? { domain } : {}), maxAge: 0, httpOnly: true, sameSite: "lax", secure: true });
}

export async function startSession(userId: string) {
  const db = await getDb();
  const jar = await cookies();
  const previous = readSessionToken(jar);
  if (previous) await deleteSession(previous);
  const value = token();
  const expiresAt = new Date(Date.now() + SESSION_DAYS * 86_400_000);
  await db.insert(sessions).values({ token: storedSessionToken(value), userId, expiresAt });
  await clearLegacySessionCookie(jar);
  jar.set(sessionCookieName(), value, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    expires: expiresAt,
  });
  await db.update(users).set({ lastSeenAt: new Date() }).where(eq(users.id, userId));
  return value;
}

/** Remembers which workspace to open. Membership is re-checked on every request, so a stale cookie grants nothing. */
export async function setActiveOrganization(organizationId: string) {
  const jar = await cookies();
  const domain = await requestCookieDomain();
  jar.set(ORG_COOKIE, organizationId, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    ...(domain ? { domain } : {}),
    maxAge: SESSION_DAYS * 86_400,
  });
}

export async function signOut() {
  const jar = await cookies();
  const value = readSessionToken(jar);
  if (value) await deleteSession(value);
  await clearLegacySessionCookie(jar);
  // Browsers ignore a `__Host-` cookie that is not Secure, including the one that clears it.
  jar.set(sessionCookieName(), "", { path: "/", maxAge: 0, httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production" });
  jar.delete(ORG_COOKIE);
  const domain = await requestCookieDomain();
  if (domain) jar.set(ORG_COOKIE, "", { path: "/", domain, maxAge: 0, httpOnly: true, sameSite: "lax", secure: true });
}

/** Current user + their active organization, or null for anonymous visitors. */
// Share authentication between server layouts and pages within one request only.
export const getSession = cache(async (): Promise<SessionContext | null> => {
  const jar = await cookies();
  const value = readSessionToken(jar);
  if (!value) return null;

  await ensureMigrated();
  const db = await getDb();
  // One round trip. Only joined memberships may win, even with a stale workspace cookie.
  const chosen = jar.get(ORG_COOKIE)?.value;
  const preferred = chosen && /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(chosen)
    ? [desc(eq(organizationMembers.organizationId, chosen))]
    : [];
  const [row] = await db
    .select({ user: users, org: organizations, role: organizationMembers.role })
    .from(sessions)
    .innerJoin(users, eq(sessions.userId, users.id))
    .leftJoin(organizationMembers, eq(organizationMembers.userId, users.id))
    .leftJoin(organizations, eq(organizationMembers.organizationId, organizations.id))
    .where(and(inArray(sessions.token, sessionLookupKeys(value)), gt(sessions.expiresAt, new Date())))
    .orderBy(...preferred, desc(organizations.createdAt))
    .limit(1);

  if (!row) return null;

  return {
    user: {
      id: row.user.id,
      email: row.user.email,
      name: row.user.name,
      avatarUrl: row.user.avatarUrl,
      isAdmin: isOperatorAccount(row.user),
    },
    organization: row.org ? { ...row.org, name: workspaceDisplayName(row.org.name, row.role, row.user) } : null,
    role: row.role,
  };
});

export async function requireSession(): Promise<SessionContext> {
  const session = await getSession();
  if (!session) throw new Error("UNAUTHENTICATED");
  return session;
}

/** Where a signed-out visitor goes to sign in, coming back to the page they asked for. */
export function loginPathFor(path: string | null | undefined): string {
  const back = path ? safeReturnPath(path, "") : "";
  return back && back !== "/" ? `/login?next=${encodeURIComponent(back)}` : "/login";
}

/**
 * For pages. Next.js renders a page alongside its layout, so the layout's redirect does not stop the page:
 * a page that called requireSession showed a signed-out visitor an error screen. This sends them to sign in.
 */
export async function requirePageSession(): Promise<SessionContext> {
  const session = await getSession();
  if (!session) redirect(loginPathFor((await headers()).get("x-railor-path")));
  return session;
}

export const hashApiKey = (key: string) => createHash("sha256").update(key).digest("hex");
