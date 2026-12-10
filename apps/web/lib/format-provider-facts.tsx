import type { ReactNode } from "react";

const CURRENCY_SYMBOL: Record<string, string> = {
  USD: "$",
  EUR: "€",
  GBP: "£",
  INR: "₹",
  CAD: "C$",
  AUD: "A$",
  NZD: "NZ$",
  SGD: "S$",
  HKD: "HK$",
  JPY: "¥",
  CNY: "¥",
  RMB: "¥",
  MXN: "MX$",
  BRL: "R$",
  PHP: "₱",
  THB: "฿",
  MYR: "RM",
  KRW: "₩",
  NGN: "₦",
  GHS: "GH₵",
  ZAR: "R",
  PLN: "zł",
  IDR: "Rp",
  BDT: "৳",
  PKR: "Rs ",
  PEN: "S/",
  TRY: "₺",
  CHF: "CHF ",
  AED: "AED ",
  SAR: "SAR ",
};

const KNOWN_CODES = Object.keys(CURRENCY_SYMBOL).join("|");
const SYMBOL_PREFIX_CODES = new Set([
  "USD", "EUR", "GBP", "INR", "CAD", "AUD", "NZD", "SGD", "HKD",
  "JPY", "CNY", "RMB", "MXN", "BRL", "PHP", "THB", "MYR", "KRW",
  "NGN", "GHS", "PLN", "BDT", "PEN", "TRY",
]);

export function currencySymbol(currency: string): string {
  const code = currency.trim().toUpperCase();
  return CURRENCY_SYMBOL[code] ?? `${code} `;
}

export function formatCurrencyMoney(
  value: number,
  currency: string,
  opts?: { trimZeroCents?: boolean; compactDecimals?: number },
): string {
  const code = currency.trim().toUpperCase();
  const abs = Math.abs(value);
  const sign = value < 0 ? "−" : "";
  const isWhole = Math.abs(abs - Math.round(abs)) < 0.0005;
  const maxFrac = opts?.compactDecimals ?? (isWhole && opts?.trimZeroCents ? 0 : 2);
  const minFrac = isWhole && opts?.trimZeroCents ? 0 : Math.min(2, maxFrac);
  const formattedNumber = abs.toLocaleString("en-US", {
    minimumFractionDigits: minFrac,
    maximumFractionDigits: maxFrac,
  });
  const sym = currencySymbol(code);
  return `${sign}${sym}${formattedNumber}`;
}

export function formatCurrencyRate(rate: number, toCurrency: string): string {
  const sym = currencySymbol(toCurrency);
  const formatted = rate.toLocaleString("en-US", { maximumSignificantDigits: 6 });
  return `${sym}${formatted}`;
}

function expandMagnitude(numStr: string, mag?: string): number {
  const base = Number(numStr.replaceAll(",", ""));
  if (!Number.isFinite(base)) return NaN;
  const m = mag?.trim().toLowerCase();
  if (m === "k") return base * 1_000;
  if (m === "m" || m === "million") return base * 1_000_000;
  if (m === "lakh" || m === "lakhs") return base * 100_000;
  if (m === "crore" || m === "crores") return base * 10_000_000;
  if (m === "billion") return base * 1_000_000_000;
  return base;
}

/**
 * Replaces verbose numeric currency amounts (`1 million USD`, `300,000 USD`,
 * `200,000 INR`, `USD 100`) with crisp currency-symbol forms (`$1,000,000`,
 * `$300,000`, `₹200,000`, `$100`). Never invents numbers.
 */
