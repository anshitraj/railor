import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { POST } from "./route";

const mocks = vi.hoisted(() => ({
  guard: vi.fn(), migrate: vi.fn(), check: vi.fn(), history: vi.fn(), record: vi.fn(), alert: vi.fn(),
}));
vi.mock("server-only", () => ({}));
vi.mock("../../../../lib/cron", () => ({ cronGuard: mocks.guard }));
vi.mock("@railor/database", () => ({
  ensureMigrated: mocks.migrate, getDb: async () => ({}), snapshotHistory: mocks.history, recordQuoteSnapshots: mocks.record,
}));
vi.mock("../../../../lib/pricing", () => ({ resolvePriceInput: async (query: object) => query, runPriceCheck: mocks.check }));
vi.mock("../../../../lib/quote-monitor-alerts", () => ({ alertOperators: mocks.alert }));

const request = (query = "") => new Request("https://example.org/api/internal/quote-snapshots" + query);
beforeEach(() => {
  vi.useFakeTimers();
  vi.spyOn(console, "log").mockImplementation(() => {});
  vi.spyOn(console, "warn").mockImplementation(() => {});
  vi.spyOn(console, "error").mockImplementation(() => {});
  mocks.check.mockResolvedValue({ input: {}, rows: [] });
  mocks.history.mockResolvedValue([]);
  mocks.record.mockResolvedValue(0);
  mocks.alert.mockResolvedValue("sent");
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.resetAllMocks();
});

describe("scheduled quote monitoring", () => {
  it("requires cron authorization before accessing data or sending alerts", async () => {
    mocks.guard.mockReturnValueOnce(new Response(null, { status: 401 }));
    expect((await POST(request())).status).toBe(401);
    expect(mocks.migrate).not.toHaveBeenCalled();
    expect(mocks.alert).not.toHaveBeenCalled();
  });
  it("reports persistent data gaps without retrying otherwise successful checks", async () => {
    const response = await POST(request("?tier=size"));
    expect(response.status).toBe(200);
    const report = await response.json();
    expect(report).toMatchObject({ ok: true, checked: report.total, affected: report.total, failed: [], skipped: [], alert: "sent" });
    expect(report.issues).toContainEqual({ route: "USD-INR:business:10000", problem: "low_coverage", complete: 0 });
    expect(mocks.alert).toHaveBeenCalledTimes(1);
    expect(mocks.alert).toHaveBeenCalledWith("size", report.issues);
  });
  it("reports collection, storage and history failures, preserving successful checks", async () => {
    mocks.check.mockRejectedValueOnce(new Error("source failed"));
    mocks.record.mockRejectedValueOnce(new Error("write failed"));
    mocks.history.mockRejectedValueOnce(new Error("read failed"));
    const response = await POST(request());
    expect(response.status).toBe(503);
    const report = await response.json();
    expect(report.failed).toHaveLength(2);
    expect(report.checked).toBe(report.total - 2);
    expect(report.issues.map((issue: { problem: string }) => issue.problem)).toEqual(
      expect.arrayContaining(["collection_failed", "storage_failed", "history_unavailable"]));
  });
  it("names every unattempted route when the job runs out of time", async () => {
    mocks.check.mockImplementationOnce(async () => {
      vi.advanceTimersByTime(241_000);
      return { input: {}, rows: [] };
    });
    const response = await POST(request());
    expect(response.status).toBe(503);
    const report = await response.json();
    expect(report.checked).toBe(4);
    expect(report.skipped).toHaveLength(report.total - 4);
    expect(report.issues).toContainEqual({ route: report.skipped[0], problem: "collection_skipped" });
  });
});
