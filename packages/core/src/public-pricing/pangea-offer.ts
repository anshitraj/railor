import type { Page } from "playwright-core";
import type { PriceCheckInput, PriceRow } from "../pricing.js";

const url="https://www.pangeamoneytransfer.com/";
const money=(s:string)=>/^(?:\d+|\d{1,3}(?:,\d{3})+)(?:\.\d+)?$/.test(s)?Number(s.replaceAll(",","")):NaN;

// The public standard FX API does not include a transfer fee. Only the visible
// welcome calculator pairs a fee with a payout. Never combine the two sources.
export function pangeaWelcome(card:string, terms:string, crossedOut:string, sent:number, payout:number) {
  const m=card.match(/^Special New Customer Rate\* 1 USD = ([\d.]+) ([\d.]+) MXN You send USD They get MXN Transfer Fee ([\d.]+) USD\*\* Get Started$/);
  const cap=terms.match(/The promotional rate applies to the first \$([\d,]+) USD transferred/);
  if (!m || !cap || sent!==300 || !(money(cap[1]!)>=sent) || money(m[3]!)!==0 ||
    !terms.includes("This promotion waives transfer fees for qualifying transactions") ||
    !terms.includes("credit card transaction fees") || crossedOut!==m[1]) return null;
  const rate=money(m[2]!);
  return rate>money(crossedOut) && payout>0 && Math.abs(sent*rate-payout)<0.011 ? {rate,payout}:null;
}

export async function pangeaOffer(input:PriceCheckInput,now:Date,newPage:()=>Promise<Page>):Promise<PriceRow[]> {
  const c=input.context;
  if (input.sourceCurrency!=="USD" || input.destinationCurrency!=="MXN" || input.amount!==300 ||
    input.destinationCountry!=="MX" || c?.country!=="US" || c.profile!=="personal" ||
    c.purpose!=="personal" || c.direction!=="send" || c.paymentMethod) return [];
  const p=await newPage();
  try {
    if (!(await p.goto(url,{waitUntil:"domcontentloaded"}))?.ok() || p.url()!==url) return [];
    const send=p.locator("#sendInput:visible").first();
    const card=send.locator("../../..");
    const previous=card.locator(".c-calculator-promo-rate:visible");
    await previous.waitFor();
    await send.fill(String(input.amount));
    await send.press("Tab");
    for(let i=0;i<10;i++){
      await p.waitForTimeout(500);
      if (p.url()!==url || !await previous.evaluate(el=>getComputedStyle(el).textDecorationLine==="line-through")) return [];
      const quote=pangeaWelcome((await card.innerText()).replace(/\s+/g," ").trim(),
        (await p.locator("body").innerText()).replace(/\s+/g," "), (await previous.innerText()).trim(),
        money(await send.inputValue()),money(await card.locator("#receiveInput:visible").inputValue()));
      if (quote) return [{
        providerSlug:"pangea",providerName:"Pangea",basis:"live_public",reportedDiscount:true,
        senderCountry:"US",side:"payer",feeCurrency:"USD",feeAmount:0,rate:quote.rate,recipientAmount:quote.payout,
        observedAt:now.toISOString(),expiresAt:new Date(+now+7_200_000).toISOString(),
        source:{url,label:"Pangea new customer calculator"},product:{id:"pangea:us-mx-welcome",label:"New customer promotion"},
        partial:true,costComplete:false,totalCostPct:null,delivery:null,
        notes:["Only for qualifying new customers with enough promotional allowance remaining. Credit card charges may apply."],
      }];
    }
    return [];
  } finally { await p.close().catch(()=>undefined); }
}
