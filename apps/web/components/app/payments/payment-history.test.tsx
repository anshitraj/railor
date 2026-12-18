import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import type { RecentHistoryItem } from "../../../lib/recent-views";
import { PaymentHistory } from "./payment-history";

const makeItem = (idx: number): RecentHistoryItem => ({
  id: `item-${idx}`,
  href: `/app/prices?from=USD&to=INR&amount=${1000 + idx}`,
  kind: "price_check",
  title: `Price check #${idx}`,
  subtitle: `Checked USD → INR quote ${idx}`,
  viewedAt: new Date(Date.UTC(2026, 11, 6, 12, idx)).toISOString(),
  source: "workspace",
});

describe("PaymentHistory (completed results)", () => {
  it("uses provider identity for old snapshots and distinct marks for the two assistants", () => {
    const html = renderToStaticMarkup(<PaymentHistory initialItems={[
      { ...makeItem(1), providerSlug: "wise", subtitle: "Wise · 8,501.70 INR · Public quote" },
      { ...makeItem(2), kind: "ask", href: "/app/ask?turn=example" },
      { ...makeItem(3), kind: "sunday", href: "/app/sunday?turn=example" },
    ]} />);
    expect(html).toContain("Wise logo");
    expect(html).toContain("Metabolic AI · ");
    expect(html).toContain("Sunday · ");
    expect(html).toContain("Recheck");
  });

  it("shows the latest 10 results without a payment status panel", () => {
    const html = renderToStaticMarkup(
      <PaymentHistory initialItems={Array.from({ length: 14 }, (_, i) => makeItem(i + 1))} />,
    );

    expect(html).toContain("Recent results");
    expect(html).not.toContain("Payments paused");
    expect(html).toContain("10 / 10");
    // Newest 10 (#14 down to #5) appear; oldest (#1..#4) are trimmed out
    expect(html).toContain("Price check #14");
    expect(html).toContain("Show 3 more");
    expect(html).toContain("Price check #8");
    expect(html).toContain("Find in history");
    expect(html).not.toContain("Price check #4");
    expect(html).not.toContain("Completed payments");
    expect(html).not.toContain("Production payment records");
  });
});
