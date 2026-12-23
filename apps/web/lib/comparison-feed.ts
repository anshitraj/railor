import "server-only";
import { get } from "node:https";
import { z } from "zod";
import { cached } from "./cache";
import { consumeLimit } from "./rate-limit";
import { destinationFor, HOUR, originFor, ticketId, type Ticket } from "./collection-plan";
import { CURRENCY_HOME_COUNTRY } from "./price-destination";

const observation=z.object({
  query:z.object({from:z.string(),to:z.string(),amount:z.number().positive()}),
  collectedAt:z.iso.datetime({offset:true}),
  midMarket:z.object({rate:z.number().positive(),asOf:z.iso.datetime({offset:true})}),
  quotes:z.array(z.unknown()).max(250),
});
const price=z.object({
  provider:z.object({slug:z.string().regex(/^[a-z0-9-]{1,90}$/),name:z.string().trim().min(1).max(120)}),
  fee:z.number().nonnegative(),exchangeRate:z.number().positive(),receiveAmount:z.number().positive(),
});
export type ComparisonSnapshot={
  collectedAt:string;
  rows:{slug:string;name:string;fee:number;rate:number;payout:number}[];
};

// The service supplies normalized amounts from mixed sources without country
// or funding guarantees. Never convert these records to PriceRow or Capture.
export function comparisonSnapshot(ticket:Ticket,body:unknown,now:number):ComparisonSnapshot|null {
  if(ticket.profile!=="personal")return null;
  const parsed=observation.safeParse(body);
  if(!parsed.success)return null;
  const {query,midMarket,quotes,collectedAt}=parsed.data;
  if(query.from!==ticket.from || query.to!==ticket.to || query.amount!==ticket.amount)return null;
  if([collectedAt,midMarket.asOf].some(stamp=>Date.parse(stamp)>now || now-Date.parse(stamp)>=24*HOUR))return null;
  const entries=new Map<string,ComparisonSnapshot["rows"][number]>();
  const conflicts=new Set<string>();
  for(const raw of quotes){
    const q=price.safeParse(raw);
    if(!q.success)continue;
    const {provider,fee,exchangeRate:rate,receiveAmount:payout}=q.data;
    const expected=(ticket.amount-fee)*rate;
    const precision=new Intl.NumberFormat("en",{style:"currency",currency:ticket.to}).resolvedOptions().maximumFractionDigits??2;
    if(fee>=ticket.amount || rate>midMarket.rate*1.05 || rate<midMarket.rate*.70 ||
       Math.abs(expected-payout)>Math.max(10**(-precision),payout*.00001))continue;
    if(entries.has(provider.slug))conflicts.add(provider.slug);
    entries.set(provider.slug,{...provider,fee,rate,payout});
  }
  const rows=[...entries.values()].filter(r=>!conflicts.has(r.slug));
  return rows.length?{collectedAt,rows}:null;
}

// Bypass framework URL tracing. This API takes its private key in the query.
// Fixed host, no redirects, no response logging and a bounded JSON body.
function requestFeed(t:Ticket,key:string):Promise<unknown> {
  const query=new URLSearchParams({from:t.from,to:t.to,amount:String(t.amount),key});
  return new Promise(resolve=>{
    const req=get({hostname:"sendmoneycompare.com",path:"/api/v1/quotes?"+query,headers:{accept:"application/json"},
      signal:AbortSignal.timeout(5500)},res=>{
      if(res.statusCode!==200){res.destroy();resolve(null);return;}
      let body="";
      res.setEncoding("utf8");
      res.on("data",chunk=>{body+=chunk;if(body.length>512000){res.destroy();resolve(null);}});
      res.on("end",()=>{try{resolve(JSON.parse(body));}catch{resolve(null);}});
      res.on("error",()=>resolve(null));
    });
    req.on("error",()=>resolve(null));
  });
}

export async function dailyComparison(t:Ticket,now:number,read=requestFeed):Promise<ComparisonSnapshot|null>{
  const key=process.env.SENDMONEYCOMPARE_API_KEY?.trim();
  if(!key || t.profile!=="personal" || originFor(t)!==CURRENCY_HOME_COUNTRY[t.from] ||
     destinationFor(t)!==CURRENCY_HOME_COUNTRY[t.to])return null;
  const day=new Date(now).toISOString().slice(0,10);
  const id=ticketId(t);
  try{
    const snapshot=await cached("smc:"+day+":"+id,24*HOUR,async()=>{
      if(!await consumeLimit("smc-ticket",id,1,24*HOUR) ||
        !await consumeLimit("smc-free","global",90,24*HOUR))return null;
      return comparisonSnapshot(t,await read(t,key),now);
    });
    return snapshot && now-Date.parse(snapshot.collectedAt)<24*HOUR?snapshot:null;
  }catch{return null;}
}
