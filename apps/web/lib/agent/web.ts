import "server-only";
import { readWithFirecrawl } from "@railor/core";

/**
 * The agent's view of the open web — Exa-first for high-speed neural search,
 * live-crawled official fee/regulatory pages, news, and non-Reddit communities
 * (Trustpilot, TechnoFino, Quora, Hacker News, IndieHackers), paired in
 * parallel with Firecrawl for Reddit threads (which Exa does not index) and as
 * a fallback page reader.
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

/* -------------------------------------------------------------------------- */
/* Cross-request TTL cache & in-flight deduplication                          */
/* -------------------------------------------------------------------------- */

interface CacheEntry<T> {
  value: T;
  expiresAt: number;
}

declare global {
  // eslint-disable-next-line no-var
  var __metabolicWebCache: Map<string, CacheEntry<unknown>> | undefined;
  // eslint-disable-next-line no-var
  var __metabolicWebInflight: Map<string, Promise<unknown>> | undefined;
}

const webCache = (globalThis.__metabolicWebCache ??= new Map());
const webInflight = (globalThis.__metabolicWebInflight ??= new Map());
const MAX_CACHE_ENTRIES = 400;
const SEARCH_CACHE_TTL_MS = 10 * 60_000;
const PAGE_CACHE_TTL_MS = 30 * 60_000;

async function cachedFetch<T>(
  key: string,
  ttlMs: number,
  run: () => Promise<WebResult<T>>,
): Promise<WebResult<T>> {
  const hit = webCache.get(key) as CacheEntry<WebResult<T>> | undefined;
  if (hit && hit.expiresAt > Date.now()) return hit.value;

  const existing = webInflight.get(key) as Promise<WebResult<T>> | undefined;
  if (existing) return existing;

  const pending = run()
    .then((result) => {
      if (result.ok) {
        if (webCache.size >= MAX_CACHE_ENTRIES) {
          const oldest = webCache.keys().next().value;
          if (oldest) webCache.delete(oldest);
        }
        webCache.set(key, { value: result, expiresAt: Date.now() + ttlMs });
      }
      return result;
    })
    .finally(() => {
      webInflight.delete(key);
    });

  webInflight.set(key, pending);
  return pending;
}

/** Low-signal SEO converter / scraped junk domains excluded from open web searches. */
const NOISE_DOMAINS = [
  "exchangerates.org.uk",
  "fx-rate.net",
  "currencyrate.today",
  "valutafx.com",
  "cuex.com",
  "pinterest.com",
  "facebook.com",
];

