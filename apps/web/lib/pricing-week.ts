import type { SnapshotDay } from "@railor/database";
import { destinationFor, HOUR, originFor, ticketId, type Ticket } from "./collection-plan";
import { CURRENCY_HOME_COUNTRY } from "./price-destination";
import type { WindowRecord } from "./intraday";
import type { RateHistory } from "./rate-history";
import type { ComparisonSnapshot } from "./comparison-feed";
import type { datedEvidence } from "./dated-evidence";

type Reading = { payout: number; fee: number | null; currency: string | null; rate: number | null;
  source: "daily" | "intraday"; stamp: string; method: string; url: string | null; canModel?: boolean };
type Series = { slug: string; name: string; days: Record<string, Reading>; earlier: Reading[] };
const day = (time:number) => new Date(time).toISOString().slice(0,10);
export const weekDates = (now:number) => Array.from({length:7}, (_,i) => day(now-(6-i)*24*HOUR));
export const historyStart = (now:number) => day(now-89*24*HOUR);

function sourceLink(raw:string|null) {
  if (!raw) return null;
  try {
    const url=new URL(raw);
    if (url.protocol!=="https:" || url.username || url.password) return null;
    return url.origin + url.pathname;
  } catch { return null; }
}

// Keep this display separate from comparable cohorts, alerts, exports and stored evidence.
// Daily records are scoped to the exact amount and profile but lack method and country.
export function pricingWeek(ticket:Ticket, windows:WindowRecord[], daily:SnapshotDay[], now:number) {
  const dates=weekDates(now);
  const start=historyStart(now);
  const providers=new Map<string,Series>();
  function add(id:string,name:string,date:string,reading:Reading) {
    const slug=id.toLowerCase().replace(/^market:/,"");
    if (!slug || date<start || date>dates[6]! || !/^\d{4}-\d{2}-\d{2}$/.test(date) ||
      !(reading.payout>0 && Number.isFinite(reading.payout))) return;
    const series:Series=providers.get(slug) ?? {slug,name,days:{},earlier:[]};
    const prior=series.days[date];
    // Prefer the latest timestamped observation, never the highest payout.
    if (prior && (reading.source==="daily" || (prior.source==="intraday" &&
      Date.parse(prior.stamp)>=Date.parse(reading.stamp)))) return;
    series.days[date]=reading;
    providers.set(slug,series);
  }
  for (const {date,quotes} of daily) for (const q of quotes) {
    if (destinationFor(ticket)!==CURRENCY_HOME_COUNTRY[ticket.to] || originFor(ticket)!==CURRENCY_HOME_COUNTRY[ticket.from]) continue;
    if (q.basis!=="live_public" || q.providerSlug.startsWith("market:")) continue;
    add(q.providerSlug,q.providerName,date,{source:"daily",stamp:date,method:"Methods and offer unknown",
      rate:q.rate,fee:q.fee,currency:q.feeCurrency,payout:q.recipientAmount,url:sourceLink(q.sourceUrl)});
  }
  for (const {payload} of windows) {
    if (ticketId(payload.ticket)!==ticketId(ticket) || payload.direction!=="send" ||
      payload.origin!==originFor(ticket) || payload.destination!==destinationFor(ticket)) continue;
    for (const q of payload.rows) {
      const at=Date.parse(q.observedAt);
      if (!Number.isFinite(at) || at>now || q.slug.startsWith("market:")) continue;
      add(q.slug,q.name,day(at),{source:"intraday",stamp:q.observedAt,fee:q.fee,currency:q.feeCurrency,
        payout:q.payout,rate:q.rate,url:sourceLink(q.url),
        canModel:q.reason===null && q.offer==="unmarked" && q.feeCurrency===ticket.from &&
          q.fee!==null && q.fee>=0 && q.fee<ticket.amount && q.rate!==null && q.rate>0,
        method:[q.payIn+" → "+q.payOut,q.offer==="intro"?"First transfer":q.offer==="discount"?"Discount":"No promo shown",q.reason].filter(Boolean).join(" · ")});
    }
  }
  const series:Series[]=[];
  for (const provider of providers.values()) {
    const observed=Object.keys(provider.days).sort().reverse();
    if (!observed.some(d=>dates.includes(d))) continue;
    // Show up to seven distinct observation dates. Older dates never fill weekly gaps.
    provider.earlier=observed.slice(0,7).filter(d=>!dates.includes(d)).map(d=>provider.days[d]!);
    provider.days=Object.fromEntries(observed.filter(d=>dates.includes(d)).map(d=>[d,provider.days[d]!]));
    series.push(provider);
  }
  return { dates, series:series.sort((a,b)=>Object.keys(b.days).length-Object.keys(a.days).length||a.name.localeCompare(b.name)) };
}

export type PricingWeek = ReturnType<typeof pricingWeek> & {
  dailyAvailable:boolean; comparison?:ComparisonSnapshot|null; evidence?:Awaited<ReturnType<typeof datedEvidence>>;
};

// Pure display calculation. Keep scenario values out of Reading and every stored quote.
export function fxScenarios(ticket:Ticket,week:ReturnType<typeof pricingWeek>,history:RateHistory) {
  if(history.from!==ticket.from || history.to!==ticket.to) return [];
  const rates=new Map(history.points.filter(p=>p.rate!==null && p.rate>0 && Number.isFinite(p.rate))
    .map(p=>[p.date,p.rate!]));
  return week.series.flatMap(provider=>{
    if(Object.keys(provider.days).length===7) return [];
    const anchor=week.dates.slice().reverse().find(date=>provider.days[date]?.canModel && rates.has(date));
    if(!anchor) return [];
    const base=provider.days[anchor]!;
    const estimates=week.dates.map(date=>{
      const rate=rates.get(date);
      if (!rate || provider.days[date]) return null;
      const value=base.payout*(rate/rates.get(anchor)!);
      return Number.isFinite(value) && value>0 ? value : null;
    });
    return estimates.some(n=>n!==null) ? [{slug:provider.slug,name:provider.name,anchor,base,estimates}] : [];
  });
}
