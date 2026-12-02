import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

const { countryFromHeaders } = await import("./ip-country");

describe("countryFromHeaders", () => {
  it("reads Vercel IP country header first", () => {
    const h = new Headers({ "x-vercel-ip-country": "nl", "cf-ipcountry": "DE" });
    expect(countryFromHeaders(h)).toBe("NL");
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
