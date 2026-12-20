import {afterEach,describe,expect,it,vi} from "vitest";
import {scheduledTransport} from "./scheduled-transport";
vi.mock("server-only",()=>({}));

const url="https://example.invalid/public/price";
const options={signal:new AbortController().signal};
function fixture() {
  const source=vi.fn<typeof fetch>().mockImplementation(async()=>new Response(null,{status:200}));
  const counters={retried:0,recovered:0};
  const request=scheduledTransport(source,counters,Date.now()+5000);
  return {request,source,counters};
}
afterEach(()=>{vi.useRealTimers();});
describe("public calculator resilience",()=>{
  it("retries a transient GET once, preserving the signal and collecting counts only",async()=>{
    vi.useFakeTimers();
    const {request,source,counters}=fixture();
    source.mockResolvedValueOnce(new Response(null,{status:502}));
    const result=request(url,options);
    await vi.advanceTimersByTimeAsync(300);
    expect((await result).ok).toBe(true);
    expect(source).toHaveBeenCalledTimes(2);
    expect(source.mock.calls[1]?.[1]?.signal).toBe(options.signal);
    expect(counters).toEqual({retried:1,recovered:1});
  });
  it("permits a public Wise preview after a reset, never retries a second time",async()=>{
    vi.useFakeTimers();
    const {request,source,counters}=fixture();
    source.mockRejectedValueOnce(new Error("connection",{cause:{code:"ECONNRESET"}}))
      .mockResolvedValueOnce(new Response(null,{status:504}));
    const result=request("https://api.wise.com/v3/quotes",{...options,method:"POST",body:"{}"});
    await vi.advanceTimersByTimeAsync(300);
    expect((await result).status).toBe(504);
    expect(counters).toEqual({retried:1,recovered:0});
  });
  it("honors provider pushback, cancellation, cutoff and authenticated or unknown requests",async()=>{
    const {request,source,counters}=fixture();
    source.mockResolvedValueOnce(new Response(null,{status:429}))
      .mockResolvedValueOnce(new Response(null,{status:403}))
      .mockResolvedValueOnce(new Response(null,{status:503,headers:{"retry-after":"1"}}))
      .mockResolvedValue(new Response(null,{status:503}));
    for(const init of [options,options,options,{...options,method:"POST",body:"{}"},
      {...options,headers:{authorization:"fixture"}},{...options,headers:{cookie:"fixture"}},
      {signal:AbortSignal.abort()},{}]) await request(url,init);
    await scheduledTransport(source,counters,Date.now())(url,options);
    expect(source).toHaveBeenCalledTimes(9);
    expect(counters).toEqual({retried:0,recovered:0});
  });
});
