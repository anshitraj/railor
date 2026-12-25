import "server-only";
import { PUBLISHED_PRICING, type FeePage } from "@railor/core";
import review from "../../../packages/core/src/public-pricing/provider-pricing-review.json";
import { GATEWAYS } from "./gateways";
import { gatewaySlug } from "./gateway-matchup";
import { allProviderFactSources } from "./provider-facts";

/**
 * Every page a published price, fee finding, or transfer limit was read from.
 * The pages behind prices Railor actually calculates come first, followed by
 * reviewed pricing pages, payment gateway schedules, and first-party provider fact/limit pages.
 */
export function feePages(): FeePage[] {
  const priced = PUBLISHED_PRICING.map((schedule) => ({ slug: schedule.slug, url: schedule.sourceUrl, title: `${schedule.name} fee page` }));
  const reviewed = (review.providers as Array<{ slug: string; name: string; sourceUrl?: string; pricingReview?: { url?: string } }>).flatMap((entry) => {
    const url = entry.pricingReview?.url ?? entry.sourceUrl;
    return url ? [{ slug: entry.slug, url, title: `${entry.name} fee page` }] : [];
  });
  const gatewayPages = GATEWAYS.flatMap((gateway) =>
    gateway.sources.map((url) => ({
      slug: gatewaySlug(gateway.id),
      url,
      title: `${gateway.name} fee page`,
    })),
  );
  const factPages = allProviderFactSources().map((item) => ({
    slug: item.slug,
    url: item.url,
    title: `${item.name} fee page`,
  }));
  // Review these tariffs manually pending permission for automated collection.
  const pages = [...priced, ...reviewed, ...gatewayPages, ...factPages].filter(page =>
    page.slug !== "currencyfair" && page.slug !== "rakuten-bank");
  return [...new Map(pages.map((page) => [`${page.slug} ${page.url}`, page])).values()];
}
