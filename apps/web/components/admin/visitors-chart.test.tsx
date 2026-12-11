import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { VisitorsChart, roundUp } from "./visitors-chart";

describe("visitors chart", () => {
  it("ends the axis on a round number", () => {
    expect([0, 3, 44, 1981].map(roundUp)).toEqual([1, 5, 50, 2000]);
  });

  it("draws a bar for each day with visitors, oldest first, and names the busiest", () => {
    const days = [
      { day: "2026-12-11", visitors: 1981, views: 3325, signups: 25 },
      { day: "2026-12-10", visitors: 0, views: 0, signups: 0 },
      { day: "2026-12-09", visitors: 26, views: 62, signups: 0 },
    ];
    const html = renderToStaticMarkup(<VisitorsChart days={days} />);
    expect(html.match(/data-bar/g)).toHaveLength(2);
    expect(html.indexOf("9 Dec")).toBeLessThan(html.indexOf("11 Dec"));
    expect(html).toContain("2,000");
    expect(html).toContain("1,981");
  });
});
