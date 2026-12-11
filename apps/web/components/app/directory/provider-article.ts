import type {
  DirectoryDetailRecord,
  DirectoryPublishedSchedule,
  DirectorySourceLink,
  DirectoryWorldBankSummary,
} from "../../../lib/provider-directory-types";

export interface ArticleCitation {
  refNum: number;
  label: string;
  domain: string;
  url: string;
  kind: DirectorySourceLink["kind"];
  observedAt: string | null;
}

export interface ArticleParagraph {
  /** Optional bold inline lead-in phrase (e.g. "For Indian exporters,", "Pricing and fees:"). */
  leadBold?: string;
  /** Clean readable sentence(s) with ZERO raw https:// URLs. */
  text: string;
  /** Optional numbered citation indices referencing `citations`. */
  citationNums: number[];
}

export interface ArticleBullet {
  /** Bold key term (e.g. "Standard fee", "GST & tax", "Settlement speed", "Remittance proof", "Verification"). */
  label: string;
  /** Concise non-duplicate factual detail (ZERO raw URLs). */
  text: string;
  /** Optional tone indicator for calm editorial markers. */
  tone?: "default" | "ok" | "warn";
  citationNums: number[];
}

export interface ProviderFlowNode {
  eyebrow: string;
  title: string;
  subtitle: string;
  /** Up to 3 currency/asset ticker codes to render crisp CurrencyLogo badges. */
  currencies: string[];
}

export interface ProviderFlowSpec {
  /** Clean short caption title (e.g. "How Infinity settles export payments"). */
  caption: string;
  source: ProviderFlowNode;
  inboundLabel: string;
  /** Optional blockchain slug for NetworkLogo on the connector (e.g. "base", "solana"). */
  inboundNetwork: string | null;
  centerBadge: string;
  centerSublabel: string;
  outboundLabel: string;
  destination: ProviderFlowNode;
  /** Source domain + url backing the flow caption, if available. */
  sourceRef: { domain: string; url: string; refNum?: number } | null;
  /** True when the provider has limited data (e.g. survey/directory only) so the caption stays honest. */
  basisLabel: string;
}

export interface PartialScheduleNotice {
  product: string;
  missing: string[];
  citationNum: number | null;
}

export interface ProviderArticle {
  /** Human, calm Medium/Circle-style headline (NOT robotic "Category · Schedule · N countries"). */
  headline: string;
  /** Short 1-line metadata kicker below h1 (e.g. "Export Collections · Bengaluru, IN · Reviewed Dec 4, 2026"). */
  metaLine: string;
  /** 2–5 deduplicated flowing Medium-style paragraphs with bold lead-ins. */
  paragraphs: ArticleParagraph[];
  /** Concise deduplicated bold-lead-in takeaway bullets (max 7 — replaces cramped 4-box grids!). */
  keyBullets: ArticleBullet[];
  /** Additional non-duplicate pricing notes (after stripping raw URLs & avoiding repeats). */
  extraPricingNotes: ArticleParagraph[];
  /** Partial published schedule disclosures (preserving `missing` items faithfully!). */
  partialNotices: PartialScheduleNotice[];
  /** Clean top Resources for the left rail (up to 6 prioritized: Website, Pricing, Docs, KYC, Compliance, Status). */
  topResources: ArticleCitation[];
  /** Full deduplicated numbered References list ([1], [2], ...). */
  citations: ArticleCitation[];
  /** Auto-generated 3-step visual money flow spec customized to this provider. */
  diagram: ProviderFlowSpec;
}

const UTC_MONTHS = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
] as const;

const CITATION_KIND_ORDER: readonly DirectorySourceLink["kind"][] = [
  "website",
  "pricing",
  "docs",
  "kyc",
  "compliance",
  "status",
  "evidence",
  "audit",
  "survey",
];

const STOPWORDS = new Set([
  "a",
  "an",
  "and",
  "are",
  "as",
  "at",
  "be",
  "been",
  "being",
  "by",
  "for",
  "from",
  "has",
  "have",
  "in",
  "into",
  "is",
  "it",
  "its",
  "of",
  "on",
  "or",
  "per",
  "that",
  "the",
  "their",
  "this",
  "to",
  "via",
  "was",
  "were",
  "with",
]);

const STABLECOIN_TICKERS = new Set([
  "USDC",
  "USDT",
  "EURC",
  "PYUSD",
  "RLUSD",
  "FDUSD",
  "GUSD",
  "DAI",
  "USDS",
  "USDE",
  "TUSD",
  "USDP",
  "EURCV",
  "EUROC",
]);

const BARE_STUB_WORDS = new Set([
  "source",
  "sources",
  "reference",
  "references",
  "link",
  "links",
  "see",
  "details",
  "more",
  "info",
  "information",
  "documentation",
  "docs",
  "guide",
  "pricing",
  "terms",
  "faq",
  "faqs",
  "tax",
  "and",
  "transfer",
  "confirmation",
  "confirmations",
  "page",
  "policy",
  "help",
  "article",
]);

const EMOJI_RE = /[\p{Extended_Pictographic}\uFE0E\uFE0F\u200D]/gu;
const URL_TOKEN_RE = /https?:\/\/[^\s<>"']+/gi;
const MARKDOWN_LINK_RE = /\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)/gi;
const DATE_PAREN_RE =
  /^\s*\((?:(?:checked|observed|reviewed|as of|updated|verified)\s+)?(\d{4}-\d{2}-\d{2}|\d{4}-\d{2}|[A-Za-z]{3,9}\s+\d{1,2},?\s+\d{4})\)/i;
const TRAILING_PUNCT_RE = /[.,;:!?'"\u2019\u201D>\]]+$/;

const OVERLAP_THRESHOLD = 0.72;
const MAX_HEADLINE_CHARS = 115;
const MAX_PARAGRAPHS = 5;
const MAX_BULLETS = 7;
const MAX_TOP_RESOURCES = 6;

interface ExtractedUrl {
  url: string;
  observedAt: string | null;
}

/** Validate an HTTP(S) URL string and return its normalized href, or null if unsafe/invalid. */
export function safeHttpUrl(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") return null;
    if (!parsed.hostname) return null;
    return parsed.toString();
  } catch {
    return null;
  }
}

/** Return a clean lowercase hostname without a leading `www.`. */
export function hostLabel(url: string): string {
  try {
    return new URL(url.trim()).hostname.replace(/^www\./i, "").toLowerCase();
  } catch {
    const stripped = url
      .trim()
      .replace(/^https?:\/\//i, "")
      .replace(/^www\./i, "")
      .split(/[/?#]/)[0];
    return (stripped || url.trim()).toLowerCase();
  }
}

/** Deterministically format an ISO-like date string in UTC (e.g. "Dec 4, 2026"). */
export function formatUtcDate(iso: string | null | undefined): string | null {
  if (!iso) return null;
  const trimmed = iso.trim();
  if (!trimmed) return null;

  const ymd = /^(\d{4})-(\d{2})-(\d{2})(?:$|[T\s])/.exec(trimmed);
  if (ymd) {
    const year = Number(ymd[1]);
    const month = Number(ymd[2]);
    const day = Number(ymd[3]);
    if (month >= 1 && month <= 12 && day >= 1 && day <= 31) {
      const check = new Date(Date.UTC(year, month - 1, day));
      if (
        check.getUTCFullYear() === year &&
        check.getUTCMonth() === month - 1 &&
        check.getUTCDate() === day
      ) {
        return `${UTC_MONTHS[month - 1]} ${day}, ${year}`;
      }
    }
    return null;
  }

  const ym = /^(\d{4})-(\d{2})$/.exec(trimmed);
  if (ym) {
    const year = Number(ym[1]);
    const month = Number(ym[2]);
    if (month >= 1 && month <= 12) {
      return `${UTC_MONTHS[month - 1]} ${year}`;
    }
    return null;
  }

  const parsed = Date.parse(trimmed);
  if (!Number.isFinite(parsed)) return null;
  const d = new Date(parsed);
  return `${UTC_MONTHS[d.getUTCMonth()]} ${d.getUTCDate()}, ${d.getUTCFullYear()}`;
}

function canonicalUrlKey(url: string): string {
  try {
    const u = new URL(url);
    const host = u.hostname.replace(/^www\./i, "").toLowerCase();
    const path = u.pathname === "/" ? "" : u.pathname.replace(/\/+$/, "");
    return `${host}${path}${u.search}`;
  } catch {
    return url.trim().toLowerCase().replace(/\/+$/, "");
  }
}

function trimUrlToken(rawToken: string): { candidate: string; trailing: string } {
  let candidate = rawToken;
  let trailing = "";

  // Repeatedly peel off sentence punctuation and unmatched closing parens.
  for (;;) {
    const before = candidate;
    const punctMatch = TRAILING_PUNCT_RE.exec(candidate);
    if (punctMatch) {
      trailing = punctMatch[0] + trailing;
      candidate = candidate.slice(0, candidate.length - punctMatch[0].length);
    }
    while (candidate.endsWith(")")) {
      const opens = (candidate.match(/\(/g) ?? []).length;
      const closes = (candidate.match(/\)/g) ?? []).length;
      if (closes > opens) {
        candidate = candidate.slice(0, -1);
        trailing = ")" + trailing;
      } else {
        break;
      }
    }
    if (candidate === before) break;
  }

  return { candidate, trailing };
}

function extractIsoDate(raw: string): string | null {
  const m = /^(\d{4}-\d{2}-\d{2})$/.exec(raw.trim());
  if (m) return m[1]!;
  const ym = /^(\d{4}-\d{2})$/.exec(raw.trim());
  if (ym) return ym[1]!;
  return null;
}

function extractUrlsInternal(text: string): {
  clean: string;
  extracted: ExtractedUrl[];
  hadColonBeforeUrl: boolean;
} {
  if (!text) return { clean: "", extracted: [], hadColonBeforeUrl: false };

  const extracted: ExtractedUrl[] = [];
  const seenKeys = new Set<string>();
  const addUrl = (rawUrl: string, observedAt: string | null) => {
    const safe = safeHttpUrl(rawUrl);
    if (!safe) return;
    const key = canonicalUrlKey(safe);
    if (seenKeys.has(key)) {
      if (observedAt) {
        const existing = extracted.find((e) => canonicalUrlKey(e.url) === key);
        if (existing && !existing.observedAt) existing.observedAt = observedAt;
      }
      return;
    }
    seenKeys.add(key);
    extracted.push({ url: safe, observedAt });
  };

  let hadColonBeforeUrl = false;

  // Step 1: unwrap markdown links `[label](https://...)` keeping readable label text.
  let working = text.replace(MARKDOWN_LINK_RE, (_match, label: string, rawUrl: string) => {
    addUrl(rawUrl, null);
    return label.trim();
  });

  // Step 2: scan raw `http(s)://...` occurrences, peeling trailing punctuation & adjacent date notes.
  let result = "";
  let cursor = 0;
  URL_TOKEN_RE.lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = URL_TOKEN_RE.exec(working)) !== null) {
    const start = match.index;
    const rawToken = match[0];
    const end = start + rawToken.length;

    const beforeChunk = working.slice(cursor, start);
    if (/:\s*$/.test(beforeChunk) || /:\s*$/.test(result + beforeChunk)) {
      hadColonBeforeUrl = true;
    }
    result += beforeChunk;

    const { candidate, trailing } = trimUrlToken(rawToken);
    let afterIndex = end;
    let dateNote: string | null = null;
    let keptTrailing = trailing;

    // Look ahead past immediate whitespace (when no sentence-stopping punctuation clung to URL)
    // for a date annotation like `(2026-09-10)` right after the URL.
    if (!keptTrailing) {
      const rest = working.slice(afterIndex);
      const dateMatch = DATE_PAREN_RE.exec(rest);
      if (dateMatch) {
        dateNote = extractIsoDate(dateMatch[1]!);
        afterIndex += dateMatch[0].length;
        // Also check for a trailing period immediately after the date annotation.
        if (working[afterIndex] === ".") {
          keptTrailing = ".";
          afterIndex += 1;
        }
      }
    }

    addUrl(candidate, dateNote);

    // Keep sentence-ending punctuation (., !, ?) and unmatched `)` so parenthetical cleanup stays balanced.
    if (keptTrailing) {
      result += keptTrailing;
    }

    cursor = afterIndex;
    URL_TOKEN_RE.lastIndex = cursor;
  }
  result += working.slice(cursor);

  if (extracted.length > 0) {
    // Clean parentheticals that only carried link lead-ins / dates / punctuation (e.g. `(see , 2026-09-10)` or `()`).
    for (let i = 0; i < 3; i += 1) {
      result = result.replace(
        /\(\s*(?:(?:see|source|sources|via|details|ref|link|per|at|from|more|and|or)\b)?[\s,:;\-\u2013\u2014.]*(?:(?:checked|observed|reviewed|updated|as of)\s+)?(?:\d{4}-\d{2}(?:-\d{2})?)?[\s,:;\-\u2013\u2014.]*\)/gi,
        "",
      );
    }

    // Remove orphan connector words/punctuation left directly before sentence end where URLs were stripped.
    result = result
      .replace(/\s*:\s*([.!?])/g, "$1")
      .replace(/\s*;\s*([.!?])/g, "$1")
      .replace(/\s*,\s*([.!?])/g, "$1")
      .replace(/\s*[\u2013\u2014-]\s*([.!?])/g, "$1")
      .replace(/:\s*(?:,|;|\band\b)\s*(?=[.!?]|$)/gi, "")
      .replace(/\s+([.,;:!?])/g, "$1")
      .replace(/,\s*,+/g, ",")
      .replace(/\.{2,}/g, (dots) => (dots.length === 3 ? "..." : "."))
      .replace(/([.!?])\s*\./g, "$1")
      .replace(/\s*[:;,\u2013\u2014-]+\s*$/g, "")
      .replace(/^\s*[:;,\u2013\u2014.)]+\s*/g, "");

    // Strip any dangling lead-in phrase like ", see." or " at." at the very end when left empty.
    result = result.replace(/\s+(?:see|at|via)\s*([.!?]?)$/i, "$1");
  }

  // Final defensive sweep in case a malformed `https://` string remained.
  result = result
    .replace(/https?:\/\/\S*/gi, "")
    .replace(/\s+([.,;:!?])/g, "$1")
    .replace(/\s+/g, " ")
    .trim();

  // Avoid orphan punctuation-only strings like "." or ".".
  if (/^[.,;:!?\-\u2013\u2014()[\]]+$/.test(result)) {
    result = "";
  }

  return { clean: result, extracted, hadColonBeforeUrl };
}