export function symbolizeCurrencies(text: string): string {
  if (!text) return "";
  let out = text;

  // Compact US remittance excise tax phrasing so "$0 tax" is unmistakable at a glance.
  out = out.replace(
    /Since January 1, 2026,\s*a 1% US federal remittance excise tax applies only to cash, money order or cashier’s check funding; electronic bank-account and card transfers are exempt\.?/gi,
    "$0 tax on bank and card transfers (1% US federal excise tax applies to cash and money orders only).",
  );

  // Ranges like "5,000–375,000 INR" or "10–500 USD"
  const rangeBeforeRe = new RegExp(
    `(?<![₹$€£¥₱฿₩₦৳])\\b(\\d[\\d,]*(?:\\.\\d+)?)\\s*(–|-)\\s*(\\d[\\d,]*(?:\\.\\d+)?)\\s+(${KNOWN_CODES})\\b`,
    "g",
  );
  out = out.replace(rangeBeforeRe, (match, a, dash, b, code: string) => {
    if (!SYMBOL_PREFIX_CODES.has(code)) return match;
    const sym = currencySymbol(code);
    return `${sym}${a}${dash}${sym}${b}`;
  });

  // "<number> [million|billion] <ISO>"
  const afterNumRe = new RegExp(
    `(?<![₹$€£¥₱฿₩₦৳])\\b(\\d[\\d,]*(?:\\.\\d+)?)(?:\\s+(million|billion))?\\s+(${KNOWN_CODES})\\b(?!\\s*(?:equivalent|equiv))`,
    "gi",
  );
  out = out.replace(afterNumRe, (match, numStr: string, mag: string | undefined, rawCode: string) => {
    const code = rawCode.toUpperCase();
    if (!SYMBOL_PREFIX_CODES.has(code)) return match;
    if (mag) {
      const val = expandMagnitude(numStr, mag);
      if (!Number.isFinite(val)) return match;
      return `${currencySymbol(code)}${val.toLocaleString("en-US")}`;
    }
    return `${currencySymbol(code)}${numStr}`;
  });

  // "<ISO> <number> [– <number>]" -> "$10" or "$0–$4"
  const beforeNumRe = new RegExp(
    `\\b(${KNOWN_CODES})\\s+(\\d[\\d,]*(?:\\.\\d+)?)(?:\\s*(–|-)\\s*(\\d[\\d,]*(?:\\.\\d+)?))?\\b`,
    "g",
  );
  out = out.replace(beforeNumRe, (match, code: string, a: string, dash?: string, b?: string) => {
    if (!SYMBOL_PREFIX_CODES.has(code)) return match;
    const sym = currencySymbol(code);
    return dash && b ? `${sym}${a}${dash}${sym}${b}` : `${sym}${a}`;
  });

  // Handle "equivalent" phrasing such as "1 million USD equivalent" cleanly -> "$1,000,000 equiv."
  const equivRe = new RegExp(
    `\\b(\\d[\\d,]*(?:\\.\\d+)?)(?:\\s+(million|billion))?\\s+(${KNOWN_CODES})\\s+(equivalent|equiv\\.?)`,
    "gi",
  );
  out = out.replace(equivRe, (match, numStr: string, mag: string | undefined, rawCode: string, eqWord: string) => {
    const code = rawCode.toUpperCase();
    const sym = SYMBOL_PREFIX_CODES.has(code) ? currencySymbol(code) : `${code} `;
    if (mag) {
      const val = expandMagnitude(numStr, mag);
      return Number.isFinite(val) ? `${sym}${val.toLocaleString("en-US")} ${eqWord}` : match;
    }
    return `${sym}${numStr} ${eqWord}`;
  });

  return out;
}

export interface ExtractedLimitPoint {
  amount: number | "none";
  currency?: string;
  formatted: string;
  qualifier?: string;
}

export interface ExtractedMaxLimit {
  amount: number | "none" | "dynamic";
  currency?: string;
  formatted: string;
  qualifier?: string;
}

export interface ExtractedLimitChip {
  label: string;
  value: string;
}

export interface ExtractedLimitsSummary {
  min: ExtractedLimitPoint | null;
  max: ExtractedMaxLimit | null;
  chips: ExtractedLimitChip[];
  status: "within" | "below_min" | "above_max" | null;
  bullets: string[];
}

const GENERIC_LIMIT_INTRO = /^(?:Wise has limits on|Remitly uses dynamic per-user limits|Sending limits depend on your verification|Limits are dynamic per user)/i;

const CURRENCY_ALIASES: Record<string, string[]> = {
  USD: ["USD", "\\$"],
  EUR: ["EUR", "€", "EU", "Eurozone", "EEA"],
  GBP: ["GBP", "£", "UK", "British pounds"],
  INR: ["INR", "₹", "Indian rupees", "UPI", "IMPS"],
  AUD: ["AUD", "A\\$", "Australian"],
  CAD: ["CAD", "C\\$", "Canadian"],
  SGD: ["SGD", "S\\$", "Singapore"],
  AED: ["AED", "UAE", "dirham"],
  SAR: ["SAR", "Saudi"],
  THB: ["THB", "฿", "baht"],
  MYR: ["MYR", "RM", "ringgit"],
  IDR: ["IDR", "Rp", "rupiah"],
  KRW: ["KRW", "₩", "Korea"],
  HKD: ["HKD", "HK\\$", "Hong Kong"],
  NZD: ["NZD", "NZ\\$"],
  CHF: ["CHF", "Swiss"],
  MXN: ["MXN", "MX\\$", "Mexican"],
  BRL: ["BRL", "R\\$", "Brazilian"],
  PHP: ["PHP", "₱", "Philippine"],
  JPY: ["JPY", "¥", "Japanese"],
};

