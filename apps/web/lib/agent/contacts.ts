import { registrableDomain } from "@railor/core";
import type { DirectoryIndexItem } from "../provider-directory-types";
import { PARTNERS } from "./partners";

/**
 * Sunday's contact and directory lookups.
 *
 * A contact is a channel a company publishes for business: a shared address or
 * a page on its own website. A named person's address is never shown, and no
 * address is ever guessed.
 */

// Words a shared mailbox is made of. "jane.sales" is a person and does not pass: every part must be one.
const ROLE_WORD = /^(contact|contactus|contacto|support|sales|partners?|partnerships?|business|bizdev|bd|hello|hi|info|enquiries|enquiry|inquiries|inquiry|help|helpdesk|api|dev|devs|developers?|tech|integrations?|merchants?|customers?|care|customercare|service|services|team|office|admin|onboarding|compliance|legal|privacy|dpo|security|billing|accounts?|finance|press|media|investors?|licen[cs](e|ing)|new|apply|applications?|applicants?|newapplicants?|authori[sz]ations?|registrations?|supervision|fintech|innovation|sandbox|ask|enquire|payments?|psp|[a-z]{2})$/i;
const EMAIL = /[a-z0-9][a-z0-9._%+-]*@[a-z0-9-]+(\.[a-z0-9-]+)+/gi;

export function isRoleEmail(address: string): boolean {
  const parts = (address.split("@")[0] ?? "").split(/[._+-]/);
  // A two-letter part is a country code ("sales.ke"), never enough on its own.
  return parts.every((part) => ROLE_WORD.test(part)) && parts.some((part) => part.length > 2 || /^(bd|hi)$/i.test(part));
}

/** Shared business addresses on the company's own domain found in a page's text. */
export function businessEmails(text: string, website: string): string[] {
  const domain = registrableDomain(website);
  const found = (text.match(EMAIL) ?? []).map((address) => address.toLowerCase());
  return [...new Set(found)].filter((address) => isRoleEmail(address) && registrableDomain(address.split("@")[1]!) === domain);
}

/**
 * Removes every address from an answer that is a person's, or that no source
 * showed. `seen` is the text of all the evidence gathered.
 */
export function scrubEmails<T>(value: T, seen: string): T {
  const haystack = seen.toLowerCase();
  const walk = (node: unknown): unknown => {
    if (typeof node === "string") {
      return node.replace(EMAIL, (address) => (isRoleEmail(address) && haystack.includes(address.toLowerCase()) ? address : "[address not shown]"));
    }
    if (Array.isArray(node)) return node.map(walk);
    if (node && typeof node === "object") return Object.fromEntries(Object.entries(node).map(([key, entry]) => [key, walk(entry)]));
    return node;
  };
  return walk(value) as T;
}

/** The pages of a company's site where business channels are usually published. */
export function contactPages(website: string): string[] {
  let origin: string;
  try {
    const parsed = new URL(website);
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") return [];
    origin = parsed.origin;
  } catch {
    return [];
  }
  return ["/contact", "/contact-us", "/contact-sales", "/partners", "/"].map((path) => `${origin}${path}`);
}

export function isMissingPage(title: string, text: string): boolean {
  return /\b(404|page not found|page (could|can)( ?no|')t be found)\b/i.test(`${title}\n${text.slice(0, 200)}`);
}

const plain = (name: string) => name.toLowerCase().replace(/[^a-z0-9]+/g, "");

function names(item: DirectoryIndexItem) {
  return [item.name, item.slug, ...item.aliases].map(plain);
}

/** The site named by a contact line: a link's origin, or an address's domain. */
function siteOf(contact: string): string | null {
  const link = /https?:\/\/[^\s)]+/.exec(contact)?.[0];
  if (link) {
    try {
      return new URL(link).origin;
    } catch {
      return null;
    }
  }
  const domain = /@([a-z0-9-]+(?:\.[a-z0-9-]+)+)/i.exec(contact)?.[1];
  return domain ? `https://${domain}` : null;
}

export interface KnownCompany {
  name: string;
  website: string | null;
  websiteSource: "railor_checked_list" | "railor_directory" | null;
  /** The contact Railor already checked by hand, when there is one. */
  checkedContact: string | null;
}

/** What Railor already holds about a named company, before reading any website. */
export function knownCompany(company: string, directory: DirectoryIndexItem[]): KnownCompany {
  const wanted = plain(company);
  if (wanted.length < 2) return { name: company, website: null, websiteSource: null, checkedContact: null };
  const checked = PARTNERS.find((partner) => {
    const own = plain(partner.name);
    return own === wanted || own.startsWith(wanted);
  });
  const listed = directory.find((item) => names(item).includes(wanted)) ?? directory.find((item) => names(item).some((name) => name.startsWith(wanted) && wanted.length >= 4));
  // The company's main site, not the docs page a record was read from.
  const checkedSite = checked ? siteOf(checked.contact) ?? siteOf(checked.sources[0] ?? "") : null;
  return {
    name: checked?.name ?? listed?.name ?? company,
    website: checkedSite ?? listed?.websiteUrl ?? null,
    websiteSource: checkedSite ? "railor_checked_list" : listed?.websiteUrl ? "railor_directory" : null,
    checkedContact: checked?.contact ?? null,
  };
}

export interface DirectorySearch {
  name?: string;
  country?: string;
  currency?: string;
  service?: string;
}

/** Providers in Railor's directory matching a name, market, currency or ramp service. */
export function searchDirectory(directory: DirectoryIndexItem[], { name, country, currency, service }: DirectorySearch, limit = 10) {
  const wanted = plain(name ?? "");
  const market = country?.trim().toUpperCase() ?? "";
  const code = currency?.trim().toUpperCase() ?? "";
  const ramp = service === "onramp" ? "On-ramp" : service === "offramp" ? "Off-ramp" : "";
  if (!wanted && !market && !code && !ramp) return { total: 0, items: [] as DirectoryIndexItem[] };
  const matches = directory.filter(
    (item) =>
      (!wanted || names(item).some((own) => own.includes(wanted))) &&
      (!market || item.countries.includes(market)) &&
      (!code || item.currencies.includes(code)) &&
      (!ramp || item.rampSupport.some((entry) => entry.startsWith(ramp))),
  );
  // Order says how much Railor holds about a company, never who is better. Nobody pays to move up.
  matches.sort((a, b) => Number(b.hasApi) - Number(a.hasApi) || b.richnessScore - a.richnessScore || a.name.localeCompare(b.name));
  return { total: matches.length, items: matches.slice(0, limit) };
}
