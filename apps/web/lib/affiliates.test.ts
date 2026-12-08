import { readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { checkPartnerLink, partnerHref } from "./affiliates";

describe("partner links", () => {
  it("keeps only https links to a real host", () => {
    expect(checkPartnerLink("  https://wise.prf.hn/click/camref:abc123  ")).toBe("https://wise.prf.hn/click/camref:abc123");
    expect(checkPartnerLink("https://prf.hn/click/camref:abc/destination:{url}")).toBeTruthy();
    for (const bad of [
      "", "http://wise.com/ref", "javascript:alert(1)", "//evil.example", "https://user:pass@wise.com", "https://localhost/ref",
      "https://wise.com/a b", "https://{url}/ref", "https://wise.com.{url}", "https://prf.hn/{url}/{url}",
    ]) expect(checkPartnerLink(bad), bad).toBeNull();
  });

  it("carries the visitor's page only where the programme asks for it", () => {
    const page = "https://wise.com/gb/currency-converter/usd-to-inr-rate?amount=1000";
    expect(partnerHref("https://prf.hn/click/destination:{url}", page)).toBe(`https://prf.hn/click/destination:${encodeURIComponent(page)}`);
    expect(partnerHref("https://wise.com/invite/abc", page)).toBe("https://wise.com/invite/abc");
  });
});

describe("what Railor earns never touches what it shows", () => {
  const web = fileURLToPath(new URL("..", import.meta.url));
  const roots = ["app", "components", "lib", "../../packages/core/src"].map((dir) => join(web, dir));
  const sources = (dir: string): string[] =>
    readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
      if (entry.name === "node_modules" || entry.name.startsWith(".")) return [];
      const path = join(dir, entry.name);
      if (entry.isDirectory()) return sources(path);
      return /\.(ts|tsx)$/.test(entry.name) && !/\.test\.tsx?$/.test(entry.name) ? [path] : [];
    });

  it("is read only by the redirect page and its operator screen", () => {
    const importers = roots
      .flatMap(sources)
      .filter((path) => /from\s+["'][^"']*\/affiliates["']|import\(\s*["'][^"']*\/affiliates["']/.test(readFileSync(path, "utf8")))
      .map((path) => relative(web, path).replaceAll("\\", "/"))
      .sort();
    expect(importers).toEqual(["app/admin/affiliates/actions.ts", "app/admin/affiliates/page.tsx", "app/go/[slug]/page.tsx"]);
  });
});
