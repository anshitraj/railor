import { describe, expect, it } from "vitest";
import { bpsBetween, corridorStanding, detectMoves, type SnapshotRow } from "./sunday-watch-rules";
import { createSundayAlertsEmail, standingValue } from "./emails/sunday-alerts";

const row = (providerSlug: string, recipientAmount: number, amount = 1000): SnapshotRow => ({ providerSlug, providerName: providerSlug[0]!.toUpperCase() + providerSlug.slice(1), amount, recipientAmount });
const corridor = { from: "USD", to: "INR" };
const days = { previous: "2026-12-06", current: "2026-12-07" };
const watch = { companySlug: "wise", companyName: "Wise", rivals: ["remitly", "skydo"], thresholdBps: 10 };

describe("Sunday watch rules", () => {
  it("reports rival moves past the threshold, a new leader, and the company's rank", () => {
    const before = [row("wise", 83_000), row("remitly", 82_900), row("skydo", 82_500), row("xe", 82_000)];
    const after = [row("wise", 83_000), row("remitly", 83_100), row("skydo", 82_550), row("xe", 82_600)];
    const alerts = detectMoves(corridor, before, after, watch, days);
    expect(alerts.map((a) => [a.kind, a.providerSlug, a.deltaBps])).toEqual([
      ["price_move", "remitly", 24],
      ["new_leader", "remitly", 12],
    ]);
    expect(alerts[0]!.headline).toBe("Remitly got cheaper on USD→INR (+24 bps)");
    expect(alerts[0]!.detail).toBe("At 1,000 USD: 82,900.00 INR on 2026-12-06 → 83,100.00 INR on 2026-12-07.");
    expect(alerts[1]!.headline).toBe("Remitly took the USD→INR lead from you");
  });

  it("ignores untracked providers, small moves and days priced at different amounts", () => {
    const before = [row("wise", 83_000), row("remitly", 82_900), row("xe", 80_000)];
    const after = [row("wise", 83_050), row("remitly", 82_950), row("xe", 82_000)];
    expect(detectMoves(corridor, before, after, watch, days)).toEqual([]);
    expect(detectMoves(corridor, before, after.map((r) => ({ ...r, amount: 5000 })), watch, days)).toEqual([]);
  });

  it("tells the company when it slips down the ranking", () => {
    const before = [row("remitly", 83_200), row("wise", 83_000), row("skydo", 82_500)];
    const after = [row("remitly", 83_200), row("skydo", 83_100), row("wise", 83_000)];
    const alerts = detectMoves(corridor, before, after, { ...watch, thresholdBps: 500 }, days);
    expect(alerts).toHaveLength(1);
    expect(alerts[0]!.headline).toBe("You moved from #2 to #3 on USD→INR");
  });

  it("shows how far the company trails, or how much pricing room it has while leading", () => {
    const leading = corridorStanding(corridor, [row("wise", 83_200), row("remitly", 83_000), row("xe", 82_000)], watch, "2026-12-07")!;
    expect(leading.company).toEqual({ rank: 1, recipient: 83_200 });
    expect(leading.headroomBps).toBe(24);
    expect(standingValue(leading)).toBe("#1 · leads by 24 bps");
    const behind = corridorStanding(corridor, [row("remitly", 83_200), row("wise", 83_000)], watch, "2026-12-07")!;
    expect(behind.gapBps).toBe(24);
    expect(standingValue(behind)).toBe("#2 · 24 bps behind");
    expect(bpsBetween(100, 101)).toBe(100);
  });

  it("writes one email with what moved and where the company stands", () => {
    const standing = [corridorStanding(corridor, [row("remitly", 83_200), row("wise", 83_000)], watch, "2026-12-07")!];
    const mail = createSundayAlertsEmail({
      to: "pricing@example.com",
      companyName: "Wise",
      alerts: [{ kind: "new_leader", headline: "Remitly took the USD→INR lead from you", detail: "At 1,000 USD …", deltaBps: 12 }],
      standing,
      appUrl: "https://www.railor.xyz",
    });
    expect(mail.subject).toBe("Sunday: Remitly took the USD→INR lead from you");
    expect(mail.text).toContain("USD→INR · 1,000 USD: #2 · 24 bps behind");
    expect(mail.html).toContain("https://www.railor.xyz/app/sunday");
  });
});
