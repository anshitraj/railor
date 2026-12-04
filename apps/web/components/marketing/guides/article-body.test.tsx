import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { ArticleFaq, ArticleSections, ArticleSources, RichText } from "./article-body";
import { GUIDE_CONTENT } from "../../../lib/guides/content";

describe("guide editorial renderer", () => {
  it("renders bold, italic, inline code, internal links, and safe https links without XSS", () => {
    const html = renderToStaticMarkup(
      <RichText
        text="Check **Wise** vs *banks* using `IFSC` on [Railor](/prices) or [RBI](https://www.rbi.org.in/) and ignore [bad](javascript:alert(1))."
        signedIn={true}
      />,
    );
    expect(html).toContain("<strong>Wise</strong>");
    expect(html).toContain("<em>banks</em>");
    expect(html).toContain("<code");
    expect(html).toContain("IFSC</code>");
    expect(html).toContain('href="/app/prices"');
    expect(html).toContain('href="https://www.rbi.org.in/"');
    expect(html).toContain('rel="noreferrer noopener"');
    expect(html).not.toContain('href="javascript:');
  });

  it("renders chapters, takeaways, Remotion video cards, visual figures, numbered steps, FAQs, and official sources", () => {
    const guide = GUIDE_CONTENT["how-to-send-money-abroad"]!;
    const html = renderToStaticMarkup(
      <>
        <ArticleSections content={guide} signedIn={false} />
        <ArticleFaq faq={guide.faq} signedIn={false} />
        <ArticleSources sources={guide.sources} />
      </>,
    );
    expect(html).toContain("Key takeaways");
    expect(html).toContain("Chapter 01");
    expect(html).toContain("<video");
    expect(html).toContain("/video/why-railor/why-cost.jpg");
    expect(html).toContain("/images/railor-hero-editorial-v2.png");
    expect(html).toContain("Your 5-step Railor workflow");
    expect(html).toContain("Official sources");
    expect(html).not.toContain("**");
  });
});
