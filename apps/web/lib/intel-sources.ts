import "server-only";
import { createHash } from "node:crypto";
import { and, desc, gte, inArray, notLike } from "drizzle-orm";
import { publicWatchEnabled, watchedFees } from "./watched-fees";
import { readFees } from "@railor/core";
import { businessFeeFigures } from "./business-fees";
import { getDb, pricingSourceReads as reads, pricingSourceRuns as runs } from "@railor/database";
import { feePages } from "./fee-pages";
import { fetchSources } from "./intel-exa";
import { DISCOVERED_PROVIDERS } from "./corridor-discovery";
import { HOUR } from "./collection-plan";

type Page={ slug:string; name:string; url:string };
const priority:Page[]=[
  {slug:"wise",name:"Wise",url:"https://wise.com/us/pricing/send-money/"},
  {slug:"remitly",name:"Remitly",url:"https://www.remitly.com/us/en/money-transfer/send-money-to-india"},
  {slug:"airwallex",name:"Airwallex",url:"https://www.airwallex.com/en-us/pricing"},
  {slug:"skydo",name:"Skydo",url:"https://www.skydo.com/pricing"},
];
export function sourceCatalog(includeWatch = true):Page[] {
  const pages=new Map<string,Page>();
  for(const page of [...priority,...(includeWatch ? watchedFees : []),...feePages().map(p=>({...p,name:p.title.replace(/ fee page$/,"")}))]) {
    try {
      const u=new URL(page.url);
      if(u.protocol!=="https:" || u.search || u.username || u.password || u.port || !/^[a-z0-9.-]+\.[a-z]{2,}$/.test(u.hostname)) continue;
      u.hash="";
      const key=u.href.replace(/\/$/,"");
      if(!pages.has(key)) pages.set(key,{slug:page.slug,name:page.name,url:u.href});
    } catch { /* discard malformed catalog entries */ }
  }
  return [...pages.values()];
}

type Reading={digest:string|null; publishedAt:string|null; figures:string[]; topics:string[]; state:"missing"|"unpriced"|"priced"};
type Read=Reading & {id:string;checkedAt:string};
export type SourceItem=Page & {
  last:Read|null; prior:Read|null; added:string[]; removed:string[];
  status:"pending"|"missing"|"unpriced"|"baseline"|"changed"|"stable";
  routes:string[];
};
export type SourceReport={items:SourceItem[]; documentedCountries:number; enabled:boolean; latestRun:string|null; pendingRun:boolean};
export function extractReading(page:{url?:string;text:string;publishedAt:string|null}|undefined):Reading {
  if(!page?.text.trim())return {digest:null,publishedAt:null,figures:[],topics:[],state:"missing"};
  const text=page.text;
  const figures=businessFeeFigures(page.url,text) ?? readFees(text).tokens;
  const topics=[
    [/\b(?:first[- ](?:transfer|transaction)|new customer|introductory|promotional)\b/i,"Intro offer"],
    [/\b(?:exchange[- ]rate markup|FX (?:fee|margin|markup)|conversion fee)\b/i,"FX fee"],
    [/\b(?:minimum|maximum|transfer limits?|daily limit|monthly limit|per[- ]transaction cap)\b/i,"Limits"],
    [/\b(?:swift|wire transfer)\b/i,"Wire"],
    [/\b(?:bank transfer|bank deposit|ACH)\b/i,"Bank"],
    [/\b(?:debit|credit) card\b/i,"Card"],
  ] as const;
  return {digest:createHash("sha256").update(text).digest("hex"),publishedAt:page.publishedAt,
    figures,topics:topics.filter(([re])=>re.test(text)).map(([,label])=>label),state:figures.length?"priced":"unpriced"};
}
export function describeSource(page:Page,history:Read[],routes:string[]):SourceItem {
  const last=history[0]??null;
  const prior=history.slice(1).find(r=>r.state==="priced")??null;
  const comparable=last?.state==="priced" && prior;
  const added=comparable?last.figures.filter(v=>!prior.figures.includes(v)):[];
  const removed=comparable?prior.figures.filter(v=>!last.figures.includes(v)):[];
  const status=!last?"pending":last.state!=="priced"?last.state:!prior?"baseline":added.length||removed.length?"changed":"stable";
  return {...page,last,prior,status,added,removed,routes};
}

