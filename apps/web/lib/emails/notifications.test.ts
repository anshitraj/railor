import { describe, expect, it } from "vitest";
import { contactEmailMessage, sundayInvite, workEmail, workspaceInvite } from "./notifications";

const to = "alex@example.com";
const origin = "https://www.railor.xyz";

describe("transactional notifications", () => {
  const work = workEmail(to, "001234", 10);
  const invite = workspaceInvite(to, { actorEmail: "owner@example.com", organizationName: "Team <A>", role: "member" }, origin + "/invite/example", 7);
  const sunday = sundayInvite(to, "1234-ABCD", origin);
  const contact = contactEmailMessage({ inbox: "team@example.com", email: to, name: "A & B", topic: "Widget",
    message: "Hi\n<img src=x>", account: "user@example.com", organization: "Test <org>" });
  it.each([work, invite, sunday, contact])("includes a static inline logo and text fallback for $subject", mail => {
    expect(mail.html).toContain('name="viewport"');
    expect(mail.html).toContain('src="cid:' + mail.attachments![0]!.cid + '"');
    expect(mail.html).not.toMatch(/<img[^>]+src="https?:|image\/gif/);
    expect(mail.text.length).toBeGreaterThan(20);
  });
  it("retains the code, link, role and expiry where applicable", () => {
    expect(work.html).toContain(">001234<");
    expect(work.html).toContain("10 minutes");
    expect(invite.html).toContain("Team &lt;A&gt;");
    expect(invite.html).toContain('href="' + origin + '/invite/example"');
    expect(invite.html).toContain("Member");
    expect(sunday.html).toContain('href="' + origin + '/sunday/invite#code=1234-ABCD"');
    expect(sunday.text).toContain("7 days");
  });
  it("escapes form content and distinguishes the account from the reply address", () => {
    expect(contact.replyTo).toBe(to);
    expect(contact.html).toContain("Hi<br>&lt;img src=x&gt;");
    expect(contact.html).toContain("user@example.com (Test &lt;org&gt;)");
    expect(contact.html).toContain("A &amp; B");
  });
});
