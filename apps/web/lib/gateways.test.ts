import { describe, expect, it } from "vitest";
import { compareGateways, GATEWAY_MARKETS, gatewayCost, GATEWAYS, isTradingBusiness, type GatewayMarket } from "./gateways";

const find = (id: string) => GATEWAYS.find((gateway) => gateway.id === id)!;

describe("gateway data", () => {
  it("gives every entry its own pages, a settlement answer and a unique id", () => {
    expect(new Set(GATEWAYS.map((g) => g.id)).size).toBe(GATEWAYS.length);
    for (const gateway of GATEWAYS) {
      expect(gateway.sources.length).toBeGreaterThan(0);
      for (const url of [gateway.website, ...gateway.sources]) expect(new URL(url).protocol).toBe("https:");
      expect(gateway.settlement.length).toBeGreaterThan(0);
      for (const method of Object.keys(gateway.rates)) expect(GATEWAY_MARKETS[gateway.market].methods).toContain(method);
    }
  });
  it("has at least two gateways in every market", () => {
    for (const market of Object.keys(GATEWAY_MARKETS) as GatewayMarket[]) expect(GATEWAYS.filter((g) => g.market === market).length).toBeGreaterThan(1);
  });
});

describe("gateway cost", () => {
  it("adds tax on the fee, not on the payment", () => {
    expect(gatewayCost(find("razorpay"), "upi", 1000)).toMatchObject({ fee: 20, tax: 3.6, net: 976.4 });
  });
  it("applies the fixed part only from its threshold and respects the cap", () => {
    const paystack = find("paystack-ng");
    expect(gatewayCost(paystack, "card", 2000).fee).toBe(30);
    expect(gatewayCost(paystack, "card", 10_000).fee).toBe(250);
    expect(gatewayCost(paystack, "card", 500_000).fee).toBe(2000);
  });
  it("shows no figure for a method without a published rate", () => {
    expect(gatewayCost(find("payu"), "upi", 1000)).toMatchObject({ fee: null, net: null });
  });
  it("ranks complete prices by what arrives, then partial ones, then unpublished ones", () => {
    const rows = compareGateways("IN", "upi", 2000);
    expect(rows[0]!.gateway.id).toBe("cashfree");
    const ids = rows.map((row) => row.gateway.id);
    expect(ids.indexOf("dodo-in")).toBeGreaterThan(ids.indexOf("instamojo"));
    expect(ids.indexOf("payu")).toBeGreaterThan(ids.indexOf("dodo-in"));
  });
});

describe("trading businesses", () => {
  it.each(["our prop trading firm Dolvero", "we run a forex broker", "funded trader accounts"])("%s", (text) => expect(isTradingBusiness(text)).toBe(true));
  it.each(["we are a trading company importing rice", "SaaS for property managers"])("not: %s", (text) => expect(isTradingBusiness(text)).toBe(false));
});
