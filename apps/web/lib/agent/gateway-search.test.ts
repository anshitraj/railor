import { describe, expect, it } from "vitest";
import { EvidenceLedger } from "./evidence";
import { findGateways, isWorkaroundOffer, tradingGatewayWarning } from "./gateway-search";
import { isGatewayQuestion, isPartnerQuestion } from "./partners";

const DOLVERO = `Hey everyone! We're Dolvero, a prop trading firm, and we're looking for a UPI payment provider in India ASAP.
We need UPI pay-ins and ideally payouts to traders. Also providers for African markets: M-Pesa, MTN MoMo, Airtel Money,
local cards and bank transfers in Nigeria, Kenya, South Africa and Ghana.`;

describe("gateway questions", () => {
  it.each([
    DOLVERO,
    "which payment gateway is cheapest in India?",
    "what are Razorpay's merchant fees and settlement time",
    "who can accept M-Pesa for our store?",
    "we need a PSP... payment service provider for card processing",
  ])("%s", (question) => {
    expect(isGatewayQuestion(question)).toBe(true);
    expect(isPartnerQuestion(question)).toBe(true);
  });

  it.each([
    "how do we compare on price for USD to INR via UPI?",
    "who changed fees on GBP to INR this month?",
    "what are customers complaining about at Wise?",
  ])("not: %s", (question) => expect(isGatewayQuestion(question)).toBe(false));
});

describe("findGateways", () => {
  it("returns the markets asked for with fees written out, and the RBI list for a prop firm in India", () => {
    const found = findGateways(["in", "KE", "TZ"], "prop trading firm");
    expect(found.markets).toEqual(["IN", "KE"]);
    expect(found.unchecked).toEqual(["TZ"]);
    expect(found.alert?.url).toContain("rbi.org.in");
    const razorpay = found.gateways.find((row) => row.name === "Razorpay")!;
    expect(razorpay.fees.UPI).toBe("2%");
    expect(razorpay.tax_on_fee).toBe("18% GST");
    expect(found.gateways.find((row) => row.name === "Flutterwave")!.payout_fee).toContain("KES 100");
    expect(found.gateways.find((row) => row.name === "Paystack")!.fees["M-Pesa"]).toBe("1.5%");
  });

  it("gives no trading alert to other businesses and nothing for unchecked markets", () => {
    expect(findGateways(["IN"], "SaaS").alert).toBeNull();
    expect(findGateways(["TZ"], "").gateways).toEqual([]);
    expect(findGateways([], "").markets).toContain("GLOBAL");
  });
});

describe("tradingGatewayWarning", () => {
  it("warns a prop firm and cites the rules the run collected", () => {
    const ledger = new EvidenceLedger();
    const rule = ledger.add({ kind: "railor", title: "PayU (India): checked 2026-12-09", url: null, observedAt: null, content: "{}" });
    ledger.add({ kind: "railor", title: "Creem (Sell worldwide): checked 2026-12-09", url: null, observedAt: null, content: "{}" });
    const warning = tradingGatewayWarning(DOLVERO, ledger)!;
    expect(warning.text).toContain("Stripe bans funded prop trading");
    expect(warning.evidence).toEqual([rule.id]);
    expect(tradingGatewayWarning("payment gateway for our bakery", ledger)).toBeNull();
  });
});

describe("isWorkaroundOffer", () => {
  it("drops personal-account and crypto-settled collection services, keeps ordinary gateways", () => {
    expect(isWorkaroundOffer({ name: "P2P Processing" })).toBe(true);
    expect(isWorkaroundOffer({ name: "Payee Global", note: "UPI pay-ins with USDT/USDC settlement" })).toBe(true);
    expect(isWorkaroundOffer({ name: "PawaPay", note: "Mobile money collections and payouts" })).toBe(false);
  });
});
