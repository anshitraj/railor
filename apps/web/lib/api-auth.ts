import "server-only";
import { monthlyLimits } from "./plans";
import { and, eq, isNull } from "drizzle-orm";
import { apiKeys, apiUsage, ensureMigrated, getDb } from "@railor/database";
import { countApiRequest, getEntitlement } from "./entitlements";
import { API_TIERS, apiTierFor, type ApiTier } from "./plans";
import { randomUUID } from "node:crypto";
import { hashApiKey } from "./auth";
import { requestIdentity, takeLimit } from "./rate-limit";
import { agentNetwork } from "./agent-networks";
import { siteOrigin } from "./seo";
import { ZodError } from "zod";
import { keyForAccessToken, TOKEN_PREFIX } from "./oauth-server";

/** How much of this tier's speed a caller has left, for the RateLimit headers. */
export interface ApiAllowance {
  tier: ApiTier;
  perMinute: number;
  perDay: number;
  remainingMinute: number;
  remainingDay: number;
  /** Epoch milliseconds. */
  resetMinute: number;
  resetDay: number;
}

export interface ApiContext {
  organizationId: string;
  keyId: string;
  mode: "test" | "live";
  requestId: string;
  tier: ApiTier;
  allowance: ApiAllowance;
  /** Business and Enterprise: a price check may start a Google-grounded verification. */
  verifiedChecks: boolean;
}

/** A caller on a public endpoint: a workspace key, or nobody (limited per network address). */
export interface PublicApiContext extends Omit<ApiContext, "organizationId" | "keyId"> {
  organizationId: string | null;
  keyId: string | null;
}

export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
    readonly headers?: Record<string, string>,
  ) {
    super(message);
  }
}

/** Public validation errors retain their meaning; unexpected diagnostics stay server-side. */
export function normalizeApiError(error: unknown, requestId?: string) {
  if (error instanceof ApiError) return { status: error.status, code: error.code, message: error.message };
  if (error instanceof ZodError) return { status: 400, code: "invalid_request", message: error.issues[0]?.message ?? "Check the request fields." };
  if (error instanceof SyntaxError) return { status: 400, code: "invalid_json", message: "Send a valid JSON object body." };
  console.error(JSON.stringify({ event: "api_request_failed", requestId, errorType: error instanceof Error ? error.name : "UnknownError" }));
  return { status: 500, code: "internal_error", message: "Railor could not complete this request. Check its status before retrying." };
}

/** Standard rate-limit headers (IETF draft names plus the common X- forms) for any API response. */
export function rateLimitHeaders(allowance: ApiAllowance | undefined | null): Record<string, string> {
  if (!allowance) return {};
  const resetSeconds = Math.max(Math.ceil((allowance.resetMinute - Date.now()) / 1000), 0);
  return {
    "RateLimit-Limit": String(allowance.perMinute),
    "RateLimit-Remaining": String(allowance.remainingMinute),
    "RateLimit-Reset": String(resetSeconds),
    "X-RateLimit-Limit": String(allowance.perMinute),
    "X-RateLimit-Remaining": String(allowance.remainingMinute),
    "X-RateLimit-Reset": String(Math.ceil(allowance.resetMinute / 1000)),
    "X-RateLimit-Limit-Day": String(allowance.perDay),
    "X-RateLimit-Remaining-Day": String(allowance.remainingDay),
    "X-Railor-Tier": allowance.tier,
  };
}

const MINUTE_MS = 60_000;
const DAY_MS = 86_400_000;

/** Takes one request from a caller's per-minute and per-day allowance, or throws a 429 that says how to get more. */
async function takeSpeed(tier: ApiTier, identity: string): Promise<ApiAllowance> {
  const limits = API_TIERS[tier];
  const minute = await takeLimit("api-minute", identity, limits.perMinute, MINUTE_MS);
  const base = { tier, perMinute: limits.perMinute, perDay: limits.perDay, resetMinute: minute.resetAt };
  if (!minute.ok) {
    const allowance = { ...base, remainingMinute: 0, remainingDay: 0, resetDay: 0 };
    const wait = Math.max(Math.ceil((minute.resetAt - Date.now()) / 1000), 1);
    throw new ApiError(429, "rate_limited", `${limits.name} allows ${limits.perMinute} requests a minute. Retry in ${wait} seconds. ${upgradeHint(tier)}`,
      { ...rateLimitHeaders(allowance), "Retry-After": String(wait) });
  }
  const day = await takeLimit("api-day", identity, limits.perDay, DAY_MS);
  const allowance = { ...base, remainingMinute: minute.remaining, remainingDay: day.remaining, resetDay: day.resetAt };
  if (!day.ok) {
    const wait = Math.max(Math.ceil((day.resetAt - Date.now()) / 1000), 1);
    throw new ApiError(429, "daily_limit_reached", `${limits.name} allows ${limits.perDay.toLocaleString("en-US")} requests a day; they reset at midnight UTC. ${upgradeHint(tier)}`,
      { ...rateLimitHeaders(allowance), "Retry-After": String(wait) });
  }
  return allowance;
}

function upgradeHint(tier: ApiTier): string {
  const origin = siteOrigin();
  if (tier === "agent") return `To have your own allowance of ${API_TIERS.free.perMinute} a minute, add a free Railor API key to your GPT or connector: ${origin}/app/developers`;
  if (tier === "anonymous") return `A free API key raises this to ${API_TIERS.free.perMinute} a minute and ${API_TIERS.free.perDay.toLocaleString("en-US")} a day: ${origin}/app/developers`;
  if (tier === "free") return `Business raises it to ${API_TIERS.business.perMinute} a minute and ${API_TIERS.business.perDay.toLocaleString("en-US")} a day: ${origin}/pricing`;
  return `For more, contact Railor: ${origin}/contact`;
}

