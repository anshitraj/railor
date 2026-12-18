import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { PriceRow } from "@railor/core";
import type { WidgetConfig } from "../../lib/comparison-widget";
import { ComparisonWidget, Payouts } from "./widget";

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
