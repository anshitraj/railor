// Public quotes are the same for everyone for a few seconds: share them, so a
// page polling every 20s (or many viewers of the same pair) costs the source one call.
// Store on globalThis so Next.js dev/route reloads in the same process keep the cache
// instead of re-bursting strict exchange rate limits (e.g. Giottus).
const CACHE_SYM = Symbol.for("railor.publicCache");
const RESET_SYM = Symbol.for("railor.publicCacheResetHooks");
const g = globalThis as Record<symbol, unknown>;
const publicCache: Map<string, { at: number; ttl: number; value: Promise<unknown> }> =
  (g[CACHE_SYM] as Map<string, { at: number; ttl: number; value: Promise<unknown> }> | undefined) ??
  ((g[CACHE_SYM] = new Map<string, { at: number; ttl: number; value: Promise<unknown> }>()) as Map<string, { at: number; ttl: number; value: Promise<unknown> }>);
const resetHooks: Set<() => void> =
  (g[RESET_SYM] as Set<() => void> | undefined) ??
  ((g[RESET_SYM] = new Set<() => void>()) as Set<() => void>);

/**
 * One load per key per TTL, shared by every caller, including callers that
 * arrive while it is still in flight. `ttlMs` may be a function of the loaded
 * value, counted from when it arrived, so a failure can be remembered for a
 * different time than a good reading. A load that rejects is forgotten at once.
 */
const FRESH_COALESCE_MS = 3_000;

export function shared<T>(
  key: string,
  ttlMs: number | ((value: T) => number),
  load: () => Promise<T>,
  bypass = false,
): Promise<T> {
  const hit = publicCache.get(key);
  const maxAge = bypass ? Math.min(hit?.ttl ?? 0, FRESH_COALESCE_MS) : (hit?.ttl ?? 0);
  if (hit && Date.now() - hit.at < maxAge) return hit.value as Promise<T>;
  const value = load();
  const entry = { at: Date.now(), ttl: typeof ttlMs === "number" ? ttlMs : Number.POSITIVE_INFINITY, value };
  publicCache.set(key, entry);
  if (typeof ttlMs === "function") {
    value.then((loaded) => {
      entry.at = Date.now();
      entry.ttl = ttlMs(loaded);
    }, () => undefined);
  }
  value.catch(() => {
    if (publicCache.get(key) === entry) publicCache.delete(key);
  });
  if (publicCache.size > 500) publicCache.delete(publicCache.keys().next().value!);
  return value;
}

/** Register an auxiliary cache cleanup run whenever `clearSharedCache` is called. */
export function registerCacheReset(fn: () => void) {
  resetHooks.add(fn);
}

/** For tests: forget every shared public value. */
export function clearSharedCache() {
  publicCache.clear();
  for (const fn of resetHooks) fn();
}
