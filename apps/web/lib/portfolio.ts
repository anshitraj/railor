import { z } from "zod";
import { planned, ticketId } from "./collection-plan";
import { decimals } from "./price-decision";
import type { Evidence, Terms } from "./portfolio-evidence";

export const methods=["Bank","Debit card","Credit card","Card","Cash","Wallet","Balance","UPI"] as const;
const decimal=(places:number, max:number, min=0)=>z.number().finite().min(min).max(max)
  .refine(v=>Number(v.toFixed(places))===v,"Too many decimal places");
const price=decimal(6,10_000_000);
const fx=decimal(10,1_000_000,0.0000000001);
const currency=z.string().regex(/^[A-Z]{3}$/);
export const policy=z.object({
  from:currency,to:currency,amount:z.number().positive().int(),profile:z.enum(["personal","business"]),
  payIn:z.enum(methods),payOut:z.enum(methods),
  rate:fx, fee:price, funding:fx, settlement:price, volume:z.number().int().positive().max(10_000_000),
  floor:price, target:z.number().int().min(1).max(10),
  exclude:z.string().max(90).regex(/^([a-z0-9][a-z0-9_-]*)?$/),
}).strict().superRefine((p,ctx)=>{
  const issue=(field:string,message:string)=>ctx.addIssue({code:"custom",path:[field],message});
  if(!planned(p)) {issue("amount","Choose a monitored route, amount and customer type");return;}
  if(p.fee>=p.amount || p.rate>1e6 || p.funding>1e6 || p.fee<0 || p.funding<=0 || p.rate<=0)
    return issue("rate","Check the fee and positive rates");
  if(Number(p.fee.toFixed(decimals(p.from)))!==p.fee)
    issue("fee","Use a valid fee below the send amount");
  if(p.floor+p.settlement>=p.amount)issue("floor","Costs and minimum margin must leave room for the payout");
  if(payout(p)<=0 || p.rate/p.funding<0.5 || p.rate/p.funding>1.15)
    issue("rate","Check rate direction and funding cost");
});
export type Policy=z.infer<typeof policy>;
export const policyKey=(p:Omit<Terms,"exclude">)=>[ticketId(p),p.payIn,p.payOut].join("|");
export const policies=policy.array().max(150).refine(rows=>new Set(rows.map(policyKey)).size===rows.length,
  "Each route, amount, customer type and payment method must be unique");
export const measurements=z.object({
  volume:z.number().int().nonnegative().max(100_000_000),
  contribution:decimal(4,1e12,-1e12),
  priorRevenue:decimal(4,1e12,-1e12).nullable(),revenue:decimal(4,1e12,-1e12).nullable(),
  priorRetention:decimal(2,100).nullable(),retention:decimal(2,100).nullable(),
}).strict().refine(m=>(m.priorRevenue===null)===(m.revenue===null) && (m.priorRetention===null)===(m.retention===null),
  "Enter both before and after figures for each optional metric");
export type Measurement=z.infer<typeof measurements>;

export const columns=["from","to","amount","profile","payIn","payOut","rate","fee","funding","settlement","volume","floor","target","exclude"] as const;
export const template=columns.join(",")+"\r\n";
export function parsePrices(text:string):Policy[] {
  if(text.length>100_000)throw Error("Use a CSV up to 100 KB");
  const lines=text.trim().split(/\r?\n/);
  const fields=(line:string)=>line.split(",").map(s=>s.trim().replace(/^"([^"]*)"$/,"$1").trim());
  const header=fields(lines.shift()??"");
  if(header.length!==columns.length || !columns.every(c=>header.includes(c)))throw Error("Use the template headers, including exclude");
  if(!lines.length || lines.length>150)throw Error("Import 1–150 pricing rows");
  const seen=new Set<string>();
  return lines.map((line,i)=>{
    const row=fields(line);
    const fail=(message:string)=>Error("Row "+(i+2)+" · "+message);
    if(row.length!==columns.length)throw fail("Check column count and remove thousands separators");
    const values=Object.fromEntries(header.map((name,k)=>{
      const v=row[k]!;
      if(["from","to"].includes(name))return [name,v.toUpperCase()];
      if(name==="profile")return [name,v.toLowerCase()==="consumer"?"personal":v.toLowerCase()];
      if(name==="exclude")return [name,v.toLowerCase()];
      if(name==="payIn" || name==="payOut")return [name,methods.find(m=>m.toLowerCase()===v.toLowerCase())];
      if(!/^\d+(?:\.\d+)?$/.test(v))throw fail("Enter a number for "+name);
      return [name,Number(v)];
    }));
    const parsed=policy.safeParse(values);
    if(!parsed.success){
      const error=parsed.error.issues[0]!;
      throw fail(String(error.path[0]??"Price")+" · "+error.message);
    }
    const key=policyKey(parsed.data);
    if(seen.has(key))throw fail("Duplicate transfer and payment method");
    seen.add(key);
    return parsed.data;
  });
}

