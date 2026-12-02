const GEO_HEADERS = [
  "x-railor-ip-country",
  "x-vercel-ip-country",
  "cf-ipcountry",
  "cloudfront-viewer-country",
  "x-country-code",
] as const;

const INVALID_GEO_CODES = new Set(["XX", "T1", "ZZ"]);

/** Extracts a valid ISO 3166-1 alpha-2 country code from Vercel / CDN IP geo headers. */
export function countryFromHeaders(headerStore: Pick<Headers, "get">): string | null {
  for (const name of GEO_HEADERS) {
    const raw = headerStore.get(name)?.trim().toUpperCase();
    if (raw && /^[A-Z]{2}$/.test(raw) && !INVALID_GEO_CODES.has(raw)) {
      return raw;
    }
  }
  return null;
}

/** Reads only trusted upstream CDN/Vercel geo headers (ignoring internal forwarded headers). */
export function edgeGeoCountry(headerStore: Pick<Headers, "get">): string | null {
  for (const name of GEO_HEADERS.slice(1)) {
    const raw = headerStore.get(name)?.trim().toUpperCase();
    if (raw && /^[A-Z]{2}$/.test(raw) && !INVALID_GEO_CODES.has(raw)) {
      return raw;
    }
  }
  return null;
}
