import { describe, it, expect, vi } from "vitest";
import { GET } from "./route";

const { auth, history } = vi.hoisted(() => ({ auth:vi.fn(),history:vi.fn() }));
vi.mock("server-only", () => ({}));
vi.mock("../../../../lib/api-auth", async importOriginal => ({
  ...await importOriginal<typeof import("../../../../lib/api-auth")>(), authenticate:auth, recordUsage:vi.fn(),rateLimitHeaders:()=>({}),
}));
vi.mock("../../../../lib/provider-history", () => ({ loadProviderHistory:history }));
vi.mock("../../../../lib/cache", () => ({ cached: (_: string, _ms:number, load:()=>unknown) => load() }));

function get(amount = 1000) {
  return GET(new Request("https://www.railor.xyz/v1/prices/intelligence?from=USD&to=EUR&amount=" + amount), {params:Promise.resolve({})});
}
describe("pricing intelligence API", () => {
  it("checks the API tier before fetching any quotes",async () => {
    auth.mockResolvedValue({tier:"free"});
    expect((await get()).status).toBe(403);
    expect(history).not.toHaveBeenCalled();
  });
  it("rejects invalid amounts and never silently substitutes a nearby amount", async () => {
    auth.mockResolvedValue({tier:"enterprise"});
    expect((await get(-1)).status).toBe(400);
    history.mockResolvedValue({amount:500,amounts:[500]});
    expect((await get()).status).toBe(404);
  });
  it("returns a scoped, snake-case historical report",async () => {
    auth.mockResolvedValue({tier:"business"});
    history.mockResolvedValue({amount:1000,days:[{date:"2026-12-12",midMarket:1000,quotes:[
      {providerName:"Example",providerSlug:"example",basis:"published",recipientAmount:980}]}]});
    const res=await get();
    expect(await res.json()).toMatchObject({covered_days:1,providers:[{mean_gap_bps:200,days_compared:0}],
      benchmarks:[{basis:"published",observed_on:"2026-12-12",comparable_days:0,matched_providers:0,
        median_payout:null,leaders:[],largest_cost_move:null}]});
  });
});
