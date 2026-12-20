import { describe, expect, it } from "vitest";
import { createSubscribedEmail } from "./rate-subscribed";

const base = {
  to: "person@example.com", from: "USD", toCurrency: "INR", amount: 1000, frequency: "weekly" as const,
  best: { amount: 93_586.93, providerName: "Ria", providerSlug: "ria", product: null }, reference: 94.01,
  plan: "free" as const, compareUrl: "https://www.railor.xyz/app/prices?from=USD", manageUrl: "https://www.railor.xyz/app/saved",
  unsubscribeUrl: "https://www.railor.xyz/api/alerts/unsubscribe?token=t",
};

describe("rate alert confirmation", () => {
  it("summarizes weekly settings and the best complete quote with a local brand mark", async () => {
    const mail = await createSubscribedEmail(base);
    expect(mail.subject).toBe("USD → INR · Your rate alert is active");
    for (const value of ["USD → INR", "once a week", "Ria", "INR 93,586.93", "1 USD = 94.01 INR", "Manage alert", base.manageUrl]) {
      expect(mail.html).toContain(value);
    }
    expect(mail.attachments?.map(a => a.cid)).toEqual(["railor-logo@mail.railor.xyz", "provider-0@mail.railor.xyz"]);
    expect(mail.headers?.["List-Unsubscribe"]).toBe("<" + base.unsubscribeUrl + ">");
    expect(mail.html).not.toMatch(/src="https?:|WHAT HAPPENS NEXT|See plans|rate-chart/);
  });

  it("keeps an empty target-only alert free of scheduled or invented prices", async () => {
    const mail = await createSubscribedEmail({ ...base, frequency: null, targetRate: 95, best: null, reference: null });
    expect(mail.text).toContain("1 USD = 95 INR");
    expect(mail.text).toContain("no complete quote");
    expect(mail.html).not.toMatch(/week|daily|mid-market|cid:provider/i);
  });

  it("describes both triggers and escapes the provider", async () => {
    const mail = await createSubscribedEmail({ ...base, frequency: "smart", targetRate: 93,
      best: { amount: 1, providerSlug: "unknown", providerName: "<script>x</script>" } });
    expect(mail.html).toContain("1 USD = 93 INR");
    expect(mail.html).toContain("0.5%");
    expect(mail.html).not.toContain("<script>");
    expect(mail.html).toContain("&lt;script&gt;");
  });
});
