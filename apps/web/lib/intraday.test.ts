import { describe,expect,it,vi } from "vitest";
import type { PriceCheckResult,PriceRow } from "@railor/core";
import { dueTickets,HOUR,legacyPlan,planned,schedule,ticketId, type Ticket } from "./collection-plan";
import { capture,detectSignals,matchedGroups,pairHistory,rail,type Capture } from "./intraday";
import { permittedWindows,windowQuery } from "./window-access";
vi.mock("server-only",()=>({}));
const now=Date.parse("2026-01-12T15:05:00Z");
const route:Ticket={from:"USD",to:"EUR",profile:"personal",amount:1000};
const iso=(ms=now)=>new Date(ms).toISOString();
const quote=(name:string,payout:number,overrides:Partial<PriceRow>={}):PriceRow=>({
  providerSlug:name,providerName:name,basis:"live_public",recipientAmount:payout,rate:1,
  product:{id:"retail",label:"Synthetic transfer"},
  feeAmount:Math.max(0,1000-payout),feeCurrency:"USD",delivery:null,source:{url:"https://example.invalid/calculator?test=1",label:"sample"},
  notes:[],observedAt:iso(),totalCostPct:null,costComplete:true,partial:false,
  observedMethods:{payIn:"Bank account",payOut:"BANK_DEPOSIT"},...overrides,
});
const result=(...rows:PriceRow[]):PriceCheckResult=>({
  input:{sourceCurrency:"USD",destinationCurrency:"EUR",destinationCountry:"DE",amount:1000,
    context:{country:"US",profile:"personal",direction:"send",purpose:"personal"}},
  rows,reference:{rate:1,source:"sample reference",observedAt:iso()},unavailable:[],generatedAt:iso(),
});
const today=capture(route,result(quote("a",990),quote("b",982)),now);
const yesterday={...today,capturedAt:iso(now-HOUR),reference:{...today.reference!,observedAt:iso(now-HOUR)},
  rows:today.rows.map(q=>({...q,payout:q.payout+2,fee:q.fee!-2,costBps:q.costBps!-20,observedAt:iso(now-HOUR)}))};

