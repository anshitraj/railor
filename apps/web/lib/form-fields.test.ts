import { readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const web = fileURLToPath(new URL("..", import.meta.url));
const pages = (dir: string): string[] => readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
  if (entry.name === "node_modules" || entry.name.startsWith(".")) return [];
  const path = join(dir, entry.name);
  return entry.isDirectory() ? pages(path) : entry.name.endsWith(".tsx") ? [path] : [];
});

describe("forms whose buttons say what to do", () => {
  // <input name="id"> replaces form.id. React then ties the pressed button's value to a form that does not exist,
  // so the server action never learns which button it was.
  it("have no field named id", () => {
    const forms = ["app", "components"].flatMap((dir) => pages(join(web, dir))).flatMap((path) =>
      [...readFileSync(path, "utf8").matchAll(/<form\b[\s\S]*?<\/form>/g)].map(([form]) => ({ path: relative(web, path), form })));
    const named = forms.filter(({ form }) => /<button\b[^>]*\sname=/.test(form));
    expect(named.length).toBeGreaterThan(0);
    expect(named.filter(({ form }) => /<input\b[^>]*\sname="id"/.test(form)).map(({ path }) => path)).toEqual([]);
  });
});
