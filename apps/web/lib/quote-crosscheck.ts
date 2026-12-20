import type { Observation,WindowRecord } from "./intraday";
import { currencyUnit,quoteBlocker } from "./quote-evidence";

export type Checkout={when:string;rate:string;fee:string;payout:string;terms:boolean};
function read(value:string) {
  if (/^\d{1,3}(?:,\d{3})+(?:\.\d{1,10})?$/.test(value)) value=value.replaceAll(",","");
  if(!/^\d{1,15}(?:\.\d{1,10})?$/.test(value))return NaN;
  return Number(value);
}
export function compareCheckout(record:WindowRecord,q:Observation,entry:Checkout) {
  if(!entry.terms)return {error:"Confirm the methods, amount, customer and offer first."} as const;
  const stamp=Date.parse(entry.when+"Z");
  const observed=Date.parse(q.observedAt);
  if(!Number.isFinite(stamp)||!Number.isFinite(observed)||Math.abs(observed-stamp)>300_000||
    (q.expiresAt!==null && !(stamp<Date.parse(q.expiresAt)))) {
    return {error:"Use a checkout observed within five minutes of this quote and before its deadline."} as const;
  }
  const ticket=record.payload.ticket;
  const fee=read(entry.fee),payout=read(entry.payout),rate=read(entry.rate);
  if(!Number.isFinite(fee)||!Number.isFinite(payout)||!Number.isFinite(rate)||rate<=0||payout<=0)
    return {error:"Use a decimal point for amounts and enter a positive rate."} as const;
  if(quoteBlocker(record,q,Date.parse(record.payload.capturedAt))||!q.feeCurrency||!q.rate||q.fee===null)
    return {error:"This quote lacks comparable terms."} as const;
  const feeGap=fee-q.fee,payoutGap=payout-q.payout,rateGap=rate-q.rate;
  const matched=Math.abs(feeGap)<currencyUnit(q.feeCurrency)/2&&Math.abs(payoutGap)<currencyUnit(ticket.to)/2&&
    Math.abs(rateGap)*ticket.amount<currencyUnit(ticket.to)/2;
  return {matched,feeGap,payoutGap,rateGap} as const;
}
