import "server-only";
import { createHash } from "node:crypto";
import { gzipSync } from "node:zlib";
import { GoogleAuth } from "google-auth-library";
import { HOUR, planned, ticketId } from "./collection-plan";
import type { Capture } from "./intraday";

// Scope fallback to outages. Schema mismatches, rejected credentials and
// programming errors must still stop the job instead of routing data elsewhere.
export function down(error:unknown) {
  let cause=error;
  for(let i=0;i<5 && cause instanceof Error;i++) {
    const code=(cause as Error & {code?:string}).code;
    if(code && /^(53000|53300|57P0[123]|0800[136]|08007|ECONNRESET|ECONNREFUSED|ETIMEDOUT|EAI_AGAIN)$/.test(code))return true;
    cause=cause.cause;
  }
  return false;
}

export function packageCapture(slot:Date, observation:Capture) {
  const time=slot.getTime();
  const elapsed=Date.parse(observation.capturedAt)-time;
  const plan=planned(observation.ticket);
  if(!plan || !(elapsed>=0 && elapsed<HOUR) || time%HOUR!==0 || slot.getUTCHours()%plan.every!==plan.offset)
    throw Error("Unexpected capture slot");
  const {every,offset}=plan;
  const payload={...observation,schedule:{every,offset}};
  const body=JSON.stringify({version:1,slot:slot.toISOString(),payload});
  const digest=createHash("sha256").update(body).digest("hex");
  const name=["intraday-buffer/v1",slot.toISOString().slice(0,13),ticketId(observation.ticket),digest+".json.gz"].join("/");
  return {name,bytes:gzipSync(body)};
}

let auth:GoogleAuth|undefined;
export async function bufferCapture(bucket:string,slot:Date,observation:Capture) {
  if(!/^[a-z0-9][a-z0-9-]{1,61}[a-z0-9]$/.test(bucket))throw Error("Invalid buffer bucket");
  const {name,bytes}=packageCapture(slot,observation);
  const url=new URL("https://storage.googleapis.com/upload/storage/v1/b/"+bucket+"/o");
  url.search=new URLSearchParams({uploadType:"media",name,ifGenerationMatch:"0",fields:"generation"}).toString();
  auth??=new GoogleAuth({scopes:["https://www.googleapis.com/auth/devstorage.read_write"]});
  const client=await auth.getClient();
  // Create only. Never expose client exceptions, which can contain request bodies.
  await client.request({url:url.href,method:"POST",data:bytes,timeout:8000,retry:false,
    headers:{"Content-Type":"application/gzip","Content-MD5":createHash("md5").update(bytes).digest("base64")}});
}
