import { describe, expect, it } from "vitest";
import type { Observation } from "./intraday";
import type { Evidence } from "./portfolio-evidence";
import {
  actuals, byPriority, columns, economics, measurements, parsePrices, payout,
  policies, policy, policyKey, recommend, template, type Measurement, type Policy,
} from "./portfolio";

// Synthetic USD→EUR prices. The sender pays 1,000 inclusive of the fee.
const base:Policy = {
  from:"USD", to:"EUR", amount:1000, profile:"business", payIn:"Bank", payOut:"Bank",
  rate:0.98, fee:5, funding:1, settlement:1.9, volume:100, floor:5, target:2, exclude:"",
};
const row=(values:Partial<Record<keyof Policy, string | number>>={})=>
  columns.map(k=>values[k]??base[k]).join(",");
const at=Date.parse("2026-02-03T09:15:00Z");
const stamp=new Date(at).toISOString();
function competitor(slug:string,amount:number):Observation {
  return {
    name:slug,slug,url:"https://example.invalid/quote",product:"standard",observedAt:stamp,
    expiresAt:null,payIn:"Bank",payOut:"Bank",delivery:null,offer:"unmarked",payout:amount,
    fee:1000-amount,feeCurrency:"USD",rate:1,costBps:Math.round((1000-amount)*10),
    standardRate:null,standardFee:null,checkoutCredit:null,eligibility:"documented",reason:null,
  };
}
const snapshot:Evidence={
  reason:"",repeats:3,excluded:[],checkBy:at+3600000,
  receipt:{id:"example",at:stamp,ref:{source:"example",observedAt:stamp,rate:1}},
  peers:[competitor("maple",990),competitor("cedar",980),competitor("oak",975.10)],
};
const decide=(patch:Partial<Policy>={},data:Partial<Evidence>={},asOf=at)=>
  recommend({...base,...patch},{...snapshot,...data},asOf,at);

describe("Company price import",()=>{
  it("accepts reordered quoted columns and normalizes currency, profile and method",()=>{
    const keys=[...columns].reverse();
    const record={...base,from:"usd",to:"eur",profile:"Consumer",payIn:"debit CARD",exclude:"My-Brand"};
    const csv="\uFEFF"+keys.join(",")+"\r\n"+keys.map(k=>'"'+record[k]+'"').join(",")+"\r\n";
    expect(parsePrices(csv)).toEqual([{...base,profile:"personal",payIn:"Debit card",exclude:"my-brand"}]);
    expect(parsePrices(template+row())).toEqual([base]);
  });

  it("keys each segment and method independently, ignoring price changes when detecting duplicates",()=>{
    const variants:Policy[]=[base,{...base,profile:"personal"},{...base,payOut:"Wallet"},{...base,payIn:"Card"}];
    expect(new Set(variants.map(policyKey)).size).toBe(4);
    expect(policies.parse(variants)).toEqual(variants);
    expect(policies.safeParse([base,{...base,exclude:"ours",rate:0.97}]).success).toBe(false);
    expect(parsePrices(template+variants.map(p=>row(p)).join("\n"))).toEqual(variants);
    expect(()=>parsePrices(template+row()+"\n"+row({fee:3}))).toThrow(/Row 3.*Duplicate/);
  });

  it("rejects malformed, empty and oversized imports without swallowing a bad row",()=>{
    expect(()=>parsePrices(template)).toThrow(/1–150/);
    expect(()=>parsePrices(template.replace("exclude","payIn")+row())).toThrow(/header/);
    expect(()=>parsePrices(template+row({amount:"1,000"}))).toThrow(/Row 2/);
    expect(()=>parsePrices(template+row()+"\n"+row({volume:"=1+1"}))).toThrow(/Row 3.*volume/);
    expect(()=>parsePrices(template+row({rate:""}))).toThrow(/Row 2.*rate/);
    expect(()=>parsePrices(template+row({amount:"1e3"}))).toThrow(/Row 2.*amount/);
    expect(()=>parsePrices(template+row({payIn:"Unknown"}))).toThrow(/Row 2.*payIn/);
    expect(()=>parsePrices(template+row({exclude:"bad id"}))).toThrow(/Row 2.*exclude/);
    expect(()=>parsePrices(template+(row()+"\r\n").repeat(151))).toThrow(/150/);
    expect(()=>parsePrices("a".repeat(100_001))).toThrow(/100 KB/);
  });

  it("rejects unscheduled, unrepresentable and contradictory pricing policies",()=>{
    for(const invalid of [
      {amount:1111},{profile:"test"},{from:"EUR",to:"EUR"},{fee:1000},{fee:-1},{fee:1.005},
      {funding:0},{rate:0.01},{funding:2},{rate:1.16},{rate:0.98000000001},{rate:1e23},{fee:1e23},
      {settlement:995},{floor:999},{floor:-1},{volume:0},{volume:1.5},{volume:10_000_001},
      {target:11},{target:0},{target:1.2},{payOut:"Unknown"},{rawQuote:"example"},
    ]) expect(policy.safeParse({...base,...invalid}).success,JSON.stringify(invalid)).toBe(false);
  });
});

