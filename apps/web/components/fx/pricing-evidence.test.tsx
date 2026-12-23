import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { HOUR, type Ticket } from "../../lib/collection-plan";
import { summarize } from "../../lib/fx-insights";
import type { Observation, WindowRecord } from "../../lib/intraday";
import { intradayRanks } from "../../lib/intraday-ranks";
import { marketSnapshot } from "../../lib/market-benchmark";
import { priceComposition } from "../../lib/price-composition";
import type { ProviderHistory } from "../../lib/provider-history";
import { CostBreakdown } from "./cost-breakdown";
import { snapshotRows } from "./market-export";
import { RankChanges } from "./rank-changes";

vi.mock("../../lib/provider-facts",()=>({providerFacts:()=>null}));

const ticket: Ticket = { from:"USD",to:"EUR",amount:1000,profile:"personal" };
const start = Date.parse("2026-04-12T12:00:00Z");
function capture(index: number, fees: number[]): WindowRecord {
  const slot = start + index * HOUR;
  const at = new Date(slot + 30_000).toISOString();
  const rows: Observation[] = fees.map((fee,i) => ({
    slug:"test-"+i,name:"Provider "+i,url:"https://example.test/provider/"+i,
    product:"Bank transfer",observedAt:at,expiresAt:null,
    payIn:"Bank",payOut:"Bank",delivery:null,offer:"unmarked",
    payout:1000-fee,rate:1,fee,feeCurrency:"USD",costBps:Math.round(fee*10),
    eligibility:"documented",standardFee:null,standardRate:null,checkoutCredit:null,reason:null,
  }));
  return {
    id:"check-"+index,slot:new Date(slot).toISOString(),signals:[],
    payload:{version:1,ticket:{...ticket},origin:"US",destination:"DE",direction:"send",capturedAt:at,
      schedule:{every:1,offset:0},reference:{rate:1,source:"Test reference",observedAt:at},rows,rejected:0},
  };
}
describe("intraday leaderboard", () => {
  it("ranks the same providers by payout, names a new leader and links the earlier check", () => {
    const before = capture(0,[1,4,2]), current = capture(1,[4,1,2]);
    const terms = current.payload.rows[0]!;
    const result = intradayRanks(before,current,terms);
    expect(result?.rows.map(r=>[r.slug,r.before,r.now])).toEqual([["test-1",3,1],["test-2",2,2],["test-0",1,3]]);
    expect(result?.previousId).toBe(before.id);
    const html=renderToStaticMarkup(<RankChanges current={current} previous={before} terms={terms} select={vi.fn()}/>);
    expect(html).toContain("Provider 1 took the lead");
    expect(html).toContain("View previous check");
  });
  it("ties rounded destination payouts and reports unchanged ranks", () => {
    const current=capture(1,[2,2.001,3]),before=capture(0,[1,1,5]);
    const terms=current.payload.rows[0]!;
    expect(intradayRanks(before,current,terms)?.rows.map(r=>r.now)).toEqual([1,1,3]);
    const html=renderToStaticMarkup(<RankChanges current={current} previous={before} terms={terms} select={vi.fn()}/>);
    expect(html).toContain("Ranks unchanged");
    expect(html).not.toContain("took the lead");
  });
  it("states when a matched pair has no confirmed customer scope", () => {
    const before=capture(0,[1,4]),current=capture(1,[5,3]);
    for(const record of [before,current]) record.payload.rows[0]!.eligibility="unconfirmed";
    const html=renderToStaticMarkup(<RankChanges current={current} previous={before} terms={current.payload.rows[0]!} select={vi.fn()}/>);
    expect(html).toContain("Profile unconfirmed");
  });
  const changes: [string,(record: WindowRecord, price: Observation) => void][] = [
    ["different host",(_,p)=>{p.url="https://different.test/";}],
    ["replaced provider",(_,p)=>{p.slug="replacement";}],
    ["new product",(_,p)=>{p.product="Card transfer";}],
    ["new currency",(_,p)=>{p.feeCurrency="EUR";}],
    ["expired at capture",(_,p)=>{p.expiresAt=p.observedAt;}],
    ["non-reconciling fee",(_,p)=>{p.fee=20;}],
    ["wrong cost",(_,p)=>{p.costBps=140;}],
    ["new method",(_,p)=>{p.payOut="UPI";}],
    ["promotion",(_,p)=>{p.offer="intro";}],
    ["different eligibility",(_,p)=>{p.eligibility="unconfirmed";}],
    ["discounted credit",(_,p)=>{p.checkoutCredit=1;}],
    ["ambiguous product",r=>{r.payload.rows.push({...r.payload.rows[0]!});}],
    ["missing provider",r=>{r.payload.rows.pop();}],
    ["extra provider",r=>{r.payload.rows.push({...r.payload.rows[0]!,slug:"extra"});}],
    ["different benchmark",r=>{r.payload.reference!.source="Different series";}],
    ["wrong ticket",r=>{r.payload.ticket.profile="business";}],
    ["wrong destination",r=>{r.payload.destination="FR";}],
    ["schedule change",r=>{r.payload.schedule={every:6,offset:1};}],
    ["mistimed capture",r=>{r.payload.capturedAt=new Date(start+HOUR+20*60_000).toISOString();}],
    ["off-hour",r=>{r.slot=new Date(start+HOUR+5000).toISOString();}],
    ["stale quote",(_,p)=>{p.observedAt=new Date(start).toISOString();}],
  ];
  it.each(changes)("suppresses comparisons for %s",(reason,change)=>{
    const before=capture(0,[1,2,3]),current=capture(1,[3,2,1]);
    change(current,current.payload.rows[0]!);
    expect(intradayRanks(before,current,current.payload.rows[0]!)).toBeNull();
  });
  it("never bridges missing checks or counts two aliases of the same provider", () => {
    const before=capture(0,[1,2,3]),current=capture(1,[3,2,1]);
    const terms=current.payload.rows[0]!;
    expect(intradayRanks(undefined,current,terms)).toBeNull();
    expect(intradayRanks(before,capture(2,[3,2,1]),terms)).toBeNull();
    for (const record of [before,current]) record.payload.rows[2]!.slug=" TEST-1 ";
    expect(intradayRanks(before,current,terms)).toBeNull();
  });
});

