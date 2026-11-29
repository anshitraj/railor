import { describe, expect, it } from "vitest";
import { CHECK_STATUSES, checkStatus, intentSummary, reviewStatus, span } from "./rule-checks";

describe("rule check wording", () => {
  it("names every check and review status in plain words", () => {
    expect(CHECK_STATUSES.map((status) => checkStatus(status).label)).toEqual(["Passed", "Needs approval", "Blocked", "No verified route", "Not enough info"]);
    expect(reviewStatus("revoked")).toEqual({ label: "Withdrawn", tone: "neutral" });
    expect(checkStatus("something_new")).toEqual({ label: "something new", tone: "neutral" });
  });
  it("summarises a payment request", () => {
    expect(intentSummary({ amount: 1000, sourceAsset: "USDC", destinationCurrency: "AED", destinationCountry: "AE" })).toEqual({ amount: "1,000 USDC", to: "AED" });
    expect(intentSummary({ amount: 250.5, sourceCurrency: "INR", destinationCountry: "SG" })).toEqual({ amount: "250.5 INR", to: "SG" });
    expect(intentSummary({})).toEqual({ amount: "—", to: "—" });
  });
  it("rounds a time gap down to one unit", () => {
    expect([span(-5), span(30_000), span(5 * 60_000), span(90 * 60_000), span(47 * 3_600_000), span(72 * 3_600_000)])
      .toEqual(["under a minute", "under a minute", "5 min", "1 hr", "47 hr", "3 days"]);
  });
});
