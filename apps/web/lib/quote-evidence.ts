import type { Ticket } from "./collection-plan";
import type { Observation, WindowRecord } from "./intraday";

/** The retrieval time of a dated fixing cannot establish intraday FX movement. */
export function intradaySource(source: unknown) {
  return typeof source === "string" && !!source.trim() && !/^daily\b/i.test(source.trim());
}

// Only collapse case and outer whitespace. Market estimates are not direct
// calculator observations. Never equate different providers by name or host.
export function observedProvider(slug:string) {
  const key=typeof slug==="string" ? slug.trim().toLowerCase() : "";
  return key.startsWith("market:") ? "" : key;
}

/** Only link to a public source, never replay query parameters or credentials. */
export function sourcePage(value:string|null|undefined) {
  if (!value) return null;
  try {
    const url=new URL(value);
    if (url.protocol!=="https:" || url.username || url.password) return null;
    url.search=""; url.hash="";
    return { href:url.href, host:url.hostname, homepage:url.pathname==="/" };
  } catch { return null; }
}

type Priced=Pick<Observation,"fee"|"feeCurrency"|"rate"|"payout"> &
  Partial<Pick<Observation,"payoutRounding"|"slug"|"product"|"payIn"|"payOut">> & {url?:string|null};
type Amount=Pick<Ticket,"amount"|"from"|"to">;
const currencyUnits=new Map<string,number>();
export { unit as currencyUnit };
function unit(currency:string) {
  if (!/^[A-Z]{3}$/.test(currency)) return 0;
  let value=currencyUnits.get(currency);
  if(value===undefined) {
    value=10**-(new Intl.NumberFormat("en",{style:"currency",currency})
      .resolvedOptions().maximumFractionDigits??2);
    currencyUnits.set(currency,value);
  }
  return value;
}

/**
 * A rate × principal calculation alone doesn't explain a positive fee. Only
 * attribute movement to fee/FX when the observed net amount reconciles on
 * both dates. Unitemised taxes, separately paid fees, or credits remain unknown.
 */
export function netCheck(ticket:Amount, q:Priced) {
  if (!q.rate || !Number.isFinite(q.rate) || q.rate<0 || q.fee==null || q.fee<0 ||
      !Number.isFinite(q.fee) || !Number.isFinite(q.payout) || !(q.payout>0)) return null;
  const gross=ticket.amount*q.rate;
  const deduction=q.feeCurrency===ticket.from ? q.fee*q.rate : q.feeCurrency===ticket.to ? q.fee : null;
  if (deduction===null || !(gross>0)) return null;
  const error=Math.abs(gross-deduction-q.payout);
  // Catalog evidence is required for the whole-unit calculation. A discrepancy
  // of less than one rupee or peso on its own is never proof of rounding.
  const catalog=q.payoutRounding;
  if(catalog) {
    const origin=({USD:"us",GBP:"gb",EUR:"de",CAD:"ca"} as Record<string,string>)[ticket.from];
    const reconciles=catalog.kind==="whole_up" && !!origin && q.slug==="western-union" &&
      q.product==="western-union:"+origin+"-500" &&
      q.url==="https://www.westernunion.com/"+origin+"/en/web/send-money/start" &&
      q.payIn==="Bank" && q.payOut==="Bank" && q.feeCurrency===ticket.from &&
      (ticket.to==="INR" || (ticket.to==="MXN" && ticket.from==="USD")) &&
      Math.abs(catalog.gross-ticket.amount-q.fee)<1e-8 &&
      catalog.received===Math.ceil(gross) && catalog.received>gross &&
      q.payout===Math.round((catalog.received-deduction)*100)/100;
    return {reconciles,deduction,inconsistent:!reconciles};
  }
  // Allow rounding on the fee and on the payout. This is a consistency check only.
  const tolerance=unit(ticket.to)+(q.feeCurrency===ticket.from ? Math.abs(q.rate)*unit(ticket.from)*0.5 : 0);
  return {reconciles:error<=tolerance, deduction,
    inconsistent:Math.min(error,Math.abs(gross-q.payout))>Math.max(tolerance,gross*0.02)};
}

/** Reprice the fee difference at the current quote and reference rates.
 * Unchanged fees contribute zero. FX includes the remaining payout rounding.
 * Both observations must support the same fee currency and reconcile. */
