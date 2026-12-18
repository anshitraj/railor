import type { PriceCheckResult } from "@railor/core";

type Preview = { result: PriceCheckResult; fetchedAt: number };

/** One automatic preview per mounted workspace. Never share between users,
 * persist to storage, or round the amount. Only reuse for 15s from request start. */
export function createDashboardPreview() {
  let entry: { key: string; until: number; pending: Promise<Preview> } | undefined;
  return {
    clear() { entry = undefined; },
    read(key: string, request: () => Promise<PriceCheckResult>): Promise<Preview> {
      const now = Date.now();
      if (entry?.key === key && entry.until > now) return entry.pending;
      const pending = request().then(result => ({ result, fetchedAt: Date.now() }));
      entry = { key, until: now + 15_000, pending };
      void pending.catch(() => {
        if (entry?.pending === pending) entry = undefined;
      });
      return pending;
    },
  };
}
