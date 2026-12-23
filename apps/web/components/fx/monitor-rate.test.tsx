import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { ProviderHistory } from "../../lib/provider-history";
import { MonitorRate, monitorReference } from "./monitor-rate";

const route={from:"USD",to:"EUR",amount:200};
const now=Date.parse("2026-04-02T12:00:00.000Z");
const reference={rate:.91,source:"Test series",observedAt:"2026-04-02T11:15:00.000Z"};
const history:ProviderHistory={
  ...route,profile:"business",recordedDays:1,requested:200,amounts:[200],
  reference:{source:"Test history",sourceUrl:"https://example.test/rates"},
  days:[
    {date:"2026-04-01",midMarketRate:.9,midMarket:180,quotes:[]},
    {date:"2026-04-02",midMarketRate:null,midMarket:null,quotes:[]},
    {date:"2026-04-03",midMarketRate:.99,midMarket:198,quotes:[]},
  ],
};
describe("FX monitor reference",()=>{
  it("labels the dated mid-market reference without presenting a provider payout",()=>{
    const html=renderToStaticMarkup(<MonitorRate route={route} reference={reference} history={history} now={now} pending={false}/>);
    for(const word of ["Mid-market reference","1 USD equals","0.9100","EUR","Test series","11:15 UTC","Before fees"]) expect(html).toContain(word);
    expect(html).not.toContain("Live");
  });
  it("labels the last valid day as historical, skipping unknown or future rates",()=>{
    const point=monitorReference(null,history,now);
    expect(point).toEqual({historical:true,stamp:"2026-04-01",rate:.9,source:"Payout history"});
    for(const invalid of [0,-1,Infinity,NaN]) expect(monitorReference({...reference,rate:invalid},history,now)).toEqual(point);
    for(const invalid of ["invalid","2026-04-03T12:00:00Z"]) expect(monitorReference({...reference,observedAt:invalid},history,now)).toEqual(point);
    expect(monitorReference({...reference,source:" "},history,now)).toEqual(point);
    expect(monitorReference({...reference,observedAt:"2026-03-01T12:00:00Z"},history,now)).toEqual(point);
  });
  it("uses the existing age limit and falls back to a dated reference even without quote history",()=>{
    const point=monitorReference({...reference,observedAt:"2026-04-01T12:00:00Z"},undefined,now);
    expect(point).toMatchObject({rate:.91,historical:true,stamp:"2026-04-01T12:00:00Z"});
  });
  it("shows a route when no usable reference exists, including while the check is pending",()=>{
    for(const pending of [true,false]){
      const html=renderToStaticMarkup(<MonitorRate route={route} reference={null} now={now} pending={pending}/>);
      expect(html).toContain("USD → EUR");
      expect(html).toContain(pending?"Checking the reference rate":"No reference rate available");
      expect(html).not.toContain("0.0000");
    }
  });
  it("preserves small positive cross rates",()=>{
    const html=renderToStaticMarkup(<MonitorRate route={route} reference={{...reference,rate:.000000123456}} now={now} pending={false}/>);
    expect(html).toContain("0.000000123456");
  });
});
