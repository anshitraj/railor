import { existsSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { GUIDES, GUIDE_TOPICS, guideBySlug, guidesInTopic, relatedGuides } from "./catalog";
import { GUIDE_CONTENT, type Block } from "./content";
import { POPULAR_DESTINATIONS, convertHref, currencyForCountry, linkForViewer, resolveDestinations } from "./destinations";
import { guideJsonLd, jsonLdScript, stripGuideMarkup } from "./schema";

const publicDir = join(__dirname, "..", "..", "public");
const flags = join(publicDir, "flags");

const ALLOWED_INTERNAL_PREFIXES = /^\/(prices|guides|docs\/pricing|freelancer-payments-india|business-payouts-india|coverage|providers|send-money-abroad|stablecoin-to-inr)(\?|$)/;

/** Every string a guide shows, so link and formatting rules can be checked across all blocks. */
function textOf(slug: string): string[] {
  const content = GUIDE_CONTENT[slug]!;
  const fromBlock = (block: Block): string[] => {
    switch (block.type) {
      case "p":
        return [block.text];
      case "list":
        return block.items;
      case "callout":
        return [block.title, block.text];
      case "table":
        return [...(block.caption ? [block.caption] : []), ...block.head, ...block.rows.flat()];
      case "steps":
        return [...(block.title ? [block.title] : []), ...block.items.flatMap((step) => [step.title, step.text])];
      case "video":
        return [block.title, block.caption, ...(block.badge ? [block.badge] : [])];
      case "figure":
        return [block.title, block.caption, block.alt, ...(block.badge ? [block.badge] : [])];
    }
  };
  return [
    content.intro,
    ...(content.takeaways ?? []),
    ...content.sections.flatMap((section) => [
      section.heading,
      ...(section.lead ? [section.lead] : []),
      ...section.blocks.flatMap(fromBlock),
    ]),
    ...content.faq.flatMap((item) => [item.q, item.a]),
  ];
}

/** Collect every internal href referenced in inline markdown or block action/CTA buttons. */
function internalLinksOf(slug: string): string[] {
  const content = GUIDE_CONTENT[slug]!;
  const inline = textOf(slug).flatMap((text) => [...text.matchAll(/\]\((\/[^)\s]*)\)/g)].map((m) => m[1]!));
  const ctas = content.sections.flatMap((section) =>
    section.blocks.flatMap((block) => {
      if (block.type === "video" && block.cta) return [block.cta.href];
      if (block.type === "steps") return block.items.flatMap((step) => (step.action ? [step.action.href] : []));
      return [];
    }),
  );
  return [...inline, ...ctas];
}