function matchesCurrencyText(text: string, currency: string): boolean {
  const aliases = CURRENCY_ALIASES[currency.toUpperCase()] ?? [currency.toUpperCase()];
  return aliases.some((a) => new RegExp(`(?:^|\\W)${a}(?:$|\\W)`, "i").test(text));
}

function parseMonetaryHit(rawSymOrCode: string, numStr: string, mag?: string, trailingCode?: string): { amount: number; currency: string; formatted: string } | null {
  const amount = expandMagnitude(numStr, mag);
  if (!Number.isFinite(amount) || amount <= 0) return null;
  const codeMap: Record<string, string> = {
    $: "USD", US$: "USD", "€": "EUR", "£": "GBP", "₹": "INR",
    C$: "CAD", A$: "AUD", NZ$: "NZD", S$: "SGD", HK$: "HKD",
    "¥": "JPY", MX$: "MXN", R$: "BRL", "₱": "PHP", "฿": "THB",
    RM: "MYR", "₩": "KRW", "₦": "NGN", zł: "PLN", Rp: "IDR",
    "৳": "BDT", "S/": "PEN",
  };
  const cleanPre = rawSymOrCode.trim();
  const code = (trailingCode || codeMap[cleanPre] || cleanPre).toUpperCase();
  if (!/^[A-Z]{3}$/.test(code)) return null;
  return {
    amount,
    currency: code,
    formatted: formatCurrencyMoney(amount, code, { trimZeroCents: true }),
  };
}

const AMOUNT_TOKEN_RE = /(?:(?:\b(AED|SAR|CHF|USD|EUR|GBP|INR|CAD|AUD|NZD|SGD|HKD|JPY|MXN|BRL|PHP|THB|MYR|KRW|NGN|GHS|ZAR|PLN|IDR|BDT|PKR|PEN|QAR|BHD|KWD|OMR|ILS|TWD|LKR|TRY|TZS|RM|Rp|Rs)\b|(C\$|A\$|NZ\$|S\$|HK\$|MX\$|R\$|S\/|[$€£₹¥₱฿₩₦zł৳]))\s*(\d[\d,]*(?:\.\d+)?)(\s*(?:lakhs?|crores?|million|billion)\b|(?<=\d)[kKmM]\b)?|(\d[\d,]*(?:\.\d+)?)(\s*(?:lakhs?|crores?|million|billion)\b|(?<=\d)[kKmM])?\s*(USD|EUR|GBP|INR|CAD|AUD|NZD|SGD|HKD|JPY|MXN|BRL|PHP|THB|MYR|KRW|NGN|GHS|ZAR|PLN|IDR|BDT|PKR|PEN|CHF|AED|SAR|QAR|BHD|KWD|OMR|ILS|TWD|LKR|TRY|TZS)\b)/gi;

const NO_MAX_CAP_RE = /(?:\bno\s+(?:(?:single|fixed|preset|hard|low|global|overall|standalone|universal|strict|numeric|public|standard|stablecoin|platform|[A-Z]{3})\s+)*(?:maximum(?:\s+limit)?|upper\s+(?:maximum\s+|sending\s+)?(?:(?:transfer|transaction)\s+)?(?:cap|limit)s?|sending\s+(?:maximum|limit)|(?:transfer|transaction|volume|send|daily|withdrawal)\s+(?:cap|limit)s?|platform\s+(?:withdrawal\s+)?(?:cap|limit)s?|cumulative\s+ceiling|Rextie\s+upper|cap\s+on\s+(?:standard|incoming))|\bunlimited(?:\/mo(?:nth)?)?\b)/i;
const NO_MIN_RE = /\bno\s+(?:(?:fixed|preset|strict)\s+)?(?:minimum|min\b)(?:\s+(?:transfer|amount|balance))?/i;
const DYNAMIC_LIMIT_RE = /\b(?:tiered\s+by\s+kyc|depend\s+on\s+(?:your\s+)?kyc|set\s+(?:dynamically|per\s+kyb)|assigned\s+dynamically|dynamic\s+(?:per[-\s]user|by\s+kyc|per\s+verified\s+account|wallet|b2b|ach)|verification\s+(?:level|tier)|account-specific|shown\s+(?:in-app|inside\s+the\s+app|upfront\s+on\s+the\s+quote)|visible\s+in-app|displayed\s+in\s+the\s+\w+|appear\s+in\s+the\s+app|configurable.*(?:caps?|limits?)|configured\s+per\s+(?:account|product|mandate|program|enterprise)|tailored\s+per|managed\s+per\s+partner|no\s+static\s+public\s+min\/max)\b/i;

