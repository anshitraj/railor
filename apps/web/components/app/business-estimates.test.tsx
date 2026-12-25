import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { PriceCheckResult, PriceRow } from "@railor/core";
import { businessEstimates, type EstimateRequest } from "../../lib/business-estimates";
import { comparisonView } from "../../lib/price-view";
import { BusinessEstimates } from "./business-estimates";

const now = Date.parse("2026-12-28T09:00:00Z");
const observedAt = new Date(now).toISOString();
const source = { label: "Example", url: "https://www.airwallex.com/pricing" };
const result = (rows: PriceRow[], from="USD", country="US", to="INR", destination="IN"): PriceCheckResult => ({
  input: { sourceCurrency: from, destinationCurrency: to, destinationCountry: destination, amount: 1000, includeMarket: true,
    context: { profile: "business", direction: "send", purpose: "services", country } },
  generatedAt: observedAt, rows, unavailable: [], reference: { rate: 10, observedAt, source: "Test rate" },
});
function request(...args: Parameters<typeof result>): EstimateRequest {
  const data = result(...args);
  return { result: data, input: { from: data.input.sourceCurrency, to: data.input.destinationCurrency,
    amount: "1000", direction: "send", profile: "business", method: "any" } };
}
const fx: PriceRow = {
  basis: "live_public", providerSlug: "airwallex", providerName: "Airwallex", partial: true, costComplete: false, source,
  observedAt, expiresAt: new Date(now+300000).toISOString(), product: { id:"airwallex:us-public-fx", label:"Test" },
  totalCostPct:null, profileAssessment: {status:"unconfirmed",priceApplicable:false} as PriceRow["profileAssessment"], feeAmount:11.98, feeCurrency:"USD", recipientAmount:8982,
  rate:9, paymentMethods:["local_bank"], side:"payer", senderCountry:"US", delivery:null, notes:[],
  feeItems:[{amount:9.98,label:"FX",includedInRate:true},{amount:2,label:"Bank"}],
};
const fee = { ...fx, basis:"published", publishedFeeOnly:true, feeBreakdown:"Test fee", rate:null, recipientAmount:null,
  feeAmount:10, feeItems:undefined, expiresAt:undefined, providerSlug:"mercury", providerName:"Mercury",
  source:{...source,url:"https://support.mercury.com/hc/en-us/articles/28772836414228-Sending-non-USD-international-wires"},
  product:{id:"mercury:business-fx-wire",label:"Test"} } as PriceRow;

describe("estimated business payouts", () => {
  it("converts the remaining principal and only deducts a local fee once", () => {
    const q=request([fx,fee]);
    expect(businessEstimates(q,now).map(e=>[e.slug,e.principal,e.value])).toEqual([
      ["airwallex",998,8982],["airwallex",1000,9000],["mercury",990,9900]]);
    expect(comparisonView(q.result,now).ranked).toEqual([]);
    expect(q.result.rows[1]?.recipientAmount).toBeNull();
    expect(businessEstimates(q,now+300000).map(e=>e.slug)).toEqual(["mercury"]);
    expect(businessEstimates(q,now+86400000)).toEqual([]);
  });
  it("drops ineligible routes, conflicts, and different prices", () => {
    for(const patch of [{feeAmount:7},{senderCountry:"GB"},{feeItems:[]},{recipientAmount:8911},{rate:null},
      {webChecks:[{state:"contradicted"}]},{paymentMethods:["wire"]},{expiresAt:observedAt}]) {
      expect(businessEstimates(request([{...fx,...patch} as PriceRow]),now)).toEqual([]);
    }
    expect(businessEstimates(request([fx],"USD","US","PKR","PK"),now)).toEqual([]);
    const q=request([fx,fee]);
    for(const patch of [{amount:"1050"},{profile:"personal"},{direction:"receive"},{method:"card"}] as const)
      expect(businessEstimates({...q,input:{...q.input,...patch}},now)).toEqual([]);
    const full = (slug:string)=>({...fx,providerSlug:slug,basis:"published",partial:false,costComplete:true,profileAssessment:undefined} as PriceRow);
    expect(businessEstimates(request([full("bank-one"),full("bank-two"),fx,fee]),now)).toEqual([]);
  });
  it("reserves Easner's on-top fee within the budget", () => {
    const row={ ...fee, providerSlug:"easner",providerName:"Easner",product:{id:"easner:ease-supplier",label:"Test"},
      source:{...source,url:"https://www.easner.com/pricing"} };
    expect(businessEstimates(request([row]),now)[0]).toMatchObject({charge:9.9,principal:990.1,value:9901});
    expect(businessEstimates(request([{...row,feeAmount:1}]),now)).toEqual([]);
    expect(businessEstimates(request([row],"USD","US","GBP","GB"),now)).toEqual([]);
  });
  it("converts AED from the dated sell side only and rejects stale boards",()=>{
    const row={ ...fee, providerSlug:"ruya",providerName:"ruya",feeCurrency:"AED",senderCountry:"AE",feeAmount:42,
      product:{id:"ruya:business",label:"Test"},source:{...source,url:"https://ruyabank.ae/en/pages/Business-international-remittance"} };
    const q=request([row],"AED","AE");
    const board={slug:"ruya",source:row.source,rate:0.1,date:"2026-12-28",time:"1:00 PM"};
    expect(businessEstimates(q,now,board)[0]).toMatchObject({principal:958,value:9580});
    expect(businessEstimates(q,now)).toEqual([]);
    for(const patch of [{date:"2026-12-27"},{time:"1:01 PM"},{time:null},{slug:"other"},{rate:0}])
      expect(businessEstimates(q,now,{...board,...patch})).toEqual([]);
  });
  it("uses local JPY account pricing and rounds yen on incoming transfers", () => {
    const local={ ...fx,feeAmount:5,feeCurrency:"JPY",senderCountry:"JP",product:{id:"airwallex:jp-public-fx",label:"Test"},
      feeItems:[{label:"FX",amount:5,includedInRate:true},{label:"Bank",amount:0}],recipientAmount:9000 };
    expect(businessEstimates(request([local],"JPY","JP","GBP","GB"),now)[0]?.feesUrl).toContain("/jp/");
    const euro={...local,feeCurrency:"EUR",senderCountry:"DE",product:{id:"airwallex:de-public-fx",label:"Test"},rate:9.00038};
    expect(businessEstimates(request([euro],"EUR","DE","JPY","JP"),now)).toHaveLength(1);
    expect(businessEstimates(request([euro],"EUR","DE","GBP","GB"),now)).toEqual([]);
  });
  it("shows calculations and their assumptions without winner language",()=>{
    const q=request([fee]);
    q.result.reference!.observedAt=new Date(Date.now()-1000).toISOString();
    q.result.rows[0]={...fee,observedAt:q.result.reference!.observedAt};
    const html=renderToStaticMarkup(<BusinessEstimates request={q} />);
    expect(html).toContain("Estimated payouts");
    expect(html).toContain("Benchmark");
    expect(html).toContain("Mercury pricing");
    expect(html).not.toMatch(/best payout|winner|you save/i);
  });
});
