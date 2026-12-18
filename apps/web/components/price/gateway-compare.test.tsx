import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { GatewayCompare } from "./gateway-compare";

describe("Gateway comparison", () => {
  it("separates delivery from fees and omits routine review dates", () => {
    const html = renderToStaticMarkup(<GatewayCompare country="IN" />);
    const text = html.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");
    expect(text).toContain("Overview KYC Fees &amp; limits Delivery");
    expect(text).not.toMatch(/Rates checked|read on \d/i);
    expect(html).toContain('aria-label="Select Cashfree"');
    expect(html).toContain('role="tabpanel"');
  });
});
