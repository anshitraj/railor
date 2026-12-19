import { describe, expect, it } from "vitest";
import { publicToolHref, toolHref, workspaceForTool } from "./public-tools";
import { previews } from "./public-tool-catalog";
import { signInDestination } from "./security";
import { widgetDraftQuery, widgetStartingConfig } from "./comparison-widget";
import { initialGatewayPair } from "./gateway-matchup";
import { absoluteUrl } from "./seo";
import sitemap from "../app/sitemap";

describe("public destinations", () => {
  it("gives each preview a discoverable URL and preserves the member shortcut", () => {
    const urls = sitemap().map(entry => entry.url);
    for (const [slug, tool] of Object.entries(previews)) {
      const path = "/tools/" + slug;
      expect(toolHref(tool.workspace, false)).toBe(path);
      expect(toolHref(tool.workspace, true)).toBe(tool.workspace);
      expect(workspaceForTool(path)?.split("?")[0]).toBe(tool.workspace);
      expect(urls).toContain(absoluteUrl(path));
    }
  });

  it.each(["/app/settings", "/app/approvals", "/app/payments", "/app/payments/new", "/app/wallet",
    "/app/developers", "/app/directory/example", "/app/admin", "/app/compare/private", "/app/sunday"])(
    "keeps %s private", path => expect(publicToolHref(path)).toBeNull());

  it("does not treat saved items or invoice links as public tools", () => {
    expect(publicToolHref("/app/freelancer", "?invoice=sample")).toBeNull();
    expect(publicToolHref("/app/saved", "?id=sample")).toBeNull();
    expect(publicToolHref("/app/saved", "?_rsc=internal")).toBe("/tools/rate-alerts");
    expect(workspaceForTool("/tools/fx-widget", "?brand=ignored&next=ignored")).toBe("/app/developers/widget?layout=chart");
  });

  it("preserves public quote, widget and matchup settings", () => {
    expect(toolHref("/app/prices?from=EUR&to=GBP&amount=200&provider=sample", false))
      .toBe("/prices?from=EUR&to=GBP&amount=200&provider=sample");
    expect(toolHref("/app/compare?type=gateways&a=stripe&b=razorpay", false))
      .toBe("/tools/compare?type=gateways&a=stripe&b=razorpay");
    expect(initialGatewayPair({ a: "stripe", b: "stripe" })[1]).not.toBe("stripe");
    expect(publicToolHref("/app/developers/widget", "?layout=chart&_rsc=internal")).toBe("/tools/fx-widget?layout=chart");
  });

  it("keeps a linked chart pair even when no amount was supplied", () => {
    expect(widgetStartingConfig({ layout: "chart", from: "GBP", to: "EUR" }))
      .toMatchObject({ layout: "chart", from: "GBP", to: "EUR", amount: 1000 });
  });

  it("round-trips only the widget draft through sign-in and onboarding", () => {
    const config = widgetStartingConfig({ layout: "calculator", orientation: "horizontal", profile: "business",
      theme: "dark", from: "GBP", to: "EUR", amount: "1234.5" });
    const query = widgetDraftQuery({ ...config, brand: { name: "Test", label: "Compare", link: "https://example.test", accent: "#2357C6" } });
    const path = "/app/developers/widget?" + query;
    expect(query).not.toContain("example");
    expect(signInDestination(path, true)).toBe(path);
    expect(signInDestination(path, false)).toBe("/welcome?next=" + encodeURIComponent(path));
    expect(widgetStartingConfig(Object.fromEntries(new URLSearchParams(query)))).toEqual(config);
    expect(config).toMatchObject({ theme: "dark", orientation: "horizontal", amount: 1234.5 });
  });
});
