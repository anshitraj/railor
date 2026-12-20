import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { QualityDesk } from "./intelligence-research";
import type { RouteQuality } from "../../lib/intraday-quality";

vi.mock("../../app/(public)/contact/actions",()=>({sendContactMessage:vi.fn()}));
vi.mock("../app/provider-logo",()=>({ProviderLogo:()=>null}));

const complete:RouteQuality={
  ticket:{from:"USD",to:"INR",amount:1000,profile:"personal"},
  key:"example",expected:168,activeExpected:168,captured:168,observed:168,matched:168,
  trackingSince:"2026-01-01T00:00:00.000Z",lastObserved:"2026-01-31T23:01:00.000Z",
  gaps:{},providers:[],comparable:168,documented:160,depth:null,readiness:"short_period",
  pair:{left:"Maple",right:"Oak",leftSlug:"maple",rightSlug:"oak",origin:"US",destination:"IN",
    payIn:"Bank",payOut:"Bank",leftProduct:"basic",rightProduct:"basic",offer:"unmarked",
    benchmark:"Example",matched:168,documented:160},
};
function render(route:RouteQuality,eligibility:"documented"|"all"="documented",days:7|30=7) {
  return renderToStaticMarkup(<QualityDesk result={{data:{days,eligibility,routes:[route],
    start:"2026-01-25T00:00:00.000Z",end:"2026-02-01T00:00:00.000Z"}}}
    query={"days="+days} open={vi.fn()} change={vi.fn()}/>);
}
describe("Coverage",()=>{
  it("displays documented eligibility separately from price matching",()=>{
    const html=render(complete,"all");
    expect(html).toContain("160 of 168 matches");
    expect(html).toContain("Includes quotes where customer eligibility is unknown");
    expect(html).toContain("30D");
    expect(html).toContain('data-strong="true"');
    expect(html).toContain("168 / 168 matched");
  });
  it("separates 30-day market depth from pair targets and unknown profiles",()=>{
    const route={...complete,depth:{slots:160,days:30,payIn:"Bank" as const,payOut:"Bank" as const,benchmark:"Synthetic"}};
    const html=render({...route,readiness:"ready"},"all",30);
    expect(html).toContain("1 of 1");
    expect(html).toContain("View qualifying");
    expect(html).toContain("30-day target met");
    expect(html).toContain("3+ documented providers in 95% of scheduled checks");
    expect(html).toContain("2+ comparable providers");
    expect(html).toContain("2+ documented providers");
    const partial=render({...route,readiness:"partial",expected:720},"all",30);
    expect(partial).toContain("0 of 1");
    expect(partial).toContain("Waiting for 30 complete days");
    expect(partial).not.toContain("View qualifying");
    expect(render(route)).not.toContain("meet the 30-day depth target");
  });
  it("marks a perfect launch sample as partial",()=>{
    const html=render({...complete,trackingSince:"2026-01-31T23:00:00.000Z",
      activeExpected:1,captured:1,observed:1,matched:1,pair:{...complete.pair!,matched:1,documented:1}});
    expect(html).toContain("167 earlier slots excluded");
    expect(html).toContain("Documented profiles");
    expect(html).not.toContain("Includes quotes where customer eligibility is unknown");
    expect(html).toContain('data-grade="partial"');
    expect(html).not.toContain('data-strong="true"');
  });
  it("distinguishes absent history from missed checks and empty quotes",()=>{
    const none={...complete,captured:0,matched:0,observed:0,lastObserved:null,pair:null};
    const pending=render({...none,activeExpected:0,trackingSince:null});
    expect(pending).toContain("No checks due");
    expect(pending).not.toContain("<progress");
    const missed=render({...none,captured:1,gaps:{missed:167,empty:1}});
    expect(missed).toContain("No check saved");
    expect(missed).toContain("No usable quotes");
    expect(missed).toContain("0 / 168 matched");
  });
});
