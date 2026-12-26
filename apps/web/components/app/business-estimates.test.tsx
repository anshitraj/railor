import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { comparePrices, type PriceCheckResult, type PriceRow } from "@railor/core";
import { businessCalculations, businessEstimates, type EstimateRequest } from "../../lib/business-estimates";
import { comparisonView, nextPriceExpiry } from "../../lib/price-view";
import { BusinessEstimates } from "./business-estimates";

const now = Date.parse("2026-12-28T09:00:00Z");
const observedAt = new Date(now).toISOString();
const source = { label: "Example", url: "https://www.airwallex.com/pricing" };
const result = (rows: PriceRow[], from="USD", country="US", to="INR", destination="IN"): PriceCheckResult => ({
  input: { sourceCurrency: from, destinationCurrency: to, destinationCountry: destination, amount: 1000, includeMarket: true,
    context: { profile: "business", direction: "send", purpose: "services", country } },
  generatedAt: observedAt, rows, unavailable: [], reference: { rate: 10, observedAt, source: "Test rate" },
});
function request(...args: Parameters<typeof result>): EstimateRequest {
  const data = result(...args);
  return { result: data, input: { from: data.input.sourceCurrency, to: data.input.destinationCurrency,
    amount: "1000", direction: "send", profile: "business", method: "any" } };
}
const fx: PriceRow = {
  basis: "live_public", providerSlug: "airwallex", providerName: "Airwallex", partial: true, costComplete: false, source,
  observedAt, expiresAt: new Date(now+300000).toISOString(), product: { id:"airwallex:us-public-fx", label:"Test" },
  totalCostPct:null, profileAssessment: {status:"unconfirmed",priceApplicable:false} as PriceRow["profileAssessment"], feeAmount:11.98, feeCurrency:"USD", recipientAmount:8982,
  rate:9, paymentMethods:["local_bank"], side:"payer", senderCountry:"US", delivery:null, notes:[],
  feeItems:[{amount:9.98,label:"FX",includedInRate:true},{amount:2,label:"Bank"}],
};
const fee = { ...fx, basis:"published", publishedFeeOnly:true, feeBreakdown:"Test fee", rate:null, recipientAmount:null,
  feeAmount:10, feeItems:undefined, expiresAt:undefined, providerSlug:"mercury", providerName:"Mercury",
  source:{...source,url:"https://support.mercury.com/hc/en-us/articles/28772836414228-Sending-non-USD-international-wires"},
  product:{id:"mercury:business-fx-wire",label:"Test"} } as PriceRow;

const full = (slug: string): PriceRow => ({ ...fx, providerSlug: slug, basis: "published",
  partial: false, costComplete: true, profileAssessment: undefined });

