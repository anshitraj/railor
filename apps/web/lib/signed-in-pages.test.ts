import { readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";
import { describe, expect, it } from "vitest";

/*
 * The /app layout redirects a signed-out visitor, but Next renders the page beside the layout, so a page that
 * does not check for itself still sends its data in the response.
 */
const root = join(__dirname, "..", "app", "app");
const pages = readdirSync(root, { recursive: true, encoding: "utf8" })
  .map((file) => file.replaceAll("\\", "/"))
  .filter((file) => file === "page.tsx" || file.endsWith("/page.tsx"));

const OWN_CHECK = /requireSignedIn\(|requirePageSession\(|requireSession\(|getSession\(|loadDeveloperData\(|redirect\(/;
/** Pages that show the same provider data to every account, so nothing else in them would stop a stranger. */
const SHARED_DATA = ["changes/page.tsx", "compare/page.tsx", "connectors/page.tsx", "providers/[slug]/page.tsx"];

/** Awaiting the route's own params or search params reads the URL and loads nothing. */
const URL_INPUT = /^await (searchParams|params)\b/;

const read = (file: string) => readFileSync(join(root, file), "utf8").replaceAll("\r\n", "\n");

describe("signed-in pages", () => {
  it("each page checks the visitor itself", () => {
    const unchecked = pages.filter((file) => !OWN_CHECK.test(read(file)));
    expect(unchecked.map((file) => relative(".", file))).toEqual([]);
  });

  it.each(SHARED_DATA)("%s asks for sign-in before it loads anything", (file) => {
    const source = read(file);
    const body = source.slice(source.indexOf("export default async function"));
    // Reading the request's own URL params loads no data, so it may come before the sign-in check.
    const awaits = body.split("\n").map((line) => line.trim()).filter((line) => line.includes("await "));
    const firstLoad = awaits.map((line) => line.slice(line.indexOf("await "))).find((line) => !URL_INPUT.test(line));
    expect(firstLoad).toMatch(/^await requireSignedIn\(/);
  });
});