type AuthOptions = {
  /** The MCP endpoint also takes OAuth access tokens from chat apps. */
  oauth?: boolean;
  /** Public data only: a request with no key is served at the "No key" tier, limited per network address. */
  anonymous?: boolean;
};

/**
 * Bearer-key authentication for /v1. Keys are stored hashed; the presented key
 * is hashed and compared, never looked up in plaintext. Every request counts the
 * same; the workspace's tier sets the per-minute and per-day limits.
 */
export async function authenticate(request: Request, options: AuthOptions & { anonymous: true }): Promise<PublicApiContext>;
export async function authenticate(request: Request, options?: AuthOptions): Promise<ApiContext>;
export async function authenticate(request: Request, options: AuthOptions = {}): Promise<ApiContext | PublicApiContext> {
  await ensureMigrated();
  const header = request.headers.get("authorization") ?? "";
  const presented = header.replace(/^Bearer\s+/i, "").trim();
  const requestId = `req_${randomUUID().replace(/-/g, "").slice(0, 24)}`;
  if (!presented) {
    if (options.anonymous) {
      // ChatGPT and Claude send every user's requests from a few published addresses: each gets one shared,
      // larger allowance instead of all their users sharing the "No key" one of a single address.
      const address = requestIdentity(request);
      const network = await agentNetwork(address);
      const tier = network ? "agent" : "anonymous";
      const allowance = await takeSpeed(tier, network ? `agent:${network}` : `ip:${address}`);
      return { organizationId: null, keyId: null, mode: "live", requestId, tier, allowance, verifiedChecks: false };
    }
    throw new ApiError(401, "missing_api_key", `Provide an API key as \`Authorization: Bearer rail_…\`. Keys are free: ${siteOrigin()}/app/developers`);
  }

  const db = await getDb();
  // An OAuth access token (from a chat app that signed in) works on the MCP endpoint only; everything else takes a key.
  const oauthToken = presented.startsWith(TOKEN_PREFIX);
  if (oauthToken && !options.oauth) throw new ApiError(401, "invalid_api_key", "That token only works on the MCP endpoint. Use an API key here.");
  const [key] = oauthToken
    ? [await keyForAccessToken(presented)]
    : await db
      .select()
      .from(apiKeys)
      .where(and(eq(apiKeys.keyHash, hashApiKey(presented)), isNull(apiKeys.revokedAt)))
      .limit(1);

  if (!key) throw new ApiError(401, oauthToken ? "invalid_token" : "invalid_api_key", oauthToken ? "That access token has expired or was revoked. Reconnect the app." : "That API key is not valid.");

  const { plan } = await getEntitlement(key.organizationId, db);
  const tier = apiTierFor(plan);
  const allowance = await takeSpeed(tier, `org:${key.organizationId}`);
  if (!await countApiRequest(key.organizationId, key.id, key.monthlyRequestCap, monthlyLimits(plan).api)) {
    throw new ApiError(429, "quota_exceeded", "The workspace or key has reached its monthly request limit. Review usage in Developers.", rateLimitHeaders(allowance));
  }

  await db.update(apiKeys).set({ lastUsedAt: new Date() }).where(eq(apiKeys.id, key.id));

  return {
    organizationId: key.organizationId,
    keyId: key.id,
    mode: key.mode,
    requestId,
    tier,
    allowance,
    verifiedChecks: API_TIERS[tier].verifiedChecks,
  };
}

export async function recordUsage(
  context: PublicApiContext | null,
  endpoint: string,
  method: string,
  status: number,
  latencyMs: number,
) {
  if (!context) return;
  try {
    const db = await getDb();
    await db.insert(apiUsage).values({
      apiKeyId: context.keyId, organizationId: context.organizationId,
      endpoint, method, status, latencyMs,
    });
  } catch (error) {
    // Authentication already consumed the allowance atomically. Analytics are
    // best effort for both legacy handlers and v1Route; quota checks remain mandatory.
    console.error(JSON.stringify({ event: "api_usage_failed", endpoint, requestId: context.requestId, errorType: error instanceof Error ? error.name : "UnknownError" }));
  }
}

/** camelCase in the engine, snake_case on the wire — Stripe-shaped responses. */
export function snake<T extends Record<string, unknown>>(value: T): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [key, v] of Object.entries(value)) {
    const k = key.replace(/[A-Z]/g, (c) => `_${c.toLowerCase()}`);
    out[k] =
      v instanceof Date
        ? v.toISOString()
        : Array.isArray(v)
          ? v.map((item) =>
              item && typeof item === "object" && !(item instanceof Date)
                ? snake(item as Record<string, unknown>)
                : item instanceof Date
                  ? item.toISOString()
                  : item,
            )
          : v && typeof v === "object"
            ? snake(v as Record<string, unknown>)
            : v;
  }
  return out;
}

export function camelQuery(body: Record<string, unknown>): Record<string, unknown> {
  const map: Record<string, string> = {
    entity_country: "entityCountry",
    customer_type: "customerType",
    source_country: "sourceCountry",
    source_endpoint_type: "sourceEndpointType",
    source_named_rail: "sourceNamedRail",
    source_currency: "sourceCurrency",
    destination_country: "destinationCountry",
    asset: "sourceAsset",
    source_asset: "sourceAsset",
    network: "sourceNetwork",
    source_network: "sourceNetwork",
    destination_currency: "destinationCurrency",
    payment_method: "paymentMethod",
    endpoint_type: "endpointType",
    named_rail: "namedRail",
    amount_currency: "amountCurrency",
  };
  return Object.fromEntries(
    Object.entries(body).map(([k, v]) => [map[k] ?? k, v]),
  );
}
