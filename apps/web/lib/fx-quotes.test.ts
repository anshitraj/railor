import { describe, expect, it } from "vitest";
import type { PriceCheckResult, PriceRow } from "@railor/core";
import { displayQuotes, matchesConverter } from "./fx-quotes";
import { comparisonView } from "./price-view";

const now = Date.parse("2026-12-16T04:00Z");
const make = (slug: string, props: Partial<PriceRow> = {}) => ({
  providerSlug: slug, providerName: slug, recipientAmount: 921, feeAmount: 8, rate: 0.93,
  basis:"live_public", partial:false, costComplete:true, observedAt:new Date(now).toISOString(),
  profileAssessment:{ status:"unconfirmed",priceApplicable:true }, ...props,
} as PriceRow);
const result = (rows: PriceRow[],profile="personal") => ({
  input:{ amount:1000,sourceCurrency:"USD",destinationCurrency:"EUR",destinationCountry:"DE",includeMarket:true,
    context:{ profile,country:"US",purpose:"personal",direction:"send" } },rows
} as PriceCheckResult);

describe("compact comparisons", () => {
  it("compares applicable regular public quotes independently of account approval", () => {
    const wise = make("wise");
    expect(displayQuotes(result([wise,make("wise"),make("revolut"),make("wise",{costComplete:false,recipientAmount:1000}),
      make("wise",{recipientAmount:1001,partial:true}),make("wise",{recipientAmount:1002,feeAmount:null}),
      make("wise",{recipientAmount:1003,profileAssessment:{ status:"unconfirmed",priceApplicable:false } as PriceRow["profileAssessment"]}),
      make("wise",{recipientAmount:1004,reportedDiscount:true}),
      make("wise",{recipientAmount:1005,feeItems:[{amount:-2,label:"Discount"}]}),
      make("wise",{recipientAmount:1006,observedAt:new Date(now-7_200_000).toISOString()}),
      make("wise",{recipientAmount:1100,publicOffer:{displayUntil:"2027-01-01"} as PriceRow["publicOffer"]})]),now)).toEqual([wise]);
  });
  it("keeps stale and mismatched market prices out of customer results", () => {
    const ref = { sourceCountry:"US",destinationCountry:"DE",amount:1000,sourceCurrency:"USD",destinationCurrency:"EUR",freshUntil:new Date(now+10000).toISOString() };
    const market = make("market:acme",{basis:"market_estimate",publicComparison:ref as PriceRow["publicComparison"]});
    expect(displayQuotes(result([market]),now)).toEqual([]);
    expect(comparisonView(result([market]),now).quotes).toEqual([market]);
    expect(comparisonView(result([market]),now+10001).quotes).toEqual([]);
    expect(comparisonView(result([market],"business"),now).quotes).toEqual([]);
    const byCountry = result([market]);
    byCountry.input.destinationCountry = "FR";
    expect(comparisonView(byCountry,now).quotes).toEqual([]);
    expect(comparisonView(result([{...market,publicComparison:{...ref,amount:2000} as PriceRow["publicComparison"]}]),now).quotes).toEqual([]);
  });
  it("rejects converter responses for a different amount, profile, direction or country", () => {
    const route = { from:"USD",to:"EUR",amount:1000 };
    const answer = result([make("wise")]);
    expect(matchesConverter(answer,route,"personal")).toBe(true);
    expect(matchesConverter(answer,{...route,amount:2000},"personal")).toBe(false);
    expect(matchesConverter(answer,route,"business")).toBe(false);
    expect(matchesConverter({...answer,input:{...answer.input,destinationCountry:"FR"}},route,"personal")).toBe(false);
    for (const patch of [{ country:"CA" },{ direction:"receive" as const },{ purpose:"services" as const }]) {
      expect(matchesConverter({...answer,input:{...answer.input,context:{...answer.input.context!, ...patch}}},route,"personal")).toBe(false);
    }
  });
});