/** Authoritative regulator, tax, and primary financial domains by region for `exaRegulatorySearch`. */
const REGULATORY_DOMAINS: Record<string, string[]> = {
  IN: [
    "rbi.org.in",
    "incometax.gov.in",
    "enforcementdirectorate.gov.in",
    "dgft.gov.in",
    "hdfc.bank.in",
    "hdfcbank.com",
    "icicibank.com",
    "sbi.co.in",
    "cleartax.in",
    "wise.com",
    "skydo.com",
  ],
  US: [
    "consumerfinance.gov",
    "fincen.gov",
    "irs.gov",
    "wise.com",
    "remitly.com",
    "paypal.com",
    "xoom.com",
    "sendwave.com",
    "riamoneytransfer.com",
    "moneytransfers.com",
  ],
  UK: [
    "fca.org.uk",
    "bankofengland.co.uk",
    "fscs.org.uk",
    "gov.uk",
    "wearepay.uk",
    "wise.com",
    "revolut.com",
    "atlantic.money",
    "transfergo.com",
    "paysend.com",
    "moneytransfers.com",
  ],
  EU: [
    "ecb.europa.eu",
    "eur-lex.europa.eu",
    "eba.europa.eu",
    "wise.com",
    "revolut.com",
    "atlantic.money",
    "airwallex.com",
    "transfergo.com",
    "payoneer.com",
  ],
  JP: [
    "fsa.go.jp",
    "boj.or.jp",
    "nta.go.jp",
    "mufg.jp",
    "smbc.co.jp",
    "moneykit.net",
    "wise.com",
    "revolut.com",
    "smileswallet.com",
  ],
  SG: ["mas.gov.sg", "abs.org.sg", "dbs.com.sg", "ocbc.com", "uob.com.sg", "wise.com", "singx.co", "airwallex.com"],
  MY: ["bnm.gov.my", "paynet.my", "maybank2u.com.my", "wise.com", "moneymatch.co", "singx.co"],
  AE: ["centralbank.ae", "tax.gov.ae", "wise.com", "alansariexchange.com", "careem.com", "eandmoney.com"],
  PH: ["bsp.gov.ph", "gcash.com", "maya.ph", "bdo.com.ph", "wise.com", "remitly.com", "coins.ph"],
  BR: ["bcb.gov.br", "planalto.gov.br", "gov.br", "wise.com", "remessaonline.com.br", "remitly.com", "lemfi.com"],
  MX: ["banxico.org.mx", "gob.mx", "wise.com", "remitly.com", "sendwave.com", "xoom.com", "bitso.com"],
  NG: ["cbn.gov.ng", "sec.gov.ng", "wise.com", "lemfi.com", "sendwave.com", "taptapsend.com", "nala.com", "flutterwave.com"],
  CH: ["finma.ch", "six-group.com", "wise.com", "revolut.com", "alpian.com", "yuh.com", "ubs.com", "postfinance.ch"],
  CA: ["fintrac-canafe.canada.ca", "fintrac-canafe.gc.ca", "canada.ca", "wise.com", "ofx.com", "remitbee.com", "remitly.com"],
  AU: ["austrac.gov.au", "ato.gov.au", "asic.gov.au", "rba.gov.au", "wise.com", "ofx.com", "remitly.com", "airwallex.com"],
  ZA: ["resbank.co.za", "sars.gov.za", "fsca.co.za", "wise.com", "getshyft.co.za", "valr.com", "luno.com"],
  KE: ["centralbank.go.ke", "safaricom.co.ke", "sendwave.com", "lemfi.com", "nala.com", "wise.com"],
  PL: ["knf.gov.pl", "nbp.pl", "walutomat.pl", "wise.com", "atlantic.money", "transfergo.com", "revolut.com"],
  SA: ["sama.gov.sa", "zatca.gov.sa", "stcbank.com.sa", "urpay.com.sa", "alrajhibank.com.sa", "wise.com"],
  CN: ["safe.gov.cn", "pbc.gov.cn", "wise.com", "remitly.com", "westernunion.com", "alipay.com"],
  KR: ["moef.go.kr", "bok.or.kr", "fss.or.kr", "wise.com", "sentbe.com", "wirebarley.com", "hanpass.com"],
  PK: ["sbp.org.pk", "pakistanbanks.org.pk", "wise.com", "worldremit.com", "remitly.com", "lemfi.com", "taptapsend.com"],
  ID: ["bi.go.id", "ojk.go.id", "wise.com", "worldremit.com", "remitly.com", "singx.co"],
  VN: ["sbv.gov.vn", "napas.com.vn", "wise.com", "lemfi.com", "remitly.com", "worldremit.com"],
  TH: ["bot.or.th", "wise.com", "taptapsend.com", "sendwave.com", "worldremit.com"],
  CO: ["banrep.gov.co", "wise.com", "sendwave.com", "worldremit.com", "bitso.com"],
  GH: ["bog.gov.gh", "ghipss.net", "sendwave.com", "worldremit.com", "lemfi.com", "wise.com"],
  TR: ["tcmb.gov.tr", "bddk.org.tr", "wise.com", "walutomat.pl", "transfergo.com"],
  NZ: ["rbnz.govt.nz", "fma.govt.nz", "dia.govt.nz", "wise.com", "ofx.com", "worldremit.com"],
  GLOBAL: [
    "rbi.org.in",
    "incometax.gov.in",
    "fca.org.uk",
    "ecb.europa.eu",
    "knf.gov.pl",
    "consumerfinance.gov",
    "fincen.gov",
    "irs.gov",
    "mas.gov.sg",
    "centralbank.ae",
    "sama.gov.sa",
    "zatca.gov.sa",
    "bsp.gov.ph",
    "bcb.gov.br",
    "banxico.org.mx",
    "cbn.gov.ng",
    "fsa.go.jp",
    "moef.go.kr",
    "resbank.co.za",
    "sars.gov.za",
    "sbp.org.pk",
    "centralbank.go.ke",
    "safe.gov.cn",
    "fintrac-canafe.canada.ca",
    "austrac.gov.au",
    "finma.ch",
    "wise.com",
    "remitly.com",
    "revolut.com",
    "atlantic.money",
    "airwallex.com",
  ],
};

/** High-signal global non-Reddit user review & personal-finance community domains indexed cleanly by Exa. */
const EXA_COMMUNITY_GLOBAL = [
  "trustpilot.com",
  "quora.com",
  "news.ycombinator.com",
  "indiehackers.com",
];

