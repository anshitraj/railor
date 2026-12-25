import { describe, expect, it, vi } from "vitest";
import { comparePrices, type PriceCheckResult, type PriceRow } from "@railor/core";
import { HOUR, type Ticket } from "./collection-plan";
import { capture, matchedGroups } from "./intraday";
import { proposalGate } from "./price-decision";
import { evaluateEvidence } from "./portfolio-evidence";
import { permittedWindows } from "./window-access";

vi.mock("server-only",()=>({}));
const ticket:Ticket={from:"USD",to:"INR",profile:"personal",amount:1000};
const now=Date.parse("2026-12-21T10:05:00Z");
const at=(stamp:number)=>new Date(stamp).toISOString();
const unknown={status:"unconfirmed",priceApplicable:false} as NonNullable<PriceRow["profileAssessment"]>;
const row:PriceRow={
  providerName:"Western Union",providerSlug:"western-union",basis:"live_public",senderCountry:"US",
  source:{url:"https://www.westernunion.com/us/en/web/send-money/start",label:"Public calculator"},
  product:{id:"western-union:us-500",label:"Direct to bank"},paymentMethods:["local_bank","transfer_service"],
  observedMethods:{payIn:"Bank transfer",payOut:"Bank deposit"},profileAssessment:unknown,
  observedAt:at(now),expiresAt:at(now+900_000),feeCurrency:"USD",feeAmount:5,recipientAmount:79600,
  rate:80,notes:[],delivery:null,totalCostPct:null,partial:true,
};
const remitly:PriceRow={...row,providerName:"Remitly",providerSlug:"remitly",
  product:{id:"remitly:usd-inr-bank",label:"Bank"},side:"payer",
  source:{url:"https://www.remitly.com/us/en/currency-converter/usd-to-inr-rate",label:"Public calculator"},
  observedMethods:{payIn:"BANK",payOut:"BANK_DEPOSIT"},feeAmount:6,recipientAmount:79520};
