import { afterEach,expect,it,vi } from "vitest";
import { dueTickets } from "../../../../lib/collection-plan";
import { POST } from "./route";

const m=vi.hoisted(()=>({guard:vi.fn(),init:vi.fn(),prices:vi.fn(),upload:vi.fn(),primary:vi.fn()}));
vi.mock("server-only",()=>({}));
vi.mock("../../../../lib/cron",()=>({cronGuard:m.guard}));
vi.mock("../../../../lib/pricing",()=>({runPriceCheck:m.primary}));
vi.mock("@railor/database",async original=>({...await original<typeof import("@railor/database")>(),getDb:m.init,ensureMigrated:vi.fn()}));
vi.mock("@railor/core",async original=>({...await original<typeof import("@railor/core")>(),comparePrices:m.prices}));
vi.mock("../../../../lib/pricing-buffer",async original=>({...await original<typeof import("../../../../lib/pricing-buffer")>(),bufferCapture:m.upload}));
const send=()=>POST(new Request("https://example.invalid/"));
afterEach(()=>{vi.unstubAllEnvs();vi.restoreAllMocks();vi.resetAllMocks();});
it("isolates public checks during quota failure, preserves outage status and returns counts only",async()=>{
  vi.spyOn(console,"warn").mockImplementation(()=>{});
  vi.spyOn(Date,"now").mockReturnValue(Date.parse("2026-01-23T06:05:00Z"));
  vi.stubEnv("RAILOR_INTRADAY_FALLBACK_BUCKET","synthetic-pricing");
  m.init.mockResolvedValue({select:()=>{throw new Error("read failed",{cause:Object.assign(new Error("synthetic"),{code:"53000"})});}});
  m.prices.mockImplementation(async(input,options)=>{
    if(input.includeMarket!==false || !options.fresh || !options.publicTransport)throw Error();
    return {input,rows:[],reference:null};
  });
  m.upload.mockRejectedValueOnce(new Error("private request body"));
  const result=await send();
  expect(result.status).toBe(503);
  const count=dueTickets(6).length;
  expect(await result.json()).toEqual({ok:false,reason:"primary_unavailable",scheduled:count,recorded:0,buffered:count-1,failed:1,skipped:0});
  expect(m.upload).toHaveBeenCalledTimes(count);
  expect(m.primary).not.toHaveBeenCalled();
  expect(console.warn).not.toHaveBeenCalledWith(expect.stringContaining("private request body"));
});
it("cannot collect on auth failure, configuration error, or without a buffer",async()=>{
  vi.spyOn(console,"warn").mockImplementation(()=>{});
  vi.stubEnv("RAILOR_INTRADAY_FALLBACK_BUCKET","synthetic-pricing");
  m.guard.mockReturnValueOnce(new Response(null,{status:401}));
  expect((await send()).status).toBe(401);
  expect(m.init).not.toHaveBeenCalled();
  m.init.mockRejectedValueOnce(new Error("schema"));
  expect((await send()).status).toBe(503);
  vi.stubEnv("RAILOR_INTRADAY_FALLBACK_BUCKET","");
  m.init.mockRejectedValueOnce(Object.assign(new Error("synthetic"),{code:"53000"}));
  expect((await send()).status).toBe(503);
  expect(m.prices).not.toHaveBeenCalled();
  expect(m.upload).not.toHaveBeenCalled();
});
