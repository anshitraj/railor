import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ kycFor: vi.fn(), limit: vi.fn() }));
vi.mock("@railor/core", () => ({ kycFor: mocks.kycFor }));
vi.mock("../../../lib/rate-limit", () => ({ consumeLimit: mocks.limit, requestIdentity: () => "test" }));

const { GET } = await import("./route");

const req = (query = "slug=coindcx&profile=personal&country=IN&direction=receive") =>
  new Request(`http://localhost/api/kyc?${query}`);

beforeEach(() => {
  mocks.kycFor.mockReset();
  mocks.limit.mockReset();
  mocks.limit.mockResolvedValue(true);
  mocks.kycFor.mockReturnValue({
    appliesTo: "you",
    scope: "CoinDCX individual accounts in India.",
    match: "country",
    documents: ["Mandatory PAN card.", "Aadhaar card verified via DigiLocker."],
    documentsUrl: "https://support.coindcx.com/",
    approvalTime: { label: "Usually minutes", detail: "Instant via DigiLocker.", url: "https://support.coindcx.com/" },
    reviewedAt: "2026-11-26",
  });
});

describe("GET /api/kyc", () => {
  it("returns published KYC details for valid provider queries", async () => {
    const res = await GET(req());
    expect(res.status).toBe(200);
    expect(res.headers.get("cache-control")).toContain("max-age=300");
    const body = await res.json();
    expect(body.kyc).toMatchObject({
      appliesTo: "you",
      documents: ["Mandatory PAN card.", "Aadhaar card verified via DigiLocker."],
    });
    expect(mocks.kycFor).toHaveBeenCalledWith("coindcx", {
      profile: "personal",
      country: "IN",
      direction: "receive",
    });
  });

  it("applies safe defaults when optional query params are omitted", async () => {
    const res = await GET(req("slug=xerof"));
    expect(res.status).toBe(200);
    expect(mocks.kycFor).toHaveBeenCalledWith("xerof", {
      profile: "personal",
      country: "IN",
      direction: "receive",
    });
  });

  it("rejects malformed parameters before rate-limiting and enforces 429 limits", async () => {
    for (const query of [
      "",
      "slug=../../etc/passwd",
      "slug=coindcx&profile=admin",
      "slug=coindcx&country=INDIA",
      "slug=coindcx&direction=lateral",
    ]) {
      expect((await GET(req(query))).status, query).toBe(400);
    }
    expect(mocks.kycFor).not.toHaveBeenCalled();

    mocks.limit.mockResolvedValueOnce(false);
    expect((await GET(req())).status).toBe(429);
    expect(mocks.kycFor).not.toHaveBeenCalled();
  });
});
