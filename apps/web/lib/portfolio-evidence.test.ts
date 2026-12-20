import { it, expect } from "vitest";
import { HOUR } from "./collection-plan";
import { evaluateEvidence, type Terms } from "./portfolio-evidence";
import type { Observation, WindowRecord } from "./intraday";

const now=Date.parse("2026-03-10T15:28:00Z");
const ticket={from:"USD",to:"INR",amount:1000,profile:"personal"} as const;
const terms:Terms={...ticket,payIn:"Bank",payOut:"Bank",exclude:""};
const make=(i:number, patch:Partial<Observation>={}):WindowRecord=>{
  const slot=Math.floor(now/HOUR)*HOUR-i*HOUR;
  const observedAt=new Date(slot+5*60_000).toISOString();
  const rows=["alpha","beta"].map((slug,k):Observation=>({
    slug,name:slug,product:"retail",url:"https://example.invalid/",payIn:"Bank",payOut:"Bank",
    observedAt,eligibility:"documented",expiresAt:null,delivery:null,reason:null,
    offer:"unmarked",fee:10+k,feeCurrency:"USD",rate:90,payout:(990-k)*90,
    costBps:100+k*10,standardRate:null,standardFee:null,checkoutCredit:null,...(!k?patch:{}),
  }));
  return {slot:new Date(slot).toISOString(),id:String(i),signals:[],payload:{
    ticket,version:1,origin:"US",destination:"IN",direction:"send",rows,rejected:0,
    reference:{observedAt,source:"synthetic",rate:90},capturedAt:observedAt,
  }};
};
const history=[make(1),make(2)];
it("requires three distinct checks under the new cadence when a route becomes hourly",()=>{
  const euro={...terms,from:"EUR"};
  const windowAt=(i:number,schedule?:{every:number;offset:number})=>{
    const row=make(i);
    row.payload={...row.payload,ticket:{...ticket,from:"EUR"},origin:"DE",schedule,
      rows:row.payload.rows.map(q=>({...q,feeCurrency:"EUR"}))};
    return row;
  };
  const hourly={every:1,offset:0};
  const latest=[windowAt(0,hourly),windowAt(1,hourly)];
  for(const other of [windowAt(7),windowAt(7,{every:6,offset:2}),windowAt(1,hourly)]){
    expect(evaluateEvidence(euro,[...latest,other],now)).toMatchObject({repeats:2,reason:expect.stringContaining("three")});
  }
  expect(evaluateEvidence(euro,[...latest,windowAt(2,hourly)],now)).toMatchObject({repeats:3,reason:""});
});
it("uses the first quote deadline or scheduled refresh, whichever comes first",()=>{
  const expiresAt=new Date(now+5_000).toISOString();
  const records=[make(0,{expiresAt}),...history];
  expect(evaluateEvidence(terms,records,now).checkBy).toBe(now+5_000);
  expect(evaluateEvidence(terms,records,now+5_000).reason).toBeTruthy();
  const hour=(Math.floor(now/HOUR)+1)*HOUR;
  expect(evaluateEvidence(terms,[make(0),...history],now).checkBy).toBe(hour);
  expect(evaluateEvidence(terms,[make(0),...history],hour).checkBy).toBeNull();
});
it("requires matching checks and never fills the latest gap with an older quote",()=>{
  expect(evaluateEvidence(terms,[...history,make(0)],now)).toMatchObject({reason:"",repeats:3});
  expect(evaluateEvidence(terms,history,now).reason).toMatch(/latest/);
  expect(evaluateEvidence(terms,[make(0,{eligibility:"unconfirmed"}),...history],now))
    .toMatchObject({peers:[{slug:"beta"}],reason:"Waiting for comparable quotes"});
  for(const patch of [{reason:"Incomplete"}, {expiresAt:new Date(now-100).toISOString()},
      {eligibility:"unconfirmed"},{payIn:"Wallet"},{offer:"intro"},{payout:90001},
      {fee:99},{url:"http://example.invalid"}] as Partial<Observation>[]) {
    expect(evaluateEvidence(terms,[make(0,patch),...history,make(3)],now).reason).toBeTruthy();
  }
});
it("excludes own quotes, changes in products, skipped slots, duplicates and different profiles",()=>{
  const list=[make(0),...history];
  expect(evaluateEvidence({...terms,exclude:"beta"},list,now).reason).toBeTruthy();
  expect(evaluateEvidence({...terms,profile:"business"},list,now).reason).toBeTruthy();
  expect(evaluateEvidence(terms,[make(0),make(1,{product:"wire"}),make(2),make(3)],now).reason).toBeTruthy();
  expect(evaluateEvidence(terms,[make(0),make(2),make(3),make(3)],now).reason).toBeTruthy();
});