export function costComponents(ticket:Amount,before:Priced,current:Priced,referenceRate:number,changeBps:number) {
  if (!Number.isFinite(referenceRate) || referenceRate<=0 || !Number.isFinite(ticket.amount) || ticket.amount<=0 ||
    !Number.isSafeInteger(changeBps) || before.feeCurrency!==current.feeCurrency ||
    before.fee==null || current.fee==null || !current.rate ||
    !netCheck(ticket,before)?.reconciles || !netCheck(ticket,current)?.reconciles) return null;
  const feeToDestination=current.feeCurrency===ticket.from ? current.rate : 1;
  const feeBps=Math.round((current.fee-before.fee)*feeToDestination/referenceRate*10_000/ticket.amount);
  return Number.isSafeInteger(feeBps) ? {feeBps,fxBps:changeBps-feeBps} : null;
}

/** A daily snapshot never establishes the checkout terms of an intraday quote. */
export function priceFlag(bps:number|null) {
  if (bps===null) return "No reference";
  if (bps<0) return "Above mid-market";
  if (bps>=1500) return "High cost";
  return null;
}

export function quoteChecks(record:WindowRecord,q:Observation,now:number) {
  const {capturedAt,rows,ticket,reference}=record.payload;
  const captured=Date.parse(capturedAt), stamp=Date.parse(q.observedAt);
  const expiry=q.expiresAt?Date.parse(q.expiresAt):null;
  const reasons:string[]=[];
  const staleAtCapture=!Number.isFinite(captured) || !Number.isFinite(stamp) ||
    captured-stamp>900_000 || stamp>captured+60_000;
  const expired=expiry!==null && expiry<=now;
  if(q.reason) reasons.push(q.reason);
  if(staleAtCapture) reasons.push("Check observation time");
  if(expiry!==null && !(expiry>captured)) reasons.push("Invalid deadline at capture");
  const provider=observedProvider(q.slug);
  const ambiguous=rows.filter(other=>!other.reason && observedProvider(other.slug)===provider &&
    other.offer===q.offer && other.payIn===q.payIn && other.payOut===q.payOut).length>1;
  if(ambiguous) reasons.push("Multiple prices on the same terms");
  if(!reference && q.reason!=="Reference missing") reasons.push("No reference");
  if(reference) {
    const refTime=Date.parse(reference.observedAt);
    if(!Number.isFinite(reference.rate) || reference.rate<=0 || !intradaySource(reference.source) ||
      !Number.isFinite(refTime) || captured-refTime>900_000 || refTime>captured+60_000) reasons.push("Check reference rate");
    else if(q.costBps!==Math.round((1-q.payout/(ticket.amount*reference.rate))*10_000)) reasons.push("Cost mismatch");
  }
  const check=netCheck(ticket,q);
  if(!check && !q.reason) reasons.push("Incomplete price");
  if(check && !check.reconciles && !q.reason) reasons.push("Fee and rate don’t explain the full payout");
  const flag=priceFlag(q.costBps);
  if(flag && q.costBps!==null) reasons.push(flag);
  const source=sourcePage(q.url);
  if(!source) reasons.push("Source unavailable");
  return {reasons,expired,ambiguous,source,check};
}

export function stampUtc(stamp:string|undefined) {
  return stamp && Number.isFinite(Date.parse(stamp))
    ? new Date(stamp).toISOString().slice(0,19).replace("T"," ")+" UTC" : "Unknown";
}

/** Shared per-observation gate for pricing proposals. Historical analysis is less restrictive. */
export function quoteBlocker(record:WindowRecord,q:Observation,now:number):string|null {
  if(!observedProvider(q.slug) || !q.name || q.payIn==="Unknown" || q.payOut==="Unknown") return "Missing provider or payment method";
  if(typeof q.product!=="string" || !q.product.trim()) return "Missing product";
  if(q.offer!=="unmarked" || q.checkoutCredit) return "Promotional terms";
  if(q.eligibility!=="documented") return "Customer eligibility unconfirmed";
  const {ticket,reference,capturedAt}=record.payload;
  if(!(Date.parse(capturedAt)<=now) || (q.expiresAt!==null && !(Date.parse(q.expiresAt)>now)))
    return "Expired or mistimed quote";
  const checks=quoteChecks(record,q,now);
  if(checks.reasons.length) return checks.reasons[0]!;
  if(!reference || !checks.check?.reconciles) return "Price components incomplete";
  const ratio=q.payout/(ticket.amount*reference.rate);
  return ratio>=0.85 && ratio<=1 ? null : "Payout outside reference checks";
}
