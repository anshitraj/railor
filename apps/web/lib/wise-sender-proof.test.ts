import { comparePrices, type PriceRow } from "@railor/core";
import { describe, expect, it, vi } from "vitest";
import type { Ticket } from "./collection-plan";
import { capture } from "./intraday";
import { wiseSenderProof } from "./wise-sender-proof";

const ticket: Ticket = { from: "USD", to: "INR", profile: "personal", amount: 1000 };
const wise: PriceRow = {
  optionScope: ticket,
  providerSlug: "wise", providerName: "Wise", basis: "live_public", product: { id: "wise:send", label: "Test" },
  observedMethods: { payIn: "BANK_TRANSFER", payOut: "BANK_TRANSFER" },
  source: { url: "https://wise.com/", label: "Test" }, delivery: null,
  feeCurrency: "USD", feeAmount: 2, recipientAmount: 79840, rate: 80, totalCostPct: null,
  costComplete: true, partial: true, observedAt: "2026-01-02T10:00:00Z", notes: [],
};
const xoom: PriceRow = {
  ...wise, providerSlug: "xoom", providerName: "Xoom", senderCountry: "US", costComplete: false,
  product: { id: "xoom:usd-inr-bank", label: "Test" }, observedMethods: { payIn: "US bank account (ACH)", payOut: "Bank deposit" },
  source: { url: "https://www.xoom.com/india/send-money?locale=en-us", label: "Test" },
};

