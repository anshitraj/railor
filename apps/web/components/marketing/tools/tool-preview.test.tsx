import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { PriceCheckResult, PriceRow } from "@railor/core";
import { widgetStartingConfig } from "../../../lib/comparison-widget";
import { previews, type PreviewSlug } from "../../../lib/public-tool-catalog";
import { ToolPreview } from "./tool-preview";

const initial = widgetStartingConfig({ layout: "chart", from: "EUR", to: "GBP", amount: "500" });
function render(slug: PreviewSlug, signedIn = false) {
  return renderToStaticMarkup(<ToolPreview slug={slug} signedIn={signedIn} initial={initial}>{null}</ToolPreview>);
}

describe("public tool previews", () => {
  it.each(["fx-monitor", "pricing-intelligence"] as const)("renders a matching current public reference in the initial %s HTML", slug => {
    const observedAt = "2026-05-01T10:30:00Z";
    const row = {
      providerSlug: "wise", providerName: "Example bank", basis: "live_public", requestedProfile: "business",
      costComplete: true, partial: true, feeAmount: 5, feeCurrency: "EUR", rate: .8, recipientAmount: 396, observedAt,
      profileAssessment: { status: "unconfirmed", priceApplicable: false },
      source: { label: "Example calculator", url: "https://example.test/pricing" },
      observedMethods: { payIn: "BANK_TRANSFER", payOut: "BANK_TRANSFER" },
      optionScope: { amount: 500, from: "EUR", to: "GBP", profile: "business" },
    } as PriceRow;
    const data: PriceCheckResult = {
      input: { amount: 500, sourceCurrency: "EUR", destinationCurrency: "GBP", destinationCountry: "GB",
        context: { country: "DE", profile: "business", direction: "send", purpose: "services" }, includeMarket: true },
      reference: null, generatedAt: observedAt, unavailable: [], rows: [row],
    };
    const renderQuote = (answer = data, now = Date.parse(observedAt)) => renderToStaticMarkup(
      <ToolPreview slug={slug} signedIn={false} initial={initial} initialPublicQuote={{ data: answer, now }}>{null}</ToolPreview>);
    expect(renderQuote()).toContain("396.00 GBP");
    expect(renderQuote()).not.toContain("Checking provider prices");
    expect(renderQuote({ ...data, input: { ...data.input, amount: 550 } })).not.toContain("396.00 GBP");
    expect(renderQuote(data, Date.parse(observedAt) + 7_200_000)).not.toContain("396.00 GBP");
    expect(renderQuote({ ...data, rows: [{ ...row, basis: "exact", partial: false, profileAssessment: undefined }] }))
      .not.toContain("396.00 GBP");
  });

  it.each(Object.keys(previews) as PreviewSlug[])("offers a sign-in handoff from %s without workspace actions", slug => {
    const html = render(slug);
    expect(html).toContain("<h1>" + previews[slug].name + "</h1>");
    expect(html).toContain("/login?intent=start&amp;next=%2Fapp%2F");
    expect(html).not.toMatch(/type="file"|Unpublish|Workspace home|Generate code/);
  });

  it("renders the actual chart controls and keeps member drafts in the builder", () => {
    const html = render("fx-widget", true);
    expect(html).toContain('aria-label="EUR to GBP rate history"');
    expect(html).toContain('aria-label="Last 365 days"');
    expect(html).toContain('href="/app/developers/widget?layout=chart&amp;from=EUR&amp;to=GBP&amp;amount=500');
    expect(html).not.toContain("/login");
  });
});
