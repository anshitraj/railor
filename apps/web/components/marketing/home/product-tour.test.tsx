import { existsSync } from "node:fs";
import { join } from "node:path";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";
import { WhyRailor } from "./why-railor";
import { HowItWorks } from "./how-it-works";
import { GuidesSection } from "../guides/home-guides";
import { guideBySlug } from "../../../lib/guides/catalog";

const publicDir = join(__dirname, "../../../public");

it("opens with the original comparison and leaves the videos unloaded", () => {
  const html = renderToStaticMarkup(<WhyRailor signedIn />);
  expect(html.match(/role="tab"/g)).toHaveLength(8);
  expect(html).toContain("01 / 08");
  expect(html).toContain("One comparison");
  expect(html).toContain('href="/app/compare"');
  expect(html).not.toContain(".mp4");
  for (const product of ["metabolic", "pay", "invoice", "intelligence", "monitor", "payroll", "api"]) {
    expect(html).toContain(`id="product-${product}"`);
    for (const ext of ["jpg", "mp4"]) {
      expect(existsSync(join(publicDir, "video/products", product + "." + ext))).toBe(true);
    }
  }
});

it("keeps the invite-only demo out of the public tour and static files", () => {
  for (const signedIn of [true, false]) {
    expect(renderToStaticMarkup(<WhyRailor signedIn={signedIn} />)).not.toMatch(/sunday|invite only/i);
  }
  for (const ext of ["jpg", "mp4"]) {
    expect(existsSync(join(publicDir, "video/products/sunday." + ext))).toBe(false);
  }
});

it("shows the three step posters before scrolling, without fetching the films", () => {
  const html = renderToStaticMarkup(<HowItWorks />);
  expect(html.match(/preload="none"/g)).toHaveLength(3);
  expect(html).not.toContain(".mp4");
});

it("links the four featured stories to real guides with local artwork", () => {
  const html = renderToStaticMarkup(<GuidesSection />);
  const links = [...html.matchAll(/href="\/guides\/([^"]+)"/g)];
  expect(links).toHaveLength(4);
  for (const [, slug] of links) expect(guideBySlug(slug!)).toBeDefined();
  const images = [...html.matchAll(/src="(\/images\/guides\/home-[^"]+)"/g)];
  expect(images).toHaveLength(4);
  for (const [, file] of images) expect(existsSync(join(publicDir, file!))).toBe(true);
});
