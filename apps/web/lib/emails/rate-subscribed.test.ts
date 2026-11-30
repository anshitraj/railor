import { describe, expect, it } from "vitest";
import { createSubscribedEmail } from "./rate-subscribed";

const base = {
  to: "person@example.com", from: "USD", toCurrency: "INR", amount: 1000, frequency: "weekly" as const,
  best: { amount: 93_586.93, providerName: "Ria", product: null }, reference: 94.01, chart: { png: Buffer.from("png"), caption: "30-day USD to INR rate" },
  plan: "free" as const, now: new Date("2026-11-30T10:00:00Z"),
  compareUrl: "https://www.railor.xyz/app/prices?from=USD", manageUrl: "https://www.railor.xyz/app/saved", unsubscribeUrl: "https://www.railor.xyz/api/alerts/unsubscribe?token=t",
};

describe("subscription confirmation email", () => {
  it("states exactly what was set up, with today's price, a chart and inline pictures", () => {
    const mail = createSubscribedEmail(base);
    expect(mail.subject).toBe("You’re subscribed: weekly USD → INR rate updates");
    expect(mail.html).toContain("You’re subscribed");
    for (const text of ["USD → INR", "Weekly updates", "person@example.com", "30 November 2026", "Active", "Ria", "Your first weekly update arrives around Monday 7 December"]) {
      expect(mail.html + mail.text).toContain(text);
    }
    expect(mail.html).toContain("cid:rate-chart@mail.railor.xyz");
    expect(mail.attachments?.map((a) => a.cid)).toEqual(expect.arrayContaining([
      "railor-logo@mail.railor.xyz", "icon-bell@mail.railor.xyz", "icon-compare@mail.railor.xyz", "icon-lock@mail.railor.xyz", "rate-chart@mail.railor.xyz",
    ]));
    expect(mail.headers).toMatchObject({ "List-Unsubscribe": "<https://www.railor.xyz/api/alerts/unsubscribe?token=t>" });
    expect(mail.html).not.toMatch(/src="https?:/);
  });

  it("explains a rate-target-only alert and an empty price check honestly", () => {
    const mail = createSubscribedEmail({ ...base, frequency: null, targetRate: 95, best: null, chart: null, reference: null });
    expect(mail.subject).toBe("You’re subscribed: USD → INR rate alert");
    expect(mail.text).toContain("1 USD = 95 INR");
    expect(mail.text).toContain("only when your rate target is reached");
    expect(mail.text).toContain("No provider has a complete price");
    expect(mail.html).not.toContain("cid:rate-chart@mail.railor.xyz");
  });

  it("escapes anything that came from outside", () => {
    const mail = createSubscribedEmail({ ...base, to: "a<b>@example.com", best: { amount: 1, providerName: "<script>x</script>", product: null } });
    expect(mail.html).not.toContain("<script>");
    expect(mail.html).toContain("a&lt;b&gt;@example.com");
  });
});
