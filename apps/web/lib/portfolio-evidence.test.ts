import { it, expect } from "vitest";
import { compareCheckout } from "./quote-crosscheck";
import { summarizeTicket } from "./pricing-brief";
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
it("cross-checks all price components only for simultaneous like-for-like observations",()=>{
  const record=make(0);
  const q=record.payload.rows[0]!;
  const example={terms:true,when:q.observedAt.slice(0,19),rate:"90",payout:"89100",fee:"10"};
  expect(compareCheckout(record,q,example)).toMatchObject({matched:true});
  expect(compareCheckout(record,q,{...example,payout:"89,100.00"})).toMatchObject({matched:true});
  expect(compareCheckout(record,q,{...example,payout:"891,00"})).toHaveProperty("error");
  expect(compareCheckout(record,q,{...example,payout:"89099"})).toMatchObject({matched:false,payoutGap:-1});
  expect(compareCheckout(record,q,{...example,fee:"0"})).toMatchObject({matched:false,feeGap:-10});
  expect(compareCheckout(record,q,{...example,rate:"89.9"})).toMatchObject({matched:false});
  for(const invalid of [{terms:false},{when:"2026-03-10T15:11"},{rate:"Infinity"},{payout:"0"}])
    expect(compareCheckout(record,q,{...example,...invalid})).toHaveProperty("error");
  expect(compareCheckout(record,{...q,offer:"intro"},example)).toHaveProperty("error");
});
it("summarizes bank evidence without disclosing individual quotes or accepting stale slots",()=>{
  const data=[make(0),...history];
  const result=summarizeTicket(ticket,data,now);
  expect(result).toMatchObject({ready:true,peers:2,seen:2,repeats:3});
  expect(JSON.stringify(result)).not.toContain("alpha");
  expect(evaluateEvidence(terms,data,now).prior?.costs.map(p=>p.slug)).toEqual(["alpha","beta"]);
  expect(summarizeTicket(ticket,[make(0,{payOut:"Unknown"}),...history],now))
    .toMatchObject({ready:false,peers:1,reason:"Payment method missing"});
  expect(summarizeTicket(ticket,[make(0,{offer:"intro"}),...history],now))
    .toMatchObject({ready:false,peers:1,reason:"Promotional terms"});
  expect(summarizeTicket(ticket,data,now+HOUR)).toMatchObject({ready:false,peers:0});
  expect(summarizeTicket({...ticket,profile:"business"},data,now)).toMatchObject({ready:false,seen:0});
});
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
