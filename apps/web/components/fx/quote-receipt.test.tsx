import { renderToStaticMarkup } from "react-dom/server";
import { expect,it,vi } from "vitest";
import { summarize } from "../../lib/fx-insights";
import type { Signal,WindowRecord } from "../../lib/intraday";
import { marketSnapshot } from "../../lib/market-benchmark";
import type { ProviderHistory } from "../../lib/provider-history";
import { DailyReceipt,OpenChecks } from "./quote-receipt";
import { CompetitorBriefing,highlights,type Notice } from "./competitor-briefing";
import { Evidence } from "./intraday-desk";

vi.mock("./price-decision",()=>({PriceDecision:()=>null}));
vi.mock("./portfolio-desk",()=>({PortfolioDesk:()=>null}));
vi.mock("./review-queue",()=>({ReviewQueue:()=>null}));
vi.mock("./intelligence-research",()=>({}));
vi.mock("../app/provider-logo",()=>({ProviderLogo:()=>null}));
vi.mock("../../lib/provider-facts",()=>({providerFacts:()=>null}));

const ticket={from:"USD",to:"EUR",profile:"personal",amount:1000} as const;
const stamp="2026-01-02T04:03:02Z";
const history:ProviderHistory={
  ...ticket,amounts:[1000],requested:1000,recordedDays:1,
  reference:{source:"Test reference",sourceUrl:"https://example.invalid/reference"},
  days:[{date:"2026-01-02",midMarket:900,midMarketRate:0.9,quotes:[{
    providerSlug:"test",providerName:"Test Co",basis:"live_public",category:null,
    rate:0.91,midMarketRate:0.92,fee:0,feeCurrency:"USD",recipientAmount:910,
    sourceUrl:"https://example.invalid/?temporary=1",savedAt:stamp,
  }]}]
};
it("labels a daily homepage, saved time, unusually high payout and absent conditions",()=>{
  const row=marketSnapshot(summarize(history,"live_public"))!.rows[0]!;
  const receipt=<DailyReceipt row={row} history={history}/>;
  const html=renderToStaticMarkup(<OpenChecks.Provider value={vi.fn()}>{receipt}</OpenChecks.Provider>);
  expect(html).toContain("Above mid-market");
  expect(html).toContain("Saved 2026-01-02 04:03:02 UTC");
  expect(html).toContain("At check 0.92 · 1.09% cost");
  expect(html).toContain("Homepage");
  expect(html).not.toContain("temporary=");
  expect(html).toContain("Daily records omit methods");
  expect(html).toContain("Check intraday terms");
  expect(renderToStaticMarkup(receipt)).not.toContain("Check intraday terms");
});
it("shows an archived intraday receipt with separate timing and eligibility warnings",()=>{
  const record:WindowRecord={id:"capture-test",slot:stamp,signals:[],payload:{
    direction:"send",ticket,version:1,origin:"US",destination:"DE",rejected:0,capturedAt:stamp,
    reference:{rate:0.9,observedAt:stamp,source:"Test reference"},
    rows:[{slug:"test",name:"Test Co",product:"bank",offer:"intro",payIn:"Bank",payOut:"Bank",
      url:"https://example.invalid/",rate:0.9,fee:2,feeCurrency:"USD",payout:898.2,costBps:20,
      observedAt:stamp,expiresAt:"2026-01-02T04:08:00Z",reason:null,delivery:null,
      standardRate:0.89,standardFee:4,checkoutCredit:null,eligibility:"unconfirmed"}],
  }};
  const html=renderToStaticMarkup(<Evidence rows={record.payload.rows} record={record} now={Date.parse("2026-01-02T05:00:00Z")}/>);
  expect(html).toContain("Quote checks passed at capture");
  expect(html).toContain("Past deadline");
  expect(html).toContain("First transfer");
  expect(html).toContain("Unconfirmed");
  expect(html).toContain("capture-test");
  expect(html).toContain("Test reference");
});
function notice(id:string,patch:Partial<Signal>):Notice {
  return {id,captureId:id,ticket,captured:stamp,signal:{
    kind:"cost",slug:"test",name:"Test Co",product:"bank",offer:"unmarked",payIn:"Bank",payOut:"Bank",
    changeBps:20,previousPayout:900,payout:898.2,previousAt:"2026-01-02T03:03:02Z",observedAt:stamp,
    previousFee:0,fee:2,feeCurrency:"USD",url:"https://example.invalid/",...patch,
  }};
}
it("highlights single changes and presents offer events separately from ordinary fee moves",()=>{
  const alerts=[notice("a",{components:{feeBps:20,fxBps:0}}),notice("b",{changeBps:10}),
    notice("c",{changeBps:-26}),notice("d",{changeBps:null,kind:"promotion_seen",previousOffer:"unmarked",offer:"intro"})];
  const brief=highlights(alerts);
  expect(brief.cards.map(c=>c.notice.id)).toEqual(["c","a","d"]);
  expect(brief.providers).toBe(1);
  expect(brief.routes).toBe(1);
  const html=renderToStaticMarkup(<CompetitorBriefing notices={alerts} open={vi.fn()}/>);
  expect(html).toContain("Fee +20 bp · FX 0 bp");
  expect(html).toContain("Fee and FX split unavailable");
  expect(html).toContain("No promo shown → First transfer");
  expect(html).toContain("1,000 USD → EUR · Consumer");
  expect(renderToStaticMarkup(<CompetitorBriefing notices={[]} open={vi.fn()}/>)).toBe("");
});
