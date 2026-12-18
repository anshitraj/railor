import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { DOCS_PAGES, searchDocs } from "./docs-nav";

describe("Railor documentation", () => {
  it("keeps navigation, search anchors and the sitemap aligned with published pages", () => {
    const sitemap = readFileSync("app/sitemap.ts", "utf8");
    const paths = DOCS_PAGES.map(page => page.href);
    expect(new Set(paths).size).toBe(paths.length);
    for (const page of DOCS_PAGES) {
      const file = join("app", "(documentation)", page.href, "page.tsx");
      expect(existsSync(file), file).toBe(true);
      expect(sitemap).toContain('"' + page.href + '"');
      const body = readFileSync(file, "utf8");
      for (const id of Object.keys(page.topics ?? {})) {
        expect(body, page.href + "#" + id).toContain('id="' + id + '"');
      }
    }
  });

  it("finds specific tasks by keyword, ignoring case and extra spaces", () => {
    expect(searchDocs("   WEBHOOK  ")[0]?.href).toBe("/docs/payments#webhooks");
    expect(searchDocs("rate alert").some(page => page.href === "/docs/saved#alerts")).toBe(true);
    expect(searchDocs("API  key").some(page => page.href === "/docs/keys")).toBe(true);
    expect(searchDocs("no-such-feature")).toHaveLength(0);
  });
});
