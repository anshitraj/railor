import { describe, expect, it } from "vitest";
import type { SnapshotDay } from "@railor/database";
import { destinationFor, originFor, ticketId } from "./collection-plan";
import { boardTickets, eastTickets, ukTickets, westTickets } from "@railor/core/guest-calculators";
import { browserProviders, guestTicket, guestTickets } from "./guest-plan";
import type { WindowRecord } from "./intraday";
import { fxScenarios, pricingWeek } from "./pricing-week";

const now=Date.parse("2026-04-08T12:30:00Z");
const ticket={from:"USD",to:"INR",amount:1000,profile:"personal"} as const;
const quote={providerSlug:"demo",providerName:"Synthetic",recipientAmount:100,fee:0,feeCurrency:"USD",
  rate:0.1,basis:"live_public",category:null,midMarketRate:null,sourceUrl:"https://example.invalid/rate?private=trim"};
const snapshots:SnapshotDay[]=Array.from({length:7},(_,i)=>({date:"2026-04-0"+(i+2),quotes:[quote]}));
const windowAt=(observedAt:string,payout:number):WindowRecord=>({
  id:"synthetic",slot:observedAt,signals:[],payload:{version:1,capturedAt:observedAt,origin:"US",destination:"IN",
    direction:"send",ticket,reference:null,rejected:0,rows:[{
      slug:"demo",name:"Synthetic",offer:"unmarked",product:"test",payIn:"Bank",payOut:"Bank",url:"https://example.invalid",
      observedAt,payout,fee:0,feeCurrency:"USD",rate:0.1,costBps:null,standardRate:null,standardFee:null,checkoutCredit:null,
      expiresAt:null,delivery:null,reason:null,
    }]},
});

describe("provider observations by UTC date",()=>{
  it("uses real daily records to complement intraday coverage without cherry-picking or mutating evidence",()=>{
    const early=windowAt("2026-04-08T08:00:00Z",120);
    const late=windowAt("2026-04-08T10:00:00Z",99);
    const result=pricingWeek(ticket,[late,early],snapshots,now);
    const series=result.series[0]!;
    expect(result.dates).toHaveLength(7);
    expect(Object.keys(series.days)).toHaveLength(7);
    expect(series.days["2026-04-08"]).toMatchObject({source:"intraday",payout:99});
    expect(series.days["2026-04-02"]).toMatchObject({source:"daily",url:"https://example.invalid/rate"});
    expect(snapshots.at(-1)!.quotes[0]!.recipientAmount).toBe(100);
  });
  it("preserves gaps and rejects future, off-route, modeled and private results",()=>{
    const wrong=windowAt("2026-04-03T09:00:00Z",101);
    wrong.payload.ticket={...ticket,amount:500};
    const result=pricingWeek(ticket,[wrong,windowAt("2026-04-08T17:00:00Z",200)],
      [{date:"2026-04-01",quotes:[quote]},{date:"2026-04-05",quotes:
        ["market_estimate","published","exact"].map(basis=>({...quote,basis}))},snapshots[1]!],now);
    expect(Object.keys(result.series[0]!.days)).toEqual(["2026-04-03"]);
    expect(result.series[0]!.days["2026-04-03"]!.source).toBe("daily");
  });
  it("maps each exact guest budget to its calculator and countries",()=>{
    expect(new Set(guestTickets.map(ticketId)).size).toBe(guestTickets.length);
    expect(originFor(guestTickets.find(t=>t.to==="GNF")!)).toBe("FR");
    expect(originFor({...ticket,from:"EUR"})).toBe("DE");
    for (const t of [...boardTickets,...eastTickets,...ukTickets,...westTickets]) {
      const candidate=guestTickets.find(g=>g.from===t.from && g.to===t.to && g.amount===t.amount)!;
      expect(guestTicket(candidate)).toBe(t.slug);
      expect(originFor(candidate)).toBe(t.origin);
      expect(destinationFor(candidate)).toBe(t.destination);
      expect(browserProviders.has(t.slug)).toBe(t.browser);
    }
  });
  it("keeps the latest seven distinct observation dates without moving old prices into this week",()=>{
    const old=Array.from({length:9},(_,i)=>({date:"2026-03-1"+i,quotes:[quote]}));
    const series=pricingWeek(ticket,[],[...old,...old,snapshots[4]!,
      {date:"2024-12-02",quotes:[quote]}],now).series[0]!;
    expect(Object.keys(series.days)).toEqual(["2026-04-06"]);
    expect(series.earlier.map(q=>q.stamp)).toEqual(old.slice(3).reverse().map(q=>q.date));
    expect(pricingWeek(ticket,[],old,now).series).toHaveLength(0);
  });
  it("models only missing dates with a benchmark on both days and leaves coverage unchanged",()=>{
    const anchor=windowAt("2026-04-08T08:00:00Z",100);
    const history={from:"USD",to:"INR",source:"fixture",sourceUrl:"https://example.invalid",note:"",
      start:"2026-04-02",end:"2026-04-08",points:[{date:"2026-04-02",rate:11},
        {date:"2026-04-03",rate:null},{date:"2026-04-08",rate:10}]};
    const week=pricingWeek(ticket,[anchor],[],now);
    const result=fxScenarios(ticket,week,history);
    expect(result[0]!.estimates[0]).toBeCloseTo(110);
    expect(result[0]!.estimates.slice(1)).toEqual(Array(6).fill(null));
    expect(Object.keys(week.series[0]!.days)).toEqual(["2026-04-08"]);
    expect(fxScenarios(ticket,week,{...history,to:"EUR"})).toEqual([]);
    expect(fxScenarios(ticket,week,{...history,points:history.points.slice(0,2)})).toEqual([]);
    expect(fxScenarios(ticket,pricingWeek(ticket,[],[snapshots[6]!],now),history)).toEqual([]);
    anchor.payload.rows[0]!.offer="intro";
    expect(fxScenarios(ticket,pricingWeek(ticket,[anchor],[],now),history)).toEqual([]);
  });
});