function result(...rows:PriceRow[]):PriceCheckResult {
  return {rows,unavailable:[],generatedAt:at(now),reference:{rate:80,source:"Sample",observedAt:at(now)},
    input:{sourceCurrency:"USD",destinationCurrency:"INR",destinationCountry:"IN",amount:1000,
      context:{country:"US",profile:"personal",paymentMethod:"local_bank",direction:"send",purpose:"personal"}}};
}
function record(hoursAgo:number) {
  const stamp=now-hoursAgo*HOUR;
  const sample=result(...[row,remitly].map(q=>({...q,observedAt:at(stamp),expiresAt:at(stamp+900_000)})));
  sample.reference!.observedAt=at(stamp);
  return {id:"sample"+hoursAgo,slot:at(stamp-300_000),payload:capture(ticket,sample,stamp),signals:[]};
}
describe("published sender profile evidence",()=>{
  it("only documents Ria US bank deposits with both selected methods",()=>{
    const ria:PriceRow={...row,providerSlug:"ria",providerName:"Ria",
      source:{url:"https://www.riamoneytransfer.com/en-us/",label:"Calculator"},
      product:{id:"ria:us-bank",label:"Bank deposit"},observedMethods:{payIn:"Bank account",payOut:"Bank deposit"}};
    expect(capture(ticket,result(ria),now).profileSources?.[0]?.url).toBe("https://www.riamoneytransfer.com/en-us/send-money-to-india/");
    for(const edit of [{observedMethods:undefined},{senderCountry:"GB"},{reportedDiscount:true},
      {observedMethods:{payIn:"Bank account",payOut:"Cash pickup"}}])
      expect(capture(ticket,result({...ria,...edit}),now).profileSources).toBeUndefined();
  });
  it("documents Ria US bank transfers to Germany only on the reviewed product and terms",()=>{
    const stamp=Date.parse("2026-12-24T09:05:00Z");
    const base:PriceRow={...row,observedAt:at(stamp),expiresAt:at(stamp+900_000),
      rate:0.9,feeAmount:5,recipientAmount:895.5};
    const ria:PriceRow={...base,providerSlug:"ria",providerName:"Ria",
      source:{url:"https://www.riamoneytransfer.com/en-us/",label:"Calculator"},
      product:{id:"ria:us-bank",label:"Bank deposit"},observedMethods:{payIn:"Bank account",payOut:"Bank deposit"}};
    const route={...ticket,to:"EUR"};
    function sample(...rows:PriceRow[]) {
      const data=result(...rows);
      data.input={...data.input,destinationCountry:"DE",destinationCurrency:"EUR"};
      data.reference={source:"Synthetic",rate:0.9,observedAt:at(stamp)};
      data.generatedAt=at(stamp);
      return data;
    }
    const saved=capture(route,sample(base,ria),stamp);
    expect(saved.profileSources).toEqual([
      {index:0,url:"https://www.westernunion.com/us/en/send-money-to-germany.html",reviewedOn:"2026-12-20"},
      {index:1,url:"https://www.riamoneytransfer.com/en-us/send-money-to-germany/",reviewedOn:"2026-12-23"},
    ]);
    expect(matchedGroups(saved.rows.filter(q=>q.eligibility==="documented"))).toHaveLength(1);
    const edits:Partial<PriceRow>[]=[
      {observedMethods:undefined},{observedMethods:{payIn:"Debit card",payOut:"Bank deposit"}},
      {observedMethods:{payIn:"Bank account",payOut:"Cash pickup"}},{senderCountry:"GB"},
      {source:{url:"https://www.riamoneytransfer.com/en-gb/",label:"Calculator"}},
      {product:{id:"ria:gb-bank",label:"Bank deposit"}},{reportedDiscount:true},{costComplete:false},
      {publicOffer:{kind:"first_transfer",fundingMethod:"Bank account",payoutMethod:"Bank deposit",displayUntil:at(stamp+60_000)}},
    ];
    for(const edit of edits) expect(capture(route,sample({...ria,...edit}),stamp).profileSources).toBeUndefined();
    const business=sample(ria);
    business.input.context={...business.input.context!,profile:"business",purpose:"services"};
    expect(capture({...route,profile:"business"},business,stamp).profileSources).toBeUndefined();
    const wrongCountry=sample(ria);
    wrongCountry.input.destinationCountry="FR";
    expect(()=>capture(route,wrongCountry,stamp)).toThrow("Wrong capture scope");
  });
  it.each(["BankDeposit","CashPickup"])("checks Ria’s echoed %s selection before assigning German scope",async deliveryMethod=>{
    const stamp=new Date("2026-12-24T10:05:00Z");
    const fetcher=vi.fn<typeof fetch>(async url=>{
      if(String(url)==="https://public.riamoneytransfer.com/Authorization/session")
        return Response.json({authToken:{jwtToken:"synthetic-calculator-session"}});
      if(String(url)==="https://public.riamoneytransfer.com/MoneyTransferCalculator/Calculate")
        return Response.json({model:{transferDetails:{
          selections:{countryTo:"DE",currencyFrom:"USD",currencyTo:"EUR",amountFrom:200,
            paymentMethod:"BankAccount",deliveryMethod},
          calculations:{amountFrom:200,amountTo:180,exchangeRate:0.9,transferFee:2,totalFeesAndTaxes:2},
        }}});
      return new Response(null,{status:404});
    });
    const prices=await comparePrices({amount:200,sourceCurrency:"USD",destinationCurrency:"EUR",
      destinationCountry:"DE",includeMarket:false,
      context:{country:"US",direction:"send",profile:"personal",purpose:"personal",paymentMethod:"local_bank"}},
      {fetcher,now:stamp});
    prices.reference={source:"Synthetic",rate:0.9,observedAt:stamp.toISOString()};
    const saved=capture({...ticket,to:"EUR",amount:200},prices,stamp.getTime());
    const observed=saved.rows.find(q=>q.slug==="ria");
    if(deliveryMethod==="CashPickup") {
      expect(observed).toBeUndefined();
      expect(saved.profileSources).toBeUndefined();
    } else {
      expect(observed).toMatchObject({payIn:"Bank",payOut:"Bank",eligibility:"documented",reason:null});
      expect(saved.profileSources?.[0]?.url).toBe("https://www.riamoneytransfer.com/en-us/send-money-to-germany/");
    }
  });
  it("unlocks proposals on documented product pairs and automated scenarios only after repeated checks",()=>{
    const latest=record(0);
    expect(latest.payload.profileSources?.map(x=>x.url)).toEqual([
      "https://www.westernunion.com/us/en/send-money-to-india.html",
      "https://www.remitly.com/us/en/india/pricing",
    ]);
    expect(proposalGate(latest,latest.payload.rows[0]!,now).issue).toBeFalsy();
    const terms={...ticket,payIn:"Bank",payOut:"Bank",exclude:""} as const;
    expect(evaluateEvidence(terms,[latest],now).reason).toContain("three matched checks");
    expect(evaluateEvidence(terms,[latest,record(1),record(2)],now)).toMatchObject({reason:"",repeats:3});
    const grant={organization:"sample",provider:row.providerSlug,product:row.product!.id,host:"www.westernunion.com",
      ...ticket,startsAt:at(now-HOUR),expiresAt:at(now+HOUR)};
    const exported=permittedWindows([latest],"sample",now,JSON.stringify([grant]));
    expect(exported[0]?.quotes).toHaveLength(1);
    expect(JSON.stringify(exported)).not.toMatch(/remitly|send-money-to-india|profileSources/);
  });
  it("refuses to infer checkout eligibility, methods, country coverage or promotions",()=>{
    const edits:Partial<PriceRow>[]=[
      {product:{id:"western-union:us-000",label:"Unknown"}}, {senderCountry:undefined},
      {observedMethods:{payIn:"Debit card",payOut:"Bank deposit"}},
      {source:{url:"https://example.invalid/us/en/web/send-money/start",label:"No scope"}},
      {reportedDiscount:true},{profileAssessment:undefined},{requestedProfile:"business"},
      {publicOffer:{kind:"first_transfer",fundingMethod:"Bank",payoutMethod:"Bank deposit",displayUntil:at(now+60_000)}},
    ];
    for(const edit of edits) {
      const observation=capture(ticket,result({...row,...edit}),now);
      expect(observation.rows[0]?.eligibility).toBe("unconfirmed");
      expect(observation.profileSources).toBeUndefined();
    }
    expect(capture(ticket,result({...row,reportedDiscount:true}),now).rows[0]?.offer).toBe("discount");
    const unsupported=capture(ticket,result({...row,profileAssessment:{...unknown,status:"not_supported"}}),now);
    expect(unsupported.rows).toHaveLength(0);
    const business=result(row,remitly);
    business.input.context={...business.input.context!,profile:"business",purpose:"services"};
    expect(capture({...ticket,profile:"business"},business,now).profileSources).toBeUndefined();
  });
  it("requires an explicitly requested and allowed business option for Wise India",()=>{
    const wise:PriceRow={...row,providerSlug:"wise",providerName:"Wise",requestedProfile:"business",
      optionScope:{...ticket,profile:"business"},
      product:{id:"wise:send",label:"Wise"},source:{url:"https://wise.com/",label:"Wise"},
      observedMethods:{payIn:"BANK_TRANSFER",payOut:"BANK_TRANSFER"},costComplete:true};
    const sample=result(wise,{...wise,requestedProfile:undefined});
    sample.input.context={...sample.input.context!,profile:"business",purpose:"services"};
    const proof=capture({...ticket,profile:"business"},sample,now);
    expect(proof.rows.map(q=>q.eligibility)).toEqual(["documented","unconfirmed"]);
    expect(proof.profileSources?.[0]?.url).toContain("guide-to-inr-transfers");
  });
});

