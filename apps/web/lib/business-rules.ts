/**
 * Client-safe validation rules, plan catalogs, and contact helpers for
 * Personal vs Business onboarding and company verification.
 */

import { API_TIERS, monthlyLimits } from "./plans";

export const TEAM_SIZES = [
  { value: "1-5", label: "1–5 people", hint: "Founders & early team" },
  { value: "6-20", label: "6–20 people", hint: "Growing startup" },
  { value: "21-50", label: "21–50 people", hint: "Scaling company" },
  { value: "51-200", label: "51–200 people", hint: "Mid-market" },
  { value: "200+", label: "200+ people", hint: "Enterprise" },
] as const;

export type TeamSize = (typeof TEAM_SIZES)[number]["value"];

/** Consumer, personal, and disposable email domains blocked for Business accounts. */
export const FREE_OR_DISPOSABLE_EMAIL_DOMAINS = new Set([
  "gmail.com",
  "googlemail.com",
  "yahoo.com",
  "yahoo.co.in",
  "yahoo.co.uk",
  "yahoo.fr",
  "yahoo.de",
  "ymail.com",
  "rocketmail.com",
  "outlook.com",
  "hotmail.com",
  "hotmail.co.uk",
  "live.com",
  "msn.com",
  "icloud.com",
  "me.com",
  "mac.com",
  "proton.me",
  "protonmail.com",
  "pm.me",
  "aol.com",
  "rediffmail.com",
  "yandex.com",
  "yandex.ru",
  "mail.com",
  "gmx.com",
  "gmx.net",
  "zoho.com",
  "zohomail.com",
  "tutanota.com",
  "tuta.io",
  "fastmail.com",
  "hey.com",
  // Common disposable / spam domains
  "mailinator.com",
  "guerrillamail.com",
  "sharklasers.com",
  "tempmail.com",
  "temp-mail.org",
  "yopmail.com",
  "10minutemail.com",
  "trashmail.com",
  "fakeinbox.com",
  "dispostable.com",
  "throwawaymail.com",
  "getnada.com",
  "maildrop.cc",
]);

const RESERVED_DOMAINS = new Set([
  "localhost",
  "example.com",
  "example.org",
  "example.net",
  "test.com",
  "invalid",
]);

const DOMAIN_REGEX = /^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,24}$/;
const EMAIL_REGEX = /^[^\s@<>"]+@([a-z0-9-]+(?:\.[a-z0-9-]+)+)$/i;

/** Strips protocol, www, paths, and whitespace from a user-entered company domain. */
export function normalizeDomain(raw: string): string | null {
  const cleaned = raw
    .trim()
    .toLowerCase()
    .replace(/^https?:\/\//, "")
    .replace(/^www\./, "")
    .split(/[/?#:\s]/, 1)[0] ?? "";

  if (!cleaned || cleaned.length > 253) return null;
  if (!DOMAIN_REGEX.test(cleaned)) return null;
  if (RESERVED_DOMAINS.has(cleaned) || /\.(local|internal|invalid|test|localhost|example)$/i.test(cleaned)) {
    return null;
  }
  return cleaned;
}

export function isFreeEmailDomain(domain: string): boolean {
  const normalized = domain.trim().toLowerCase();
  return FREE_OR_DISPOSABLE_EMAIL_DOMAINS.has(normalized);
}

export function extractEmailDomain(email: string): string | null {
  const match = email.trim().toLowerCase().match(EMAIL_REGEX);
  return match?.[1] ?? null;
}

export function validateWorkEmail(
  email: string,
  companyDomainInput?: string | null,
): { ok: true; email: string; emailDomain: string } | { ok: false; reason: string } {
  const trimmed = email.trim().toLowerCase();
  const emailDomain = extractEmailDomain(trimmed);
  if (!emailDomain || !normalizeDomain(emailDomain)) {
    return { ok: false, reason: "Enter a valid company email address (for example, alex@yourcompany.com)." };
  }
  if (isFreeEmailDomain(emailDomain)) {
    return {
      ok: false,
      reason: "Business accounts require a company email address. Personal providers like Gmail, Outlook, or Yahoo aren’t accepted.",
    };
  }
  if (companyDomainInput?.trim()) {
    const normalizedCompany = normalizeDomain(companyDomainInput);
    if (!normalizedCompany) {
      return { ok: false, reason: "Enter a valid company website domain (for example, yourcompany.com)." };
    }
    if (isFreeEmailDomain(normalizedCompany)) {
      return { ok: false, reason: "Enter your company’s own domain, not a public email provider." };
    }
    const matchesDomain =
      emailDomain === normalizedCompany ||
      emailDomain.endsWith(`.${normalizedCompany}`) ||
      normalizedCompany.endsWith(`.${emailDomain}`);
    if (!matchesDomain) {
      return {
        ok: false,
        reason: `Your work email (@${emailDomain}) must match your company domain (${normalizedCompany}).`,
      };
    }
  }
  return { ok: true, email: trimmed, emailDomain };
}

export interface OnboardingPlanOption {
  id: "free" | "plus" | "freelancer" | "pro" | "business";
  name: string;
  price: string;
  cadence: string;
  badge?: string;
  tagline: string;
  features: string[];
  cta: string;
}

export const PERSONAL_ONBOARDING_PLANS: OnboardingPlanOption[] = [
  {
    id: "free",
    name: "Personal Free",
    price: "$0",
    cadence: "forever",
    tagline: "Compare live exchange rates & fees on every transfer.",
    features: [
      "Unlimited live price comparisons",
      "12 saved currency pairs",
      "1 weekly rate alert",
      "Freelancer invoice route checker",
    ],
    cta: "Continue on Free",
  },
  {
    id: "plus",
    name: "Personal",
    price: "$2.99",
    cadence: "/ month",
    tagline: "Every personal benefit: daily rates, alerts on chat, your own quotes.",
    features: [
      "25 rate alerts: daily, weekly or smart",
      "50 saved pairs & 25 corridors",
      "10 monitors, exports & provider links",
      `Free API: ${monthlyLimits("free").api!.toLocaleString("en-US")} requests / month`,
    ],
    cta: "Choose Personal",
  },
  {
    id: "freelancer", name: "Freelancer", price: "$6.99", cadence: "/ month",
    tagline: "Track client payments and compare your payout options.",
    features: ["40 rate alerts", "100 saved transfers & 30 routes", "15 monitors, exports & provider links"],
    cta: "Choose Freelancer",
  },
];

export const BUSINESS_ONBOARDING_PLANS: OnboardingPlanOption[] = [
  {
    id: "free",
    name: "Business Free",
    price: "$0",
    cadence: "forever",
    tagline: "Start comparing business corridors once your company is approved.",
    features: [
      "Verified workspace with provider directory and FX monitor",
      "Live business & B2B fee comparison",
      "12 saved pairs & 3 corridors",
      `Free API: ${monthlyLimits("free").api!.toLocaleString("en-US")} requests / month`,
    ],
    cta: "Continue on Free",
  },
  {
    id: "business",
    name: "Business",
    price: "$49",
    cadence: "/ month",
    tagline: "Full company finance stack: audit, payroll and rules.",
    features: [
      "200 saved pairs & 50 corridors",
      "100 rate alerts & 25 monitors",
      "Payment audit, payroll pricing & rules",
      `API at ${API_TIERS.business.perMinute} / minute, ${monthlyLimits("business").api!.toLocaleString("en-US")} / month`,
    ],
    cta: "Select Business",
  },
];

export const DEFAULT_ADMIN_CONTACT_EMAIL = "anshitraj@railor.xyz";
