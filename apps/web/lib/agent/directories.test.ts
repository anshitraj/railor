import { describe, expect, it, vi } from "vitest";
import { circleContactForm, directoriesFor, isDirectoryListing, listingNamesMarket, market, parseCircleListing, searchDirectories, type DirectorySearch } from "./directories";
import type { SearchHit } from "./web";

const LISTING = `Example Pay | Circle Alliance Directory

Category

- Wallet Provider
- On/Off-Ramp

Use Cases

- Payments

On/Off-Ramps

- Yes

Region

- Middle East and Africa

Country

- Nigeria
- United Arab Emirates

## Money movement for Africa

Example Pay turns USDC into local bank money.

Last updated on Mar 3, 2026`;

const hit = (url: string, title: string, text: string): SearchHit => ({ url, title, text, publishedAt: null });
const answering = (...hits: SearchHit[]): DirectorySearch => vi.fn(async (_query, domains) => ({ ok: true as const, value: domains.includes("partners.circle.com") ? hits : [] }));

describe("parseCircleListing", () => {
  it("reads the published fields", () => {
    expect(parseCircleListing(LISTING)).toMatchObject({
      categories: ["Wallet Provider", "On/Off-Ramp"],
      useCases: ["Payments"],
      ramps: true,
      regions: ["Middle East and Africa"],
      countries: ["Nigeria", "United Arab Emirates"],
      updated: "Mar 3, 2026",
    });
    expect(parseCircleListing(LISTING).about).toContain("turns USDC into local bank money");
  });

  it("says nothing when a listing publishes nothing", () => {
    expect(parseCircleListing("Quiet Co\n\n## Hello")).toMatchObject({ countries: [], regions: [], ramps: null });
  });
});

describe("market", () => {
  it.each([["NG", "Nigeria"], ["nigeria", "Nigeria"], ["UAE", "United Arab Emirates"], ["IL", "Israel"], ["CD", "DR Congo"]])("%s is %s", (input, label) => {
    expect(market(input)?.label).toBe(label);
  });

  it("matches a country by any of its spellings, and a region by the directory's name for it", () => {
    const listing = parseCircleListing(LISTING);
    expect(listingNamesMarket(listing, market("AE")!)).toBe(true);
    expect(listingNamesMarket(listing, market("Kenya")!)).toBe(false);
    expect(listingNamesMarket(listing, market("MENA")!)).toBe(true);
    expect(listingNamesMarket(listing, market("LatAm")!)).toBe(false);
    expect(listingNamesMarket(parseCircleListing("Quiet Co"), market("Kenya")!)).toBeNull();
  });
});

describe("isDirectoryListing", () => {
  it("knows a company's own listing from the directory owner's pages", () => {
    expect(isDirectoryListing("https://partners.circle.com/partner/example")).toBe(true);
    expect(isDirectoryListing("https://partner.visa.com/site/partner-directory/example.html")).toBe(true);
    expect(isDirectoryListing("https://www.circle.com/pricing")).toBe(false);
    expect(isDirectoryListing("not a url")).toBe(false);
  });
});

describe("circleContactForm", () => {
  const pages = [null, "https://partners.circle.com/partner/kudix-wallet", "https://example.com/partner/daya"];

  it("finds the company's own listing among the pages read", () => {
    expect(circleContactForm("KudiX Wallet", pages)?.form).toBe("https://partners.circle.com/partner/kudix-wallet/contact");
  });

  it("gives nothing for a company with no listing there", () => {
    expect(circleContactForm("Daya", pages)).toBeNull();
    expect(circleContactForm("KudiX", pages)).toBeNull();
  });
});

describe("searchDirectories", () => {
  it("searches Circle plus the directories that suit the need", () => {
    expect(directoriesFor("cards").map((directory) => directory.id)).toEqual(["circle", "visa", "mastercard"]);
    expect(directoriesFor(null).map((directory) => directory.id)).toEqual(["circle"]);
  });

  it("puts listings that name the market first and skips pages that are not listings", async () => {
    const search = answering(
      hit("https://partners.circle.com/partner/elsewhere", "Elsewhere | Circle Alliance Directory", "Country\n\n- Brazil\n\n## x"),
      hit("https://partners.circle.com/partner/example", "Example Pay | Circle Alliance Directory", LISTING),
      hit("https://partners.circle.com/partner/example/contact", "Contact", "form"),
    );
    const found = await searchDirectories(search, { query: "off-ramp", country: "NG" });
    expect(found.market).toBe("Nigeria");
    expect(found.listings.map((row) => [row.company, row.names_market])).toEqual([["Example Pay", true], ["Elsewhere", false]]);
    expect(found.listings[0]?.contact_form).toBe("https://partners.circle.com/partner/example/contact");
    expect(search).toHaveBeenCalledWith("off-ramp Nigeria", ["partners.circle.com"], 10);
  });

  it("never says a country is missing from a list that was cut off", async () => {
    const search = answering(hit("https://partners.circle.com/partner/long", "Long | Circle Alliance Directory", "Country\n\n- Brazil\n- Chile…"));
    const found = await searchDirectories(search, { query: "off-ramp", country: "NG" });
    expect(found.listings[0]?.names_market).toBeNull();
  });

  it("reports why nothing came back", async () => {
    const found = await searchDirectories(async () => ({ ok: false, reason: "no key" }), { query: "off-ramp" });
    expect(found).toMatchObject({ listings: [], failure: "no key" });
  });
});
