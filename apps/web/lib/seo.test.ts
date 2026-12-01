import { describe, expect, it } from "vitest";
import manifest from "../app/manifest";
import robots from "../app/robots";
import sitemap from "../app/sitemap";
import { COUNTRY_SEO_PAGES, buildCountrySeoPage, countrySeoPath } from "./country-seo";
import { SEO_PAGES } from "./seo-pages";
import { absoluteUrl, isPrivatePath, pageMetadata } from "./seo";
import { breadcrumbJsonLd, faqJsonLd, itemListJsonLd } from "./seo-schema";

describe("canonical URLs", () => {
  it("never carries a query string, fragment or double slash", () => {
    expect(absoluteUrl("/prices?from=USD#top")).toMatch(/\/prices$/);
    expect(absoluteUrl("/")).not.toMatch(/\/$/);
    expect(absoluteUrl("usd-to-inr")).toMatch(/\/usd-to-inr$/);
    expect(absoluteUrl("/a")).not.toMatch(/[^:]\/\//);
  });

  it("gives a page matching canonical, Open Graph and Twitter tags", () => {
    const meta = pageMetadata({ title: "T", description: "D", path: "/usd-to-inr" });
    const url = absoluteUrl("/usd-to-inr");
    expect(meta.alternates?.canonical).toBe(url);
    expect(meta.openGraph?.url).toBe(url);
    expect(meta.openGraph?.images).toBeTruthy();
    expect((meta.twitter as { card: string }).card).toBe("summary_large_image");
  });
});

describe("sitemap", () => {
  const entries = sitemap();
  const urls = entries.map((entry) => entry.url);

  it("lists each URL once, absolutely, with no query strings", () => {
    expect(new Set(urls).size).toBe(urls.length);
    for (const url of urls) expect(url).toMatch(/^https?:\/\/[^/]+(\/[^?#]*)?$/);
  });

  it("contains every landing page and nothing private", () => {
    for (const page of SEO_PAGES) expect(urls).toContain(absoluteUrl(page.path));
    for (const url of urls) expect(isPrivatePath(new URL(url).pathname)).toBe(false);
  });

  it("dates only the pages that have a real review date", () => {
    for (const entry of entries) if (entry.lastModified) expect(String(entry.lastModified)).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });
});

describe("robots", () => {
  const rules = robots();
  it("points at the sitemap and leaves public pages and assets crawlable", () => {
    expect(rules.sitemap).toBe(absoluteUrl("/sitemap.xml"));
    const rule = (Array.isArray(rules.rules) ? rules.rules : [rules.rules]).find((candidate) => candidate.userAgent === "*")!;
    expect(rule.allow).toBe("/");
    const blocked = ([] as string[]).concat(rule.disallow ?? []);
    expect(blocked).toEqual(expect.arrayContaining(["/app/", "/admin/", "/api/", "/v1/"]));
    expect(blocked.some((path) => path.startsWith("/_next"))).toBe(false);
  });
});

describe("landing pages", () => {
  it("have distinct titles, descriptions and a sensible length", () => {
    expect(new Set(SEO_PAGES.map((page) => page.title)).size).toBe(SEO_PAGES.length);
    expect(new Set(SEO_PAGES.map((page) => page.description)).size).toBe(SEO_PAGES.length);
    for (const page of SEO_PAGES) {
      expect(page.title.length).toBeLessThanOrEqual(70);
      expect(page.description.length).toBeLessThanOrEqual(160);
      expect(page.faq.length).toBeGreaterThanOrEqual(3);
    }
  });
});

describe("structured data", () => {
  it("numbers breadcrumbs from 1 with absolute URLs", () => {
    const data = breadcrumbJsonLd([{ name: "Railor", path: "/" }, { name: "Guides", path: "/guides" }]);
    expect(data.itemListElement.map((item) => item.position)).toEqual([1, 2]);
    expect(data.itemListElement[1]!.item).toBe(absoluteUrl("/guides"));
  });

  it("marks up questions word for word", () => {
    const data = faqJsonLd([{ q: "Q?", a: "A." }]);
    expect(data.mainEntity[0]).toMatchObject({ name: "Q?", acceptedAnswer: { text: "A." } });
  });
});

describe("private paths", () => {
  it("matches the product areas and not look-alikes", () => {
    for (const path of ["/app", "/app/prices", "/admin/audit", "/api/search", "/v1/prices", "/login", "/welcome", "/compare/abc"]) expect(isPrivatePath(path)).toBe(true);
    for (const path of ["/", "/apple", "/prices", "/guides/usd-to-inr", "/applications"]) expect(isPrivatePath(path)).toBe(false);
  });
});

describe("global country SEO pages & manifest", () => {
  const entries = sitemap();
  const urls = new Set(entries.map((entry) => entry.url));

  it("covers all 109 countries with unique slugs, valid metadata lengths and sitemap entries", () => {
    expect(COUNTRY_SEO_PAGES.length).toBeGreaterThanOrEqual(109);
    const slugs = new Set<string>();
    const titles = new Set<string>();
    const descriptions = new Set<string>();

    for (const country of COUNTRY_SEO_PAGES) {
      expect(slugs.has(country.slug)).toBe(false);
      slugs.add(country.slug);

      const built = buildCountrySeoPage(country);
      expect(built.title.length, country.slug).toBeLessThanOrEqual(70);
      expect(built.description.length, country.slug).toBeLessThanOrEqual(160);
      expect(built.faq.length, country.slug).toBeGreaterThanOrEqual(3);
      expect(titles.has(built.title)).toBe(false);
      expect(descriptions.has(built.description)).toBe(false);
      titles.add(built.title);
      descriptions.add(built.description);

      expect(urls.has(absoluteUrl(countrySeoPath(country.slug)))).toBe(true);
    }
  });

  it("builds ItemList structured data and a valid web manifest", () => {
    const list = itemListJsonLd("Countries", [{ name: "India", path: "/send-money/india" }]);
    expect(list).toMatchObject({ "@type": "ItemList", numberOfItems: 1 });
    expect(manifest()).toMatchObject({
      name: "Railor",
      start_url: "/",
      theme_color: "#f6f3ed",
    });
  });
});
