import { renderToStaticMarkup } from "react-dom/server";
import { it, expect } from "vitest";
import { RinggitRateRows } from "./bank-rate-panel";

it("labels dated rates and source links without ranking them as payouts", () => {
  const date = "2026-04-17";
  const markup = renderToStaticMarkup(<RinggitRateRows compact currency="SGD" points={[
    { date, time: "1200", buying: 3.4, selling: 3.8, middle: 3.6 },
    { date, time: "1130", buying: 3.3, selling: 3.7, middle: null },
  ]} />);
  expect(markup).toContain("MYR per 1 SGD");
  expect(markup).toContain("2026-04-17");
  expect(markup).toContain("Bank Negara Malaysia");
  expect(markup).toContain("11:30 shows the best counter rates");
  expect(markup).toContain("exchangerates_daily_1200");
  expect(markup).toContain("exchangerates_daily_1130");
  expect(markup).toContain("creativecommons.org/licenses/by/4.0/");
  expect(markup).not.toMatch(/recipient gets|payout|data-winner/i);
  expect(renderToStaticMarkup(<RinggitRateRows currency="AED" points={[]} />)).toBe("");
});