describe("future business captures", () => {
  const stamp = new Date("2026-12-26T09:00:00Z");
  const ticket: Ticket = { from: "GBP", to: "NGN", amount: 1000, profile: "business" };
  const context = { profile: "business", country: "GB", direction: "send", purpose: "services", paymentMethod: "local_bank" } as const;

  async function bankQuotes() {
    const terms = { sourceCurrency: "GBP", targetCurrency: "NGN", sourceAmount: 1000 };
    const fetcher: typeof fetch = async url => {
      if (String(url).endsWith("/v3/quotes")) return Response.json({ ...terms, rate: 1000, paymentOptions: [{
        ...terms, payIn: "BANK_TRANSFER", payOut: "BANK_TRANSFER", disabled: false, allowedProfileTypes: ["BUSINESS"],
        targetAmount: 995000, fee: { total: 5 },
      }] });
      if (String(url).includes("my.transfergo.com/api/booking/quotes")) return Response.json({ options: [{
        code: "bank-ngLocalAccountNgn", corridor: { fromCountry: "GB", toCountry: "NG" },
        bookingToken: ["fixture", Buffer.from(JSON.stringify({ transferRoute: { senderType: "business" } })).toString("base64url"), "fixture"].join("."),
        promotion: { isApplied: false, isFxDiscountApplied: false }, availability: { isAvailable: true },
        payIn: { code: "bank" }, payOut: { code: "ngLocalAccountNgn", supportedTypes: ["business"] },
        sendingAmount: { currency: "GBP", value: 1000 }, totalSendingAmount: { currency: "GBP", value: 1000 },
        receivingAmount: { currency: "NGN", value: 998000 }, rate: { fromCurrency: "GBP", toCurrency: "NGN", value: 1000 },
        fee: { currency: "GBP", value: 2 },
      }] });
      return new Response(null, { status: 404 });
    };
    const data = await comparePrices({ ...terms, amount: ticket.amount, destinationCountry: "NG", destinationCurrency: "NGN",
      context, includeMarket: false }, { now: stamp, fetcher });
    return { ...data, rows: data.rows.filter(row => ["wise", "transfergo"].includes(row.providerSlug) && row.basis === "live_public"),
      reference: { rate: 1000, source: "Synthetic benchmark", observedAt: stamp.toISOString() } };
  }

  it("retains the approved product pages and review dates for both business bank prices", async () => {
    const data = await bankQuotes();
    expect(data.rows).toHaveLength(2);
    const sample = capture(ticket, data, stamp.getTime());
    expect(sample.profileSources).toHaveLength(2);
    expect(sample.profileSources?.map(p => p.url)).toEqual(expect.arrayContaining([
      "https://www.transfergo.com/business", expect.stringContaining("/guide-to-ngn-transfers"),
    ]));
    expect(sample.profileSources?.every(p => p.reviewedOn === "2026-12-25")).toBe(true);
    expect(sample.rows.filter(r => r.eligibility === "documented")).toHaveLength(2);
    expect(data.rows.every(row => row.profileAssessment?.status === "unconfirmed")).toBe(true);
  });

  it("rejects unrelated terms, unsupported methods, missing sources and earlier observations", async () => {
    const data = await bankQuotes();
    for (const row of data.rows) {
      for (const patch of [
        { optionScope: { ...ticket, amount: 1001 } }, { optionScope: { ...ticket, profile: "personal" as const } },
        { source: { label: "Unrelated", url: "https://example.test/other" } },
        { observedMethods: { payIn: "Card", payOut: "Bank deposit" } },
        { profileAssessment: { ...row.profileAssessment!, sources: [] } },
        { profileAssessment: { ...row.profileAssessment!, priceApplicable: false } },
        { reportedDiscount: true }, { missing: ["Unknown payout fee"] },
        { partial: true }, { costComplete: false },
      ]) {
        expect(capture(ticket, { ...data, rows: [{ ...row, ...patch }] }, stamp.getTime()).profileSources).toBeUndefined();
      }
    }
    const before = Date.parse("2026-12-24T10:00:00Z");
    const rows = data.rows.map(row => ({ ...row, observedAt: at(before), expiresAt: at(before + 900_000) }));
    const reference = { ...data.reference, observedAt: at(before) };
    expect(capture(ticket, { ...data, rows, reference }, before).profileSources).toBeUndefined();
  });
});

