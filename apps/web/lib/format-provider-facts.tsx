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
  const m = mag?.toLowerCase();
  if (m === "million") return base * 1_000_000;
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
    `\\b(\\d[\\d,]*(?:\\.\\d+)?)\\s*(–|-)\\s*(\\d[\\d,]*(?:\\.\\d+)?)\\s+(${KNOWN_CODES})\\b`,
    "g",
  );
  out = out.replace(rangeBeforeRe, (match, a, dash, b, code: string) => {
    if (!SYMBOL_PREFIX_CODES.has(code)) return match;
    const sym = currencySymbol(code);
    return `${sym}${a}${dash}${sym}${b}`;
  });

  // "<number> [million|billion] <ISO>"
  const afterNumRe = new RegExp(
    `\\b(\\d[\\d,]*(?:\\.\\d+)?)(?:\\s+(million|billion))?\\s+(${KNOWN_CODES})\\b(?!\\s*(?:equivalent|equiv))`,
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
  amount: number;
  currency: string;
  formatted: string;
}

export interface ExtractedMaxLimit {
  amount: number | "none";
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

const AMOUNT_TOKEN_RE = /(?:(AED|SAR|CHF|USD|EUR|GBP|INR|CAD|AUD|NZD|SGD|HKD|JPY|MXN|BRL|PHP|THB|MYR|KRW|NGN|GHS|ZAR|PLN|IDR|BDT|PKR|PEN|C\$|A\$|NZ\$|S\$|HK\$|MX\$|R\$|RM|Rp|Rs|S\/|[$€£₹¥₱฿₩₦zł৳])\s*(\d[\d,]*(?:\.\d+)?)(?:\s*(million|billion))?|(\d[\d,]*(?:\.\d+)?)(?:\s*(million|billion))?\s*(USD|EUR|GBP|INR|CAD|AUD|NZD|SGD|HKD|JPY|MXN|BRL|PHP|THB|MYR|KRW|NGN|GHS|ZAR|PLN|IDR|BDT|PKR|PEN|CHF|AED|SAR)\b)/gi;

function findMoneyTokens(clause: string): Array<{ amount: number; currency: string; formatted: string; index: number }> {
  const results: Array<{ amount: number; currency: string; formatted: string; index: number }> = [];
  for (const m of clause.matchAll(AMOUNT_TOKEN_RE)) {
    const pre = m[1];
    const num1 = m[2];
    const mag1 = m[3];
    const num2 = m[4];
    const mag2 = m[5];
    const post = m[6];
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

  // Score clauses by route currency relevance (`from` higher than `to`, fallback general).
  const clauses = lines
    .flatMap((l) => l.split(/(?<=[;])\s+|\n+/))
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

  const inspectClauses = [
    ...scoredClauses.filter((c) => c.hasFrom || c.hasTo).map((c) => c.clause),
    ...clauses,
  ];

  for (const clause of inspectClauses) {
    const tokens = findMoneyTokens(clause);

    // Explicit "X minimum" or "minimum: X" or "from X minimum" or "X–Y"
    if (!min) {
      const trailingMin = clause.match(/([^;().]+?)\s+minimum\b/i);
      if (trailingMin?.[1]) {
        const hit = findMoneyTokens(trailingMin[1]).at(-1);
        if (hit) min = hit;
      }
      if (!min) {
        const minMatch = clause.match(/(?:minimum(?:\s+transfer(?:\s+amounts?)?)?(?:\s*[:=]|\s+(?:is|of|amount))?\s+|from\s+)(?!up\s+to\b)([^;.()]+)/i);
        if (minMatch?.[1]) {
          const hit = findMoneyTokens(minMatch[1])[0];
          if (hit) min = hit;
        }
      }
      if (!min && tokens.length >= 2 && /\d[\d,]*\s*(?:–|-|to)\s*(?:up to\s*)?\d/.test(clause)) {
        const first = tokens[0]!;
        const second = tokens[1]!;
        if (first.currency === second.currency && first.amount < second.amount) {
          min = first;
          if (!max) max = { ...second, qualifier: "/ transfer" };
        }
      }
    }

    if (!max) {
      if (/\bno\s+(?:fixed\s+)?(?:maximum|upper\s+(?:cap|limit)|hard\s+(?:maximum|cap)|Rextie\s+upper|cap\s+on\s+standard)/i.test(clause) &&
        !/conversion/i.test(clause)) {
        max = { amount: "none", formatted: "No upper limit" };
      } else {
        const maxClause = clause.match(/(?:up to|maximum(?:\s+(?:of|per\s+\w+))?|max\.?)\s+([^;.()]+)/i);
        if (maxClause?.[1]) {
          const hit = findMoneyTokens(maxClause[1])[0];
          if (hit && (!min || hit.amount >= min.amount || hit.currency !== min.currency)) {
            const perDay = /\/\s*day|\bper\s+day\b|\bdaily\b/i.test(clause);
            const perMonth = /\/\s*mo(?:nth)?|\bper\s+month\b|\bmonthly\b|\b30d\b/i.test(clause);
            const qualifier = perDay ? "/ day" : perMonth ? "/ month" : "/ transfer";
            max = { ...hit, qualifier };
          }
        }
      }
    }
    if (min && max) break;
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
    const minSameCcy = min && min.currency === from ? min.amount : null;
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
