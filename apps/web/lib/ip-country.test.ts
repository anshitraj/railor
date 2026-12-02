import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

const { countryFromHeaders } = await import("./ip-country");
const { edgeGeoCountry } = await import("./ip-country-header");

describe("countryFromHeaders", () => {
  it("prefers internal edge-forwarded header and Vercel IP country header", () => {
    expect(countryFromHeaders(new Headers({ "x-railor-ip-country": "in", "x-vercel-ip-country": "US" }))).toBe("IN");
    expect(countryFromHeaders(new Headers({ "x-vercel-ip-country": "nl", "cf-ipcountry": "DE" }))).toBe("NL");
  });

  it("ignores client-spoofed x-railor-ip-country in edgeGeoCountry", () => {
    expect(edgeGeoCountry(new Headers({ "x-railor-ip-country": "US", "x-vercel-ip-country": "IN" }))).toBe("IN");
    expect(edgeGeoCountry(new Headers({ "x-railor-ip-country": "US" }))).toBeNull();
  });

  it("falls back to Cloudflare and CloudFront geo headers", () => {
    expect(countryFromHeaders(new Headers({ "cf-ipcountry": "gb" }))).toBe("GB");
    expect(countryFromHeaders(new Headers({ "cloudfront-viewer-country": "US" }))).toBe("US");
    expect(countryFromHeaders(new Headers({ "x-country-code": "in" }))).toBe("IN");
  });

  it("ignores unknown placeholder and malformed codes", () => {
    expect(countryFromHeaders(new Headers({ "x-vercel-ip-country": "XX", "cf-ipcountry": "T1" }))).toBeNull();
    expect(countryFromHeaders(new Headers({ "x-vercel-ip-country": "USA" }))).toBeNull();
    expect(countryFromHeaders(new Headers())).toBeNull();
  });
});
