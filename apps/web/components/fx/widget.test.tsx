import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { PriceCheckResult, PriceRow } from "@railor/core";
import { widgetStartingConfig, type WidgetConfig } from "../../lib/comparison-widget";
import { ComparisonWidget, Payouts, PayoutTape, WidgetView } from "./widget";
import { Quotes } from "./quotes";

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
  it("converts currency when only a benchmark exists, without calling it a payout", () => {
    const reference = { source: "Daily reference from Test Bank", rate: 2, observedAt: new Date().toISOString() };
    const html = renderToStaticMarkup(<WidgetView config={{ ...config, layout: "calculator" }} onChange={() => {}}
      prices={{ params: "", rows: [], result: { rows: [], reference } as unknown as PriceCheckResult,
        error: "", refresh: () => {} }} />);
    expect(html).toContain("Conversion before fees");
    expect(html).toContain("2,000.00");
    expect(html).toContain(reference.source);
    expect(html).not.toMatch(/Rate after fees|Quoted payout|Highest|Only offer/);
  });
  it("keeps business bank references visible outside the ranked list on both public previews and FX Monitor", () => {
    const reference = { ...offer("Wise", 910), basis: "live_public", partial: true,
      profileAssessment: { status: "unconfirmed", priceApplicable: false } } as PriceRow;
    const prices = { references: [reference], rows: [], result: { rows: [reference] } as PriceCheckResult,
      params: "from=USD&to=EUR&profile=business", error: "", refresh: () => {} };
    const preview = (layout: "gaps" | "chart", businessPreview = true) => renderToStaticMarkup(
      <WidgetView config={{ ...config, profile: "business", layout }} prices={prices}
        onChange={() => {}} businessPreview={businessPreview}/>
    );
    const monitor = renderToStaticMarkup(<Quotes route={config} prices={prices}/>);
    for (const html of [monitor,preview("gaps"),preview("chart")]) {
      for (const text of ["Public reference", "Bank transfer", "Wise", "910.00 EUR", "Fee $3.00 included",
        "Collected 2 Jan, 10:00 UTC", "Business eligibility is unconfirmed", "provider=wise"]) expect(html).toContain(text);
      expect(html).not.toMatch(/No current payout|No complete regular price|Gap to highest|Only offer|data-behind|data-best/);
    }
    expect(monitor).toContain('href="/app/prices?');
    expect(preview("chart")).toContain('aria-label="USD to EUR rate history"');
    expect(preview("gaps",false)).not.toContain("910.00 EUR");
  });

  it("displays a rate without claiming a net payout or included fees for an indicative wire", () => {
    const row = { ...offer("Airwallex", 987), basis: "live_public", rate: .987, feeAmount: null,
      feeBreakdown: "SWIFT charges extra", partial: true, costComplete: false, delivery: "1–2 business days" } as PriceRow;
    const prices = { references: [row], rows: [], result: { rows: [row] } as PriceCheckResult,
      params: "from=USD&to=EUR&profile=business", error: "", refresh: () => {} };
    const html = renderToStaticMarkup(<Quotes route={config} prices={prices}/>);
    expect(html).toContain("Indicative business rates");
    expect(html).toContain("SWIFT charges extra");
    expect(html).toContain("1–2 business days");
    expect(html).not.toMatch(/987\.00 EUR|included|Bank transfer|No current payout/);
  });

  it("shows basis points above and below the median by default, with a neutral tie", () => {
    const rows = [1003, 1002, 1000, 999, 998].map((n, i) => offer("Test" + i, n));
    const html = renderToStaticMarkup(<PayoutTape to="EUR" rows={rows}/>);
    expect(html).toContain("▲ +30 bps");
    expect(html).toContain("▲ +20 bps");
    expect(html).toContain("0 bps at the median");
    expect(html).toContain("▼ −10 bps");
    expect(html).toContain("10 bps below the median");
    expect(renderToStaticMarkup(<PayoutTape to="EUR" rows={rows.slice(0, 1)}/>)).not.toContain("data-sign=");
  });
  it("compares ticker payouts with the displayed median and omits percentages for one offer", () => {
    const tape = (...values: number[]) => renderToStaticMarkup(<PayoutTape unit="%" to="EUR" rows={values.map((n,i) => offer("Test" + i, n))}/>);
    expect(tape(90, 110)).toContain("▲ +10.00%");
    expect(tape(90, 110)).toContain("▼ −10.00%");
    expect(tape(200, 100, 95)).toContain("▲ +100.00%");
    expect(tape(95, 95)).not.toMatch(/▲|▼/);
    expect(tape(101)).not.toContain("data-sign=");
  });
  it("limits the bill field to the carousel and the unit selector to comparable ticker offers", () => {
    const render = (layout: WidgetConfig["layout"], rows = [offer("East", 905), offer("West", 900)]) =>
      renderToStaticMarkup(<WidgetView config={{ ...config, layout }} onChange={() => {}}
        prices={{ params: "from=USD&to=EUR", rows, result: { rows } as PriceCheckResult, error: "", refresh: () => {} }}/>);

    const carousel = render("ticker");
    expect(carousel).toContain('aria-label="Amount due in EUR"');
    expect(carousel).toContain('placeholder="Optional"');
    expect(carousel).not.toContain("data-covered=");
    expect(carousel).not.toContain("Payout difference unit");
    const ticker = render("tape");
    expect(ticker).toContain("Payout difference unit");
    expect(ticker).toContain("vs median");
    expect(ticker).not.toContain("Amount due");
    expect(render("tape", [offer("East", 905)])).not.toMatch(/vs median|Payout difference unit/);
    expect(render("calculator")).not.toMatch(/Amount due|Payout difference unit/);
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
    for (const text of ["You send", "Recipient payout", "Swap currencies", "Checking provider prices", "10K"]) {
      expect(html).toContain(text);
    }
  });
  it("labels provider quotes, assumptions, exact source time and account eligibility separately", () => {
    const row = { ...offer("Example", 900), providerSlug: "wise", basis: "live_public", rate: 0.91,
      partial: false, costComplete: true, profileAssessment: { status: "unconfirmed", priceApplicable: true } } as PriceRow;
    const render = (rows: PriceRow[]) => renderToStaticMarkup(
      <WidgetView config={{ ...config, layout: "calculator" }} onChange={() => {}}
        prices={{ params: "", rows, result: { rows: [row] } as PriceCheckResult, error: "", refresh: () => {} }}/>
    );
    const html = render([row]);
    for (const text of ["US → DE", "Public quote", "Quoted payout", "Fee $3.00", "Provider rate 0.91",
      "Collected 2 Jan, 10:00 UTC", "Account eligibility is unconfirmed"]) expect(html).toContain(text);
    expect(html).not.toContain("Estimates only");
    expect(render([])).toContain("Earlier prices have expired.");
  });
});
