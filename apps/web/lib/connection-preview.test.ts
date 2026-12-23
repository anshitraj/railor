import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
const mocks = vi.hoisted(() => ({
  auth: vi.fn(), usage: vi.fn(), rows: vi.fn(), credentials: vi.fn(), preview: vi.fn(),
}));
vi.mock("server-only", () => ({}));
vi.mock("./api-auth", async original => ({ ...await original<typeof import("./api-auth")>(), authenticate: mocks.auth, recordUsage: mocks.usage }));
vi.mock("./connections", () => ({ getConnectableProviders: mocks.rows, getConnectionCredentials: mocks.credentials }));
vi.mock("@railor/core", async original => ({ ...await original<typeof import("@railor/core")>(), previewPaymentRoute: mocks.preview }));
import { GET } from "../app/v1/connections/route";
import { POST } from "../app/v1/routes/route";

const params = { params: Promise.resolve({}) };
const check = () => GET(new Request("https://example.org/v1/connections"), params);
const preview = (provider: unknown) => POST(new Request("https://example.org/v1/routes", {
  method: "POST", body: JSON.stringify({ provider, source_entity_country: "US", destination_country: "IN", amount: 100 }),
}), params);
const account = (slug: string, environment: string, testConnection = vi.fn().mockResolvedValue({ ok: true, detail: "Ready" })) => ({
  provider: { id: slug, slug, name: slug }, connections: [{ environment, status: "connected" }], adapter: { testConnection },
});
beforeEach(() => {
  vi.resetAllMocks();
  mocks.auth.mockResolvedValue({ mode: "test", organizationId: "sample-org", requestId: "test" });
  mocks.credentials.mockResolvedValue({ environment: "sandbox" });
});
afterEach(() => vi.useRealTimers());

describe("connected provider status", () => {
  it.each([["test", "sandbox", "production"], ["live", "production", "sandbox"]])("isolates %s checks and keeps healthy results", async (mode, expected, other) => {
    mocks.auth.mockResolvedValue({ mode, organizationId: "sample-org" });
    mocks.rows.mockResolvedValue([account("ready", expected), account("other", other),
      account("offline", expected, vi.fn().mockRejectedValue(new Error("sensitive detail")))]);
    const response = await check();
    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toContain("no-store");
    const result = await response.json();
    expect(result.environment).toBe(expected);
    expect(result.counts).toEqual({ connected: 1, not_connected: 2, unavailable: 1 });
    expect(result.data.map((row: {status:string}) => row.status)).toEqual(["connected", "not_connected", "unavailable"]);
    expect(JSON.stringify(result)).not.toContain("sensitive detail");
    expect(mocks.credentials).toHaveBeenCalledTimes(2);
    expect(mocks.credentials).toHaveBeenCalledWith("sample-org", "ready", expected);
    expect(mocks.credentials).not.toHaveBeenCalledWith("sample-org", "other", expect.anything());
  });
  it("ends an unresponsive check", async () => {
    vi.useFakeTimers();
    mocks.rows.mockResolvedValue([account("slow", "sandbox", vi.fn(() => new Promise(() => {})))]);
    const response = check();
    await vi.advanceTimersByTimeAsync(8001);
    expect((await (await response).json()).data[0].status).toBe("unavailable");
  });
});
describe("route preview", () => {
  it("rejects invalid pins before invoking the engine", async () => {
    expect((await preview({ id: "unknown" })).status).toBe(400);
    expect(mocks.preview).not.toHaveBeenCalled();
  });
  it("distinguishes missing evidence from a measured zero", async () => {
    mocks.preview.mockResolvedValue({ outcome: { status: "ok" }, plan: { excluded: [], candidates: [
      { providerSlug: "sample", executor: { kind: "provider" }, dimensions: { health: { score: 0 }, cost: { score: null } } },
    ] } });
    const response = await preview("sample");
    expect(response.status).toBe(200);
    expect((await response.json()).candidates[0].missing_dimensions).toEqual(["cost"]);
  });
});
