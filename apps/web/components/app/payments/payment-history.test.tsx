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

describe("PaymentHistory (last 10 viewed + payments disabled)", () => {
  it("shows the live-payments-disabled notice and caps displayed history strictly to the last 10 items", () => {
    const html = renderToStaticMarkup(
      <PaymentHistory initialItems={Array.from({ length: 14 }, (_, i) => makeItem(i + 1))} />,
    );

    expect(html).toContain("Live payments are currently disabled");
    expect(html).toContain("Payments paused");
    expect(html).toContain("10 / 10");
    // Newest 10 (#14 down to #5) appear; oldest (#1..#4) are trimmed out
    expect(html).toContain("Price check #14");
    expect(html).toContain("Price check #5");
    expect(html).not.toContain("Price check #4");
    expect(html).not.toContain("Completed payments");
    expect(html).not.toContain("Production payment records");
  });
});