describe("future personal bank captures", () => {
  const stamp = new Date("2026-12-26T09:00:00Z");
  const ticket: Ticket = { from: "AED", to: "PHP", amount: 5000, profile: "personal" };
  const context = { profile: "personal", country: "AE", direction: "send", purpose: "personal", paymentMethod: "local_bank" } as const;

  it("requires a matching bank option and both dated guides before documenting the new route", async () => {
    const terms = { sourceCurrency: "AED", targetCurrency: "PHP", sourceAmount: ticket.amount };
    const fetcher: typeof fetch = async url => String(url).endsWith("/v3/quotes")
      ? Response.json({ ...terms, rate: 10, paymentOptions: [{
          ...terms, payIn: "BANK_TRANSFER", payOut: "BANK_TRANSFER", disabled: false, allowedProfileTypes: ["PERSONAL"],
          targetAmount: 49950, fee: { total: 5 },
        }] })
      : new Response(null, { status: 404 });
    const prices = await comparePrices({ sourceCurrency: ticket.from, destinationCurrency: ticket.to, amount: ticket.amount,
      context, destinationCountry: "PH", includeMarket: false }, { now: stamp, fetcher });
    const row = prices.rows.find(r => r.providerSlug === "wise" && r.basis === "live_public")!;
    const data = { ...prices, rows: [row], reference: { rate: 10, source: "Synthetic benchmark", observedAt: stamp.toISOString() } };
    const sample = capture(ticket, data, stamp.getTime());
    expect(sample.rows[0]?.eligibility).toBe("documented");
    expect(sample.profileSources?.[0]).toMatchObject({ reviewedOn: "2026-12-25", url: expect.stringContaining("guide-to-php-transfers") });
    const review = row.profileAssessment!;
    for (const patch of [
      { optionScope: { ...ticket, amount: 1000 } }, { requestedProfile: "business" as const },
      { observedMethods: { payIn: "BALANCE", payOut: "BANK_TRANSFER" } },
      { profileAssessment: { ...review, sources: review.sources.filter(s => !s.url.includes("/guide-to-aed-")) } },
      { profileAssessment: { ...review, sources: review.sources.filter(s => !s.url.includes("/guide-to-php-")) } },
      { profileAssessment: { ...review, reviewedAt: "2026-12-24" } }, { profileAssessment: { ...review, priceApplicable: false } },
      { partial: true }, { costComplete: false }, { reportedDiscount: true },
    ]) {
      expect(capture(ticket, { ...data, rows: [{ ...row, ...patch }] }, stamp.getTime()).profileSources).toBeUndefined();
    }
    const before = Date.parse("2026-12-24T09:00:00Z");
    const prior = { ...row, observedAt: at(before), expiresAt: at(before + 900_000) };
    expect(capture(ticket, { ...data, rows: [prior], reference: { ...data.reference, observedAt: at(before) } }, before).profileSources).toBeUndefined();
  });
});

