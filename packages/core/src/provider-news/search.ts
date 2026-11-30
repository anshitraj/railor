/**
 * Last-day news search for the provider news scan. Tavily's news topic first
 * (it returns publication dates); Firecrawl's news search when Tavily isn't
 * configured or fails. Both are optional: with neither key set the scan
 * reports that and does nothing, never a fake "no news".
 */
import { z } from "zod";

export interface NewsArticle {
  title: string;
  url: string;
  snippet: string;
  publishedAt: string | null;
  query: string;
}

/**
 * Broad questions, not one per provider: a raid, an outage or a shutdown makes
 * the news under these words whoever it happens to. Providers Railor lists are
 * matched afterwards, so a new name in the news is still caught.
 */
export const NEWS_QUERIES: readonly string[] = [
  "Enforcement Directorate raid remittance app FEMA",
  "RBI action payment aggregator cross-border licence",
  "RBI alert list unauthorised forex trading platform",
  "remittance app suspended India",
  "money transfer app outage transfers delayed",
  "fintech payments company shut down operations",
  "FCA warning payment firm money transfer",
  "FinCEN penalty money transmitter",
  "stablecoin remittance crackdown regulator",
  "cross-border payments licence revoked",
  "Wise Payoneer Skydo Revolut Remitly outage OR suspended OR investigation",
  "export payments platform India freelancers frozen accounts",
];

export class NewsSearchUnavailableError extends Error {
  constructor() { super("Set TAVILY_API_KEY or FIRECRAWL_API_KEY so the news scan can search."); }
}

const TavilyNews = z.object({
  results: z.array(z.object({
    title: z.string(),
    url: z.string(),
    content: z.string().default(""),
    published_date: z.string().nullish(),
  })).default([]),
});

const FirecrawlItem = z.object({
  title: z.string().nullish(),
  url: z.string(),
  snippet: z.string().nullish(),
  description: z.string().nullish(),
  date: z.string().nullish(),
});
const FirecrawlNews = z.object({
  success: z.boolean().optional(),
  data: z.union([
    z.object({ news: z.array(FirecrawlItem).optional(), web: z.array(FirecrawlItem).optional() }),
    z.array(FirecrawlItem),
  ]).optional(),
});

const TIMEOUT_MS = 25_000;

function isoOrNull(value: string | null | undefined): string | null {
  if (!value) return null;
  const parsed = Date.parse(value);
  return Number.isFinite(parsed) ? new Date(parsed).toISOString() : null;
}

/** One URL per story: tracking parameters and fragments don't make a new article. */
export function canonicalUrl(raw: string): string | null {
  try {
    const url = new URL(raw);
    if (url.protocol !== "https:" && url.protocol !== "http:") return null;
    url.hash = "";
    for (const key of [...url.searchParams.keys()]) {
      if (/^(utm_|fbclid|gclid|ref$|ref_src|cmpid|ito)/i.test(key)) url.searchParams.delete(key);
    }
    url.hostname = url.hostname.toLowerCase().replace(/^www\./, "");
    return url.toString().replace(/\/$/, "");
  } catch {
    return null;
  }
}

async function postJson(url: string, key: string, body: unknown): Promise<unknown> {
  const response = await fetch(url, {
    method: "POST",
    headers: { "content-type": "application/json", authorization: `Bearer ${key}` },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  if (!response.ok) throw new Error(`${new URL(url).hostname} ${response.status}: ${(await response.text().catch(() => "")).slice(0, 200)}`);
  return response.json();
}

async function tavilyNews(query: string, days: number, key: string): Promise<NewsArticle[]> {
  const raw = await postJson("https://api.tavily.com/search", key, { query, topic: "news", days, max_results: 8, search_depth: "basic" });
  const parsed = TavilyNews.parse(raw);
  return parsed.results.map((item) => ({ title: item.title, url: item.url, snippet: item.content.slice(0, 1200), publishedAt: isoOrNull(item.published_date), query }));
}

async function firecrawlNews(query: string, days: number, key: string): Promise<NewsArticle[]> {
  const raw = await postJson("https://api.firecrawl.dev/v2/search", key, { query, sources: ["news"], limit: 8, tbs: days <= 1 ? "qdr:d" : "qdr:w" });
  const parsed = FirecrawlNews.parse(raw);
  const items = Array.isArray(parsed.data) ? parsed.data : [...(parsed.data?.news ?? []), ...(parsed.data?.web ?? [])];
  return items.map((item) => ({ title: item.title ?? item.url, url: item.url, snippet: (item.snippet ?? item.description ?? "").slice(0, 1200), publishedAt: isoOrNull(item.date), query }));
}

export function newsSearchConfigured(): boolean {
  return Boolean(process.env.TAVILY_API_KEY?.trim() || process.env.FIRECRAWL_API_KEY?.trim());
}

/** Articles from the last `days` for one query; Firecrawl only if Tavily is missing or fails. */
export async function searchNews(query: string, days = 1): Promise<NewsArticle[]> {
  const tavily = process.env.TAVILY_API_KEY?.trim();
  const firecrawl = process.env.FIRECRAWL_API_KEY?.trim();
  if (!tavily && !firecrawl) throw new NewsSearchUnavailableError();
  if (tavily) {
    try {
      return await tavilyNews(query, days, tavily);
    } catch (error) {
      if (!firecrawl) throw error;
    }
  }
  return firecrawlNews(query, days, firecrawl!);
}
