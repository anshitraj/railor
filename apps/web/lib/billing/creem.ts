/**
 * Creem (merchant of record), over its REST API: hosted checkouts for card
 * payments, and the checkout and subscription records Railor reads back before
 * it credits anything. https://docs.creem.io/api-reference/introduction
 *
 * A webhook is signed as hex HMAC-SHA256 of the raw body (`creem-signature`)
 * with no timestamp, so a signed event only tells Railor what to look up; the
 * status, amount and plan come from the API.
 */
import { createHmac, timingSafeEqual } from "node:crypto";
import type { CreemConfig } from "./config";
import { BillingProviderError } from "./provider-error";

const TIMEOUT_MS = 12_000;

async function call<T>(config: CreemConfig, method: "GET" | "POST" | "DELETE", path: string, body?: unknown, fetcher: typeof fetch = fetch): Promise<T> {
  let response: Response;
  try {
    response = await fetcher(`${config.baseUrl}${path}`, {
      method,
      headers: { "x-api-key": config.apiKey, accept: "application/json", ...(body === undefined ? {} : { "content-type": "application/json" }) },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: AbortSignal.timeout(TIMEOUT_MS),
      cache: "no-store",
    });
  } catch (error) {
    throw new BillingProviderError(`Creem did not answer: ${error instanceof Error ? error.message : "network error"}`);
  }
  const text = await response.text();
  if (!response.ok) {
    // Keep the provider's words out of logs beyond a short excerpt; they never reach the browser.
    throw new BillingProviderError(`Creem answered ${response.status} to ${method} ${path.replace(/(\/v1\/[a-z]+)[/?].*$/, "$1/…")}: ${text.slice(0, 200)}`, response.status);
  }
  return (text ? JSON.parse(text) : {}) as T;
}

const safeId = (id: string) => { if (!/^[A-Za-z0-9_-]{3,100}$/.test(id)) throw new BillingProviderError("Malformed provider id"); return id; };

/** Creem nests a related record as either its id or the whole object. */
export const creemId = (value: unknown): string | null => {
  if (typeof value === "string") return value || null;
  if (value && typeof value === "object" && typeof (value as { id?: unknown }).id === "string") return (value as { id: string }).id;
  return null;
};

export interface CreemOrder {
  id?: string;
  status?: string | null;
  amount?: number;
  sub_total?: number;
  currency?: string;
  transaction?: string | null;
}

export interface CreemCheckout {
  id: string;
  status: "pending" | "processing" | "completed" | "expired" | string;
  checkout_url?: string | null;
  request_id?: string | null;
  product?: unknown;
  order?: CreemOrder | null;
  subscription?: unknown;
  metadata?: Record<string, unknown> | null;
}

export interface CreemSubscription {
  id: string;
  status: string;
  product: unknown;
  customer?: unknown;
  current_period_end_date?: string | null;
  metadata?: Record<string, unknown> | null;
}

export interface CreemCheckoutInput {
  productId: string;
  /** Price override in US cents for a one-time product (wallet top-ups). */
  amountCents?: number;
  /** Railor's checkout id: Creem echoes it back as `request_id`. */
  requestId: string;
  customerEmail: string;
  successUrl: string;
  metadata: Record<string, string>;
  /** A Railor discount code that also exists at Creem; Creem charges the discounted price. */
  discountCode?: string | null;
}

