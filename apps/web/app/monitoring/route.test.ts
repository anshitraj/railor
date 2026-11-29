import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { POST } from "./route";

const DSN = "https://publickey@o123.ingest.sentry.io/4567";
const envelope = (dsn: string) => `${JSON.stringify({ dsn })}\n{"type":"event"}\n{"message":"boom"}`;
const post = (body: string) => POST(new Request("http://localhost/monitoring", { method: "POST", body }));

describe("/monitoring (Sentry tunnel)", () => {
  const fetchMock = vi.fn();
  beforeEach(() => { vi.stubGlobal("fetch", fetchMock); fetchMock.mockResolvedValue(new Response(null, { status: 200 })); });
  afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); fetchMock.mockReset(); });

  it("does nothing when error monitoring is not configured", async () => {
    vi.stubEnv("NEXT_PUBLIC_SENTRY_DSN", "");
    vi.stubEnv("SENTRY_DSN", "");
    expect((await post(envelope(DSN))).status).toBe(404);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("forwards a report for our own project to Sentry's ingest host", async () => {
    vi.stubEnv("NEXT_PUBLIC_SENTRY_DSN", DSN);
    expect((await post(envelope(DSN))).status).toBe(200);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock.mock.calls[0]![0]).toBe("https://o123.ingest.sentry.io/api/4567/envelope/");
  });

  it("refuses reports addressed to any other project or host", async () => {
    vi.stubEnv("NEXT_PUBLIC_SENTRY_DSN", DSN);
    expect((await post(envelope("https://k@evil.example.com/4567"))).status).toBe(400);
    expect((await post(envelope("https://k@o123.ingest.sentry.io/9999"))).status).toBe(400);
    expect((await post("not an envelope")).status).toBe(400);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("never turns an upstream failure into an error for the page", async () => {
    vi.stubEnv("NEXT_PUBLIC_SENTRY_DSN", DSN);
    fetchMock.mockRejectedValue(new Error("down"));
    expect((await post(envelope(DSN))).status).toBe(202);
  });

  it("rejects oversized reports", async () => {
    vi.stubEnv("NEXT_PUBLIC_SENTRY_DSN", DSN);
    expect((await post(envelope(DSN) + "x".repeat(600 * 1024))).status).toBe(413);
  });
});
