import type { Page } from "playwright-core";
import type { PriceCheckInput, PriceRow } from "../pricing.js";

const products = [
  { slug:"fast-remit", name:"Fast Remit", url:"https://www.fastremit.com.au/", amount:500, country:"BD", currency:"BDT" },
  { slug:"orbitremit", name:"OrbitRemit", url:"https://www.orbitremit.com/", amount:500, country:"PH", currency:"PHP" },
  { slug:"rocket-remit", name:"Rocket Remit", url:"https://www.rocketremit.com/au/country/transfer_money_the_philippines/", amount:200, country:"PH", currency:"PHP" },
] as const;

const value = (s:string) => /^(?:\d+|\d{1,3}(?:,\d{3})+)(?:\.\d+)?$/.test(s) ? Number(s.replaceAll(",","")) : NaN;
const pageText = async (p:Page) => (await p.locator("body").innerText()).replace(/\s+/g," ");
const currentFee = (text:string) => value(text.match(/\$([\d.]+) transfer fee for any amount/i)?.[1] ?? "");
type Quote = { rate:number; payout:number; fee:number };

export function readAustralianPrice(slug:string, text:string, budget:number, entered:number, received?:number):Quote|null {
  if (!(budget>0 && entered>0 && Number.isFinite(budget))) return null;
  if (slug==="fast-remit") {
    const fee=currentFee(text);
    const quote=text.match(/Converted Amount @ Rate ([\d.]+) BDT ([\d,.]+) Send Money/);
    if (!quote || entered+fee!==budget) return null;
    const rate=value(quote[1]!), payout=value(quote[2]!);
    return rate>0 && payout>0 && Math.abs(entered*rate-payout)<=0.01 ? {rate,payout,fee} : null;
  }
  if (entered!==budget) return null;
  if (slug==="orbitremit") {
    const quote=text.match(/You send AUD Recipient gets PHP ([\d,.]+) How to receive Bank Promo rate 1 AUD = ([\d.]+) PHP Send now Promo rate applies to first transfer up to \$([\d,]+)/);
    if (!quote || !text.includes("First transfer is fee-free.") || !text.includes("Promo rate for new customers.")
      || !text.includes("only and applies when you pay via bank transfer or PayID") || !(value(quote[3]!)>=budget)) return null;
    const payout=value(quote[1]!), rate=value(quote[2]!);
    return rate>0 && payout>0 && Math.abs(entered*rate-payout)<=0.01 ? {rate,payout,fee:0} : null;
  }
  if (slug!=="rocket-remit") return null;
  const quote=text.match(/You send AUD Your first transfer has a promo rate! 1 AUD = (\d+\.\d{3,6}) PHP Receiver gets PHP Send amount: ([\d,.]+) AUD First transfer FREE: ([\d,.]+) AUD Total to Pay: ([\d,.]+) AUD Receive amount: ([\d,.]+) PHP/);
  if (!quote || value(quote[2]!)!==budget || value(quote[3]!)!==0 || value(quote[4]!)!==budget) return null;
  const rate=value(quote[1]!), payout=value(quote[5]!);
  // The widget rounds FX to three decimals after computing the actual payout.
  const halfUnit=0.5 * 10 ** -(quote[1]!.split(".")[1]!.length);
  return payout===received && rate>0 && payout>0 && Math.abs(budget*rate-payout)<=halfUnit*budget+0.005001
    ? {rate,payout,fee:0} : null;
}

async function read(page:Page, product:typeof products[number]):Promise<Quote|null> {
  const {slug,amount}=product;
  const fast=slug==="fast-remit", rocket=slug==="rocket-remit";
  const field=page.locator(fast?"#samount":rocket?"#mat-input-0":"#hero-send-amount");
  if (fast) {
    const fee=currentFee(await pageText(page));
    if (!(fee>=0 && fee<amount && Number.isInteger(fee))) return null;
    await page.locator("#tcc").selectOption({label:"Bangladesh (BDT)"});
    await field.fill("");
    await field.pressSequentially(String(amount-fee),{delay:60});
  } else {
    await page.getByText(rocket?/Your first transfer has a promo rate!/:/Promo rate applies to first transfer up to/).first().waitFor({timeout:14000});
    await field.fill(String(amount));
  }
  await field.press("Tab");
  for (let i=0;i<12;i++) {
    await page.waitForTimeout(450);
    if (fast && (await page.locator("#fcc option:checked").innerText()!=="AUD"
      || (await page.locator("#tcc option:checked").innerText()).trim()!=="Bangladesh (BDT)"
      || await page.locator("#wrates option:checked").innerText()!=="Bank ET")) return null;
    const quote=readAustralianPrice(slug,await pageText(page),amount,value(await field.inputValue()),
      rocket?value(await page.locator("#mat-input-1").inputValue()):undefined);
    if (quote) return quote;
  }
  return null;
}

export async function australianQuotes(input:PriceCheckInput,now:Date,newPage:()=>Promise<Page>):Promise<PriceRow[]> {
  const c=input.context;
  if (c?.country!=="AU" || c.direction!=="send" || c.profile!=="personal" || c.purpose!=="personal" ||
    c.paymentMethod || input.sourceCurrency!=="AUD") return [];
  const product=products.find(p=>p.amount===input.amount && p.currency===input.destinationCurrency && p.country===input.destinationCountry);
  if (!product) return [];
  const {slug,name,url}=product;
  const page=await newPage();
  try {
    const atSource=()=>page.url().split("#")[0]===url;
    if (!(await page.goto(url,{waitUntil:"domcontentloaded"}))?.ok() || !atSource()) return [];
    const q=await read(page,product);
    if (!q || !atSource()) return [];
    const expiresAt=new Date(+now+7_200_000).toISOString();
    const first=slug!=="fast-remit", orbit=slug==="orbitremit";
    const payIn=orbit?"Bank transfer":"", payOut=slug==="rocket-remit"?"":"Bank deposit";
    return [{
      providerSlug:slug,providerName:name,basis:"live_public",side:"payer",senderCountry:"AU",
      product:{id:slug+":au-"+product.country,label:name+(first?" · First transfer":" · Bank ET")},
      source:{label:name+" public calculator",url},observedAt:now.toISOString(),expiresAt,
      rate:q.rate,recipientAmount:q.payout,feeAmount:q.fee,feeCurrency:"AUD",observedMethods:{payIn,payOut},
      partial:true,costComplete:false,delivery:null,totalCostPct:null,
      ...(first?{publicOffer:{kind:"first_transfer" as const,displayUntil:expiresAt,
        fundingMethod:payIn||"Unspecified",payoutMethod:payOut||"Unspecified"}}:{}),
      notes:[first ? (orbit?"New customers only. First transfer by bank transfer or PayID.":"First transfer promotion. Confirm eligibility and delivery method.")
        :"Bank ET payout for the principal after reserving the advertised flat fee. Confirm the final debit at checkout."],
    }];
  } finally { await page.close().catch(()=>undefined); }
}