describe("Indian company service transfers", () => {
  const baroda = { slug: "bank-of-baroda", latest: {
    rate: 98, sellingRate: 100, date: "2026-12-26", time: "02:30 PM",
    source: { label: "Test", url: "https://bankofbaroda.bank.in/business-banking/treasury/forex-card-rates" },
  } };
  const iob = { slug: "indian-overseas-bank", latest: { ...baroda.latest,
    source: { label: "Test", url: "https://www.iob.bank.in/en/forex" },
  } };
  function wire(to: "USD" | "GBP" = "USD", amount = 50_000) {
    const q = request([], "INR", "IN", to, to === "USD" ? "US" : "GB");
    q.result.input.amount = amount;
    q.input.amount = String(amount);
    q.result.reference!.rate = .0101;
    q.indiaSheet = { currency: to, banks: [iob, baroda] };
    return q;
  }
  it.each(["USD", "GBP"] as const)("uses the dated TT selling side and one SWIFT message for %s", to => {
    const q = wire(to);
    expect(businessEstimates(q, now)).toMatchObject([
      { slug: "bank-of-baroda", plan: "Before tax", rate: .01, charge: 1000, principal: 49000, value: 490,
        sourceDate: "2026-12-26", at: "2026-12-26T09:00:00.000Z", expiresAt: "2026-12-29T09:00:00.000Z" },
      { slug: "indian-overseas-bank", rate: .01, charge: 750, principal: 49250, value: 492.50 },
    ]);
    expect(comparisonView(q.result, now).ranked).toHaveLength(0);
    const clock = vi.spyOn(Date, "now").mockReturnValue(now);
    try {
      const html = renderToStaticMarkup(<BusinessEstimates request={q} />);
      expect(html).toContain("FX 26 Dec");
      expect(html).toContain("Bank rate sheet");
      expect(html).toContain("GST, intermediary charges");
      expect(html).not.toMatch(/Public quote|Best payout|data-winner/);
    } finally { clock.mockRestore(); }
  });
  it("rejects stale, future, duplicated or mismatched sheets, missing asks and outliers", () => {
    const q = wire();
    for (const patch of [{ sellingRate: undefined }, { sellingRate: 97 }, { sellingRate: 110 }, { time: null },
      { date: "2026-12-28", time: "02:31 PM" }, { date: "2026-12-25" }, { date: "2026-02-31" },
      { source: iob.latest.source }, { source: undefined }]) {
      q.indiaSheet = { currency: "USD", banks: [{ ...baroda, latest: { ...baroda.latest, ...patch } }] };
      expect(businessEstimates(q, now)).toEqual([]);
    }
    q.indiaSheet = { currency: "USD", banks: [baroda, baroda, iob] };
    expect(businessEstimates(q, now).map(t => t.slug)).toEqual(["indian-overseas-bank"]);
    q.indiaSheet = { currency: "GBP", banks: [iob] };
    expect(businessEstimates(q, now)).toEqual([]);
    q.indiaSheet = { currency: "USD", banks: [iob] };
    q.result.reference = null;
    expect(businessEstimates(q, now)).toEqual([]);
  });
  it("stays within the reviewed business service range and keeps the debit within budget", () => {
    for (const value of [4999, 100001, 10000.015]) expect(businessEstimates(wire("USD", value), now)).toEqual([]);
    const q = wire("USD", 50_000.99);
    expect(businessEstimates(q, now)[0]).toMatchObject({ principal: 49000.99, value: 490 });
    q.result.input.context!.purpose = "goods";
    expect(businessEstimates(q, now)).toEqual([]);
    const bad = wire();
    bad.result.input.destinationCountry = "GB";
    expect(businessEstimates(bad, now)).toEqual([]);
    const ready = wire();
    ready.result.rows = [full("bank-one"), full("bank-two")].map(r => ({ ...r, senderCountry: "IN", feeCurrency: "INR" }));
    expect(businessEstimates(ready, now)).toEqual([]);
  });
});

