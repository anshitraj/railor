import { NextRequest, type NextResponse } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { randomBytes } from "node:crypto";
import { GET, POST } from "./route";

const mocks = vi.hoisted(() => ({ session: vi.fn(), limit: vi.fn(), fetch: vi.fn() }));
vi.mock("server-only", () => ({}));
vi.mock("../../../../../lib/auth", () => ({ getSession: mocks.session }));
vi.mock("../../../../../lib/rate-limit", () => ({ consumeLimit: mocks.limit }));

const origin = "https://example.invalid";
const admin = { user: { id: "u1", email: "owner@example.invalid" }, organization: { id: "org1", businessStatus: "approved" }, role: "owner" };
const path = (provider: string) => origin + "/api/payroll/connect/" + provider;
function post(provider: string, body: object, cookie = "", from = origin) {
  return POST(new NextRequest(path(provider), { method: "POST", body: JSON.stringify(body),
    headers: { origin: from, cookie: "railor_session=login; " + cookie } }), { params: Promise.resolve({ provider }) });
}
function callback(provider: string, cookie: string, state: string, query = "code=synthetic") {
  return GET(new NextRequest(path(provider) + "?state=" + state + "&" + query, {
    headers: { cookie: "railor_session=login; " + cookie },
  }), { params: Promise.resolve({ provider }) });
}
const cookieOf = (r: NextResponse) => r.headers.get("set-cookie")!.split(";")[0]!;
const respond = (body: unknown, status = 200) => mocks.fetch.mockResolvedValueOnce(Response.json(body, { status }));

async function begin(provider: string) {
  const start = await post(provider, { action: "start" });
  expect(start.status).toBe(200);
  expect(start.headers.get("set-cookie")).toMatch(/Secure.*HttpOnly.*SameSite=lax/i);
  const url = new URL((await start.json()).url);
  expect(url.searchParams.get("redirect_uri")).toBe(path(provider));
  expect(url.searchParams.get("client_id")).toBe("test+id");
  return { url, cookie: cookieOf(start), state: url.searchParams.get("state")! };
}
async function connect(provider: string) {
  const { url, cookie, state } = await begin(provider);
  respond({ access_token: "synthetic-bearer", expires_in: 3600, refresh_token: "unused" });
  const result = await callback(provider, cookie, state);
  expect(result.headers.get("location")).toBe(origin + "/app/payroll#payroll-" + provider);
  expect(cookieOf(result)).not.toContain("synthetic-bearer");
  expect(result.cookies.getAll()[0]?.maxAge).toBe(900);
  const [tokenUrl, options] = mocks.fetch.mock.calls[0]!;
  expect(options.headers.Authorization).toBe("Basic " + Buffer.from("test+id:synthetic").toString("base64"));
  expect(options.body.get("code")).toBe("synthetic");
  expect(options.body.get("redirect_uri")).toBe(provider === "deel" ? path(provider) : null);
  expect(tokenUrl).toBe(provider === "deel" ? "https://app.deel.com/oauth2/tokens" : "https://gateway.remote.com/auth/oauth2/token");
  return { cookie: cookieOf(result), url };
}

beforeEach(() => {
  vi.resetAllMocks();
  vi.stubEnv("APP_ORIGIN", origin);
  vi.stubEnv("CREDENTIALS_ENCRYPTION_KEY", randomBytes(32).toString("base64"));
  vi.stubEnv("REMOTE_SANDBOX", "false");
  for (const name of ["DEEL", "REMOTE"]) {
    vi.stubEnv(name + "_CLIENT_ID", "test+id");
    vi.stubEnv(name + "_CLIENT_SECRET", "synthetic");
  }
  mocks.session.mockResolvedValue(admin);
  mocks.limit.mockResolvedValue(true);
  vi.stubGlobal("fetch", mocks.fetch);
});
afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); vi.useRealTimers(); });

