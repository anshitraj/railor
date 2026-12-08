import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { tregRoleEmails } from "./treg";

const reply = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("Treg role mailbox lookup", () => {
  it("does nothing without a token", async () => {
    vi.stubEnv("TREG_TOKEN", "");
    const fetcher = vi.fn();
    vi.stubGlobal("fetch", fetcher);
    expect(await tregRoleEmails("https://acme.com", undefined, 0)).toEqual([]);
    expect(fetcher).not.toHaveBeenCalled();
  });

  it("keeps only sure, shared mailboxes on the company's own domain", async () => {
    vi.stubEnv("TREG_TOKEN", "test-token");
    const emails = [
      { email: "Sales@acme.com", certainty: "ultra_sure" },
      { email: "info@acme.com", certainty: "probable" },
      { email: "jane@acme.com", certainty: "ultra_sure" },
      { email: "sales@other.com", certainty: "ultra_sure" },
    ];
    const fetcher = vi
      .fn()
      .mockResolvedValueOnce(reply({ success: true, item: { _id: "s1", status: "NONE" } }))
      .mockResolvedValueOnce(reply({ items: [{ status: "IN_PROGRESS" }] }))
      .mockResolvedValueOnce(reply({ items: [{ status: "FOUND", results: { emails } }] }));
    vi.stubGlobal("fetch", fetcher);
    expect(await tregRoleEmails("https://www.acme.com/about", undefined, 0)).toEqual(["sales@acme.com"]);
    // Only the domain leaves Railor.
    expect(JSON.parse(fetcher.mock.calls[0]![1].body)).toEqual({ domainOrCompany: "acme.com" });
  });

  it("returns nothing when Treg refuses", async () => {
    vi.stubEnv("TREG_TOKEN", "test-token");
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(reply({ error: "insufficient_balance" }, 402)));
    vi.spyOn(console, "error").mockImplementation(() => {});
    expect(await tregRoleEmails("https://acme.com", undefined, 0)).toEqual([]);
  });
});