function communityDomainsForQuery(query: string): string[] {
  const q = query.toLowerCase();
  const extra: string[] = [];
  if (/\b(india|inr|hdfc|icici|sbi|skydo|dashx|infinity|zendt|lrs|tcs|fira|firc|technofino)\b/.test(q)) {
    extra.push("technofino.in");
  }
  if (/\b(uk|gbp|london|barclays|hsbc|monzo|starling|atlantic\s*money|chaps|fps)\b/.test(q)) {
    extra.push("moneysavingexpert.com");
  }
  if (/\b(singapore|sgd|malaysia|myr|paynow|duitnow|maybank|dbs|ocbc|uob|singx)\b/.test(q)) {
    extra.push("forums.hardwarezone.com.sg");
  }
  if (/\b(canada|cad|toronto|interac|fintrac|remitbee|rbc|td|scotiabank)\b/.test(q)) {
    extra.push("forums.redflagdeals.com");
  }
  if (/\b(australia|aud|sydney|melbourne|austrac|bsb|osko|payid|commbank|anz|nab|westpac)\b/.test(q)) {
    extra.push("forums.whirlpool.net.au");
  }
  return [...new Set([...EXA_COMMUNITY_GLOBAL, ...extra])];
}

export interface ExaSearchOptions {
  numResults?: number;
  type?: "auto" | "fast" | "deep";
  category?: "news" | "company" | "research paper" | "pdf";
  includeDomains?: string[];
  excludeDomains?: string[];
  /** ISO date; only pages published after it. */
  startPublishedDate?: string;
  /** Focused prompt guiding Exa's highlight extraction. */
  highlightQuery?: string;
  /** Prefer fresh live-crawled content for fee/regulatory pages. */
  livecrawl?: "preferred" | "fallback" | "never";
  maxTextChars?: number;
  /** Hard HTTP timeout in ms (default 11_000). */
  timeoutMs?: number;
  /** The page's own text, longer and without excerpts in front: for pages whose lists must be read whole. */
  plainText?: boolean;
  signal?: AbortSignal;
}

// A question that searches several directories at once can pass Exa's per-second limit.
const RATE_LIMIT_WAITS_MS = [600, 1_400, 2_600];

/** Sends the request again, a little later each time, while the answer is "too many requests". */
async function patiently(send: () => Promise<Response>, signal?: AbortSignal): Promise<Response> {
  let response = await send();
  for (const wait of RATE_LIMIT_WAITS_MS) {
    if (response.status !== 429 || signal?.aborted) break;
    // Spread the retries so searches that failed together do not fail together again.
    await new Promise((resolve) => setTimeout(resolve, wait + Math.random() * 500));
    response = await send();
  }
  return response;
}

export async function exaSearch(query: string, options: ExaSearchOptions = {}): Promise<WebResult<SearchHit[]>> {
  const key = exaKey();
  if (!key) return { ok: false, reason: "Web search is not configured (EXA_API_KEY)." };
  const includeDomains = options.includeDomains?.length ? options.includeDomains : undefined;
  const excludeDomains = !includeDomains
    ? [...new Set([...NOISE_DOMAINS, ...(options.excludeDomains ?? [])])]
    : options.excludeDomains?.length
      ? options.excludeDomains
      : undefined;
  const maxChars = options.plainText ? 12_000 : Math.min(Math.max(options.maxTextChars ?? 3_200, 1_200), 6_000);
  const numResults = Math.min(Math.max(options.numResults ?? 6, 1), 10);
  const searchType = options.type ?? "auto";
  const cacheKey = `exa:${searchType}:${options.plainText ? "plain:" : ""}${options.category ?? ""}:${numResults}:${options.livecrawl ?? ""}:${(includeDomains ?? []).join(",")}:${options.startPublishedDate?.slice(0, 10) ?? ""}:${query.trim().toLowerCase()}`;

  return cachedFetch(cacheKey, SEARCH_CACHE_TTL_MS, async () => {
    try {
      const response = await patiently(() => fetch("https://api.exa.ai/search", {
        method: "POST",
        headers: { "content-type": "application/json", "x-api-key": key },
        body: JSON.stringify({
          query,
          type: searchType,
          numResults,
          ...(options.category ? { category: options.category } : {}),
          ...(includeDomains ? { includeDomains } : {}),
          ...(excludeDomains ? { excludeDomains } : {}),
          ...(options.startPublishedDate ? { startPublishedDate: options.startPublishedDate } : {}),
          contents: {
            ...(options.plainText
              ? {}
              : {
                  highlights: {
                    numSentences: 5,
                    highlightsPerUrl: 3,
                    ...(options.highlightQuery ? { query: options.highlightQuery } : {}),
                  },
                }),
            text: { maxCharacters: maxChars },
            ...(options.livecrawl ? { livecrawl: options.livecrawl } : {}),
          },
        }),
        signal: withTimeout(options.signal, Math.max(3_000, options.timeoutMs ?? 11_000)),
      }), options.signal);
      if (!response.ok) return { ok: false, reason: `Web search answered HTTP ${response.status}.` };
      const body = (await response.json()) as {
        results?: Array<{ title?: string; url?: string; publishedDate?: string; highlights?: string[]; text?: string }>;
      };
      return {
        ok: true,
        value: (body.results ?? []).filter((r) => r.url).map((r) => ({
          title: r.title?.trim() || r.url!,
          url: r.url!,
          publishedAt: r.publishedDate ?? null,
          // Exa stops at maxCharacters without saying so; mark a full-length page as cut.
          text: options.plainText
            ? `${r.text ?? ""}${(r.text?.length ?? 0) >= maxChars ? "…" : ""}`
            : clip([...(r.highlights ?? []), r.text ?? ""].filter(Boolean).join("\n…\n"), 5_000),
        })),
      };
    } catch (error) {
      return { ok: false, reason: `Web search failed: ${error instanceof Error ? error.message : "request failed"}.` };
    }
  });
}

