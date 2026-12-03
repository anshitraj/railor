/**
 * Reads fee pages as text. Exa is the main reader; Firecrawl is the backup for pages Exa cannot
 * read fresh. Both are asked for the live page: a stored copy would hide the very change being
 * looked for, so a cached answer counts as "could not read", never as "unchanged".
 */
export type Reader = "exa" | "firecrawl";

export interface PageRead {
  url: string;
  text: string | null;
  error: string | null;
}

type Fetcher = typeof fetch;

export function configuredReaders(): Reader[] {
  const readers: Reader[] = [];
  if (process.env.EXA_API_KEY?.trim()) readers.push("exa");
  if (process.env.FIRECRAWL_API_KEY?.trim()) readers.push("firecrawl");
  return readers;
}

interface ExaResponse {
  results?: Array<{ id?: string; url?: string; text?: string }>;
  statuses?: Array<{ id?: string; status?: string; source?: string; error?: { tag?: string; httpStatusCode?: number } }>;
}

/** Up to 100 pages in one request; callers send small batches so a slow site can't stall them all. */
export async function readWithExa(urls: string[], fetcher: Fetcher = fetch): Promise<Map<string, PageRead>> {
  const failed = (error: string) => new Map(urls.map((url) => [url, { url, text: null, error }]));
  const key = process.env.EXA_API_KEY?.trim();
  if (!key) return failed("Exa: no API key set");
  let body: ExaResponse;
  try {
    const response = await fetcher("https://api.exa.ai/contents", {
      method: "POST",
      headers: { "content-type": "application/json", "x-api-key": key },
      body: JSON.stringify({ urls, text: { maxCharacters: 40_000 }, maxAgeHours: 0, livecrawlTimeout: 20_000 }),
      signal: AbortSignal.timeout(60_000),
    });
    // The response body is not repeated in the error: it can echo the request.
    if (!response.ok) return failed(`Exa: HTTP ${response.status}`);
    body = (await response.json()) as ExaResponse;
  } catch (error) {
    return failed(`Exa: ${error instanceof Error ? error.message : "request failed"}`);
  }
  return new Map(urls.map((url) => {
    const status = body.statuses?.find((item) => item.id === url);
    const result = body.results?.find((item) => item.id === url || item.url === url);
    if (status && status.status !== "success") return [url, { url, text: null, error: `Exa: ${status.error?.tag ?? "could not read the page"}` }];
    if (status?.source === "cached") return [url, { url, text: null, error: "Exa: only a stored copy was available" }];
    const text = result?.text?.trim();
    return [url, text ? { url, text, error: null } : { url, text: null, error: "Exa: the page came back empty" }];
  }));
}

/** Firecrawl allows only a few pages a minute on small plans, so calls are spaced out. */
const gapMs = () => Math.ceil(60_000 / Math.max(1, Number(process.env.FIRECRAWL_REQUESTS_PER_MINUTE ?? 8)));
let nextFirecrawlAt = 0;

export async function readWithFirecrawl(url: string, fetcher: Fetcher = fetch, pace = true): Promise<PageRead> {
  const key = process.env.FIRECRAWL_API_KEY?.trim();
  if (!key) return { url, text: null, error: "Firecrawl: no API key set" };
  if (pace) {
    const slot = Math.max(Date.now(), nextFirecrawlAt);
    nextFirecrawlAt = slot + gapMs();
    if (slot > Date.now()) await new Promise((resolve) => setTimeout(resolve, slot - Date.now()));
  }
  try {
    const response = await fetcher("https://api.firecrawl.dev/v2/scrape", {
      method: "POST",
      headers: { "content-type": "application/json", authorization: `Bearer ${key}` },
      // maxAge 0: Firecrawl otherwise answers from a copy up to two days old.
      body: JSON.stringify({ url, formats: ["markdown"], onlyMainContent: true, maxAge: 0 }),
      signal: AbortSignal.timeout(45_000),
    });
    if (!response.ok) return { url, text: null, error: `Firecrawl: HTTP ${response.status}` };
    const body = (await response.json()) as { success?: boolean; data?: { markdown?: string; metadata?: { statusCode?: number } } };
    const pageStatus = body.data?.metadata?.statusCode;
    if (pageStatus && pageStatus >= 400) return { url, text: null, error: `Firecrawl: the page answered ${pageStatus}` };
    const text = body.data?.markdown?.trim();
    return body.success && text ? { url, text, error: null } : { url, text: null, error: "Firecrawl: the page came back empty" };
  } catch (error) {
    return { url, text: null, error: `Firecrawl: ${error instanceof Error ? error.message : "request failed"}` };
  }
}
