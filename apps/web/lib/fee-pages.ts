import "server-only";
import { PUBLISHED_PRICING, type FeePage } from "@railor/core";
import review from "../../../packages/core/src/public-pricing/provider-pricing-review.json";
import { allProviderFactSources } from "./provider-facts";

/**
 * Every page a published price, fee finding, or transfer limit was read from.
 * The pages behind prices Railor actually calculates come first, followed by
 * reviewed pricing pages and first-party provider fact/limit pages.
 */
export function feePages(): FeePage[] {
  const priced = PUBLISHED_PRICING.map((schedule) => ({ slug: schedule.slug, url: schedule.sourceUrl, title: `${schedule.name} fee page` }));
  const reviewed = (review.providers as Array<{ slug: string; name: string; sourceUrl?: string; pricingReview?: { url?: string } }>).flatMap((entry) => {
    const url = entry.pricingReview?.url ?? entry.sourceUrl;
    return url ? [{ slug: entry.slug, url, title: `${entry.name} fee page` }] : [];
  });
  const factPages = allProviderFactSources().map((item) => ({
    slug: item.slug,
    url: item.url,
    title: `${item.name} fee page`,
  }));
  return [...new Map([...priced, ...reviewed, ...factPages].map((page) => [`${page.slug} ${page.url}`, page])).values()];
}