/** Exa search scoped strictly to official regulators, tax agencies, and primary financial institutions. */
export async function exaRegulatorySearch(
  query: string,
  options: { region?: string; extraDomains?: string[]; numResults?: number; fast?: boolean; timeoutMs?: number; signal?: AbortSignal } = {},
): Promise<WebResult<SearchHit[]>> {
  const region = (options.region || "GLOBAL").toUpperCase();
  const base = REGULATORY_DOMAINS[region] ?? REGULATORY_DOMAINS.GLOBAL!;
  const includeDomains = [...new Set([...base, ...(options.extraDomains ?? [])])];
  return exaSearch(query, {
    type: options.fast ? "fast" : "auto",
    includeDomains,
    numResults: options.numResults ?? (options.fast ? 3 : 6),
    highlightQuery: `${query} exact rate threshold limit percentage fee rule effective date`,
    livecrawl: options.fast ? "never" : "preferred",
    maxTextChars: options.fast ? 2_400 : 4_000,
    timeoutMs: options.timeoutMs,
    signal: options.signal,
  });
}

/** A page as text: Exa `/contents` first (fast livecrawl-preferred), Firecrawl fallback when Exa cannot read it. */
export async function readPage(
  url: string,
  signal?: AbortSignal,
  /** Off for guessed addresses: a page that is not there should not wait for the slow second reader. */
  { fallback = true }: { fallback?: boolean } = {},
): Promise<WebResult<{ url: string; title: string; text: string }>> {
  let parsed: URL;
  try { parsed = new URL(url); } catch { return { ok: false, reason: "That is not a web address." }; }
  if (parsed.protocol !== "https:" && parsed.protocol !== "http:") return { ok: false, reason: "Only web pages can be read." };
  // Reddit refuses both readers (HTTP 403); failing at once saves the worker a slow, paced retry.
  if (/(^|\.)reddit\.com$/i.test(parsed.hostname)) {
    return { ok: false, reason: "Reddit threads cannot be opened directly. Use the community_search snippets or run a refined query." };
  }
  return cachedFetch(`page:${url.trim()}`, PAGE_CACHE_TTL_MS, async () => {
    const key = exaKey();
    if (key) {
      try {
        const response = await fetch("https://api.exa.ai/contents", {
          method: "POST",
          headers: { "content-type": "application/json", "x-api-key": key },
          body: JSON.stringify({
            urls: [url],
            text: { maxCharacters: 30_000 },
            maxAgeHours: 12,
            livecrawl: "preferred",
            livecrawlTimeout: 7_500,
          }),
          signal: withTimeout(signal, 12_000),
        });
        if (response.ok) {
          const body = (await response.json()) as {
            results?: Array<{ url?: string; title?: string; text?: string }>;
            statuses?: Array<{ status?: string }>;
          };
          const result = body.results?.[0];
          const text = result?.text?.trim();
          if (text && body.statuses?.[0]?.status !== "error") {
            return { ok: true, value: { url, title: result?.title?.trim() || url, text: clip(text, 30_000) } };
          }
        }
      } catch { /* fall back to Firecrawl */ }
    }
    if (signal?.aborted) return { ok: false, reason: "Stopped." };
    if (!fallback || !firecrawlKey()) return { ok: false, reason: "The page could not be read." };
    const read = await readWithFirecrawl(url);
    return read.text
      ? { ok: true, value: { url, title: url, text: clip(read.text, 30_000) } }
      : { ok: false, reason: read.error ?? "The page could not be read." };
  });
}