describe("estimated business payouts", () => {
  it("only illustrates additional Malaysian service tax on MoneyMatch's transfer fee", async () => {
    const q = request([], "MYR", "MY", "AED", "AE");
    q.result.input.amount = 5000;
    q.input.amount = "5000";
    q.result.reference!.rate = 0.81;
    const check = await comparePrices(q.result.input, { now: new Date(now), fetcher: async url => {
      const endpoint = new URL(String(url));
      if (endpoint.hostname === "transfer.moneymatch.co" && endpoint.pathname === "/utility/rate/MYR/AED") return new Response("0.8");
      if (endpoint.hostname === "transfer.moneymatch.co" && endpoint.pathname === "/fees") return new Response("10");
      return new Response(null, { status: 503 });
    } });
    const row = check.rows.find(r => r.providerSlug === "moneymatch")!;
    q.result.rows = [row];
    expect(businessEstimates(q, now)).toMatchObject([{ slug: "moneymatch", principal: 4989.2, charge: 10.8,
      value: 3991.36, plan: "If 8% tax is extra" }]);
    expect(comparisonView(q.result, now).ranked).toEqual([]);
    expect(row.recipientAmount).toBe(3992);
    expect(businessEstimates(q, now + 300_000)).toEqual([]);
    for (const patch of [{ feeAmount: 11 }, { taxIncluded: true }, { taxIncluded: false }, { recipientAmount: 3980 },
      { senderCountry: "SG" }, { reportedDiscount: true }, { partial: false }, { product: undefined }]) {
      q.result.rows = [{ ...row, ...patch }];
      expect(businessEstimates(q, now)).toEqual([]);
    }
    q.result.rows = [row];
    q.result.reference!.rate = 0.9;
    expect(businessEstimates(q, now)).toEqual([]);
  });
  it("shows the fee-adjusted ONEPIP reference only for its exact budget and lifetime", () => {
    const row: PriceRow = {
      ...fx, providerSlug: "onepip", providerName: "ONEPIP", senderCountry: "SG", paymentMethods: ["transfer_service"],
      product: { id: "onepip:sg-my-business", label: "Business transfer" },
      optionScope: { from: "SGD", to: "MYR", profile: "business", amount: 1000 },
      feeAmount: 5, feeCurrency: "SGD", feeItems: [{ label: "Incoming", amount: 1 }, { label: "Outgoing", amount: 4 }],
      rate: 10, recipientAmount: 9950, source: { label: "Business calculator", url: "https://onepip.net/business/sg/en/" },
    };
    const q = request([row], "SGD", "SG", "MYR", "MY");
    expect(businessEstimates(q, now)).toMatchObject([{ slug: "onepip", principal: 995, value: 9950, charge: 5 }]);
    expect(comparisonView(q.result, now).ranked).toEqual([]);
    expect(businessEstimates(q, now + 300_000)).toEqual([]);
    expect(businessEstimates(request([{ ...row, feeAmount: 4 }], "SGD", "SG", "MYR", "MY"), now)).toEqual([]);
  });
  it("converts the remaining principal and only deducts a local fee once", () => {
    const q=request([fx,fee]);
    expect(businessEstimates(q,now).map(e=>[e.slug,e.principal,e.value])).toEqual([
      ["airwallex",998,8982],["airwallex",1000,9000],["mercury",990,9900]]);
    expect(comparisonView(q.result,now).ranked).toEqual([]);
    expect(q.result.rows[1]?.recipientAmount).toBeNull();
    expect(businessEstimates(q,now+300000).map(e=>e.slug)).toEqual(["mercury"]);
    expect(businessEstimates(q,now+86400000)).toEqual([]);
  });
  it("drops ineligible routes, conflicts, and different prices", () => {
    for(const patch of [{feeAmount:7},{senderCountry:"GB"},{feeItems:[]},{recipientAmount:8911},{rate:null},
      {webChecks:[{state:"contradicted"}]},{paymentMethods:["wire"]},{expiresAt:observedAt}]) {
      expect(businessEstimates(request([{...fx,...patch} as PriceRow]),now)).toEqual([]);
    }
    expect(businessEstimates(request([fx],"USD","US","PKR","PK"),now)).toEqual([]);
    const q=request([fx,fee]);
    for(const patch of [{amount:"1050"},{profile:"personal"},{direction:"receive"},{method:"card"}] as const)
      expect(businessEstimates({...q,input:{...q.input,...patch}},now)).toEqual([]);
    expect(businessEstimates(request([full("bank-one"),full("bank-two"),fx,fee]),now)).toEqual([]);
  });
  it("reserves Easner's on-top fee within the budget", () => {
    const row={ ...fee, providerSlug:"easner",providerName:"Easner",product:{id:"easner:ease-supplier",label:"Test"},
      source:{...source,url:"https://www.easner.com/pricing"} };
    expect(businessEstimates(request([row]),now)[0]).toMatchObject({charge:9.9,principal:990.1,value:9901});
    expect(businessEstimates(request([{...row,feeAmount:1}]),now)).toEqual([]);
    expect(businessEstimates(request([row],"USD","US","GBP","GB"),now)).toEqual([]);
  });
  it("converts AED from the dated sell side only and rejects stale boards",()=>{
    const row={ ...fee, providerSlug:"ruya",providerName:"ruya",feeCurrency:"AED",senderCountry:"AE",feeAmount:42,
      product:{id:"ruya:business",label:"Test"},source:{...source,url:"https://ruyabank.ae/en/pages/Business-international-remittance"} };
    const q=request([row],"AED","AE");
    const board={slug:"ruya",source:row.source,rate:0.1,date:"2026-12-28",time:"1:00 PM"};
    expect(businessEstimates(q,now,board)[0]).toMatchObject({principal:958,value:9580});
    expect(businessEstimates(q,now)).toEqual([]);
    for(const patch of [{date:"2026-12-27"},{time:"1:01 PM"},{time:null},{slug:"other"},{rate:0}])
      expect(businessEstimates(q,now,{...board,...patch})).toEqual([]);
  });
  it("uses local JPY account pricing and rounds yen on incoming transfers", () => {
    const local={ ...fx,feeAmount:5,feeCurrency:"JPY",senderCountry:"JP",product:{id:"airwallex:jp-public-fx",label:"Test"},
      feeItems:[{label:"FX",amount:5,includedInRate:true},{label:"Bank",amount:0}],recipientAmount:9000 };
    expect(businessEstimates(request([local],"JPY","JP","GBP","GB"),now)[0]?.feesUrl).toContain("/jp/");
    const euro={...local,feeCurrency:"EUR",senderCountry:"DE",product:{id:"airwallex:de-public-fx",label:"Test"},rate:9.00038};
    // A German entity cannot use the French zero-fee transfer tariff.
    expect(businessEstimates(request([euro],"EUR","DE","JPY","JP"),now)).toEqual([]);
    const german={ ...euro, feeAmount:11.97, recipientAmount:8937,
      feeItems:[{label:"FX",amount:4.97,includedInRate:true},{label:"Bank",amount:7}] };
    expect(businessEstimates(request([german],"EUR","DE","JPY","JP"),now)).toMatchObject([
      {plan:"Explore",charge:7,principal:993,value:8937},
      {plan:"Grow / Accelerate",charge:0,principal:1000,value:9000},
    ]);
    expect(businessEstimates(request([euro],"EUR","DE","GBP","GB"),now)).toEqual([]);
  });
  it("shows calculations and their assumptions without winner language",()=>{
    const q=request([fee]);
    q.result.reference!.observedAt=new Date(Date.now()-1000).toISOString();
    q.result.rows[0]={...fee,observedAt:q.result.reference!.observedAt};
    const html=renderToStaticMarkup(<BusinessEstimates request={q} />);
    expect(html).toContain("Estimated payouts");
    expect(html).toContain("Benchmark");
    expect(html).toContain("Mercury pricing");
    expect(html).not.toMatch(/best payout|winner|you save/i);
  });
});

