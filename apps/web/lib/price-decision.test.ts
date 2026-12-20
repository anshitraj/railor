import { describe, expect, it } from "vitest";
import type { Observation, WindowRecord } from "./intraday";
import { decisionKey, decisionLog, decisionSummary, modelPrice, proposalGate, recordDecision } from "./price-decision";

const time="2026-01-08T12:05:00Z";
const target:Observation={
  name:"Example",slug:"example",product:"sample",url:"https://example.invalid/offer",observedAt:time,expiresAt:null,
  payIn:"Bank",payOut:"Bank",delivery:null,offer:"unmarked",payout:905,fee:3,feeCurrency:"USD",rate:.907,
  costBps:50,standardRate:null,standardFee:null,checkoutCredit:null,reason:null,
};
const record:WindowRecord={
  id:"test-1",slot:time,signals:[],
  payload:{version:1,origin:"US",destination:"DE",direction:"send",capturedAt:time,
    ticket:{from:"USD",to:"EUR",profile:"personal",amount:1000},reference:null,rows:[target],rejected:0},
};
const inputs={payout:"900",funding:"0.8",contribution:"10",floor:"3.75",volume:"100"};
const at=Date.parse(time);
function checked(patch:Partial<Observation>={},peerPatch:Partial<Observation>={}){
  const valid:Observation={...target,rate:905/997,eligibility:"documented",costBps:55};
  const current={...valid,...patch};
  const peer={...valid,slug:"competitor",name:"Competitor",...peerPatch};
  const capture:WindowRecord={...record,slot:"2026-01-08T12:00:00Z",payload:{...record.payload,
    reference:{rate:0.91,observedAt:time,source:"Synthetic"},rows:[current,peer]}};
  return {capture,current};
}

describe("Price decisions",()=>{
  it("allows exact equality and rounds break-even volume up",()=>{
    expect(modelPrice(inputs,target,"EUR")).toMatchObject({
      remaining:3.75,canPropose:true,monthly:625,extraTransfers:"167",limit:905,extraPayout:5,
    });
  });
  it("enforces the floor before display rounding, including fractional cents",()=>{
    const tight={...inputs,floor:"3.750001"};
    expect(modelPrice(tight,target,"EUR")).toMatchObject({limit:904.99,status:"Below floor",canPropose:false});
    expect(recordDecision(record,target,tight,"Propose match","Sample")).toBeNull();
    expect(recordDecision(record,target,tight,"Hold price","Sample")?.action).toBe("Hold price");
  });
  it("treats a lower competing quote as a hold and never recommends a price cut",()=>{
    expect(modelPrice({...inputs,payout:"906"},target,"EUR")).toMatchObject({
      remaining:10,monthly:0,canPropose:false,extraTransfers:"0",status:"Already competitive",
    });
  });
  it("does not invent break-even for a loss or zero contribution",()=>{
    for(const contribution of ["6.25","6"]) {
      expect(modelPrice({...inputs,contribution},target,"EUR")).toMatchObject({
        extraTransfers:null,status:"Below floor",canPropose:false,
      });
    }
  });
  it("keeps promotional prices outside proposals even if affordable",()=>{
    for(const offer of ["intro","discount"] as const) {
      expect(modelPrice(inputs,{...target,offer},"EUR")).toMatchObject({canPropose:false,status:"Check promotion"});
      expect(recordDecision(record,{...target,offer},inputs,"Propose match","Sample")).toBeNull();
    }
  });
  it("respects destination precision and rejects invalid numbers and missing economics",()=>{
    expect(modelPrice(inputs,{...target,payout:905.005},"EUR")).toMatchObject({extraPayout:5.01,canPropose:false});
    expect(modelPrice({...inputs,payout:"900.01"},target,"JPY")).toBeNull();
    expect(modelPrice({...inputs,floor:"3.750001"},target,"JPY")?.limit).toBe(904);
    for (const change of [{payout:"900.001"},{funding:"0"},{volume:"1.1"},{volume:"45."},{volume:"0"},
      {volume:"1000000000"},{payout:"1e9"},{floor:""},{floor:"-1"},{contribution:"Infinity"}]) {
      expect(modelPrice({...inputs,...change},target,"EUR")).toBeNull();
    }
    expect(modelPrice(inputs,{...target,reason:"Incomplete"},"EUR")).toBeNull();
  });
  it("saves decisions with a rationale and scoped history without exporting raw observations",()=>{
    expect(recordDecision(record,target,inputs,"Hold price","  ")).toBeNull();
    const {capture,current}=checked();
    const d=recordDecision(capture,current,inputs,"Propose match"," Pilot review ",at)!;
    expect(d.reason).toBe("Pilot review");
    const summary=decisionSummary(d);
    expect(summary).toContain(record.id);
    expect(summary).toContain("625.00 USD");
    expect(summary).not.toContain(target.url);
    expect(summary).not.toContain("905.00 EUR");
    expect(summary).not.toContain("0.907");
    expect(decisionKey("workspace-1:user")).not.toBe(decisionKey("workspace-2:user"));
    expect(decisionLog("invalid")).toEqual([]);
    expect(decisionLog(JSON.stringify([{...d,saved:"n/a"},null,d]))).toEqual([d]);
    expect(decisionLog(JSON.stringify(Array(33).fill(d)))).toHaveLength(30);
  });
  it("requires a reconciled, eligible pair with current observations for manual proposals",()=>{
    for(const patch of [{eligibility:"unconfirmed"},{fee:4},{payIn:"Card"},{offer:"intro"},
      {payout:911,rate:911/997,costBps:-11},{observedAt:"2026-01-08T11:00:00Z"},
      {expiresAt:time},{expiresAt:"invalid"},{slug:"competitor"}] satisfies Partial<Observation>[]) {
      const {capture,current}=checked(patch);
      expect(recordDecision(capture,current,inputs,"Propose match","Sample",at)).toBeNull();
      expect(recordDecision(capture,current,inputs,"Investigate","Sample",at)).toBeTruthy();
      expect(recordDecision(capture,current,inputs,"Hold price","Sample",at)).toBeTruthy();
    }
    const {capture,current}=checked({}, {eligibility:"unconfirmed"});
    expect(proposalGate(capture,current,at).issue).toMatch(/eligible/);
  });
  it("caps the review deadline at the next check and either side’s expiry",()=>{
    const {capture,current}=checked();
    expect(proposalGate(capture,current,at).reviewBefore).toBe("2026-01-08T13:00:00.000Z");
    expect(proposalGate(capture,current,at+3_600_000).issue).toMatch(/latest/);
    capture.payload.rows[1]!.expiresAt="2026-01-08T12:40:00Z";
    expect(proposalGate(capture,current,at).reviewBefore).toBe("2026-01-08T12:40:00.000Z");
    current.expiresAt="2026-01-08T12:10:00Z";
    expect(proposalGate(capture,current,at).reviewBefore).toBe("2026-01-08T12:10:00.000Z");
  });
});
