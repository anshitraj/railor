import { describe,expect,it } from "vitest";
import type { PriceCheckResult,PriceRow } from "@railor/core";
import { HOUR,type Ticket } from "./collection-plan";
import { capture,detectSignals,rail,type WindowRecord } from "./intraday";
import { netCheck,priceFlag,quoteChecks,sourcePage } from "./quote-evidence";

const ticket:Ticket={from:"USD",to:"INR",amount:1000,profile:"personal"};
const now=Date.parse("2026-03-16T12:08:00Z");
const iso=(at:number)=>new Date(at).toISOString();
function record(at=now,patch:Partial<PriceRow>={},ref=90):WindowRecord {
  const result:PriceCheckResult={
    input:{amount:1000,sourceCurrency:"USD",destinationCurrency:"INR",destinationCountry:"IN",
      context:{country:"US",profile:"personal",purpose:"personal",direction:"send"}},
    reference:{rate:ref,observedAt:iso(at),source:"Synthetic"},generatedAt:iso(at),unavailable:[],
    rows:[{basis:"live_public",source:{url:"https://example.invalid",label:"Test calculator"},providerSlug:"test",
      providerName:"Test",product:{id:"retail",label:"Synthetic transfer"},observedAt:iso(at),expiresAt:iso(at+60_000),feeCurrency:"USD",feeAmount:10,rate:90,
      recipientAmount:89100,partial:false,costComplete:true,delivery:null,totalCostPct:1,notes:[],
      observedMethods:{payIn:"Bank transfer",payOut:"Bank deposit"},...patch}]
  };
  return {id:"example",signals:[],slot:iso(at),payload:capture(ticket,result,at)};
}
describe("price evidence",()=>{
  it("validates the original debit, payout and source before applying catalog rounding",()=>{
    const source={label:"Public catalog",url:"https://www.westernunion.com/us/en/web/send-money/start"};
    const rounding={kind:"whole_up",received:80001,gross:1002} as const;
    const fields:Partial<PriceRow>={providerSlug:"western-union",source,product:{id:"western-union:us-500",label:"Direct"},
      feeAmount:2,rate:80.0002,recipientAmount:79841,payoutRounding:rounding};
    const win=record(now,fields);
    const q=win.payload.rows[0]!;
    expect(quoteChecks(win,q,now).check?.reconciles).toBe(true);
    expect(netCheck(ticket,{...q,payoutRounding:undefined})?.reconciles).toBe(false);
    for(const patch of [
      {source:{...source,url:"https://example.invalid"}},{providerSlug:"other"},
      {product:{id:"western-union:gb-500",label:"Direct"}},{feeCurrency:"INR"},
      {observedMethods:{payIn:"Bank",payOut:"Cash"}},{recipientAmount:79841.05},{payoutRounding:{...rounding,gross:1003}},
      {payoutRounding:{...rounding,received:80002}},{observedMethods:{payIn:"Card",payOut:"Bank"}},
    ])expect(record(now,{...fields,...patch}).payload.rows[0]?.reason).toBe("Inconsistent rate and payout");
  });
  it("keeps selected UPI and debit-card payouts separate from bank deposits",()=>{
    expect(rail("UPI deposit")).toBe("UPI");
    expect(rail("UPI or bank deposit")).toBe("Unknown");
    expect(rail("Debit card deposit")).toBe("Debit card");
    expect(rail("PayPal balance")).toBe("Balance");
  });
  it("distinguishes a homepage, removes transient inputs and rejects non-public links",()=>{
    expect(sourcePage("https://example.invalid/?route=123#tmp")).toEqual({href:"https://example.invalid/",host:"example.invalid",homepage:true});
    expect(sourcePage("https://example.invalid/quote")?.homepage).toBe(false);
    expect(sourcePage("https://user@example.invalid")).toBeNull();
    expect(sourcePage("javascript:void(0)")).toBeNull();
  });
  it("keeps the deadline separate from the capture checks and flags duplicate terms",()=>{
    const win=record(), q=win.payload.rows[0]!;
    expect(quoteChecks(win,q,now)).toMatchObject({reasons:[],expired:false,check:{reconciles:true}});
    expect(quoteChecks(win,q,now+HOUR)).toMatchObject({reasons:[],expired:true});
    win.payload.rows.push({...q});
    expect(quoteChecks(win,q,now).ambiguous).toBe(true);
    win.payload.reference!.observedAt=iso(now-HOUR);
    expect(quoteChecks(win,q,now).reasons).toContain("Check reference rate");
    expect(priceFlag(-3)).toBe("Above mid-market");
  });
  it("distinguishes a recently fetched daily fixing from a live reference in older evidence",()=>{
    const win=record();
    win.payload.reference!.source="Daily mid-market rate from Example, 2 Jun";
    expect(quoteChecks(win,win.payload.rows[0]!,now).reasons).toContain("Check reference rate");
  });
  it("flags conflicting rails, unrelated fee currencies and implausible arithmetic",()=>{
    const promo={kind:"first_transfer",fundingMethod:"Credit card",payoutMethod:"Bank",displayUntil:iso(now+HOUR)} as const;
    expect(record(now,{publicOffer:promo}).payload.rows[0]?.reason).toBe("Offer methods differ");
    expect(record(now,{feeCurrency:"GBP"}).payload.rows[0]?.reason).toBe("Fee in another currency");
    expect(record(now,{rate:80}).payload.rows[0]?.reason).toBe("Inconsistent rate and payout");
    expect(netCheck(ticket,{fee:900,feeCurrency:"INR",payout:89100,rate:90})?.reconciles).toBe(true);
  });
  it("decomposes movement only when both sides reconcile and the source is stable",()=>{
    const prior=record(now-HOUR).payload;
    const changed=(patch:Partial<PriceRow>,ref=90)=>detectSignals(prior,record(now,patch,ref).payload);
    expect(changed({feeAmount:8,recipientAmount:89280})[0]).toMatchObject({changeBps:-20,components:{feeBps:-20,fxBps:0}});
    expect(changed({rate:89,recipientAmount:88110})[0]).toMatchObject({changeBps:110,components:{feeBps:0,fxBps:110}});
    expect(changed({recipientAmount:89500})[0]?.components).toBeUndefined();
    expect(changed({rate:91,recipientAmount:90090},91)).toHaveLength(0);
    expect(changed({recipientAmount:89500,source:{label:"Test",url:"https://other.invalid"}})).toHaveLength(0);
    const promo={kind:"first_transfer",fundingMethod:"Bank",payoutMethod:"Bank",displayUntil:iso(now+HOUR)} as const;
    expect(changed({publicOffer:promo})[0]).toMatchObject({kind:"promotion_seen",changeBps:null});
  });
});
