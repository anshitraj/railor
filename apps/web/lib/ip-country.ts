import "server-only";
import { headers } from "next/headers";

const GEO_HEADERS = [
  "x-vercel-ip-country",
  "cf-ipcountry",
  "cloudfront-viewer-country",
  "x-country-code",
] as const;

const INVALID_GEO_CODES = new Set(["XX", "T1", "ZZ"]);

/** Extracts a valid ISO 3166-1 alpha-2 country code from edge/CDN geo headers. */
export function countryFromHeaders(headerStore: Pick<Headers, "get">): string | null {
  for (const name of GEO_HEADERS) {
    const raw = headerStore.get(name)?.trim().toUpperCase();
    if (raw && /^[A-Z]{2}$/.test(raw) && !INVALID_GEO_CODES.has(raw)) {
      return raw;
    }
  }
  return null;
}

/** Auto-detects the visitor's country from request IP geo headers (Vercel / Cloudflare / CDN). */
export async function detectRequestCountry(): Promise<string | null> {
  try {
    return countryFromHeaders(await headers());
  } catch {
    return null;
  }
}
