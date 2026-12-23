import type { CustomerContext, PriceRow } from "@railor/core";
import { planned, type Ticket } from "./collection-plan";
import { CURRENCY_HOME_COUNTRY } from "./price-destination";
import { wiseSenderProof } from "./wise-sender-proof";

// Reviewed first-party personal remittance pages for each country pair. The
// currency, sender and recipient must all match, including EUR's home market.
const corridors = [
  ["USD","US","INR","IN","india"],
  ["GBP","GB","INR","IN","india"],
  ["EUR","DE","INR","IN","india"],
  ["CAD","CA","INR","IN","india"],
  ["AED","AE","INR","IN","india"],
  ["USD","US","EUR","DE","germany"],
  ["USD","US","MXN","MX","mexico"],
] as const;

const riaGermany = "https://www.riamoneytransfer.com/en-us/send-money-to-germany/";

// A newly reviewed corridor must not advance the dates on earlier evidence.
export function senderScopeReviewedOn(url:string) {
  return url===riaGermany ? "2026-12-23" : "2026-12-20";
}

/** Called only for complete outbound quotes after capture validates the
 * transaction, timestamps and methods. Confirms product scope for this
 * profile, never an individual's KYC, eligibility for offers or settlement. */
export function senderProof(ticket:Ticket,row:PriceRow,context:CustomerContext,bankToBank:boolean):string|null {
  if(context.direction!=="send" || context.profile!==ticket.profile ||
    context.country!==CURRENCY_HOME_COUNTRY[ticket.from] || context.paymentMethod!=="local_bank" ||
    row.basis!=="live_public" || row.side==="recipient" || row.profileAssessment?.status!=="unconfirmed" ||
    row.webChecks?.some(check=>check.state==="contradicted") ||
    (row.senderCountry && row.senderCountry!==context.country) ||
    row.feeCurrency!==ticket.from || !planned(ticket) || row.publicOffer || row.reportedDiscount ||
    row.feeItems?.some(item=>item.amount<0) || row.requestedProfile && row.requestedProfile!==ticket.profile) return null;
  if(ticket.profile==="business") return context.purpose==="services" && row.providerSlug==="wise"
    ? wiseSenderProof(ticket,row) : null;
  if(context.purpose!=="personal") return null;
  if(row.providerSlug==="wise" || row.providerSlug==="xoom") return wiseSenderProof(ticket,row);
  if(!bankToBank || !row.paymentMethods?.includes("local_bank")) return null;
  const route=corridors.find(([from,origin,to,destination])=>from===ticket.from && to===ticket.to &&
    origin===row.senderCountry && destination===CURRENCY_HOME_COUNTRY[to]);
  if(!route) return null;
  const [,origin,to,,country]=route;
  const code=origin.toLowerCase(),product=row.product?.id,calculator=row.source.url;
  // Ria's US ACH guide and country page describe the product. The calculator
  // must separately echo BankAccount and BankDeposit on this exact ticket.
  // https://help.riamoneytransfer.com/hc/en-us/articles/4406969898641-Using-a-bank-account-to-pay-for-transfers
  if(row.providerSlug==="ria" && origin==="US" &&
    product==="ria:us-bank" && calculator==="https://www.riamoneytransfer.com/en-us/" &&
    row.observedMethods?.payIn==="Bank account" && row.observedMethods.payOut==="Bank deposit") {
    if(to==="EUR" && country==="germany") return riaGermany;
    if(to==="INR" || to==="MXN") return "https://www.riamoneytransfer.com/en-us/send-money-to-"+country+"/";
  }
  if(row.providerSlug==="western-union" && product==="western-union:"+code+"-500" &&
    calculator==="https://www.westernunion.com/"+code+"/en/web/send-money/start") {
    if(to==="MXN" && ticket.amount>2750) return null;
    return "https://www.westernunion.com/"+code+"/en/send-money-to-"+country+".html";
  }
  if(row.providerSlug==="remitly") {
    const root="https://www.remitly.com/"+code+"/en/";
    const pricing=root+country+"/pricing";
    const direct=origin==="US" && (to==="INR" || to==="MXN") &&
      product==="remitly:usd-"+to.toLowerCase()+"-bank" &&
      calculator===(to==="INR"?root+"currency-converter/usd-to-inr-rate":pricing);
    const multi=product==="remitly:"+code+"-"+to.toLowerCase() && calculator===pricing;
    if(direct || multi) return origin==="AE" || origin==="DE"
      ? root+"money-transfer/send-money-to-india" : pricing;
  }
  if(row.providerSlug==="transfergo" && product==="transfergo:gb-in" && origin==="GB" && to==="INR" &&
    ticket.amount<=10000 && calculator==="https://www.transfergo.com/en/pricing")
    return "https://www.transfergo.com/gb/send-money-to-india";
  return null;
}
