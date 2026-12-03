import "server-only";
import { createHash } from "node:crypto";
import { sql } from "drizzle-orm";
import { ensureMigrated, getDb, rateLimitBuckets } from "@railor/database";

/** Atomic across instances; raw IP and email addresses are never persisted. */
export async function consumeLimit(scope: string, identity: string, limit: number, windowMs: number): Promise<boolean> {
  await ensureMigrated();
  const db = await getDb();
  const key = `${scope}:${createHash("sha256").update(identity).digest("hex")}`;
  const start = Math.floor(Date.now() / windowMs) * windowMs;
  const [row] = await db.insert(rateLimitBuckets).values({
    key, windowStart: new Date(start), count: 1, expiresAt: new Date(start + windowMs),
  }).onConflictDoUpdate({
    target: [rateLimitBuckets.key, rateLimitBuckets.windowStart],
    set: { count: sql`${rateLimitBuckets.count} + 1` },
    setWhere: sql`${rateLimitBuckets.count} < ${limit}`,
  }).returning({ count: rateLimitBuckets.count });
  return Boolean(row && row.count <= limit);
}

export function requestIdentityFromHeaders(headers: Pick<Headers, "get">): string {
  const chain = (headers.get("x-forwarded-for") ?? "").split(",").map((part) => part.trim());
  // Cloud Run and Google's load balancer append to whatever the caller sent, so only the end of the list
  // can be trusted. RAILOR_PROXY_HOPS is how many of our own proxies follow the visitor (1 behind the load balancer).
  if (process.env.K_SERVICE) {
    const hops = Number(process.env.RAILOR_PROXY_HOPS ?? 0) || 0;
    return chain[chain.length - 1 - hops] || "anonymous";
  }
  // Vercel overwrites this header. Other self-hosted deployments must do so at the proxy.
  return chain[0] || "anonymous";
}

export function requestIdentity(request: Request): string {
  return requestIdentityFromHeaders(request.headers);
}

export const checkBurstLimit = (key: string) => consumeLimit("api-burst", key, 30, 10_000);
