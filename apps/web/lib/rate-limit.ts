import "server-only";
import { createHash } from "node:crypto";
import { sql } from "drizzle-orm";
import { ensureMigrated, getDb } from "@railor/database";

/** Atomic across instances; raw IP and email addresses are never persisted. */
export async function consumeLimit(scope: string, identity: string, limit: number, windowMs: number): Promise<boolean> {
  return (await takeLimit(scope, identity, limit, windowMs)).ok;
}

/** The bucket key for an identity. Hashed, so a raw address never reaches the database. */
export function limitKey(scope: string, identity: string): string {
  return `${scope}:${createHash("sha256").update(identity).digest("hex")}`;
}

/** Like consumeLimit, and also says how many are left and when the window resets (epoch milliseconds). */
export async function takeLimit(scope: string, identity: string, limit: number, windowMs: number): Promise<{ ok: boolean; remaining: number; resetAt: number }> {
  await ensureMigrated();
  const db = await getDb();
  const start = Math.floor(Date.now() / windowMs) * windowMs;
  // This table is created in public by migration 0014. A pooled connection
  // can have a different search_path. Never count in a shadow table or create
  // a fresh counter if the real one is unavailable.
  const increment = async () => {
    const result = await db.execute(sql`insert into public.rate_limit_buckets as bucket
      ("key", window_start, "count", expires_at)
      values (${limitKey(scope, identity)}, ${new Date(start).toISOString()}::timestamptz, 1,
        ${new Date(start + windowMs).toISOString()}::timestamptz)
      on conflict ("key", window_start) do update set "count" = bucket."count" + 1
      where bucket."count" < ${limit}
      returning "count"`);
    const rows: { count: number }[] = Array.isArray(result) ? result : result.rows;
    return rows[0];
  };
  const row = await increment().catch(async (error: unknown) => {
    const failure = error as { code?: string; cause?: { code?: string } };
    // PostgreSQL rejected the statement before it ran. Never replay a
    // connection error with an uncertain commit, or charge an extra attempt.
    if ((failure?.cause?.code ?? failure?.code) !== "42P01") throw error;
    await new Promise(resolve => setTimeout(resolve, 75));
    return increment();
  });
  const ok = Boolean(row && row.count <= limit);
  return { ok, remaining: ok ? Math.max(limit - row!.count, 0) : 0, resetAt: start + windowMs };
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
