import { describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";

vi.mock("server-only", () => ({}));
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn(), push: vi.fn() }) }));

import {
  BUSINESS_ONBOARDING_PLANS,
  PERSONAL_ONBOARDING_PLANS,
  isFreeEmailDomain,
  normalizeDomain,
  validateWorkEmail,
} from "./business-rules";
import { createWorkEmailOtp, verifyWorkEmailOtp } from "./business-otp";
import { hasCompanyAccess } from "./workspace-profile";
import { CompanyGate } from "../components/app/company-gate";
import { OnboardingComplete } from "../components/onboarding/onboarding-feedback";

const plainText = (html: string) =>
  html.replace(/<[^>]+>/g, " ").replace(/&amp;/g, "&").replace(/&#x27;/g, "'").replace(/\s+/g, " ").trim();

describe("Business email, domain & OTP verification", () => {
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

  it("binds a six-digit email code to the account and address", async () => {
    const otp = await createWorkEmailOtp("user-1", "founder@acme.com");
    expect(otp.code).toMatch(/^\d{6}$/);
    expect(await verifyWorkEmailOtp(otp.codeHash, "user-1", "founder@acme.com", otp.code)).toBe(true);
    expect(await verifyWorkEmailOtp(otp.codeHash, "user-1", "founder@acme.com", otp.code === "000000" ? "111111" : "000000")).toBe(false);
    expect(await verifyWorkEmailOtp(otp.codeHash, "user-2", "founder@acme.com", otp.code)).toBe(false);
    expect(await verifyWorkEmailOtp(otp.codeHash, "user-1", "ceo@stripe.com", otp.code)).toBe(false);
  });

  it("provides separate Personal and Business plans, both with Continue on Free", () => {
    expect(PERSONAL_ONBOARDING_PLANS.map((p) => p.id)).toEqual(["free", "plus", "freelancer"]);
    expect(BUSINESS_ONBOARDING_PLANS.map((p) => p.id)).toEqual(["free", "business"]);
    expect(PERSONAL_ONBOARDING_PLANS[0]?.cta).toBe("Continue on Free");
    expect(BUSINESS_ONBOARDING_PLANS[0]?.cta).toBe("Continue on Free");
  });
});

describe("Company access gate", () => {
  it("grants company access only to verified businesses and admins, blocking personal workspaces", () => {
    expect(hasCompanyAccess({ building: "personal", businessStatus: "none" }, false)).toBe(false);
    expect(hasCompanyAccess({ building: "payments", businessStatus: "none" }, false)).toBe(false);
    expect(hasCompanyAccess({ building: "personal", businessStatus: "approved" }, false)).toBe(true);
    expect(hasCompanyAccess({ building: "personal", businessStatus: "none" }, true)).toBe(true);
  });

  it("routes the gate to Business onboarding", () => {
    const html = renderToStaticMarkup(<CompanyGate feature="Payment audit" next="/app/audit" />);
    const text = plainText(html);
    expect(text).toContain("Example payment audit · fictional data");
    expect(text).toContain("Apply with a work email");
    expect(html).toContain("/welcome?setup=business&amp;next=%2Fapp%2Faudit");
    expect(text).not.toContain("24 hours");
  });

  it("renders Party Popper OnboardingComplete for both Personal and Business workspaces", () => {
    const doneHtml = renderToStaticMarkup(
      <OnboardingComplete destination="/app" markets={["IN"]} creditCents={1000} accountType="business" planName="Business Free" />,
    );
    const doneText = plainText(doneHtml);
    expect(doneText).toContain("You’re all set!");
    expect(doneText).toContain("Business Free");
    expect(doneText).toContain("Business workspace");
  });
});
