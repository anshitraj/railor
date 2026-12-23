import { describe, expect, it } from "vitest";
import { summarize } from "./fx-insights";
import { backtest, frequentPeers, marketBenchmarks, marketSnapshot, positionLimits, scenario, type Source } from "./market-benchmark";
import type { ProviderHistory } from "./provider-history";
import { snapshotRows } from "../components/fx/market-export";

const quote = (slug:string, recipientAmount:number, basis: Source="live_public") => ({
  providerSlug:slug, providerName:slug, fee:1, feeCurrency:"GBP", rate:1,
  category:"transfer", midMarketRate:1, sourceUrl:"https://example.invalid/"+slug, recipientAmount, basis,
});
const day = (num:number, midMarket:number|null, ...quotes:ReturnType<typeof quote>[]) => ({
  date:"2026-01-0"+num, midMarket, midMarketRate:midMarket===null ? null : midMarket/1000, quotes,
});
const history = (...days:ProviderHistory["days"]):ProviderHistory => ({
  from:"GBP",to:"USD",amount:1000,requested:1000,days,profile:"personal",recordedDays:days.length,
  amounts:[1000],reference:{source:"Sample",sourceUrl:"https://example.invalid/"},
});
const base=history(day(1,1000,quote("a",990),quote("b",985),quote("old",995)),
  day(2,1100,quote("b",1094.5),quote("a",1089),quote("new",1099),quote("fee",1100,"published")));
const report=summarize(base,"live_public");
const latest=marketSnapshot(report)!;

describe("competitive pricing",()=>{
  it("selects frequent current peers, keeps aliases together and measures complete coverage",()=>{
    const mixed=history(day(1,1000,quote("market:A",990),quote("b",985),quote("c",992)),
      day(2,1000,quote("a",988),quote("b",985),quote("c",993),quote("z",999)));
    const index=summarize(mixed,"live_public");
    expect(frequentPeers(index)).toEqual(["a","b","c"]);
    expect(marketSnapshot(index)).toMatchObject({fullPeerDays:1,matched:3});
    expect(marketSnapshot(index,new Set(["z"]))?.fullPeerDays).toBe(2);
  });
  it("separates FX from relative pricing with exact payout reconciliation",()=>{
    const a=latest.rows.find(q=>q.slug==="a")!;
    const b=latest.rows.find(q=>q.slug==="b")!;
    expect(a.move).toEqual({ fx:99, relative:0, delta:99, changeBps:0 });
    expect(b.move).toEqual({ fx:98.5, relative:11, delta:109.5, changeBps:-100 });
    expect(b.rankChange).toBe(1);
    expect(a.rankChange).toBe(-1);
    expect(latest.rows[0]).toMatchObject({slug:"new",rank:1,rankChange:null,move:null});
    expect(latest).toMatchObject({matched:2,comparableDays:2,medianPayout:1094.5,medianGapBps:50});
  });
  it("keeps fee schedules out of quote benchmarks, including on the combined API",()=>{
    expect(marketSnapshot(summarize(base,"both"))).toBeNull();
    expect(marketBenchmarks(base,"both")).toMatchObject([
      {basis:"live_public", leaders:["new"],providerCount:3,largestCostMove:{slug:"b",changeBps:-100}},
      {basis:"published",leaders:[],providerCount:1,medianPayout:null},
    ]);
    expect(marketBenchmarks(base,"published")).toHaveLength(1);
  });
  it("skips days with a changed source when replaying a fixed peer set",()=>{
    const mixed=history(day(1,1000,quote("a",980,"published"),quote("b",985,"published")),
      day(2,1000,quote("a",980),quote("b",985)));
    const series=summarize(mixed,"both");
    const book=marketSnapshot(series)!;
    expect(book).toMatchObject({fullPeerDays:1,comparableDays:1,priorDate:null,matched:0});
    expect(backtest(series,book,book.rows,980,985)).toMatchObject({days:0,excluded:1});
  });
  it("uses the alert formula for fees and relative FX when both daily payouts reconcile",()=>{
    const sample=history(day(1,1000,{...quote("a",990),fee:10},quote("b",990)),
      day(2,1100,{...quote("a",1067.22),fee:20,rate:1.089},quote("b",1089)));
    const book=marketSnapshot(summarize(sample,"live_public"))!;
    expect(book.rows.find(q=>q.slug==="b")?.components).toBeNull();
    const a=book.rows.find(q=>q.slug==="a")!;
    expect(a.move?.changeBps).toBe(198);
    expect(a.components).toEqual({feeBps:99,fxBps:99});
    expect(marketBenchmarks(sample,"both")[0]?.largestCostMove).toEqual({
      slug:"a",changeBps:198,components:a.components,
    });
  });
  it("withholds the fee split when a host, fee currency or reconciliation changes",()=>{
    const before=day(1,1000,{...quote("a",990),fee:10},quote("b",990));
    for(const patch of [{sourceUrl:"https://another.invalid/a"},{feeCurrency:"USD"},{fee:0},{rate:0.5}]){
      const now=day(2,1000,{...quote("a",980),fee:20,...patch},quote("b",990));
      const a=marketSnapshot(summarize(history(before,now),"live_public"))!.rows.find(q=>q.slug==="a")!;
      expect(a.move?.changeBps).toBe(100);
      expect(a.components).toBeNull();
    }
  });
  it("does not bridge date gaps or claim a lone price leads",()=>{
    const book=marketSnapshot(summarize(history(base.days[0]!,day(2,null),day(3,1000,quote("a",980)),day(4,null)),"live_public"))!;
    expect(book).toMatchObject({missingDays:1,priorDate:null,medianPayout:null,comparableDays:1});
    expect(book.rows[0]).toMatchObject({rank:null,move:null,gap:null});
    expect(marketSnapshot(summarize(history(day(1,null)),"both"))).toBeNull();
  });
  it("requires a reference for costs, counts ties and ignores duplicate provider aliases",()=>{
    const book=marketSnapshot(summarize(history(base.days[0]!,
      day(2,null,quote("a",980),quote("b",980),quote("market:A",900),quote("c",920))),"live_public"))!;
    expect(book.rows.map(r=>r.rank)).toEqual([1,1,3]);
    expect(book.rows.every(q=>q.move===null && q.bps===null)).toBe(true);
    expect(book.medianGapBps).toBeNull();
  });
  it("uses the same selected peers for market statistics and export",()=>{
    const selected=marketSnapshot(report,new Set(["new"]))!;
    expect(selected.rows.map(q=>q.slug)).toEqual(["b","a"]);
    expect(selected.medianPayout).toBe(1091.75);
    const csv=snapshotRows(base,selected);
    expect(csv[1]).toHaveLength(csv[0]!.length);
    expect(csv[1]!.slice(-5)).toEqual([985,1,"GBP",1,"https://example.invalid/b"]);
    expect(csv).toHaveLength(3);
    expect(csv.flat()).not.toContain("new");
    expect(csv.flat()).toContain("https://example.invalid/a");
  });
  it("keeps missing dates out of the fixed-peer replay and includes ties",()=>{
    const stable=latest.rows.filter(p=>p.slug!=="new");
    expect(backtest(report,latest,stable,1078,1089)).toMatchObject({days:1,ledBefore:0,ledAfter:1});
    expect(backtest(report,latest,latest.rows,1078,1089)?.days).toBe(0);
    expect(backtest(report,{...latest,reference:null},stable,1078,1089)).toBeNull();
  });
});

