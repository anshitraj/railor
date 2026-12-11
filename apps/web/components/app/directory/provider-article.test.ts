import { beforeEach, describe, expect, it, vi } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";

vi.mock("server-only", () => ({}));

vi.mock("@railor/core", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@railor/core")>();
  return {
    ...actual,
    loadProviderSummaries: () => Promise.reject(new Error("DB offline in unit test")),
    loadProviderBySlug: () => Promise.reject(new Error("DB offline in unit test")),
  };
});

import { loadDirectoryProviderBySlug } from "../../../lib/provider-directory-catalog";
import type { DirectoryDetailRecord } from "../../../lib/provider-directory-types";
import { buildProviderArticle, stripRawUrlsFromText, type ProviderArticle } from "./provider-article";
import { ProviderFlowDiagram } from "./provider-flow-diagram";

const EMOJI = /\p{Extended_Pictographic}/u;
const RAW_URL = /https?:\/\//i;

async function recordFor(slug: string): Promise<DirectoryDetailRecord> {
  const result = await loadDirectoryProviderBySlug(slug);
  if (!result) throw new Error(`No directory record for ${slug}`);
  return result.record;
}

/** Every piece of prose a reader sees in the article body. */
function bodyText(article: ProviderArticle): string[] {
  return [
    article.headline,
    article.metaLine,
    ...article.paragraphs.flatMap((p) => [p.leadBold ?? "", p.text]),
    ...article.keyBullets.flatMap((b) => [b.label, b.text]),
    ...article.extraPricingNotes.flatMap((p) => [p.leadBold ?? "", p.text]),
  ].filter(Boolean);
}

function words(text: string): Set<string> {
  return new Set(text.toLowerCase().replace(/[^a-z0-9% ]+/g, " ").split(/\s+/).filter((w) => w.length > 2));
}

beforeEach(() => vi.clearAllMocks());

describe("stripRawUrlsFromText", () => {
  it("removes raw URLs and trailing date annotations, returning the extracted URLs", () => {
    const { clean, urls } = stripRawUrlsFromText(
      "GST included and free automatic FIRA: https://www.infinityapp.in/blog/foo (2026-09-10).",
    );
    expect(clean).not.toMatch(RAW_URL);
    expect(clean).not.toContain("2026-09-10");
    expect(clean).toContain("GST included");
    expect(urls).toEqual(["https://www.infinityapp.in/blog/foo"]);
  });

  it("leaves text without URLs untouched", () => {
    const { clean, urls } = stripRawUrlsFromText("Free bank-issued FIRA for eligible payments.");
    expect(clean).toBe("Free bank-issued FIRA for eligible payments.");
    expect(urls).toEqual([]);
  });
});

describe("buildProviderArticle on real directory records", () => {
  const archetypes = ["infinity", "dashx", "wise", "kraken", "coinbase", "circle", "dodo-payments"];

  it.each(archetypes)("%s reads cleanly: no raw URLs, no emojis, non-empty headline and diagram", async (slug) => {
    const article = buildProviderArticle(await recordFor(slug));
    const text = bodyText(article);

    expect(article.headline.length).toBeGreaterThan(10);
    expect(article.headline.length).toBeLessThanOrEqual(140);
    expect(article.paragraphs.length).toBeGreaterThan(0);
    for (const line of text) {
      expect(line, `${slug}: ${line}`).not.toMatch(RAW_URL);
      expect(EMOJI.test(line), `${slug}: ${line}`).toBe(false);
    }
    expect(article.diagram.caption.length).toBeGreaterThan(0);
    expect(article.diagram.source.title.length).toBeGreaterThan(0);
    expect(article.diagram.destination.title.length).toBeGreaterThan(0);
    expect(article.keyBullets.length).toBeLessThanOrEqual(7);
  });

  it.each(archetypes)("%s does not repeat the same sentence across paragraphs and bullets", async (slug) => {
    const article = buildProviderArticle(await recordFor(slug));
    const items = [
      ...article.paragraphs.map((p) => p.text),
      ...article.keyBullets.map((b) => b.text),
      ...article.extraPricingNotes.map((p) => p.text),
    ];
    for (let i = 0; i < items.length; i += 1) {
      for (let j = i + 1; j < items.length; j += 1) {
        const a = words(items[i] ?? "");
        const b = words(items[j] ?? "");
        const smaller = Math.min(a.size, b.size);
        if (smaller < 5) continue;
        const shared = [...a].filter((w) => b.has(w)).length;
        expect(shared / smaller, `${slug}: "${items[i]}" vs "${items[j]}"`).toBeLessThan(0.85);
      }
    }
  });

  it("citations are numbered 1..N without gaps and every cited number exists", async () => {
    const article = buildProviderArticle(await recordFor("infinity"));
    article.citations.forEach((c, index) => expect(c.refNum).toBe(index + 1));
    const known = new Set(article.citations.map((c) => c.refNum));
    const cited = [
      ...article.paragraphs.flatMap((p) => p.citationNums),
      ...article.keyBullets.flatMap((b) => b.citationNums),
      ...article.extraPricingNotes.flatMap((p) => p.citationNums),
    ];
    for (const n of cited) expect(known.has(n)).toBe(true);
    expect(article.topResources.length).toBeLessThanOrEqual(6);
  });

  it("keeps partial published schedules honest by preserving the missing items", async () => {
    const partial = await recordFor("refrens");
    const withMissing = partial.publishedSchedules.filter((s) => s.partial && s.missing.length > 0);
    expect(withMissing.length).toBeGreaterThan(0);
    const article = buildProviderArticle(partial);
    expect(article.partialNotices.length).toBeGreaterThan(0);
    const noticed = article.partialNotices.flatMap((n) => n.missing);
    for (const item of withMissing[0]?.missing ?? []) expect(noticed).toContain(item);
  });

  it("builds a stablecoin-aware diagram for an exchange and an INR diagram for an export account", async () => {
    const exchange = buildProviderArticle(await recordFor("kraken"));
    expect(exchange.diagram.basisLabel.length).toBeGreaterThan(0);
    const inr = buildProviderArticle(await recordFor("infinity"));
    const codes = [...inr.diagram.source.currencies, ...inr.diagram.destination.currencies];
    expect(codes).toContain("INR");
  });
});

describe("ProviderFlowDiagram", () => {
  it("renders the three steps with the provider name, a source link and no emojis", async () => {
    const record = await recordFor("infinity");
    const article = buildProviderArticle(record);
    const html = renderToStaticMarkup(
      createElement(ProviderFlowDiagram, {
        slug: record.slug,
        name: record.name,
        hasWordmark: record.hasWordmark,
        spec: article.diagram,
      }),
    );
    const plain = html.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");
    expect(plain).toContain(record.name);
    expect(plain).toContain(article.diagram.source.title);
    expect(plain).toContain(article.diagram.destination.title);
    expect(EMOJI.test(plain)).toBe(false);
    if (article.diagram.sourceRef) expect(html).toContain(article.diagram.sourceRef.url.replace(/&/g, "&amp;"));
  });
});