export async function createCreemCheckout(config: CreemConfig, input: CreemCheckoutInput, fetcher?: typeof fetch): Promise<{ sessionId: string; checkoutUrl: string }> {
  const response = await call<CreemCheckout>(config, "POST", "/v1/checkouts", {
    product_id: input.productId,
    request_id: input.requestId,
    ...(input.amountCents ? { custom_price: input.amountCents } : {}),
    customer: { email: input.customerEmail },
    success_url: input.successUrl,
    metadata: input.metadata,
    ...(input.discountCode ? { discount_code: input.discountCode } : {}),
  }, fetcher);
  if (!response.id || !response.checkout_url || !/^https:\/\//.test(response.checkout_url)) throw new BillingProviderError("Creem returned no checkout page");
  return { sessionId: response.id, checkoutUrl: response.checkout_url };
}

export const getCreemCheckout = (config: CreemConfig, checkoutId: string, fetcher?: typeof fetch) =>
  call<CreemCheckout>(config, "GET", `/v1/checkouts?checkout_id=${safeId(checkoutId)}`, undefined, fetcher);

export const getCreemSubscription = (config: CreemConfig, subscriptionId: string, fetcher?: typeof fetch) =>
  call<CreemSubscription>(config, "GET", `/v1/subscriptions?subscription_id=${safeId(subscriptionId)}`, undefined, fetcher);

/** Moves a live subscription to another plan, charging or crediting the difference now. */
export async function changeCreemPlan(config: CreemConfig, subscriptionId: string, productId: string, fetcher?: typeof fetch): Promise<void> {
  await call(config, "POST", `/v1/subscriptions/${safeId(subscriptionId)}/upgrade`, { product_id: productId, update_behavior: "proration-charge-immediately" }, fetcher);
}

/** Stops renewal at the end of the paid period, or turns it back on. */
export async function setCreemCancelAtPeriodEnd(config: CreemConfig, subscriptionId: string, cancel: boolean, fetcher?: typeof fetch): Promise<void> {
  const id = safeId(subscriptionId);
  if (cancel) await call(config, "POST", `/v1/subscriptions/${id}/cancel`, { mode: "scheduled", onExecute: "cancel" }, fetcher);
  else await call(config, "POST", `/v1/subscriptions/${id}/resume`, undefined, fetcher);
}

export function verifyCreemWebhook(rawBody: string, signature: string | null, secret: string): boolean {
  if (!signature || !/^[0-9a-f]{64}$/i.test(signature.trim())) return false;
  const expected = createHmac("sha256", secret).update(rawBody).digest();
  const given = Buffer.from(signature.trim(), "hex");
  return given.length === expected.length && timingSafeEqual(given, expected);
}

export interface CreemDiscountInput {
  code: string;
  name: string;
  kind: "percent" | "amount";
  percentBps?: number | null;
  amountOffCents?: number | null;
  /** Products the code may be used on; Creem needs at least one. */
  productIds: string[];
  /** Billing cycles a subscription keeps the discount for. */
  cycles: number;
  usageLimit?: number | null;
  endsAt?: Date | null;
}

/** Creates the same code at Creem so card checkouts charge the discounted price. */
export async function createCreemDiscount(config: CreemConfig, input: CreemDiscountInput, fetcher?: typeof fetch): Promise<string> {
  const response = await call<{ id?: string }>(config, "POST", "/v1/discounts", {
    code: input.code,
    name: input.name.slice(0, 80),
    ...(input.kind === "amount"
      ? { type: "fixed", amount: input.amountOffCents, currency: "USD" }
      : { type: "percentage", percentage: (input.percentBps ?? 0) / 100 }),
    ...(input.cycles > 1 ? { duration: "repeating", duration_in_months: input.cycles } : { duration: "once" }),
    applies_to_products: input.productIds,
    ...(input.usageLimit ? { max_redemptions: input.usageLimit } : {}),
    ...(input.endsAt ? { expiry_date: input.endsAt.toISOString() } : {}),
  }, fetcher);
  if (!response.id) throw new BillingProviderError("Creem returned no discount id");
  return response.id;
}

/** Removes a code at Creem, so it can't be used for card payments any more. */
export async function deleteCreemDiscount(config: CreemConfig, discountId: string, fetcher?: typeof fetch): Promise<void> {
  await call(config, "DELETE", `/v1/discounts/${safeId(discountId)}/delete`, undefined, fetcher);
}
