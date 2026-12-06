import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import {
  BUSINESS_ONBOARDING_PLANS,
  PERSONAL_ONBOARDING_PLANS,
  isFreeEmailDomain,
  normalizeDomain,
  validateWorkEmail,
} from "./business-rules";
import { hasCompanyAccess } from "./workspace-profile";
import { CompanyGate } from "../components/app/company-gate";
import { BusinessPendingReview, OnboardingComplete } from "../components/onboarding/onboarding-feedback";

const plainText = (html: string) =>
  html.replace(/<[^>]+>/g, " ").replace(/&amp;/g, "&").replace(/&#x27;/g, "'").replace(/\s+/g, " ").trim();

describe("Business email & domain validation rules", () => {
  it("normalizes company website domains and blocks reserved or malformed hosts", () => {
    expect(normalizeDomain("https://www.Acme.com/pricing?ref=1")).toBe("acme.com");
    expect(normalizeDomain("  railor.dev ")).toBe("railor.dev");
    expect(normalizeDomain("localhost")).toBeNull();
    expect(normalizeDomain("test.invalid")).toBeNull();
    expect(normalizeDomain("not a domain")).toBeNull();
  });

  it("blocks consumer and disposable email providers for Business accounts", () => {
    for (const domain of ["gmail.com", "outlook.com", "yahoo.com", "icloud.com", "proton.me", "mailinator.com"]) {
      expect(isFreeEmailDomain(domain)).toBe(true);
      expect(validateWorkEmail(`founder@${domain}`).ok).toBe(false);
    }

    expect(validateWorkEmail("ops@acme.com", "acme.com")).toEqual({
      ok: true,
      email: "ops@acme.com",
      emailDomain: "acme.com",
    });
    expect(validateWorkEmail("ops@in.acme.com", "acme.com")).toEqual({
      ok: true,
      email: "ops@in.acme.com",
      emailDomain: "in.acme.com",
    });
    expect(validateWorkEmail("ops@other.io", "acme.com").ok).toBe(false);
  });

  it("provides separate Personal and Business plans, both with Continue on Free", () => {
    expect(PERSONAL_ONBOARDING_PLANS.map((p) => p.id)).toEqual(["free", "plus", "pro"]);
    expect(BUSINESS_ONBOARDING_PLANS.map((p) => p.id)).toEqual(["free", "pro", "business"]);
    expect(PERSONAL_ONBOARDING_PLANS[0]?.cta).toBe("Continue on Free");
    expect(BUSINESS_ONBOARDING_PLANS[0]?.cta).toBe("Continue on Free");
  });
});

describe("Company access approval gate", () => {
  it("grants company access only to approved businesses and admins, blocking pending/personal users", () => {
    expect(hasCompanyAccess({ building: "personal", businessStatus: "none" }, false)).toBe(false);
    expect(hasCompanyAccess({ building: "payments", businessStatus: "pending" }, false)).toBe(false);
    expect(hasCompanyAccess({ building: "payments", businessStatus: "rejected" }, false)).toBe(false);
    expect(hasCompanyAccess({ building: "personal", businessStatus: "approved" }, false)).toBe(true);
    expect(hasCompanyAccess({ building: "personal", businessStatus: "pending" }, true)).toBe(true);
  });

  it("renders the translucent CompanyGate with companies-only message and apply CTA", () => {
    const html = renderToStaticMarkup(<CompanyGate feature="Payment audit" contactEmail="anshitraj0@gmail.com" />);
    const text = plainText(html);
    expect(text).toContain("Sorry, you can’t view payment audit");
    expect(text).toContain("approved Business accounts");
    expect(text).toContain("Apply for a Business account");
  });

  it("renders the 24-hour BusinessPendingReview confirmation and party popper OnboardingComplete", () => {
    const pendingHtml = renderToStaticMarkup(
      <BusinessPendingReview
        companyName="Acme Inc"
        companyDomain="acme.com"
        workEmail="ceo@acme.com"
        contactEmail="anshitraj0@gmail.com"
      />,
    );
    const pendingText = plainText(pendingHtml);
    expect(pendingText).toContain("24 hours");
    expect(pendingText).toContain("acme.com");
    expect(pendingText).toContain("anshitraj0@gmail.com");

    const doneHtml = renderToStaticMarkup(
      <OnboardingComplete destination="/app" markets={["IN"]} creditCents={1000} accountType="personal" planName="Personal Free" />,
    );
    const doneText = plainText(doneHtml);
    expect(doneText).toContain("You’re all set!");
    expect(doneText).toContain("Personal Free");
  });
});