describe("scheduled collection",()=>{
  it("covers each scheduled transaction at the correct cadence without duplication",()=>{
    const all=Array.from({length:24},(_,i)=>dueTickets(i)).flat().map(ticketId);
    expect(schedule).toHaveLength(140);
    expect(all).toHaveLength(840);
    for (const from of ["USD","GBP","EUR","AED","CAD"]) {
      for (const profile of ["personal","business"] as const) {
        const key = {from,to:"INR",profile,amount:from==="AED"?5000:1000};
        const secondary = {...key,amount:profile==="personal"?200:10000};
        expect(planned(key)).toMatchObject({every:1,offset:0});
        expect(planned(secondary)).toMatchObject({every:6});
        if (["EUR","AED","CAD"].includes(from)) {
          expect(legacyPlan(key)).toMatchObject({every:6});
          expect(legacyPlan(secondary)).toBeNull();
        }
      }
    }
    expect(new Set(schedule.map(s=>ticketId(s.ticket))).size).toBe(schedule.length);
    for(const s of schedule) expect(all.filter(k=>k===ticketId(s.ticket))).toHaveLength(24/s.every);
    expect(dueTickets(22)).toContainEqual(route);
    expect(windowQuery.safeParse({...route,amount:"1099"}).success).toBe(false);
    expect(windowQuery.safeParse({...route,hours:"96"}).success).toBe(false);
    expect(windowQuery.safeParse({...route,hours:"168"}).success).toBe(true);
  });
  it("rejects wrong scope, private and expired quotes and strips URL parameters",()=>{
    expect(()=>capture({...route,amount:999},result(),now)).toThrow();
    const c=capture(route,result(quote("a",990),quote("b",990,{basis:"exact"}),quote("c",982,{basis:"market_estimate"}),
      quote("d",985,{basis:"published"}),quote("e",991,{observedAt:iso(now-HOUR)}),quote("f",983,{senderCountry:"AU"}),
      quote("g",980,{expiresAt:iso(now-1)}),quote("h",99000),quote("i",970,{side:"recipient"}),
      quote("j",980,{rateSource:{label:"sample",url:"https://example.invalid/",observedAt:iso(now-HOUR)}})),now);
    expect(c.rows).toHaveLength(1);
    expect(c.rows[0]!.url).toBe("https://example.invalid/calculator");
    expect(c.rejected).toBe(6);
  });
  it("retains priced public quotes when eligibility is unknown but rejects documented exclusions",()=>{
    const unknown={status:"unconfirmed",priceApplicable:false} as NonNullable<PriceRow["profileAssessment"]>;
    const open={profileAssessment:unknown,partial:true};
    const c=capture(route,result(quote("wise",990,open),quote("ria",989,open),
      quote("unsupported",999,{profileAssessment:{...unknown,status:"not_supported"}}),
      quote("excluded",999,{profileAssessment:{...unknown,status:"documented"}}),
      quote("missing",985,{...open,costComplete:false})),now);
    expect(c.rejected).toBe(2);
    expect(c.rows[0]).toMatchObject({eligibility:"unconfirmed",reason:null});
    expect(c.rows[2]!.reason).toBe("Incomplete price");
    expect(matchedGroups(c.rows).map(g=>g.map(q=>q.slug))).toEqual([["wise","ria"]]);
  });
  it("separates welcome, discount, ambiguous, incomplete, and method cohorts",()=>{
    const offer={kind:"first_transfer" as const,displayUntil:iso(now+HOUR),fundingMethod:"Bank",payoutMethod:"Bank",standardRate:1,standardFee:5};
    const c=capture(route,result(quote("a",990),quote("b",993),quote("c",991,{publicOffer:offer}),
      quote("d",986,{observedMethods:{payIn:"Debit card",payOut:"Bank deposit"}}),
      quote("e",983,{feeItems:[{label:"Discount",amount:-1}]}),quote("f",975,{feeAmount:null}),
      quote("g",967,{observedMethods:undefined,fundingLabel:"Bank account",paymentMethods:["local_bank"]}),
      quote("h",970,{costComplete:false,partial:true})),now);
    expect(rail("Bank or card")).toBe("Unknown");
    expect(matchedGroups(c.rows).map(g=>g.map(q=>q.slug))).toEqual([["b","a"]]);
    expect(c.rows[2]).toMatchObject({standardFee:5,standardRate:1,offer:"intro",expiresAt:offer.displayUntil});
    expect(c.rows[4]!.offer).toBe("discount");
    expect(c.rows[5]!.reason).toBe("Fee unknown");
    expect(c.rows[6]!.reason).toBe("Method unknown");
    expect(c.rows[6]!.payIn).toBe("Unknown");
    expect(c.rows[7]!.reason).toBe("Incomplete price");
    expect(matchedGroups([...today.rows,today.rows[0]!])).toEqual([]);
  });
  it("keeps public quotes but never times an intraday move against a just-fetched daily rate",()=>{
    const input=result(quote("a",990),quote("b",982));
    const source="Daily reference calculated from Example, 12 Jan";
    input.reference!.source=source;
    const daily=capture(route,input,now);
    expect(daily.reference).toBeNull();
    expect(daily.rows).toHaveLength(2);
    expect(daily.rows.every(row=>row.reason==="Reference missing" && row.costBps===null)).toBe(true);
    const historical=(c:Capture)=>({...c,reference:{...c.reference!,source}});
    expect(detectSignals(historical(yesterday),historical(today))).toEqual([]);
  });
  it("isolates cost changes from reference movement, skips gaps, method switches and stale repeats",()=>{
    expect(detectSignals(yesterday,today)[0]).toMatchObject({kind:"cost",changeBps:20});
    expect(detectSignals(today,today)).toEqual([]);
    expect(detectSignals({...yesterday,capturedAt:iso(now-2*HOUR)},today)).toEqual([]);
    expect(detectSignals(yesterday,{...today,rows:today.rows.map(q=>({...q,payOut:"Cash"}))})).toEqual([]);
    const scaled={...today,reference:{...today.reference!,rate:1.05},rows:yesterday.rows.map(q=>({...q,payout:q.payout*1.05,observedAt:iso()}))};
    expect(detectSignals(yesterday,scaled)).toEqual([]);
    expect(detectSignals(yesterday,{...today,reference:null})).toEqual([]);
  });
  it("does not infer matches or moves from missing or malformed historical fields",()=>{
    for(const patch of [
      {fee:null},{fee:-1},{feeCurrency:null},{rate:0},{payout:0},{checkoutCredit:-1},
      {product:""},{product:" \t "},{slug:" MARKET:copy "},
      {costBps:null},{costBps:5.2},{costBps:7000},{payIn:"Bank or card" as const},
    ]) {
      const previous={...yesterday,rows:yesterday.rows.map(row=>({...row,...patch}))} as Capture;
      const current={...today,rows:today.rows.map(row=>({...row,...patch}))} as Capture;
      expect(matchedGroups(current.rows)).toEqual([]);
      expect(detectSignals(previous,current)).toEqual([]);
    }
  });
  it("identifies newly detected promotions separately from ordinary moves",()=>{
    const changed=detectSignals(yesterday,{...today,rows:[{...today.rows[0]!,offer:"intro"}]});
    expect(changed).toMatchObject([{kind:"promotion_seen",changeBps:null,offer:"intro",product:"retail"}]);
  });
  it("holds a named pair fixed through rank changes, leaves gaps and separates ties from wins",()=>{
    const [a,b]=today.rows;
    const windows=[today,{...today,rows:[{...b!,payout:993},a!]},
      {...today,rows:[a!,{...b!,payout:990.001}]},{...today,rows:[a!,{...b!,product:"different"}]},
      {...today,rows:[a!,{...b!,offer:"discount"}]},{...today,reference:{...today.reference!,source:"changed"}}] satisfies Capture[];
    const records=new Map(windows.map((payload,i)=>[i,{id:String(i),slot:iso(),payload,signals:[]}]));
    const pair=pairHistory([0,1,2,3,4,5,6],records,today,a!,b!);
    expect(pair).toMatchObject({wins:1,ties:1,losses:1});
    expect(pair.points.map(p=>p?.gap??null)).toEqual([8,-3,0,null,null,null,null]);
    expect(pairHistory([0],records,today,a!,a!).valid).toHaveLength(0);
  });
  it("permits only contracted customer, time, product and host, omitting unlicensed benchmarks",()=>{
    const grant={organization:"team",provider:"a",host:"example.invalid",profile:"personal",from:"USD",to:"EUR",
      product:"",startsAt:iso(now-HOUR),expiresAt:iso(now+HOUR)};
    // A captured calculator result without an identified product remains
    // available to an exact grant, but cannot support a ranked comparison.
    const unnamed=capture(route,result(quote("a",990,{product:undefined}),quote("b",982)),now);
    expect(unnamed.rows[0]?.product).toBe("");
    expect(matchedGroups(unnamed.rows)).toEqual([]);
    const windows=[{id:"sample",slot:iso(),payload:unnamed,signals:[]}];
    for(const g of [{...grant,product:"other"},{...grant,host:"wrong.test"},{...grant,expiresAt:iso()},{...grant,organization:"another"},
      {...grant,profile:"business"},{...grant,from:"GBP"},{...grant,to:"JPY"},
      {...grant,origin:"GB"},{...grant,destination:"FR"},{...grant,amount:500},{...grant,offer:"intro"},{...grant,payIn:"Cash"},
      {...grant,payOut:"Wallet"},{...grant,typo:"reject unknown scope"}])
      expect(permittedWindows(windows,"team",now,JSON.stringify([g]))).toEqual([]);
    expect(permittedWindows(windows,"team",now,undefined)).toEqual([]);
    expect(permittedWindows([{...windows[0]!,payload:{...unnamed,capturedAt:iso(now-2*HOUR)}}],"team",now,JSON.stringify([grant]))).toEqual([]);
    expect(permittedWindows([{...windows[0]!,payload:{...unnamed,rows:unnamed.rows.map(q=>({...q,observedAt:iso(now+HOUR)}))}}],
      "team",now,JSON.stringify([grant]))).toEqual([]);
    const delivered=permittedWindows(windows,"team",now,JSON.stringify([grant]));
    expect(delivered[0]!.quotes).toMatchObject([{slug:"a",costBps:null,reference:null}]);
    expect(permittedWindows(windows,"team",now,JSON.stringify([{...grant,referenceSource:"sample reference"}]))[0]!.quotes[0]!.costBps).toBe(100);
  });
});
