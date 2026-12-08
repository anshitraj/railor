import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import type { DirectoryIndexItem } from "../provider-directory-types";
import { businessEmails, contactPages, isMissingPage, isRoleEmail, knownCompany, scrubEmails, searchDirectory } from "./contacts";
import { isContactQuestion, isPartnerQuestion } from "./partners";

const item = (name: string, extra: Partial<DirectoryIndexItem> = {}) =>
  ({ name, slug: name.toLowerCase(), aliases: [], countries: [], currencies: [], rampSupport: [], hasApi: false, richnessScore: 1, websiteUrl: `https://${name.toLowerCase()}.com`, ...extra }) as DirectoryIndexItem;

describe("contact questions", () => {
  it.each(["get me contact", "Get me their contacts", "pawaPay contact", "how can we reach Nomba?", "I need the sales email for Onafriq"])("%s", (question) => {
    expect(isContactQuestion(question)).toBe(true);
    expect(isPartnerQuestion(question)).toBe(true);
  });
  it.each(["Do customers complain they cannot contact Wise support?", "Who is cheapest for contactless card payments?", "Where does Wise beat us on USD to INR?"])("not: %s", (question) => {
    expect(isContactQuestion(question)).toBe(false);
  });
});

describe("business channels", () => {
  it("tells a shared mailbox from a person", () => {
    for (const shared of ["sales@a.com", "developer.support@a.com", "sales-ke@a.com", "security@a.com", "legal@a.com"]) expect(isRoleEmail(shared)).toBe(true);
    for (const person of ["jane@a.com", "jane.doe@a.com", "jane.sales@a.com", "jd@a.com"]) expect(isRoleEmail(person)).toBe(false);
  });
  it("keeps shared addresses on the company's own domain only", () => {
    const page = "Write to Sales@acme.com or partners@acme.com. Our CEO: jane.doe@acme.com. Ad: sales@other.com";
    expect(businessEmails(page, "https://www.acme.com/about")).toEqual(["sales@acme.com", "partners@acme.com"]);
  });
  it("hides an address that is a person's or that no source showed", () => {
    const answer = scrubEmails({ headline: "Write to sales@acme.com", options: [{ note: "jane@acme.com or support@acme.com" }] }, "sales@acme.com jane@acme.com");
    expect(answer).toEqual({ headline: "Write to sales@acme.com", options: [{ note: "[address not shown] or [address not shown]" }] });
  });
  it("reads only web pages", () => {
    expect(contactPages("https://acme.com/x")).toContain("https://acme.com/contact");
    expect(contactPages("file:///etc/passwd")).toEqual([]);
    expect(contactPages("")).toEqual([]);
    expect(isMissingPage("404 | Acme", "")).toBe(true);
    expect(isMissingPage("Contact us", "Reach our team")).toBe(false);
  });
});

describe("what Railor already holds", () => {
  it("prefers the hand-checked contact, then the directory website", () => {
    expect(knownCompany("pawaPay", [])).toMatchObject({ website: "https://www.pawapay.io", checkedContact: "https://www.pawapay.io/contact-sales" });
    expect(knownCompany("Monerails", []).website).toBe("https://monerails.com");
    expect(knownCompany("Wise", [item("Wise")])).toMatchObject({ website: "https://wise.com", websiteSource: "railor_directory", checkedContact: null });
    expect(knownCompany("Nobody Known", [item("Wise")]).website).toBeNull();
  });
  it("searches the directory by market and ramp, and returns nothing without a filter", () => {
    const list = [item("Alpha", { countries: ["IL"], rampSupport: ["On-ramp (Fiat → Crypto)"] }), item("Beta", { countries: ["IL"] })];
    expect(searchDirectory(list, { country: "il", service: "onramp" }).items.map((entry) => entry.name)).toEqual(["Alpha"]);
    expect(searchDirectory(list, { country: "IL" }).total).toBe(2);
    expect(searchDirectory(list, {}).total).toBe(0);
  });
});