describe("unit economics",()=>{
  it("matches the best affordable position without spending extra, including a tie",()=>{
    const peers=latest.rows;
    expect(positionLimits(1090,peers,{fundingRate:2,contribution:6},3))
      .toEqual({hold:1089,cap:1096,affordable:{payout:1094.5,rank:2}});
    expect(positionLimits(1094.5,peers,{fundingRate:2,contribution:6},4))
      .toEqual({hold:1094.5,cap:1098.5,affordable:{payout:1094.5,rank:2}});
    expect(positionLimits(1090,peers,{fundingRate:1.999,contribution:2},3))
      .toEqual({hold:1089,cap:1088,affordable:{payout:1088,rank:4}});
    expect(positionLimits(1080,peers,{contribution:1},0)).toEqual({hold:null,cap:null,affordable:null});
    expect(positionLimits(10,peers,{fundingRate:10,contribution:1},4)?.affordable).toBeNull();
  });
  it("derives an 80% historical target from fully matched days and omits a short sample",()=>{
    const sample=history(...Array.from({length:9},(_,i)=>day(i+1,1000,quote("a",970+i),quote("b",955))));
    const series=summarize(sample,"live_public");
    const book=marketSnapshot(series)!;
    const result=backtest(series,book,book.rows,970,976)!;
    expect(result).toMatchObject({days:8,ledBefore:1,ledAfter:7,leadPayout:976,required:7,excluded:0});
    expect(result.audit).toHaveLength(8);
    expect(backtest(report,latest,latest.rows,1078,1089)).toMatchObject({leadPayout:null,excluded:1});
  });
  it("computes the incremental funding and break-even transaction count in the sending currency",()=>{
    const model=scenario(1089,1099,latest.rows,{fundingRate:2,contribution:8,volume:1000})!;
    expect(model).toMatchObject({beforeRank:3,afterRank:1,increment:10,cost:5,monthlyCost:5000,after:3,extraTransfers:1667});
    expect(model.lift).toBeCloseTo(5/3);
  });
  it("never extrapolates volume when contribution is zero or negative",()=>{
    for(const contribution of [3,5]) {
      expect(scenario(100,110,latest.rows,{fundingRate:2,contribution,volume:10})).toMatchObject({lift:null,extraTransfers:null});
    }
  });
  it("handles a smaller payout, missing inputs, invalid rates and sparse peers",()=>{
    expect(scenario(1000,990,latest.rows,{fundingRate:2,contribution:5,volume:10})).toMatchObject({cost:-5,monthlyCost:-50,after:10,lift:null});
    expect(scenario(1000,990,latest.rows,{fundingRate:0})).toMatchObject({cost:null,monthlyCost:null,after:null});
    expect(scenario(1000,990,latest.rows.slice(1,2),{})).toBeNull();
    expect(scenario(1000,0,latest.rows,{})).toBeNull();
  });
});
