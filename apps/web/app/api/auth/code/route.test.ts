import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ consume: vi.fn(), session: vi.fn(), org: vi.fn(), limit: vi.fn() }));
vi.mock("../../../../lib/auth", () => ({ consumeLoginCode: mocks.consume, getSession: mocks.session }));
vi.mock("../../../../lib/org", () => ({ createOrganizationForUser: mocks.org }));
vi.mock("../../../../lib/rate-limit", () => ({ consumeLimit: mocks.limit, requestIdentity: () => "test" }));
const { POST } = await import("./route");
const challenge = "a".repeat(32);
const request = (code = "012345") => new Request("https://www.railor.xyz/api/auth/code", {
  method: "POST", body: JSON.stringify({ challenge, code }),
});

describe("email login code", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    vi.stubEnv("APP_ORIGIN", "https://www.railor.xyz");
    mocks.limit.mockResolvedValue(true);
    mocks.consume.mockResolvedValue({ user: { id: "1", email: "a@example.com" }, returnTo: "/invite/demo" });
    mocks.session.mockResolvedValue({ user: { isAdmin: false }, organization: null });
  });
  afterEach(() => vi.unstubAllEnvs());

  it("accepts leading zeros and preserves invitations", async () => {
    const response = await POST(request());
    expect(mocks.consume).toHaveBeenCalledWith(challenge, "012345");
    expect(await response.json()).toEqual({ destination: "https://www.railor.xyz/invite/demo" });
    expect(mocks.org).not.toHaveBeenCalled();
  });
  it("keeps operator checks even with a valid code", async () => {
    mocks.consume.mockResolvedValue({ user: { id: "1" }, returnTo: "/admin" });
    expect((await (await POST(request())).json()).destination).toContain("error=not_operator");
  });
  it("rejects invalid and stale codes", async () => {
    expect((await POST(request("12a"))).status).toBe(400);
    expect(mocks.consume).not.toHaveBeenCalled();
    mocks.consume.mockResolvedValue(null);
    expect((await POST(request())).status).toBe(400);
    expect(mocks.session).not.toHaveBeenCalled();
  });
  it("enforces both the IP and request limit before redemption", async () => {
    mocks.limit.mockResolvedValueOnce(false);
    expect((await POST(request())).status).toBe(429);
    mocks.limit.mockResolvedValueOnce(true).mockResolvedValueOnce(false);
    expect((await POST(request())).status).toBe(429);
    expect(mocks.limit).toHaveBeenCalledWith("login-code", challenge, 5, 1_800_000);
    expect(mocks.consume).not.toHaveBeenCalled();
  });
});
