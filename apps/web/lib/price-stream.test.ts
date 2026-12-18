import { afterEach, describe, expect, it, vi } from "vitest";
import { amountEditDelay, fetchPrices } from "./price-stream";

const encoder = new TextEncoder();
const first = { input: { amount: 1000 }, rows: [{ providerName: "A", recipientAmount: 123 }] };
const result = { ...first, rows: [...first.rows, { providerName: "B", recipientAmount: 124 }] };

function reply(stream: ReadableStream<Uint8Array>) {
  vi.stubGlobal("fetch", vi.fn(async () => new Response(stream, { headers: { "Content-Type": "application/x-ndjson" } })));
}

afterEach(() => vi.unstubAllGlobals());

describe("streamed prices", () => {
  it("debounces single digits but sends full amounts immediately", () => {
    expect(amountEditDelay({ data: "7" } as InputEvent)).toBeGreaterThan(0);
    expect(amountEditDelay({ inputType: "insertFromPaste" } as InputEvent)).toBe(0);
    expect(amountEditDelay({ data: "1300" } as InputEvent)).toBe(0);
  });

  it("does not cancel a successful response before the server closes it", async () => {
    const cancel = vi.fn();
    let writer!: ReadableStreamDefaultController<Uint8Array>;
    reply(new ReadableStream({ start(controller) {
      writer = controller;
      controller.enqueue(encoder.encode(JSON.stringify({ result }) + "\n"));
    }, cancel }));
    await expect(fetchPrices("/api/prices", new AbortController().signal, vi.fn())).resolves.toEqual(result);
    await new Promise(resolve => setTimeout(resolve, 0));
    expect(cancel).not.toHaveBeenCalled();
    writer.close();
  });

  it("shows the first price before the final bytes arrive and tolerates split frames", async () => {
    let writer!: ReadableStreamDefaultController<Uint8Array>;
    reply(new ReadableStream({ start(controller) { writer = controller; } }));
    const show = vi.fn();
    const pending = fetchPrices("/api/prices", new AbortController().signal, show);
    const bytes = encoder.encode(JSON.stringify({ first }) + "\n");
    writer.enqueue(bytes.slice(0, 13));
    writer.enqueue(bytes.slice(13));
    await vi.waitFor(() => expect(show).toHaveBeenCalledWith(first));
    writer.enqueue(encoder.encode(JSON.stringify({ result }) + "\n"));
    writer.close();
    await expect(pending).resolves.toEqual(result);
    expect(show).toHaveBeenCalledOnce();
    expect(fetch).toHaveBeenCalledOnce();
  });

  it("never treats a truncated comparison as complete", async () => {
    reply(new ReadableStream({ start(controller) {
      controller.enqueue(encoder.encode(JSON.stringify({ first }) + "\n"));
      controller.close();
    } }));
    await expect(fetchPrices("/api/prices", new AbortController().signal, vi.fn())).rejects.toThrow("interrupted");
  });

  it("does not publish late prices after an edit", async () => {
    const signal = new AbortController();
    const show = vi.fn();
    reply(new ReadableStream({ start(controller) {
      controller.enqueue(encoder.encode(JSON.stringify({ first }) + "\n"));
      controller.close();
    } }));
    const pending = fetchPrices("/api/prices", signal.signal, show);
    signal.abort();
    await expect(pending).rejects.toMatchObject({ name: "AbortError" });
    expect(show).not.toHaveBeenCalled();
  });
});
