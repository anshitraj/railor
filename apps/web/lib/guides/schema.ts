import type { GuideMeta } from "./catalog";
import type { GuideContent } from "./content";

/** Strips inline guide formatting (**bold**, *italic*, `code`, [label](url)) into clean plain text. */
export function stripGuideMarkup(text: string): string {
  return text
    .replace(/\[([^\]]+)\]\([^)]*\)/g, "$1")
    .replace(/\*\*([^*]+)\*\*/g, "$1")
    .replace(/(^|[^\w*])\*([^*\s](?:[^*]*[^*\s])?)\*(?=$|[^\w*])/g, "$1$2")
    .replace(/`([^`]+)`/g, "$1");
}

/** JSON-LD for a guide: the article and its questions, so search engines can read both. */
export function guideJsonLd(guide: GuideMeta, content: GuideContent, origin = ""): unknown[] {
  const cleanOrigin = origin ? origin.replace(/\/$/, "") : "";
  const url = cleanOrigin ? `${cleanOrigin}/guides/${guide.slug}` : undefined;
  return [
    {
      "@context": "https://schema.org",
      "@type": "Article",
      headline: guide.title,
      description: guide.summary,
      dateModified: guide.updated,
      author: { "@type": "Organization", name: "Railor" },
      publisher: { "@type": "Organization", name: "Railor", ...(cleanOrigin ? { url: cleanOrigin } : {}) },
      ...(content.sources?.length ? { citation: content.sources.map((s) => s.url) } : {}),
      ...(url ? { mainEntityOfPage: url, url } : {}),
    },
    {
      "@context": "https://schema.org",
      "@type": "FAQPage",
      mainEntity: content.faq.map((item) => ({
        "@type": "Question",
        name: item.q,
        acceptedAnswer: { "@type": "Answer", text: stripGuideMarkup(item.a) },
      })),
    },
  ];
}

/** Safe to place inside a <script> tag: a "<" can never close it. */
export const jsonLdScript = (data: unknown): string => JSON.stringify(data).replace(/</g, "\\u003c");
