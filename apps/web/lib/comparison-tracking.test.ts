import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { PriceRow } from "@railor/core";
import { createComparisonTracker } from "./comparison-tracking";

const row = (providerSlug: string) => ({ providerSlug, basis: "published", feeAmount: 0, recipientAmount: 42 } as PriceRow);
const result = { rows: [row("wise"), row("wise"), { ...row("other"), partial: true }] };
const send = vi.fn(async (_url: string, _init: RequestInit) => new Response());
beforeEach(() => {
  vi.stubGlobal("navigator", {});
  vi.stubGlobal("window", { crypto });
  vi.stubGlobal("fetch", send);
});
afterEach(() => {
  vi.unstubAllGlobals();
  send.mockClear();
});
const events = () => send.mock.calls.map(([, init]) => JSON.parse(String(init.body)).comparison);

describe("calculator intent", () => {
  it("ignores passive results and joins a full page to a deliberate homepage comparison", () => {
    const quick = createComparisonTracker("quick");
    const full = createComparisonTracker("full");
    full.resume("USD", "INR", result);
    quick.finish(undefined, result);
    expect(send).not.toHaveBeenCalled();
    const check = quick.begin("USD", "INR");
    quick.finish(check, result);
    quick.interact("USD", "INR", result);
    full.resume("USD", "INR", { rows: [row("one"), row("two")] });
    full.interact("USD", "INR", result, "market:wise");
    expect(new Set(events().map(e => e.id)).size).toBe(1);
    expect(events()[1]).toMatchObject({ stage: "quick", outcome: "one" });
    expect(events().at(-2)).toMatchObject({ stage: "full", outcome: "multiple" });
    expect(events().at(-1)).toMatchObject({ stage: "open", provider: "wise" });
    expect(JSON.stringify(events())).not.toContain("recipientAmount");
  });
  it("ignores superseded results and distinguishes errors from empty prices", () => {
    const tracker = createComparisonTracker("full");
    const old = tracker.begin("USD", "INR");
    const next = tracker.begin("EUR", "GBP");
    tracker.finish(old, result);
    tracker.finish(next, null);
    tracker.finish(tracker.begin("USD", "INR"), { rows: [] });
    expect(events().map(e => e.outcome)).toEqual(["pending", "pending", "failed", "pending", "none"]);
  });
  it("keeps opted-out comparison data in the browser", () => {
    for (const nav of [{ webdriver: true }, { doNotTrack: "1" }, { globalPrivacyControl: true }]) {
      vi.stubGlobal("navigator", nav);
      const tracker = createComparisonTracker("full");
      tracker.finish(tracker.begin("USD", "INR"), result);
      tracker.interact("USD", "INR", result, "wise");
    }
    expect(send).not.toHaveBeenCalled();
  });
});
