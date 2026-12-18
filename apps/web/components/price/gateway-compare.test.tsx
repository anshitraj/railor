import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { GatewayCompare } from "./gateway-compare";

describe("Gateway comparison", () => {
  it("shows History in the provider tabs and omits routine review dates", () => {
    const html = renderToStaticMarkup(<GatewayCompare country="IN" />);
    const text = html.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");
    expect(text).toContain("Overview KYC Fees &amp; limits History");
    expect(text).not.toMatch(/Rates checked|read on \d/i);
    expect(html).toContain('aria-label="Select Cashfree"');
    expect(html).toContain('role="tabpanel"');
  });
});
