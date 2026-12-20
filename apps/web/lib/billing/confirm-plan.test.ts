import { beforeEach, describe, expect, it, vi } from "vitest";
import type { CheckoutEffect, RailorDb } from "@railor/database";

const mocks = vi.hoisted(() => ({ settle: vi.fn(), send: vi.fn(), configured: vi.fn() }));
vi.mock("server-only", () => ({}));
vi.mock("@railor/database", () => ({
  settleBillingCheckout: mocks.settle, users: { email: "email", id: "user" }, organizations: { name: "workspace", id: "org" },
}));
vi.mock("../security", () => ({ appOrigin: () => "https://example.com" }));
vi.mock("../mail", () => ({ smtpConfigured: mocks.configured, sendMail: mocks.send }));
const { settleAndNotify } = await import("./confirm-plan");
const now = new Date("2026-12-20T10:00:00Z");
const end = new Date("2027-01-20T10:00:00Z");
const checkout = { userId: "customer", organizationId: "workspace", purpose: "plan", amountCents: 9900, currency: "INR", chargeCents: null };
const result = { settled: true, plan: { applied: true, plan: "plus", validUntil: new Date("2027-01-22") }, checkout };
const subscription = { providerSubscriptionId: "sub", providerCustomerId: "customer", plan: "plus" as const,
  status: "active", currentPeriodEnd: end, cancelAtPeriodEnd: false, testMode: false };
const db = {
  select() { return this; }, from() { return this; }, innerJoin() { return this; }, where() { return this; },
  limit: vi.fn(async () => [{ email: "test@example.com", workspace: "Test & Co" }]),
};
const notify = (effect: CheckoutEffect = { kind: "subscription", subscription }) =>
  settleAndNotify(db as unknown as RailorDb, { checkoutId: "checkout", providerPaymentId: "payment", effect, now });

describe("plan activation notification", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.settle.mockResolvedValue(result);
    mocks.configured.mockReturnValue(true);
    mocks.send.mockResolvedValue({ sent: true });
  });

  it("uses the verified checkout, credits and provider billing date, once", async () => {
    mocks.settle.mockResolvedValueOnce(result).mockResolvedValueOnce({ settled: false });
    await notify();
    await notify();
    expect(mocks.send).toHaveBeenCalledTimes(1);
    const message = mocks.send.mock.calls[0]![0];
    expect(message.to).toBe("test@example.com");
    for (const copy of ["Personal", "₹99.00", "90 credits", "20 January 2027", "https://example.com/app/wallet", "Test &amp; Co", "cid:railor-logo@"]) {
      expect(message.html).toContain(copy);
    }
    expect(message.text).not.toContain("22 January");
  });

  it("skips test mode, top-ups, missing users and unapplied periods", async () => {
    for (const data of [{ ...result, plan: null }, { ...result, plan: { applied: false } },
      { ...result, checkout: { ...checkout, testMode: true } }, { ...result, checkout: { ...checkout, userId: null } }]) {
      mocks.settle.mockResolvedValueOnce(data);
      await notify();
    }
    await notify({ kind: "top_up", label: "Wallet" });
    expect(db.limit).not.toHaveBeenCalled();
    expect(mocks.send).not.toHaveBeenCalled();
  });

  it("distinguishes a trial from a paid plan", async () => {
    mocks.settle.mockResolvedValueOnce({ ...result, checkout: { ...checkout, trial: true } });
    await notify({ kind: "subscription", subscription: { ...subscription, trialEndsAt: new Date("2026-12-21T10:00:00Z") } });
    const text = mocks.send.mock.calls[0]![0].text;
    expect(text).toContain("21 December 2026");
    expect(text).toContain("After trial");
    expect(text).not.toContain("Plan credits");
  });

  it("uses the discounted USDC amount and no renewal for a prepaid month", async () => {
    mocks.settle.mockResolvedValueOnce({ ...result, checkout: { ...checkout, amountCents: 299, currency: "USD", chargeCents: 199 } });
    await notify({ kind: "plan_month" });
    const text = mocks.send.mock.calls[0]![0].text;
    expect(text).toContain("1.99 USDC");
    expect(text).toContain("won’t renew");
    expect(text).not.toContain("Next billing date");
  });

  it("does not undo a purchase when delivery fails", async () => {
    mocks.send.mockRejectedValueOnce(new Error("offline"));
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    try {
      await expect(notify()).resolves.toBeUndefined();
      expect(warn).toHaveBeenCalledOnce();
    } finally { warn.mockRestore(); }
  });
});
