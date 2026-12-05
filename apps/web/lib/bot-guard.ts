/**
 * Keeps Railor's curated prices and provider data from being harvested in bulk,
 * while letting AI search & live-browse bots discover and cite Railor's public pages.
 *
 * Three cheap layers, each honest about what it stops:
 *
 *  1. Model-training crawlers and bulk scrapers that announce themselves (GPTBot,
 *     ClaudeBot, CCBot, Bytespider, SEO harvesters…) are refused outright. AI search
 *     and live user-triggered retrieval bots (OAI-SearchBot, ChatGPT-User,
 *     Claude-SearchBot, Claude-User, PerplexityBot, Perplexity-User) plus traditional
 *     search engines and link-preview bots (Googlebot, Bingbot, Twitterbot…) are
 *     allowed on public pages.
 *  2. The data endpoints behind the price page answer a browser on this site,
 *     not a script or crawler. Browsers send `Sec-Fetch-Site` (or an Origin/Referer) with
 *     every request their pages make; curl, bots, and HTTP libraries do not.
 *  3. The real controls for a determined scraper are Vercel's Firewall
 *     (rate limits, bot protection) and not putting the curated data in a public
 *     repository.
 *
 * Edge-safe on purpose: middleware imports this, so it has no Node or server-only
 * imports.
 */

/** User-agent substrings (lower case) of AI search and live-citation bots allowed on public pages. */
export const AI_SEARCH_BOT_AGENTS = [
  "oai-searchbot",
  "chatgpt-user",
  "claude-searchbot",
  "claude-user",
  "perplexitybot",
  "perplexity-user",
] as const;

/** Robots.txt tokens for AI search and live-citation bots allowed on public pages. */
export const AI_SEARCH_BOT_ROBOTS_NAMES = [
  "OAI-SearchBot",
  "ChatGPT-User",
  "Claude-SearchBot",
  "Claude-User",
  "PerplexityBot",
  "Perplexity-User",
] as const;

/** User-agent substrings (lower case) of crawlers that train models, resell data or harvest SEO data. */
export const AI_CRAWLER_AGENTS = [
  "gptbot", "claudebot", "claude-web", "anthropic-ai",
  "ccbot", "bytespider", "amazonbot", "meta-externalagent", "meta-externalfetcher",
  "cohere-ai", "cohere-training-data-crawler", "diffbot", "imagesiftbot", "omgili", "timpibot", "velenpublicwebcrawler",
  "webzio", "youbot", "ai2bot", "duckassistbot", "mistralai-user", "petalbot", "semrushbot", "ahrefsbot", "mj12bot",
  "dotbot", "dataforseobot", "blexbot", "barkrowler", "seekport", "scrapy", "bright data", "brightdata", "apify",
] as const;

/** Robots tokens that never appear as a user agent (the crawl runs under another name) but robots.txt can still refuse. */
export const ROBOTS_ONLY_TOKENS = ["Google-Extended", "Applebot-Extended", "FacebookBot", "GoogleOther", "Omgilibot"] as const;

/** The robots.txt names for blocked training/scraping crawlers above, as their operators publish them. */
export const AI_CRAWLER_ROBOTS_NAMES = [
  "GPTBot", "ClaudeBot", "Claude-Web", "anthropic-ai",
  "CCBot", "Bytespider", "Amazonbot", "meta-externalagent", "meta-externalfetcher",
  "cohere-ai", "cohere-training-data-crawler", "Diffbot", "ImagesiftBot", "Omgili", "Timpibot", "VelenPublicWebCrawler",
  "Webzio", "YouBot", "AI2Bot", "DuckAssistBot", "MistralAI-User", "PetalBot", "SemrushBot", "AhrefsBot", "MJ12bot",
  "DotBot", "DataForSeoBot", "BLEXBot", "Barkrowler", "SeekportBot", ...ROBOTS_ONLY_TOKENS,
] as const;

export function isBlockedCrawler(userAgent: string | null | undefined): boolean {
  const ua = (userAgent ?? "").toLowerCase();
  return Boolean(ua) && AI_CRAWLER_AGENTS.some((token) => ua.includes(token));
}

/** Endpoints that return Railor's data to the pages of this site. Only a browser on this site may call them. */
const BROWSER_ONLY = [/^\/api\/prices(\/|$)/, /^\/api\/countries(\/|$)/, /^\/api\/stablecoin(\/|$)/, /^\/api\/search$/, /^\/api\/provider-alerts$/];

export function isBrowserOnlyPath(pathname: string): boolean {
  return BROWSER_ONLY.some((pattern) => pattern.test(pathname));
}

/** Did this request come from a page of this site (a browser's own fetch), rather than a script? */
export function isSameSiteBrowserRequest(headers: Pick<Headers, "get">, hosts: Array<string | null | undefined>): boolean {
  const site = headers.get("sec-fetch-site");
  if (site) return site === "same-origin" || site === "same-site";
  // Browsers too old to send Fetch Metadata still send the page that made the request.
  const from = headers.get("origin") ?? headers.get("referer");
  if (!from) return false;
  try {
    const host = new URL(from).host;
    return hosts.some((candidate) => Boolean(candidate) && candidate!.toLowerCase() === host.toLowerCase());
  } catch { return false; }
}
