import { describe, expect, it } from "vitest";
import type { PriceRow } from "@railor/core";
import { deliveryDuration, deliverySummary, deliveryWindow, estimatedArrival, providerDelivery } from "./delivery-window";

describe("delivery windows", () => {
  it("does not backfill a delivery country mismatch or standalone fee with a generic duration", () => {
    const row = { providerSlug: "ofx", basis: "live_public", delivery: null } as PriceRow;
    expect(providerDelivery(row, "3 business days")).toBeNull();
    expect(providerDelivery({ ...row, providerSlug: "example", basis: "published", publishedFeeOnly: true }, "1 day")).toBeNull();
    const tariff = { ...row, providerSlug: "example", basis: "published", publishedFeeOnly: true } as const;
    expect(providerDelivery({ ...tariff, delivery: "3-7 business days" }, "1 day")).toBe("3–7 business days");
    expect(providerDelivery({ ...tariff, delivery: "by Monday" }, "1 day")).toBeNull();
    expect(providerDelivery({ ...row, delivery: "2 working days" }, "3 business days")).toBe("2 working days");
  });
  it.each([
    ["1–3 business days", "1–3 business days"],
    ["1 to 2 working days", "1–2 working days"],
    ["T+1", "1 business day"],
    ["Minutes (Express) to 3–5 days", "Up to 5 days"],
    ["Minutes to 1 business day", "Up to 1 business day"],
    ["Within 20 minutes", "Up to 20 min"],
    ["Seconds to minutes", "Minutes"],
    ["Immediate to 2 days", "Up to 2 days"],
    ["Instant to 24h", "Up to 24 hrs"],
    ["Within 24h after partner receipt", "Up to 24 hrs"],
    ["in 24h", "24 hrs"],
    ["1 day 2 hrs", "1 day 2 hrs"],
    ["2 hrs 11 min", "2 hrs 11 min"],
    ["Instant", "Instant"],
    ["by Monday", null],
    ["≈ 2 days", null],
  ])("displays the provider duration for %s without inventing a midpoint", (input, expected) => {
    expect(deliveryDuration(input)).toBe(expected);
  });

  it("sorts a whole duration including days, hours and minutes", () => {
    expect(deliveryWindow("1 day 2 hrs")?.minutes).toBe(1560);
    expect(deliveryWindow("2 hrs 11 min")?.minutes).toBe(131);
  });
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
    expect(deliverySummary("Within 24h after partner-bank receipt")).toBe("Within 24 hours after partner-bank receipt");
    expect(deliverySummary("by Monday")).toBe("Check timing");
  });

  it("keeps the range and estimates the last day from the local start", () => {
    const friday = new Date(2026, 11, 18, 10);
    expect(deliverySummary("24-48h")).toBe("Within 24–48 hours");
    expect(estimatedArrival("24-48h", friday)).toBe("20 Dec");
    expect(estimatedArrival("1–2 business days to settle", friday)).toBe("22 Dec");
    expect(estimatedArrival("Within 24h after partner-bank receipt", friday, "Settles on business days")).toBe("21 Dec");
    expect(estimatedArrival("Same day", friday)).toBe("18 Dec");
    expect(estimatedArrival("2 hours", new Date(2026, 11, 31, 23))).toBe("1 Jan 2027");
    expect(estimatedArrival("Minutes", friday)).toBeNull();
    expect(estimatedArrival("3+ days", friday)).toBeNull();
    expect(estimatedArrival(null, friday)).toBeNull();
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
