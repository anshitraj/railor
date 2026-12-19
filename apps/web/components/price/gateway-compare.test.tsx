import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { GatewayCompare } from "./gateway-compare";

import { GATEWAYS } from "../../lib/gateways";
import { GATEWAY_PAYMENT_METHODS } from "../../lib/gateway-payment-methods";

describe("Gateway comparison", () => {
  it("shows a single seller role by each name and keeps payment methods in the overview", () => {
    const html = renderToStaticMarkup(<GatewayCompare country="IN" />);
    const list = html.split("</ol>")[0]!.split("<ol")[1]!;
    const rows = list.split("</li>").slice(0, -1);
    const cashfree = rows.find(row => row.includes('aria-label="Select Cashfree"'))!;
    const paddle = rows.find(row => row.includes('aria-label="Select Paddle"'))!;
    expect(cashfree).toContain(">You handle tax<");
    expect(paddle).toContain(">MoR<");
    expect(paddle).toContain('aria-description="Merchant of record.');
    for (const row of rows) {
      expect(row.match(/>(?:MoR|You handle tax)</g)).toHaveLength(1);
    }
    expect(list).not.toMatch(/UPI|Net banking|Wallets/);
    expect(html).not.toMatch(/Card from abroad|Customer payment method|No tax burden/);
    const overview = html.split('aria-label="Supported payment methods"')[1]!.split("</section>")[0]!;
    expect(overview).toContain("What’s supported");
    expect(overview).toContain("Provider site");
    expect(overview).toContain("Cards");
  });

  it("has a provider source for every market entry, even without a published rate", () => {
    for (const gateway of GATEWAYS) {
      const support = GATEWAY_PAYMENT_METHODS[gateway.id]!;
      expect(support, gateway.id).toBeDefined();
      expect(support.methods.length).toBeGreaterThan(0);
      expect(new Set(support.methods).size).toBe(support.methods.length);
      expect(new URL(support.url).protocol).toBe("https:");
    }
    expect(GATEWAY_PAYMENT_METHODS.payu?.methods).toContain("UPI");
    expect(GATEWAY_PAYMENT_METHODS["paystack-ke"]?.methods).toContain("M-Pesa");
    expect(GATEWAY_PAYMENT_METHODS["paystack-ng"]?.methods).not.toContain("M-Pesa");
  });

  it("shows History in the provider tabs and omits routine review dates", () => {
    const html = renderToStaticMarkup(<GatewayCompare country="IN" />);
    const text = html.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");
    expect(text).toContain("Overview KYC Fees &amp; limits History");
    expect(text).not.toMatch(/Rates checked|read on \d/i);
    expect(html).toContain('aria-label="Select Cashfree"');
    expect(html).toContain('role="tabpanel"');
  });
});
