import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { PaymentHistory } from "./payment-history";

describe("PaymentHistory (live only)", () => {
  it("renders live history without any Test/Sandbox environment switcher or simulator banner", () => {
    const html = renderToStaticMarkup(
      <PaymentHistory
        summary={{ counts: { completed: 2 }, total: 2, completed: 2, open: 0, connectedProviders: 1, successRate: 100 }}
        filters={[
          { value: "ready", label: "Ready", count: 0 },
          { value: "completed", label: "Completed", count: 2 },
        ]}
        rows={[]}
        paused={false}
      />,
    );

    expect(html).toContain("Live history");
    expect(html).toContain("Production payment records");
    expect(html).toContain("Active in live mode");
    expect(html).toContain("Live records only");
    expect(html).toContain('href="/app/payments?status=completed"');

    expect(html).not.toContain("Sandbox history");
    expect(html).not.toContain("You’re viewing test history");
    expect(html).not.toContain("Test outcomes, explained");
    expect(html).not.toContain("Choose an environment");
    expect(html).not.toContain("mode=test");
    expect(html).not.toContain("mode=live");
  });
});
