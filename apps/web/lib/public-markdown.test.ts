import { describe, expect, it } from "vitest";
import { DOCS_PAGES } from "../components/docs/docs-nav";
import { GET as indexText } from "../app/llms.txt/route";
import { GET as aliasText } from "../app/llmsa.txt/route";
import { GET as fullText } from "../app/llms-full.txt/route";
import { GET } from "../app/markdown/[...path]/route";
import { COUNTRY_SEO_PAGES } from "./country-seo";
import { GUIDES } from "./guides/catalog";
import { GUIDE_CONTENT } from "./guides/content";
import { markdownCatalog, markdownIndex, renderDocument } from "./public-markdown";
import { absoluteUrl, isPrivatePath, markdownPath, pageMetadata } from "./seo";
import { SEO_PAGES } from "./seo-pages";
import { PRICING_SUMMARY } from "./pricing-answers";

const read = (key: string) => GET(new Request(absoluteUrl(key)), { params: Promise.resolve({ path: key.split("/").slice(2) }) });

describe("Railor public Markdown", () => {
  it("lists only canonical public documents and renders every alternate", async () => {
    const index = markdownIndex();
    expect(markdownCatalog.size).toBe(5 + DOCS_PAGES.length + SEO_PAGES.length + COUNTRY_SEO_PAGES.length + GUIDES.length);
    for (const [key, doc] of markdownCatalog) {
      expect(isPrivatePath(doc.path)).toBe(false);
      expect(index).toContain(absoluteUrl(key));
      const response = await read(key);
      expect(response.status).toBe(200);
      expect(response.headers.get("content-type")).toContain("text/markdown");
      expect(response.headers.get("link")).toBe(`<${absoluteUrl(doc.path)}>; rel="canonical"`);
      const body = await response.text();
      expect(body).toContain(doc.title);
      expect(body).not.toMatch(/\]\(\/|\bundefined\b|\[object Object\]/);
    }
  });

  it("exposes every docs page to agents through both indexes and the alias", async () => {
    const index = await indexText().text();
    const full = await fullText().text();
    expect(await aliasText().text()).toBe(index);
    for (const { href } of DOCS_PAGES) {
      const key = markdownPath(href);
      expect(markdownCatalog.get(key)?.path).toBe(href);
      expect(index).toContain(absoluteUrl(key));
      expect(full).toContain(absoluteUrl(key));
    }
  });

  it("preserves documentation, route parameters, questions and sources", () => {
    for (const guide of GUIDES) {
      const content = GUIDE_CONTENT[guide.slug]!;
      const md = renderDocument(markdownCatalog.get(markdownPath("/guides/" + guide.slug))!);
      expect(md).toContain(guide.updated);
      for (const section of content.sections) expect(md).toContain(section.heading);
      for (const item of content.faq) expect(md).toContain(item.q);
      for (const source of content.sources ?? []) expect(md).toContain(source.url);
    }
    expect(renderDocument(markdownCatalog.get("/markdown/send-money/india.md")!)).toContain("destinationCountry=IN");
    expect(renderDocument(markdownCatalog.get("/markdown/pricing.md")!)).toContain(PRICING_SUMMARY);
    expect(renderDocument(markdownCatalog.get("/markdown/money-transfer-comparison-api.md")!)).not.toContain("$0.005");
  });

  it("never reflects a missing, private or arbitrary input path", async () => {
    for (const key of ["/markdown/admin.md", "/markdown/login.md", "/markdown/../app.md", "/markdown/no-such-guide.md", "/markdown/https://example.com"]) {
      expect((await read(key)).status).toBe(404);
    }
    const meta = pageMetadata({ title: "Pricing", description: "Plans", path: "/pricing", markdown: true });
    expect(meta.alternates?.types?.["text/markdown"]).toBe(absoluteUrl("/markdown/pricing.md"));
    expect((await read("/markdown/index.md")).status).toBe(200);
  });
});
