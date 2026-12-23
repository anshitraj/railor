import { describe, expect, it } from "vitest";
import { comparePrices, type PriceCheckInput, type PriceRow } from "../pricing.js";

const now=new Date("2026-03-02T09:00:00Z");
const input:PriceCheckInput={sourceCurrency:"CAD",destinationCurrency:"CUP",destinationCountry:"CU",amount:100,
  context:{country:"CA",profile:"personal",direction:"send",purpose:"personal"}};
const price:PriceRow={providerSlug:"duales",providerName:"Synthetic",basis:"live_public",partial:true,
  feeAmount:2,feeCurrency:"CAD",rate:10,recipientAmount:980,totalCostPct:null,delivery:null,
  source:{label:"Synthetic",url:"https://example.invalid/quote"},observedAt:now.toISOString(),notes:[]};
describe("public calculator FX discrepancies",()=>{
  it.each(["gmt-money","cashminute","fast-remit"])("holds suspect rates for %s below the generic cutoff",async providerSlug=>{
    const result=await comparePrices(input,{now,guestCalculators:async()=>[{...price,providerSlug}],
      fetcher:async()=>new Response(null,{status:404}),
      fallbackFetcher:async()=>Response.json([{base:"CAD",quote:"CUP",date:"2026-03-02",rate:9}])});
    expect(result.rows.some(q=>q.providerSlug===providerSlug)).toBe(false);
    expect(result.unavailable.some(r=>r.providerSlug===providerSlug&&r.reason.includes("independent FX"))).toBe(true);
  });
  it.each([null,2,10])("requires an independent benchmark and consistent rate (%s)",async rate=>{
    const result=await comparePrices(input,{now,guestCalculators:async()=>[price],
      fetcher:async()=>new Response(null,{status:404}),
      fallbackFetcher:async()=>Response.json([{base:"CAD",quote:"CUP",date:"2026-03-02",rate}])});
    expect(result.rows.some(q=>q.providerSlug==="duales")).toBe(rate===10);
    if(rate!==10)expect(result.unavailable.some(r=>r.providerSlug==="duales"&&r.reason.includes("independent FX"))).toBe(true);
  });
});
