import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { layouts, sameWidget, widgetConfig, widgetEmbed, widgetPrompt, widgetSize, widgetSkill, widgetStartingConfig } from "../../lib/comparison-widget";
import { ComparisonWidget } from "./widget";

const id = "70d5c6bf-88e4-484e-abe3-1bd8efbc2300";
const origin = "https://example.org";
const base = widgetStartingConfig({ layout: "converter" });

describe("widget installation", () => {
  const brand = { name: "Sample", label: "See offers", link: "https://example.org/offer", accent: "#087562" } as const;

  it("uses the publisher's exact destination and keeps branding inside the hosted frame", () => {
    const branded = widgetConfig.parse({ ...base, brand });
    const html = renderToStaticMarkup(<ComparisonWidget config={branded}/>);
    expect(html).toContain('href="https://example.org/offer"');
    expect(html).toContain("See offers");
    expect(html).toContain("Sample");
    expect(html).not.toContain("Railor");
    expect(html).not.toContain("/prices?");
    expect(widgetEmbed(origin, branded, id)).not.toContain(brand.link);
    expect(sameWidget(branded, base)).toBe(false);
    expect(sameWidget(branded, { ...base, brand: { ...brand, link: "https://example.org/new" } })).toBe(false);
    expect(sameWidget(branded, { ...base, brand: { ...brand, name: " Sample " } })).toBe(true);
  });

  it("validates brand and logo inputs before publication", () => {
    for (const invalid of [{ name: "" }, { label: " " }, { link: "/prices" }, { link: "http://example.org" },
      { link: "https://user@example.org/" }, { logo: "https://example.org/image.png" }, { accent: "transparent" }]) {
      expect(widgetConfig.safeParse({ ...base, brand: { ...brand, ...invalid } }).success).toBe(false);
    }
  });

  it.each(layouts)("keeps the published %s URL and dimensions consistent in all three formats", layout => {
    const config = widgetStartingConfig({ layout });
    const frame = widgetEmbed(origin, config, id);
    const prompt = widgetPrompt(origin, config, id);
    const skill = widgetSkill(origin, config, id);
    const { width, height } = widgetSize(config);
    for (const doc of [frame, prompt, skill]) {
      expect(doc).toContain(origin + "/embed/compare/" + id);
      expect(doc).toContain(width + "px");
      expect(doc).toContain("no-referrer");
      expect(doc).toContain("lazy");
    }
    expect(frame).toContain('height="' + height + '"');
    expect(frame).toContain("width:100%");
    expect(prompt).toContain(height + "px");
    expect(skill).toContain(prompt);
    expect(widgetPrompt(origin, config)).not.toContain("/embed/compare/");
  });
  it("cannot emit a broken frame for an unpublished widget", () => {
    for (const invalid of ["", "draft", 'fake" onload="']) expect(() => widgetEmbed(origin, base, invalid)).toThrow();
  });
  it("keeps published payout layouts distinct and rejects generic FX types", () => {
    expect(base.layout).toBe("calculator");
    expect(sameWidget(base, { ...base, orientation: "horizontal" })).toBe(false);
    expect(sameWidget(base, { ...base, profile: "business" })).toBe(false);
    expect(widgetSize({ ...base, orientation: "horizontal" }).width).toBeGreaterThan(widgetSize(base).width);
    const ticker = widgetConfig.parse({ ...base, layout: "ticker", orientation: "horizontal" });
    expect(ticker.orientation).toBeUndefined();
    expect(widgetConfig.safeParse({ ...base, layout: "rates" }).success).toBe(false);
    const html = renderToStaticMarkup(<ComparisonWidget config={ticker}/>);
    expect(html).toContain("1,000 USD → EUR");
    expect(html).toContain("Estimated payouts after fees");
    expect(html).toContain("Checking provider prices");
    expect(html).toContain("Compare transfers");
    expect(html).toContain("/prices?");
    expect(html).not.toContain("Railor");
  });
});
