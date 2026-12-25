import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";
import { ColombiaRateRows } from "./colombia-rate-panel";
import { trmSource } from "../../lib/colombia";

it("keeps COP per dollar, date ranges, attribution and license visible without a provider claim", () => {
  const report = { updated: "2026-02-16", expiresAt: Date.parse("2026-02-19T05:00Z"),
    intervals: [{ from: "2026-02-17", through: "2026-02-18", rate: "888.01" }] };
  const html = renderToStaticMarkup(<ColombiaRateRows report={report} compact />);
  for (const label of ["COP / USD", "888.01", "2026-02-16", "2026-02-17", "2026-02-18", trmSource.publisher,
    trmSource.label, trmSource.url, trmSource.license, trmSource.licenseUrl, trmSource.definition]) {
    expect(html).toContain(label);
  }
  expect(html).not.toMatch(/winner|best price|payout|live quote|fee included/i);
  expect(renderToStaticMarkup(<ColombiaRateRows report={null} />)).toBe("");
});
