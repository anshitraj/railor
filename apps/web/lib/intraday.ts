import type { PriceCheckResult, PriceRow } from "@railor/core";
import { isActionableCompleteQuote } from "@railor/core/live-completeness";
import { cadence, HOUR, ticketId, type Ticket } from "./collection-plan";
import { CURRENCY_HOME_COUNTRY } from "./price-destination";
import { staleQuote, validPayout, knownFee } from "./quote-quality";
import { costComponents, netCheck, observedProvider, sourcePage } from "./quote-evidence";
import { senderProof, senderScopeReviewedOn } from "./sender-proof";

export const knownRails = ["Bank", "UPI", "Debit card", "Credit card", "Card", "Wallet", "Cash", "Balance"] as const;
export type Rail = typeof knownRails[number] | "Unknown";
export type Observation = {
  slug:string; name:string; product:string; url:string; observedAt:string; expiresAt:string|null;
  payIn:Rail; payOut:Rail; delivery:string|null; offer:"intro"|"discount"|"unmarked";
  payout:number; fee:number|null; feeCurrency:string|null; rate:number|null; costBps:number|null;
  payoutRounding?:PriceRow["payoutRounding"];
  standardRate:number|null; standardFee:number|null; checkoutCredit:number|null;
  eligibility?:"documented"|"unconfirmed";
  reason:string|null;
};
export type Capture = {
  schedule?:{every:number;offset:number};
  version:1; ticket:Ticket; origin:string; destination:string; direction:"send"; capturedAt:string;
  reference:PriceCheckResult["reference"]; rows:Observation[]; rejected:number;
  /** Published profile scope at capture. Separate from licensed quote exports. */
  profileSources?:Array<{index:number;url:string;reviewedOn:string}>;
};
export type Signal = {
  slug:string; name:string; payIn:Rail; payOut:Rail; kind:"promotion_seen"|"promotion_absent"|"cost";
  product:string; offer:Observation["offer"];
  changeBps:number|null; previousPayout:number; payout:number; previousAt:string; observedAt:string;
  previousFee:number|null; fee:number|null; feeCurrency:string|null; url:string;
  previousOffer?:Observation["offer"]; previousRate?:number|null; rate?:number|null;
  eligibility?:Observation["eligibility"]; previousEligibility?:Observation["eligibility"];
  /** Same benchmark on both observations, expressed as basis points of the send amount. */
  components?:{feeBps:number;fxBps:number};
};
export type WindowRecord = { id:string; slot:string; payload:Capture; signals:Signal[] };

export function rail(raw:string|undefined):Rail {
  const key=raw?.toLowerCase().trim().replace(/[_-]+/g," ").replace(/\s+/g," ");
  switch (key) {
    case "bank": case "ach": case "bank transfer": case "bank account": case "bank deposit":
    case "direct to bank": case "us bank account": case "us bank account (ach)": return "Bank";
    case "upi": case "upi deposit": return "UPI";
    case "debit": case "debit card": case "debit card deposit": return "Debit card";
    case "credit": case "credit card": return "Credit card";
    case "card": return "Card";
    case "mobile money": case "mobile wallet": return "Wallet";
    case "cash pickup": case "cash": return "Cash";
    case "balance": case "paypal balance": return "Balance";
    default: return "Unknown";
  }
}

const finite = (n:number|null|undefined)=>n!=null && Number.isFinite(n) && n>=0 ? n : null;
const positive = (n:number|null|undefined)=>n!=null && Number.isFinite(n) && n>0 ? n : null;
const productKey=(q:Observation)=>JSON.stringify([q.slug,q.product,q.payIn,q.payOut]);
export const groupKey=(q:Observation)=>JSON.stringify([q.payIn,q.payOut,q.offer]);
const methods = new Set<string>(knownRails);

/** Stored captures predate some collection checks. Missing values must never
 * become comparable solely because a legacy row has no exclusion reason. */
function eligible(q:Observation) {
  return q.reason===null && !!observedProvider(q.slug) &&
    typeof q.name==="string" && !!q.name.trim() &&
    typeof q.product==="string" && !!q.product.trim() && methods.has(q.payIn) && methods.has(q.payOut) &&
    ["intro","discount","unmarked"].includes(q.offer) && validPayout(q.payout) &&
    finite(q.fee)!==null && !!q.feeCurrency && positive(q.rate)!==null &&
    (q.checkoutCredit==null || finite(q.checkoutCredit)!==null) &&
    // Same 35%–115% payout bounds enforced when the observation was made.
    q.costBps!==null && Number.isInteger(q.costBps) && q.costBps>=-1500 && q.costBps<=6500;
}