describe("business coverage when there is no firm quote", () => {
  it.each([
    ["INR","IN","USD","US",50000,"indusind-bank",1500],
    ["INR","IN","GBP","GB",50000,"indusind-bank",1500],
    ["USD","US","PKR","PK",1000,"veem",0],
    ["USD","US","BDT","BD",1000,"veem",0],
    ["USD","US","NPR","NP",1000,"veem",0],
    ["SAR","SA","PKR","PK",5000,"verto",0],
    ["SAR","SA","PHP","PH",5000,"verto",0],
    ["GBP","GB","BDT","BD",1000,"verto",0],
    ["MYR","MY","AED","AE",5000,"maybank",10.8],
  ] as const)("uses only the listed fee for %s (%s) to %s", async (from, country, to, destination, amount, slug, charge) => {
    const q = request([], from, country, to, destination);
    q.result.input.amount = amount;
    q.input.amount = String(amount);
    const { rows } = await comparePrices(q.result.input, { now: new Date(now),
      fetcher: async () => new Response(null, { status: 503 }) });
    q.result.rows = rows;
    const example = (markup: number) => businessCalculations(q, now, undefined, markup).scenarios.find(r => r.slug === slug);
    expect(example(1)).toMatchObject({ charge, benchmark: 10, rate: 9.9, principal: amount - charge,
      value: Math.round((amount-charge)*9.9*100)/100 });
    expect(example(0)?.rate).toBe(10);
    expect(example(5)?.rate).toBe(9.5);
    expect(example(NaN)).toBeUndefined();
    expect(example(-1)).toBeUndefined();
    expect(example(6)).toBeUndefined();
    expect(businessEstimates(q, now).some(r => r.slug === slug)).toBe(false);
    expect(businessCalculations(q, now+86400000).scenarios).toEqual([]);
    const row = rows.find(r => r.providerSlug === slug && r.publishedFeeOnly)!;
    expect(row.recipientAmount).toBeNull();
    q.result.rows = [{...row, feeAmount:charge+1}];
    expect(example(1)).toBeUndefined();
    q.result.rows = [{...row, webChecks:[{state:"contradicted"}]} as PriceRow];
    expect(example(1)).toBeUndefined();
    q.result.rows = [row];
    expect(comparisonView(q.result,now).ranked).toEqual([]);
    q.result.reference = null;
    expect(example(1)).toBeUndefined();
  });

  it("shows the dated supplier calculation outside the rankings, only on the matching request until it expires", () => {
    const q = request([], "USD", "US", "MXN", "MX");
    const calc = {
      slug: "decaf", name: "Decaf", from: "USD", to: "MXN", amount: 1000, value: 9900,
      charge: 10, principal: 990, plan: "USD balance", rate: 10, rateLabel: "Decaf reference FX for 2026-12-27 · Observed",
      at: observedAt, sourceDate: "2026-12-27", expiresAt: new Date(now + 30_000).toISOString(),
      feesUrl: "https://www.decaf.so/supplier-payments", routeUrl: "https://www.decaf.so/corridors", note: "Funding is extra.",
    };
    q.result.supplierEstimate = calc;
    expect(nextPriceExpiry(q.result, now)).toBe(now + 30_000);
    expect(businessEstimates(q, now)).toEqual([calc]);
    expect(comparisonView(q.result, now).ranked).toHaveLength(0);
    const clock = vi.spyOn(Date, "now").mockReturnValue(now);
    try {
      const markup = renderToStaticMarkup(<BusinessEstimates request={q}/>);
      expect(markup).toContain('data-estimate="decaf"');
      expect(markup).toContain("FX 27 Dec");
      expect(markup).toContain("2026-12-27");
      expect(markup).toContain("Funding is extra.");
      expect(markup).not.toMatch(/data-winner|Public quote|Best payout/);
    } finally {
      clock.mockRestore();
    }
    expect(businessEstimates(q, now + 30_000)).toEqual([]);
    for (const change of [{ to: "PHP" }, { from: "EUR" }, { amount: 100 }, { rate: 11 }]) {
      q.result.supplierEstimate = { ...calc, ...change };
      expect(businessEstimates(q, now)).toEqual([]);
    }
    q.result.supplierEstimate = calc;
    q.result.rows = [full("bank-one"), full("bank-two")];
    expect(businessEstimates(q, now)).toEqual([]);
  });

  it.each([["GHS","GH"],["COP","CO"]])("calculates a balance-funded Ease transfer in %s", async (to, destination) => {
    const q = request([], "USD", "US", to, destination);
    q.result.rows = (await comparePrices(q.result.input, {now:new Date(now),
      fetcher:async () => new Response(null,{status:503})})).rows;
    expect(businessEstimates(q, now).find(r=>r.slug==="easner")).toMatchObject({principal:990.1, charge:9.9, value:9901});
  });

  it.each([
    ["USD","US","DOP","DO","dominican-republic","en-us",15,25],
    ["USD","US","GHS","GH","ghana","en-us",15,25],
    ["GBP","GB","GHS","GH","ghana","uk",10,20],
  ] as const)("keeps shared and sender-paid %s (%s) wires to %s separate", (from, country, to, destination, guide, region, sha, our) => {
    const wire: PriceRow = { ...fx, feeAmount:null, feeCurrency:null, feeItems:undefined,
      senderCountry:country, paymentMethods:["wire"], recipientAmount:9000,
      product:{id:"airwallex:"+country.toLowerCase()+"-swift-fx",label:"Example wire"},
      source:{...source,url:"https://www.airwallex.com/docs/payouts/payout-network/bank-accounts/"+guide},
      rateSource:{...source,url:"https://www.airwallex.com/"+region+"/terms/fee-schedule",observedAt} };
    const q = request([wire],from,country,to,destination);
    expect(businessEstimates(q,now).map(r=>[r.charge,r.value])).toEqual([[sha,(1000-sha)*9],[our,(1000-our)*9]]);
    for(const patch of [{paymentMethods:["local_bank"]},{rateSource:undefined},{source},{recipientAmount:9005},{feeAmount:1}]) {
      q.result.rows = [{...wire,...patch} as PriceRow];
      expect(businessEstimates(q,now)).toEqual([]);
    }
  });
});
