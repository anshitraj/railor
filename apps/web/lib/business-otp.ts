import "server-only";
import { createHmac, randomInt, timingSafeEqual } from "node:crypto";

export const BUSINESS_OTP_COOKIE = "railor_biz_otp";
const OTP_TTL_MS = 10 * 60_000;

function otpSecret(): string {
  return (
    process.env.SESSION_SECRET?.trim() ||
    process.env.AUTH_SECRET?.trim() ||
    process.env.DATABASE_URL?.trim() ||
    "railor-local-otp-dev-secret"
  );
}

function sign(payload: string): string {
  return createHmac("sha256", otpSecret()).update(payload).digest("base64url");
}

/** Generates a 6-digit work-email verification code and a signed HttpOnly cookie token. */
export function createWorkEmailOtp(userId: string, email: string) {
  const code = String(randomInt(100_000, 1_000_000));
  const expiresAt = Date.now() + OTP_TTL_MS;
  const normalized = email.trim().toLowerCase();
  const payload = `${userId}|${normalized}|${expiresAt}`;
  const expectedMac = sign(`${payload}|${code}`);
  const cookieValue = Buffer.from(JSON.stringify({ p: payload, m: expectedMac })).toString("base64url");
  return { code, cookieValue, maxAgeSeconds: Math.floor(OTP_TTL_MS / 1000) };
}

/** Verifies a user-entered 6-digit code against the signed HttpOnly cookie using constant-time equality. */
export function verifyWorkEmailOtp(cookieValue: string | undefined, userId: string, email: string, code: string): boolean {
  if (!cookieValue || !/^\d{6}$/.test(code.trim())) return false;
  try {
    const parsed = JSON.parse(Buffer.from(cookieValue, "base64url").toString("utf8")) as { p?: string; m?: string };
    if (typeof parsed.p !== "string" || typeof parsed.m !== "string") return false;
    const [cookieUser, cookieEmail, expRaw] = parsed.p.split("|");
    const exp = Number(expRaw);
    if (!cookieUser || !cookieEmail || !Number.isFinite(exp) || Date.now() > exp) return false;
    if (cookieUser !== userId || cookieEmail !== email.trim().toLowerCase()) return false;

    const candidateMac = sign(`${parsed.p}|${code.trim()}`);
    const a = Buffer.from(candidateMac, "utf8");
    const b = Buffer.from(parsed.m, "utf8");
    return a.length === b.length && timingSafeEqual(a, b);
  } catch {
    return false;
  }
}
