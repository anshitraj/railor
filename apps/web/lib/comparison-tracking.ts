import type { PriceCheckResult } from "@railor/core";
import type { ComparisonEvent } from "./comparison-report";
import { countCompleteProviders } from "./quote-quality";
import { providerIdentity } from "./price-display";

type Check = Pick<ComparisonEvent, "id" | "from" | "to">;
type Result = Pick<PriceCheckResult, "rows">;

// A client-side navigation from the calculator to the full table is one check.
// No cookies, persistent IDs, typed input or tracking parameters on provider URLs.
let continuation: { check: Check; expires: number } | undefined;

function enabled() {
  if (typeof window === "undefined") return false;
  const nav = navigator as Navigator & { globalPrivacyControl?: boolean };
  return !nav.webdriver && nav.doNotTrack !== "1" && !nav.globalPrivacyControl && !!window.crypto?.randomUUID;
}

function send(comparison: ComparisonEvent) {
  if (!enabled()) return;
  void fetch("/api/visit", {
    method: "POST", keepalive: true, referrerPolicy: "origin",
    headers: { "Content-Type": "application/json" }, body: JSON.stringify({ comparison }),
  }).catch(() => undefined);
}

function quality(result: Result) {
  const count = countCompleteProviders(result.rows);
  return count === 0 ? "none" : count === 1 ? "one" : "multiple";
}

/** One tracker per mounted calculator. Background polls never call begin or finish. */
export function createComparisonTracker(view: "quick" | "full") {
  let current: Check | undefined;
  function begin(from: string, to: string) {
    current = enabled() ? { id: window.crypto.randomUUID(), from, to } : undefined;
    if (current) send({ ...current, stage: "start", outcome: "pending" });
    return current;
  }
  function finish(check: Check | undefined, result: Result | null) {
    if (!check || check !== current) return;
    send({ ...check, stage: view, outcome: result ? quality(result) : "failed" });
  }
  function interact(from: string, to: string, result: Result | null, provider?: string) {
    const check = current?.from === from && current.to === to ? current : begin(from, to);
    if (!check) return;
    if (result && provider) {
      send({ ...check, stage: "open", outcome: quality(result), provider: providerIdentity(provider) });
    } else if (result) {
      finish(check, result);
    }
    if (view === "quick") continuation = { check, expires: Date.now() + 30_000 };
  }
  function resume(from: string, to: string, result: Result | null) {
    const next = continuation;
    continuation = undefined;
    if (!current && next && next.expires > Date.now() && next.check.from === from && next.check.to === to) {
      current = next.check;
      finish(current, result);
    }
  }
  return { begin, finish, interact, resume };
}
