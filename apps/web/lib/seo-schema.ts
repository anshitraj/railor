import { contactEmail } from "./security";
import { NAME_DISAMBIGUATION, PRODUCT_TERMS, SITE_DESCRIPTION, SITE_NAME, absoluteUrl, siteOrigin } from "./seo";
import { socialProfiles } from "./social";
import { COUNTRY_PAGE_COUNT } from "./coverage-counts";

const CONTEXT = "https://schema.org";
/** How people type the name into a search box: "railor xyz", "railor.xyz". */
const SITE_ALTERNATE_NAMES = ["Railor.xyz", "Railor XYZ"];

/**
 * Only facts Railor can stand behind: its name, address on the web, logo and what
 * the product does. No ratings, reviews, prices, credentials or partner claims,
 * and no social profiles until real ones exist to link. A contact point appears
 * only when CONTACT_EMAIL is set (the same address the Help page shows). There is
 * no postal address: none has been published.
 */
export function organizationJsonLd() {
  const email = contactEmail();
  return {
    "@context": CONTEXT,
    "@type": "Organization",
    "@id": `${siteOrigin()}/#organization`,
    name: SITE_NAME,
    alternateName: SITE_ALTERNATE_NAMES,
    url: siteOrigin(),
    logo: absoluteUrl("/icon.png"),
    description: `Railor compares international payment routes across ${COUNTRY_PAGE_COUNT} countries: live exchange rates, fees, payout speeds and stablecoin cash-out rails. Railor is a comparison platform, not a bank or a payment provider.`,
    disambiguatingDescription: NAME_DISAMBIGUATION,
    knowsAbout: PRODUCT_TERMS,
    ...(socialProfiles().length ? { sameAs: socialProfiles() } : {}),
    ...(email ? { contactPoint: { "@type": "ContactPoint", contactType: "customer support", email, url: absoluteUrl("/help") } } : {}),
  };
}

/** No SearchAction: public site search doesn't exist (search lives inside the signed-in app). */
export function websiteJsonLd() {
  return {
    "@context": CONTEXT,
    "@type": "WebSite",
    "@id": `${siteOrigin()}/#website`,
    name: SITE_NAME,
    alternateName: SITE_ALTERNATE_NAMES,
    url: siteOrigin(),
    description: SITE_DESCRIPTION,
    inLanguage: "en",
    publisher: { "@id": `${siteOrigin()}/#organization` },
  };
}

/** The comparison tool itself. No `offers`, ratings or review data: none are published. */
export function webApplicationJsonLd() {
  return {
    "@context": CONTEXT,
    "@type": "WebApplication",
    name: `${SITE_NAME} price comparison`,
    url: siteOrigin(),
    applicationCategory: "FinanceApplication",
    keywords: PRODUCT_TERMS.join(", "),
    operatingSystem: "Any (web browser)",
    description: "Compare exchange rates, fees and what actually arrives across banks, transfer apps and stablecoin rails.",
    publisher: { "@id": `${siteOrigin()}/#organization` },
  };
}

export interface Crumb { name: string; path: string }

export function breadcrumbJsonLd(crumbs: readonly Crumb[]) {
  return {
    "@context": CONTEXT,
    "@type": "BreadcrumbList",
    itemListElement: crumbs.map((crumb, index) => ({ "@type": "ListItem", position: index + 1, name: crumb.name, item: absoluteUrl(crumb.path) })),
  };
}

export interface Faq { q: string; a: string }

/** Mark up only questions that are visible on the page, word for word. */
export function faqJsonLd(items: readonly Faq[]) {
  return {
    "@context": CONTEXT,
    "@type": "FAQPage",
    mainEntity: items.map((item) => ({ "@type": "Question", name: item.q, acceptedAnswer: { "@type": "Answer", text: item.a } })),
  };
}

export function webPageJsonLd({
  name,
  description,
  path,
  dateModified,
}: {
  name: string;
  description: string;
  path: string;
  dateModified?: string;
}) {
  return {
    "@context": CONTEXT,
    "@type": "WebPage",
    name,
    description,
    url: absoluteUrl(path),
    isPartOf: { "@id": `${siteOrigin()}/#website` },
    inLanguage: "en",
    ...(dateModified ? { dateModified } : {}),
  };
}

export function itemListJsonLd(name: string, items: ReadonlyArray<{ name: string; path: string }>) {
  return {
    "@context": CONTEXT,
    "@type": "ItemList",
    name,
    numberOfItems: items.length,
    itemListElement: items.map((item, index) => ({
      "@type": "ListItem",
      position: index + 1,
      name: item.name,
      url: absoluteUrl(item.path),
    })),
  };
}
