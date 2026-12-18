import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  session: vi.fn(),
  record: vi.fn(async () => undefined),
  check: vi.fn(async () => ({ rows: [] })),
}));
vi.mock("next/server", () => ({ NextResponse: Response, after: (run: () => void) => run() }));
vi.mock("../../../lib/activity", () => ({ recordPriceCheck: mocks.record }));
vi.mock("../../../lib/auth", () => ({ getSession: mocks.session }));
vi.mock("../../../lib/pricing", () => ({ parsePriceQuery: () => ({}), runPriceCheck: mocks.check }));
vi.mock("../../../lib/rate-limit", () => ({ requestIdentity: () => "guest", consumeLimit: async () => true }));

import { GET } from "./route";

describe("workspace comparison history", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.session.mockResolvedValue({ user: { id: "account" }, organization: { id: "workspace" } });
  });
  it.each(["intent=poll", "view=quick", "view=quick&intent=poll"])("returns prices without logging %s", async query => {
    const response = await GET(new Request("https://example.org/api/prices?" + query));
    expect(response.status).toBe(200);
    expect(mocks.check).toHaveBeenCalledOnce();
    expect(mocks.record).not.toHaveBeenCalled();
  });
  it.each(["", "view=quick&intent=compare"])("keeps explicit comparisons for signed-in accounts only (%s)", async query => {
    const request = new Request("https://example.org/api/prices?" + query);
    await GET(request);
    mocks.session.mockResolvedValue(null);
    await GET(request);
    expect(mocks.record).toHaveBeenCalledExactlyOnceWith("workspace", "account", { rows: [] });
  });
});
