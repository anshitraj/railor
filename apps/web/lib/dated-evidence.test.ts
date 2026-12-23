import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { datedEvidence } from "./dated-evidence";
const mocks=vi.hoisted(()=>({limit:vi.fn(),rates:vi.fn(),survey:vi.fn()}));
vi.mock("server-only",()=>({}));
vi.mock("./rate-limit",()=>({consumeLimit:mocks.limit}));
vi.mock("@railor/core/guest-calculators",()=>({fetchBdtHistory:mocks.rates,fetchProfecoComparison:mocks.survey}));
const ticket={from:"USD",to:"BDT",profile:"personal",amount:1000} as const;
const now=Date.parse("2026-01-06T03:00:00Z");
beforeEach(()=>{
  vi.resetAllMocks();
  mocks.limit.mockResolvedValue(true);
  vi.stubEnv("RAILOR_PROFECO_DISPLAY","");
  globalThis.__railorCache?.clear();
});
afterEach(()=>vi.unstubAllEnvs());

it("shares FX history across budgets and excludes business, unsupported routes and midnight",async()=>{
  const row={providerSlug:"example",observations:[]};
  mocks.rates.mockResolvedValue([row]);
  expect(await datedEvidence({...ticket,profile:"business"},now)).toBeNull();
  expect(await datedEvidence({...ticket,to:"INR"},now)).toBeNull();
  expect(await datedEvidence(ticket,now-3*3600000)).toBeNull();
  expect(mocks.limit).not.toHaveBeenCalled();
  expect(await datedEvidence(ticket,now)).toEqual({kind:"rates",rates:[row]});
  await datedEvidence({...ticket,amount:500},now);
  expect(mocks.rates).toHaveBeenCalledTimes(1);
  expect(mocks.limit).toHaveBeenCalledWith("dated-source","bdt-USD",1,86400000);
});
it("requires the display setting for the separate survey and tolerates upstream errors",async()=>{
  const mx={...ticket,to:"MXN"};
  expect(await datedEvidence(mx,now)).toBeNull();
  expect(mocks.limit).not.toHaveBeenCalled();
  vi.stubEnv("RAILOR_PROFECO_DISPLAY","1");
  mocks.survey.mockRejectedValueOnce(Error("unavailable"));
  expect(await datedEvidence(mx,now)).toBeNull();
  mocks.survey.mockResolvedValueOnce([{provider:"example"}]);
  expect(await datedEvidence(mx,now+86400000)).toEqual({kind:"weekly",rows:[{provider:"example"}]});
});
it("does not fetch when another worker consumed the allowance",async()=>{
  mocks.limit.mockResolvedValue(false);
  expect(await datedEvidence(ticket,now)).toBeNull();
  expect(mocks.rates).not.toHaveBeenCalled();
});
