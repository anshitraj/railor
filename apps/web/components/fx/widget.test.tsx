import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { PriceRow } from "@railor/core";
import { widgetStartingConfig, type WidgetConfig } from "../../lib/comparison-widget";
import { ComparisonWidget, Payouts, PayoutTape } from "./widget";

const config: WidgetConfig = {
  from: "USD", to: "EUR", amount: 1000, profile: "personal", theme: "light", layout: "compare",
};
function offer(name: string, payout: number) {
  return {
    providerName: name, providerSlug: name.toLowerCase(), recipientAmount: payout,
    basis: "published", observedAt: "2026-01-02T10:00:00Z", feeAmount: 3, feeCurrency: "USD",
  } as PriceRow;
}
function compare(...rows: PriceRow[]) {
  return renderToStaticMarkup(<Payouts config={config} rows={rows}/>);
}

describe("comparison widget", () => {
  it("compares ticker payouts with the displayed median and omits percentages for one offer", () => {
    const tape = (...values: number[]) => renderToStaticMarkup(<PayoutTape to="EUR" rows={values.map((n,i) => offer("Test" + i, n))}/>);
    expect(tape(90, 110)).toContain("▲ +10.00%");
    expect(tape(90, 110)).toContain("▼ −10.00%");
    expect(tape(200, 100, 95)).toContain("▲ +100.00%");
    expect(tape(95, 95)).not.toMatch(/▲|▼/);
    expect(tape(101)).not.toContain("data-sign=");
  });
  it("orders payout gaps by the rounded amount shown and preserves ties", () => {
    const html = renderToStaticMarkup(<Payouts config={{ ...config, layout:"gaps" }}
      rows={[offer("East", 900), offer("West", 901.005), offer("North", 901.01)]}/>);
    expect(html.indexOf("West")).toBeLessThan(html.indexOf("East"));
    expect(html).toContain("−1.01");
    expect(html.match(/Highest/g)).toHaveLength(2);
  });
  it("compares net payout with mid-market once and avoids an invented cost without a benchmark", () => {
    const render = (mid?: number) => renderToStaticMarkup(<Payouts config={{ ...config, layout:"cost" }}
      rows={[offer("East", 900)]} mid={mid}/>);
    expect(render(0.91)).toContain("10.00 EUR · 1.10%");
    expect(render()).toContain("Unavailable");
  });
  it("multiplies rounded payouts and explains the fixed rate assumption", () => {
    const html = renderToStaticMarkup(<Payouts config={{ ...config, layout:"recurring" }} rows={[offer("East", 900.005)]}/>);
    expect(html).toContain("10,800.12 EUR");
    expect(html).toContain("Actual payouts may vary");
  });
  it("opens a calculator draft for a transfer link and retains the list default elsewhere", () => {
    expect(widgetStartingConfig({ layout: "calculator", from: "GBP", to: "EUR", amount: "1234.5", profile: "business" }))
      .toEqual({ layout: "calculator", from: "GBP", to: "EUR", amount: 1234.5, profile: "business", theme: "light" });
    expect(widgetStartingConfig({}).layout).toBe("list");
    expect(widgetStartingConfig({ layout: "calculator", from: "USD", to: "USD", amount: "-1" }))
      .toMatchObject({ layout: "calculator", from: "USD", to: "EUR", amount: 1000 });
  });

  it("uses the two displayed amounts even when the second provider pays more", () => {
    expect(compare(offer("East", 900), offer("West", 901.005))).toContain("1.01 EUR more</b> with West");
  });
  it("avoids claiming savings when amounts tie or there is only one quote", () => {
    expect(compare(offer("East", 900), offer("West", 900.001))).toContain("same estimated payout");
    expect(compare(offer("East", 900))).toContain("Only one comparable offer");
  });
  it("shows calculator controls and waits for a quote before displaying a payout", () => {
    const html = renderToStaticMarkup(<ComparisonWidget config={{ ...config, layout: "calculator" }}/>);
    for (const text of ["You send", "They receive", "Swap currencies", "Checking provider prices", "10K"]) {
      expect(html).toContain(text);
    }
  });
});