/**
 * Extract raw `http(s)://...` URLs (and adjacent date annotations like `(2026-09-10)`)
 * out of prose text, returning clean human-readable English plus deduplicated URLs.
 */
export function stripRawUrlsFromText(text: string): { clean: string; urls: string[] } {
  const { clean, extracted } = extractUrlsInternal(text);
  return {
    clean,
    urls: extracted.map((item) => item.url),
  };
}

function stripEmojis(text: string): string {
  return text.replace(EMOJI_RE, "").replace(/\s+/g, " ").trim();
}

function ensurePeriod(text: string): string {
  const trimmed = text.trim();
  if (!trimmed) return "";
  if (/[.!?]$/.test(trimmed)) return trimmed;
  return `${trimmed}.`;
}

function cleanLabel(text: string): string {
  return stripEmojis(stripRawUrlsFromText(text).clean);
}

function truncateClean(text: string, maxChars: number): string {
  const clean = stripEmojis(text).replace(/\s+/g, " ").trim();
  if (clean.length <= maxChars) return clean;
  const slice = clean.slice(0, maxChars - 1);
  const lastSpace = slice.lastIndexOf(" ");
  const cut = lastSpace >= Math.floor(maxChars * 0.55) ? slice.slice(0, lastSpace) : slice;
  return `${cut.replace(/[,;:\-\u2013\u2014]+$/, "").trim()}...`;
}

function plural(count: number, singular: string, pluralForm: string): string {
  return count === 1 ? singular : pluralForm;
}

function joinOxford(items: readonly string[]): string {
  if (items.length === 0) return "";
  if (items.length === 1) return items[0]!;
  if (items.length === 2) return `${items[0]} and ${items[1]}`;
  return `${items.slice(0, -1).join(", ")}, and ${items[items.length - 1]}`;
}

function formatCappedList(items: readonly string[], maxShow: number, totalOverride?: number): string {
  const unique = [...new Set(items.map((x) => x.trim()).filter(Boolean))];
  if (unique.length === 0) return "";
  const total = Math.max(unique.length, totalOverride ?? unique.length);
  if (unique.length <= maxShow && total === unique.length) {
    return joinOxford(unique);
  }
  const shown = unique.slice(0, maxShow);
  const remaining = total - shown.length;
  if (remaining <= 0) return joinOxford(shown);
  return `${shown.join(", ")}, and ${remaining} more`;
}

const MAJOR_FIAT_RANK: readonly string[] = [
  "USD",
  "EUR",
  "GBP",
  "AUD",
  "CAD",
  "SGD",
  "CHF",
  "JPY",
  "INR",
  "AED",
  "HKD",
  "NZD",
  "MXN",
  "BRL",
  "PHP",
  "NGN",
];

function rankCurrenciesForDisplay(items: readonly string[]): string[] {
  const unique = [...new Set(items.map((x) => x.trim().toUpperCase()).filter(Boolean))];
  if (unique.length <= 3) return unique;
  return [...unique].sort((a, b) => {
    const ia = MAJOR_FIAT_RANK.indexOf(a);
    const ib = MAJOR_FIAT_RANK.indexOf(b);
    const ra = ia === -1 ? 999 : ia;
    const rb = ib === -1 ? 999 : ib;
    return ra - rb || a.localeCompare(b);
  });
}

function formatShortTickers(items: readonly string[], maxShow = 3): string {
  const unique = [...new Set(items.map((x) => x.trim().toUpperCase()).filter(Boolean))];
  if (unique.length === 0) return "";
  if (unique.length <= maxShow) return unique.join(", ");
  return `${unique.slice(0, maxShow).join(", ")} +${unique.length - maxShow} more`;
}

const PRESERVED_PROSE_TOKENS: Readonly<Record<string, string>> = {
  "e-fira": "e-FIRA",
  fira: "FIRA",
  "e-firc": "e-FIRC",
  firc: "FIRC",
  firs: "FIRS",
  upi: "UPI",
  ach: "ACH",
  sepa: "SEPA",
  swift: "SWIFT",
  fps: "FPS",
  imps: "IMPS",
  neft: "NEFT",
  rtgs: "RTGS",
  eft: "EFT",
  npp: "NPP",
  sic: "SIC",
  pix: "PIX",
  spei: "SPEI",
  fx: "FX",
  kyc: "KYC",
  gst: "GST",
  vat: "VAT",
  api: "API",
  apis: "APIs",
  sdk: "SDK",
  sdks: "SDKs",
  usdc: "USDC",
  usdt: "USDT",
  eurc: "EURC",
  usd: "USD",
  inr: "INR",
  eur: "EUR",
  gbp: "GBP",
  vda: "VDA",
  b2b: "B2B",
  p2p: "P2P",
  rbi: "RBI",
  fca: "FCA",
  fincen: "FinCEN",
  ai: "AI",
  saas: "SaaS",
};

function lowercaseProsePhrase(text: string): string {
  return cleanLabel(text)
    .toLowerCase()
    .replace(/\b[a-z0-9]+(?:-[a-z0-9]+)?\b/g, (word) => PRESERVED_PROSE_TOKENS[word] ?? word);
}

function humanizePayMethod(raw: string): string {
  const key = cleanLabel(raw).toLowerCase().replace(/[\s-]+/g, "_");
  switch (key) {
    case "local_bank":
    case "local_bank_transfer":
      return "local bank transfers";
    case "bank_transfer":
      return "bank transfers";
    case "debit_card":
      return "debit cards";
    case "credit_card":
      return "credit cards";
    case "card":
      return "cards";
    case "wire":
    case "swift":
    case "swift_wire":
      return "wire transfers";
    case "ach":
      return "ACH";
    case "sepa":
      return "SEPA";
    case "upi":
      return "UPI";
    case "fps":
    case "faster_payments":
      return "Faster Payments";
    default:
      return lowercaseProsePhrase(raw.replace(/_/g, " "));
  }
}

function isTicker(value: string): boolean {
  return /^[A-Z0-9]{2,6}$/.test(value.trim());
}

function isBareLinkStub(cleanText: string, hadColonBeforeUrl: boolean): boolean {
  if (!cleanText) return true;
  if (/\d/.test(cleanText)) return false;
  const words = cleanText
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .filter(Boolean);
  if (words.length === 0) return true;
  if (words.every((w) => BARE_STUB_WORDS.has(w))) return true;
  if (hadColonBeforeUrl && words.length <= 3) {
    const nonStub = words.filter((w) => !BARE_STUB_WORDS.has(w));
    if (nonStub.length <= 1) return true;
  }
  return false;
}

