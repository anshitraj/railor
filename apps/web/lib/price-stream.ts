import type { PriceCheckResult } from "@railor/core";

type Message = { directoryGzip?: string; first?: PriceCheckResult; result?: PriceCheckResult; error?: string };

/** A preview is never a successful completion, even if the stream cuts out. */
export async function fetchPrices(url: string, signal: AbortSignal, show: (prices: PriceCheckResult) => void): Promise<PriceCheckResult> {
  const response = await fetch(url, { signal, cache: "no-store", headers: { Accept: "application/x-ndjson" } });
  if (!response.ok || !response.headers.get("content-type")?.includes("application/x-ndjson")) {
    const body = await response.json();
    if (!response.ok || !body?.input || !Array.isArray(body.rows)) throw new Error(body?.error || "Could not load prices.");
    return body;
  }
  const reader = response.body!.pipeThrough(new TextDecoderStream()).getReader();
  let buffer = "";
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      signal.throwIfAborted();
      buffer += value;
      const lines = buffer.split("\n");
      buffer = lines.pop()!;
      for (const line of lines) {
        const { first, result, error, directoryGzip } = JSON.parse(line) as Message;
        if (error) throw new Error(error);
        if (result?.input && Array.isArray(result.rows)) {
          if (!directoryGzip) return result;
          const bytes = Uint8Array.from(atob(directoryGzip), char => char.charCodeAt(0));
          const directory = new Blob([bytes]).stream().pipeThrough(new DecompressionStream("gzip"));
          const candidateDirectory = await new Response(directory).text();
          signal.throwIfAborted();
          return Object.assign(result, { candidateDirectory });
        }
        if (first?.input && first.rows?.length) show(first);
      }
    }
    throw new Error("The price comparison was interrupted. Please refresh.");
  } finally {
    // The server closes the stream after the result. Cancelling it here
    // makes Chromium report an aborted request even after a successful read.
    reader.releaseLock();
  }
}

/** Batch individual keystrokes, but a pasted amount is already complete. */
export function amountEditDelay(event: Event) {
  const { inputType, data } = event as InputEvent;
  return inputType === "insertFromPaste" || (data?.length ?? 0) > 1 ? 0 : 140;
}
