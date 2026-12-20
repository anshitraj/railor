import { matchedGroups, type Observation, type WindowRecord } from "./intraday";
import { HOUR, planned } from "./collection-plan";
import { CURRENCY_HOME_COUNTRY } from "./price-destination";
import { quoteBlocker } from "./quote-evidence";

export type Inputs = Record<"payout" | "funding" | "contribution" | "floor" | "volume", string>;
export type Action = "Propose match" | "Hold price" | "Investigate";

export function decimals(currency:string) {
  return new Intl.NumberFormat("en", { style:"currency", currency }).resolvedOptions().maximumFractionDigits ?? 2;
}

// Monetary thresholds must not depend on rounding a contribution for display.
function units(input:string, precision:number) {
  if (!/^(?:\d{1,12}(?:\.\d*)?|\.\d+)$/.test(input)) return null;
  const [whole, fraction=""] = input.split(".");
  if (fraction.length > precision) return null;
  return BigInt((whole || "0")+fraction.padEnd(precision,"0"));
}
const micro=1_000_000n;
const fxScale=10_000_000_000n;

/** Match a higher quoted payout at a fixed send amount. Other costs and volume stay fixed. */
export function modelPrice(inputs:Inputs, target:Observation, currency:string) {
  const places=decimals(currency);
  const destinationScale=10n**BigInt(places);
  const current=units(inputs.payout,places);
  const rate=units(inputs.funding,10);
  const margin=units(inputs.contribution,6);
  const floor=units(inputs.floor,6);
  const n=units(inputs.volume,0);
  if (!current || !rate || margin===null || floor===null || !n || !/^\d{1,9}$/.test(inputs.volume) ||
      !Number.isFinite(target.payout) || target.payout<=0 || target.reason) return null;
  const payout=units(target.payout.toLocaleString("en-US",{useGrouping:false,maximumFractionDigits:places}),places);
  if (!payout) return null;
  const increase=payout>current ? payout-current : 0n;
  // The funding rate is destination units per source unit. Keep both sides
  // of the floor test in the same integer scale until after the comparison.
  const denominator=rate*destinationScale;
  const cost=increase*fxScale*micro;
  const after=margin*denominator-cost;
  const headroom=after-floor*denominator;
  const room=current*fxScale*micro+(margin-floor)*denominator;
  const limit=room>0n ? room/(fxScale*micro) : 0n;
  const extra=cost===0n ? 0n : after>0n ? (cost*n+after-1n)/after : null;
  const source=(value:bigint)=>Number(value)/Number(denominator*micro);
  const status=headroom<0n ? "Below floor" : !increase ? "Already competitive" :
    target.offer!=="unmarked" ? "Check promotion" : "Meets floor";
  return {
    status,
    canPropose:status==="Meets floor",
    extraPayout:Number(increase)/Number(destinationScale),
    limit:Number(limit)/Number(destinationScale),
    monthly:source(cost*n),
    remaining:source(after),
    extraTransfers:extra?.toLocaleString("en-US")??null,
  };
}

export type Decision = {
  id:string; saved:string; action:Action; reason:string; context:string; check:string; result:string;
};

export function decisionKey(scope:string) {
  return "railor:price-decisions:v1:"+scope;
}

export function decisionLog(value:string|null):Decision[] {
  try {
    const list:unknown=JSON.parse(value??"[]");
    if (!Array.isArray(list)) return [];
    return list.filter(item=>item && ["id","saved","action","reason","context","check","result"]
      .every(key=>typeof item[key]==="string") && Number.isFinite(Date.parse(item.saved))).slice(0,30);
  } catch { return []; }
}

export function money(value:number, currency:string, precision=decimals(currency)) {
  return value.toLocaleString("en-US",{ minimumFractionDigits:decimals(currency), maximumFractionDigits:precision })+" "+currency;
}

/** One current, complete comparison for a manual proposal. The automated
 * portfolio recommendations separately require repeated observations. */
export function proposalGate(record:WindowRecord,target:Observation,now=Date.now()) {
  const {ticket,rows,origin,destination,capturedAt,version,direction}=record.payload;
  const block=(issue:string)=>({issue,reviewBefore:null});
  const plan=planned(ticket);
  const slot=Date.parse(record.slot), captured=Date.parse(capturedAt);
  if(!plan || version!==1 || direction!=="send" || origin!==CURRENCY_HOME_COUNTRY[ticket.from] ||
    destination!==CURRENCY_HOME_COUNTRY[ticket.to] || !(captured>=slot && captured<slot+HOUR) ||
    (slot/HOUR)%plan.every!==plan.offset) return block("Check scope or schedule mismatch");
  const next=slot+plan.every*HOUR;
  if(next<=now) return block("Select the latest scheduled check");
  const issue=quoteBlocker(record,target,now);
  if(issue)return block(issue);
  const group=matchedGroups(rows).find(g=>g.includes(target));
  const peers=group?.filter(q=>q.slug!==target.slug && !quoteBlocker(record,q,now));
  if(!peers?.length)return block("Need another eligible quote on the same terms");
  const end=(q:Observation)=>q.expiresAt?Date.parse(q.expiresAt):next;
  const limit=Math.min(next,end(target),Math.max(...peers.map(end)));
  return {issue:null,reviewBefore:new Date(limit).toISOString()};
}

export function recordDecision(record:WindowRecord, target:Observation, inputs:Inputs, action:Action, reason:string, now=Date.now()):Decision|null {
  const {ticket,origin,destination,capturedAt}=record.payload;
  const model=modelPrice(inputs,target,ticket.to);
  const note=reason.trim();
  if (!model || !note || note.length>300 ||
    (action==="Propose match" && (!model.canPropose || proposalGate(record,target,now).issue))) return null;
  const offer=target.offer==="intro"?"First transfer":target.offer==="discount"?"Discount":"No promo shown";
  const scenario=model.extraPayout>0 ? "Matching scenario" : "Current price";
  return {
    id:crypto.randomUUID(),saved:new Date(now).toISOString(),action,reason:note,
    context:[target.name,origin+" → "+destination,ticket.amount+" "+ticket.from+" → "+ticket.to,
      ticket.profile==="business"?"Business":"Consumer",target.payIn+" → "+target.payOut,offer].join(" · "),
    check:capturedAt+" · "+record.id,
    result:[scenario,model.status,money(model.monthly,ticket.from)+" extra per month at "+
      Number(inputs.volume).toLocaleString("en-US")+" transfers",money(model.remaining,ticket.from,6)+" contribution per transfer",
      money(Number(inputs.floor),ticket.from,6)+" floor"].join(" · "),
  };
}

export function decisionSummary(d:Decision) {
  return ["Railor · Internal pricing decision",d.saved,d.context,"Check "+d.check,
    "",d.action,d.reason,"",d.result,"Estimate with fixed volume, funding rate and other costs. No prices changed."].join("\n");
}
