import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { TransferQuestions } from "../components/marketing/tools/transfer-questions";
import { agentGuidanceLines } from "./agent-discovery";
import { linkedComparison } from "./comparison-routes";
import { validRoute } from "./fx-insights";
import { priceQuery } from "./provider-quote";
import { markdownCatalog, renderDocument } from "./public-markdown";
import { absoluteUrl, markdownPath } from "./seo";
import { SEO_PAGES } from "./seo-pages";
import { faqJsonLd } from "./seo-schema";
import { compareQuestions, conversionQuestions, gatewayQuestions, providerQuestions } from "./transfer-questions";

const sets = [providerQuestions, compareQuestions, conversionQuestions, gatewayQuestions];
const questions = sets.flat();

describe("Transfer questions and public tools", () => {
  it("renders each answer once in the page and once in the matching FAQ schema", () => {
    expect(new Set(questions.map(item => item.q)).size).toBe(questions.length);
    expect(questions.length).toBeGreaterThanOrEqual(19);
    for (const items of sets) {
      const html = renderToStaticMarkup(<TransferQuestions title="Test questions" questions={items} />);
      const schema = faqJsonLd(items);
      expect(html.match(/<details\b/g)).toHaveLength(items.length);
      expect(html.match(/application\/ld\+json/g)).toHaveLength(1);
      for (const [i, item] of items.entries()) {
        expect(schema.mainEntity[i]).toMatchObject({ name: item.q, acceptedAnswer: { text: item.a } });
        expect(html).toContain(item.action.href.replaceAll("&", "&amp;"));
      }
    }
  });

  it("links to a real public tool or guide and preserves each example's transfer context", () => {
    const paths = new Set(["/prices", "/tools/compare", "/tools/currency-converter", "/tools/fx-monitor",
      ...SEO_PAGES.map(page => page.path)]);
    for (const { action } of questions) {
      const url = new URL(action.href, "https://example.test/");
      expect(url.origin).toBe("https://example.test");
      expect(paths.has(url.pathname), action.href).toBe(true);
      const { from, to, amount, ...params } = Object.fromEntries(url.searchParams);
      if (!amount || !from || !to) continue;
      if (url.pathname === "/tools/currency-converter") {
        expect(validRoute({ from, to, amount: Number(amount) })).toBe(true);
      } else {
        const input = linkedComparison([], { from, to, amount, ...params });
        const query = new URLSearchParams(priceQuery(input)!);
        for (const key of ["from", "to", "amount", "profile", "direction"]) {
          if (url.searchParams.has(key)) expect(query.get(key)).toBe(url.searchParams.get(key));
        }
      }
    }
  });

  it("keeps the provider guide, public Markdown and discovery answers consistent", () => {
    const document = renderDocument(markdownCatalog.get(markdownPath("/compare-payment-providers"))!);
    const guidance = agentGuidanceLines().join("\n");
    for (const { q } of questions) expect(guidance).toContain(q);
    expect(guidance).toContain("/api/mcp/public");
    for (const { q, a, action } of providerQuestions) {
      expect(document).toContain(q);
      expect(document).toContain(a);
      expect(document).toContain(absoluteUrl(action.href));
      expect(guidance).toContain(q);
    }
  });
});
