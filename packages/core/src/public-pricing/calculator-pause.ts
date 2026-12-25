import { registerCacheReset } from "./shared-cache.js";

const minute = 60_000;

/**
 * One gate per public calculator in this server process, shared by all its
 * routes and profiles. A response can extend a pause, never shorten one.
 * Keep no URL, quote or user input in this state. Never initiate a retry.
 */
export function calculatorPause() {
  let until = 0;
  let denied = false;
  registerCacheReset(() => { until = 0; denied = false; });
  return {
    active: () => Date.now() < until,
    denied: () => denied && Date.now() < until,
    record(response: Response) {
      const now = Date.now();
      const forbidden = response.status === 403 || response.status === 401;
      if (!forbidden && response.status !== 429 && !(response.status === 503 && response.headers.has("retry-after"))) return;
      const retry = response.headers.get("retry-after")?.trim() ?? "";
      const target = /^\d+$/.test(retry) ? now + Number(retry) * 1_000
        : /^[A-Z][a-z]{2}, /.test(retry) ? Date.parse(retry) : NaN;
      denied = forbidden || (now < until && denied);
      until = Math.max(until, now + (forbidden ? 60 : 1) * minute, Number.isSafeInteger(target) ? target : 0);
    },
  };
}