// Scheduled scans require a private list of reviewed slugs. No paid reader is run on a dashboard request.
export function scanList(pages:Page[], allowed:string|undefined, previous:Map<string,number>) {
  const slugs=new Set(allowed?.split(",").map(s=>s.trim()).filter(Boolean));
  return pages.filter(p=>slugs.has(p.slug))
    .sort((a,b)=>(previous.get(a.url)??0)-(previous.get(b.url)??0)).slice(0,10);
}
export async function scanSources(now=new Date()) {
  const allowed=process.env.RAILOR_INTELLIGENCE_EXA_PROVIDERS;
  if(!allowed?.trim()) return {state:"disabled" as const};
  if(!process.env.EXA_API_KEY?.trim())return {state:"unconfigured" as const};
  const db=await getDb();
  const day=now.toISOString().slice(0,10);
  const history=await db.selectDistinctOn([reads.url],{url:reads.url,checkedAt:reads.checkedAt}).from(reads)
    .where(notLike(reads.day, "%:banks:__")).orderBy(reads.url,desc(reads.checkedAt));
  const catalog = sourceCatalog(false).filter(page => !publicWatchEnabled() || !watchedFees.some(p => p.url === page.url));
  const pages=scanList(catalog,allowed,new Map(history.map(r=>[r.url,r.checkedAt.getTime()])));
  if(!pages.length)return {state:"unconfigured" as const};
  const claimed=await db.insert(runs).values({day,requested:pages.length}).onConflictDoNothing().returning();
  if(!claimed.length) {
    const rows=await db.select({reading:reads.reading}).from(reads).where(inArray(reads.day,[day]));
    return {state:rows.some(r=>(r.reading as Reading).digest)?"already_checked" as const:"unavailable" as const};
  }
  const results=await fetchSources(pages.map(p=>p.url));
  const checkedAt=new Date();
  const rows=pages.map(({url})=>({day,url,checkedAt,reading:extractReading(results.find(p=>p.url===url))}));
  await db.insert(reads).values(rows);
  const fetched=rows.filter(r=>r.reading.digest).length;
  return {state:fetched?"checked" as const:"unavailable" as const,requested:pages.length,fetched,priced:rows.filter(r=>r.reading.state==="priced").length};
}
export async function sourceReport(now=Date.now()):Promise<SourceReport>{
  const db=await getDb();
  const [history,latest]=await Promise.all([
    db.select().from(reads).where(and(gte(reads.checkedAt,new Date(now-90*24*HOUR)),notLike(reads.day,"%:banks:__")))
      .orderBy(desc(reads.checkedAt)).limit(91*(10+watchedFees.length)),
    db.select().from(runs).where(notLike(runs.day,"%:banks:__")).orderBy(desc(runs.startedAt)).limit(1),
  ]);
  const byUrl=new Map<string,Read[]>();
  for(const h of history){
    const list=byUrl.get(h.url)??[];
    list.push({...h.reading as Reading,id:h.id,checkedAt:h.checkedAt.toISOString()});
    byUrl.set(h.url,list);
  }
  const pairs=new Set<string>();
  const routes=new Map<string,string[]>();
  for(const provider of DISCOVERED_PROVIDERS){
    const entries=provider.routes.map(r=>{
      pairs.add(r.origin+"-"+r.destination);
      return r.origin+" → "+r.destination+" · "+r.from+"/"+r.to;
    });
    routes.set(provider.slug,[...new Set(entries)]);
  }
  const items=sourceCatalog().map(p=>describeSource(p,byUrl.get(p.url)??[],routes.get(p.slug)??[]));
  const rank={changed:0,missing:1,unpriced:2,baseline:3,stable:4,pending:5};
  const run=latest[0];
  return {items:items.sort((a,b)=>rank[a.status]-rank[b.status]),documentedCountries:pairs.size,
    enabled:!!((publicWatchEnabled() || process.env.RAILOR_INTELLIGENCE_EXA_PROVIDERS?.trim()) && process.env.EXA_API_KEY?.trim()),
    latestRun:run?.startedAt.toISOString()??null,pendingRun:!!run && run.startedAt.getTime()>now-90*24*HOUR && !history.some(h=>h.day===run.day)};
}