describe("Payout and contribution",()=>{
  it("deducts the fee first and rounds once, including half minor units and zero-decimal payouts",()=>{
    expect(payout(base)).toBe(975.10);
    expect(payout({...base,rate:0.985})).toBe(980.08);
    expect(payout({...base,to:"JPY",rate:147.5})).toBe(146763);
    expect(economics({...base,rate:0.985},980).margin).toBeCloseTo(18.02,8);
  });

  it("tests a floor at full precision even when the displayed margins would be identical",()=>{
    expect(economics({...base,floor:18.1},980).safe).toBe(true);
    expect(economics({...base,floor:18.100001},980).safe).toBe(false);
    expect(economics({...base,floor:18.099999},980).safe).toBe(true);
    expect(economics(base,998.1).breakEven).toBeNull();
    expect(economics(base,999).safe).toBe(false);
  });

  it("uses destination per funding unit and computes the minimum whole volume to preserve contribution",()=>{
    const e=economics(base,980);
    expect(e.margin).toBeCloseTo(23,8);
    expect(e.next).toBeCloseTo(18.1,8);
    expect(e.base).toBeCloseTo(2300,8);
    expect(e.projected).toBeCloseTo(1810,8);
    expect(e.delta).toBeCloseTo(-490,8);
    expect(e.breakEven).toBe(128);
    expect(economics(base,980,127).delta).toBeLessThan(0);
    expect(economics(base,980,128).delta).toBeGreaterThan(0);
    expect(economics({...base,funding:2},1800).next).toBeCloseTo(98.1,8);
  });
});

