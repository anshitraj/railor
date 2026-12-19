import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";
import { previews } from "../../lib/public-tool-catalog";
import sitemap from "../../app/sitemap";
import { MobileTools, ToolsMenu } from "./tools-menu";

it("links directly to popular tools from the desktop panel", () => {
  const html = renderToStaticMarkup(<ToolsMenu onPick={() => {}} />);
  for (const path of ["/tools/currency-converter", "/tools/fx-widget", "/tools/compare", "/prices?mode=gateways"]) {
    expect(html).toContain('href="' + path + '"');
  }
  expect(html).toContain("Tool categories");
  expect(html).not.toContain('href="/tools"');
});

it("includes every preview and comparison in the mobile disclosure", () => {
  const html = renderToStaticMarkup(<MobileTools onPick={() => {}} />);
  expect(html).toContain('aria-expanded="false"');
  expect(html).toContain('aria-controls="mobile-tools"');
  for (const path of [...Object.keys(previews).map(s => "/tools/" + s), "/tools/currency-converter",
    "/tools/compare", "/tools/compare?type=gateways", "/tools/route-map", "/prices?mode=stablecoin"]) {
    expect(html).toContain('href="' + path + '"');
  }
  expect(html).not.toMatch(/href="\/(app\/|login|tools")/);
  const paths = sitemap().map(entry => new URL(entry.url).pathname);
  expect(paths).toContain("/tools/currency-converter");
  expect(paths).not.toContain("/tools");
});