function pickBestRouteToken(
  tokens: Array<{ amount: number; currency: string; formatted: string; index: number }>,
  from: string,
  to: string,
  preferLargest = false,
) {
  if (!tokens.length) return null;
  const fromHits = tokens.filter((t) => t.currency === from);
  const toHits = tokens.filter((t) => t.currency === to);
  const pool = fromHits.length ? fromHits : toHits.length ? toHits : tokens;
  if (preferLargest) return [...pool].sort((a, b) => b.amount - a.amount)[0]!;
  return pool[0]!;
}

function matchPeriodWord(scope: string): string | null {
  if (/per[-\s]+(?:single\s+)?(?:transfer|transaction|invoice)|\/\s*(?:tx|transfer|transaction)\b|single[-\s]+transfer/i.test(scope)) return "/ transfer";
  if (/per\s+financial\s+year|\/\s*FY\b/i.test(scope)) return "/ financial year";
  if (/per\s+30\s+days|\b30d\b/i.test(scope)) return "/ 30 days";
  if (/\/\s*day|\bper\s+day\b|\bdaily\b|\b24\s*h/i.test(scope)) return "/ day";
  if (/\/\s*week|\bper\s+week\b|\bweekly\b/i.test(scope)) return "/ week";
  if (/\/\s*(?:mo(?:nth)?)\b|\bper\s+month\b|\bmonthly\b/i.test(scope)) return "/ month";
  if (/\/\s*(?:yr|year|365d)\b|\bper\s+year\b|\bannual/i.test(scope)) return "/ year";
  if (/\/\s*quarter|\bper\s+quarter\b/i.test(scope)) return "/ quarter";
  return null;
}

function periodQualifier(text: string, hitIndex?: number, fallbackClause?: string): string {
  const stripNegated = (s: string) =>
    s
      .replace(/\bno\s+(?:monthly|annual|daily|weekly)(?:\s+or\s+(?:monthly|annual|daily|weekly))?\s+(?:cap|limit)s?\b/gi, "")
      .replace(/\([^)]*\)/g, " ");

  // 1. Check the immediate trailing text AFTER the matched amount first (up to the next comma/semicolon/open-paren/"and"),
  // so "2,999 CAD/day and 12,000 CAD/month" picks "/ month" for 12,000 and "(cards 1,000 USD/transfer)" never pollutes "12,000 USD/month".
  if (typeof hitIndex === "number") {
    const afterFull = stripNegated(text.slice(hitIndex, Math.min(text.length, hitIndex + 48)));
    const afterSegment = afterFull.split(/(?:,\s+|;\s+|\(|\band\b)/i)[0] ?? afterFull;
    const trailingHit = matchPeriodWord(afterSegment);
    if (trailingHit) return trailingHit;
  }

  // 2. Check the surrounding clause prefix (e.g. "Published per-transfer sending limits: US 10,000 USD").
  if (fallbackClause) {
    const clauseHit = matchPeriodWord(stripNegated(fallbackClause));
    if (clauseHit) return clauseHit;
  }

  // 3. Fall back to the cleaned span itself.
  return matchPeriodWord(stripNegated(text)) ?? "/ transfer";
}

