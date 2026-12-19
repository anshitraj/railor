import { describe, expect, it } from "vitest";
import type { PriceRow } from "@railor/core";
import { deliverySummary, deliveryWindow, providerDelivery } from "./delivery-window";

describe("delivery windows", () => {
  it.each([
    ["Same day to 1–3 business days", "Up to 3 business days", 4320],
    ["Minutes (Express) to 3–5 working days", "Up to 5 working days", 7200],
    ["Within 24h after partner-bank receipt", "Up to 24 hrs", 1440],
    ["1–2 business days to settle", "Up to 2 business days", 2880],
    ["10–15 minutes (same bank) to 24h", "Up to 24 hrs", 1440],
    ["Instant", "Instant", 0],
    ["Today", "Same day", 1440],
    ["Seconds to minutes", "Minutes", Infinity],
  ] as const)("shows and sorts %s by its upper end", (input, label, minutes) => {
    expect(deliveryWindow(input)).toEqual({ label, minutes });
  });

  it.each(["by Monday", "By Friday at 4pm", "about an hour", "about 3 hours", "estimated 2 days", "~4 hrs", "Usually 2 hours", "3+ days", "Average 2 hours", "at least 1 day"])(
    "does not infer an upper bound from %s", label => expect(deliveryWindow(label)).toBeNull(),
  );

  it("keeps settlement conditions on the expanded provider quote", () => {
    expect(deliverySummary("Within 24h after partner-bank receipt")).toBe("Within 24h after partner-bank receipt");
    expect(deliverySummary("by Monday")).toBe("Check timing");
  });

  it("prefers provider windows to calendar estimates and preserves open-ended warnings", () => {
    const fallback = "Seconds to 2 working days";
    const resolve = (delivery: string) => providerDelivery({ delivery } as PriceRow, fallback);
    expect(resolve("by Monday")).toBe(fallback);
    expect(resolve("in 30 minutes")).toBe(fallback);
    expect(resolve("2–3 hours")).toBe("2–3 hours");
    expect(resolve("3+ days")).toBeNull();
    expect(providerDelivery({ delivery: "by Tuesday" } as PriceRow)).toBeNull();
  });
});
