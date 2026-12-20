import { gunzipSync } from "node:zlib";
import { createHash } from "node:crypto";
import { afterEach, expect, it, vi } from "vitest";
import { bufferCapture,down,packageCapture } from "./pricing-buffer";
import type { Capture } from "./intraday";
const request=vi.hoisted(()=>vi.fn());
vi.mock("server-only",()=>({}));
vi.mock("google-auth-library",()=>({GoogleAuth:class {async getClient(){return {request};}}}));
afterEach(()=>{vi.clearAllMocks();});
const slot=new Date("2026-01-23T06:00:00.000Z");
const sample:Capture={version:1,direction:"send",capturedAt:"2026-01-23T06:05:00.000Z",
  origin:"US",destination:"IN",ticket:{from:"USD",to:"INR",amount:1000,profile:"personal"},reference:null,rows:[],rejected:0};
it("keeps exact observations at their original time with a digest and create-only upload",async()=>{
  await bufferCapture("synthetic-pricing",slot,sample);
  const {data,url,headers}=request.mock.calls[0]![0];
  const body=gunzipSync(data);
  expect(JSON.parse(body.toString())).toEqual({version:1,slot:slot.toISOString(),payload:{...sample,schedule:{every:1,offset:0}}});
  const target=new URL(url);
  expect(target.origin).toBe("https://storage.googleapis.com");
  expect(target.searchParams.get("ifGenerationMatch")).toBe("0");
  expect(target.searchParams.get("name")).toBe("intraday-buffer/v1/2026-01-23T06/USD:INR:personal:1000/"+createHash("sha256").update(body).digest("hex")+".json.gz");
  expect(headers["Content-MD5"]).toBe(createHash("md5").update(data).digest("base64"));
  expect(packageCapture(slot,{...sample,rejected:1}).name).not.toBe(packageCapture(slot,sample).name);
});
it("fails closed for unexpected slots, destinations and failed storage",async()=>{
  expect(()=>packageCapture(slot,{...sample,capturedAt:"invalid"})).toThrow();
  expect(()=>packageCapture(slot,{...sample,ticket:{...sample.ticket,amount:1234}})).toThrow();
  await expect(bufferCapture("invalid/bucket",slot,sample)).rejects.toThrow();
  expect(request).not.toHaveBeenCalled();
  request.mockRejectedValueOnce(new Error("unavailable"));
  await expect(bufferCapture("synthetic-pricing",slot,sample)).rejects.toThrow();
});
it("recognizes wrapped connection and quota errors but stops on a schema or permission failure",()=>{
  const error=(code:string)=>new Error("outer",{cause:Object.assign(new Error("db"),{code})});
  for(const code of ["53000","ECONNRESET","ETIMEDOUT","08006","57P03"])expect(down(error(code))).toBe(true);
  for(const code of ["42P01","42501","28P01","23505"])expect(down(error(code))).toBe(false);
  expect(down(new Error("unapplied migrations"))).toBe(false);
});
