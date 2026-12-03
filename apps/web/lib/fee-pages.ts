import "server-only";
import { PUBLISHED_PRICING, type FeePage } from "@railor/core";
import review from "../../../packages/core/src/public-pricing/provider-pricing-review.json";

/**
 * Every page a published price or fee finding was read from. The pages behind prices Railor
 * actually calculates come first, so a trial batch covers those.
 */
export function feePages(): FeePage[] {
  const priced = PUBLISHED_PRICING.map((schedule) => ({ slug: schedule.slug, url: schedule.sourceUrl, title: `${schedule.name} fee page` }));
  const reviewed = (review.providers as Array<{ slug: string; name: string; sourceUrl?: string; pricingReview?: { url?: string } }>).flatMap((entry) => {
    const url = entry.pricingReview?.url ?? entry.sourceUrl;
    return url ? [{ slug: entry.slug, url, title: `${entry.name} fee page` }] : [];
  });
  return [...new Map([...priced, ...reviewed].map((page) => [`${page.slug} ${page.url}`, page])).values()];
}
