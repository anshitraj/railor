import {describe,expect,it} from "vitest";
import type {PriceRow,PriceCheckResult} from "@railor/core";
import {checkTransfer} from "./transfer-check";

const now=Date.parse("2026-12-17T00:00Z");
const price=(name:string,amount:number,patch:Partial<PriceRow>={})=>({
  providerName:name,providerSlug:name.toLowerCase(),recipientAmount:amount,feeAmount:0,rate:amount/5000,costComplete:true,partial:false,
  observedAt:new Date(now).toISOString(),basis:"live_public",...patch
} as PriceRow);
const result=(rows:PriceRow[],currency="EUR")=>({
  input:{amount:5000,sourceCurrency:"USD",destinationCurrency:currency},rows
} as PriceCheckResult);

describe("Transfer check",()=>{
  it("compares destination units, excludes the original provider and annualises only a positive gap",()=>{
    const data=result([price("Bank",5000),price("Wise",4549),price("OFX",4553),price("Airwallex",4561)]);
    const check=checkTransfer(data,now,"bank",4521);
    expect(check.rows.map(r=>r.delta)).toEqual([4000,3200,2800]);
    expect(check.annual).toBe(48000);
    expect(checkTransfer(data,now,"bank",4800).annual).toBe(0);
    expect(checkTransfer(data,now,"bank",null)).toMatchObject({reference:null,gain:0,annual:0});
  });
  it("keeps stale, promotional, conditional and incomplete prices out of savings claims",()=>{
    const data=result([price("Expired",5000,{expiresAt:new Date(now-1).toISOString()}),
      price("Promo",7000,{publicOffer:{displayUntil:new Date(now+10000).toISOString()} as PriceRow["publicOffer"]}),
      price("Unknown",4900,{partial:true,profileAssessment:{status:"unconfirmed",priceApplicable:false} as PriceRow["profileAssessment"]}),
      price("Missing fee",6500,{costComplete:false}),price("Estimate",6200,{basis:"market_estimate"})]);
    expect(checkTransfer(data,now,"",4521).gain).toBe(0);
  });
  it("uses currency precision and rounds before annualising",()=>{
    expect(checkTransfer(result([price("Wise",5001)],"JPY"),now,"",5000).annual).toBe(12);
    expect(checkTransfer(result([price("Wise",1.12)]),now,"",1.11).annual).toBe(12);
  });
});
