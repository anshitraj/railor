import "server-only";

export type IntelSource = {
  url: string;
  title: string;
  text: string;
  /** Page publication estimate from Exa, independent of the time of collection. */
  publishedAt: string | null;
};

type Contents = {
  results?: { url?: string; text?: string; title?: string; publishedDate?: string }[];
  statuses?: { id?: string; status?: string; source?: string }[];
};


function publicPage(value: string) {
  if (typeof value !== "string" || value.length > 2048 || /[\s\\?#]/.test(value)) return false;
  try {
    const url = new URL(value);
    return url.protocol === "https:" && !url.username && !url.password && !url.port &&
      (url.href === value || url.origin === value) && /^(?:[a-z0-9-]+\.)+[a-z]{2,}$/.test(url.hostname) &&
      !/\.(localhost|local|internal|home|lan)$/.test(url.hostname);
  } catch {
    return false;
  }
}

/** Bound the decoded response even when the server uses chunked or compressed transfer. */
async function readContents(response: Response): Promise<Contents> {
  const reader = response.body?.getReader();
  if (!reader) return {};
  const decoder = new TextDecoder();
  let remaining = 2_000_000;
  let json = "";
  while (true) {
    const { done, value } = await reader.read();
    if (done) return JSON.parse(json + decoder.decode());
    remaining -= value.byteLength;
    if (remaining < 0) {
      await reader.cancel();
      return {};
    }
    json += decoder.decode(value, { stream: true });
  }
}

/**
 * Pass an approved list of public provider pages from server configuration only.
 * Missing results mean no evidence. Never infer an unchanged price from a failed read.
 */
export async function fetchSources(urls: string[], maxCharacters: 40_000 | 80_000 = 40_000): Promise<IntelSource[]> {
  const key = process.env.EXA_API_KEY?.trim();
  if (!key || !urls.length || urls.length > 10) return [];
  const pages = [...new Set(urls.filter(publicPage))];
  if (!pages.length) return [];
  try {
    const response = await fetch("https://api.exa.ai/contents", {
      method: "POST",
      headers: { "content-type": "application/json", "x-api-key": key },
      body: JSON.stringify({ urls: pages, text: { maxCharacters }, maxAgeHours: 0, livecrawlTimeout: 15_000 }),
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.timeout(30_000),
    });
    if (!response.ok) {
      console.warn("pricing_source_reader_status", response.status);
      await response.body?.cancel();
      return [];
    }
    const { results, statuses } = await readContents(response);
    if (!Array.isArray(results) || !Array.isArray(statuses)) return [];
    return pages.flatMap(url => {
      // Exa's document IDs can be opaque. Only the actual result URL identifies the page.
      const matches = results.filter(r => r?.url === url);
      const states = statuses.filter(s => s?.id === url);
      const page = matches[0];
      if (states.length !== 1 || states[0]?.status !== "success" || states[0].source !== "crawled" ||
          matches.length !== 1 || typeof page?.text !== "string" || !page.text.trim()) return [];
      const title = typeof page.title === "string" ? page.title.trim().slice(0, 300) : "";
      const date = typeof page.publishedDate === "string" ? Date.parse(page.publishedDate) : NaN;
      return [{ url, title: title || url, text: page.text.trim().slice(0, maxCharacters),
        publishedAt: Number.isFinite(date) ? new Date(date).toISOString() : null }];
    });
  } catch {
    // Transport errors and response bodies may repeat private request details.
    return [];
  }
}
