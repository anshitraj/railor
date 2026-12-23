import { renderToStaticMarkup } from "react-dom/server";
import { expect,it,vi } from "vitest";
import { summarize } from "../../lib/fx-insights";
import type { Signal,WindowRecord } from "../../lib/intraday";
import { marketSnapshot } from "../../lib/market-benchmark";
import type { ProviderHistory } from "../../lib/provider-history";
import { DailyReceipt,OpenChecks } from "./quote-receipt";
import { CompetitorBriefing,highlights,type Notice } from "./competitor-briefing";
import { PriorityBoard, DailyEvidence, statusLabel } from "./pricing-today";
import type { TicketSummary } from "../../lib/pricing-brief";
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
it("distinguishes expiring matches, incomplete evidence and missing checks on Today",()=>{
  const row={ticket,ready:true,checked:stamp,until:1000,reason:"",repeats:3,seen:5,peers:2,checks:4};
  expect(statusLabel(row,1000)).toBe("Recheck due");
  const waiting={...row,checked:"2026-01-02T04:05:00Z",ready:false,peers:0,until:null,reason:"Waiting for the latest scheduled check"};
  expect(statusLabel(waiting,Date.parse("2026-01-02T05:07:00Z"))).toBe("Awaiting check");
  expect(statusLabel(waiting,Date.parse("2026-01-02T05:15:00Z"))).toBe("Check overdue");
  const board=renderToStaticMarkup(<PriorityBoard profile="personal" setProfile={vi.fn()} data={{routes:[row],asOf:1}} clock={999} open={vi.fn()} alerts={vi.fn()}
    coverage={vi.fn()} notices={[notice("first",{eligibility:"unconfirmed"})]} loading={false} failed={false} threshold={10}/>);
  expect(board).toContain("2 verified");
  expect(board).toContain("Profile unconfirmed");
  const note=renderToStaticMarkup(<DailyEvidence row={{...row,ready:false,peers:1,reason:"Payment method missing"}} published={false}
    scheduled open={vi.fn()} clock={0}/>);
  expect(note).toContain("Payment method missing");
  expect(note).not.toContain("verified bank quotes");
});
function notice(id:string,patch:Partial<Signal>):Notice {
  return {id,captureId:id,ticket,captured:stamp,signal:{
    kind:"cost",slug:"test",name:"Test Co",product:"bank",offer:"unmarked",payIn:"Bank",payOut:"Bank",
    changeBps:20,previousPayout:900,payout:898.2,previousAt:"2026-01-02T03:03:02Z",observedAt:stamp,
    previousFee:0,fee:2,feeCurrency:"USD",url:"https://example.invalid/",...patch,
  }};
}
function briefing(routes:TicketSummary[],notices:Notice[]=[]) {
  return renderToStaticMarkup(<PriorityBoard profile="personal" setProfile={vi.fn()}
    data={{routes,asOf:900}} clock={999} open={vi.fn()} alerts={vi.fn()} coverage={vi.fn()}
    notices={notices} loading={false} failed={false} threshold={10}/>);
}
it("puts verified routes first and keeps incomplete and expired checks outside the collapsed group",()=>{
  const live={ticket,ready:true,checked:stamp,until:1000,reason:"",repeats:4,seen:5,peers:2,checks:9};
  const idle={...live,ticket:{...ticket,from:"GBP"},ready:false,checked:null,until:null,peers:0,repeats:0,seen:0,checks:0};
  const html=briefing([idle,{...live,ticket:{...ticket,from:"CAD"},until:999},
    {...idle,ticket:{...ticket,from:"AED"},checks:1,checked:stamp},live,
    {...live,ticket:{...ticket,from:"SGD",profile:"business"}}]);
  expect(html).not.toContain("1 route without checks");
  expect(html.indexOf("2 verified")).toBeLessThan(html.indexOf("Recheck due"));
  expect(html.indexOf("Recheck due")).toBeLessThan(html.indexOf("No checks"));
  expect(html.indexOf("No quotes")).toBeLessThan(html.indexOf("No checks"));
  expect(html).toContain("width:37.5%");
  expect(html).not.toContain("SGD");
  const empty=briefing([idle]);
  expect(empty).toContain("No checks");
  expect(empty).not.toContain("<details");
  const grouped=briefing([idle,{...idle,ticket:{...ticket,from:"AED"}},live]);
  expect(grouped).toContain("2 routes without checks");
  expect(grouped.indexOf("No checks")).toBeGreaterThan(grouped.indexOf("<details"));
  expect(briefing([idle,{...idle,ticket:{...ticket,from:"CAD"}}])).toContain("No bank checks saved");
  expect(briefing([])).toContain("No hourly routes scheduled");
});
it("shows a signed split only for measured changes and keeps offer changes distinct",()=>{
  const html=briefing([],[
    notice("drop",{changeBps:-20,components:{feeBps:-30,fxBps:10}}),
    notice("rise",{changeBps:15}),
    notice("offer",{kind:"promotion_seen",changeBps:null,previousOffer:"unmarked",offer:"intro"}),
  ]);
  expect(html).toContain("−20 bp");
  expect(html).toContain("−30 bp");
  expect(html).toContain("+10 bp");
  expect(html).toContain("+15 bp");
  expect(html).toContain("Fee and FX split unavailable");
  expect(html).toContain("No promo shown → First transfer");
  expect(html).toContain("Promotion detected");
  expect(html).toContain("1 drop");
  expect(html).toContain("1 rise");
  expect(html).toContain("1 offer");
  expect(html).not.toContain("NaN bp");
  expect(html).not.toContain(">0 bp");
});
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
