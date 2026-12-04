import "server-only";
import { readWithFirecrawl } from "@railor/core";

/**
 * The agent's view of the open web: Exa for search and page text, Firecrawl
 * for pages Exa cannot read and for Reddit, which Exa does not index. Every
 * call is bounded in time and size; a failure comes back as a reason, never
 * as an exception, so one slow site cannot sink an answer.
 */

export interface SearchHit { title: string; url: string; publishedAt: string | null; text: string }
export type WebResult<T> = { ok: true; value: T } | { ok: false; reason: string };

const exaKey = () => process.env.EXA_API_KEY?.trim() || null;
const firecrawlKey = () => process.env.FIRECRAWL_API_KEY?.trim() || null;

export const webConfigured = () => ({ exa: Boolean(exaKey()), firecrawl: Boolean(firecrawlKey()) });

const clip = (text: string, max: number) => (text.length > max ? `${text.slice(0, max)}…` : text);

function withTimeout(signal: AbortSignal | undefined, ms: number) {
  const timeout = AbortSignal.timeout(ms);
  return signal ? AbortSignal.any([signal, timeout]) : timeout;
}

interface ExaSearchOptions {
  numResults?: number;
  category?: "news" | "company" | "research paper" | "pdf";
  includeDomains?: string[];
  /** ISO date; only pages published after it. */
  startPublishedDate?: string;
  signal?: AbortSignal;
}

export async function exaSearch(query: string, options: ExaSearchOptions = {}): Promise<WebResult<SearchHit[]>> {
  const key = exaKey();
  if (!key) return { ok: false, reason: "Web search is not configured (EXA_API_KEY)." };
  try {
    const response = await fetch("https://api.exa.ai/search", {
      method: "POST",
      headers: { "content-type": "application/json", "x-api-key": key },
      body: JSON.stringify({
        query,
        type: "auto",
        numResults: Math.min(Math.max(options.numResults ?? 6, 1), 10),
        ...(options.category ? { category: options.category } : {}),
        ...(options.includeDomains?.length ? { includeDomains: options.includeDomains } : {}),
        ...(options.startPublishedDate ? { startPublishedDate: options.startPublishedDate } : {}),
        contents: { highlights: { numSentences: 4, highlightsPerUrl: 3 }, text: { maxCharacters: 2_500 } },
      }),
      signal: withTimeout(options.signal, 25_000),
    });
    if (!response.ok) return { ok: false, reason: `Web search answered HTTP ${response.status}.` };
    const body = (await response.json()) as { results?: Array<{ title?: string; url?: string; publishedDate?: string; highlights?: string[]; text?: string }> };
    return {
      ok: true,
      value: (body.results ?? []).filter((r) => r.url).map((r) => ({
        title: r.title?.trim() || r.url!,
        url: r.url!,
        publishedAt: r.publishedDate ?? null,
        text: clip([...(r.highlights ?? []), r.text ?? ""].filter(Boolean).join("\n…\n"), 4_000),
      })),
    };
  } catch (error) {
    return { ok: false, reason: `Web search failed: ${error instanceof Error ? error.message : "request failed"}.` };
  }
}

/** A page as text: Exa first (a copy up to a day old is fine for answering), Firecrawl when Exa cannot read it. */
export async function readPage(url: string, signal?: AbortSignal): Promise<WebResult<{ url: string; title: string; text: string }>> {
  let parsed: URL;
  try { parsed = new URL(url); } catch { return { ok: false, reason: "That is not a web address." }; }
  if (parsed.protocol !== "https:" && parsed.protocol !== "http:") return { ok: false, reason: "Only web pages can be read." };
  // Reddit refuses both readers (HTTP 403); failing at once saves the worker a slow, paced retry.
  if (/(^|\.)reddit\.com$/i.test(parsed.hostname)) return { ok: false, reason: "Reddit threads cannot be opened. Use the search snippets, and run another community_search for more." };
  const key = exaKey();
  if (key) {
    try {
      const response = await fetch("https://api.exa.ai/contents", {
        method: "POST",
        headers: { "content-type": "application/json", "x-api-key": key },
        body: JSON.stringify({ urls: [url], text: { maxCharacters: 30_000 }, maxAgeHours: 24, livecrawlTimeout: 15_000 }),
        signal: withTimeout(signal, 30_000),
      });
      if (response.ok) {
        const body = (await response.json()) as { results?: Array<{ url?: string; title?: string; text?: string }>; statuses?: Array<{ status?: string }> };
        const result = body.results?.[0];
        const text = result?.text?.trim();
        if (text && body.statuses?.[0]?.status !== "error") return { ok: true, value: { url, title: result?.title?.trim() || url, text } };
      }
    } catch { /* fall back to Firecrawl */ }
  }
  if (signal?.aborted) return { ok: false, reason: "Stopped." };
  if (!firecrawlKey()) return { ok: false, reason: "The page could not be read." };
  const read = await readWithFirecrawl(url);
  return read.text ? { ok: true, value: { url, title: url, text: clip(read.text, 30_000) } } : { ok: false, reason: read.error ?? "The page could not be read." };
}

/**
 * What people report on Reddit (and other forums when asked): held transfers,
 * surprise charges, closed accounts. Firecrawl's search reaches Reddit, which
 * blocks most crawlers and Exa does not index.
 */
export async function communitySearch(query: string, options: { sites?: string[]; recent?: "month" | "year" | "any"; limit?: number; signal?: AbortSignal } = {}): Promise<WebResult<SearchHit[]>> {
  const key = firecrawlKey();
  if (!key) return { ok: false, reason: "Community search is not configured (FIRECRAWL_API_KEY)." };
  const sites = options.sites?.length ? options.sites : ["reddit.com"];
  const scope = sites.map((site) => `site:${site}`).join(" OR ");
  const tbs = options.recent === "month" ? "qdr:m" : options.recent === "any" ? undefined : "qdr:y";
  try {
    const response = await fetch("https://api.firecrawl.dev/v2/search", {
      method: "POST",
      headers: { "content-type": "application/json", authorization: `Bearer ${key}` },
      body: JSON.stringify({ query: `${scope} ${query}`, limit: Math.min(Math.max(options.limit ?? 6, 1), 10), ...(tbs ? { tbs } : {}) }),
      signal: withTimeout(options.signal, 25_000),
    });
    if (!response.ok) return { ok: false, reason: `Community search answered HTTP ${response.status}.` };
    const body = (await response.json()) as { data?: { web?: Array<{ url?: string; title?: string; description?: string }> } };
    return {
      ok: true,
      value: (body.data?.web ?? []).filter((r) => r.url).map((r) => ({ title: r.title?.trim() || r.url!, url: r.url!, publishedAt: null, text: r.description?.trim() ?? "" })),
    };
  } catch (error) {
    return { ok: false, reason: `Community search failed: ${error instanceof Error ? error.message : "request failed"}.` };
  }
}