describe("one-time payroll import", () => {
  it("limits access to configured companies, authorized roles and same-origin requests", async () => {
    const start = { action: "start" };
    expect((await post("other", start)).status).toBe(404);
    expect((await post("deel", start, "", "https://other.invalid")).status).toBe(403);
    for (const change of [{ role: "member" }, { user: { ...admin.user, email: "demo@railor.dev" } }, { organization: { id: "org", businessStatus: "pending" } }]) {
      mocks.session.mockResolvedValueOnce({ ...admin, ...change });
      expect((await post("remote", start)).status).toBe(403);
    }
    mocks.session.mockResolvedValueOnce(null);
    expect((await post("remote", start)).status).toBe(401);
    mocks.limit.mockResolvedValueOnce(false);
    expect((await post("remote", start)).status).toBe(429);
    vi.stubEnv("DEEL_CLIENT_SECRET", "");
    expect((await post("deel", start)).status).toBe(503);
    expect(mocks.fetch).not.toHaveBeenCalled();
  });

  it("rejects changed state, other workspaces, denial and expired cookies before token exchange", async () => {
    const { cookie, state } = await begin("deel");
    const back = origin + "/app/payroll#payroll-";
    expect((await callback("deel", cookie, "wrong")).headers.get("location")).toBe(back + "failed");
    mocks.session.mockResolvedValueOnce({ ...admin, organization: { ...admin.organization, id: "org2" } });
    expect((await callback("deel", cookie, state)).headers.get("location")).toBe(back + "failed");
    expect((await callback("deel", cookie, state, "error=access_denied")).headers.get("location")).toBe(back + "cancelled");
    vi.useFakeTimers();
    vi.advanceTimersByTime(601000);
    expect((await callback("deel", cookie, state)).headers.get("location")).toBe(back + "failed");
    expect(mocks.fetch).not.toHaveBeenCalled();
  });

  it("reads current net pay from the selected closed Deel report, excluding identifying details and gross pay", async () => {
    const { cookie, url } = await connect("deel");
    expect(url.origin + url.pathname).toBe("https://app.deel.com/oauth2/authorize");
    expect(url.searchParams.get("scope")).toContain("global-payroll:read");
    respond({ data: [{ id: "entity1", name: "Synthetic", country: "DE" }] });
    const list = await (await post("deel", { action: "list" }, cookie)).json();
    expect(mocks.fetch.mock.calls[1]![1].headers.get("x-client-id")).toBe("test+id");
    respond({ data: ["CLOSED", "OPEN"].map(status => ({ id: "run1", status, start_date: "2026-03-01", end_date: "2026-03-31" })) });
    const runs = await (await post("deel", { action: "runs", entity: list.options[0].key }, cookie)).json();
    expect(runs.options).toHaveLength(1);
    const selection = { action: "import", run: runs.options[0].key };
    const row = {
      employeeName: { label: "Employee Name", currentValue: "Synthetic person" },
      grossPay: { label: "Gross Pay", currentValue: 4100 },
      netPay: { label: "Net Pay", currentValue: "3100.23", compareValue: 1400 },
      // Deel leaves currentValue out of an empty cell.
      bonus: { type: "number", label: "Bonus" },
    };
    respond({ data: [row], page: { total_rows: 80, offset: 0 } });
    expect((await post("deel", selection, cookie)).status).toBe(422);
    const currency = { label: "Currency", currentValue: "EUR" };
    const grossOnly = { currency, grossPay: row.grossPay };
    for (const bad of [grossOnly, { ...row, currency, second: row.netPay }, { ...row, currency: { ...currency, currentValue: "BAD" } }]) {
      respond({ data: [bad], page: { total_rows: 1, offset: 0 } });
      expect((await post("deel", selection, cookie)).status).toBe(422);
    }
    respond({ data: [row], page: { total_rows: 1, offset: 0 } });
    expect(await (await post("deel", selection, cookie)).json()).toEqual({ step: "currency" });
    respond({ data: [row], page: { total_rows: 1, offset: 0 } });
    const imported = await post("deel", { ...selection, currency: "EUR" }, cookie);
    expect(await imported.json()).toEqual({ step: "ready", rows: [{ amount: 3100.23, currency: "EUR", country: "DE" }] });
    expect(imported.cookies.getAll()[0]?.maxAge).toBe(0);
    expect(mocks.fetch.mock.calls.at(-1)![0]).toContain("/gp/reports/run1/gross_to_net?");
  });

  it("only prices completed real Remote runs and converts cents to units", async () => {
    const { cookie, url } = await connect("remote");
    expect(url.origin + url.pathname).toBe("https://gateway.remote.com/auth/oauth2/authorize");
    expect(url.searchParams.get("scope")).toBe("payroll_run:read");
    const run = { id: "real", type: "main", status: "completed", period_start: "2026-05-01", period_end: "2026-05-31", country: { alpha_2_code: "PT" } };
    respond({ payroll_runs: [run, { ...run, type: "parallel" }, { ...run, status: "preparing" }] });
    const list = await (await post("remote", { action: "list" }, cookie)).json();
    expect(list.options).toHaveLength(1);
    expect((await post("remote", { action: "import", run: "other" }, cookie)).status).toBe(400);
    const selection = { action: "import", run: list.options[0].key };
    const employee_details = [{ full_name: "Synthetic", net_pay: { amount: 231045, currency: "EUR" } }];
    respond({ data: { employee_details }, total_count: 2 });
    expect((await post("remote", selection, cookie)).status).toBe(422);
    respond({ data: { employee_details } });
    const imported = await post("remote", selection, cookie);
    expect(imported.headers.get("cache-control")).toContain("no-store");
    expect(await imported.json()).toEqual({ step: "ready", rows: [{ amount: 2310.45, currency: "EUR", country: "PT" }] });
    expect(mocks.fetch.mock.calls.at(-1)![0]).toContain("/payroll-runs/real/employee-details");
  });

  it("keeps provider errors private and expires an abandoned connection", async () => {
    const { cookie } = await connect("remote");
    respond({ message: "synthetic private provider error" }, 403);
    const result = await post("remote", { action: "list" }, cookie);
    expect(result.status).toBe(403);
    expect(await result.text()).not.toContain("private provider error");
    vi.useFakeTimers();
    vi.advanceTimersByTime(901000);
    expect((await post("remote", { action: "list" }, cookie)).status).toBe(401);
    expect((await post("remote", { action: "close" }, cookie)).cookies.getAll()[0]?.maxAge).toBe(0);
  });

  it("allows same-origin cancellation even when provider access is no longer available", async () => {
    const { cookie } = await connect("remote");
    vi.stubEnv("REMOTE_CLIENT_SECRET", "");
    mocks.limit.mockResolvedValue(false);
    mocks.session.mockResolvedValue(null);
    const cancel = { action: "close" };
    expect((await post("remote", cancel, cookie, "https://other.invalid")).status).toBe(403);
    const result = await post("remote", cancel, cookie);
    expect(result.status).toBe(200);
    expect(result.cookies.getAll()[0]?.maxAge).toBe(0);
    expect(mocks.fetch).toHaveBeenCalledTimes(1);
  });

  it("binds the import to the login, workspace and provider even after successful consent", async () => {
    const { cookie } = await connect("deel");
    const body = { action: "list" };
    mocks.session.mockResolvedValueOnce({ ...admin, organization: { ...admin.organization, id: "org2" } });
    expect((await post("deel", body, cookie)).status).toBe(401);
    expect((await post("remote", body, cookie.replace("payroll_deel=", "payroll_remote="))).status).toBe(401);
    const switched = new NextRequest(path("deel"), {
      method: "POST", body: JSON.stringify(body), headers: { origin, cookie: "railor_session=another; " + cookie },
    });
    expect((await POST(switched, { params: Promise.resolve({ provider: "deel" }) })).status).toBe(401);
    expect(mocks.fetch).toHaveBeenCalledTimes(1);
  });
});
