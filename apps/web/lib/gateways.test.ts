import { describe, expect, it } from "vitest";
import {
  compareGateways,
  GATEWAY_MARKETS,
  gatewayCost,
  gatewayDetailTags,
  gatewayListTags,
  GATEWAYS,
  isTradingBusiness,
  type GatewayMarket,
  gatewaysFor,
  payerCurrencies,
  paymentMethods,
  quotePayment,
  quotePayments,
  settlementFor,
  type GatewayMethod,
} from "./gateways";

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

describe("a payment in the customer's currency", () => {
  const rates = { midRate: 90, usdRate: 90 };
  const quote = (id: string, market: GatewayMarket, paid: string, method: GatewayMethod, amount = 200) =>
    quotePayment(GATEWAYS.find((gateway) => gateway.id === id)!, { market, paid, amount, method, ...rates });

  it("converts the customer's dollars into the merchant's rupees before any fee", () => {
    const cashfree = quote("cashfree", "IN", "USD", "international_card");
    expect(cashfree).toMatchObject({ gross: 18000, fee: 538.2, tax: 96.88, net: 17364.92, complete: false });
  });

  it("takes a published exchange margin out of what is left after the fee", () => {
    // PayPal: 4.4% plus $0.30, then 3% to convert.
    const paypal = quote("paypal-in", "IN", "USD", "international_card");
    expect(paypal).toMatchObject({ gross: 18000, fee: 819, tax: 0, conversionCost: 515.43, net: 16665.57, complete: true });
  });

  it("converts a fixed dollar fee and takes the payout fee", () => {
    // Creem: 3.9% plus $0.40, then 1% of the payout.
    const creem = quote("creem", "IN", "USD", "international_card");
    expect(creem).toMatchObject({ fee: 738, payoutCost: 172.62, net: 17089.38, complete: false });
    expect(quote("dodo-in", "IN", "INR", "upi", 1000)).toMatchObject({ gross: 1000, fee: 53.5, complete: false });
  });

  it("charges nothing for exchange when the customer's own bank converts", () => {
    const paystack = quote("paystack-ng", "NG", "USD", "international_card", 50);
    expect(paystack).toMatchObject({ conversion: { kind: "customer" }, conversionCost: 0, complete: true });
  });

  it("offers only what can take the payment", () => {
    expect(paymentMethods("IN", "INR")).toEqual(["upi", "card", "bank"]);
    expect(paymentMethods("IN", "USD")).toEqual(["international_card"]);
    expect(gatewaysFor("IN", "INR").every((gateway) => gateway.market === "IN")).toBe(true);
    const abroad = gatewaysFor("IN", "USD").map((gateway) => gateway.id);
    expect(abroad).toEqual(expect.arrayContaining(["razorpay", "creem", "dodo", "paddle"]));
    // Dodo does not sign up Nigerian or Kenyan merchants as new sellers.
    expect(gatewaysFor("NG", "USD").map((gateway) => gateway.id)).not.toContain("dodo");
  });

  it("never pays out more than came in, for any country, currency or method", () => {
    for (const market of Object.keys(GATEWAY_MARKETS) as GatewayMarket[]) {
      for (const paid of payerCurrencies(market)) {
        for (const method of paymentMethods(market, paid)) {
          const rows = quotePayments({ market, paid, amount: 1000, method, midRate: paid === GATEWAY_MARKETS[market].currency ? 1 : 90, usdRate: 90 });
          expect(rows.length, `${market} ${paid} ${method}`).toBeGreaterThan(0);
          for (const row of rows) {
            if (row.net === null) continue;
            expect(row.net, `${row.gateway.id} ${market} ${paid} ${method}`).toBeGreaterThan(0);
            expect(row.net, `${row.gateway.id} ${market} ${paid} ${method}`).toBeLessThan(row.gross!);
          }
          const figures = rows.flatMap((row) => (row.net === null ? [] : [row.net]));
          expect(figures, `${market} ${paid} ${method}`).toEqual([...figures].sort((a, b) => b - a));
        }
      }
    }
  });

  it("states the longer arrival time of a foreign payment and publishes Paddle's monthly payout cadence", () => {
    const razorpay = GATEWAYS.find((gateway) => gateway.id === "razorpay")!;
    expect(settlementFor(razorpay, false)).toBe("2 working days");
    expect(settlementFor(razorpay, true)).toBe("7 working days");

    const cashfree = find("cashfree");
    expect(settlementFor(cashfree, false)).toBe("1 to 2 working days");
    expect(settlementFor(cashfree, true)).toBe("2 working days");

    const paddle = find("paddle");
    expect(settlementFor(paddle, true)).toBe("Paid out monthly, 1st–15th, $100 min");
  });

  it("produces MoR, No tax burden, Gateway, You handle tax, payout-fee, and settlement rail tags with tooltip copy", () => {
    const rows = quotePayments({ market: "IN", paid: "USD", amount: 200, method: "international_card", ...rates });
    const byId = new Map(rows.map((row) => [row.gateway.id, row]));

    const dodoList = gatewayListTags(byId.get("dodo")!, "IN", true);
    expect(dodoList.map((t) => t.label)).toEqual([
      "MoR", "No tax burden", "Exchange rate extra", "Payout fee extra",
    ]);
    const dodoDetail = gatewayDetailTags(byId.get("dodo")!, "IN", true);
    expect(dodoDetail.map((t) => t.label)).toEqual([
      "Handles sales tax", "Individuals & businesses", "USD payout (no direct INR)",
    ]);

    const paddleList = gatewayListTags(byId.get("paddle")!, "IN", true);
    expect(paddleList.map((t) => t.label)).toEqual([
      "MoR", "No tax burden", "Exchange rate extra", "Payout fee extra",
    ]);
    const paddleDetail = gatewayDetailTags(byId.get("paddle")!, "IN", true);
    expect(paddleDetail.map((t) => t.label)).toEqual([
      "Handles sales tax", "Registered business only", "USD payout (no direct INR)",
    ]);

    const creemList = gatewayListTags(byId.get("creem")!, "IN", true);
    expect(creemList.map((t) => t.label)).toEqual([
      "MoR", "No tax burden", "Exchange rate extra", "$7 min payout",
    ]);

    const cashfreeForeignList = gatewayListTags(byId.get("cashfree")!, "IN", true);
    expect(cashfreeForeignList.map((t) => t.label)).toEqual([
      "Gateway", "You handle tax", "Exchange rate extra",
    ]);
    const cashfreeForeignDetail = gatewayDetailTags(byId.get("cashfree")!, "IN", true);
    expect(cashfreeForeignDetail.map((t) => t.label)).toEqual([
      "You handle sales tax", "Direct INR settlement",
    ]);

    const domesticRows = quotePayments({ market: "IN", paid: "INR", amount: 1000, method: "upi", ...rates });
    const cashfreeDomestic = domesticRows.find((row) => row.gateway.id === "cashfree")!;
    expect(gatewayListTags(cashfreeDomestic, "IN", false).map((t) => t.label)).toEqual(["Gateway"]);

    for (const row of rows) {
      for (const tag of [...gatewayListTags(row, "IN", true), ...gatewayDetailTags(row, "IN", true)]) {
        expect(tag.heading.trim().length).toBeGreaterThan(0);
        expect(tag.detail.trim().length).toBeGreaterThan(0);
      }
    }
  });

  it("scopes MoR tax and FX tooltip wording to the active market instead of assuming India", () => {
    const inRows = quotePayments({ market: "IN", paid: "USD", amount: 200, method: "international_card", ...rates });
    const inDodo = gatewayListTags(inRows.find((r) => r.gateway.id === "dodo")!, "IN", true);
    expect(inDodo.find((t) => t.label === "No tax burden")?.extra).toContain("in India");
    expect(inDodo.find((t) => t.label === "Exchange rate extra")?.detail).toContain("USD→INR");

    const gbRows = quotePayments({ market: "GB", paid: "USD", amount: 200, method: "international_card", ...rates });
    const gbDodo = gatewayListTags(gbRows.find((r) => r.gateway.id === "dodo")!, "GB", true);
    expect(gbDodo.find((t) => t.label === "No tax burden")?.extra).toContain("in your home country");
    expect(gbDodo.find((t) => t.label === "No tax burden")?.extra).not.toContain("India");
    expect(gbDodo.find((t) => t.label === "Exchange rate extra")?.detail).toContain("foreign→local currency");
    expect(gbDodo.find((t) => t.label === "Exchange rate extra")?.detail).not.toContain("USD→INR");

    const globalRows = quotePayments({ market: "GLOBAL", paid: "EUR", amount: 200, method: "international_card", ...rates });
    const globalPaddle = gatewayListTags(globalRows.find((r) => r.gateway.id === "paddle")!, "GLOBAL", true);
    expect(globalPaddle.find((t) => t.label === "No tax burden")?.extra).toContain("in your home country");
    expect(globalPaddle.find((t) => t.label === "Exchange rate extra")?.detail).not.toContain("USD→INR");
  });
});
