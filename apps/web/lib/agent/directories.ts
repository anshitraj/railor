/**
 * Public partner directories Sunday can search live: who is in stablecoin
 * payments, who issues cards, who offers banking as a service.
 *
 * Nothing here is stored. Each question searches the directories again and cites
 * the listing's own page. A listing is the company's own claim: neither the
 * directory nor Railor has checked it, so it is never marked as an official source.
 */
import type { SearchHit, WebResult } from "./web";

export type DirectoryNeed = "ramps" | "payouts" | "cards" | "banking" | "compliance" | "wallets" | "buyers";

export const DIRECTORY_NEEDS: DirectoryNeed[] = ["ramps", "payouts", "cards", "banking", "compliance", "wallets", "buyers"];

export interface PartnerDirectory {
  id: string;
  name: string;
  domains: string[];
  needs: DirectoryNeed[];
}

/** In the order they are searched: the broadest first. */
export const PARTNER_DIRECTORIES: PartnerDirectory[] = [
  { id: "circle", name: "Circle Alliance Directory", domains: ["partners.circle.com"], needs: ["ramps", "payouts", "cards", "banking", "compliance", "wallets", "buyers"] },
  { id: "visa", name: "Visa Partner directory", domains: ["partner.visa.com"], needs: ["cards"] },
  { id: "openbanking", name: "Open Banking Tracker", domains: ["openbankingtracker.com"], needs: ["banking", "compliance"] },
  { id: "mastercard", name: "Mastercard Engage directory", domains: ["engagepartners.mastercard.com"], needs: ["cards", "banking"] },
  { id: "cpn", name: "Circle Payments Network pages", domains: ["help.circle.com", "circle.com"], needs: ["payouts"] },
  { id: "fireblocks", name: "Fireblocks Network pages", domains: ["fireblocks.com"], needs: ["wallets", "ramps"] },
];

/** The directories to search for one need: Circle plus up to two that specialise in it. */
export function directoriesFor(need: DirectoryNeed | null): PartnerDirectory[] {
  const [broad, ...rest] = PARTNER_DIRECTORIES;
  return [broad!, ...rest.filter((directory) => need && directory.needs.includes(need)).slice(0, 2)];
}

const LISTING_PAGES = [
  /^partners\.circle\.com\//,
  /^partner\.visa\.com\/site\/partner/,
  /^engagepartners\.mastercard\.com\//,
  /^(www\.)?openbankingtracker\.com\//,
  /^anchors\.stellar\.org\//,
  /^(www\.)?fireblocks\.com\/platforms\/fireblocks-network\//,
];

/** A page written by the listed company, even though it sits on a well-known firm's website. */
export function isDirectoryListing(url: string): boolean {
  try {
    const parsed = new URL(url);
    const page = `${parsed.hostname}${parsed.pathname}`.toLowerCase();
    return LISTING_PAGES.some((pattern) => pattern.test(page));
  } catch {
    return false;
  }
}

const plain = (name: string) => name.toLowerCase().replace(/\b(inc|ltd|llc|limited|plc|pjsc)\b\.?/g, "").replace(/[^a-z0-9]/g, "");