export async function firecrawlSearch(
  query: string,
  sites: string[],
  recent: "month" | "year" | "any",
  limit: number,
  timeoutMs = 10_000,
  signal?: AbortSignal,
): Promise<SearchHit[]> {
  const key = firecrawlKey();
  if (!key || !sites.length) return [];
  const scope = sites.map((site) => `site:${site}`).join(" OR ");
  const tbs = recent === "month" ? "qdr:m" : recent === "any" ? undefined : "qdr:y";
  try {
    const response = await fetch("https://api.firecrawl.dev/v2/search", {
      method: "POST",
      headers: { "content-type": "application/json", authorization: `Bearer ${key}` },
      body: JSON.stringify({
        query: `${scope} ${query}`,
        limit: Math.min(Math.max(limit, 1), 8),
        ...(tbs ? { tbs } : {}),
      }),
      signal: withTimeout(signal, Math.max(3_000, timeoutMs)),
    });
    if (!response.ok) return [];
    const body = (await response.json()) as { data?: { web?: Array<{ url?: string; title?: string; description?: string }> } };
    return (body.data?.web ?? [])
      .filter((r) => r.url)
      .map((r) => ({ title: r.title?.trim() || r.url!, url: r.url!, publishedAt: null, text: r.description?.trim() ?? "" }));
  } catch {
    return [];
  }
}

export async function communitySearch(
  query: string,
  options: { sites?: string[]; recent?: "month" | "year" | "any"; limit?: number; timeoutMs?: number; fast?: boolean; signal?: AbortSignal } = {},
): Promise<WebResult<SearchHit[]>> {
  const requested = options.sites?.length ? options.sites.map((s) => s.toLowerCase()) : null;
  const wantReddit = !requested || requested.some((s) => s.includes("reddit.com"));
  const exaDomains = requested
    ? requested.filter((s) => !s.includes("reddit.com"))
    : communityDomainsForQuery(query);
  const recent = options.recent ?? "year";
  const startPublishedDate =
    recent === "month"
      ? new Date(Date.now() - 35 * 86_400_000).toISOString()
      : recent === "year"
        ? new Date(Date.now() - 365 * 86_400_000).toISOString()
        : undefined;

  if (!exaKey() && !firecrawlKey()) {
    return { ok: false, reason: "Community search is not configured (EXA_API_KEY / FIRECRAWL_API_KEY)." };
  }

  const limit = Math.min(options.limit ?? 5, 6);
  const timeoutMs = Math.max(3_000, options.timeoutMs ?? 10_000);
  const cacheKey = `community:${recent}:${limit}:${options.fast ? "fast" : "std"}:${(requested ?? ["default"]).join(",")}:${query.trim().toLowerCase()}`;

  return cachedFetch(cacheKey, SEARCH_CACHE_TTL_MS, async () => {
    const [exaRes, redditHits] = await Promise.all([
      exaDomains.length && exaKey()
        ? exaSearch(query, {
            type: options.fast ? "fast" : "auto",
            includeDomains: exaDomains,
            numResults: limit,
            startPublishedDate,
            highlightQuery: `${query} user experience review delay hold fee freeze support`,
            maxTextChars: 2_000,
            timeoutMs,
            signal: options.signal,
          })
        : Promise.resolve<WebResult<SearchHit[]>>({ ok: true, value: [] }),
      wantReddit ? firecrawlSearch(query, ["reddit.com"], recent, limit, timeoutMs, options.signal) : Promise.resolve<SearchHit[]>([]),
    ]);

    const combined = [...redditHits, ...(exaRes.ok ? exaRes.value : [])];
    const seen = new Set<string>();
    const deduped = combined.filter((hit) => {
      const key = hit.url.replace(/\/+$/, "").toLowerCase();
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });

    if (!deduped.length && !exaRes.ok) return exaRes;
    return { ok: true, value: deduped.slice(0, 10) };
  });
}
