import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { widgetStartingConfig } from "../../../lib/comparison-widget";
import { previews, type PreviewSlug } from "../../../lib/public-tool-catalog";
import { ToolPreview } from "./tool-preview";

const initial = widgetStartingConfig({ layout: "chart", from: "EUR", to: "GBP", amount: "500" });
function render(slug: PreviewSlug, signedIn = false) {
  return renderToStaticMarkup(<ToolPreview slug={slug} signedIn={signedIn} initial={initial}>{null}</ToolPreview>);
}

describe("public tool previews", () => {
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
