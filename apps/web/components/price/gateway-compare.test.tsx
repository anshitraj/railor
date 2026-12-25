import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { GatewayCompare } from "./gateway-compare";

import { GATEWAY_MARKETS, GATEWAYS, type Gateway } from "../../lib/gateways";
import { extractTransferLimits } from "../../lib/format-provider-facts";
import { chargebackPolicy, GATEWAY_PAYMENT_METHODS } from "../../lib/gateway-payment-methods";

describe("Gateway comparison", () => {
  it("shows a single seller role by each name and keeps payment methods in the overview", () => {
    const html = renderToStaticMarkup(<GatewayCompare country="IN" />);
    const list = html.split("</ol>")[0]!.split("<ol")[1]!;
    const rows = list.split("</li>").slice(0, -1);
    const cashfree = rows.find(row => row.includes('aria-label="Select Cashfree"'))!;
    const paddle = rows.find(row => row.includes('aria-label="Select Paddle"'))!;
    expect(cashfree).toContain(">You handle tax<");
    expect(paddle).toContain(">MoR · Handles tax<");
    expect(rows.find(row => row.includes('aria-label="Select Dodo Payments"'))).toContain(">MoR · Handles tax<");
    expect(paddle).toContain('aria-description="Merchant of record.');
    for (const row of rows) {
      expect(row.match(/>(?:MoR · Handles tax|You handle tax)</g)).toHaveLength(1);
    }
    expect(list).not.toMatch(/UPI|Net banking|Wallets/);
    expect(html).not.toMatch(/Card from abroad|Customer payment method|No tax burden/);
    const overview = html.split('aria-label="Supported payment methods"')[1]!.split("</section>")[0]!;
    expect(overview).toContain("What’s supported");
    expect(overview).toContain("Provider site");
    expect(overview).toContain("Cards");
    expect(overview).toContain("Recurring payments");
    expect(overview).toContain("upi-mark.svg");
    expect(html).not.toContain("How you get paid");
    expect(html).toContain("Sales tax");
    for (const heading of ["Benefits", "Risks"]) {
      const card = html.split(`<h3>${heading}</h3>`)[1]!.split("</section>")[0]!;
      expect(card.match(/<li>/g)).toHaveLength(2);
    }
    expect(html.match(/Go to /g)).toHaveLength(1);
    expect(html).not.toContain("Check final rate");
  });

  it("explains foreign card limits in place of empty quotes for Indian merchants", () => {
    const html = renderToStaticMarkup(<GatewayCompare country="IN" />);
    const rows = html.split("</ol>")[0]!.split("<ol")[1]!.split("</li>");
    const named = (name: string) => rows.find(row => row.includes(`aria-label="Select ${name}"`));
    expect(named("PayGlocal")).toContain("Within 24 hrs");
    expect(named("Dodo Payments")).toContain('title="Twice a month by default"> · Twice monthly');
    expect(named("Creem")).toContain('title="Paid out on the 1st and 15th"> · 1st and 15th');
    expect(named("Paddle")).toContain('title="Paid out monthly, 1st–15th, $100 min"> · Monthly');
    expect(named("Polar")).toContain('title="Paid out via Stripe Express"> · Via Stripe Express');
    expect(named("PhonePe")).toContain("3–4% + GST");
    expect(named("Instamojo")).toContain("INR only");
    expect(named("Easebuzz")).toContain("Custom fee");
    for (const name of ["PhonePe", "Instamojo", "Easebuzz"]) expect(named(name)).not.toMatch(/Quote only|No published fee/);
  });

  it("distinguishes automatic billing, one-time checkout and unverified support", () => {
    expect(GATEWAY_PAYMENT_METHODS.cashfree?.recurring?.supported).toBe(true);
    expect(GATEWAY_PAYMENT_METHODS.instamojo?.recurring?.supported).toBe(false);
    expect(GATEWAY_PAYMENT_METHODS.paystrax?.recurring).toBeUndefined();
    expect(GATEWAY_PAYMENT_METHODS.dodo?.refund?.detail).toBe("$1 per refund");
    expect(chargebackPolicy("dodo-in", "INR")?.detail).toBe("$30 per dispute");
    expect(chargebackPolicy("cashfree", "USD")).toBeUndefined();
    expect(chargebackPolicy("paddle", "CAD")?.detail).toContain("40 CAD");
    expect(chargebackPolicy("paypal-in", "GBP")?.detail).toContain("6 GBP");
    expect(chargebackPolicy("paypal-in", "AED")?.detail).not.toContain("USD");
    expect(chargebackPolicy("stripe-in", "USD")?.detail).toContain("₹1,000");
    expect(chargebackPolicy("stripe-gb", "USD")?.detail).toContain("£20");
  });

  it("has a provider source for every market entry, even without a published rate", () => {
    for (const gateway of GATEWAYS) {
      const support = GATEWAY_PAYMENT_METHODS[gateway.id]!;
      expect(support, gateway.id).toBeDefined();
      expect(support.methods.length).toBeGreaterThan(0);
      expect(new Set(support.methods).size).toBe(support.methods.length);
      expect(new URL(support.url).protocol).toBe("https:");
      for (const policy of [support.recurring, support.refund, chargebackPolicy(gateway.id, "USD")]) {
        if (policy) expect(new URL(policy.url).protocol).toBe("https:");
      }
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

  it("preserves published minimums and maximums and explains bank-specific limits", () => {
    for (const gateway of GATEWAYS) {
      const own = GATEWAY_MARKETS[gateway.market].currency;
      expect(gateway.limits?.length, `${gateway.id} limits`).toBeGreaterThan(0);
      const summary = extractTransferLimits(gateway.limits!, { from: own, to: own, amount: 1000 });
      if (gateway.id === "payglocal") {
        expect(summary.min).toBeNull();
        expect(summary.max).toBeNull();
        expect(summary.bullets.join(" ")).toContain("acquiring banks can set transaction limits");
        expect(gateway.sources).toContain("https://payglocal.in/pg-go-tnc");
        continue;
      }
      expect(summary.max, `${gateway.id} max`).not.toBeNull();
      expect(summary.min, `${gateway.id} min`).not.toBeNull();
    }
  });

  it("renders US and GLOBAL markets distinctly without USD option collision", () => {
    const usHtml = renderToStaticMarkup(<GatewayCompare country="US" />);
    expect(usHtml).toContain('aria-label="Select Stripe"');
    expect(usHtml).toContain('aria-label="Select PayPal"');
    expect(usHtml).toContain('aria-label="Select Square"');
    expect(usHtml).toContain("Your business&#x27;s currency and country: USD");

    const globalHtml = renderToStaticMarkup(<GatewayCompare country="JP" />);
    expect(globalHtml).toContain('aria-label="Select Polar"');
    expect(globalHtml).toContain('aria-label="Select Paddle"');
    expect(globalHtml).toContain("Your business&#x27;s currency and country: GLOBAL");
  });
});
