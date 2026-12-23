import { beforeEach,afterEach,describe,it,expect,vi } from "vitest";
import { comparisonSnapshot,dailyComparison } from "./comparison-feed";
import { HOUR } from "./collection-plan";
const limit=vi.hoisted(()=>vi.fn());
vi.mock("server-only",()=>({}));
vi.mock("./rate-limit",()=>({consumeLimit:limit}));
vi.mock("./cache",()=>({cached:(_k:string,_ms:number,fn:()=>unknown)=>fn()}));
const t={from:"USD",to:"INR",profile:"personal",amount:1000} as const;
const now=Date.parse("2026-03-07T14:00:00Z");
const offer={provider:{name:"Example",slug:"example"},fee:5,exchangeRate:2,receiveAmount:1990,firstTransfer:{fee:0}};
const data={query:{from:t.from,to:t.to,amount:1000},midMarket:{rate:2,asOf:new Date(now).toISOString()},
 collectedAt:new Date(now-HOUR).toISOString(),quotes:[offer]};
describe("optional daily comparison",()=>{
 beforeEach(()=>{limit.mockReset().mockResolvedValue(true);vi.stubEnv("SENDMONEYCOMPARE_API_KEY","synthetic")});
 afterEach(()=>vi.unstubAllEnvs());
 it("separates normalized observations from promotion data and drops conflicting rows",()=>{
   expect(comparisonSnapshot(t,data,now)?.rows).toEqual([{slug:"example",name:"Example",fee:5,rate:2,payout:1990}]);
   expect(comparisonSnapshot(t,{...data,quotes:[offer,offer]},now)).toBeNull();
   expect(comparisonSnapshot(t,{...data,quotes:[{...offer,fee:10}]},now)).toBeNull();
   expect(comparisonSnapshot({...t,amount:200},data,now)).toBeNull();
   expect(comparisonSnapshot(t,data,now+23*HOUR)).toBeNull();
   expect(comparisonSnapshot(t,data,now-2*HOUR)).toBeNull();
 });
 it("skips calls for missing keys, business, country exceptions or exhausted limits",async()=>{
   const read=vi.fn().mockResolvedValue(data);
   await dailyComparison({...t,profile:"business"},now,read);
   await dailyComparison({...t,from:"GBP",to:"USD",amount:200},now,read);
   expect(limit).not.toHaveBeenCalled();
   limit.mockResolvedValueOnce(true).mockResolvedValueOnce(false);
   expect(await dailyComparison(t,now,read)).toBeNull();
   expect(limit).toHaveBeenLastCalledWith("smc-free","global",90,24*HOUR);
   vi.stubEnv("SENDMONEYCOMPARE_API_KEY","");
   await dailyComparison(t,now,read);
   expect(read).not.toHaveBeenCalled();
 });
 it("requires both reservations and contains upstream failures",async()=>{
   const read=vi.fn().mockResolvedValueOnce(data).mockRejectedValueOnce(Error("simulated"));
   expect((await dailyComparison(t,now,read))?.rows).toHaveLength(1);
   expect(limit).toHaveBeenCalledTimes(2);
   expect(await dailyComparison(t,now,read)).toBeNull();
 });
});
