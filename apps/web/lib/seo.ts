import type { Metadata } from "next";
import { COUNTRY_TERMS } from "@railor/core/vocab";

export const SITE_NAME = "Railor";
export const SITE_TAGLINE = "Compare Global Money Transfer Rates, Fees & Payouts";
/** Another payments business also trades as Railor (railor.eu), so search and AI answers need telling the two apart. */
export const NAME_DISAMBIGUATION = "Railor at railor.xyz is a price comparison for international money transfers. It is not affiliated with railor.eu, a separate payments company in Lithuania.";
export const SITE_DESCRIPTION = `Compare live exchange rates, transfer fees, payout speeds and payment providers across ${COUNTRY_TERMS.length} countries — banks, transfer apps and stablecoin rails.`;
/** What the product is, in the words people search with. Each one also appears in the homepage's own text. */
export const PRODUCT_TERMS = ["money transfer", "exchange rates", "stablecoin"];

/** The production host. railor.xyz redirects here, so every canonical, sitemap entry and schema URL uses it. */
const PRODUCTION_ORIGIN = "https://www.railor.xyz";

/**
 * The one origin Railor publishes under. NEXT_PUBLIC_APP_URL wins (previews and
 * local development set it); production without it falls back to the canonical
 * host instead of localhost, so a missing variable can't leak localhost URLs
 * into canonicals or the sitemap.
 */
export function siteOrigin(): string {
  const configured = process.env.NEXT_PUBLIC_APP_URL?.trim();
  if (configured) return configured.replace(/\/+$/, "");
  return process.env.NODE_ENV === "production" ? PRODUCTION_ORIGIN : "http://localhost:3000";
}

/** An absolute URL on the canonical origin. Query strings and fragments are never part of a canonical. */
export function absoluteUrl(path = "/"): string {
  const clean = path.split(/[?#]/)[0] ?? "/";
  return `${siteOrigin()}${clean === "/" ? "" : clean.startsWith("/") ? clean : `/${clean}`}`;
}

interface PageSeo {
  /** Shown as "<title> · Railor". Use `absolute` for the homepage. */
  title: string;
  absoluteTitle?: boolean;
  description: string;
  /** The page's own path, e.g. "/usd-to-inr". It becomes the canonical. */
  path: string;
  type?: "website" | "article";
  /** An image path or URL for Open Graph. Defaults to the shared Railor card (app/opengraph-image). */
  image?: string;
  noindex?: boolean;
}

/** Title, description, canonical, Open Graph and Twitter tags that always agree with each other. */
export function pageMetadata({ title, absoluteTitle = false, description, path, type = "website", image, noindex = false }: PageSeo): Metadata {
  // A page that sets its own openGraph replaces the inherited one, image included, so the card is named here.
  const ogImage = image ?? "/opengraph-image";
  const twitterImage = image ?? "/twitter-image";
  const shownTitle = absoluteTitle ? title : `${title} · ${SITE_NAME}`;
  const url = absoluteUrl(path);
  return {
    title: absoluteTitle ? { absolute: title } : title,
    description,
    alternates: { canonical: url },
    ...(noindex ? { robots: { index: false, follow: false } } : {}),
    openGraph: {
      title: shownTitle,
      description,
      url,
      siteName: SITE_NAME,
      locale: "en_US",
      type,
      images: [{ url: ogImage, width: 1200, height: 630, alt: `${SITE_NAME}: ${SITE_TAGLINE}` }],
    },
    twitter: {
      card: "summary_large_image",
      title: shownTitle,
      description,
      images: [twitterImage],
    },
  };
}

/** Paths that are the product itself, not public content: kept out of the sitemap and told not to index. */
export const PRIVATE_PATH_PREFIXES = ["/app", "/admin", "/api", "/v1", "/auth", "/oauth", "/invite", "/go", "/welcome", "/login", "/compare", "/monitoring", "/ingest"] as const;

/** True for a path under any private prefix ("/app", "/app/prices", but not "/apple"). */
export function isPrivatePath(pathname: string): boolean {
  return PRIVATE_PATH_PREFIXES.some((prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`));
}
