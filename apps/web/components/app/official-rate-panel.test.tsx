import { renderToStaticMarkup } from "react-dom/server";
import { it, expect } from "vitest";
import { BankRateRows } from "./bank-rate-panel";

it("identifies indicative sources, units and exchange direction separately from payout comparisons", () => {
  const common = { date: "2026-02-17", time: null, rate: 18, slug: "example", name: "Example",
    source: { url: "https://example.invalid/survey", label: "Survey" } };
  const gh = renderToStaticMarkup(<BankRateRows base="GHS" currency="GBP" selling={false} compact rates={[common]} />);
  expect(gh).toContain("Ghana interbank rates");
  expect(gh).toContain("buying rate in GHS per 1 GBP");
  const dr = renderToStaticMarkup(<BankRateRows base="DOP" currency="USD" selling rates={[
    common, { ...common, slug: "agents", name: "Remittance & FX agents", rate: 17 },
  ]} />);
  expect(dr).toContain("Dominican transfer rates");
  expect(dr).toContain("selling rates in DOP per 1 USD");
  expect(dr).toContain("Remittance &amp; FX agents");
  expect(dr).toContain("2026-02-17");
  expect(dr).toContain("https://example.invalid/survey");
  expect(gh + dr).not.toMatch(/Bank exchange rates|wire rates|best payout|data-winner/i);
  expect(renderToStaticMarkup(<BankRateRows base="DOP" currency="EUR" selling rates={[]} />)).toBe("");
});