function noCapQualifier(fullText: string): string | undefined {
  const customMatch = fullText.match(/above\s+([^;.]+?)\s+use\s+custom\s+pricing/i);
  if (customMatch?.[1]) {
    const tok = findMoneyTokens(customMatch[1])[0];
    if (tok) return `Custom pricing above ${tok.formatted}`;
  }
  if (/RBI\s*PA-CB|PA-CB/i.test(fullText)) {
    const capTok = findMoneyTokens(fullText).find((t) => t.currency === "INR");
    return capTok ? `RBI PA-CB ${capTok.formatted} cap` : "RBI PA-CB rules apply";
  }
  if (/RBI\/FEMA|AD\s+Category-I|AD-I/i.test(fullText)) return "RBI/FEMA & AD-I bank rules";
  if (/booked\s+by\s+phone|arranged\s+by\s+phone/i.test(fullText)) return "Larger transfers by phone";
  if (/dynamic\s+per\s+verified\s+account/i.test(fullText)) return "Dynamic per verified account";
  if (/banking\s+partner|compliance\s+limits|local\s+clearing/i.test(fullText)) return "Partner & compliance rules";
  return undefined;
}

function findMoneyTokens(clause: string): Array<{ amount: number; currency: string; formatted: string; index: number }> {
  const results: Array<{ amount: number; currency: string; formatted: string; index: number }> = [];
  for (const m of clause.matchAll(AMOUNT_TOKEN_RE)) {
    const pre = m[1] || m[2];
    const num1 = m[3];
    const mag1 = m[4];
    const num2 = m[5];
    const mag2 = m[6];
    const post = m[7];
    const hit = pre && num1
      ? parseMonetaryHit(pre, num1, mag1)
      : num2 && post
        ? parseMonetaryHit(post, num2, mag2, post)
        : null;
    if (hit) results.push({ ...hit, index: m.index ?? 0 });
  }
  return results;
}

/**
 * Extracts route-relevant Min / Max transfer caps, rail chips, and concise
 * symbolized bullets from published provider limit lines.
 */
