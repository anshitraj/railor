import type { MetadataRoute } from "next";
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
    rules: [{ userAgent: "*", allow: "/", disallow: ["/app/", "/admin/", "/api/", "/v1/", "/auth/", "/go/", "/monitoring", "/ingest/"] }],
    sitemap: absoluteUrl("/sitemap.xml"),
    host: siteOrigin(),
  };
}
