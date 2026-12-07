import type { MetadataRoute } from "next";
import { AI_BOT_ROBOTS_NAMES, SCRAPER_ROBOTS_NAMES } from "../lib/bot-guard";
import { absoluteUrl, siteOrigin } from "../lib/seo";

const PRIVATE_DISALLOW = ["/app/", "/admin/", "/api/", "/v1/", "/auth/", "/go/", "/monitoring", "/ingest/"];

/**
 * Public pages are crawlable by search engines and every AI bot, training crawlers included.
 * The signed-in product, admin, APIs and one-time links are disallowed, and SEO
 * harvesters and data resellers are refused entirely.
 *
 * Sign-in, setup, invites and shared comparisons are deliberately NOT disallowed:
 * they carry a noindex header (see middleware), and a crawler can only obey noindex
 * on a page it is allowed to fetch. Disallowing them would let an externally linked
 * URL appear in results as a bare link. Nothing under /_next is blocked, so CSS and
 * JavaScript stay fetchable for rendering.
 */
export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      // AI bots are named so the welcome is explicit: public guides, corridors, docs and llms.txt.
      { userAgent: [...AI_BOT_ROBOTS_NAMES], allow: "/", disallow: PRIVATE_DISALLOW },
      // Harvesters are asked to stay out entirely (middleware refuses the ones that ignore this).
      { userAgent: [...SCRAPER_ROBOTS_NAMES], disallow: "/" },
      { userAgent: "*", allow: "/", disallow: PRIVATE_DISALLOW },
    ],
    sitemap: absoluteUrl("/sitemap.xml"),
    host: siteOrigin(),
  };
}