/** Record only fresh public calculator results from the requested outbound transaction. */
export function capture(ticket:Ticket,result:PriceCheckResult,now:number):Capture {
  const input=result.input, context=input.context;
  const origin=CURRENCY_HOME_COUNTRY[ticket.from]!, destination=CURRENCY_HOME_COUNTRY[ticket.to]!;
  if (!origin || !destination || context?.direction!=="send" || context.profile!==ticket.profile ||
    context.country!==origin || input.destinationCountry!==destination || input.amount!==ticket.amount ||
    input.sourceCurrency!==ticket.from || input.destinationCurrency!==ticket.to) throw Error("Wrong capture scope");
  const ref=result.reference;
  const fresh=(stamp:string)=>Date.parse(stamp)<=now+60_000 && Date.parse(stamp)>=now-15*60_000;
  const reference=ref && ref.source?.trim() && positive(ref.rate) && fresh(ref.observedAt)
    ? {rate:ref.rate,source:ref.source,observedAt:ref.observedAt} : null;
  const rows:Observation[]=[];
  const profileSources:NonNullable<Capture["profileSources"]>=[];
  let rejected=0;
  function observe(row:PriceRow):Observation|null {
    const url=sourcePage(row.source.url)?.href;
    const comparison=row.publicComparison;
    if (!url || !row.providerSlug.trim() || !row.providerName.trim() || !validPayout(row.recipientAmount) || !fresh(row.observedAt) || staleQuote(row,now) ||
      (row.rateSource && !fresh(row.rateSource.observedAt)) ||
      // A public calculator can price the transaction before customer eligibility is known.
      // Documented exclusions and unsupported products still fail closed.
      (row.profileAssessment?.priceApplicable===false && row.profileAssessment.status!=="unconfirmed") ||
      row.side==="recipient" || row.profileAssessment?.status==="not_supported" ||
      row.webChecks?.some(w=>w.state==="contradicted") || (row.senderCountry && row.senderCountry!==origin) ||
      (comparison && (comparison.amount!==ticket.amount || comparison.sourceCurrency!==ticket.from ||
        comparison.destinationCurrency!==ticket.to || (comparison.sourceCountry && comparison.sourceCountry!==origin) ||
        (comparison.destinationCountry && comparison.destinationCountry!==destination)))) return null;
    const payout=row.recipientAmount;
    const ratio=reference ? payout/(reference.rate*ticket.amount) : null;
    if (ratio!==null && (ratio>1.15 || ratio<0.35)) return null;
    const payIn=rail(row.observedMethods?.payIn);
    const payOut=rail(row.observedMethods?.payOut);
    const promo=row.publicOffer;
    const discounted=row.reportedDiscount || row.feeItems?.some(f=>f.amount<0);
    const fee=knownFee(row)?row.feeAmount:null;
    const rate=positive(row.rate);
    const feeCurrency=row.feeCurrency;
    const conflicts=(method:string, observed:Rail)=>rail(method)!=="Unknown" && rail(method)!==observed;
    const termsConflict=promo && (conflicts(promo.fundingMethod,payIn) || conflicts(promo.payoutMethod,payOut));
    const arithmetic=netCheck(ticket,{fee,rate,payout,feeCurrency,url,payIn,payOut,
      slug:row.providerSlug,product:row.product?.id??"",payoutRounding:row.payoutRounding});
    const reason=payIn==="Unknown" || payOut==="Unknown" ? "Method unknown" :
      termsConflict ? "Offer methods differ" :
      fee===null || !feeCurrency ? "Fee unknown" : !rate ? "Rate unknown" :
      feeCurrency!==ticket.from && feeCurrency!==ticket.to ? "Fee in another currency" :
      !isActionableCompleteQuote(row) ? "Incomplete price" :
      arithmetic?.inconsistent && !promo?.checkoutCredit ? "Inconsistent rate and payout" :
      !reference ? "Reference missing" : null;
    const deadlines=[row.expiresAt,promo?.displayUntil,comparison?.freshUntil].filter((d):d is string=>!!d);
    const scope=!reason && senderProof(ticket,row,context!,payIn==="Bank" && payOut==="Bank");
    if(scope) profileSources.push({index:rows.length,url:scope,reviewedOn:senderScopeReviewedOn(scope)});
    return {
      name:row.providerName,slug:row.providerSlug.toLowerCase().replace(/^market:/,""),product:row.product?.id??"",
      url,observedAt:row.observedAt,expiresAt:deadlines.sort((a,b)=>Date.parse(a)-Date.parse(b))[0]??null,payIn,payOut,delivery:row.delivery,
      offer:promo?"intro":discounted?"discount":"unmarked",payout,fee,feeCurrency:row.feeCurrency,rate,
      ...(row.payoutRounding ? {payoutRounding:row.payoutRounding} : {}),
      costBps:ratio===null?null:Math.round((1-ratio)*10_000),
      standardRate:positive(promo?.standardRate),standardFee:finite(promo?.standardFee),checkoutCredit:finite(promo?.checkoutCredit),
      eligibility:scope || (row.profileAssessment?.status==="documented" && row.profileAssessment.priceApplicable)?"documented":"unconfirmed",
      reason,
    };
  }
  for(const row of result.rows) {
    if(row.basis!=="live_public" || /^market:/i.test(row.providerSlug)) continue;
    const observed=observe(row);
    if(observed) rows.push(observed); else rejected++;
  }
  return {version:1,ticket,origin,destination,direction:"send",capturedAt:new Date(now).toISOString(),reference,rows,rejected,
    ...(profileSources.length?{profileSources}:{})};
}

