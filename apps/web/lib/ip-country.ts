import "server-only";
import { headers } from "next/headers";
import { countryFromHeaders } from "./ip-country-header";

export { countryFromHeaders } from "./ip-country-header";

/** Auto-detects the visitor's country from request IP geo headers (Vercel / Cloudflare / CDN). */
export async function detectRequestCountry(): Promise<string | null> {
  try {
    return countryFromHeaders(await headers());
  } catch {
    return null;
  }
}