describe("Pricing recommendations",()=>{
  it("targets a named peer, preserving the fee and accounting for ties",()=>{
    const rec=decide();
    expect(rec).toMatchObject({rank:3,action:"Raise payout",current:975.10,
      scenario:{provider:"cedar",proposed:980,rank:2,costBps:-49,safe:true}});
    expect(rec.scenario?.rate).toBeCloseTo(980/995,10);
    expect(decide({target:3})).toMatchObject({action:"On target",scenario:{rank:3,delta:0}});
    expect(decide({}, {peers:[competitor("a",990),competitor("b",990)]}).scenario?.rank).toBe(1);
  });
  it("distinguishes recoverable contribution from forbidden price changes",()=>{
    const rec=decide({rate:0.99});
    expect(rec).toMatchObject({action:"Recover margin",rank:2,scenario:{rank:2,costBps:51}});
    expect(rec.scenario?.delta).toBeCloseTo(505,8);
    expect(decide({floor:18.100001})).toMatchObject({action:"Protect margin",scenario:{safe:false}});
  });
  it("rounds competitor payouts on the same minor-unit boundary as the company's prices",()=>{
    const rec=decide({fee:1,rate:0.985},{peers:[competitor("a",990),competitor("b",984.015)]});
    expect(rec).toMatchObject({action:"On target",current:984.02,scenario:{proposed:984.02}});
  });
  it("withholds scenarios without comparable data, recent internal costs or plausible rates",()=>{
    for(const rec of [
      decide({},{reason:"Stale quote"}),decide({},{receipt:null}),decide({target:4}),
      decide({}, {}, at-86_400_000),decide({}, {}, at+1),decide({}, {}, NaN),
      decide({funding:1.06}),decide({rate:0.80}),
    ]) expect(rec).toMatchObject({action:"Review data",scenario:null});
    expect(decide({},{},at-86_399_999).action).toBe("Raise payout");
  });
  it("compares both market limits exactly, including at their boundaries",()=>{
    expect(decide({funding:1.05}).scenario).toBeTruthy();
    expect(decide({funding:0.95}).scenario).toBeTruthy();
    expect(decide({funding:1.0500000001}).scenario).toBeNull();
    expect(decide({funding:0.9499999999}).scenario).toBeNull();
    const market={peers:[competitor("a",950),competitor("b",900)]};
    expect(decide({rate:1,fee:10},market).scenario).toBeTruthy(); // 990 / 900
    expect(decide({rate:1,fee:9.99},market).scenario).toBeNull();
  });
  it("uses the chosen provider's prior cost on the same terms",()=>{
    const prior={at:stamp,costs:[{slug:"cedar",costBps:245,fee:24.5,feeCurrency:"USD"}]};
    expect(decide({},{prior}).scenario?.competitorChange).toMatchObject({bps:-45,fee:{from:24.5,to:20}});
    expect(decide({target:1},{prior}).scenario?.competitorChange).toBeNull();
  });
  it("uses absolute margin change before volume in the same currency",()=>{
    const minor=decide({volume:1000,rate:0.985});
    const major=decide({volume:200,rate:0.96});
    expect([minor,major].sort(byPriority)).toEqual([major,minor]);
  });
  it("orders floor risk first and groups opportunities by currency",()=>{
    const guard=decide({floor:23,volume:1});
    const high=decide({volume:900}),low=decide({volume:100,rate:0.99});
    const waiting=decide({target:4,volume:5000}),aligned=decide({target:3});
    const cad={...low,p:{...low.p,from:"CAD"}};
    expect([waiting,low,aligned,guard,high,cad].sort(byPriority)).toEqual([guard,cad,high,low,waiting,aligned]);
  });
});

describe("Observed outcomes",()=>{
  const data:Measurement={volume:110,contribution:1950,priorRevenue:3600,revenue:3480,
    priorRetention:90,retention:92.5};
  it("separates realized changes from forecast variance and retention points",()=>{
    const result=actuals(base,980,measurements.parse(data));
    expect(result).toMatchObject({volume:10,revenue:-120,retention:2.5});
    expect(result.contribution).toBeCloseTo(-350,8);
    expect(result.variance).toBeCloseTo(140,8);
    expect(result.volumeEffect).toBeCloseTo(230,8);
    expect(result.unitEffect).toBeCloseTo(-580,8);
    expect(result.volumeEffect+result.unitEffect).toBeCloseTo(result.contribution,8);
    const missing=measurements.parse({volume:0,contribution:-50,revenue:null,priorRevenue:null,
      retention:null,priorRetention:null});
    expect(actuals(base,980,missing)).toMatchObject({volume:-100,revenue:null,retention:null});
  });
  it("requires paired observations, allowing real zero values",()=>{
    for (const patch of [{priorRetention:null},{revenue:null},{retention:101},{priorRetention:-1},
      {volume:-1},{volume:1.1},{contribution:Infinity},{contribution:0.00001}]) {
      expect(measurements.safeParse({...data,...patch}).success).toBe(false);
    }
    const totals=actuals(base,980,measurements.parse({...data,revenue:0,retention:0}));
    expect(totals).toMatchObject({revenue:-3600,retention:-90});
  });
});