/** Include one observation per provider in each funding, delivery and offer cohort. */
export function matchedGroups(rows:Observation[]) {
  const groups=new Map<string,Observation[]>();
  for(const row of rows) {
    if(!eligible(row)) continue;
    const key=groupKey(row);
    const list=groups.get(key)??[];
    list.push(row);groups.set(key,list);
  }
  return [...groups.values()].map(list=>{
    const counts=new Map<string,number>();
    for(const q of list) {
      const slug=observedProvider(q.slug);
      counts.set(slug,(counts.get(slug)??0)+1);
    }
    return list.filter(q=>counts.get(observedProvider(q.slug))===1).sort((a,b)=>b.payout-a.payout);
  }).filter(list=>list.length>=2).sort((a,b)=>b.length-a.length);
}

/** Compare the same product across adjacent slots. Never call a promo transition a price move. */
export function detectSignals(previous:Capture|undefined,current:Capture):Signal[] {
  if(!previous || ticketId(previous.ticket)!==ticketId(current.ticket) || previous.origin!==current.origin ||
    previous.destination!==current.destination || previous.direction!==current.direction) return [];
  const elapsed=Date.parse(current.capturedAt)-Date.parse(previous.capturedAt);
  if(!Number.isFinite(elapsed) || Math.abs(elapsed-cadence(current.ticket)*HOUR)>15*60_000) return [];
  const signals:Signal[]=[];
  for(const row of current.rows) {
    if(!eligible(row)) continue;
    const same=(item:Observation)=>productKey(item)===productKey(row);
    const matches=previous.rows.filter(same);
    const old=matches[0];
    const source=sourcePage(row.url);
    if(matches.length!==1 || !old || !eligible(old) || current.rows.filter(same).length!==1 ||
      !source || sourcePage(old.url)?.host!==source.host ||
      !(Date.parse(old.observedAt)<Date.parse(row.observedAt))) continue;
    let kind:Signal["kind"]="cost";
    let changeBps:number|null=null;
    let components:Signal["components"];
    if(row.offer!==old.offer) {
      kind=row.offer==="unmarked"?"promotion_absent":"promotion_seen";
    } else {
      if(!previous.reference || !current.reference || !previous.reference.source?.trim() ||
        !positive(previous.reference.rate) || !positive(current.reference.rate) ||
        previous.reference.source!==current.reference.source || old.feeCurrency!==row.feeCurrency) continue;
      changeBps=Math.round((old.payout/previous.reference.rate-row.payout/current.reference.rate)*10_000/current.ticket.amount);
      if(!Number.isFinite(changeBps) || Math.abs(changeBps)<5) continue;
      if(!old.checkoutCredit && !row.checkoutCredit)
        components=costComponents(current.ticket,old,row,current.reference.rate,changeBps)??undefined;
    }
    signals.push({kind,slug:row.slug,name:row.name,product:row.product,offer:row.offer,payIn:row.payIn,payOut:row.payOut,changeBps,
      previousOffer:old.offer,previousRate:old.rate,rate:row.rate,components,
      eligibility:row.eligibility,previousEligibility:old.eligibility,
      previousAt:old.observedAt,observedAt:row.observedAt,previousPayout:old.payout,payout:row.payout,
      previousFee:old.feeCurrency===row.feeCurrency?old.fee:null,fee:row.fee,feeCurrency:row.feeCurrency,url:row.url});
  }
  return signals;
}

/** Each point needs both named products on the same terms. Keep every scheduled gap. */
export function pairHistory(slots:number[], bySlot:Map<number,WindowRecord>, active:Capture, a:Observation, b:Observation) {
  const unit=10**(new Intl.NumberFormat("en",{style:"currency",currency:active.ticket.to})
    .resolvedOptions().maximumFractionDigits??2);
  const points=slots.map(slot=>{
    const win=bySlot.get(slot);
    const c=win?.payload;
    if(!win || !c?.reference || c.reference.source!==active.reference?.source ||
      ticketId(c.ticket)!==ticketId(active.ticket) || c.origin!==active.origin || c.destination!==active.destination ||
      c.direction!==active.direction || groupKey(a)!==groupKey(b) || a.slug===b.slug) return null;
    const set=matchedGroups(c.rows).find(g=>groupKey(g[0]!)===groupKey(a));
    const left=set?.find(p=>productKey(p)===productKey(a));
    const right=set?.find(p=>productKey(p)===productKey(b));
    if(left?.costBps==null || right?.costBps==null) return null;
    const gap=(Math.round(left.payout*unit)-Math.round(right.payout*unit))/unit;
    return {id:win.id,stamp:c.capturedAt,left:left.costBps,right:right.costBps,gap};
  });
  const valid=points.filter(p=>p!==null);
  const wins=valid.filter(p=>p.gap>0).length;
  const ties=valid.filter(p=>p.gap===0).length;
  return {points,valid,wins,ties,losses:valid.length-wins-ties};
}