describe("fee and FX margin evidence", () => {
  const price={fee:10,feeCurrency:"USD",rate:.98,payout:970.2};
  it("values a sender fee at the provider rate and assigns only the residual to FX", () => {
    expect(priceComposition(ticket,price,1000,298)).toEqual({feeBps:98,fxBps:200});
    expect(priceComposition(ticket,{...price,feeCurrency:"EUR",payout:970},1000,300)).toEqual({feeBps:100,fxBps:200});
    expect(priceComposition(ticket,{...price,fee:0,payout:980},1000,200)).toEqual({feeBps:0,fxBps:200});
  });
  it("requires a valid reference and a reconciled net amount, currency, fee and total", () => {
    for(const ref of [0,-2,NaN,null,Infinity])expect(priceComposition(ticket,price,ref,298)).toBeNull();
    for(const patch of [{fee:null},{fee:-1},{rate:null},{rate:1},{feeCurrency:"GBP"},{feeCurrency:null},{payout:977}])
      expect(priceComposition(ticket,{...price,...patch},1000,298)).toBeNull();
    expect(priceComposition(ticket,price,1000,0)).toBeNull();
    expect(priceComposition(ticket,price,1000,null)).toBeNull();
  });
  function market(fee: number|null) {
    const history:ProviderHistory={
      ...ticket,amounts:[1000],requested:1000,recordedDays:2,
      reference:{source:"Test series",sourceUrl:"https://example.test/rates"},
      days:[1,2].map(i=>({
        date:"2026-04-0"+i,midMarket:1000,midMarketRate:1,quotes:[{
          providerSlug:"example",providerName:"Example",basis:"live_public",category:null,
          rate:.98,midMarketRate:1,fee:i===1?5:fee,feeCurrency:"USD",recipientAmount:i===1?975.1:970.2,
          sourceUrl:"https://example.test/calculator",savedAt:"2026-04-0"+i+"T12:00:00Z",
        },{
          providerSlug:"peer",providerName:"Test peer",basis:"live_public",category:null,
          rate:.96,midMarketRate:1,fee:0,feeCurrency:"USD",recipientAmount:960,
          sourceUrl:"https://peer.test/calculator",savedAt:"2026-04-0"+i+"T12:00:00Z",
        }],
      })),
    };
    const snapshot=marketSnapshot(summarize(history,"live_public"))!;
    const [header,line]=snapshotRows(history,snapshot);
    expect(line).toHaveLength(header!.length);
    const cell=(key:string)=>line![header!.indexOf(key)];
    return {cell,html:renderToStaticMarkup(<CostBreakdown row={snapshot.rows[0]!} history={history}/>)};
  }
  it("keeps the price receipt, CSV and movement attribution consistent", () => {
    const {cell,html}=market(10);
    expect(cell("cost_bps")).toBe(298);
    expect(cell("fee_bps")).toBe(98);
    expect(cell("fx_margin_bps")).toBe(200);
    expect(cell("fee_change_bps")).toBe(49);
    expect(cell("fx_margin_change_bps")).toBe(0);
    for(const label of ["Transfer fee","0.98%","FX margin","2.00%","+49 bp"])expect(html).toContain(label);
  });
  it("never converts an unknown component to zero", () => {
    const {cell,html}=market(null);
    for(const name of ["fee_bps","fx_margin_bps","fee_change_bps","fx_margin_change_bps"])expect(cell(name)).toBeNull();
    expect(html).toContain("Only the total is shown.");
  });
});
