import type { MetadataRoute } from "next";
import { COUNTRY_SEO_PAGES, countrySeoPath } from "../lib/country-seo";
import { GUIDES } from "../lib/guides/catalog";
import { HELP_ARTICLES, HELP_TOPICS, helpHref } from "../lib/help/catalog";
import { SEO_PAGES } from "../lib/seo-pages";
import { absoluteUrl } from "../lib/seo";
import { previews } from "../lib/public-tool-catalog";
import { priceExamples } from "../lib/public-price-examples";

/** Public pages with no dated content: listed without a lastmod rather than with an invented one. */
const STATIC_PAGES = [
  "/tools/currency-converter", "/tools/route-map", "/tools/compare", "/providers", "/changes", "/benchmarks",
  ...Object.keys(previews).map(slug => "/tools/" + slug),
  "/", "/business", "/prices", "/coverage", "/pricing", "/guides", "/guides/countries", "/company", "/company/trust", "/company/roadmap",
  "/docs", "/docs/quickstart", "/docs/history", "/docs/compare", "/docs/saved", "/docs/keys", "/docs/api", "/docs/sdks", "/docs/mcp", "/docs/cli", "/docs/guides", "/docs/payments", "/docs/pricing", "/docs/changelog",
  "/help", "/contact", "/legal/privacy", "/legal/terms", "/legal/refunds",
];

/**
 * The public pages a search engine should find. Signed-in areas, sign-in and setup,
 * APIs, provider profiles (which ask for sign-in) and live status are left out.
 * `lastModified` appears only where a page carries a real "last checked" date.
 */
export function sitemapEntries(): MetadataRoute.Sitemap {
  return [
    ...priceExamples.map(({ slug }) => ({ url: absoluteUrl("/prices/" + slug) })),
    ...SEO_PAGES.map((page) => ({ url: absoluteUrl(page.path), lastModified: page.updated })),
    ...COUNTRY_SEO_PAGES.map((country) => ({ url: absoluteUrl(countrySeoPath(country.slug)), lastModified: country.updated })),
    ...STATIC_PAGES.map((path) => ({ url: absoluteUrl(path),
      ...(["/", "/business", "/prices", "/docs/mcp"].includes(path) ? { lastModified: "2026-12-24" }
        : path === "/company" ? { lastModified: "2026-12-13" } : {}),
    })),
    ...HELP_TOPICS.map((topic) => ({ url: absoluteUrl(`/help/${topic.slug}`) })),
    ...HELP_ARTICLES.map((article) => ({ url: absoluteUrl(helpHref(article)) })),
    ...GUIDES.map((guide) => ({ url: absoluteUrl(`/guides/${guide.slug}`), lastModified: guide.updated })),
  ];
}

export default function sitemap(): MetadataRoute.Sitemap {
  return sitemapEntries();
}
