import { NextRequest } from "next/server";
import { describe, expect, it } from "vitest";
import { middleware } from "../middleware";
import {
  AI_BOT_ROBOTS_NAMES,
  SCRAPER_ROBOTS_NAMES,
  isBlockedCrawler,
  isBrowserOnlyPath,
  isSameSiteBrowserRequest,
} from "./bot-guard";
import robots from "../app/robots";

const get = (path: string, headers: Record<string, string> = {}) => middleware(new NextRequest(`https://www.example.com${path}`, { headers }));

describe("crawler refusal", () => {
  it("refuses SEO harvesters, data resellers and scraping tools by their announced user agent", () => {
    for (const ua of [
      "Mozilla/5.0 (compatible; AhrefsBot/7.0)", "Mozilla/5.0 (compatible; SemrushBot/7~bl)", "omgili/0.5 +http://omgili.com",
      "Scrapy/2.11 (+https://scrapy.org)",
    ]) expect(isBlockedCrawler(ua), ua).toBe(true);
  });
  it("lets every AI bot read public pages, training crawlers included, while /api/prices stays protected", () => {
    for (const token of AI_BOT_ROBOTS_NAMES) {
      const ua = `Mozilla/5.0 (compatible; ${token}/1.0)`;
      expect(isBlockedCrawler(ua), ua).toBe(false);
      for (const path of ["/", "/prices", "/guides/how-to-send-money-abroad", "/coverage", "/llms.txt", "/llms-full.txt", "/docs/pricing"]) {
        expect(get(path, { "user-agent": ua }).status, `${ua} ${path}`).toBe(200);
      }
      expect(get("/api/prices?from=USD&to=INR&amount=1000", { "user-agent": ua }).status, ua).toBe(403);
    }
  });
  it("lets search engines, link previews and ordinary browsers through", () => {
    for (const ua of [
      "Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)", "Mozilla/5.0 (compatible; bingbot/2.0; +http://www.bing.com/bingbot.htm)",
      "facebookexternalhit/1.1", "Twitterbot/1.0", "LinkedInBot/1.0", "Slackbot-LinkExpanding 1.0",
      "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Safari/537.36", "",
    ]) expect(isBlockedCrawler(ua), ua).toBe(false);
  });
  it("answers a blocked crawler with 403 on pages and APIs, but still serves robots.txt", () => {
    for (const bot of ["Mozilla/5.0 (compatible; AhrefsBot/7.0)", "Scrapy/2.11"]) {
      const ua = { "user-agent": bot };
      expect(get("/", ua).status, bot).toBe(403);
      expect(get("/prices?from=USD&to=INR", ua).status, bot).toBe(403);
      expect(get("/api/prices?from=USD&to=INR&amount=1", ua).status, bot).toBe(403);
      expect(get("/robots.txt", ua).status, bot).toBe(200);
    }
  });
  it("welcomes AI bots in robots.txt and refuses only harvesters", () => {
    const rules = robots().rules as Array<{ userAgent: string | string[]; disallow?: string | string[]; allow?: string }>;
    const ai = rules.find((rule) => Array.isArray(rule.userAgent) && rule.userAgent.includes("GPTBot"))!;
    expect(ai.allow).toBe("/");
    const refused = rules.filter((rule) => rule.disallow === "/").flatMap((rule) => rule.userAgent);
    expect(refused).toEqual([...SCRAPER_ROBOTS_NAMES]);
    for (const token of AI_BOT_ROBOTS_NAMES) {
      expect(ai.userAgent).toContain(token);
      expect(refused).not.toContain(token);
    }
    expect(rules.find((rule) => rule.userAgent === "*")?.allow).toBe("/");
  });
});

describe("browser-only data endpoints", () => {
  const host = "www.example.com";
  it("covers the price, country, stablecoin, search and alert endpoints only", () => {
    for (const path of ["/api/prices", "/api/prices/history", "/api/countries/IN", "/api/stablecoin", "/api/stablecoin/swap", "/api/search", "/api/provider-alerts"]) expect(isBrowserOnlyPath(path), path).toBe(true);
    for (const path of ["/api/health/ready", "/api/mcp", "/v1/prices", "/api/internal/provider-news", "/api/webhooks/dodo", "/api/logos/wise", "/api/connector/poll", "/api/search/other", "/prices"]) expect(isBrowserOnlyPath(path), path).toBe(false);
  });
  it("accepts what a page of this site sends and refuses a bare script", () => {
    const h = (init: Record<string, string>) => new Headers(init);
    expect(isSameSiteBrowserRequest(h({ "sec-fetch-site": "same-origin" }), [host])).toBe(true);
    expect(isSameSiteBrowserRequest(h({ "sec-fetch-site": "same-site" }), [host])).toBe(true);
    expect(isSameSiteBrowserRequest(h({ "sec-fetch-site": "cross-site" }), [host])).toBe(false);
    expect(isSameSiteBrowserRequest(h({ "sec-fetch-site": "none" }), [host])).toBe(false);
    expect(isSameSiteBrowserRequest(h({}), [host])).toBe(false);
    // Older browsers send the page instead.
    expect(isSameSiteBrowserRequest(h({ referer: "https://www.example.com/prices?from=USD" }), [host])).toBe(true);
    expect(isSameSiteBrowserRequest(h({ origin: "https://www.example.com" }), [host])).toBe(true);
    expect(isSameSiteBrowserRequest(h({ referer: "https://evil.example.net/" }), [host])).toBe(false);
    expect(isSameSiteBrowserRequest(h({ referer: "not a url" }), [host])).toBe(false);
  });
  it("is enforced in middleware: a script gets 403, the site's own fetch passes, other routes are untouched", async () => {
    const blocked = get("/api/prices?from=USD&to=INR&amount=1000", { "user-agent": "python-requests/2.31" });
    expect(blocked.status).toBe(403);
    expect(await blocked.json()).toMatchObject({ error: "browser_only" });
    expect(get("/api/countries/IN", { "user-agent": "curl/8.5.0" }).status).toBe(403);
    expect(get("/api/prices?from=USD&to=INR&amount=1000", { "sec-fetch-site": "same-origin", "user-agent": "Mozilla/5.0 Chrome/130" }).status).toBe(200);
    expect(get("/api/prices?from=USD&to=INR&amount=1000", { referer: "https://www.example.com/prices", "user-agent": "Mozilla/5.0 Safari/15" }).status).toBe(200);
    // Scripts that are meant to call these: the API with a bearer key, health checks, cron, webhooks.
    expect(get("/v1/prices", { authorization: "Bearer k", "user-agent": "curl/8.5.0" }).status).toBe(200);
    expect(get("/api/health/live", { "user-agent": "curl/8.5.0" }).status).toBe(200);
    expect(get("/api/internal/provider-news", { authorization: "Bearer k", "user-agent": "curl/8.5.0" }).status).toBe(200);
  });
});