export function extractTransferLimits(
  rawLines: string[],
  route: { from: string; to: string; amount?: number },
): ExtractedLimitsSummary {
  const from = route.from.toUpperCase();
  const to = route.to.toUpperCase();
  const cleaned = rawLines.map((l) => l.trim()).filter(Boolean);
  const concreteLines = cleaned.filter((l) => !GENERIC_LIMIT_INTRO.test(l));
  const lines = concreteLines.length ? concreteLines : cleaned;

  // Split clauses on semicolons / newlines, EXCEPT keep parenthetical groups intact.
  const clauses = lines
    .flatMap((l) => l.split(/;\s+(?![^()]*\))|\n+/))
    .map((c) => c.trim())
    .filter(Boolean);

  const scoredClauses = clauses
    .map((clause, idx) => {
      const hasFrom = matchesCurrencyText(clause, from);
      const hasTo = matchesCurrencyText(clause, to);
      const score = (hasFrom ? 4 : 0) + (hasTo ? 2 : 0) - idx * 0.01;
      return { clause, hasFrom, hasTo, score };
    })
    .sort((a, b) => b.score - a.score);

  const primaryClause = scoredClauses[0]?.clause ?? lines[0] ?? "";
  const joinedSymbolized = lines.map(symbolizeCurrencies).join(" ");

  let min: ExtractedLimitPoint | null = null;
  let max: ExtractedMaxLimit | null = null;
  let bestFromMax: (ExtractedMaxLimit & { amount: number }) | null = null;
  let bestOtherMax: (ExtractedMaxLimit & { amount: number }) | null = null;

  const inspectClauses = [
    ...scoredClauses.filter((c) => c.hasFrom || c.hasTo).map((c) => c.clause),
    ...clauses,
  ];
  const seenClauses = new Set<string>();

  for (const clause of inspectClauses) {
    if (seenClauses.has(clause)) continue;
    seenClauses.add(clause);

    // Ignore clauses strictly scoped to sending FROM a different source currency (e.g. "sending from INR is 5,000–375,000 INR" on a USD→INR route).
    const otherSendFrom = clause.match(/\bsending\s+from\s+(INR|USD|EUR|GBP|AUD|CAD|SGD|AED|JPY|NZD)\b/i);
    if (otherSendFrom && otherSendFrom[1]!.toUpperCase() !== from) continue;

    // Strip parenthetical method-specific notes (like "(3,000 USD min wire)") when extracting overall minimums.
    const noParenClause = clause.replace(/\([^)]*\)/g, " ");
    const tokens = findMoneyTokens(noParenClause);

    // Explicit minimum transfer extraction (never treat "from the UK" or "ID verification starts at 800 GBP" as a min!)
    if (!min) {
      if (NO_MIN_RE.test(noParenClause)) {
        min = { amount: "none", formatted: "No minimum" };
      } else if (/\bminimum\s+1\s+unit\s+of\s+local\s+currency\b/i.test(noParenClause)) {
        min = { amount: 1, currency: from, formatted: formatCurrencyMoney(1, from, { trimZeroCents: true }) };
      } else {
        const trailingMin = noParenClause.match(/((?:[^;.,]|,(?=\d))+?)\s+minimum\b/i);
        if (trailingMin?.[1]) {
          const hit = findMoneyTokens(trailingMin[1]).at(-1);
          if (hit) min = hit;
        }
        if (!min) {
          const minListMatch = noParenClause.match(/\bminimums\s*:\s*([^;.]+)/i);
          if (minListMatch?.[1]) {
            const hit = pickBestRouteToken(findMoneyTokens(minListMatch[1]), from, to, false);
            if (hit) min = hit;
          }
        }
        if (!min) {
          const minMatch = noParenClause.match(
            /\bminimum(?:\s+(?:[A-Z]{3}\s+)?(?:transfer|withdrawal|threshold|bank\s+settlement|balance|online)?(?:\s+amounts?)?)?(?:\s*[:=]|\s+(?:is|of|amount|threshold\s+is|typically|usually|around|about))*\s+(?!to\b)((?:[^;.,]|,(?=\d))+)/i,
          );
          if (minMatch?.[1]) {
            const hit = pickBestRouteToken(findMoneyTokens(minMatch[1]), from, to, false);
            if (hit) min = hit;
          }
        }
        if (!min && !/\b(?:level\s+\d|id\s+verification|entry\s+limits)\b/i.test(noParenClause)) {
          if (tokens.length >= 2 && /\d[\d,]*(?:\.\d+)?\s*(?:–|-|to)\s*(?:up to\s*)?(?:[^\d\s;.,]{1,4}\s*)?\d/.test(noParenClause)) {
            const first = tokens[0]!;
            const second = tokens[1]!;
            if (first.currency === second.currency && first.amount < second.amount && (first.currency === from || !scoredClauses.some((c) => c.hasFrom))) {
              min = first;
            }
          } else {
            const rangeFallback = noParenClause.match(/(C\$|A\$|NZ\$|S\$|HK\$|MX\$|R\$|S\/|[$€£₹¥₱฿₩₦zł৳])\s*(\d[\d,]*(?:\.\d+)?)\s*(?:–|-|\bto\b)\s*(\d[\d,]*(?:\.\d+)?)\b/i);
            if (rangeFallback?.[1] && rangeFallback[2] && rangeFallback[3]) {
              const first = parseMonetaryHit(rangeFallback[1], rangeFallback[2]);
              const second = parseMonetaryHit(rangeFallback[1], rangeFallback[3]);
              if (first && second && first.amount < second.amount && (first.currency === from || !scoredClauses.some((c) => c.hasFrom))) {
                min = first;
              }
            }
          }
        }
      }
    }

    // Explicit max extraction — collect best `from`-currency cap across clauses (so Level 3 beats Level 1 on Xoom!)
    if (!max && NO_MAX_CAP_RE.test(clause) && !/conversion/i.test(clause)) {
      const qualifier = noCapQualifier(lines.join(" "));
      max = {
        amount: "none",
        formatted: /\bno\s+(?:fixed|single|preset|low\s+fixed)\b/i.test(clause) ? "No fixed cap" : "No upper limit",
        ...(qualifier ? { qualifier } : {}),
      };
    } else {
      const maxClause = clause.match(
        /(?:up\s+to|maximum(?:\s+(?:of|per\s+\w+))?|max\.?|caps?(?:ped)?\s+(?:at|of|is|are)?\s*:?|ceiling(?:\s+of)?|quotas?(?:\s+of)?|limits?(?:\s+(?:of|is|are|typically|around))*\s*:?|defaults?\s+(?:to|up\s+to)|\bto)\s+(.+)/i,
      );
      const rawSpan = maxClause?.[1] ?? (/\b(?:maximum|max\.?|ceiling|cap|quota)\b/i.test(clause) ? clause : null);
      if (rawSpan) {
        const cleanSpan = (s: string) =>
          s
            .replace(/\([^)]*\bmin(?:imum)?\b[^)]*\)/gi, "")
            .replace(/\([^)]*\/(?:day|14d|30d)[^)]*\)/gi, "");
        let cleanedMaxSpan = cleanSpan(rawSpan);
        let spanTokens = findMoneyTokens(cleanedMaxSpan);
        if (!spanTokens.length && rawSpan !== clause && /\b(?:maximum|max\.?|ceiling|cap|quota)\b/i.test(clause)) {
          cleanedMaxSpan = cleanSpan(clause);
          spanTokens = findMoneyTokens(cleanedMaxSpan);
        }
        const hit = pickBestRouteToken(spanTokens, from, to, true);
        const minNum = min && typeof min.amount === "number" ? min.amount : null;
        if (hit && (minNum === null || hit.amount >= minNum || hit.currency !== min?.currency)) {
          const candidate: ExtractedMaxLimit & { amount: number } = {
            ...hit,
            qualifier: periodQualifier(cleanedMaxSpan, hit.index, clause),
          };
          if (hit.currency === from) {
            if (!bestFromMax || candidate.amount > bestFromMax.amount) bestFromMax = candidate;
          } else if (!bestOtherMax || (hit.currency === to && bestOtherMax.currency !== to)) {
            bestOtherMax = candidate;
          }
        }
      }
    }
  }

  const allText = lines.join(" ");
  const rawAllText = cleaned.join(" ");
  if (!max) {
    // If limits are explicitly dynamic per user and the only numeric cap we saw belongs to an unrelated currency
    // (e.g. Sendwave Canada CAD entry caps when sending USD→INR), prefer "Tiered by KYC" over another country's cap.
    const otherMatchesRoute = Boolean(bestOtherMax && (bestOtherMax.currency === from || bestOtherMax.currency === to));
    if (bestFromMax) {
      max = bestFromMax;
    } else if (otherMatchesRoute) {
      max = bestOtherMax;
    } else if (DYNAMIC_LIMIT_RE.test(rawAllText)) {
      max = { amount: "dynamic", formatted: "Tiered by KYC", qualifier: "Shown before transfer" };
    } else {
      max = bestOtherMax;
    }
  } else if (max.amount === "none" && bestFromMax && /\b(?:per[-\s]+(?:single\s+)?(?:transaction|transfer|invoice)|online\s+transfers)\b/i.test(allText) && !/above\s+\d[\d,]*.*custom\s+pricing/i.test(allText)) {
    // e.g. Currencies Direct ("Online transfers 10 GBP min to 500,000 GBP max; phone no strict cap")
    // or Mulya ("up to 1,000,000 USD per single transaction and no monthly or annual cap")
    // or Karbon ("No overall cumulative ceiling, though Karbon's guide cites a 10,000 USD per-transaction cap")
    max = bestFromMax;
  }

  // Fallback for dynamic/KYC-tiered providers when no fixed numeric cap or "no upper limit" was published.
  if (!max && DYNAMIC_LIMIT_RE.test(rawAllText)) {
    max = { amount: "dynamic", formatted: "Tiered by KYC", qualifier: "Shown before transfer" };
  }

  // Extract rail/period chips relevant to the active route.
  const chips: ExtractedLimitChip[] = [];
  const seenChip = new Set<string>();
  const addChip = (label: string, val: string) => {
    const key = `${label}:${val}`;
    if (seenChip.has(key) || chips.length >= 4) return;
    seenChip.add(key);
    chips.push({ label, value: val });
  };

  const chipPatterns: Array<{ re: RegExp; label: string }> = [
    { re: /(?:up to\s+)?((?:₹|INR\s*)\d[\d,]*(?:\s*million)?)\s+via\s+UPI|UPI\s+(?:up to\s+)?((?:₹|INR\s*)\d[\d,]*)/i, label: "UPI max" },
    { re: /(?:up to\s+)?((?:₹|INR\s*)\d[\d,]*(?:\s*million)?)\s+via\s+IMPS|IMPS\s+(?:up to\s+)?((?:₹|INR\s*)\d[\d,]*)/i, label: "IMPS max" },
    { re: /up to\s+(\$[\d,]+(?:,\d+)*)\s+per\s+local\s+ACH|US ACH\s+(?:caps\s+at\s+|up to\s+)(\$[\d,]+)/i, label: "ACH max" },
    { re: /up to\s+(\$[\d,]+(?:,\d+)*)\s+per\s+local\s+wire/i, label: "Wire max" },
    { re: /PayID\s*\(?(\$?A?\$[\d,]+|\d[\d,]+\s*AUD)|(\$?A\$[\d,]+)\s*\(PayID\)/i, label: "PayID max" },
    { re: /Faster Payments\s+up to\s+(£[\d,]+)/i, label: "FPS max" },
    { re: /(\$[\d,]+|£[\d,]+|€[\d,]+|฿[\d,]+|RM[\d,]+)\s*(?:\/\s*day|\bper\s+day\b)/i, label: "Daily cap" },
    { re: /(\$[\d,]+|£[\d,]+|€[\d,]+|AED\s*[\d,]+|SAR\s*[\d,]+)\s*(?:\/\s*month|\bper\s+month\b)/i, label: "Monthly cap" },
  ];
  for (const { re, label } of chipPatterns) {
    const m = joinedSymbolized.match(re);
    const val = (m?.[1] ?? m?.[2])?.trim();
    if (val) addChip(label, val);
  }

  let status: ExtractedLimitsSummary["status"] = null;
  if (route.amount && route.amount > 0) {
    const minSameCcy = min && typeof min.amount === "number" && min.currency === from ? min.amount : null;
    const maxSameCcy = max && typeof max.amount === "number" && max.currency === from ? max.amount : null;
    if (minSameCcy !== null && route.amount < minSameCcy) {
      status = "below_min";
    } else if (maxSameCcy !== null && route.amount > maxSameCcy) {
      status = "above_max";
    } else if (minSameCcy !== null || maxSameCcy !== null || max?.amount === "none") {
      status = "within";
    }
  }

  // Keep up to 2 crisp route-prioritized bullets (with currency symbols).
  const routeLines = lines
    .filter((l) => matchesCurrencyText(l, from) || matchesCurrencyText(l, to))
    .map(symbolizeCurrencies);
  const bullets = (routeLines.length ? routeLines : lines.map(symbolizeCurrencies)).slice(0, 2);
  if (!bullets.length && primaryClause) bullets.push(symbolizeCurrencies(primaryClause));

  return { min, max, chips, status, bullets };
}

