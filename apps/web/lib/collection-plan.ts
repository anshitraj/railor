import { CURRENCY_HOME_COUNTRY, defaultAmountForCurrency } from "./price-destination";
import { guestScope } from "./guest-plan";

export const SNAPSHOT_CORRIDORS: Array<[string, string]> = [
  // India & South Asia
  ["USD", "INR"], ["GBP", "INR"], ["EUR", "INR"], ["AED", "INR"], ["CAD", "INR"], ["AUD", "INR"], ["SGD", "INR"],
  ["INR", "USD"], ["INR", "GBP"], ["USD", "PKR"], ["AED", "PKR"], ["GBP", "PKR"], ["SAR", "PKR"],
  // Japan, Middle East & Asia-Pacific
  ["JPY", "GBP"], ["JPY", "AED"], ["JPY", "USD"], ["EUR", "JPY"], ["USD", "JPY"],
  ["GBP", "AUD"], ["AUD", "GBP"], ["AUD", "USD"], ["SGD", "MYR"], ["MYR", "AED"],
  ["USD", "PHP"], ["AED", "PHP"], ["GBP", "PHP"], ["CAD", "PHP"], ["AUD", "PHP"], ["SGD", "PHP"], ["SAR", "PHP"],
  ["SGD", "IDR"], ["USD", "VND"], ["USD", "SGD"], ["USD", "AED"],
  // Europe, UK, North America, LatAm & Africa
  ["USD", "EUR"], ["GBP", "EUR"], ["EUR", "GBP"], ["GBP", "USD"], ["USD", "GBP"],
  ["USD", "CAD"], ["CAD", "EUR"], ["USD", "AUD"], ["CHF", "USD"], ["EUR", "PLN"], ["EUR", "MAD"],
  ["USD", "MXN"], ["USD", "BRL"], ["USD", "COP"], ["USD", "NGN"], ["GBP", "NGN"], ["USD", "KES"],
];

export type Ticket = { from:string; to:string; profile:"personal"|"business"; amount:number };
export const ticketId = (t:Ticket)=>[t.from,t.to,t.profile,t.amount].join(":");
export const HOUR = 3_600_000;
// Some exact-budget calculators serve a country other than the currency's home market.
export const originFor = (t:Ticket)=>guestScope(t)?.[4] ?? CURRENCY_HOME_COUNTRY[t.from]!;
export const destinationFor = (t:Ticket)=>guestScope(t)?.[5] ?? CURRENCY_HOME_COUNTRY[t.to]!;
const originalPriority = new Set(["USDINR","GBPINR","USDEUR","USDMXN"]);
const priority = new Set([...originalPriority,"EURINR","AEDINR","CADINR"]);
const additional: [string,string][] = [
  ["GBP","KES"],["EUR","NGN"],["USD","BDT"],["GBP","BDT"],["USD","LKR"],["USD","NPR"],
  ["USD","DOP"],["USD","GHS"],["GBP","GHS"],["USD","ZAR"],["USD","IDR"],["GBP","ZAR"],
];
const interval = (t:Ticket, hourly:Set<string>) => hourly.has(t.from+t.to) && t.amount===defaultAmountForCurrency(t.from) ? 1 : 6;
export const cadence = (t:Ticket) => interval(t,priority);
export const legacyCadence = (t:Ticket) => interval(t,originalPriority);
function buildSchedule(hourly:Set<string>) {
  return [...SNAPSHOT_CORRIDORS,...additional].flatMap(([from,to],index)=>{
    const standard = (["personal","business"] as const).map(profile=>({from,to,profile,amount:defaultAmountForCurrency(from)}));
    const tickets:Ticket[]=hourly.has(from+to) ? [...standard,{from,to,profile:"business",amount:10000},
      {from,to,profile:"personal",amount:200}] : standard;
    return tickets.map(ticket=>{
      const every=interval(ticket,hourly);
      return {ticket,every,offset:index%every};
    });
  });
}
export const schedule = buildSchedule(priority);
// Before the plan was included on each capture, hour and phase followed the original schedule.
const previous = new Map(buildSchedule(originalPriority).map(({ticket,every,offset})=>[ticketId(ticket),{every,offset}]));
export const legacyPlan = (t:Ticket) => previous.get(ticketId(t)) ?? null;
export const dueTickets = (hour:number)=>schedule.filter(t=>hour%t.every===t.offset)
  .sort((a,b)=>a.every-b.every).map(t=>t.ticket);
export const planned = (t:Ticket)=>schedule.find(item=>ticketId(item.ticket)===ticketId(t));
