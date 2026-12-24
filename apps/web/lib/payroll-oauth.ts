import "server-only";
import { createHash, randomBytes } from "node:crypto";
import type { NextRequest, NextResponse } from "next/server";
import type { SessionContext } from "./auth";
import { decryptCredentials, encryptCredentials } from "./credentials";
import { appOrigin } from "./security";
import { readSessionToken } from "./session-cookie";
import { hasCompanyAccess } from "./workspace-profile";
import type { PayrollPlatform } from "./payroll-platform";

function payrollCookie(provider: PayrollPlatform) {
  return {
    name: "__Secure-railor_payroll_" + provider,
    options: { secure: true, httpOnly: true, path: "/api/payroll/connect/" + provider, sameSite: "lax" as const },
  };
}

export function clearPayrollCookie(response: NextResponse, provider: PayrollPlatform) {
  const { name, options } = payrollCookie(provider);
  response.cookies.set(name, "", { ...options, maxAge: 0 });
  return response;
}

export function canConnectPayroll(session: SessionContext) {
  return session.user.email !== "demo@railor.dev" && ["owner", "admin"].includes(session.role ?? "")
    && !!session.organization && hasCompanyAccess(session.organization, session.user.isAdmin);
}

export function payrollConfig(provider: PayrollPlatform) {
  const deel = provider === "deel";
  const id = (deel ? process.env.DEEL_CLIENT_ID : process.env.REMOTE_CLIENT_ID)?.trim();
  const secret = (deel ? process.env.DEEL_CLIENT_SECRET : process.env.REMOTE_CLIENT_SECRET)?.trim();
  if (!id || !secret || Buffer.from(process.env.CREDENTIALS_ENCRYPTION_KEY ?? "", "base64").length !== 32) return null;
  let origin: string;
  try { origin = appOrigin(); } catch { return null; }
  if (!origin.startsWith("https://")) return null;
  const { path } = payrollCookie(provider).options;
  const remote = process.env.REMOTE_SANDBOX === "true" ? "https://gateway.remote-sandbox.com" : "https://gateway.remote.com";
  return {
    provider, id, secret, origin, path, redirect: origin + path,
    authorize: deel ? "https://app.deel.com/oauth2/authorize" : remote + "/auth/oauth2/authorize",
    tokenUrl: deel ? "https://app.deel.com/oauth2/tokens" : remote + "/auth/oauth2/token",
    scope: deel ? "global-payroll:read organizations:read accounting:read" : "payroll_run:read",
    api: deel ? "https://api.letsdeel.com/rest" : remote,
  };
}
export type PayrollConfig = NonNullable<ReturnType<typeof payrollConfig>>;

export class PayrollError extends Error {
  constructor(message: string, readonly status = 422) { super(message); }
}

export async function providerJson(url: string, init: RequestInit) {
  const response = await fetch(url, { ...init, redirect: "error", cache: "no-store", signal: AbortSignal.timeout(15_000) });
  if (response.status === 401) throw new PayrollError("Your connection expired. Connect again.", 401);
  if (response.status === 403) throw new PayrollError("Check that your account can read payroll reports.", 403);
  if (!response.ok) throw new PayrollError("Couldn’t retrieve payroll. Try again or upload a sheet.", 502);
  return response.json() as Promise<unknown>;
}

// One interactive import. Never keep a refresh token or expose the bearer token to page scripts.
export function payrollSession(request: NextRequest, session: SessionContext, config: PayrollConfig) {
  const { name, options: cookie } = payrollCookie(config.provider);
  const login = readSessionToken(request.cookies);
  if (!login || !session.organization) throw new PayrollError("Sign in again.", 401);
  const binding = createHash("sha256").update(JSON.stringify([
    "payroll-v1", session.user.id, session.organization.id, login, config.id, config.api, config.redirect,
  ])).digest("hex");

  function save(response: NextResponse, fields: Record<string, string>, seconds: number) {
    const sealed = encryptCredentials({ ...fields, binding, expires: String(Date.now() + seconds * 1000) });
    const value = sealed.replaceAll("+", "-").replaceAll("/", "_").replaceAll(":", ".");
    if (value.length > 3800) throw new PayrollError("Connection could not be saved.", 502);
    response.cookies.set(name, value, { ...cookie, maxAge: seconds });
  }
  function read() {
    try {
      const value = request.cookies.get(name)?.value ?? "";
      const data = decryptCredentials(value.replaceAll("-", "+").replaceAll("_", "/").replaceAll(".", ":"));
      if (data.binding === binding && Number(data.expires) > Date.now()) return data;
    } catch { /* Invalid or expired imports must start over. */ }
    throw new PayrollError("Your connection expired. Connect again.", 401);
  }
  return {
    start() {
      const state = randomBytes(32).toString("base64url");
      const url = new URL(config.authorize);
      url.search = new URLSearchParams({ client_id: config.id, redirect_uri: config.redirect, scope: config.scope, state, response_type: "code" }).toString();
      return { url: url.href, setCookie: (response: NextResponse) => save(response, { state }, 600) };
    },
    async finish(response: NextResponse) {
      const params = request.nextUrl.searchParams;
      const { state } = read();
      if (!state || params.get("state") !== state) throw new PayrollError("Invalid authorization.", 403);
      if (params.has("error")) return false;
      const code = params.get("code");
      if (!code || code.length > 4096) throw new PayrollError("Missing authorization.", 400);
      const body = new URLSearchParams({ grant_type: "authorization_code", code });
      if (config.provider === "deel") body.set("redirect_uri", config.redirect);
      const basic = Buffer.from(config.id + ":" + config.secret).toString("base64");
      const result = await providerJson(config.tokenUrl, { method: "POST", headers: { Authorization: "Basic " + basic }, body }) as Record<string, unknown>;
      const ttl = Math.min(900, Math.floor(Number(result.expires_in)));
      if (!(ttl > 0) || typeof result.access_token !== "string" || !result.access_token ||
          (result.token_type && String(result.token_type).toLowerCase() !== "bearer")) {
        throw new PayrollError("Incomplete authorization.", 502);
      }
      save(response, { access: result.access_token, nonce: randomBytes(16).toString("hex") }, ttl);
      return true;
    },
    connection() {
      const { access, nonce } = read();
      if (!access || !nonce) throw new PayrollError("Connect again to choose a pay run.", 401);
      return {
        get(path: string) {
          const headers = new Headers({ Authorization: "Bearer " + access, Accept: "application/json" });
          if (config.provider === "deel") headers.set("x-client-id", config.id);
          return providerJson(config.api + path, { headers });
        },
        // Choices only work within the same authorization and cannot substitute a different run or country.
        choice(kind: "entity" | "run", id: string, country: string, label: string) {
          return { label, key: encryptCredentials({ nonce, kind, id, country }) };
        },
        resolve(kind: "entity" | "run", key: string) {
          try {
            const data = decryptCredentials(key);
            if (data.nonce === nonce && data.kind === kind && data.id && /^[a-zA-Z0-9_-]+$/.test(data.id)) {
              return { id: data.id, country: data.country || null };
            }
          } catch { /* Reject invalid choices without logging the payload. */ }
          throw new PayrollError("Choose a payroll from this connection.", 400);
        },
      };
    },
  };
}
export type PayrollConnection = ReturnType<ReturnType<typeof payrollSession>["connection"]>;
