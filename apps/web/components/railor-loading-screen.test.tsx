import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { RailorLoadingScreen } from "./railor-loading-screen";

describe("RailorLoadingScreen", () => {
  it("renders the Railor mark, full logo, accessible status role, title, step, and unique currency chips", () => {
    for (const variant of ["overlay", "inline", "page"] as const) {
      const html = renderToStaticMarkup(
        <RailorLoadingScreen
          variant={variant}
          title="Checking USD → INR prices"
          steps={["Reading live mid-market rates", "Checking provider fees"]}
          currencies={["usd", "INR", "USD"]}
        />,
      );

      expect(html).toContain('role="status"');
      expect(html).toContain('aria-live="polite"');
      expect(html).toContain("/brand/railor-r.png");
      expect(html).toContain("/brand/railor-logo.png");
      expect(html).toContain('alt="Railor"');
      expect(html).toContain("Checking USD → INR prices");
      expect(html).toContain("Reading live mid-market rates");
      // Unique deduplicated currency chips
      expect(html.match(/>USD</g)).toHaveLength(1);
      expect(html.match(/>INR</g)).toHaveLength(1);
    }
  });

  it("supports compact and non-orbiter modes without breaking accessible branding", () => {
    const html = renderToStaticMarkup(
      <RailorLoadingScreen
        variant="inline"
        compact
        showOrbiters={false}
        title="Loading recorded rates"
        steps={["Reading daily series"]}
      />,
    );

    expect(html).toContain("data-compact");
    expect(html).toContain("data-no-orbiters");
    expect(html).toContain("/brand/railor-r.png");
    expect(html).toContain("/brand/railor-logo.png");
    expect(html).toContain("Loading recorded rates");
    expect(html).toContain("Reading daily series");
  });
});