const scale=10_000_000_000n;
function units(n:number) {return BigInt(n.toFixed(10).replace(".",""));}
function minor(p:Policy) {return 10n**BigInt(decimals(p.to));}
// The sender's total is fixed. Deduct the fee before conversion, then round
// once to recipient minor units. Margins use the actual rounded payout.
export function payout(p:Policy) {
  const raw=(units(p.amount)-units(p.fee))*units(p.rate)*minor(p);
  return Number((raw+scale*scale/2n)/(scale*scale))/Number(minor(p));
}
export function economics(p:Policy, target:number, volume=p.volume) {
  const factor=minor(p);
  const rate=units(p.funding);
  const den=rate*factor*scale;
  const profit=(v:number)=>(units(p.amount)-units(p.settlement))*rate*factor-
    BigInt(v.toFixed(decimals(p.to)).replace(".",""))*scale*scale;
  const before=profit(payout(p));
  const after=profit(target);
  const value=(n:bigint)=>Number(n/den)+Number(n%den)/Number(den);
  const ceiling=(units(p.amount)-units(p.settlement)-units(p.floor))*rate*factor/(scale*scale);
  return {
    margin:value(before), next:value(after), safe:after>=units(p.floor)*rate*factor,
    ceiling:Number(ceiling)/Number(factor),
    base:value(before*BigInt(p.volume)), projected:value(after*BigInt(volume)),
    delta:value(after*BigInt(volume)-before*BigInt(p.volume)),
    breakEven:after>0n && before>0n?Number((before*BigInt(p.volume)+after-1n)/after):null,
  };
}

export function recommend(p:Policy, evidence:Evidence, asOf:number, now:number) {
  const current=payout(p);
  const peers=evidence.peers;
  const target=peers[p.target-1];
  const factor=minor(p);
  const round=(n:number)=>Number((units(n)*factor+scale/2n)/scale)/Number(factor);
  const proposed=target?round(target.payout):null;
  const rank=(n:number)=>1+peers.filter(q=>round(q.payout)>n).length;
  const base={p, current,evidence,asOf,rank:peers.length>=2 && !evidence.reason?rank(current):null};
  const wait=(reason:string)=>({...base,action:"Review data" as const,reason,scenario:null});
  if(evidence.reason)return wait(evidence.reason);
  if(!target || !proposed)return wait("Not enough competitors at your target rank");
  if(!Number.isFinite(asOf) || asOf>now || now-asOf>=86_400_000)return wait("Confirm your prices and costs for today");
  const ref=evidence.receipt?.ref?.rate;
  const outside=(a:number,b:number,multiplier:bigint)=>{
    const diff=units(a)-units(b);
    return (diff<0n?-diff:diff)*multiplier>units(b);
  };
  if(!ref || ref<1e-10 || outside(p.funding,ref,20n) || outside(current,proposed,10n))
    return wait("Check your funding rate and payout against the market");
  const effect=economics(p,proposed);
  const change=(units(current)-units(proposed))*10000n;
  const reference=BigInt(p.amount)*units(ref);
  const costBps=Math.sign(Number(change))*Number(((change<0n?-change:change)+reference/2n)/reference);
  const prior=evidence.prior?.costs.find(peer=>peer.slug===target.slug);
  const competitorChange=prior?.costBps!=null && target.costBps!=null && evidence.prior?{
    at:evidence.prior.at,bps:target.costBps-prior.costBps,
    fee:prior.feeCurrency===target.feeCurrency&&prior.fee!=null&&target.fee!=null?
      {from:prior.fee,to:target.fee,currency:target.feeCurrency}:null,
  }:null;
  const scenario={...effect,proposed,rank:rank(proposed),provider:target.slug,name:target.name,competitorChange,
    rate:proposed/(p.amount-p.fee), costBps};
  const decide=(action:"Protect margin"|"On target"|"Raise payout"|"Recover margin",reason:string)=>
    ({...base,scenario,action,reason});
  if(!effect.safe)return decide("Protect margin","Matching this payout would breach your minimum margin.");
  if(current===proposed)return decide("On target","Your price already matches the target.");
  return current<proposed
    ? decide("Raise payout","Match "+target.name+" to reach your target rank.")
    : decide("Recover margin","Pay less while keeping your target rank among these peers.");
}
export type Recommendation=ReturnType<typeof recommend>;

export function byPriority(a:Recommendation,b:Recommendation) {
  const order={"Protect margin":0,"Raise payout":1,"Recover margin":1,"Review data":2,"On target":3};
  // Never rank unlike currencies by their face value. Group currency first to keep sorting transitive.
  return order[a.action]-order[b.action] || a.p.from.localeCompare(b.p.from) ||
    Math.abs(b.scenario?.delta??0)-Math.abs(a.scenario?.delta??0) || b.p.volume-a.p.volume ||
    policyKey(a.p).localeCompare(policyKey(b.p));
}
export function actuals(p:Policy, proposed:number, m:Measurement) {
  const e=economics(p,proposed);
  // Bridge actual contribution back to the prior unit margin without attributing
  // demand, FX or settlement changes to the price move itself.
  const volumeEffect=(m.volume-p.volume)*e.margin;
  const unitEffect=m.contribution-m.volume*e.margin;
  return {volume:m.volume-p.volume, contribution:m.contribution-e.base, variance:m.contribution-e.projected,
    volumeEffect,unitEffect,
    retention:m.retention!==null && m.priorRetention!==null?m.retention-m.priorRetention:null,
    revenue:m.revenue!==null && m.priorRevenue!==null?m.revenue-m.priorRevenue:null};
}
