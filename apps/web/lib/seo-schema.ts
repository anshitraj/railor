import { contactEmail } from "./security";
import { NAME_DISAMBIGUATION, PRODUCT_TERMS, SITE_DESCRIPTION, SITE_NAME, absoluteUrl, siteOrigin } from "./seo";
import { socialProfiles } from "./social";

const CONTEXT = "https://schema.org";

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
    url: siteOrigin(),
    logo: absoluteUrl("/icon.png"),
    mainEntityOfPage: { "@id": absoluteUrl("/company") + "#page" },
    description: SITE_DESCRIPTION,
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
    url: siteOrigin(),
    description: SITE_DESCRIPTION,
    about: { "@id": `${siteOrigin()}/#application` },
    inLanguage: "en",
    publisher: { "@id": `${siteOrigin()}/#organization` },
  };
}

/** The comparison tool itself. No `offers`, ratings or review data: none are published. */
export function webApplicationJsonLd() {
  return {
    "@context": CONTEXT,
    "@type": "WebApplication",
    "@id": `${siteOrigin()}/#application`,
    name: SITE_NAME,
    url: siteOrigin(),
    applicationCategory: "FinanceApplication",
    keywords: PRODUCT_TERMS.join(", "),
    operatingSystem: "Any (web browser)",
    description: SITE_DESCRIPTION,
    featureList: ["International money transfer comparison", "Invoice payout checks", "Multi-country payroll pricing", "Payment reconciliation"],
    publisher: { "@id": `${siteOrigin()}/#organization` },
  };
}

export function aboutRailorJsonLd() {
  return {
    ...webPageJsonLd({ name: "About Railor", path: "/company", description: SITE_DESCRIPTION }),
    "@type": "AboutPage",
    "@id": absoluteUrl("/company") + "#page",
    mainEntity: organizationJsonLd(),
    about: webApplicationJsonLd(),
    isPartOf: websiteJsonLd(),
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

export interface Faq { q: string; a: string; action?: { label: string; href: `/${string}` } }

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
