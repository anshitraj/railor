import { it, expect, vi } from "vitest";
import { australianQuotes, readAustralianPrice } from "../public-pricing/extra-au.js";
import { pangeaOffer, pangeaWelcome } from "../public-pricing/pangea-offer.js";
import type { PriceCheckInput } from "../pricing.js";

it("reconciles the Fast Remit principal, current flat fee and exact payout",()=>{
  const text="$8 transfer fee for any amount Converted Amount @ Rate 12.345 BDT 1,234.50 Send Money";
  expect(readAustralianPrice("fast-remit",text,108,100)).toEqual({fee:8,payout:1234.5,rate:12.345});
  for(const bad of [text.replace("$8","$7"),text.replace("1,234.50","1,230"),text.replace("BDT","INR"),text.replace("any","selected")])
    expect(readAustralianPrice("fast-remit",bad,108,100)).toBeNull();
});

it("requires OrbitRemit's waiver, funding condition, budget cap and bank payout",()=>{
  const text="First transfer is fee-free. Promo rate for new customers. You send AUD Recipient gets PHP 1,250 How to receive Bank Promo rate 1 AUD = 12.50 PHP Send now Promo rate applies to first transfer up to $120 only and applies when you pay via bank transfer or PayID";
  expect(readAustralianPrice("orbitremit",text,100,100)?.rate).toBe(12.5);
  for(const bad of [text.replace("120","99"),text.replace("Bank","Cash"),text.replace("fee-free","discounted"),text.replace("PayID","other"),text.replace("1,250","0")])
    expect(readAustralianPrice("orbitremit",bad,100,100)).toBeNull();
});

it("allows only the displayed precision of Rocket Remit and cross-checks both payout fields",()=>{
  const text="You send AUD Your first transfer has a promo rate! 1 AUD = 12.122 PHP Receiver gets PHP Send amount: 100.00 AUD First transfer FREE: 0.00 AUD Total to Pay: 100.00 AUD Receive amount: 1,212.24 PHP";
  expect(readAustralianPrice("rocket-remit",text,100,100,1212.24)?.payout).toBe(1212.24);
  expect(readAustralianPrice("rocket-remit",text,100,100,1212.20)).toBeNull();
  for(const bad of [text.replace("12.122","12.123"),text.replace("FREE: 0","FREE: 1"),text.replace("Pay: 100","Pay: 101")])
    expect(readAustralianPrice("rocket-remit",bad,100,100,1212.24)).toBeNull();
});

it("never takes Pangea's crossed-out rate or assumes a waiver above the promotion cap",()=>{
  const card="Special New Customer Rate* 1 USD = 10.00 12.00 MXN You send USD They get MXN Transfer Fee 0 USD** Get Started";
  const terms="The promotional rate applies to the first $310 USD transferred. This promotion waives transfer fees for qualifying transactions. Additional credit card transaction fees apply.";
  expect(pangeaWelcome(card,terms,"10.00",300,3600)).toEqual({rate:12,payout:3600});
  expect(pangeaWelcome(card,terms,"10.00",300,3000)).toBeNull();
  expect(pangeaWelcome(card,terms,"12.00",300,3600)).toBeNull();
  expect(pangeaWelcome(card,terms.replace("310","200"),"10.00",300,3600)).toBeNull();
  expect(pangeaWelcome(card.replace("Fee 0","Fee 1"),terms,"10.00",300,3600)).toBeNull();
});

it("does not open browsers for mismatched routes, profiles, methods or budgets",async()=>{
  const open=vi.fn(async()=>{throw Error("Unexpected browser");});
  for(const [adapter,country,from,to,destination,amount] of [
    [australianQuotes,"AU","AUD","PHP","PH",500],[pangeaOffer,"US","USD","MXN","MX",300],
  ] as const){
    const t:PriceCheckInput={sourceCurrency:from,destinationCurrency:to,destinationCountry:destination,amount,
      context:{country,profile:"personal",direction:"send",purpose:"personal"}};
    for(const input of [{...t,amount:123},{...t,destinationCountry:"ES"},{...t,context:{...t.context!,country:"GB"}},
      {...t,context:{...t.context!,profile:"business" as const}},{...t,context:{...t.context!,paymentMethod:"card" as const}}])
      expect(await adapter(input,new Date(),open)).toEqual([]);
  }
  expect(open).not.toHaveBeenCalled();
});
