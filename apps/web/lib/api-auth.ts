import "server-only";
import { and, eq, isNull } from "drizzle-orm";
import { apiKeys, apiUsage, ensureMigrated, getDb } from "@railor/database";
import { consumeApiAllowance, reserveComparison } from "./entitlements";
import { COMPARISON_PRICE_USD, FREE_LOOKUPS_PER_DAY, FREE_PROVIDER_CHECKS_PER_DAY } from "./plans";
import { randomUUID } from "node:crypto";
import { hashApiKey } from "./auth";
import { checkBurstLimit, consumeLimit } from "./rate-limit";
import { ZodError } from "zod";
import { keyForAccessToken, TOKEN_PREFIX } from "./oauth-server";

export interface ApiContext {
  organizationId: string;
  keyId: string;
  mode: "test" | "live";
  requestId: string;
  /** Gives back the comparison this request reserved; set only for comparisons. */
  release?: () => Promise<void>;
}

/**
 * What a request costs. "comparison": every provider's price, taken from the
 * plan and then the wallet. "lookup" and "provider_check": free, with a daily
 * limit. "call": every other endpoint, one request from the plan.
 */
export type Meter = "call" | "comparison" | "lookup" | "provider_check";

export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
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

/**
 * Bearer-key authentication for /v1. Keys are stored hashed; the presented key
 * is hashed and compared, never looked up in plaintext.
 */
export async function authenticate(request: Request, options: { oauth?: boolean; meter?: Meter } = {}): Promise<ApiContext> {
  await ensureMigrated();
  const header = request.headers.get("authorization") ?? "";
  const presented = header.replace(/^Bearer\s+/i, "").trim();
  if (!presented) {
    throw new ApiError(401, "missing_api_key", "Provide an API key as `Authorization: Bearer rail_…`.");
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

  if (!await checkBurstLimit(key.id)) {
    throw new ApiError(
      429,
      "rate_limited",
      "Too many requests for this key in a short window. Slow down and retry shortly.",
    );
  }

  const requestId = `req_${randomUUID().replace(/-/g, "").slice(0, 24)}`;
  const release = await takeAllowance(options.meter ?? "call", key, requestId);

  await db.update(apiKeys).set({ lastUsedAt: new Date() }).where(eq(apiKeys.id, key.id));

  return {
    organizationId: key.organizationId,
    keyId: key.id,
    mode: key.mode,
    requestId,
    ...(release ? { release } : {}),
  };
}

async function takeAllowance(meter: Meter, key: { id: string; organizationId: string; monthlyRequestCap: number | null }, requestId: string): Promise<(() => Promise<void>) | undefined> {
  if (meter === "lookup" || meter === "provider_check") {
    const [scope, limit, what] = meter === "lookup"
      ? ["free-lookups", FREE_LOOKUPS_PER_DAY, "lookups"] as const
      : ["free-provider-check", FREE_PROVIDER_CHECKS_PER_DAY, "provider checks"] as const;
    if (!await consumeLimit(scope, key.organizationId, limit, 86_400_000)) {
      throw new ApiError(429, "daily_limit_reached", `This account has used today's ${limit.toLocaleString("en-US")} free ${what}. They reset at midnight UTC.`);
    }
    return undefined;
  }
  const overQuota = () => new ApiError(429, "quota_exceeded", "The workspace or API key has used its monthly request allowance. Upgrade or wait for the next calendar month.");
  if (meter === "call") {
    if (!await consumeApiAllowance(key.organizationId, key.id, key.monthlyRequestCap)) throw overQuota();
    return undefined;
  }
  const taken = await reserveComparison(key.organizationId, key.id, key.monthlyRequestCap, requestId);
  if (taken.ok) return taken.release;
  if (taken.reason === "key_cap") throw overQuota();
  throw new ApiError(402, "insufficient_balance", `This month's plan comparisons are used and the wallet is empty. Upgrade or add credit; each extra comparison is $${COMPARISON_PRICE_USD}.`);
}

/** Gives back a comparison that returned no price. A failure here must not replace the answer the caller gets. */
export async function releaseComparison(context: ApiContext | null): Promise<void> {
  try {
    await context?.release?.();
  } catch (error) {
    console.error(JSON.stringify({ event: "api_release_failed", requestId: context?.requestId, errorType: error instanceof Error ? error.name : "UnknownError" }));
  }
}

export async function recordUsage(
  context: ApiContext | null,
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