describe("UK company rates by transfer amount", () => {
  it("requires the exact bank option, amount, payout, source and business evidence", () => {
    const stamp = Date.parse("2026-12-26T08:00:00Z");
    const ticket: Ticket = { from: "GBP", to: "EUR", amount: 1000, profile: "business" };
    const url = "https://www.globalwebpay.com/international-business-payments";
    const gb: PriceRow = {
      ...row, providerName: "GlobalWebPay", providerSlug: "globalwebpay", senderCountry: "GB", side: "payer",
      source: { label: "Calculator", url: "https://www.globalwebpay.com/germany" },
      product: { id: "globalwebpay:gb-de-business-bank", label: "Example UK bank payment" },
      optionScope: { from: "GBP", to: "EUR", amount: 1000, profile: "business", selection: "published_band" },
      profileAssessment: { ...unknown, priceApplicable: true, sources: [{ label: "UK companies", url }], reviewedAt: "2026-12-25" },
      feeCurrency: "GBP", feeAmount: 3, recipientAmount: 1994, rate: 2, costComplete: true, partial: false,
      observedAt: at(stamp - 60_000), expiresAt: at(stamp + 60_000),
    };
    const wise: PriceRow = { ...gb, providerName: "Wise", providerSlug: "wise", requestedProfile: "business",
      product: { id: "wise:send", label: "Bank" }, optionScope: { ...gb.optionScope!, selection: undefined },
      observedMethods: { payIn: "BANK_TRANSFER", payOut: "BANK_TRANSFER" },
      source: { label: "Calculator", url: "https://wise.com/" },
      profileAssessment: { ...unknown, priceApplicable: true, reviewedAt: "2026-12-25", sources: [
        { label: "Guide", url: "https://wise.com/help/articles/2932149/guide-to-eur-transfers" },
      ] } };
    const check = (edit: Partial<PriceRow> = {}) => capture(ticket, {
      ...result(), rows: [{ ...gb, ...edit }, wise], generatedAt: at(stamp),
      reference: { rate: 2, source: "Synthetic", observedAt: at(stamp) },
      input: { sourceCurrency: "GBP", destinationCurrency: "EUR", destinationCountry: "DE", amount: 1000,
        context: { profile: "business", country: "GB", direction: "send", purpose: "services", paymentMethod: "local_bank" } },
    }, stamp);
    expect(check().profileSources).toContainEqual({ index: 0, url, reviewedOn: "2026-12-25" });
    expect(matchedGroups(check().rows.filter(r => r.eligibility === "documented"))).toHaveLength(1);
    const edits: Partial<PriceRow>[] = [
      { observedMethods: { payIn: "Debit card", payOut: "Bank deposit" } }, { optionScope: undefined },
      { optionScope: { ...gb.optionScope!, amount: 1001 } }, { optionScope: { ...gb.optionScope!, to: "USD" } },
      { optionScope: { ...gb.optionScope!, selection: undefined } }, { requestedProfile: "personal" },
      { profileAssessment: { ...unknown, priceApplicable: true } }, { profileAssessment: { ...gb.profileAssessment!, reviewedAt: "2026-12-20" } },
      { source: { label: "Other", url: "https://www.globalwebpay.com/usa" } }, { feeAmount: 1 }, { product: undefined },
    ];
    for (const edit of edits) expect(check(edit).profileSources?.some(s => s.url === url) ?? false).toBe(false);
  });
});