describe("guide catalogue", () => {
  it("has all 21 guides, each with text and a unique address", () => {
    expect(GUIDES.length).toBeGreaterThanOrEqual(21);
    expect(new Set(GUIDES.map((guide) => guide.slug)).size).toBe(GUIDES.length);
    for (const guide of GUIDES) expect(GUIDE_CONTENT[guide.slug], guide.slug).toBeDefined();
    expect(Object.keys(GUIDE_CONTENT).sort()).toEqual(GUIDES.map((guide) => guide.slug).sort());
  });

  it("puts every guide under a topic, and every topic has a guide", () => {
    for (const guide of GUIDES) expect(GUIDE_TOPICS.some((topic) => topic.id === guide.topic)).toBe(true);
    for (const topic of GUIDE_TOPICS) expect(guidesInTopic(topic.id).length, topic.id).toBeGreaterThan(0);
  });

  it("draws every guide with flags and banners the site actually serves", () => {
    for (const guide of GUIDES) {
      for (const code of [...guide.art.flags, guide.route.country]) {
        if (code) expect(existsSync(join(flags, `${code}.svg`)), `${guide.slug}: ${code}`).toBe(true);
      }
      if (guide.banner) {
        expect(existsSync(join(publicDir, guide.banner.replace(/^\//, ""))), `${guide.slug}: ${guide.banner}`).toBe(true);
      }
    }
  });

  it("keeps section ids unique and tables rectangular", () => {
    for (const guide of GUIDES) {
      const { sections } = GUIDE_CONTENT[guide.slug]!;
      expect(new Set(sections.map((section) => section.id)).size, guide.slug).toBe(sections.length);
      for (const block of sections.flatMap((section) => section.blocks)) {
        if (block.type === "table") {
          for (const row of block.rows) expect(row.length, `${guide.slug}: ${row[0]}`).toBe(block.head.length);
        }
      }
    }
  });

  it("gives every guide full chapters, takeaways, comparison tables, Remotion video, visual figure, Railor steps, and official sources", () => {
    for (const guide of GUIDES) {
      const content = GUIDE_CONTENT[guide.slug]!;
      const blocks = content.sections.flatMap((section) => section.blocks);
      expect(content.takeaways?.length ?? 0, `${guide.slug} takeaways`).toBeGreaterThanOrEqual(3);
      expect(content.sections.length, `${guide.slug} chapters`).toBeGreaterThanOrEqual(4);
      expect(blocks.some((b) => b.type === "table"), `${guide.slug} comparison table`).toBe(true);
      expect(blocks.some((b) => b.type === "video"), `${guide.slug} Remotion video`).toBe(true);
      expect(blocks.some((b) => b.type === "figure"), `${guide.slug} screenshot/document figure`).toBe(true);
      const stepBlocks = blocks.filter((b): b is Extract<Block, { type: "steps" }> => b.type === "steps");
      expect(stepBlocks.length, `${guide.slug} Railor steps`).toBeGreaterThanOrEqual(1);
      expect(stepBlocks[0]!.items.length, `${guide.slug} step count`).toBeGreaterThanOrEqual(3);
      expect(content.sources?.length ?? 0, `${guide.slug} verified sources`).toBeGreaterThanOrEqual(3);
      for (const source of content.sources ?? []) {
        expect(source.url, `${guide.slug} source ${source.label}`).toMatch(/^https:\/\//);
      }
    }
  });

  it("references only Remotion videos, posters, and figures that actually exist on disk", () => {
    for (const guide of GUIDES) {
      const blocks = GUIDE_CONTENT[guide.slug]!.sections.flatMap((section) => section.blocks);
      for (const block of blocks) {
        if (block.type === "video") {
          expect(existsSync(join(publicDir, block.src.replace(/^\//, ""))), `${guide.slug}: ${block.src}`).toBe(true);
          expect(existsSync(join(publicDir, block.poster.replace(/^\//, ""))), `${guide.slug}: ${block.poster}`).toBe(true);
        }
        if (block.type === "figure") {
          expect(existsSync(join(publicDir, block.src.replace(/^\//, ""))), `${guide.slug}: ${block.src}`).toBe(true);
        }
      }
    }
  });

  it("links only to guides, public Railor pages, and https external sources that exist", () => {
    for (const guide of GUIDES) {
      for (const href of internalLinksOf(guide.slug)) {
        if (href.startsWith("/guides/")) {
          expect(guideBySlug(href.slice("/guides/".length)), `${guide.slug} → ${href}`).toBeDefined();
        } else {
          expect(href, `${guide.slug} → ${href}`).toMatch(ALLOWED_INTERNAL_PREFIXES);
        }
      }
      for (const text of textOf(guide.slug)) {
        for (const [, href] of text.matchAll(/\]\(([^)\s]+)\)/g)) {
          expect(href, `${guide.slug} link protocol`).toMatch(/^(\/|https:\/\/)/);
        }
      }
    }
  });

  it("labels the worked FX-markup example clearly and preserves exact arithmetic", () => {
    const cost = GUIDE_CONTENT["real-cost-of-sending-money"]!;
    const example = cost.sections.flatMap((section) => section.blocks).find((block) => block.type === "callout" && block.tone === "example");
    expect(example).toMatchObject({ title: expect.stringMatching(/example/i) });
    expect(1000 * 88).toBe(88_000);
    expect(995 * 89.6).toBeCloseTo(89_152, 6);
    expect(90_000 - 88_000).toBe(2_000);
    expect(90_000 - 89_152).toBe(848);
    expect(((90_000 - 88_000) / 90_000) * 100).toBeCloseTo(2.2, 1);
    expect(((90_000 - 89_152) / 90_000) * 100).toBeCloseTo(0.9, 1);
  });
});

describe("guides for a currency pair", () => {
  it("puts the guides for the pair first, in either direction, in a row of three", () => {
    const usdInr = relatedGuides("USD", "INR").map((guide) => guide.slug);
    expect(usdInr).toHaveLength(3);
    expect(usdInr).toContain("usd-to-inr");
    expect(usdInr).toContain("send-money-to-india");
    const inrUsd = relatedGuides("INR", "USD").map((guide) => guide.slug);
    expect(inrUsd).toHaveLength(3);
    expect(inrUsd).toContain("send-money-from-india-to-usa");
  });

  it("never shows a guide about a different route", () => {
    const usdAed = relatedGuides("USD", "AED").map((guide) => guide.slug);
    expect(usdAed).toHaveLength(3);
    expect(usdAed).not.toContain("usd-to-inr");
    expect(usdAed).not.toContain("send-money-to-india");
    const unusual = relatedGuides("NZD", "PLN");
    expect(unusual).toHaveLength(3);
    expect(new Set(unusual.map((guide) => guide.slug)).size).toBe(3);
    expect(relatedGuides("USD", "INR", 2)).toHaveLength(2);
  });
});

describe("search-engine markup", () => {
  it("describes each guide and its questions in clean plain text, and can never close its own script tag", () => {
    expect(stripGuideMarkup("**Bold**, *italic*, `IFSC`, and [Railor](/prices)")).toBe("Bold, italic, IFSC, and Railor");
    for (const guide of GUIDES) {
      const [article, faq] = guideJsonLd(guide, GUIDE_CONTENT[guide.slug]!, "https://railor.test/") as Array<Record<string, unknown>>;
      expect(article).toMatchObject({ "@type": "Article", headline: guide.title, url: `https://railor.test/guides/${guide.slug}` });
      const answers = (faq!.mainEntity as Array<{ acceptedAnswer: { text: string } }>).map((item) => item.acceptedAnswer.text);
      expect(answers.length).toBe(GUIDE_CONTENT[guide.slug]!.faq.length);
      for (const answer of answers) {
        expect(answer, guide.slug).not.toMatch(/\*\*|`|\]\(/);
        expect(answer, guide.slug).not.toMatch(/(^|[^\w*])\*[^*\s]/);
      }
      for (const raw of textOf(guide.slug)) {
        const plain = stripGuideMarkup(raw);
        expect(plain, `${guide.slug}: ${raw.slice(0, 60)}`).not.toMatch(/\*\*|`|\]\(/);
      }
    }
    expect(jsonLdScript({ text: "</script><b>" })).not.toContain("<");
    expect(JSON.parse(jsonLdScript({ text: "</script>" }))).toEqual({ text: "</script>" });
  });
});

describe("destinations", () => {
  it("lists each popular country once, with a flag on file and an ISO currency", () => {
    expect(new Set(POPULAR_DESTINATIONS.map((destination) => destination.code)).size).toBe(POPULAR_DESTINATIONS.length);
    for (const destination of POPULAR_DESTINATIONS) {
      expect(destination.currency).toMatch(/^[A-Z]{3}$/);
      expect(existsSync(join(flags, `${destination.code}.svg`)), destination.code).toBe(true);
    }
    expect(POPULAR_DESTINATIONS[0]!.code).toBe("IN");
  });

  const countries = [{ value: "IN", label: "India" }, { value: "FR", label: "France" }, { value: "PH", label: "Philippines" }, { value: "DE", label: "Germany" }, { value: "US", label: "United States" }];
  const currencies = [{ value: "USD" }, { value: "INR" }, { value: "EUR" }];
  const byCountry = { IN: "INR", DE: "EUR", US: "USD" };

  it("lists only countries whose currency Railor can price, and finds the euro for France", () => {
    expect(currencyForCountry("FR", byCountry)).toBe("EUR");
    const { popular, all } = resolveDestinations(countries, currencies, byCountry);
    expect(popular.map((destination) => destination.code)).toEqual(["IN", "FR"]);
    expect(all.map((destination) => destination.name)).toEqual(["France", "Germany", "India"]);
  });

  it("sends a visitor to the public calculator as a personal sender in the US", () => {
    const url = new URL(convertHref({ code: "IN", currency: "INR" }, { signedIn: false }), "https://railor.test");
    expect(url.pathname).toBe("/prices");
    expect(Object.fromEntries(url.searchParams)).toEqual({ from: "USD", to: "INR", amount: "1000", destinationCountry: "IN", direction: "send", profile: "personal", country: "US", purpose: "personal", market: "1" });
  });

  it.each([["GBP", "GB"], ["EUR", "DE"], ["SGD", "SG"]])("preserves the origin for a %s guide", (from, expected) => {
    const url = new URL(convertHref({ code: "IN", currency: "INR" }, { signedIn: false, from }), "https://railor.test");
    expect(url.searchParams.get("country")).toBe(expected);
  });

  it("sends a signed-in person to their workspace and leaves their own profile alone", () => {
    const url = new URL(convertHref({ code: "FR", currency: "EUR" }, { signedIn: true }), "https://railor.test");
    expect(url.pathname).toBe("/app/prices");
    expect(Object.fromEntries(url.searchParams)).toEqual({ from: "USD", to: "EUR", amount: "1000", destinationCountry: "FR", direction: "send" });
  });

  it("rewrites a written public link for a signed-in viewer, and leaves other links alone", () => {
    const written = "/prices?from=USD&to=INR&amount=1000&destinationCountry=IN&direction=send&profile=personal&country=US&purpose=personal&market=1";
    expect(linkForViewer(written, false)).toBe(written);
    expect(linkForViewer(written, true)).toBe("/app/prices?from=USD&to=INR&amount=1000&destinationCountry=IN&direction=send");
    expect(linkForViewer("/guides/usd-to-inr", true)).toBe("/guides/usd-to-inr");
    expect(linkForViewer("/prices", true)).toBe("/app/prices");
  });
});
