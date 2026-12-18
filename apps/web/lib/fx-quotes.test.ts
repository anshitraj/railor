import { describe, expect, it } from "vitest";
import type { PriceCheckResult, PriceRow } from "@railor/core";
import { displayQuotes } from "./fx-quotes";

const now = Date.parse("2026-12-16T04:00Z");
const make = (slug: string, props: Partial<PriceRow> = {}) => ({
  providerSlug: slug, providerName: slug, recipientAmount: 921, feeAmount: 8, rate: 0.93,
  basis:"live_public", partial:true, costComplete:true, observedAt:new Date(now).toISOString(),
  profileAssessment:{ status:"unconfirmed",priceApplicable:false }, ...props,
} as PriceRow);
const result = (rows: PriceRow[],profile="personal") => ({
  input:{ amount:1000,sourceCurrency:"USD",destinationCurrency:"EUR",context:{ profile,country:"US",purpose:"personal" } },rows
} as PriceCheckResult);

describe("compact comparisons", () => {
  it("includes priced public references with unconfirmed eligibility, never incomplete prices or introductory offers", () => {
    const wise = make("wise");
    expect(displayQuotes(result([wise,make("wise"),make("revolut"),make("wise",{costComplete:false,recipientAmount:1000}),
      make("wise",{recipientAmount:1100,publicOffer:{displayUntil:"2027-01-01"} as PriceRow["publicOffer"]})]),now)).toEqual([wise]);
  });
  it("keeps stale and mismatched market prices out of customer results", () => {
    const ref = { sourceCountry:"US",amount:1000,sourceCurrency:"USD",destinationCurrency:"EUR",freshUntil:new Date(now+10000).toISOString() };
    const market = make("market:acme",{basis:"market_estimate",publicComparison:ref as PriceRow["publicComparison"]});
    expect(displayQuotes(result([market]),now)).toEqual([market]);
    expect(displayQuotes(result([market]),now+10001)).toEqual([]);
    expect(displayQuotes(result([market],"business"),now)).toEqual([]);
    const byCountry = result([market]);
    byCountry.input.destinationCountry = "DE";
    expect(displayQuotes(byCountry,now)).toEqual([]);
    expect(displayQuotes(result([{...market,publicComparison:{...ref,amount:2000} as PriceRow["publicComparison"]}]),now)).toEqual([]);
  });
});
