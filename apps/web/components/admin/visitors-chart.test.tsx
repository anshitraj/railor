import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { VisitorsChart, pointsFor, ticksFor } from "./visitors-chart";

const days = [
  { day: "2026-12-11", visitors: 1981, views: 3325, signups: 25 },
  { day: "2026-12-10", visitors: 0, views: 0, signups: 0 },
  { day: "2026-12-09", visitors: 26, views: 62, signups: 0 },
];
// 168 hours ending at 5 pm on 11 Dec, with one busy hour and a quieter current one.
const hours = Array.from({ length: 168 }, (_, i) => ({
  hour: new Date(Date.UTC(2026, 11, 4, 18) + i * 3_600_000).toISOString().slice(0, 13),
  visitors: i === 167 ? 12 : i === 160 ? 204 : 0,
  views: i === 167 ? 15 : i === 160 ? 300 : 0,
}));

describe("visitors chart", () => {
  it("ends the value scale on a round number above the peak", () => {
    expect(ticksFor(0)).toEqual([0, 1, 2]);
    expect(ticksFor(11)).toEqual([0, 5, 10, 15]);
    expect(ticksFor(2078)).toEqual([0, 500, 1000, 1500, 2000, 2500]);
  });

  it("reads hour by hour or day by day, oldest first", () => {
    expect(pointsFor("24H", days, hours)).toHaveLength(24);
    const week = pointsFor("7D", days, hours);
    expect(week).toHaveLength(168);
    expect(week.at(-1)).toMatchObject({ label: "11 Dec, 5 pm", visitors: 12 });
    expect(week.filter((p) => p.tick).map((p) => p.tick)).toEqual(["5 Dec", "6 Dec", "7 Dec", "8 Dec", "9 Dec", "10 Dec", "11 Dec"]);
    expect(pointsFor("30D", days, hours).map((p) => p.label)).toEqual(["9 Dec", "10 Dec", "11 Dec"]);
  });

  it("opens on the last 24 hours and shows the newest value", () => {
    const html = renderToStaticMarkup(<VisitorsChart days={days} hours={hours} />);
    expect(html).toContain("11 Dec, 5 pm · so far · 15 pages");
    expect(html).toContain("visitors that hour");
    expect(html).toContain(">250<");
    expect(html).toContain("stroke-dasharray");
  });

  it("can show the month by day", () => {
    const html = renderToStaticMarkup(<VisitorsChart days={days} hours={hours} initialRange="30D" />);
    expect(html).toContain("1,981");
    expect(html).toContain("visitors that day");
  });
});
