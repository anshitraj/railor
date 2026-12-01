import type { MetadataRoute } from "next";
import { AI_CRAWLER_ROBOTS_NAMES } from "../lib/bot-guard";
import { absoluteUrl, siteOrigin } from "../lib/seo";

/**
 * Public pages are crawlable. The signed-in product, admin, APIs and one-time links are not.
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
      // Model-training and data-harvesting crawlers are asked to stay out entirely (middleware refuses the ones that ignore this).
      { userAgent: [...AI_CRAWLER_ROBOTS_NAMES], disallow: "/" },
      { userAgent: "*", allow: "/", disallow: ["/app/", "/admin/", "/api/", "/v1/", "/auth/", "/go/", "/monitoring", "/ingest/"] },
    ],
    sitemap: absoluteUrl("/sitemap.xml"),
    host: siteOrigin(),
  };
}
