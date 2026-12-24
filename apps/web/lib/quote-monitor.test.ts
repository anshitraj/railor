import { afterEach, describe, expect, it, vi } from "vitest";
import type { PriceRow } from "@railor/core";
import type { SnapshotDay } from "@railor/database";
import { countCompleteProviders } from "./quote-quality";
import { inspectSnapshot, priorSnapshots } from "./quote-monitor";
import { alertOperators, digestText } from "./quote-monitor-alerts";

const mocks = vi.hoisted(() => ({
  send: vi.fn(), consume: vi.fn(), history: vi.fn(), candidates: vi.fn(), configured: vi.fn(),
}));
vi.mock("server-only", () => ({}));
vi.mock("./mail", () => ({ sendMail: mocks.send, smtpConfigured: mocks.configured }));
vi.mock("./rate-limit", () => ({ consumeLimit: mocks.consume }));
vi.mock("./operators", () => ({ OPERATOR_FINGERPRINTS: ["test"], isOperatorAccount: (user: { isAdmin: boolean }) => user.isAdmin }));
vi.mock("@railor/database", () => ({
  users: { email: "email", isAdmin: "isAdmin" },
  getDb: async () => ({ select: () => ({ from: () => ({ where: mocks.candidates }) }) }),
  snapshotHistory: mocks.history,
}));
afterEach(() => vi.resetAllMocks());

const task = { from: "USD", to: "INR", profile: "personal", amount: 1000 };
const now = Date.parse("2026-12-18T12:00:00Z");
const row = (providerSlug = "wise", changes: Partial<PriceRow> = {}): PriceRow => ({
  providerSlug, providerName: providerSlug, basis: "live_public", recipientAmount: 90_000, feeAmount: 0,
  feeCurrency: "USD", rate: 90, partial: false, observedAt: "2026-12-18T11:59:00Z", totalCostPct: 0,
  source: { label: "test" }, delivery: null, notes: [], ...changes,
});
const day = (date: string, amount: number, providerSlug = "wise"): SnapshotDay => ({
  date, quotes: [{ providerSlug, providerName: providerSlug, category: null, basis: "live_public", rate: 90,
    fee: 0, feeCurrency: "USD", recipientAmount: amount, midMarketRate: 90, sourceUrl: null }],
});

describe("public pricing health", () => {
  it("counts distinct complete regular prices including zero fees and verified published schedules", () => {
    expect(countCompleteProviders([
      row(), row("WISE"), row("schedule", { basis: "published", observedAt: "2026-11-01" }),
      row("expired", { expiresAt: new Date(now).toISOString() }), row("unknown", { observedAt: "" }),
      row("stale", { observedAt: "2026-12-17T12:00:00Z" }), row("partial", { partial: true }),
      row("old-fx", { basis: "published", rateSource: { label: "FX", url: "https://example.org", observedAt: "2026-12-14T10:00:00Z" } }),
      row("offer", { publicOffer: { kind: "first_transfer", fundingMethod: "bank", payoutMethod: "bank", displayUntil: "2027-01-01" } }),
      row("estimate", { basis: "market_estimate" }), row("missing", { feeAmount: null }),
      row("unsupported", { profileAssessment: { status: "not_supported" } as PriceRow["profileAssessment"] }),
      row("cost", { costComplete: false }), row("zero", { recipientAmount: 0 }),
    ], now)).toBe(2);
  });

  it("summarizes empty results, failed prices, stale rates and omitted fees once per provider", () => {
    expect(inspectSnapshot(task, [], null, [], now).map(i => i.problem)).toEqual(["missing_price", "low_coverage"]);
    const issues = inspectSnapshot(task, [row(), row("a", { recipientAmount: null }), row("b", { expiresAt: "invalid" }),
      row("c", { feeAmount: null }), row("c", { feeAmount: NaN })], null, [], now);
    expect(issues.map(i => i.problem)).toEqual(["missing_price", "expired_or_stale", "missing_fee", "low_coverage"]);
    expect(issues.at(-1)).toMatchObject({ complete: 1 });
  });

  it("flags a missing recurring provider without requiring one-off providers to recur", () => {
    const history = [day("2026-12-15", 91_000, "single"), day("2026-12-16", 90_000), day("2026-12-17", 90_000)];
    expect(inspectSnapshot(task, [row("a"), row("b")], 90, history, now))
      .toEqual([{ provider: "wise", problem: "missing_price", route: "USD-INR:personal:1000" }]);
  });

  it("uses the same pair, amount and profile over seven days, excluding today's data and adjusting for FX", async () => {
    await priorSnapshots(task, now);
    expect(mocks.history).toHaveBeenCalledWith(expect.anything(), { ...task, since: "2026-12-11" });
    const history = [day("2026-12-10", 80_000), day("2026-12-17", 90_000), day("2026-12-18", 135_000)];
    expect(inspectSnapshot(task, [row("wise", { recipientAmount: 110_000 }), row("b")], 110, history, now)).toEqual([]);
    expect(inspectSnapshot(task, [row("wise", { recipientAmount: 132_000 }), row("b")], 110, history, now))
      .toMatchObject([{ problem: "payout_jump", changePct: 20, provider: "wise" }]);
  });
});

describe("operator alerts", () => {
  const issues = inspectSnapshot(task, [row("wise", { recipientAmount: null })], 90, [], now);
  it("limits examples, preserving totals and next actions", () => {
    const message = digestText("standard", Array(7).fill(issues).flat());
    expect(message).toContain("missing_price (7)");
    expect(message).toContain("…and 2 more");
    expect(message).toContain("Check provider availability");
  });
  it("sums up standing coverage gaps in one line each and never sends an email for them alone", async () => {
    const gaps = inspectSnapshot(task, [row("wise", { feeAmount: null })], 90, [], now);
    expect(gaps.map(issue => issue.problem)).toEqual(["missing_fee", "low_coverage"]);
    mocks.configured.mockReturnValue(true);
    expect(await alertOperators("standard", gaps)).toBe("clear");
    expect(mocks.send).not.toHaveBeenCalled();
    const message = digestText("standard", [...issues, ...gaps]);
    expect(message).toContain("Standing coverage gaps\nlow_coverage: 1 routes.");
    expect(message).not.toContain("missing_fee (");
  });
  it("skips clean jobs, disabled mail and duplicate deliveries, and sends only to verified operators", async () => {
    expect(await alertOperators("size", [])).toBe("clear");
    expect(await alertOperators("size", issues)).toBe("mail_not_configured");
    mocks.configured.mockReturnValue(true);
    mocks.candidates.mockResolvedValue([{ email: "admin@example.org", isAdmin: true }, { email: "user@example.org", isAdmin: false }]);
    mocks.consume.mockResolvedValueOnce(true).mockResolvedValueOnce(false);
    mocks.send.mockResolvedValue({ sent: true });
    expect(await alertOperators("size", issues)).toBe("sent");
    expect(await alertOperators("size", issues)).toBe("rate_limited");
    expect(mocks.consume).toHaveBeenCalledWith("quote-monitor", "size", 1, 86_400_000);
    expect(mocks.send).toHaveBeenCalledTimes(1);
    expect(mocks.send).toHaveBeenCalledWith(expect.objectContaining({ to: "admin@example.org", text: expect.stringContaining("USD-INR:personal:1000") }));
  });
});