const HIGHLIGHT_TOKEN_RE = /(\$[\d,]+(?:\.\d+)?(?:–\$[\d,]+(?:\.\d+)?)?|€[\d,]+(?:\.\d+)?(?:–€[\d,]+(?:\.\d+)?)?|£[\d,]+(?:\.\d+)?(?:–£[\d,]+(?:\.\d+)?)?|₹[\d,]+(?:\.\d+)?(?:–₹[\d,]+(?:\.\d+)?)?|[AC]?\$\d[\d,]*(?:\.\d+)?|(?:AED|SAR|CHF|HK\$|NZ\$|S\$|MX\$|R\$|RM|Rp|Rs|S\/|฿|₱|₩|₦|zł|৳)\s*\d[\d,]*(?:\.\d+)?(?:\s*(?:to|–|-)\s*\d[\d,]*(?:\.\d+)?)?|\d+(?:\.\d+)?%(?:\s*(?:GST|VAT))?|\b(?:under\s+\d+\s+(?:seconds|minutes)|same\s+day|instant(?:ly)?|\d+(?:–|-)\d+\s+(?:seconds|minutes|hours|(?:business|working)\s+days)|1\s+(?:business|working)\s+day|\d{1,2}:\d{2}\s*(?:AM|PM)\s*[A-Z]{2,4})\b|\b(?:UPI|IMPS|NEFT|RTGS|ACH|SEPA|SWIFT|Faster Payments|PayNow|PayID|Interac|PIX|SPEI|e-FIRC|FIRA|FEMA|LRS|Free)\b)/g;

/** Highlights currency amounts, percentages, delivery windows, and rails in bold for rapid scanning. */
export function RichFactText({ text }: { text: string }): ReactNode {
  const formatted = symbolizeCurrencies(text);
  const parts = formatted.split(HIGHLIGHT_TOKEN_RE);
  return (
    <>
      {parts.map((part, i) =>
        i % 2 === 1 ? (
          <strong key={i} className="font-bold text-[var(--color-ink)] tabular-nums">
            {part}
          </strong>
        ) : (
          <span key={i}>{part}</span>
        ),
      )}
    </>
  );
}
