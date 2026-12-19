import { beforeEach, describe, expect, it, vi } from "vitest";
import { GET } from "./route";

const { session, rows, filter } = vi.hoisted(()=>({ session:vi.fn(), rows:vi.fn(), filter:vi.fn() }));
vi.mock("../../../../lib/auth",()=>({getSession:session}));
vi.mock("../../../../lib/cache",()=>({cached: (_key:string,_ttl:number,read:()=>unknown)=>read()}));
vi.mock("@railor/database", async original=>({
  ...await original<typeof import("@railor/database")>(),
  getDb:()=>({
    select(){return this;},from(){return this;},where(value:unknown){filter(value);return this;},
    groupBy(){return this;},having(){return this;},orderBy:rows,
  }),
}));

const read=(query="profile=personal&basis=live_public&days=30")=>GET(new Request("https://example.invalid/?"+query));
describe("pricing coverage",()=>{
  beforeEach(()=>{ vi.clearAllMocks(); session.mockResolvedValue({organization:{id:"example"}}); });
  it("checks the workspace before reading aggregates",async()=>{
    session.mockResolvedValue(null);
    expect((await read()).status).toBe(401);
    expect(rows).not.toHaveBeenCalled();
  });
  it("rejects unsupported windows, segments and combined sources",async()=>{
    for(const q of ["profile=personal&basis=both&days=30","profile=other&basis=published&days=30","profile=business&basis=published&days=180"])
      expect((await read(q)).status).toBe(400);
    expect(rows).not.toHaveBeenCalled();
  });
  it("returns only standard route aggregates with the latest day's provider count",async()=>{
    const base={from:"USD", to:"EUR", date:"2026-02-01", amount:"1000.00",providers:3};
    rows.mockResolvedValue([base,{...base,amount:"800.00"},{...base,to:"USD"},{...base,date:"2026-02-02",providers:2}]);
    const response=await read();
    expect(response.headers.get("cache-control")).toContain("private");
    expect(await response.json()).toEqual([{from:"USD",to:"EUR",days:2,amount:1000,last:"2026-02-02",providers:2}]);
  });
  it("keeps unavailable data distinct from no coverage",async()=>{
    rows.mockRejectedValue(new Error("test"));
    expect((await read()).status).toBe(503);
  });
});
