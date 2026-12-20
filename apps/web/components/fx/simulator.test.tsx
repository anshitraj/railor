import {renderToStaticMarkup} from "react-dom/server";
import {describe,expect,it,vi} from "vitest";
import {summarize} from "../../lib/fx-insights";
import {marketSnapshot} from "../../lib/market-benchmark";
import type {ProviderHistory} from "../../lib/provider-history";
import type {RateHistory} from "../../lib/rate-history";
import {Simulator} from "./simulator";
import {ForecastReport} from "./fx-outlook";

vi.mock("./market-export",()=>({saveSheet:vi.fn(),snapshotRows:vi.fn()}));
const history:ProviderHistory = {
  from:"USD",to:"EUR",amount:1000,requested:1000,profile:"business",amounts:[1000],recordedDays:2,
  reference:{source:"Example",sourceUrl:"https://example.invalid"},
  days:["2026-04-14","2026-04-15"].map(date=>({
    date,midMarket:900,midMarketRate:.9,
    quotes:["Cedar","Maple"].map((name,index)=>({
      providerSlug:name,providerName:name,fee:2+index,feeCurrency:"USD",rate:.9,midMarketRate:.9,
      category:"transfer",basis:"live_public",sourceUrl:null,recipientAmount:(998-index)*.9
    }))
  }))
};
const report=summarize(history,"live_public");
const market=marketSnapshot(report)!;
function simulator(focus:string,canExport=false){
  return renderToStaticMarkup(<Simulator history={history} market={market} focus={focus} report={report} canExport={canExport} sheet="sim"/>);
}
describe("Price simulator",()=>{
  it("opens on the selected provider even with just one competitor and shows a concrete result",()=>{
    const html=simulator("Maple");
    expect(html).toContain("You tie Cedar for #1");
    expect(html).toContain("0.90 EUR more");
    expect(html).toContain("1.00 USD");
    expect(html).not.toContain("Match third place");
    expect(html).toContain("Upgrade to export");
    expect(html).toContain("Try a market change");
  });
  it("preserves the best price as a starting point and respects export access",()=>{
    const html=simulator("Cedar",true);
    expect(html).toContain("Test a tie with");
    expect(html).toContain("Export scenario");
    expect(html).not.toContain("Upgrade to export");
  });
});

const today="2026-04-15";
const series:RateHistory={...history.reference,from:"USD",to:"EUR",start:"2026-01-16",end:today,note:"",
  points:Array.from({length:90},(_,i)=>({
    date:new Date(Date.parse(today)-(89-i)*86400000).toISOString().slice(0,10),
    rate:.9+.002*Math.sin(i)
  }))};
function outlook(values:Partial<Parameters<typeof ForecastReport>[0]>={}){
  return renderToStaticMarkup(<ForecastReport from="USD" to="EUR" amount={1000} series={series} today={today} canExport={false} {...values}/>);
}
describe("FX forecast",()=>{
  it("gives a dated, fee-free range without requiring competitors",()=>{
    const html=outlook();
    expect(html).toContain("Range for 22 Apr 2026");
    expect(html).toContain("4,096 simulations");
    expect(html).toContain("Before fees");
    expect(html).toContain("Upgrade to export");
    expect(html).not.toContain("Test the lower rate");
  });
  it("marks a conditional payout and shows actionable scenarios when a price is supplied",()=>{
    const html=outlook({proposal:{label:"Custom",date:today,payout:882,rate:.9},onTest:vi.fn(),canExport:true});
    expect(html).toContain("Possible payouts");
    expect(html).toContain("Test the lower rate");
    expect(html).toContain("Test the middle rate");
    expect(html).toContain("Test the upper rate");
    expect(html).toContain("Export forecast");
  });
  it("refuses to project old rates or to attach stale quotes to a fresh forecast",()=>{
    const stale=outlook({today:"2026-04-21"});
    expect(stale).not.toContain("simulations");
    expect(stale).not.toContain("Export forecast");
    const oldPrice=outlook({proposal:{label:"Test",date:"2026-02-14",payout:800,rate:.9}});
    expect(oldPrice).toContain("Before fees");
  });
});