describe("first-party evidence for bank transfers", () => {
  it.each([["USD","US"],["CAD","CA"],["EUR","DE"],["GBP","GB"]] as const)("matches the exact %s sender to India", (from, country) => {
    const t = { ...ticket, from };
    const code = country.toLowerCase();
    expect(wiseSenderProof(t, { ...wise, optionScope: t, feeCurrency: from })).toBe(`https://wise.com/${code}/send-money/send-money-to-india`);
    const deposit = country === "US" ? xoom : {
      ...xoom, feeCurrency: from, senderCountry: country, product: { id: `xoom:${code}-inr-deposit`, label: "Test" },
      source: { url: `https://www.xoom.com/india/send-money?locale=en-${code}`, label: "Test" },
      observedMethods: { payIn: "Bank account", payOut: "Bank deposit" },
    };
    expect(wiseSenderProof(t, deposit)).toBe("https://www.xoom.com/india/send-money");
    expect(wiseSenderProof({ ...t, profile: "business" }, deposit)).toBeNull();
  });

  it("keeps US products distinct for Germany and Mexico", () => {
    const euro = { ...ticket, to: "EUR" };
    const mexican = { ...ticket, to: "MXN" };
    const eurWise = { ...wise, optionScope: euro, product: { id: "wise:usd-eur-bank", label: "Test" },
      source: { url: "https://wise.com/us/send-money/send-money-to-europe", label: "Test" } };
    const eurXoom = { ...xoom, product: { id: "xoom:us-eur-deposit", label: "Test" },
      source: { url: "https://www.xoom.com/germany/send-money?locale=en-us", label: "Test" },
      observedMethods: { payIn: "Bank account", payOut: "Bank deposit" } };
    const mxXoom = { ...xoom, product: { id: "xoom:usd-mxn-bank", label: "Test" },
      source: { url: "https://www.xoom.com/mexico/send-money?locale=en-us", label: "Test" } };
    expect(wiseSenderProof(euro, eurWise)).toContain("send-money-to-germany");
    expect(wiseSenderProof(euro, eurXoom)).toBe("https://www.xoom.com/germany/send-money");
    expect(wiseSenderProof(mexican, { ...wise, optionScope: mexican })).toContain("send-money-to-mexico");
    expect(wiseSenderProof(mexican, mxXoom)).toBe("https://www.xoom.com/mexico/send-money");
    expect(wiseSenderProof(euro, wise)).toBeNull();
    expect(wiseSenderProof(mexican, eurXoom)).toBeNull();
  });

  it("rejects unsupported routes, source substitutions, mismatched rails, offers and incomplete terms", () => {
    for (const row of [wise, xoom]) {
      for (const bad of [
        { source: { ...row.source, url: "https://example.invalid/" } },
        { product: { id: "other", label: "Test" } }, { senderCountry: "GB" }, { reportedDiscount: true },
        { feeAmount: null }, { rate: null }, { feeCurrency: "EUR" },
        { observedMethods: { ...row.observedMethods!, payIn: "BALANCE" } },
        { observedMethods: { ...row.observedMethods!, payOut: "UPI" } },
      ]) expect(wiseSenderProof(ticket, { ...row, ...bad })).toBeNull();
      expect(wiseSenderProof({ ...ticket, amount: 199 }, row)).toBeNull();
      expect(wiseSenderProof({ ...ticket, from: "AED", amount: 5000 }, { ...row, feeCurrency: "AED" })).toBeNull();
    }
    expect(wiseSenderProof(ticket, { ...wise, costComplete: false })).toBeNull();
  });

  it("only accepts a dedicated Wise business request for INR within the published limit", () => {
    const business = { ...ticket, profile: "business" as const };
    const row = { ...wise, optionScope: business, requestedProfile: "business" as const };
    expect(wiseSenderProof(business, wise)).toBeNull();
    expect(wiseSenderProof(ticket, row)).toBeNull();
    expect(wiseSenderProof(business, { ...row, recipientAmount: 1_500_001 })).toBeNull();
    expect(wiseSenderProof({ ...business, to: "MXN" }, row)).toBeNull();
    expect(wiseSenderProof(business, row)).toContain("guide-to-inr-transfers");
  });

  it.each([
    ["USD","EUR"], ["USD","MXN"], ["USD","CAD"], ["USD","GBP"],
    ["GBP","USD"], ["GBP","EUR"], ["EUR","GBP"], ["CAD","EUR"],
  ])("binds %s→%s business coverage to the selected amount and profile", (from, to) => {
    const t = { ...ticket, from: from!, to: to!, profile: "business" as const };
    const row:PriceRow = { ...wise, feeCurrency:t.from, requestedProfile:"business", optionScope:t,
      ...(from === "USD" && to === "EUR" ? { product:{id:"wise:usd-eur-bank",label:"Test"},
        source:{url:"https://wise.com/us/send-money/send-money-to-europe",label:"Test"} } : {}) };
    expect(wiseSenderProof(t,row)).toContain(`guide-to-${t.to.toLowerCase()}-transfers`);
    expect(wiseSenderProof(t,{...row,optionScope:undefined})).toBeNull();
    expect(wiseSenderProof(t,{...row,optionScope:{...t,amount:900}})).toBeNull();
    expect(wiseSenderProof(t,{...row,optionScope:{...t,profile:"personal"}})).toBeNull();
    expect(wiseSenderProof(t,{...row,optionScope:{...t,to:"AUD"}})).toBeNull();
  });

  it.each([
    { discount: 0, terms: {}, documented: true },
    { discount: 1, terms: {}, documented: false },
    { discount: 0, terms: { allowedProfileTypes: ["PERSONAL"] }, documented: false, rejected: true },
    { discount: 0, terms: { allowedProfileTypes: undefined }, documented: false },
    { discount: 0, terms: { targetCurrency: "MXN" }, documented: false, rejected: true },
    { discount: 0, terms: { sourceCurrency: "CAD" }, documented: false, rejected: true },
    { discount: 0, terms: { sourceAmount: 1001 }, documented: false, rejected: true },
  ])("checks the selected business option and discounts through capture %#", async ({discount, terms, documented, rejected}) => {
    const fetcher = vi.fn<typeof fetch>(async url => {
      if (String(url) !== "https://api.wise.com/v3/quotes") return new Response(null, { status: 404 });
      return Response.json({
        sourceCurrency: "USD", targetCurrency: "INR", rate: 80, sourceAmount: 1000,
        paymentOptions: [{ payIn: "BANK_TRANSFER", payOut: "BANK_TRANSFER", disabled: false, sourceAmount: 1000,
          sourceCurrency: "USD", targetCurrency: "INR", allowedProfileTypes: ["PERSONAL", "BUSINESS"],
          targetAmount: 79840, fee: { total: 2, discount }, ...terms }],
      });
    });
    const result = await comparePrices({
      amount: 1000, sourceCurrency: "USD", destinationCurrency: "INR", destinationCountry: "IN", includeMarket: false,
      context: { profile: "business", country: "US", direction: "send", purpose: "services", paymentMethod: "local_bank" },
    }, { fetcher });
    const call = fetcher.mock.calls.find(([url]) => String(url) === "https://api.wise.com/v3/quotes");
    expect(JSON.parse(String(call?.[1]?.body))).toMatchObject({ profileType: "BUSINESS" });
    const row = result.rows.find(r => r.providerSlug === "wise");
    const observed = capture({ ...ticket, profile: "business" }, result, Date.now());
    if (rejected) {
      expect(row).toBeUndefined();
      expect(result.reference).toBeNull();
      expect(observed.rows.some(r => r.slug === "wise")).toBe(false);
      expect(observed.profileSources).toBeUndefined();
      return;
    }
    expect(row?.requestedProfile).toBe("business");
    expect(!!row?.reportedDiscount).toBe(!!discount);
    expect(observed.rows.find(r => r.slug === "wise")).toMatchObject({
      offer: discount ? "discount" : "unmarked", eligibility: documented ? "documented" : "unconfirmed",
    });
    if (documented) expect(observed.profileSources?.[0]?.url).toContain("guide-to-inr-transfers");
    else expect(observed.profileSources).toBeUndefined();
  });
});