function normalizeForDedup(text: string): string {
  return text
    .toLowerCase()
    .replace(/(\d+(?:\.\d+)?)\s*%/g, (_m, n: string) => `${Number(n)}pct`)
    .replace(/\be-?fira\b/g, "fira")
    .replace(/\be-?firc\b/g, "firc")
    .replace(/\be-?firs\b/g, "firs")
    .replace(/\ball[\s-]+inclusive\b/g, "all inclusive")
    .replace(/\ball[\s-]+in\b/g, "all inclusive")
    .replace(/\bmid[\s-]+market\b/g, "mid market")
    .replace(/\bbank[\s-]+transfer\b/g, "bank transfer")
    .replace(/\bbank[\s-]+payment\b/g, "bank transfer")
    .replace(/\bworking\s+days?\b/g, "business day")
    .replace(/\bbusiness\s+days?\b/g, "business day")
    .replace(/\bautomated\b/g, "automatic")
    .replace(/\bincludes\b/g, "included")
    .replace(/\bincluding\b/g, "included")
    .replace(/\bzero\b/g, "0")
    .replace(/\bone\b/g, "1")
    .replace(/['\u2019]/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

function contentTokens(text: string): Set<string> {
  const norm = normalizeForDedup(text);
  const out = new Set<string>();
  if (!norm) return out;
  for (const raw of norm.split(" ")) {
    if (!raw || STOPWORDS.has(raw)) continue;
    // Simple singularization for common plural nouns so "payments" matches "payment".
    const tok = raw.length > 4 && raw.endsWith("s") && !raw.endsWith("ss") ? raw.slice(0, -1) : raw;
    out.add(tok);
  }
  return out;
}

function splitSentences(text: string): string[] {
  const trimmed = text.trim();
  if (!trimmed) return [];
  // Protect decimal numbers (`0.5%`, `1.25`) from sentence splits.
  const parts = trimmed
    .split(/(?<=[.!?])\s+(?=[A-Z0-9"(\[])/g)
    .map((s) => s.trim())
    .filter(Boolean);
  return parts.length > 0 ? parts : [trimmed];
}

function splitClauses(text: string): string[] {
  const sentences = splitSentences(text);
  const out: string[] = [];
  for (const s of sentences) {
    out.push(s);
    if (s.includes(";")) {
      for (const c of s.split(";")) {
        const clean = c.trim();
        if (clean.length >= 16) out.push(clean);
      }
    }
  }
  return out;
}

interface SeenEntry {
  norm: string;
  tokens: Set<string>;
}

class SeenTextTracker {
  private readonly entries: SeenEntry[] = [];
  private readonly allTokens = new Set<string>();

  isDuplicate(candidate: string): boolean {
    const norm = normalizeForDedup(candidate);
    if (!norm) return true;
    const tokens = contentTokens(candidate);
    if (tokens.size === 0) return true;

    for (const prev of this.entries) {
      if (norm === prev.norm) return true;
      const shorterLen = Math.min(norm.length, prev.norm.length);
      const minTok = Math.min(tokens.size, prev.tokens.size);
      if (
        (shorterLen >= 18 || minTok >= 3) &&
        (prev.norm.includes(norm) || norm.includes(prev.norm))
      ) {
        return true;
      }

      let intersection = 0;
      for (const t of tokens) {
        if (prev.tokens.has(t)) intersection += 1;
      }
      if (intersection === 0) continue;

      const union = tokens.size + prev.tokens.size - intersection;
      const jaccard = intersection / union;
      if (jaccard >= OVERLAP_THRESHOLD) return true;

      if (minTok >= 3) {
        const containment = intersection / minTok;
        if (containment >= OVERLAP_THRESHOLD) return true;
      }
    }

    return false;
  }

  /**
   * True when a short secondary recap sentence (`<= 9` content tokens) has almost every
   * content token — and 100% of its numeric tokens — already covered across accepted text
   * (e.g. "GST included and free automatic FIRA." after separate GST and FIRA bullets).
   */
  isCoveredByUnion(candidate: string, threshold = 0.85): boolean {
    const tokens = contentTokens(candidate);
    if (tokens.size < 3 || tokens.size > 9) return false;
    let covered = 0;
    for (const t of tokens) {
      const hasDigit = /\d/.test(t);
      if (this.allTokens.has(t)) {
        covered += 1;
      } else if (hasDigit) {
        return false;
      }
    }
    return covered / tokens.size >= threshold;
  }

  record(text: string): void {
    const variants = [text, ...splitClauses(text)];
    const localSeen = new Set<string>();
    for (const v of variants) {
      const norm = normalizeForDedup(v);
      if (!norm || localSeen.has(norm)) continue;
      localSeen.add(norm);
      const tokens = contentTokens(v);
      if (tokens.size === 0) continue;
      this.entries.push({ norm, tokens });
      for (const t of tokens) {
        this.allTokens.add(t);
      }
    }
  }

  /** Keep only unseen sentences from a candidate block (returns empty string if all duplicated). */
  filterUnseenSentences(text: string, allowUnionCheck = false): string {
    const sentences = splitSentences(text);
    const kept: string[] = [];
    for (const s of sentences) {
      if (this.isDuplicate(s)) continue;
      if (allowUnionCheck && this.isCoveredByUnion(s)) continue;
      kept.push(s);
    }
    return kept.join(" ").trim();
  }
}

class CitationRegistry {
  private readonly list: ArticleCitation[] = [];
  private readonly byKey = new Map<string, ArticleCitation>();

  register(input: {
    url: string | null | undefined;
    label?: string | null;
    kind?: DirectorySourceLink["kind"];
    observedAt?: string | null;
  }): number | null {
    const safe = safeHttpUrl(input.url);
    if (!safe) return null;
    const key = canonicalUrlKey(safe);
    const existing = this.byKey.get(key);
    const cleanedLabel = input.label ? cleanLabel(input.label) : "";
    const kind = input.kind ?? "evidence";
    const observedAt = input.observedAt?.trim() || null;

    if (existing) {
      if (
        CITATION_KIND_ORDER.indexOf(kind) < CITATION_KIND_ORDER.indexOf(existing.kind)
      ) {
        existing.kind = kind;
      }
      if (cleanedLabel && isGenericLabel(existing.label, existing.domain) && !isGenericLabel(cleanedLabel, existing.domain)) {
        existing.label = cleanedLabel;
      }
      if (!existing.observedAt && observedAt) {
        existing.observedAt = observedAt;
      }
      return existing.refNum;
    }

    const domain = hostLabel(safe);
    const citation: ArticleCitation = {
      refNum: this.list.length + 1,
      label: cleanedLabel || defaultCitationLabel(domain, kind),
      domain,
      url: safe,
      kind,
      observedAt,
    };
    this.list.push(citation);
    this.byKey.set(key, citation);
    return citation.refNum;
  }

  findByUrl(url: string | null | undefined): ArticleCitation | null {
    const safe = safeHttpUrl(url);
    if (!safe) return null;
    return this.byKey.get(canonicalUrlKey(safe)) ?? null;
  }

  firstByKind(kind: DirectorySourceLink["kind"]): ArticleCitation | null {
    return this.list.find((c) => c.kind === kind) ?? null;
  }

  all(): ArticleCitation[] {
    return [...this.list];
  }
}

function isGenericLabel(label: string, domain: string): boolean {
  const lower = label.trim().toLowerCase();
  return !lower || lower === domain || lower === "source" || lower === "reference" || lower === "evidence";
}

function defaultCitationLabel(domain: string, kind: DirectorySourceLink["kind"]): string {
  switch (kind) {
    case "website":
      return `Official website (${domain})`;
    case "pricing":
      return `Pricing & fee page (${domain})`;
    case "docs":
      return `Developer documentation (${domain})`;
    case "kyc":
      return `Verification & KYC guide (${domain})`;
    case "compliance":
      return `Regulatory record (${domain})`;
    case "status":
      return `Service status (${domain})`;
    case "survey":
      return `World Bank RPW dataset (${domain})`;
    case "audit":
      return `Audit record (${domain})`;
    case "evidence":
    default:
      return `Source reference (${domain})`;
  }
}

function dedupeNums(nums: readonly (number | null | undefined)[]): number[] {
  const set = new Set<number>();
  for (const n of nums) {
    if (typeof n === "number" && Number.isInteger(n) && n >= 1) {
      set.add(n);
    }
  }
  return [...set].sort((a, b) => a - b);
}

function seedCitations(record: DirectoryDetailRecord): CitationRegistry {
  const registry = new CitationRegistry();

  // Register explicit canonical URLs first so [1], [2], ... follow a predictable editorial order.
  if (record.websiteUrl) {
    registry.register({
      url: record.websiteUrl,
      label: `${record.name} official website`,
      kind: "website",
      observedAt: record.lastVerifiedAt,
    });
  }
  if (record.pricingPageUrl) {
    registry.register({
      url: record.pricingPageUrl,
      label: `${record.name} pricing & fees`,
      kind: "pricing",
      observedAt: record.lastVerifiedAt,
    });
  }
  for (const s of record.publishedSchedules) {
    registry.register({
      url: s.sourceUrl,
      label: s.product ? `${record.name} — ${s.product}` : `${record.name} published fee schedule`,
      kind: "pricing",
      observedAt: s.observedAt,
    });
  }
  if (record.receivingProduct?.url) {
    registry.register({
      url: record.receivingProduct.url,
      label: `${record.receivingProduct.name} receiving account`,
      kind: record.websiteUrl && canonicalUrlKey(record.receivingProduct.url) === canonicalUrlKey(record.websiteUrl) ? "website" : "pricing",
      observedAt: record.lastVerifiedAt,
    });
  }
  if (record.cryptoVenue?.sourceUrl) {
    registry.register({
      url: record.cryptoVenue.sourceUrl,
      label: `${record.cryptoVenue.displayName} fee schedule`,
      kind: "pricing",
      observedAt: record.lastVerifiedAt,
    });
  }
  if (record.docsUrl) {
    registry.register({
      url: record.docsUrl,
      label: `${record.name} developer documentation`,
      kind: "docs",
      observedAt: record.lastVerifiedAt,
    });
  }
  for (const kyc of record.kycRecords) {
    registry.register({
      url: kyc.documentsUrl,
      label: `${record.name} KYC requirements (${kyc.forLabel})`,
      kind: "kyc",
      observedAt: record.lastVerifiedAt,
    });
  }
  for (const alert of record.alerts) {
    if (alert.sourceUrl) {
      registry.register({
        url: alert.sourceUrl,
        label: `${alert.regime}: ${alert.title}`,
        kind: "compliance",
        observedAt: alert.reviewedAt,
      });
    }
  }
  for (const comp of record.complianceRecords) {
    if (comp.sourceUrl) {
      registry.register({
        url: comp.sourceUrl,
        label: `${comp.regime}: ${comp.title}`,
        kind: "compliance",
        observedAt: comp.reviewedAt,
      });
    }
  }
  if (record.statusPageUrl) {
    registry.register({
      url: record.statusPageUrl,
      label: `${record.name} status page`,
      kind: "status",
      observedAt: record.lastVerifiedAt,
    });
  }

  // Sort record.sourceLinks by kind priority, preserving determinism.
  const orderedLinks = [...record.sourceLinks].sort((a, b) => {
    const ia = CITATION_KIND_ORDER.indexOf(a.kind);
    const ib = CITATION_KIND_ORDER.indexOf(b.kind);
    return ia - ib || a.label.localeCompare(b.label) || a.url.localeCompare(b.url);
  });
  for (const link of orderedLinks) {
    registry.register({
      url: link.url,
      label: link.label,
      kind: link.kind,
      observedAt: link.observedAt,
    });
  }

  if (record.delivery?.sourceUrl) {
    registry.register({
      url: record.delivery.sourceUrl,
      label: `${record.name} settlement timing`,
      kind: "evidence",
      observedAt: record.lastVerifiedAt,
    });
  }
  for (const fact of record.facts) {
    if (fact.sourceUrl) {
      registry.register({
        url: fact.sourceUrl,
        label: `${record.name} — ${fact.label}`,
        kind: fact.label.toLowerCase() === "fees" ? "pricing" : "evidence",
        observedAt: record.lastVerifiedAt,
      });
    }
  }
  if (record.pricingReview?.sourceUrl) {
    registry.register({
      url: record.pricingReview.sourceUrl,
      label: `${record.name} pricing review`,
      kind: "pricing",
      observedAt: record.pricingReview.checkedAt,
    });
  }
  if (record.payerReceiptNote) {
    for (const src of record.payerReceiptNote.sources) {
      registry.register({
        url: src,
        label: `${record.name} receipt & tax terms`,
        kind: "evidence",
        observedAt: record.lastVerifiedAt,
      });
    }
  }
  if (record.worldBank?.sourceUrl) {
    registry.register({
      url: record.worldBank.sourceUrl,
      label: `World Bank RPW dataset (${record.worldBank.period})`,
      kind: "survey",
      observedAt: null,
    });
  }

  return registry;
}

function buildTopResources(
  record: DirectoryDetailRecord,
  registry: CitationRegistry,
): ArticleCitation[] {
  const result: ArticleCitation[] = [];
  const usedKeys = new Set<string>();

  const pushSlot = (citation: ArticleCitation | null, humanLabel: string) => {
    if (!citation || result.length >= MAX_TOP_RESOURCES) return;
    const key = canonicalUrlKey(citation.url);
    if (usedKeys.has(key)) return;
    usedKeys.add(key);
    result.push({
      ...citation,
      label: cleanLabel(humanLabel),
    });
  };

  pushSlot(
    registry.findByUrl(record.websiteUrl) ?? registry.firstByKind("website"),
    `${record.name} Official Website`,
  );
  pushSlot(
    registry.findByUrl(record.pricingPageUrl) ??
      registry.findByUrl(record.publishedSchedules[0]?.sourceUrl) ??
      registry.findByUrl(record.cryptoVenue?.sourceUrl) ??
      registry.firstByKind("pricing"),
    `${record.name} Pricing & Fees`,
  );
  pushSlot(
    registry.findByUrl(record.docsUrl) ?? registry.firstByKind("docs"),
    `${record.name} Developer Docs`,
  );
  pushSlot(
    registry.findByUrl(record.kycRecords[0]?.documentsUrl) ?? registry.firstByKind("kyc"),
    `${record.name} KYC Requirements`,
  );
  pushSlot(
    registry.findByUrl(record.alerts[0]?.sourceUrl) ??
      registry.findByUrl(record.complianceRecords[0]?.sourceUrl) ??
      registry.firstByKind("compliance"),
    `${record.name} Regulatory Record`,
  );
  pushSlot(
    registry.findByUrl(record.statusPageUrl) ?? registry.firstByKind("status"),
    `${record.name} Status Page`,
  );

  if (record.worldBank && result.length < MAX_TOP_RESOURCES) {
    pushSlot(
      registry.findByUrl(record.worldBank.sourceUrl) ?? registry.firstByKind("survey"),
      "World Bank RPW Dataset",
    );
  }

  // If fewer than 3 links matched canonical slots, include up to 2 recorded audit/evidence sources.
  if (result.length < 3) {
    for (const c of registry.all()) {
      if (result.length >= Math.min(MAX_TOP_RESOURCES, 4)) break;
      if (c.kind === "audit" || c.kind === "evidence") {
        pushSlot(c, c.label);
      }
    }
  }

  return result;
}

function extractHeadlineFeePhrase(feeText: string): string | null {
  const clean = stripEmojis(stripRawUrlsFromText(feeText).clean);
  if (!clean) return null;

  // Match explicit all-inclusive percentage strictly when stated verbatim.
  const allInPct = /\b(\d+(?:\.\d+)?%)\s+all[\s-]+inclusive\b/i.exec(clean);
  if (allInPct) {
    return `${allInPct[1]} all-inclusive`;
  }

  // Match simple leading flat percentage when not immediately followed by "+" or "to" range ambiguity.
  const simplePct = /^(?:flat\s+)?(\d+(?:\.\d+)?%)(?:\s+flat)?(?:\s+standard)?(?:\s+(?:bank[\s-]+transfer|fee))?(?:[,.;]|$)/i.exec(clean);
  if (simplePct && !/\+\s*(?:gst|\d|\$|usd|eur|gbp)/i.test(clean.slice(0, 40))) {
    return `${simplePct[1]} fee`;
  }

  // Match flat USD/EUR/GBP fee if written cleanly at the start (e.g. "Flat USD 19" or "USD 19 flat").
  const flatUsd = /^(?:flat\s+)?((?:USD|EUR|GBP|INR)\s*\d+(?:\.\d+)?|\$\d+(?:\.\d+)?)\s*(?:flat)?(?:[,.;\s]|$)/i.exec(clean);
  if (flatUsd && /flat/i.test(clean.slice(0, 32))) {
    return `${flatUsd[1]!.replace(/\s+/g, " ")} flat`;
  }

  return null;
}

function buildHeadline(record: DirectoryDetailRecord): string {
  const category = cleanLabel(record.primaryCategory) || "Payment provider";

  if (record.receivingProduct) {
    const feePhrase = extractHeadlineFeePhrase(record.receivingProduct.fee);
    if (feePhrase) {
      return truncateClean(
        `Commercial export collections into India with ${feePhrase} pricing`,
        MAX_HEADLINE_CHARS,
      );
    }
    const curr = record.receivingProduct.currencies.filter(Boolean);
    if (curr.length > 0) {
      return truncateClean(
        `${record.name} — commercial export collections into INR from ${formatCappedList(curr, 4)}`,
        MAX_HEADLINE_CHARS,
      );
    }
    return truncateClean(
      `${record.name} — commercial export collections into India`,
      MAX_HEADLINE_CHARS,
    );
  }

  if (record.cryptoVenue) {
    const venue = record.cryptoVenue;
    const assets = venue.assets.length > 0 ? formatCappedList(venue.assets, 3) : "digital assets";
    const fiatCount = venue.currencies.length;
    if (venue.kind === "india_exchange") {
      return truncateClean(
        `Indian crypto exchange supporting ${assets} liquidity and INR settlement`,
        MAX_HEADLINE_CHARS,
      );
    }
    if (venue.kind === "partner_ramp") {
      return truncateClean(
        fiatCount > 0
          ? `Fiat-to-crypto ramp supporting ${assets} across ${fiatCount} local fiat ${plural(fiatCount, "currency", "currencies")}`
          : `Fiat-to-crypto ramp supporting ${assets}`,
        MAX_HEADLINE_CHARS,
      );
    }
    return truncateClean(
      fiatCount > 0
        ? `Buy, sell, and cash out ${assets} across ${fiatCount} local fiat ${plural(fiatCount, "currency", "currencies")}`
        : `Crypto exchange supporting ${assets} spot liquidity`,
      MAX_HEADLINE_CHARS,
    );
  }

  if (record.blockchains.length > 0 && record.assets.length > 0) {
    const hasStable = record.assets.some((a) => STABLECOIN_TICKERS.has(a.toUpperCase()));
    const n = record.blockchains.length;
    const prefix = hasStable
      ? "Stablecoin and digital-dollar infrastructure"
      : "Digital-asset payment infrastructure";
    if (n === 1) {
      return truncateClean(`${prefix} on ${record.blockchains[0]}`, MAX_HEADLINE_CHARS);
    }
    return truncateClean(
      `${prefix} across ${n} blockchain networks`,
      MAX_HEADLINE_CHARS,
    );
  }

  if (record.hasLiveQuote) {
    if (record.countryCount > 0) {
      return truncateClean(
        `${category} serving ${record.countryCount} ${plural(record.countryCount, "country", "countries")} with live public rate quotes`,
        MAX_HEADLINE_CHARS,
      );
    }
    if (record.currencyCount > 0) {
      return truncateClean(
        `${category} supporting ${record.currencyCount} ${plural(record.currencyCount, "currency", "currencies")} with live public rate quotes`,
        MAX_HEADLINE_CHARS,
      );
    }
    return truncateClean(`${category} with live public rate quotes`, MAX_HEADLINE_CHARS);
  }

  if (record.worldBank) {
    const wb = record.worldBank;
    const providerType = cleanLabel(wb.providerType) || category;
    return truncateClean(
      `${providerType} tracked across ${wb.sampleCount} ${plural(wb.sampleCount, "corridor sample", "corridor samples")} in the World Bank remittance benchmark`,
      MAX_HEADLINE_CHARS,
    );
  }

  if (record.scopeLabel) {
    return truncateClean(
      `${category} with ${cleanLabel(record.scopeLabel).toLowerCase()} coverage`,
      MAX_HEADLINE_CHARS,
    );
  }
  if (record.countryCount > 0 && record.currencyCount > 0) {
    return truncateClean(
      `${category} supporting ${record.currencyCount} ${plural(record.currencyCount, "currency", "currencies")} across ${record.countryCount} ${plural(record.countryCount, "country", "countries")}`,
      MAX_HEADLINE_CHARS,
    );
  }
  if (record.countryCount > 0) {
    return truncateClean(
      `${category} serving ${record.countryCount} ${plural(record.countryCount, "country", "countries")}`,
      MAX_HEADLINE_CHARS,
    );
  }
  if (record.currencyCount > 0) {
    return truncateClean(
      `${category} supporting ${record.currencyCount} ${plural(record.currencyCount, "currency", "currencies")}`,
      MAX_HEADLINE_CHARS,
    );
  }
  if (record.headquartersCity && record.headquartersCountry) {
    return truncateClean(
      `${category} headquartered in ${cleanLabel(record.headquartersCity)}, ${cleanLabel(record.headquartersCountry)}`,
      MAX_HEADLINE_CHARS,
    );
  }
  if (record.headquartersCountry) {
    return truncateClean(
      `${category} headquartered in ${resolveCountryName(record, record.headquartersCountry)}`,
      MAX_HEADLINE_CHARS,
    );
  }
  return truncateClean(
    `${category} documented in Railor's provider directory`,
    MAX_HEADLINE_CHARS,
  );
}

function resolveCountryName(record: DirectoryDetailRecord, code: string): string {
  const upper = code.trim().toUpperCase();
  const match = record.countryNames.find((c) => c.code.toUpperCase() === upper);
  return cleanLabel(match?.name ?? code);
}

function buildMetaLine(record: DirectoryDetailRecord): string {
  const parts: string[] = [];
  const category = cleanLabel(record.primaryCategory);
  if (category) parts.push(category);

  if (record.headquartersCity && record.headquartersCountry) {
    parts.push(`${cleanLabel(record.headquartersCity)}, ${cleanLabel(record.headquartersCountry).toUpperCase()}`);
  } else if (record.headquartersCountry) {
    parts.push(resolveCountryName(record, record.headquartersCountry));
  } else if (record.scopeLabel) {
    parts.push(cleanLabel(record.scopeLabel));
  } else if (record.countryCount > 0) {
    parts.push(`${record.countryCount} ${plural(record.countryCount, "country", "countries")}`);
  }

  const reviewed = formatUtcDate(record.lastVerifiedAt);
  if (reviewed) {
    parts.push(`Reviewed ${reviewed}`);
  } else if (record.worldBank?.period) {
    parts.push(`RPW ${cleanLabel(record.worldBank.period)}`);
  }

  return parts.join(" · ");
}

function lowercaseLeadIfSafe(text: string, providerName: string): string {
  const trimmed = text.trim();
  if (!trimmed) return "";
  if (providerName && trimmed.toLowerCase().startsWith(providerName.toLowerCase())) {
    return trimmed;
  }
  const firstWord = trimmed.split(/[\s\-/,:;.]+/)[0] ?? "";
  // Preserve acronyms (USD, INR, KYC, API, VDA, ACH), proper names starting with uppercase rest uppercase, or "Railor" / "World" / "Indian" / "India" / "Circle" / "Tether".
  if (/^[A-Z0-9]{2,}$/.test(firstWord)) return trimmed;
  if (/^(Railor|World|India|Indian|Europe|European|US|UK|UAE|Circle|Tether|SEPA|SWIFT)$/.test(firstWord)) {
    return trimmed;
  }
  return trimmed.charAt(0).toLowerCase() + trimmed.slice(1);
}

function audienceLeadBold(record: DirectoryDetailRecord): string {
  if (record.receivingProduct) return "For Indian exporters,";
  if (record.cryptoVenue?.personalOnly) return "For individual users,";

  const mapped = record.audiences
    .map((a) => {
      const lower = a.trim().toLowerCase();
      if (lower === "personal" || lower === "consumer" || lower === "individual" || lower === "retail") {
        return "individuals";
      }
      if (lower === "business" || lower === "enterprise" || lower === "smb" || lower === "corporate") {
        return "businesses";
      }
      if (lower === "freelancer" || lower === "freelancers" || lower === "contractor") {
        return "freelancers";
      }
      if (lower === "developer" || lower === "developers") {
        return "developers";
      }
      if (lower === "institutional" || lower === "institutions") {
        return "institutions";
      }
      return lower ? `${lower} customers` : "";
    })
    .filter(Boolean);

  const unique = [...new Set(mapped)];
  if (unique.length === 1) return `For ${unique[0]},`;
  if (unique.length >= 2) return `For ${joinOxford(unique.slice(0, 3))},`;
  if (record.worldBank) return "For remittance senders,";
  return "Profile and scope:";
}

function formatDbFeeSentence(record: DirectoryDetailRecord): string | null {
  const fee = record.dbFees[0];
  if (!fee) return null;
  if (fee.summary) {
    return ensurePeriod(stripEmojis(stripRawUrlsFromText(fee.summary).clean));
  }
  const parts: string[] = [];
  if (fee.percentBps !== null && Number.isFinite(fee.percentBps)) {
    const pct = (fee.percentBps / 100).toFixed(2).replace(/\.?0+$/, "");
    parts.push(`${pct}% (${fee.percentBps} bps)`);
  }
  if (fee.fixedAmount) {
    parts.push(
      fee.fixedCurrency ? `${fee.fixedCurrency} ${fee.fixedAmount}` : fee.fixedAmount,
    );
  }
  if (fee.fxSpreadBps !== null && Number.isFinite(fee.fxSpreadBps)) {
    const spreadPct = (fee.fxSpreadBps / 100).toFixed(2).replace(/\.?0+$/, "");
    parts.push(`${spreadPct}% FX spread`);
  }
  if (parts.length === 0) return null;
  const scope = fee.product ? ` for ${cleanLabel(fee.product)}` : "";
  return `Recorded fee structure${scope}: ${parts.join(" plus ")}.`;
}

function describeScheduleSummary(
  record: DirectoryDetailRecord,
  schedule: DirectoryPublishedSchedule,
): string {
  const status = schedule.partial
    ? "a partial published reference schedule (with missing inputs disclosed below)"
    : "a complete published fee schedule";
  const product = cleanLabel(schedule.product);
  const methods =
    schedule.payMethods.length > 0
      ? ` covering ${formatCappedList(schedule.payMethods.map(humanizePayMethod), 3)}`
      : "";
  const observed = formatUtcDate(schedule.observedAt);
  const observedPart = observed ? ` (observed ${observed})` : "";
  return `${record.name} has ${status}${product ? ` for ${product}` : ""}${methods}${observedPart}.`;
}

function summarizeWorldBankCosts(wb: DirectoryWorldBankSummary): string {
  const totalCosts = wb.samples
    .map((s) => s.totalCostPct)
    .filter((v): v is number => v !== null && Number.isFinite(v));
  const sampleWord = plural(wb.sampleCount, "corridor sample", "corridor samples");
  if (totalCosts.length === 0) {
    return `Railor tracks ${wb.sampleCount} historical ${sampleWord} in the World Bank Remittance Prices Worldwide survey (${cleanLabel(wb.period)}); this is a historical benchmark, not a live quote.`;
  }
  const min = Math.min(...totalCosts);
  const max = Math.max(...totalCosts);
  const range =
    Math.abs(max - min) < 0.005
      ? `${min.toFixed(2)}%`
      : `${min.toFixed(2)}% to ${max.toFixed(2)}%`;
  return `In the World Bank Remittance Prices Worldwide survey (${cleanLabel(wb.period)}), total surveyed cost ranged around ${range} across ${totalCosts.length} priced ${plural(totalCosts.length, "sample", "samples")} (historical benchmark, not a live quote).`;
}

function cleanAndRegister(
  raw: string,
  registry: CitationRegistry,
  defaultKind: DirectorySourceLink["kind"] = "evidence",
  fallbackUrls: readonly (string | null | undefined)[] = [],
): { clean: string; citationNums: number[]; hadColonBeforeUrl: boolean } {
  const { clean, extracted, hadColonBeforeUrl } = extractUrlsInternal(raw);
  const nums: Array<number | null> = [];
  for (const item of extracted) {
    nums.push(
      registry.register({
        url: item.url,
        kind: defaultKind,
        observedAt: item.observedAt,
      }),
    );
  }
  if (nums.filter((n) => n !== null).length === 0) {
    for (const u of fallbackUrls) {
      if (u) {
        nums.push(registry.register({ url: u, kind: defaultKind }));
      }
    }
  }
  return {
    clean: stripEmojis(clean),
    citationNums: dedupeNums(nums),
    hadColonBeforeUrl,
  };
}

function findFact(record: DirectoryDetailRecord, label: string) {
  const lower = label.toLowerCase();
  return record.facts.find((f) => f.label.trim().toLowerCase() === lower) ?? null;
}

function firstSentenceClean(text: string, maxChars: number): string {
  const sentences = splitSentences(text);
  const first = sentences[0] ?? text;
  return ensurePeriod(truncateClean(first, maxChars));
}

function toNetworkLogoSlug(label: string): string {
  const key = label
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
  if (
    key === "bnb" ||
    key === "bsc" ||
    key === "binance-smart-chain" ||
    key === "bnb-smart-chain"
  ) {
    return "bnb-chain";
  }
  if (key.startsWith("arbitrum")) return "arbitrum";
  if (key.startsWith("optimism") || key === "op-mainnet" || key === "op") return "optimism";
  if (key.startsWith("polygon") || key === "matic") return "polygon";
  if (key.startsWith("avalanche") || key === "avax") return "avalanche";
  if (key.startsWith("ethereum") || key === "eth") return "ethereum";
  if (key.startsWith("solana") || key === "sol") return "solana";
  if (key.startsWith("stellar") || key === "xlm") return "stellar";
  if (key.startsWith("tron") || key === "trx") return "tron";
  if (key.startsWith("ton")) return "ton";
  if (key.startsWith("base")) return "base";
  if (key.startsWith("celo")) return "celo";
  if (key.startsWith("arc")) return "arc";
  if (key.startsWith("plasma")) return "plasma";
  if (key.startsWith("tempo")) return "tempo";
  return key || "network";
}

function formatNetworkDisplayName(raw: string): string {
  const trimmed = cleanLabel(raw);
  if (!trimmed) return "On-chain";
  const slug = toNetworkLogoSlug(trimmed);
  switch (slug) {
    case "base":
      return "Base";
    case "ethereum":
      return "Ethereum";
    case "polygon":
      return "Polygon";
    case "arbitrum":
      return "Arbitrum";
    case "solana":
      return "Solana";
    case "tron":
      return "TRON";
    case "avalanche":
      return "Avalanche";
    case "optimism":
      return "Optimism";
    case "bnb-chain":
      return "BNB Chain";
    case "celo":
      return "Celo";
    case "stellar":
      return "Stellar";
    case "ton":
      return "TON";
    case "arc":
      return "Arc";
    case "plasma":
      return "Plasma";
    case "tempo":
      return "Tempo";
    default:
      return truncateClean(trimmed, 18);
  }
}

function extractShortFeeBadge(record: DirectoryDetailRecord): string | null {
  const recvFee = record.receivingProduct?.fee;
  if (recvFee) {
    const clean = cleanLabel(recvFee);
    const allIn = /\b(\d+(?:\.\d+)?%)\s+all[\s-]+inclusive\b/i.exec(clean);
    if (allIn) return `${allIn[1]} all-in`;
    const pct = /^(?:flat\s+)?(\d+(?:\.\d+)?%)(?:\s+flat)?(?:[,.;\s]|$)/i.exec(clean);
    if (pct) return `${pct[1]} fee`;
    const flatAmt = /\b((?:USD|EUR|GBP|INR)\s*\d+(?:\.\d+)?|\$\d+(?:\.\d+)?)\s*flat\b/i.exec(clean) ??
      /\bflat\s+((?:USD|EUR|GBP|INR)\s*\d+(?:\.\d+)?|\$\d+(?:\.\d+)?)\b/i.exec(clean);
    if (flatAmt) return `${flatAmt[1]!.replace(/\s+/g, " ")} flat`;
    const rangeAmt = /\b(\$\d+\s*[\u2013-]\s*\$?\d+)\b/.exec(clean);
    if (rangeAmt) return rangeAmt[1]!.replace(/\s+/g, "");
  }

  const venueFee = record.cryptoVenue?.feeSummary;
  if (venueFee) {
    const clean = cleanLabel(venueFee);
    const taker = /\b(\d+(?:\.\d+)?%)\s*(?:taker|spot|trading)?\b/i.exec(clean);
    if (taker) {
      return /taker/i.test(clean) ? `${taker[1]} taker` : `${taker[1]} fee`;
    }
  }

  const dbFee = record.dbFees[0];
  if (dbFee && dbFee.percentBps !== null && Number.isFinite(dbFee.percentBps) && dbFee.percentBps > 0 && !dbFee.fixedAmount) {
    const pct = (dbFee.percentBps / 100).toFixed(2).replace(/\.?0+$/, "");
    return `${pct}% fee`;
  }

  return null;
}

function shortTiming(record: DirectoryDetailRecord): string | null {
  const candidates = [
    record.delivery?.headline,
    record.receivingProduct?.delivery?.split(/\s*[\u2014-]{1,2}\s*/)[0],
    record.advertisedSettlement,
  ];
  for (const raw of candidates) {
    if (!raw) continue;
    const stripped = cleanLabel(raw)
      .replace(/\s*\([^)]*\)/g, "")
      .replace(/\s+/g, " ")
      .replace(/\.$/, "")
      .trim();
    if (!stripped || /^not (published|stated)/i.test(stripped)) continue;
    return truncateClean(stripped, 28);
  }
  return null;
}

function shortRails(rails: readonly string[], maxItems = 2): string | null {
  const cleaned = [...new Set(rails.map(cleanLabel).filter(Boolean))];
  if (cleaned.length === 0) return null;
  const preferred = ["ACH", "SEPA", "FPS", "SWIFT", "Fedwire", "IMPS", "NEFT", "UPI", "Wire", "PIX", "SPEI"];
  const ranked = [...cleaned].sort((a, b) => {
    const ia = preferred.findIndex((p) => a.toUpperCase().includes(p.toUpperCase()));
    const ib = preferred.findIndex((p) => b.toUpperCase().includes(p.toUpperCase()));
    const sa = ia === -1 ? 99 : ia;
    const sb = ib === -1 ? 99 : ib;
    return sa - sb || a.length - b.length;
  });
  const picked = ranked.slice(0, maxItems);
  const joined = picked.join(" / ");
  if (joined.length <= 24) return joined;
  return truncateClean(picked[0]!, 24);
}

function basisLabelFor(record: DirectoryDetailRecord): string {
  switch (record.pricingTier) {
    case "live_quote":
      return "Live quote";
    case "complete_schedule":
      return "Verified schedule";
    case "partial_schedule":
      return "Partial schedule";
    case "survey_only":
      return "Historical survey";
    case "directory_only":
    default:
      return record.routes.length > 0 ||
        record.paymentRails.length > 0 ||
        record.blockchains.length > 0
        ? "Recorded rails"
        : "Directory record";
  }
}

function pickDiagramSourceRef(
  record: DirectoryDetailRecord,
  registry: CitationRegistry,
): ProviderFlowSpec["sourceRef"] {
  const candidates: Array<string | null | undefined> = [];
  if (record.receivingProduct) {
    candidates.push(
      record.publishedSchedules[0]?.sourceUrl,
      record.pricingPageUrl,
      record.receivingProduct.url,
      record.websiteUrl,
    );
  } else if (record.cryptoVenue) {
    candidates.push(
      record.cryptoVenue.sourceUrl,
      record.pricingPageUrl,
      record.websiteUrl,
    );
  } else if (record.pricingTier === "survey_only" && record.worldBank) {
    candidates.push(record.worldBank.sourceUrl, record.websiteUrl);
  } else {
    candidates.push(
      record.publishedSchedules[0]?.sourceUrl,
      record.pricingPageUrl,
      record.delivery?.sourceUrl,
      record.websiteUrl,
      record.worldBank?.sourceUrl,
    );
  }

  for (const raw of candidates) {
    const found = registry.findByUrl(raw);
    if (found) {
      return { domain: found.domain, url: found.url, refNum: found.refNum };
    }
  }

  const first = registry.all()[0];
  if (first) {
    return { domain: first.domain, url: first.url, refNum: first.refNum };
  }
  return null;
}

function buildFlowDiagram(
  record: DirectoryDetailRecord,
  registry: CitationRegistry,
): ProviderFlowSpec {
  const name = cleanLabel(record.name) || "Provider";
  const basisLabel = basisLabelFor(record);
  const sourceRef = pickDiagramSourceRef(record, registry);

  // Archetype 1: Indian export collections (`receivingProduct`).
  if (record.receivingProduct) {
    const rp = record.receivingProduct;
    const srcCurr = [...new Set(rp.currencies.map((c) => c.trim().toUpperCase()).filter(isTicker))];
    const inboundRails = record.paymentRails.filter(
      (r) => !/^(neft|imps|rtgs|upi)$/i.test(r.trim()),
    );
    const inrRails = record.paymentRails.filter((r) =>
      /^(neft|imps|rtgs|upi)$/i.test(r.trim()),
    );
    const receiptText = cleanLabel(rp.receipt ?? record.publishedSchedules[0]?.receipt ?? "");
    let centerSublabel = "Export account";
    if (receiptText) {
      if (/(?:automatic|automated)\s+e?-?fira/i.test(receiptText)) {
        centerSublabel = "Automatic e-FIRA";
      } else if (/e?-?fira/i.test(receiptText)) {
        centerSublabel = "FIRA issued";
      } else if (/e?-?firc/i.test(receiptText)) {
        centerSublabel = "e-FIRC available";
      } else if (/firs/i.test(receiptText)) {
        centerSublabel = "FIRS issued";
      }
    } else if (record.publishedSchedules.some((s) => s.taxIncluded === true)) {
      centerSublabel = "Tax included";
    }

    return {
      caption: `How ${name} settles export payments`,
      source: {
        eyebrow: "FOREIGN CLIENT",
        title: "Client bank",
        subtitle: srcCurr.length > 0 ? formatShortTickers(srcCurr, 3) : "Foreign invoice",
        currencies: srcCurr.slice(0, 3),
      },
      inboundLabel: shortRails(inboundRails, 3) ?? "Local bank / wire",
      inboundNetwork: null,
      centerBadge: extractShortFeeBadge(record) ?? (record.hasCompleteSchedule ? "Published fee" : "Partial fee"),
      centerSublabel,
      outboundLabel: shortTiming(record) ?? "Bank settlement",
      destination: {
        eyebrow: "INDIAN BANK",
        title: "INR payout",
        subtitle: inrRails.length > 0 ? inrRails.slice(0, 2).join(" / ") : "Local INR account",
        currencies: ["INR"],
      },
      sourceRef,
      basisLabel,
    };
  }

  // Archetype 2: Crypto exchange / partner ramp (`cryptoVenue`).
  if (record.cryptoVenue) {
    const venue = record.cryptoVenue;
    const assets = [...new Set((venue.assets.length > 0 ? venue.assets : record.assets).map((a) => a.trim().toUpperCase()).filter(isTicker))];
    const fiats =
      venue.kind === "india_exchange"
        ? ["INR"]
        : [...new Set((venue.currencies.length > 0 ? venue.currencies : record.currencies).map((c) => c.trim().toUpperCase()).filter(isTicker))];
    const networks = venue.networks.length > 0 ? venue.networks : record.blockchains;
    const primaryNet = record.converterDefaults.network ?? networks[0] ?? null;
    const primaryNetSlug = primaryNet ? toNetworkLogoSlug(primaryNet) : null;
    const primaryNetLabel = primaryNet ? formatNetworkDisplayName(primaryNet) : "On-chain";
    const netChip =
      primaryNet && networks.length > 1
        ? `${primaryNetLabel} +${networks.length - 1}`
        : primaryNetLabel;

    if (venue.kind === "partner_ramp") {
      return {
        caption: `How ${name} bridges fiat and ${assets[0] ?? "crypto"}`,
        source: {
          eyebrow: "FUNDING",
          title: fiats.length === 1 ? `${fiats[0]} payment` : "Local currency",
          subtitle: fiats.length > 0 ? formatShortTickers(fiats, 3) : "Fiat funding",
          currencies: fiats.slice(0, 3),
        },
        inboundLabel: shortRails(record.paymentRails, 2) ?? "Fiat rail",
        inboundNetwork: null,
        centerBadge: extractShortFeeBadge(record) ?? (record.hasLiveQuote ? "Live quote" : "Partner ramp"),
        centerSublabel: "On / off-ramp",
        outboundLabel: shortTiming(record) ?? netChip,
        destination: {
          eyebrow: "WALLET",
          title: assets.length > 0 ? assets.slice(0, 2).join(" / ") : "Digital wallet",
          subtitle:
            networks.length > 1
              ? `${networks.length} supported networks`
              : primaryNet
                ? `${primaryNetLabel} network`
                : "On-chain delivery",
          currencies: assets.slice(0, 3),
        },
        sourceRef,
        basisLabel,
      };
    }

    const isIndia = venue.kind === "india_exchange";
    return {
      caption: isIndia
        ? `How ${name} converts ${assets[0] ?? "stablecoins"} to INR`
        : `How ${name} settles ${assets[0] ?? "stablecoins"} to fiat`,
      source: {
        eyebrow: "WALLET DEPOSIT",
        title: assets.length > 0 ? assets.slice(0, 2).join(" / ") : "Crypto asset",
        subtitle:
          networks.length > 1
            ? `${networks.length} supported networks`
            : primaryNet
              ? `${primaryNetLabel} network`
              : "On-chain transfer",
        currencies: assets.slice(0, 3),
      },
      inboundLabel: netChip,
      inboundNetwork: primaryNetSlug,
      centerBadge:
        extractShortFeeBadge(record) ?? (record.hasLiveQuote ? "Live order book" : "Spot venue"),
      centerSublabel: isIndia ? "India VDA venue" : "Spot conversion",
      outboundLabel: shortTiming(record) ?? shortRails(record.paymentRails, 2) ?? "Local bank payout",
      destination: {
        eyebrow: isIndia ? "INDIAN BANK" : "LOCAL BANK",
        title: fiats.length === 1 ? `${fiats[0]} account` : "Fiat payout",
        subtitle: fiats.length > 0 ? formatShortTickers(fiats, 3) : "Bank account",
        currencies: fiats.slice(0, 3),
      },
      sourceRef,
      basisLabel,
    };
  }

  // Archetype 3: Stablecoin / multi-chain infrastructure.
  if (
    record.blockchains.length > 0 &&
    (record.assets.length > 0 || record.converterDefaults.mode === "stablecoin")
  ) {
    const assets = [...new Set(record.assets.map((a) => a.trim().toUpperCase()).filter(isTicker))];
    const fallbackAssets =
      assets.length > 0
        ? assets
        : record.converterDefaults.asset
          ? [record.converterDefaults.asset]
          : [];
    const fiats = [...new Set(record.currencies.map((c) => c.trim().toUpperCase()).filter(isTicker))];
    const primaryNet = record.converterDefaults.network ?? record.blockchains[0]!;
    const primaryNetLabel = formatNetworkDisplayName(primaryNet);
    const netChip =
      record.blockchains.length > 1
        ? `${primaryNetLabel} +${record.blockchains.length - 1}`
        : primaryNetLabel;

    return {
      caption: `How ${name} routes digital-asset flows`,
      source: {
        eyebrow: "ON-CHAIN SOURCE",
        title: fallbackAssets.length > 0 ? fallbackAssets.slice(0, 2).join(" / ") : "Digital wallet",
        subtitle:
          record.blockchains.length === 1
            ? `${primaryNetLabel} network`
            : `${record.blockchains.length} blockchain networks`,
        currencies: fallbackAssets.slice(0, 3),
      },
      inboundLabel: netChip,
      inboundNetwork: toNetworkLogoSlug(primaryNet),
      centerBadge:
        record.hasLiveQuote
          ? "Live quote"
          : extractShortFeeBadge(record) ?? (record.hasApi ? "API rail" : "Recorded rail"),
      centerSublabel: truncateClean(cleanLabel(record.primaryCategory) || "Infrastructure", 26),
      outboundLabel:
        shortTiming(record) ??
        shortRails(record.paymentRails, 2) ??
        (fiats.length > 0 ? "Fiat settlement" : "On-chain"),
      destination:
        fiats.length > 0
          ? {
              eyebrow: "SETTLEMENT",
              title: fiats.length === 1 ? `${fiats[0]} payout` : "Fiat payout",
              subtitle: formatShortTickers(fiats, 3),
              currencies: fiats.slice(0, 3),
            }
          : {
              eyebrow: "DESTINATION",
              title: "Recipient wallet",
              subtitle: record.scopeLabel ? truncateClean(record.scopeLabel, 26) : "On-chain settlement",
              currencies: fallbackAssets.slice(0, 3),
            },
      sourceRef,
      basisLabel,
    };
  }

  // Archetype 4: World Bank RPW survey-only bank / MTO.
  if (record.worldBank && !record.hasLiveQuote && !record.hasPublishedSchedule) {
    const wb = record.worldBank;
    const fromCurr = [...new Set(wb.sourceCurrencies.map((c) => c.trim().toUpperCase()).filter(isTicker))];
    const fromSet = new Set(fromCurr);
    const toCurr = [...new Set(record.currencies.map((c) => c.trim().toUpperCase()).filter((c) => isTicker(c) && !fromSet.has(c)))];
    const firstChannel = wb.samples.map((s) => s.channel).find((c): c is string => Boolean(c?.trim()));
    const firstSpeed = wb.samples.map((s) => s.speed).find((s): s is string => Boolean(s?.trim()));
    const costs = wb.samples
      .map((s) => s.totalCostPct)
      .filter((v): v is number => v !== null && Number.isFinite(v));

    let badge = `RPW ${cleanLabel(wb.period)}`;
    if (costs.length > 0) {
      const min = Math.min(...costs);
      const max = Math.max(...costs);
      badge =
        Math.abs(max - min) < 0.005
          ? `${min.toFixed(2)}% surveyed`
          : `${min.toFixed(1)}%–${max.toFixed(1)}% cost`;
    }

    const singleDest = wb.receivingCountries.length === 1;
    const destTitle = singleDest
      ? truncateClean(
          wb.samples[0]?.toCountryName || resolveCountryName(record, wb.receivingCountries[0]!),
          22,
        )
      : wb.receivingCountries.length > 1
        ? `${wb.receivingCountries.length} countries`
        : "Recipient market";

    return {
      caption: `Surveyed remittance flow for ${name}`,
      source: {
        eyebrow: "SENDER",
        title: "Origin market",
        subtitle: fromCurr.length > 0 ? formatShortTickers(fromCurr, 3) : "Surveyed corridor",
        currencies: fromCurr.slice(0, 3),
      },
      inboundLabel: firstChannel ? truncateClean(cleanLabel(firstChannel), 24) : "Surveyed channel",
      inboundNetwork: null,
      centerBadge: truncateClean(badge, 24),
      centerSublabel: truncateClean(cleanLabel(wb.providerType) || "Remittance provider", 26),
      outboundLabel: firstSpeed ? truncateClean(cleanLabel(firstSpeed), 26) : "Surveyed speed",
      destination: {
        eyebrow: "RECIPIENT",
        title: destTitle,
        subtitle: `${wb.sampleCount} RPW ${plural(wb.sampleCount, "sample", "samples")} (${cleanLabel(wb.period)})`,
        currencies: toCurr.slice(0, 3),
      },
      sourceRef,
      basisLabel,
    };
  }

  // Archetype 5: General fiat transfer app, bank, business rail, or directory listing.
  const routeFrom = record.routes
    .map((r) => r.fromCurrency?.trim().toUpperCase())
    .filter((c): c is string => Boolean(c && isTicker(c)));
  const routeTo = record.routes
    .map((r) => r.toCurrency?.trim().toUpperCase())
    .filter((c): c is string => Boolean(c && isTicker(c)));
  const quickFrom = record.converterDefaults.quickCorridors
    .map((q) => q.from.trim().toUpperCase())
    .filter(isTicker);
  const quickTo = record.converterDefaults.quickCorridors
    .map((q) => q.to.trim().toUpperCase())
    .filter(isTicker);
  const knownFiats = rankCurrenciesForDisplay(
    record.currencies.map((c) => c.trim().toUpperCase()).filter(isTicker),
  );

  // For broad multi-currency providers (10+ currencies), prefer their major global currencies
  // over narrow single-corridor DB samples so the diagram shows recognizable rails.
  const useBroadFiats = knownFiats.length >= 10 && record.hasLiveQuote;
  const allFrom = rankCurrenciesForDisplay(
    useBroadFiats
      ? knownFiats
      : routeFrom.length > 0
        ? routeFrom
        : quickFrom.length > 0
          ? quickFrom
          : knownFiats,
  );
  const fromSet = new Set(allFrom.slice(0, useBroadFiats ? 3 : 1));
  const allTo = rankCurrenciesForDisplay(
    useBroadFiats
      ? knownFiats.filter((c) => !fromSet.has(c))
      : routeTo.length > 0
        ? routeTo
        : quickTo.length > 0
          ? quickTo
          : knownFiats.filter((c) => !fromSet.has(c)),
  );

  const srcTickers = allFrom.slice(0, 3);
  const dstTickers = (allTo.length > 0 ? allTo : knownFiats.length === 1 ? knownFiats : []).slice(0, 3);
  const scheduleMethods = record.publishedSchedules.flatMap((s) => s.payMethods);
  const inboundLabel =
    shortRails(record.paymentRails, 2) ?? shortRails(scheduleMethods, 2) ?? "Funding rail";

  const isBusinessOnly =
    record.audiences.includes("Business") && !record.audiences.includes("Personal");

  const centerBadge = record.hasLiveQuote
    ? "Live quote"
    : extractShortFeeBadge(record) ??
      (record.hasCompleteSchedule
        ? "Published fee"
        : record.hasPublishedSchedule
          ? "Partial schedule"
          : "Directory listing");

  const destTitle =
    dstTickers.length === 1
      ? `${dstTickers[0]} payout`
      : record.countryCount > 0
        ? `${record.countryCount} ${plural(record.countryCount, "country", "countries")}`
        : "Recipient";

  return {
    caption: `How ${name} moves funds`,
    source: {
      eyebrow: "ORIGIN",
      title: isBusinessOnly ? "Business sender" : "Sender",
      subtitle:
        allFrom.length > 0
          ? formatShortTickers(allFrom, 3)
          : record.regions[0]
            ? truncateClean(cleanLabel(record.regions[0]), 26)
            : "Recorded origin",
      currencies: srcTickers,
    },
    inboundLabel,
    inboundNetwork: null,
    centerBadge,
    centerSublabel: truncateClean(cleanLabel(record.primaryCategory) || "Payment service", 26),
    outboundLabel: shortTiming(record) ?? "Bank / local payout",
    destination: {
      eyebrow: "DESTINATION",
      title: destTitle,
      subtitle:
        allTo.length > 0
          ? formatShortTickers(allTo, 3)
          : record.scopeLabel
            ? truncateClean(cleanLabel(record.scopeLabel), 26)
            : "Recipient account",
      currencies: dstTickers,
    },
    sourceRef,
    basisLabel,
  };
}

/**
 * Deterministically synthesize a factual, deduplicated, zero-emoji editorial article
 * and 3-step visual money-flow spec strictly from `DirectoryDetailRecord`.
 */
export function buildProviderArticle(record: DirectoryDetailRecord): ProviderArticle {
  const registry = seedCitations(record);
  const seen = new SeenTextTracker();
  const paragraphs: ArticleParagraph[] = [];
  const keyBullets: ArticleBullet[] = [];
  const extraPricingNotes: ArticleParagraph[] = [];

  const primaryOverviewUrl =
    record.receivingProduct?.url ??
    record.cryptoVenue?.sourceUrl ??
    (record.pricingTier === "survey_only" ? record.worldBank?.sourceUrl : null) ??
    record.websiteUrl;

  const primaryPricingUrl =
    record.publishedSchedules[0]?.sourceUrl ??
    record.pricingPageUrl ??
    record.cryptoVenue?.sourceUrl ??
    record.receivingProduct?.url ??
    record.pricingReview?.sourceUrl ??
    null;

  // ── Para 1: Opening overview (plain lead) ────────────────────────────
  const isNarrowRegionalTaxLead = (raw: string): boolean =>
    record.countryCount >= 10 &&
    /\b(?:applies\s+\d+%\s+(?:gst|vat)|should be checked for the charges)\b/i.test(raw);

  const rawLeadCandidate = record.overviewParagraphs[0] || record.summary;
  const rawLead =
    rawLeadCandidate && isNarrowRegionalTaxLead(rawLeadCandidate)
      ? record.overviewParagraphs.find((p) => !isNarrowRegionalTaxLead(p)) ??
        `${cleanLabel(record.name)} is a ${lowercaseProsePhrase(record.primaryCategory) || "payment provider"} serving ${record.countryCount} ${plural(record.countryCount, "country", "countries")} across ${Math.max(record.currencyCount, record.currencies.length)} currencies${record.hasLiveQuote ? ", with live public rate quotes available in Railor" : ""}.`
      : rawLeadCandidate;
  if (rawLead) {
    const leadRes = cleanAndRegister(rawLead, registry, "evidence", [primaryOverviewUrl]);
    if (leadRes.clean) {
      const text = ensurePeriod(leadRes.clean);
      seen.record(text);
      paragraphs.push({
        text,
        citationNums: leadRes.citationNums,
      });
    }
  }

  // Fallback if rawLead was somehow empty after URL stripping.
  if (paragraphs.length === 0) {
    const fallbackText = ensurePeriod(
      `${cleanLabel(record.name)} is listed as a ${cleanLabel(record.primaryCategory).toLowerCase() || "payment provider"} in Railor's provider directory.`,
    );
    seen.record(fallbackText);
    paragraphs.push({
      text: fallbackText,
      citationNums: dedupeNums([registry.findByUrl(record.websiteUrl)?.refNum]),
    });
  }

  // ── Para 2: Audience & customer context ──────────────────────────────
  const leadBold2 = audienceLeadBold(record);
  let audienceText = "";
  let audienceCites: number[] = [];

  if (record.customerProfileNote) {
    const res = cleanAndRegister(record.customerProfileNote, registry, "evidence", [
      primaryOverviewUrl,
    ]);
    const filtered = seen.filterUnseenSentences(res.clean);
    if (filtered) {
      audienceText = ensurePeriod(
        leadBold2.endsWith(",") ? lowercaseLeadIfSafe(filtered, record.name) : filtered,
      );
      audienceCites = res.citationNums;
    }
  }

  if (!audienceText) {
    const pieces: string[] = [];
    if (record.useCases.length > 0) {
      pieces.push(
        `${cleanLabel(record.name)} is categorized for ${formatCappedList(record.useCases.map(lowercaseProsePhrase), 3)}`,
      );
    } else if (record.worldBank) {
      pieces.push(
        `${cleanLabel(record.name)} appears as a ${lowercaseProsePhrase(record.worldBank.providerType)} in the World Bank remittance survey (${cleanLabel(record.worldBank.period)})`,
      );
    } else {
      pieces.push(
        `${cleanLabel(record.name)} is tracked under ${cleanLabel(record.primaryCategory)}`,
      );
    }

    if (record.dbProducts.length > 0) {
      const prodNames = formatCappedList(record.dbProducts.map((p) => cleanLabel(p.name)), 3);
      pieces[0] = `${pieces[0]}, with recorded products including ${prodNames}`;
    }
    if (record.rampSupport.length > 0) {
      pieces.push(`Recorded ramp capabilities cover ${formatCappedList(record.rampSupport.map(lowercaseProsePhrase), 3)}`);
    }

    const candidate = pieces.map(ensurePeriod).join(" ");
    const filtered = seen.filterUnseenSentences(candidate);
    if (filtered) {
      audienceText = leadBold2.endsWith(",")
        ? lowercaseLeadIfSafe(filtered, record.name)
        : filtered;
      audienceCites = dedupeNums([registry.findByUrl(primaryOverviewUrl)?.refNum]);
    }
  }

  if (audienceText && paragraphs.length < MAX_PARAGRAPHS) {
    seen.record(audienceText);
    paragraphs.push({
      leadBold: leadBold2,
      text: audienceText,
      citationNums: audienceCites,
    });
  }

  // ── Para 3: Pricing and FX ───────────────────────────────────────────
  const pushPricingPara = (raw: string, fallbackUrl?: string | null) => {
    if (!raw || paragraphs.length >= MAX_PARAGRAPHS) return false;
    const res = cleanAndRegister(raw, registry, "pricing", [fallbackUrl ?? primaryPricingUrl]);
    const filtered = seen.filterUnseenSentences(res.clean);
    if (!filtered) return false;
    const text = ensurePeriod(filtered);
    seen.record(text);
    paragraphs.push({
      leadBold: "Pricing and FX:",
      text,
      citationNums: res.citationNums,
    });
    return true;
  };

  let addedPricingPara = false;
  if (record.receivingProduct?.fee) {
    addedPricingPara = pushPricingPara(
      record.receivingProduct.fee,
      record.publishedSchedules[0]?.sourceUrl ?? record.receivingProduct.url,
    );
    if (!addedPricingPara && record.publishedSchedules[0]) {
      addedPricingPara = pushPricingPara(
        describeScheduleSummary(record, record.publishedSchedules[0]),
        record.publishedSchedules[0].sourceUrl,
      );
    }
  }
  if (!addedPricingPara && record.cryptoVenue?.feeSummary) {
    const combo = record.cryptoVenue.withdrawalNote
      ? `${ensurePeriod(record.cryptoVenue.feeSummary)} ${ensurePeriod(record.cryptoVenue.withdrawalNote)}`
      : record.cryptoVenue.feeSummary;
    addedPricingPara = pushPricingPara(combo, record.cryptoVenue.sourceUrl);
  }
  if (!addedPricingPara && record.hasLiveQuote) {
    const adapters =
      record.liveQuoteAdapters.length > 0
        ? ` via ${formatCappedList(record.liveQuoteAdapters.map(cleanLabel), 3)}`
        : "";
    const scheduleExtra = record.publishedSchedules[0]
      ? ` ${describeScheduleSummary(record, record.publishedSchedules[0])}`
      : "";
    addedPricingPara = pushPricingPara(
      `Railor retrieves live public rate quotes for ${cleanLabel(record.name)}${adapters}.${scheduleExtra}`,
      primaryPricingUrl ?? record.websiteUrl,
    );
  }
  if (!addedPricingPara && record.publishedSchedules[0]) {
    addedPricingPara = pushPricingPara(
      describeScheduleSummary(record, record.publishedSchedules[0]),
      record.publishedSchedules[0].sourceUrl,
    );
  }
  if (!addedPricingPara && record.pricingReview?.summary) {
    addedPricingPara = pushPricingPara(
      record.pricingReview.summary,
      record.pricingReview.sourceUrl,
    );
  }
  if (!addedPricingPara) {
    const dbFeeSentence = formatDbFeeSentence(record);
    if (dbFeeSentence) {
      addedPricingPara = pushPricingPara(dbFeeSentence, primaryPricingUrl);
    }
  }
  if (!addedPricingPara && record.worldBank) {
    addedPricingPara = pushPricingPara(
      summarizeWorldBankCosts(record.worldBank),
      record.worldBank.sourceUrl,
    );
  }
  if (!addedPricingPara) {
    const feeFact = findFact(record, "Fees");
    if (feeFact) {
      addedPricingPara = pushPricingPara(feeFact.value, feeFact.sourceUrl);
    }
  }
  if (!addedPricingPara) {
    pushPricingPara(
      `No live public quote feed or structured fee schedule is currently recorded for ${cleanLabel(record.name)} in Railor's registries; confirm fees and exchange rates directly before transacting.`,
      record.websiteUrl,
    );
  }

  // ── Para 4: Supported rails and reach ────────────────────────────────
  if (paragraphs.length < MAX_PARAGRAPHS) {
    const reachSentences: string[] = [];
    const geoParts: string[] = [];
    if (record.countryCount > 0) {
      geoParts.push(`${record.countryCount} ${plural(record.countryCount, "country", "countries")}`);
    }
    if (record.currencyCount > 0 || record.currencies.length > 0) {
      const currCount = Math.max(record.currencyCount, record.currencies.length);
      const currPreview =
        record.currencies.length > 0
          ? ` (${formatCappedList(record.currencies, 6, currCount)})`
          : "";
      geoParts.push(`${currCount} fiat ${plural(currCount, "currency", "currencies")}${currPreview}`);
    }
    if (geoParts.length > 0) {
      const regionSuffix =
        record.regions.length > 0 && record.regions.length <= 4
          ? ` across ${formatCappedList(record.regions.map(cleanLabel), 4)}`
          : "";
      reachSentences.push(`Recorded coverage spans ${joinOxford(geoParts)}${regionSuffix}.`);
    } else if (record.scopeLabel) {
      reachSentences.push(`Recorded geographic scope is ${cleanLabel(record.scopeLabel)}.`);
    }

    if (record.assets.length > 0) {
      reachSentences.push(
        `Supported digital assets include ${formatCappedList(record.assets.map(cleanLabel), 6)}.`,
      );
    }
    if (record.paymentRails.length > 0) {
      reachSentences.push(
        `Documented payment rails include ${formatCappedList(record.paymentRails.map(cleanLabel), 6)}.`,
      );
    }
    if (record.blockchains.length > 0) {
      reachSentences.push(
        `On-chain support covers ${record.blockchains.length} ${plural(record.blockchains.length, "network", "networks")}: ${formatCappedList(record.blockchains.map(cleanLabel), 6)}.`,
      );
    }

    if (reachSentences.length > 0) {
      const filtered = seen.filterUnseenSentences(reachSentences.join(" "));
      if (filtered) {
        seen.record(filtered);
        paragraphs.push({
          leadBold: "Supported rails and reach:",
          text: ensurePeriod(filtered),
          citationNums: dedupeNums([
            registry.findByUrl(record.websiteUrl)?.refNum ??
              registry.findByUrl(record.worldBank?.sourceUrl)?.refNum,
          ]),
        });
      }
    }
  }

  // ── Para 5: Developer & API access (only if hasApi) ──────────────────
  if (record.hasApi && paragraphs.length < MAX_PARAGRAPHS) {
    const apiParts: string[] = [];
    if (record.hasConnectedAdapter) {
      apiParts.push(
        `${cleanLabel(record.name)} offers developer APIs and has a built-in Railor connector adapter for bring-your-own-credentials quoting`,
      );
    } else {
      apiParts.push(`${cleanLabel(record.name)} provides recorded developer API access`);
    }
    const caps: string[] = [];
    if (record.hasSandbox) caps.push("a sandbox environment");
    if (record.hasWebhooks) caps.push("webhooks");
    if (caps.length > 0) {
      apiParts[0] = `${apiParts[0]}, including ${joinOxford(caps)}`;
    }
    if (record.sdkLanguages.length > 0) {
      apiParts.push(
        `Documented SDKs include ${formatCappedList(record.sdkLanguages.map(cleanLabel), 5)}`,
      );
    }
    const apiText = apiParts.map(ensurePeriod).join(" ");
    if (!seen.isDuplicate(apiText)) {
      seen.record(apiText);
      paragraphs.push({
        leadBold: "Developer & API access:",
        text: apiText,
        citationNums: dedupeNums([
          registry.findByUrl(record.docsUrl)?.refNum ??
            registry.firstByKind("docs")?.refNum ??
            registry.findByUrl(record.websiteUrl)?.refNum,
        ]),
      });
    }
  }

  // Ensure at least 2 paragraphs even for ultra-sparse directory entries.
  if (paragraphs.length < 2) {
    const regNote =
      record.contributingRegistries.length > 0
        ? `This entry compiles data from ${formatCappedList(record.contributingRegistries.map(cleanLabel), 3)}.`
        : "Confirm current availability, fees, and onboarding requirements directly with the provider.";
    const text = ensurePeriod(regNote);
    seen.record(text);
    paragraphs.push({
      leadBold: "Record coverage:",
      text,
      citationNums: dedupeNums([registry.all()[0]?.refNum]),
    });
  }

  // ── Key Takeaway Bullets (max 7, deduplicated via `seen`) ────────────
  const pushBullet = (input: {
    label: string;
    rawText: string | null | undefined;
    tone?: ArticleBullet["tone"];
    kind?: DirectorySourceLink["kind"];
    fallbackUrls?: readonly (string | null | undefined)[];
    maxChars?: number;
    requirePattern?: RegExp;
  }) => {
    if (keyBullets.length >= MAX_BULLETS || !input.rawText) return;
    const res = cleanAndRegister(
      input.rawText,
      registry,
      input.kind ?? "evidence",
      input.fallbackUrls ?? [],
    );
    if (!res.clean) return;
    const filtered = seen.filterUnseenSentences(res.clean);
    if (!filtered) return;
    if (input.requirePattern && !input.requirePattern.test(filtered)) return;
    const trimmed = input.maxChars
      ? ensurePeriod(truncateClean(filtered, input.maxChars))
      : ensurePeriod(filtered);
    if (seen.isDuplicate(trimmed)) return;
    seen.record(trimmed);
    keyBullets.push({
      label: cleanLabel(input.label),
      text: trimmed,
      tone: input.tone ?? "default",
      citationNums: res.citationNums,
    });
  };

  // 1. Standard fee / Live pricing
  if (record.receivingProduct?.fee) {
    pushBullet({
      label: "Standard fee",
      rawText: record.receivingProduct.fee,
      tone: record.hasCompleteSchedule ? "ok" : "default",
      kind: "pricing",
      fallbackUrls: [record.publishedSchedules[0]?.sourceUrl, record.receivingProduct.url],
      maxChars: 210,
    });
  } else if (record.cryptoVenue?.feeSummary) {
    pushBullet({
      label: "Standard fee",
      rawText: record.cryptoVenue.feeSummary,
      kind: "pricing",
      fallbackUrls: [record.cryptoVenue.sourceUrl, record.pricingPageUrl],
      maxChars: 210,
    });
  } else if (record.hasLiveQuote) {
    const adapters =
      record.liveQuoteAdapters.length > 0
        ? formatCappedList(record.liveQuoteAdapters.map(cleanLabel), 3)
        : "public quote adapter";
    pushBullet({
      label: "Live pricing",
      rawText: `Live public quote feed connected (${adapters}).`,
      tone: "ok",
      kind: "pricing",
      fallbackUrls: [primaryPricingUrl, record.websiteUrl],
    });
  } else {
    const feeFact = findFact(record, "Fees");
    const dbFee = formatDbFeeSentence(record);
    if (dbFee) {
      pushBullet({
        label: "Standard fee",
        rawText: dbFee,
        kind: "pricing",
        fallbackUrls: [primaryPricingUrl],
        maxChars: 210,
      });
    } else if (feeFact) {
      pushBullet({
        label: "Standard fee",
        rawText: firstSentenceClean(feeFact.value, 200),
        kind: "pricing",
        fallbackUrls: [feeFact.sourceUrl, primaryPricingUrl],
      });
    }
  }

  // 2. Tax & GST
  const taxSchedule = record.publishedSchedules.find(
    (s) => Boolean(s.taxNote) || s.taxIncluded !== null,
  );
  const taxFact = findFact(record, "Tax treatment");
  if (record.receivingProduct?.feeTax) {
    const rawTax = record.receivingProduct.feeTax;
    const tone: ArticleBullet["tone"] =
      /\b(?:gst|tax)\s+(?:is\s+)?included\b/i.test(rawTax)
        ? "ok"
        : /\b(?:extra|in addition|plus|separate|excluded)\b/i.test(rawTax)
          ? "warn"
          : "default";
    pushBullet({
      label: "Tax & GST",
      rawText: rawTax,
      tone,
      kind: "evidence",
      fallbackUrls: [taxSchedule?.sourceUrl, record.receivingProduct.url],
      maxChars: 220,
      requirePattern: /\b(?:gst|tax|taxes|vat|tds|tcs|duty|levy)\b/i,
    });
  } else if (taxSchedule) {
    const rawTax =
      taxSchedule.taxNote ??
      (taxSchedule.taxIncluded === true
        ? "Applicable tax is included in the published fee."
        : "Applicable tax is charged in addition to the published fee.");
    pushBullet({
      label: "Tax & GST",
      rawText: rawTax,
      tone: taxSchedule.taxIncluded === true ? "ok" : taxSchedule.taxIncluded === false ? "warn" : "default",
      kind: "pricing",
      fallbackUrls: [taxSchedule.sourceUrl],
      maxChars: 220,
    });
  } else if (record.payerReceiptNote) {
    const rawTax =
      record.payerReceiptNote.taxNote ??
      (record.payerReceiptNote.taxIncluded
        ? "Applicable taxes are included in the published transfer fee."
        : null);
    if (rawTax) {
      pushBullet({
        label: "Tax & GST",
        rawText: rawTax,
        tone: record.payerReceiptNote.taxIncluded ? "ok" : "warn",
        kind: "evidence",
        fallbackUrls: record.payerReceiptNote.sources,
        maxChars: 220,
      });
    }
  } else if (taxFact) {
    pushBullet({
      label: "Tax & GST",
      rawText: firstSentenceClean(taxFact.value, 210),
      kind: "evidence",
      fallbackUrls: [taxFact.sourceUrl],
    });
  }

  // 3. Export tax (LUT)
  if (record.receivingProduct?.exportTax) {
    pushBullet({
      label: "Export tax (LUT)",
      rawText: firstSentenceClean(record.receivingProduct.exportTax, 210),
      kind: "evidence",
      fallbackUrls: [record.receivingProduct.url, record.publishedSchedules[0]?.sourceUrl],
    });
  }

  // 4. Settlement speed
  if (record.delivery?.headline && !/^not (published|stated)/i.test(record.delivery.headline)) {
    const hl = cleanLabel(record.delivery.headline).replace(/\.$/, "");
    const det = record.delivery.detail ? cleanLabel(record.delivery.detail) : "";
    const detailAddsValue =
      det &&
      !normalizeForDedup(det).includes(normalizeForDedup(hl)) &&
      det.length <= 160;
    const combined = detailAddsValue ? `${hl} — ${det}` : hl;
    pushBullet({
      label: "Settlement speed",
      rawText: combined,
      kind: "evidence",
      fallbackUrls: [record.delivery.sourceUrl, record.websiteUrl],
      maxChars: 210,
    });
  } else if (record.receivingProduct?.delivery) {
    pushBullet({
      label: "Settlement speed",
      rawText: record.receivingProduct.delivery,
      kind: "evidence",
      fallbackUrls: [record.receivingProduct.url],
      maxChars: 210,
    });
  } else if (record.advertisedSettlement && !/^not (published|stated)/i.test(record.advertisedSettlement)) {
    pushBullet({
      label: "Settlement speed",
      rawText: record.advertisedSettlement,
      kind: "evidence",
      fallbackUrls: [record.websiteUrl],
      maxChars: 180,
    });
  } else if (record.worldBank) {
    const speeds = [
      ...new Set(
        record.worldBank.samples
          .map((s) => s.speed?.trim())
          .filter((s): s is string => Boolean(s)),
      ),
    ];
    if (speeds.length > 0) {
      pushBullet({
        label: "Settlement speed",
        rawText: `${formatCappedList(speeds.map(cleanLabel), 3)} (World Bank RPW ${cleanLabel(record.worldBank.period)} survey).`,
        kind: "survey",
        fallbackUrls: [record.worldBank.sourceUrl],
      });
    }
  }

  // 5. Remittance proof
  const receiptSchedule = record.publishedSchedules.find((s) => Boolean(s.receipt));
  const paperworkFact = findFact(record, "Paperwork & receipts");
  const rawReceipt =
    record.receivingProduct?.receipt ??
    receiptSchedule?.receipt ??
    (record.payerReceiptNote?.receipt &&
    !/^not (stated|published)/i.test(record.payerReceiptNote.receipt)
      ? record.payerReceiptNote.receipt
      : null) ??
    paperworkFact?.value ??
    null;

  if (rawReceipt) {
    const positive =
      /\b(?:free|automatic|automated|available|fira|e-?fira|firc|e-?firc|firs|noc)\b/i.test(rawReceipt) &&
      !/\bnot (?:available|issued|provided|stated)\b/i.test(rawReceipt);
    pushBullet({
      label: "Remittance proof",
      rawText: rawReceipt,
      tone: positive ? "ok" : "default",
      kind: "evidence",
      fallbackUrls: [
        receiptSchedule?.sourceUrl,
        paperworkFact?.sourceUrl,
        ...(record.payerReceiptNote?.sources ?? []),
        record.receivingProduct?.url,
      ],
      maxChars: 220,
    });
  }

  // 6. Verification (KYC)
  if (record.kycRecords.length > 0) {
    const kyc = record.kycRecords[0]!;
    const turnaround = cleanLabel(kyc.approvalTime.split(/\s*\u2014\s*/)[0] ?? kyc.approvalTime);
    const kycParts: string[] = [];
    if (turnaround && !/^not published$/i.test(turnaround)) {
      kycParts.push(turnaround.replace(/\.$/, ""));
    }
    if (kyc.documents.length > 0) {
      const cleanDocs = kyc.documents
        .map((d) => cleanLabel(d).replace(/[.;,\s]+$/, "").trim())
        .filter(Boolean);
      if (cleanDocs.length > 0) {
        const shown = cleanDocs.slice(0, 2);
        const extraCount = cleanDocs.length - shown.length;
        const docSummary =
          extraCount > 0
            ? `${shown.join("; ")} (+${extraCount} more)`
            : shown.join("; ");
        kycParts.push(docSummary);
      }
    }
    const verifier =
      kyc.verifiedBy.length > 0
        ? ` (verified via ${formatCappedList(kyc.verifiedBy.map(cleanLabel), 2)})`
        : "";
    const text =
      kycParts.length > 0
        ? `${kycParts.join(" · ")}${verifier}.`
        : kyc.scope
          ? firstSentenceClean(kyc.scope, 180)
          : "";
    if (text) {
      pushBullet({
        label: "Verification (KYC)",
        rawText: text,
        kind: "kyc",
        fallbackUrls: [kyc.documentsUrl],
        maxChars: 220,
      });
    }
  }

  // 7. Regulatory record (prioritize active alerts with warn tone)
  if (record.alerts.length > 0) {
    const alert = record.alerts[0]!;
    pushBullet({
      label: "Regulatory record",
      rawText: `Active alert — ${cleanLabel(alert.regime)}: ${cleanLabel(alert.title)}.`,
      tone: "warn",
      kind: "compliance",
      fallbackUrls: [alert.sourceUrl],
      maxChars: 220,
    });
  } else if (record.complianceRecords.length > 0) {
    const entries = record.complianceRecords.slice(0, 3).map((c) => `${cleanLabel(c.regime)}: ${cleanLabel(c.title)}`);
    const allCompliant = record.complianceRecords.every((c) => c.severity === "compliant");
    pushBullet({
      label: "Regulatory record",
      rawText: `${entries.join("; ")}.`,
      tone: allCompliant ? "ok" : "default",
      kind: "compliance",
      fallbackUrls: [record.complianceRecords[0]?.sourceUrl],
      maxChars: 220,
    });
  } else if (record.licensingSummary) {
    pushBullet({
      label: "Regulatory record",
      rawText: record.licensingSummary,
      kind: "compliance",
      fallbackUrls: [record.websiteUrl],
      maxChars: 210,
    });
  }

  // 8. Headquarters (included when slots remain under MAX_BULLETS)
  if (record.headquartersCity && record.headquartersCountry) {
    pushBullet({
      label: "Headquarters",
      rawText: `${cleanLabel(record.headquartersCity)}, ${resolveCountryName(record, record.headquartersCountry)}.`,
      kind: "website",
      fallbackUrls: [record.websiteUrl],
    });
  } else if (record.headquartersCountry) {
    pushBullet({
      label: "Headquarters",
      rawText: `${resolveCountryName(record, record.headquartersCountry)}.`,
      kind: "website",
      fallbackUrls: [record.websiteUrl],
    });
  }

  // ── Extra non-duplicate pricing notes (strip raw URLs + preserve citations) ──
  const attachSkippedCitationsToMatchingBullet = (cleanNote: string, nums: readonly number[]) => {
    if (nums.length === 0 || keyBullets.length === 0) return;
    const noteTokens = contentTokens(cleanNote);
    if (noteTokens.size === 0) return;
    for (const bullet of keyBullets) {
      const bTokens = contentTokens(bullet.text);
      let shared = 0;
      for (const t of noteTokens) {
        if (bTokens.has(t)) shared += 1;
      }
      if (shared >= 2) {
        bullet.citationNums = dedupeNums([...bullet.citationNums, ...nums]);
      }
    }
  };

  const considerExtraNote = (
    rawNote: string,
    fallbackUrl: string | null | undefined,
    kind: DirectorySourceLink["kind"] = "pricing",
  ) => {
    if (!rawNote?.trim()) return;
    const { clean, extracted, hadColonBeforeUrl } = extractUrlsInternal(rawNote);
    const cleanedNoEmoji = stripEmojis(clean);
    const inlineNums: number[] = [];
    for (const item of extracted) {
      const refNum = registry.register({
        url: item.url,
        kind,
        observedAt: item.observedAt,
      });
      if (refNum !== null) inlineNums.push(refNum);
    }

    if (!cleanedNoEmoji || isBareLinkStub(cleanedNoEmoji, hadColonBeforeUrl)) {
      if (inlineNums.length > 0 && cleanedNoEmoji) {
        attachSkippedCitationsToMatchingBullet(cleanedNoEmoji, inlineNums);
      }
      return;
    }

    const filtered = seen.filterUnseenSentences(cleanedNoEmoji, true);
    if (!filtered) {
      if (inlineNums.length > 0) {
        attachSkippedCitationsToMatchingBullet(cleanedNoEmoji, inlineNums);
      }
      return;
    }

    const finalText = ensurePeriod(filtered);
    const shortColonStubOverlap =
      hadColonBeforeUrl && seen.isCoveredByUnion(finalText, 0.58);
    if (seen.isDuplicate(finalText) || seen.isCoveredByUnion(finalText) || shortColonStubOverlap) {
      if (inlineNums.length > 0) {
        attachSkippedCitationsToMatchingBullet(cleanedNoEmoji, inlineNums);
      }
      return;
    }

    const citationNums =
      inlineNums.length > 0
        ? dedupeNums(inlineNums)
        : dedupeNums([registry.register({ url: fallbackUrl, kind })]);

    seen.record(finalText);
    extraPricingNotes.push({
      text: finalText,
      citationNums,
    });
  };

  for (const schedule of record.publishedSchedules) {
    for (const note of schedule.notes) {
      considerExtraNote(note, schedule.sourceUrl, "pricing");
    }
  }
  if (record.cryptoVenue?.withdrawalNote) {
    considerExtraNote(record.cryptoVenue.withdrawalNote, record.cryptoVenue.sourceUrl, "pricing");
  }
  if (record.pricingReview?.summary) {
    considerExtraNote(record.pricingReview.summary, record.pricingReview.sourceUrl, "pricing");
  }
  const limitsFact = findFact(record, "Transfer limits");
  if (limitsFact) {
    considerExtraNote(limitsFact.value, limitsFact.sourceUrl, "evidence");
  }

  // ── Partial published schedule notices (preserve every `missing` item!) ──
  const partialNotices: PartialScheduleNotice[] = [];
  for (const schedule of record.publishedSchedules) {
    if (!schedule.partial) continue;
    const citationNum = registry.register({
      url: schedule.sourceUrl,
      label: schedule.product
        ? `${record.name} — ${schedule.product}`
        : `${record.name} partial schedule`,
      kind: "pricing",
      observedAt: schedule.observedAt,
    });
    const missing = schedule.missing
      .map((item) => {
        const res = cleanAndRegister(item, registry, "pricing");
        return res.clean;
      })
      .filter(Boolean);
    partialNotices.push({
      product: cleanLabel(schedule.product) || `${cleanLabel(record.name)} published schedule`,
      missing,
      citationNum,
    });
  }

  const diagram = buildFlowDiagram(record, registry);
  const topResources = buildTopResources(record, registry);
  const citations = registry.all();

  return {
    headline: buildHeadline(record),
    metaLine: buildMetaLine(record),
    paragraphs,
    keyBullets,
    extraPricingNotes,
    partialNotices,
    topResources,
    citations,
    diagram,
  };
}