describe("UAE company balances", () => {
  it("preserves independent funding groups and requires exact product and invoice evidence", () => {
    const at = Date.parse("2026-12-26T08:10:00Z");
    const ticket: Ticket = { from: "AED", to: "INR", amount: 5000, profile: "business" };
    const url = "https://www.alaan.com/superpay";
    const alaan: PriceRow = {
      ...row, providerName: "Alaan", providerSlug: "alaan", senderCountry: "AE", requestedProfile: "business",
      source: { label: "Calculator", url: "https://www.alaan.com/fx-calculator/aed-to-inr" },
      product: { id: "alaan:ae-in-superpay", label: "Test supplier" }, paymentMethods: ["transfer_service"],
      optionScope: { from: "AED", to: "INR", amount: 5000, profile: "business" },
      observedMethods: { payIn: "Balance", payOut: "Bank deposit" }, profileAssessment: {
        ...unknown, priceApplicable: true, sources: [{ label: "Test invoice scope", url }], reviewedAt: "2026-12-25",
      },
      feeCurrency: "AED", feeAmount: 0, recipientAmount: 10000, rate: 2, costComplete: true, partial: false,
      observedAt: new Date(at - 60_000).toISOString(), expiresAt: new Date(at + 60_000).toISOString(),
    };
    const bank: PriceRow = { ...alaan, providerSlug: "another", providerName: "Another", paymentMethods: ["local_bank"],
      observedMethods: { payIn: "Bank transfer", payOut: "Bank deposit" }, product: { id: "test-bank", label: "Bank" } };
    const check = (edit: Partial<PriceRow> = {}) => capture(ticket, {
      ...result(), rows: [{ ...alaan, ...edit }, bank],
      reference: { rate: 2, source: "sample reference", observedAt: new Date(at).toISOString() },
      input: { sourceCurrency: "AED", destinationCurrency: "INR", destinationCountry: "IN", amount: 5000,
        context: { profile: "business", country: "AE", direction: "send", purpose: "services" } },
    }, at);
    const captured = check();
    expect(captured.rows.map(r => [r.payIn, r.reason])).toEqual([["Balance", null], ["Bank", null]]);
    expect(matchedGroups(captured.rows)).toEqual([]);
    expect(captured.profileSources).toEqual([{ index: 0, url, reviewedOn: "2026-12-25" }]);
    for (const edit of [
      { product: undefined }, { profileAssessment: { ...unknown, priceApplicable: true } },
      { observedMethods: { payIn: "Card", payOut: "Bank deposit" } }, { feeAmount: 2 },
    ]) expect(check(edit).profileSources).toBeUndefined();
    expect(check({ observedAt: new Date(at - 16 * 60_000).toISOString() }).rows).toHaveLength(1);
  });
});
