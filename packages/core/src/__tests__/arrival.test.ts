import { describe, expect, it } from "vitest";
import { arrivalMinutes, quotedDuration } from "../public-pricing/arrival.js";

const now = new Date("2026-11-19T13:00:00Z");

describe("delivery durations", () => {
  it("uses the quote timestamp in the provider's zone and never rounds down", () => {
    const duration = (stamp: string) => quotedDuration(arrivalMinutes(stamp, now));
    expect(duration("2026-11-20T18:30:00+05:30")).toBe("1 day");
    expect(duration("2026-11-21T08:00:00-05:00")).toBe("2 days");
    expect(duration("2026-11-19T14:01:03.112Z")).toBe("1 hr 2 min");
    expect(duration("2026-11-22T14:00:01Z")).toBe("3 days 2 hrs");
  });

  it("leaves out unknown zones, bad dates, old quotes and implausible waits", () => {
    for (const stamp of [undefined, "", "by Monday", "2026-11-20", "2026-11-20T13:00:00",
      "2026-11-19T13:00Z", "2026-11-31T12:00:00Z", "2028-11-20T10:00Z"]) {
      expect(quotedDuration(arrivalMinutes(stamp, now))).toBeNull();
    }
    expect(quotedDuration(NaN)).toBeNull();
  });
});
