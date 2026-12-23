import type { Page } from "playwright-core";
import type { PriceCheckInput, PriceRow } from "../pricing.js";

const iftin = "https://www.iftinuk.com/priceyourtransaction.php";
const talk = "https://www.talkremit.com/send-money-to-eritrea/";
export const ukTickets = [
  { slug:"iftin-express", from:"GBP", to:"USD", amount:200, origin:"GB", destination:"SO", browser:true },
  { slug:"talkremit", from:"GBP", to:"ERN", amount:200, origin:"GB", destination:"ER", browser:true },
];
type Reading = { fee:number; rate:number; payout:number; total:number; original?:number };
const decimal=(n:string)=>/^(?:\d+|\d{1,3}(?:,\d{3})+)(?:\.\d+)?$/.test(n)? Number(n.replaceAll(",","")):NaN;
const close=(a:number,b:number)=>Math.abs(a-b)<.011;
const valid=(principal:number,fee:number,rate:number,total:number,payout:number)=>
  principal>0 && fee>=0 && rate>0 && payout>0 && close(principal+fee,total) && close(principal*rate,payout);

export function readIftin(text:string,requestedUsd:number):Reading|null {
  const m=text.replace(/\s+/g," ").match(/Amount to send GBP £\s*([\d,.]+) Transfer Charge GBP £\s*([\d,.]+) Exchange Rate GBP £1\s*=\s*\$([\d,.]+) Total amount to send GBP £\s*([\d,.]+) Local currency payout GBP \$\s*([\d,.]+) TOTAL TO SEND \(GBP\): £\s*([\d,.]+) PAYOUT \(USD\): \$\s*([\d,.]+)/i);
  if(!m) return null;
  const [principal,fee,rate,total,payout,charge,received]=m.slice(1).map(decimal) as [number,number,number,number,number,number,number];
  return requestedUsd===payout && charge===total && received===payout && valid(principal,fee,rate,total,payout)
    ? {fee,rate,payout,total}:null;
}

export function readTalk(text:string,budget:number,struck:boolean):Reading|null {
  const m=text.replace(/\s+/g," ").match(/Sending amount: ([\d,.]+) GBP Fee: ([\d,.]+) GBP(?: Fee: ([\d,.]+) GBP)? Total to pay: ([\d,.]+) GBP They receive: ([\d,.]+) ERN TRANSFER NOW AND SAVE Rate: 1 GBP ([\d,.]+) ERN/);
  if(!m || struck!==!!m[3]) return null;
  const principal=decimal(m[1]!), initial=decimal(m[2]!),fee=decimal(m[3]??m[2]!);
  const total=decimal(m[4]!),payout=decimal(m[5]!),rate=decimal(m[6]!);
  if(total!==budget || (struck && !(initial>fee)) || !valid(principal,fee,rate,total,payout))return null;
  return {fee,rate,total,payout,...(struck?{original:initial}:{})};
}

async function somalia(page:Page,budget:number) {
  // The USD payout field is reliable. Re-submit the candidate and require
  // the provider to confirm the exact GBP debit, including fees.
  let usd=budget;
  for(let i=0;i<3;i++){
    await page.locator("#currency_name").selectOption({label:"Payout USD $"});
    await page.locator("#currency_amount").fill(String(usd));
    await page.locator("#country_name").selectOption({label:"Somalia"});
    await page.locator('button[name="btnsubmit"],#btnsubmit').first().click();
    await page.waitForLoadState("domcontentloaded");
    if(page.url().split("?")[0]!==iftin || await page.locator("#country_name option:checked").innerText()!=="Somalia")return null;
    const quote=readIftin(await page.locator("body").innerText(),usd);
    if(!quote)return null;
    if(quote.total===budget)return quote;
    const next=Number((usd*budget/quote.total).toFixed(2));
    if(next===usd || !(next>0 && next<budget*3))return null;
    usd=next;
  }
  return null;
}

async function eritrea(page:Page,budget:number){
  // A zero-valued placeholder renders before the widget is hydrated.
  await page.waitForLoadState("load",{timeout:8000}).catch(()=>undefined);
  await page.waitForTimeout(2000);
  const field=page.locator("#send");
  for(let i=0;i<18;i++){
    // Hydration can clear the initial value after the exchange rate appears.
    if(i===0 || (i===5 && !decimal(await field.inputValue()))){
      await field.fill(String(budget));
      await field.press("Tab");
    }
    await page.waitForTimeout(500);
    const q=readTalk(await page.locator("body").innerText(),budget,await page.locator(".h-line-through:visible").filter({hasText:/Fee:/}).count()===1);
    if(q && decimal(await field.inputValue())===budget && decimal(await page.locator("#recieve").inputValue())===q.payout)return q;
  }
  return null;
}

export async function ukQuotes(input:PriceCheckInput,now:Date,newPage:()=>Promise<Page>):Promise<PriceRow[]> {
  const c=input.context;
  const route=ukTickets.find(t=>t.amount===input.amount && t.from===input.sourceCurrency && t.to===input.destinationCurrency
    && t.origin===c?.country && t.destination===input.destinationCountry);
  if(!route || c?.direction!=="send" || c.profile!=="personal" || c.purpose!=="personal" || c.paymentMethod)return [];
  const isTalk=route.slug==="talkremit";
  const url=isTalk?talk:iftin;
  const page=await newPage();
  try {
    if(!(await page.goto(url,{waitUntil:"domcontentloaded"}))?.ok() || page.url()!==url)return [];
    const q=await (isTalk?eritrea:somalia)(page,input.amount);
    if(!q || page.url().split("?")[0]!==url)return [];
    const name=isTalk?"TalkRemit":"Iftin Express";
    return [{
      providerSlug:route.slug,providerName:name,basis:"live_public",side:"payer",senderCountry:"GB",
      product:{id:route.slug+":"+route.destination,label:name+" · "+route.destination},
      source:{label:name+" transfer calculator",url},rate:q.rate,recipientAmount:q.payout,
      feeCurrency:"GBP",feeAmount:q.fee,partial:true,costComplete:false,delivery:null,totalCostPct:null,
      observedAt:now.toISOString(),expiresAt:new Date(+now+7_200_000).toISOString(),
      ...(q.original!==undefined?{feeItems:[{label:"Standard fee",amount:q.original},{label:"Displayed discount",amount:q.fee-q.original}]}:{}),
      notes:[q.original!==undefined?"Discount shown. Confirm eligibility before sending.":"Indicative public price. Confirm funding and delivery methods.",
        isTalk?"Exchange rates can vary by service.":"USD payout in Somalia only."],
    }];
  } finally { await page.close().catch(()=>undefined); }
}
