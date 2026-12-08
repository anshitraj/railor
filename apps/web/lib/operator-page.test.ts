import { readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const admin = join(fileURLToPath(new URL("..", import.meta.url)), "app", "admin");
const pages = (dir: string): string[] =>
  readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return pages(path);
    return entry.name === "page.tsx" ? [path] : [];
  });

describe("operator pages", () => {
  // The layout cannot protect a page's data, so each page has to check before it reads anything.
  it("checks for an operator as the first thing every admin page does", () => {
    const unguarded = pages(admin)
      .map((path) => ({ name: relative(admin, path).replaceAll("\\", "/"), source: readFileSync(path, "utf8").replaceAll("\r\n", "\n") }))
      .filter(({ name }) => name !== "login/page.tsx")
      .filter(({ source }) => !/export default async function [^\n]*\{\n  if \(!\(await isOperatorRequest\(\)\)\) return null;\n/.test(source))
      .map(({ name }) => name);
    expect(unguarded).toEqual([]);
  });
});
