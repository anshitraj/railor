import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { RateHistoryChart, reverseHistory } from "./rate-history-chart";

describe("comparison history", () => {
  it("shows the buyer’s currency first and keeps missing observations as gaps", () => {
    const data = reverseHistory({
      from: "USDC", to: "GBP", start: "2026-01-01", end: "2026-01-02",
      source: "Example", sourceUrl: "https://example.com", note: "",
      points: [{ date: "2026-01-01", rate: 0.8 }, { date: "2026-01-02", rate: null }],
    });
    expect(data).toMatchObject({ from: "GBP", to: "USDC" });
    expect(data.points.map(point => point.rate)).toEqual([1.25, null]);
    const html = renderToStaticMarkup(<RateHistoryChart mode="stablecoin" from="USDC" to="GBP" amount={100} inverse />);
    expect(html).toContain("GBP to USDC rate history");
  });
});
