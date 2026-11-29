import { RailorError } from "./errors.js";

/** Thrown by {@link constructEvent} when a delivery is not authentic or is too old. */
export class RailorSignatureError extends RailorError {
  override name = "RailorSignatureError";
}

/** A verified webhook delivery. `data` is exactly what Railor sent. */
export interface WebhookEvent<T = Record<string, unknown>> {
  id?: string;
  /** e.g. `payment.submitted`. */
  type: string;
  created?: number;
  data: T;
  [key: string]: unknown;
}

interface SubtleLike {
  importKey(format: "raw", key: Uint8Array, algorithm: { name: string; hash: string }, extractable: boolean, usages: string[]): Promise<unknown>;
  sign(algorithm: string, key: unknown, data: Uint8Array): Promise<ArrayBuffer>;
}

async function subtle(): Promise<SubtleLike> {
  const web = (globalThis as { crypto?: { subtle?: SubtleLike } }).crypto?.subtle;
  if (web) return web;
  // Node 18 has no global `crypto`; its webcrypto implementation is identical.
  const nodeCrypto = (await import("node:crypto")) as unknown as { webcrypto: { subtle: SubtleLike } };
  return nodeCrypto.webcrypto.subtle;
}

const hex = (bytes: ArrayBuffer) => [...new Uint8Array(bytes)].map((b) => b.toString(16).padStart(2, "0")).join("");

/** Constant-time string comparison. */
function safeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

/**
 * Checks a `Railor-Signature` header: `t=<unix seconds>,v1=<hex HMAC-SHA256(secret, "<t>.<raw body>")>`.
 * Pass the raw request body exactly as received, before any JSON parsing.
 * Returns false for a bad signature, a malformed header or a timestamp outside the tolerance (default 5 minutes).
 */
export async function verifyWebhookSignature(
  secret: string,
  header: string,
  body: string,
  options: { toleranceSeconds?: number; now?: number } = {},
): Promise<boolean> {
  const tolerance = options.toleranceSeconds ?? 300;
  const now = options.now ?? Date.now();
  const parts: Record<string, string> = {};
  for (const piece of header.split(",")) {
    const index = piece.indexOf("=");
    if (index > 0) parts[piece.slice(0, index).trim()] = piece.slice(index + 1).trim();
  }
  const timestamp = Number(parts.t);
  if (!Number.isFinite(timestamp) || !parts.v1 || Math.abs(now / 1000 - timestamp) > tolerance) return false;
  const encoder = new TextEncoder();
  const api = await subtle();
  const key = await api.importKey("raw", encoder.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const expected = hex(await api.sign("HMAC", key, encoder.encode(`${timestamp}.${body}`)));
  return safeEqual(expected, parts.v1);
}

/** Verifies a delivery and returns the parsed event, or throws {@link RailorSignatureError}. */
export async function constructEvent<T = Record<string, unknown>>(
  secret: string,
  header: string | null | undefined,
  body: string,
  options: { toleranceSeconds?: number; now?: number } = {},
): Promise<WebhookEvent<T>> {
  if (!header) throw new RailorSignatureError("Missing Railor-Signature header.");
  if (!(await verifyWebhookSignature(secret, header, body, options))) {
    throw new RailorSignatureError("Signature does not match, or the delivery is outside the allowed time window.");
  }
  try {
    return JSON.parse(body) as WebhookEvent<T>;
  } catch {
    throw new RailorSignatureError("The signed body is not valid JSON.");
  }
}

/** Test helper and reference signer: produces the header Railor sends. */
export async function signWebhookPayload(secret: string, timestamp: number, body: string): Promise<string> {
  const encoder = new TextEncoder();
  const api = await subtle();
  const key = await api.importKey("raw", encoder.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return `t=${timestamp},v1=${hex(await api.sign("HMAC", key, encoder.encode(`${timestamp}.${body}`)))}`;
}

export const webhooks = { verify: verifyWebhookSignature, constructEvent, sign: signWebhookPayload };
