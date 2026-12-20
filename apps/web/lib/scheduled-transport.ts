import "server-only";

const gatewayErrors = new Set([408, 502, 503, 504]);
const connectionErrors = new Set(["EAI_AGAIN", "ECONNRESET", "UND_ERR_SOCKET", "ETIMEDOUT"]);

function transientError(error:unknown) {
  if (!(error instanceof Error)) return false;
  const cause=error.cause as {code?:unknown}|undefined;
  return typeof cause?.code==="string" && connectionErrors.has(cause.code);
}

/** Retry a public read once within its original timeout. Never replay private
 * calls, credentials, unknown POSTs, rejection responses or rate limits. */
export function scheduledTransport(
  source:typeof fetch,
  counters:{retried:number; recovered:number},
  deadline:number,
):typeof fetch {
  return async (input,init)=>{
    if (typeof input !== "string" && !(input instanceof URL)) return source(input,init);
    const method = (init?.method ?? "GET").toUpperCase();
    const quote = method==="POST" && String(input)==="https://api.wise.com/v3/quotes" && typeof init?.body==="string";
    const headers=new Headers(init?.headers);
    if ((!quote && (method!=="GET" || init?.body)) || !init?.signal ||
      headers.has("authorization") || headers.has("cookie") || headers.has("x-api-key")) return source(input,init);
    let response:Response|undefined;
    let fault:unknown;
    try {
      response=await source(input,init);
      if (!gatewayErrors.has(response.status) || response.headers.has("retry-after")) return response;
    } catch (error) {
      if (!transientError(error)) throw error;
      fault=error;
    }
    if (!init.signal.aborted && Date.now()+500<deadline) {
      await new Promise(resolve=>setTimeout(resolve,150+Math.floor(Math.random()*150)));
      if (!init.signal.aborted && Date.now()<deadline) {
        counters.retried++;
        void response?.body?.cancel().catch(()=>{});
        const retry=await source(input,init);
        if (retry.ok) counters.recovered++;
        return retry;
      }
    }
    if (response) return response;
    throw fault;
  };
}
