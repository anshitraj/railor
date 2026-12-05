import { absoluteUrl, siteOrigin } from "./seo";

export const INDEXNOW_ENDPOINT = "https://api.indexnow.org/indexnow";
export const INDEXNOW_KEY_PATH = "/indexnow-key.txt";
export const INDEXNOW_MAX_BATCH = 10_000;

export interface IndexNowPayload {
  host: string;
  key: string;
  keyLocation: string;
  urlList: string[];
}

export interface IndexNowSubmitResult {
  configured: boolean;
  ok: boolean;
  status: number | null;
  submitted: number;
  batches: number;
  endpoint: string;
  keyLocation: string;
  error?: string;
}

/** Validates and returns the configured IndexNow verification key, never exposing it in logs or API responses. */
export function getIndexNowKey(): string | null {
  const key = process.env.INDEXNOW_KEY?.trim() ?? "";
  return /^[A-Za-z0-9-]{8,128}$/.test(key) ? key : null;
}

export function indexNowKeyLocation(): string {
  return absoluteUrl(INDEXNOW_KEY_PATH);
}

/** Filters to unique, same-host http(s) URLs accepted by IndexNow and packages one batch payload. */
export function buildIndexNowPayload(urls: readonly string[], key: string): IndexNowPayload {
  const originUrl = new URL(siteOrigin());
  const expectedHost = originUrl.host.toLowerCase();
  const seen = new Set<string>();
  const urlList: string[] = [];

  for (const raw of urls) {
    try {
      const parsed = new URL(raw);
      if ((parsed.protocol !== "https:" && parsed.protocol !== "http:") || parsed.host.toLowerCase() !== expectedHost) {
        continue;
      }
      const normalized = parsed.toString();
      if (!seen.has(normalized)) {
        seen.add(normalized);
        urlList.push(normalized);
        if (urlList.length >= INDEXNOW_MAX_BATCH) break;
      }
    } catch {
      /* ignore invalid URLs */
    }
  }

  return {
    host: originUrl.host,
    key,
    keyLocation: indexNowKeyLocation(),
    urlList,
  };
}

/** Submits URLs in IndexNow-compliant batches (feeds Bing, ChatGPT Search, Copilot, Yandex, Seznam). */
export async function submitIndexNow(
  urls: readonly string[],
  fetchImpl: typeof fetch = fetch,
): Promise<IndexNowSubmitResult> {
  const keyLocation = indexNowKeyLocation();
  const key = getIndexNowKey();
  if (!key) {
    return {
      configured: false,
      ok: false,
      status: null,
      submitted: 0,
      batches: 0,
      endpoint: INDEXNOW_ENDPOINT,
      keyLocation,
    };
  }

  const originHost = new URL(siteOrigin()).host.toLowerCase();
  const deduped: string[] = [];
  const seen = new Set<string>();
  for (const raw of urls) {
    try {
      const parsed = new URL(raw);
      if ((parsed.protocol !== "https:" && parsed.protocol !== "http:") || parsed.host.toLowerCase() !== originHost) {
        continue;
      }
      const normalized = parsed.toString();
      if (!seen.has(normalized)) {
        seen.add(normalized);
        deduped.push(normalized);
      }
    } catch {
      /* ignore malformed URLs */
    }
  }

  if (!deduped.length) {
    return {
      configured: true,
      ok: true,
      status: null,
      submitted: 0,
      batches: 0,
      endpoint: INDEXNOW_ENDPOINT,
      keyLocation,
    };
  }

  let batches = 0;
  let submitted = 0;
  let lastStatus: number | null = null;

  for (let i = 0; i < deduped.length; i += INDEXNOW_MAX_BATCH) {
    const slice = deduped.slice(i, i + INDEXNOW_MAX_BATCH);
    const payload = buildIndexNowPayload(slice, key);
    if (!payload.urlList.length) continue;

    try {
      const res = await fetchImpl(INDEXNOW_ENDPOINT, {
        method: "POST",
        headers: { "Content-Type": "application/json; charset=utf-8" },
        body: JSON.stringify(payload),
        signal: AbortSignal.timeout(15_000),
      });
      batches += 1;
      lastStatus = res.status;
      if (res.status !== 200 && res.status !== 202) {
        return {
          configured: true,
          ok: false,
          status: res.status,
          submitted,
          batches,
          endpoint: INDEXNOW_ENDPOINT,
          keyLocation,
          error: `IndexNow returned HTTP ${res.status}`,
        };
      }
      submitted += payload.urlList.length;
    } catch (err) {
      return {
        configured: true,
        ok: false,
        status: lastStatus,
        submitted,
        batches,
        endpoint: INDEXNOW_ENDPOINT,
        keyLocation,
        error: err instanceof Error ? err.message : "indexnow_request_failed",
      };
    }
  }

  return {
    configured: true,
    ok: true,
    status: lastStatus,
    submitted,
    batches,
    endpoint: INDEXNOW_ENDPOINT,
    keyLocation,
  };
}
