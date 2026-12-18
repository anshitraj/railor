import { describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { WalletBilling } from "./wallet-billing";

vi.mock("next/link", () => ({ default: ({ href, children }: {href: string; children: React.ReactNode}) => <a href={href}>{children}</a> }));

const until = new Date("2027-02-03T00:00:00Z");
const subscription = { plan: "business", status: "active", cancelAtPeriodEnd: false, currentPeriodEnd: until, testMode: false } as const;

describe("Wallet plan and billing", () => {
  it("shows the current plan separately from prepaid credit", () => {
    const html = renderToStaticMarkup(<WalletBilling plan="free" subscription={null} validUntil={null} canManage />);
    expect(html).toContain("Free");
    expect(html).toContain("No subscription charge");
    expect(html).toContain("Compare plans");
    expect(html).toContain('href="/app/upgrade"');
  });

  it("shows renewal, cancellation and payment issues separately", () => {
    const render = (status: string, cancelAtPeriodEnd = false) => renderToStaticMarkup(
      <WalletBilling plan="business" subscription={{...subscription, status, cancelAtPeriodEnd}} validUntil={until} canManage />);
    expect(render("active")).toContain("Renews 3 Feb 2027");
    expect(render("active", true)).toContain("Renewal off · Ends 3 Feb 2027");
    expect(render("past_due")).toContain("Payment needs attention");
    expect(render("paused")).toContain("Subscription paused");
  });

  it("shows access end dates without implying automatic renewal or edit rights", () => {
    const html = renderToStaticMarkup(<WalletBilling plan="plus" subscription={null} validUntil={until} canManage={false} />);
    expect(html).toContain("Personal");
    expect(html).toContain("Access until 3 Feb 2027");
    expect(html).toContain("View plans");
    expect(html).not.toContain("Manage plan");
    expect(html).not.toContain("Renews");
  });
});
