/**
 * Lets every AI assistant and AI company crawler read Railor's public pages, while
 * keeping scripts off the live price endpoints and bulk harvesters off the site.
 *
 * Three cheap layers, each honest about what it stops:
 *
 *  1. SEO harvesters, data resellers and scraping tools that announce themselves
 *     (AhrefsBot, Webz.io, Scrapy…) are refused outright. AI crawlers, including
 *     model-training ones (GPTBot, ClaudeBot, CCBot…), search engines and
 *     link-preview bots are allowed on public pages.
 *  2. The data endpoints behind the price page answer a browser on this site,
 *     not a script or crawler. Browsers send `Sec-Fetch-Site` (or an Origin/Referer) with
 *     every request their pages make; curl, bots, and HTTP libraries do not.
 *  3. The real controls for a determined scraper are a firewall in front of the app
 *     (rate limits, bot protection) and not putting the curated data in a public
 *     repository.
 *
 * Edge-safe on purpose: middleware imports this, so it has no Node or server-only
 * imports.
 */

/**
 * Robots.txt tokens of the AI assistants, AI search engines and AI model crawlers that are welcome on public pages.
 * Anything not listed anywhere here (Grok, a new agent) is welcome too, under the `*` rule.
 */
export const AI_BOT_ROBOTS_NAMES = [
  "OAI-SearchBot", "ChatGPT-User", "GPTBot",
  "Claude-SearchBot", "Claude-User", "ClaudeBot", "Claude-Web", "anthropic-ai",
  "PerplexityBot", "Perplexity-User",
  "Google-Extended", "GoogleOther", "Applebot-Extended",
  "meta-externalagent", "meta-externalfetcher", "FacebookBot",
  "Amazonbot", "MistralAI-User", "DuckAssistBot", "cohere-ai", "cohere-training-data-crawler",
  "CCBot", "Bytespider", "AI2Bot", "YouBot", "Diffbot", "Timpibot", "PetalBot",
] as const;

/** User-agent substrings (lower case) of SEO harvesters, data resellers and scraping tools. */
export const SCRAPER_AGENTS = [
  "imagesiftbot", "omgili", "velenpublicwebcrawler", "webzio",
  "semrushbot", "ahrefsbot", "mj12bot", "dotbot", "dataforseobot", "blexbot", "barkrowler", "seekport",
  "scrapy", "bright data", "brightdata", "apify",
] as const;

/** The robots.txt names for the harvesters above, as their operators publish them. */
export const SCRAPER_ROBOTS_NAMES = [
  "ImagesiftBot", "Omgili", "Omgilibot", "VelenPublicWebCrawler", "Webzio",
  "SemrushBot", "AhrefsBot", "MJ12bot", "DotBot", "DataForSeoBot", "BLEXBot", "Barkrowler", "SeekportBot",
] as const;

export function isBlockedCrawler(userAgent: string | null | undefined): boolean {
  const ua = (userAgent ?? "").toLowerCase();
  return Boolean(ua) && SCRAPER_AGENTS.some((token) => ua.includes(token));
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