/** The directory's message form for a company, when one of the pages read is that company's own listing. */
export function circleContactForm(company: string, urls: Array<string | null>): { page: string; form: string } | null {
  const wanted = plain(company);
  for (const url of urls) {
    const slug = url?.match(/^https:\/\/partners\.circle\.com\/partner\/([^/?#]+)\/?$/)?.[1];
    if (slug && wanted && plain(slug) === wanted) {
      const page = url!.replace(/\/$/, "");
      return { page, form: `${page}/contact` };
    }
  }
  return null;
}

export interface Listing {
  categories: string[];
  useCases: string[];
  /** True only when the listing says it does on/off-ramps; null when it says nothing. */
  ramps: boolean | null;
  regions: string[];
  countries: string[];
  about: string;
  updated: string | null;
}

const SECTIONS = ["Category", "Use Cases", "Circle Products Used", "Blockchains Supported", "On/Off-Ramps", "Platform", "Region", "Country", "Support"];

/** Reads the fields a Circle Alliance listing publishes. Listings often leave some of them out. */
export function parseCircleListing(text: string): Listing {
  const lines = text.split(/\r?\n/).map((line) => line.trim());
  const found = new Map<string, string[]>();
  let section: string | null = null;
  let afterFields = 0;
  lines.forEach((line, index) => {
    if (SECTIONS.includes(line)) {
      section = line;
      found.set(line, []);
      afterFields = index + 1;
    } else if (section && line.startsWith("- ")) {
      found.get(section)!.push(line.slice(2).trim());
      afterFields = index + 1;
    } else if (line) {
      section = null;
    }
  });
  const updated = text.match(/Last updated on ([A-Z][a-z]{2} \d{1,2}, \d{4})/)?.[1] ?? null;
  const body = lines.slice(afterFields);
  const tagline = body.findIndex((line) => line.startsWith("## "));
  const about = body
    .slice(Math.max(0, tagline))
    .filter((line) => line && !line.startsWith("Last updated on") && !/\| Circle Alliance Directory$/.test(line))
    .join(" ")
    .replace(/#+ /g, "")
    .trim();
  const ramps = found.get("On/Off-Ramps")?.[0]?.toLowerCase();
  return {
    categories: found.get("Category") ?? [],
    useCases: found.get("Use Cases") ?? [],
    ramps: ramps === "yes" ? true : ramps === "no" ? false : null,
    regions: found.get("Region") ?? [],
    countries: found.get("Country") ?? [],
    about,
    updated,
  };
}

export interface Market {
  label: string;
  /** Lower-case spellings of the country. Empty for a region. */
  names: string[];
  /** The Circle directory's name for the region, when the market is a region. */
  region: string | null;
}

const ALIASES: Record<string, string[]> = {
  AE: ["united arab emirates", "uae"],
  CD: ["democratic republic of the congo", "dr congo", "drc", "congo (drc)", "congo - kinshasa", "congo, democratic republic"],
  CI: ["côte d’ivoire", "côte d'ivoire", "cote d'ivoire", "ivory coast"],
  CZ: ["czechia", "czech republic"],
  GB: ["united kingdom", "uk", "great britain"],
  HK: ["hong kong"],
  KR: ["south korea", "korea"],
  TR: ["türkiye", "turkey", "turkiye"],
  US: ["united states", "usa", "united states of america"],
  VN: ["vietnam", "viet nam"],
};

/** Names that read better than the standard list's. */
const LABELS: Record<string, string> = { CD: "DR Congo", HK: "Hong Kong" };

const REGIONS: Array<[RegExp, string]> = [
  [/^(africa|mena|middle east( and africa)?|gcc|sub-saharan africa|west africa|east africa)$/, "Middle East and Africa"],
  [/^(latam|latin america|south america)$/, "LATAM"],
  [/^(europe|eu|eea|european union)$/, "Europe"],
  [/^(asia|apac|asia[- ]pacific|southeast asia|south asia)$/, "APAC"],
  [/^north america$/, "North America"],
];

let countryCodes: Map<string, string> | null = null;

function codeFor(name: string): string | null {
  const english = new Intl.DisplayNames(["en"], { type: "region", fallback: "none" });
  if (!countryCodes) {
    countryCodes = new Map();
    for (let a = 65; a <= 90; a += 1) {
      for (let b = 65; b <= 90; b += 1) {
        const code = String.fromCharCode(a, b);
        const known = english.of(code);
        // Keep the first code for a name: retired codes repeat some of them.
        if (known && !countryCodes.has(known.toLowerCase())) countryCodes.set(known.toLowerCase(), code);
      }
    }
    for (const [code, spellings] of Object.entries(ALIASES)) for (const spelling of spellings) countryCodes.set(spelling, code);
  }
  return countryCodes.get(name) ?? null;
}

/** "NG", "Nigeria", "UAE" or "LatAm" as something a listing can be matched against. */
export function market(input: string): Market | null {
  const value = input.trim().toLowerCase();
  if (!value) return null;
  const region = REGIONS.find(([pattern]) => pattern.test(value))?.[1];
  if (region) return { label: region, names: [], region };
  const english = new Intl.DisplayNames(["en"], { type: "region", fallback: "none" });
  const code = codeFor(value) ?? (/^[a-z]{2}$/.test(value) && english.of(value.toUpperCase()) ? value.toUpperCase() : null);
  const label = (code && (LABELS[code] ?? english.of(code))) || input.trim();
  const spellings = [label.toLowerCase(), ...(value.length > 2 ? [value] : []), ...((code && ALIASES[code]) || [])];
  return { label, names: [...new Set(spellings)], region: null };
}

/** True or false when the listing publishes a list to check against, null when it publishes none. */
export function listingNamesMarket(listing: Listing, wanted: Market): boolean | null {
  if (wanted.region) return listing.regions.length ? listing.regions.includes(wanted.region) : null;
  if (!listing.countries.length) return null;
  return listing.countries.some((country) => wanted.names.includes(country.toLowerCase()));
}

export interface DirectoryHit {
  directory: string;
  company: string;
  url: string;
  /** Whether the listing's own country or region list includes the market; null when it cannot be told. */
  names_market: boolean | null;
  categories?: string[];
  use_cases?: string[];
  on_off_ramps?: boolean | null;
  regions?: string[];
  countries_listed?: number;
  about: string;
  listing_updated: string | null;
  /** The directory's own message form for this company. */
  contact_form?: string;
  /** The page text the row was read from, kept as evidence. */
  page: string;
}

export type DirectorySearch = (query: string, domains: string[], numResults: number) => Promise<WebResult<SearchHit[]>>;

const SITE_NAME = /(directory|visa partner|mastercard|engage|open banking tracker|fireblocks)/i;

function companyName(title: string): string {
  const parts = title.split("|").map((part) => part.trim()).filter(Boolean);
  const own = parts.find((part) => !SITE_NAME.test(part)) ?? parts[0] ?? title;
  return own.replace(/\s+-\s+(Circle Alliance Directory|Member)$/i, "").trim();
}

function directoryHit(searched: PartnerDirectory, hit: SearchHit, wanted: Market | null): DirectoryHit | null {
  // A broad circle.com search also turns up directory listings; read those as listings.
  const circle = /^https?:\/\/partners\.circle\.com\//.test(hit.url);
  const directory = circle ? PARTNER_DIRECTORIES[0]! : searched;
  const base = { directory: directory.name, company: companyName(hit.title), url: hit.url, page: hit.text };
  const clipped = hit.text.endsWith("…");
  if (!circle) {
    const lower = hit.text.toLowerCase();
    const mentioned = wanted?.names.some((name) => name.length > 3 && lower.includes(name)) ?? false;
    return { ...base, names_market: mentioned ? true : null, about: hit.text.replace(/\s+/g, " ").slice(0, 600), listing_updated: hit.publishedAt?.slice(0, 10) ?? null };
  }
  // Only company pages; the directory's index and contact forms are not listings.
  if (!/\/partner\/[^/?#]+\/?$/.test(hit.url)) return null;
  const listing = parseCircleListing(hit.text);
  const named = wanted ? listingNamesMarket(listing, wanted) : null;
  return {
    ...base,
    // A list cut off part way cannot prove a country is missing.
    names_market: named === false && clipped ? null : named,
    categories: listing.categories,
    use_cases: listing.useCases,
    on_off_ramps: listing.ramps,
    regions: listing.regions,
    countries_listed: listing.countries.length,
    about: listing.about.slice(0, 500),
    listing_updated: listing.updated,
    contact_form: `${hit.url.replace(/\/$/, "")}/contact`,
  };
}

const MAX_LISTINGS = 14;

/** Searches the directories that suit a need, listings that name the market first. */
export async function searchDirectories(
  search: DirectorySearch,
  { query, need, country }: { query: string; need?: string; country?: string },
): Promise<{ market: string | null; searched: string[]; listings: DirectoryHit[]; failure: string | null }> {
  const wanted = country ? market(country) : null;
  const text = wanted && !query.toLowerCase().includes(wanted.label.toLowerCase()) ? `${query} ${wanted.label}` : query;
  const directories = directoriesFor(DIRECTORY_NEEDS.includes(need as DirectoryNeed) ? (need as DirectoryNeed) : null);
  const results = await Promise.all(directories.map(async (directory) => ({ directory, found: await search(text, directory.domains, directory.id === "circle" ? 10 : 4) })));
  const seen = new Set<string>();
  const listings = results.flatMap(({ directory, found }) =>
    (found.ok ? found.value : []).flatMap((hit) => {
      const row = directoryHit(directory, hit, wanted);
      if (!row || seen.has(row.url)) return [];
      seen.add(row.url);
      return [row];
    }),
  );
  const rank = (hit: DirectoryHit) => (hit.names_market === true ? 0 : hit.names_market === null ? 1 : 2);
  const failed = results.find(({ found }) => !found.ok)?.found;
  return {
    market: wanted?.label ?? null,
    searched: directories.map((directory) => directory.name),
    listings: listings.sort((a, b) => rank(a) - rank(b)).slice(0, MAX_LISTINGS),
    failure: failed && !failed.ok ? failed.reason : null,
  };
}
