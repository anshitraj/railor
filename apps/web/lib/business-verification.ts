import "server-only";
import { promises as dns } from "node:dns";
import { isPrivateAddress } from "@railor/core";
import { exaSearch, firecrawlSearch } from "./agent/web";
import { contactEmail } from "./security";
import {
  DEFAULT_ADMIN_CONTACT_EMAIL,
  isFreeEmailDomain,
  normalizeDomain,
  validateWorkEmail,
} from "./business-rules";

export interface DomainCheckResult {
  ok: boolean;
  domain: string | null;
  hasMx: boolean;
  resolvedBy?: "MX" | "A" | "AAAA" | "NS";
  reason?: string;
}

function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error("DNS_TIMEOUT")), ms);
    promise
      .then((val) => {
        clearTimeout(timer);
        resolve(val);
      })
      .catch((err) => {
        clearTimeout(timer);
        reject(err);
      });
  });
}

/**
 * Verifies that a company domain is syntactically valid, not a free/disposable
 * consumer email provider, and actually resolves live DNS records (MX preferred,
 * falling back to A / AAAA / NS) to block fake & spam business submissions.
 */
export async function verifyDomainExists(rawDomain: string, timeoutMs = 4_500): Promise<DomainCheckResult> {
  const domain = normalizeDomain(rawDomain);
  if (!domain) {
    return {
      ok: false,
      domain: null,
      hasMx: false,
      reason: "Enter a valid company domain like acme.com (no spaces or personal domains).",
    };
  }

  if (isFreeEmailDomain(domain)) {
    return {
      ok: false,
      domain,
      hasMx: false,
      reason: "Public or disposable email domains can’t be used as a company domain.",
    };
  }

  // Used only by the basic existence check, never by Business activation.
  if (process.env.NODE_ENV === "test" && process.env.RAILOR_SKIP_LIVE_DNS === "true") {
    return { ok: true, domain, hasMx: true, resolvedBy: "MX" };
  }

  try {
    const mx = await withTimeout(dns.resolveMx(domain), timeoutMs);
    if (Array.isArray(mx) && mx.some((rec) => rec.exchange && rec.exchange !== ".")) {
      return { ok: true, domain, hasMx: true, resolvedBy: "MX" };
    }
  } catch {
    /* fall through to A / AAAA / NS checks */
  }

  for (const [label, lookup] of [
    ["A", () => dns.resolve4(domain)],
    ["AAAA", () => dns.resolve6(domain)],
    ["NS", () => dns.resolveNs(domain)],
  ] as const) {
    try {
      const records = await withTimeout(lookup(), Math.min(timeoutMs, 3_000));
      if (Array.isArray(records) && records.length > 0) {
        return { ok: true, domain, hasMx: false, resolvedBy: label };
      }
    } catch {
      /* try next record type */
    }
  }

  return {
    ok: false,
    domain,
    hasMx: false,
    reason: `We couldn’t verify ${domain} in DNS. Check the spelling and make sure the domain is active.`,
  };
}

/** Validates both work email and live company domain existence together. */
export async function verifyBusinessIdentity(workEmail: string, companyDomain: string) {
  const emailCheck = validateWorkEmail(workEmail, companyDomain);
  if (!emailCheck.ok) {
    return { ok: false as const, reason: emailCheck.reason, field: "workEmail" as const };
  }
  const domainCheck = await verifyDomainExists(companyDomain);
  if (!domainCheck.ok || !domainCheck.domain) {
    return { ok: false as const, reason: domainCheck.reason ?? "Domain could not be verified.", field: "companyDomain" as const };
  }
  if (emailCheck.emailDomain !== domainCheck.domain) {
    const emailDomainDns = await verifyDomainExists(emailCheck.emailDomain);
    if (!emailDomainDns.ok) {
      return { ok: false as const, reason: `We couldn’t verify your work email domain (${emailCheck.emailDomain}).`, field: "workEmail" as const };
    }
  }
  return {
    ok: true as const,
    email: emailCheck.email,
    domain: domainCheck.domain,
    hasMx: domainCheck.hasMx,
  };
}

/** Admin contact email shown on pending-review screens ("if we don't reply within 24 hours"). */
export function businessReviewContactEmail(): string {
  return contactEmail() ?? DEFAULT_ADMIN_CONTACT_EMAIL;
}

async function publicHost(host: string) {
  try {
    const addresses = await withTimeout(dns.lookup(host, { all: true }), 3_000);
    return addresses.length > 0 && addresses.every(({ address }) => !isPrivateAddress(address));
  } catch {
    return false;
  }
}

/** Check public presence after the OTP. Only the domain is sent to search providers.
 * A listing corroborates an email domain. It does not establish company ownership. */
export async function checkPublicWebsite(domain: string) {
  const candidates = domain.startsWith("www.") ? [domain] : [domain, "www." + domain];
  const resolved = await Promise.all(candidates.map(publicHost));
  const hosts = new Set(candidates.filter((_, i) => resolved[i]));
  if (hosts.size === 0) return "unresolved";

  const onSite = (hit: { url: string }) => {
    try {
      const url = new URL(hit.url);
      return (url.protocol === "https:" || url.protocol === "http:") &&
        !url.username && !url.password && hosts.has(url.hostname);
    } catch {
      return false;
    }
  };
  const results = await exaSearch(domain, {
    includeDomains: [domain], numResults: 5, livecrawl: "never", maxTextChars: 1_200,
    signal: AbortSignal.timeout(4_000),
  });
  if (results.ok && results.value.some(onSite)) return "listed";
  const fallback = await firecrawlSearch(domain, [domain], "any", 5, 3_000);
  if (fallback.some(onSite)) return "listed";
  return results.ok ? "unlisted" : "unavailable";
}
