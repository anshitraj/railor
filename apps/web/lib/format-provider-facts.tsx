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
  QAR: "QAR ",
  BHD: "BHD ",
  KWD: "KWD ",
  OMR: "OMR ",
  ILS: "₪",
  TWD: "NT$",
  LKR: "LKR ",
  TZS: "TZS ",
  KES: "KES ",
  VND: "₫",
  EGP: "EGP ",
  MAD: "MAD ",
  NPR: "NPR ",
  USDT: "USDT ",
  USDC: "USDC ",
  EURC: "EURC ",
  BTC: "BTC ",
};

const KNOWN_CODES = Object.keys(CURRENCY_SYMBOL).join("|");
const SYMBOL_PREFIX_CODES = new Set([
  "USD", "EUR", "GBP", "INR", "CAD", "AUD", "NZD", "SGD", "HKD",
  "JPY", "CNY", "RMB", "MXN", "BRL", "PHP", "THB", "MYR", "KRW",
  "NGN", "GHS", "PLN", "BDT", "PEN", "TRY", "ILS", "TWD", "VND",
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
  const isSubCent = abs > 0 && abs < 0.01;
  const isWhole = !isSubCent && Math.abs(abs - Math.round(abs)) < 0.0005;
  const maxFrac = opts?.compactDecimals ?? (isSubCent ? 6 : isWhole && opts?.trimZeroCents ? 0 : 2);
  const minFrac = isSubCent || (isWhole && opts?.trimZeroCents) ? 0 : Math.min(2, maxFrac);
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
  amount: number | "none" | "dynamic";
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
  ZAR: ["ZAR", "South Africa"],
  NGN: ["NGN", "₦", "Nigeria"],
  KES: ["KES", "Kenya"],
  GHS: ["GHS", "GH₵", "Ghana"],
  PLN: ["PLN", "zł", "Poland"],
  USDT: ["USDT"],
  USDC: ["USDC"],
  EURC: ["EURC"],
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
    "৳": "BDT", "S/": "PEN", Rs: "PKR", R: "ZAR", "₪": "ILS",
    "NT$": "TWD", "₫": "VND", "GH₵": "GHS",
  };
  const cleanPre = rawSymOrCode.trim();
  const code = (trailingCode || codeMap[cleanPre] || cleanPre).toUpperCase();
  if (!/^[A-Z]{3,4}$/.test(code)) return null;
  return {
    amount,
    currency: code,
    formatted: formatCurrencyMoney(amount, code, { trimZeroCents: true }),
  };
}

const ISO_CODES_PART = "AED|SAR|CHF|USD|EUR|GBP|INR|CAD|AUD|NZD|SGD|HKD|JPY|CNY|RMB|MXN|BRL|PHP|THB|MYR|KRW|NGN|GHS|ZAR|PLN|IDR|BDT|PKR|PEN|QAR|BHD|KWD|OMR|ILS|TWD|LKR|TRY|TZS|KES|VND|EGP|MAD|NPR|NOK|SEK|DKK|CZK|HUF|RON|COP|CLP|ARS|UYU|DOP|JMD|JOD|LBP|TND|DZD|MUR|ETB|MWK|ZMW|UGX|RWF|XOF|XAF|UAH|GEL|AMD|AZN|KZT|KGS|UZS|KHR|BGN|ALL|RSD|ISK|BOB|PYG|MZN|CDF|BWP|GTQ|HNL|CRC|PAB|ZWG|USDT|USDC|EURC|BTC";

const AMOUNT_TOKEN_RE = new RegExp(
  `(?:(?:\\b(${ISO_CODES_PART})\\s+|(?<![A-Za-z])(RM|Rp|Rs|R(?=\\d))\\s*|(C\\$|A\\$|NZ\\$|S\\$|HK\\$|MX\\$|R\\$|US\\$|NT\\$|GH₵|S\\/|[$€£₹¥₱฿₩₦zł৳₪₫])\\s*)(\\d[\\d,]*(?:\\.\\d+)?)(\\s*(?:[Ll]akhs?|[Cc]rores?|[Mm]illion|[Bb]illion)\\b|(?<=\\d)[kKmM]\\b)?|(\\d[\\d,]*(?:\\.\\d+)?)(\\s*(?:[Ll]akhs?|[Cc]rores?|[Mm]illion|[Bb]illion)\\b|(?<=\\d)[kKmM])?(?:\\s*\\/\\s*(?:tx|day|week|mo(?:nth)?|yr|year|quarter|\\d+d))?\\s*(${ISO_CODES_PART})\\b)`,
  "g",
);

const SUFFIX_RANGE_RE = new RegExp(
  `(\\d[\\d,]*(?:\\.\\d+)?)\\s*(–|-)\\s*(\\d[\\d,]*(?:\\.\\d+)?)(\\s*(?:[Ll]akhs?|[Cc]rores?|[Mm]illion|[Bb]illion)\\b|(?<=\\d)[kKmM])?\\s*(${ISO_CODES_PART})\\b`,
  "g",
);

const NO_MAX_CAP_RE = /(?:\bno\s+(?:(?:single|fixed|preset|hard|low|global|overall|standalone|universal|strict|numeric|public|standard|stablecoin|platform|rigid|set|absolute|inherent|structural|enterprise|contractor|withdrawal|payout|batch(?:\s+size)?|retail|arbitrary|API|[A-Z]{3})\s+)*(?:(?:minimum\s*(?:or|\/)\s*)?maximum(?:\s+(?:transfer|transaction|order|exchange))?(?:\s+(?:limit|amount|cap|ceiling)s?)?|upper\s+(?:maximum\s+|sending\s+)?(?:(?:transfer|transaction|per-tx)\s+)?(?:cap|limit)s?|sending\s+(?:maximum|limit)|(?:transfer|transaction|payment|volume|send|daily|withdrawal|per-tx|platform)\s+(?:cap|limit)s?|cumulative\s+ceiling|Rextie\s+upper|cap(?:\s+on\s+(?:standard|incoming|spot|compliant|payment))?)|\bunlimited(?:\/mo(?:nth)?)?\b)/i;

const NO_MIN_RE = /\bno\s+(?:(?:fixed|preset|strict|hard|universal|global|structural|standard|rigid|arbitrary|API|blanket|online|published|principal|contractor|withdrawal|payout|[A-Z]{3})\s+)*(?:minimum|min\b|lower\s+bound|floor)(?!\s+(?:fee|commission|charge|balance\s+fee)s?\b)(?:\s+(?:transfer|transaction|payment|deposit|withdrawal|balance|amount|limit|order|ticket|issuance|remittance|forex\s+purchase)s?)?/i;

const DYNAMIC_MIN_RE = /\b(?:minimums?\s+(?:and\s+(?:maximums?|limits?)\s+)?(?:vary|depend|configured|are\s+(?:dynamic|configured|set\s+(?:dynamically|by\s+|per\s+)|underwritten|corridor|account|shown\s+(?:in-app|before|on\s+the\s+quote)))|minimum\s+(?:[a-zA-Z0-9/-]+\s+){0,4}(?:varies|vary|depends|depend|tied\s+to\s+|configured\s+per|set\s+by\s+|set\s+per\s+)|asset-specific\s+minimums?|no\s+static\s+public\s+min\/max|min(?:imum)?\s+and\s+max(?:imum)?\s+(?:(?:order|transfer|transaction|payout)(?:\s+and\s+(?:order|transfer|transaction|payout))?\s+)?(?:limits?|thresholds?|ranges?)\s+(?:vary|depend|are\s+(?:dynamic|configured|set\s+by)))\b/i;

const STRICT_DYNAMIC_RE = /\b(?:tiered\s+by\s+kyc|depend\s+on\s+(?:your\s+)?kyc|set\s+(?:dynamically|per\s+kyb)|assigned\s+dynamically|dynamic\s+(?:per[-\s]user|by\s+kyc|per\s+verified\s+account|wallet|b2b|ach)|account-specific|shown\s+(?:in-app|inside\s+the\s+app|upfront\s+on\s+the\s+quote)|visible\s+in-app|displayed\s+in\s+the\s+\w+|appear\s+in\s+the\s+app|no\s+static\s+public\s+min\/max)\b/i;

const DYNAMIC_LIMIT_RE = /\b(?:tiered\s+(?:by\s+kyc|[\w\s]{0,20}limits?)|depend(?:s|ing)?\s+on\s+|var(?:y|ies)\s+by\s+|scale(?:s)?\s+(?:with|by|after|from)\s+|expand(?:s)?\s+with\s+|unlock(?:s|ed)?\s+(?:higher|with)\s+|determine\s+(?:[\w/\s]{0,45})?(?:caps?|limits?)|set\s+(?:dynamically|per\s+(?:kyb|account|business|corridor|user|[\w\s]{0,16}account))|assigned\s+dynamically|custom(?:izable|[-\s]?(?:assigned|tailored|tiered|configured))|dynamic\s+(?:per[-\s]?(?:user|corridor|verified|account)|by\s+kyc|wallet|b2b|ach|transaction|regional|limits?)|verification\s+(?:level|tier|at\s+)|account[-\s]?(?:specific|tier)|shown\s+(?:in-app|inside\s+the\s+app|upfront\s+on\s+the\s+quote)|visible\s+in-app|displayed\s+in\s+the\s+\w+|appear\s+in\s+the\s+app|configurable|configured\s+(?:per|by|in|daily)\s+|tailored\s+(?:per|to|during)|customized\s+during|underwrit(?:ten|ing)|managed\s+per\s+partner|no\s+static\s+public\s+min\/max|governed\s+by|subject\s+to|regulated\s+under|follows?\s+(?:your|destination|kazakhstan|local|taiwan|office)|limits?\s+apply\b|caps?\s+apply\b|rules?\s+apply\b|guidelines?\s+apply\b|ceilings?\s+apply\b|reporting\s+applies\b|programmable|velocity\s+(?:limits|policies|caps)|enforced\s+on-chain|compliance\s+(?:tiers?|review|checks|frameworks?)|risk\s+(?:profile|tier|thresholds?)|onboarding|strict\s+caps|flexible\s+.*\s+limits|supports?\s+(?:commercial|full\s+university|both\s+personal|trade\s+sizes)|designed\s+for\s+(?:global|european)|available\s+to\s+uk|trigger\s+relationship-manager|high\s+(?:verified|global|personal)\s+.*(?:limits?|caps?)|fx\s+allocation|exchange-control|purpose\s+proof|sbv-approved\s+purposes|under\s+nbu\s+regulations|ceased\s+trading)\b/i;

const VERIFICATION_TRIGGER_RE = /\b(?:id\s+verification\s+(?:at|starts\s+at|above)|proof\s+of\s+address\s+above|source\s+of\s+(?:wealth|funds)\s+(?:above|checks\s+(?:above|on|of))|ctr\s+reporting\s+at|trigger\s+(?:relationship-manager|enhanced|compliance)\s+review|review\s+(?:above|over))\b/i;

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
  if (/per[-\s]+(?:single\s+)?(?:transfer|transaction|invoice|trade|request|order|charge|payment|deposit)|\/\s*(?:tx|transfer|transaction)\b|single[-\s]+(?:transfer|transaction)/i.test(scope)) return "/ transfer";
  if (/per\s+financial\s+year|\/\s*FY\b/i.test(scope)) return "/ financial year";
  if (/per\s+180\s+days|\b180d\b/i.test(scope)) return "/ 180 days";
  if (/per\s+30\s+days|\b30d\b/i.test(scope)) return "/ 30 days";
  if (/per\s+14\s+days|\b14d\b/i.test(scope)) return "/ 14 days";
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
  if (/booked\s+by\s+phone|arranged\s+by\s+phone|phone-dealt/i.test(fullText)) return "Larger transfers by phone";
  if (/dynamic\s+per\s+verified\s+account/i.test(fullText)) return "Dynamic per verified account";
  if (/banking\s+partner|compliance\s+(?:limits|checks|review)|local\s+clearing|source-of-funds/i.test(fullText)) return "Partner & compliance rules";
  return undefined;
}

function noMinQualifier(fullText: string): string | undefined {
  if (/cover(?:s|ing)?\s+(?:the\s+)?(?:transfer\s+|applicable\s+|base\s+)?(?:fee|cost)|account\s+for\s+the\s+flat\s+fee/i.test(fullText)) {
    return "Must cover fee";
  }
  return undefined;
}

function findMoneyTokens(clause: string): Array<{ amount: number; currency: string; formatted: string; index: number; end: number }> {
  const results: Array<{ amount: number; currency: string; formatted: string; index: number; end: number }> = [];
  const seenPos = new Set<number>();

  // First capture compact suffix ranges like "5,000–375,000 INR" or "10–200 USD" so the lower bound gets its currency too.
  for (const rm of clause.matchAll(SUFFIX_RANGE_RE)) {
    const start = rm.index ?? 0;
    const firstNum = rm[1];
    const secondNum = rm[3];
    const mag = rm[4];
    const code = rm[5];
    if (firstNum && secondNum && code) {
      const hit1 = parseMonetaryHit(code, firstNum, mag, code);
      if (hit1 && !seenPos.has(start)) {
        seenPos.add(start);
        results.push({ ...hit1, index: start, end: start + firstNum.length });
      }
    }
  }

  for (const m of clause.matchAll(AMOUNT_TOKEN_RE)) {
    const start = m.index ?? 0;
    if (seenPos.has(start)) continue;
    const pre = m[1] || m[2] || m[3];
    const num1 = m[4];
    const mag1 = m[5];
    const num2 = m[6];
    const mag2 = m[7];
    const post = m[8];
    const hit = pre && num1
      ? parseMonetaryHit(pre, num1, mag1)
      : num2 && post
        ? parseMonetaryHit(post, num2, mag2, post)
        : null;
    if (hit) {
      seenPos.add(start);
      results.push({ ...hit, index: start, end: start + m[0].length });
    }
  }

  return results.sort((a, b) => a.index - b.index);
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

    // Strip parenthetical method-specific notes (like "(3,000 USD min wire)") when extracting overall minimums.
    const noParenClause = clause.replace(/\([^)]*\)/g, " ");

    // Ignore clauses strictly scoped to sending FROM a different source currency (e.g. "sending from INR is 5,000–375,000 INR" on a USD→INR route).
    const otherSendFrom = noParenClause.match(/\bsending\s+from\s+(INR|USD|EUR|GBP|AUD|CAD|SGD|AED|JPY|NZD)\b/i);
    if (otherSendFrom && otherSendFrom[1]!.toUpperCase() !== from) continue;

    // Explicit minimum transfer extraction (never treat "from the UK", "ID verification starts at 800 GBP", or "up to $100k–$10M/day" as a min!)
    if (!min) {
      if (NO_MIN_RE.test(noParenClause)) {
        const qualifier = noMinQualifier(clause);
        min = { amount: "none", formatted: "No minimum", ...(qualifier ? { qualifier } : {}) };
      } else if (/\b(?:minimum\s+)?1\s+unit\s+of\s+(?:local|the\s+base|sending)\s+currency\b/i.test(noParenClause)) {
        min = { amount: 1, currency: from, formatted: formatCurrencyMoney(1, from, { trimZeroCents: true }) };
      } else {
        const trailingMin = noParenClause.match(/((?:[^;.,]|,(?=\d)|\.(?=\d))+?)\s+(?:minimum|min\.?)\b(?!\s+(?:(?:payout|transfer|wire|service|handling|transaction)\s+)?(?:fee|commission)s?\b)/i);
        if (trailingMin?.[1] && !/\b(?:no|without)\b/i.test(trailingMin[1])) {
          const hit = findMoneyTokens(trailingMin[1]).at(-1);
          if (hit) min = hit;
        }
        if (!min) {
          const minListMatch = noParenClause.match(/\b(?:minimums?|min\.?)(?:\s+(?:transfer|transaction|deposit|withdrawal|payout|invoice|order)?\s*(?:amounts?|limits?|thresholds?)?)?\s*:\s*((?:[^;.]|\.(?=\d))+)/i);
          if (minListMatch?.[1]) {
            const hit = pickBestRouteToken(findMoneyTokens(minListMatch[1]), from, to, false);
            if (hit) min = hit;
          }
        }
        if (!min) {
          const minMatch = noParenClause.match(
            /\b(?:minimum|min\.?)(?!\s+(?:fee|commission|service\s+charge)s?\b)(?:\s+(?:[A-Z]{3}\s+)?(?:(?:default|domestic|international|overseas|online|urgent|foreign\s+card|bank|local|currency|P2P|SWIFT|stored\s+fiat\s+value)\s+)?(?:transfer|transaction|withdrawal|deposit|payout|payout\/transfer|claim\/withdrawal|invoice|order|charge|send|trade|purchase|buy\/sell|remittance|payment|conversion|exchange|top-up|add-funds|threshold|bank\s+settlement|balance|online|principal)(?:\s+(?:amounts?|limits?|sizes?|thresholds?))?)?(?:\s*[:=]|\s+(?:is|of|amount|threshold\s+is|typically|usually|around|about|starts?\s+(?:at|from)))*\s+(?!to\b)((?:[^;.,]|,(?=\d)|\.(?=\d))+)/i,
          );
          if (minMatch?.[1]) {
            const hit = pickBestRouteToken(findMoneyTokens(minMatch[1]), from, to, false);
            if (hit) min = hit;
          }
        }
      }
    }

    // Explicit max extraction — collect best `from`-currency cap across clauses (so Level 3 beats Level 1 on Xoom!)
    const isMinOnlyClause = /\b(?:minimums?|min\.?)\b/i.test(noParenClause) && !/\b(?:max(?:imum)?s?|up\s+to|cap(?:s|ped)?|ceiling|quota)\b/i.test(noParenClause);
    const hasExplicitConversionMax = /conversion/i.test(clause) && /\b(?:maximum|max\.?|up\s+to)\b/i.test(clause) && findMoneyTokens(clause).length > 0;
    if (!max && NO_MAX_CAP_RE.test(clause) && !hasExplicitConversionMax) {
      const qualifier = noCapQualifier(lines.join(" "));
      max = {
        amount: "none",
        formatted: /\bno\s+(?:fixed|single|preset|low\s+fixed|rigid)\b/i.test(clause) ? "No fixed cap" : "No upper limit",
        ...(qualifier ? { qualifier } : {}),
      };
    } else if (!isMinOnlyClause && !/\bbill\s+payments?\s+capped\b/i.test(clause) && (!VERIFICATION_TRIGGER_RE.test(clause) || /\b(?:up\s+to|maximum|max\.?|cap(?:s|ped)?|ceiling|limit)\b/i.test(clause.replace(VERIFICATION_TRIGGER_RE, "")))) {
      const maxClause = clause.match(
        /(?:up\s+to|maximum(?:\s+(?:of|per\s+\w+|transfer|transaction|limit|amount|daily|monthly))?|max\.?|caps?(?:ped)?(?:\s+(?:at|of|is|are|around))?\s*:?|ceiling(?:\s+of)?|quotas?(?:\s+of)?|limits?(?:\s+(?:of|is|are|typically|around|stretch\s+up\s+to))*\s*:?|defaults?(?:\s+(?:to|up\s+to|at))?|tiers?\s*:|standard\s*:|upgraded\s*:|includes?\b|allows?\s+(?:up\s+to)?|\bto)\s+(.+)/i,
      );
      const hasPeriodOrCapHint = /\b(?:maximum|max\.?|ceiling|cap|quota|limit|tier|level\s+\d|per\s+(?:transfer|transaction|day|week|month|year|quarter|trade|invoice|request))\b|\/(?:tx|day|week|mo(?:nth)?|yr|year|quarter|\d+d)\b/i.test(clause);
      const rawSpan = maxClause?.[1] ?? (hasPeriodOrCapHint ? clause : null);
      if (rawSpan) {
        const cleanSpan = (s: string) =>
          s
            .replace(/\([^)]*\bmin(?:imum)?\b[^)]*\)/gi, "")
            .replace(/\([^)]*\/(?:day|14d|30d)[^)]*\)/gi, "")
            .replace(/(?:id\s+verification|proof\s+of\s+address|source\s+of\s+(?:wealth|funds)|ctr\s+reporting|review)\s+(?:at|starts?\s+at|above|over)\s+[^;,.]+/gi, "");
        let cleanedMaxSpan = cleanSpan(rawSpan);
        let spanTokens = findMoneyTokens(cleanedMaxSpan);
        if (!spanTokens.length && rawSpan !== clause && hasPeriodOrCapHint) {
          cleanedMaxSpan = cleanSpan(clause);
          spanTokens = findMoneyTokens(cleanedMaxSpan);
        }
        // If parenthetical stripping removed all tokens (e.g. "single-transaction (ZAR 5,000–25,000+)"), retry without stripping parens.
        if (!spanTokens.length && /\([^)]+\)/.test(clause) && hasPeriodOrCapHint) {
          cleanedMaxSpan = clause.replace(/\([^)]*\bmin(?:imum)?\b[^)]*\)/gi, "");
          spanTokens = findMoneyTokens(cleanedMaxSpan);
        }
        const hit = pickBestRouteToken(spanTokens, from, to, true);
        const minNum: number | null = min && typeof min.amount === "number" ? min.amount : null;
        // Never pick the exact same minimum token when the clause only mentions a minimum (e.g. "Minimum 100 GBP; no upper limit").
        const isOnlyMin = minNum !== null && hit?.amount === minNum && hit?.currency === min?.currency && !/\b(?:max|maximum|up\s+to|cap|ceiling|limit)\b/i.test(cleanedMaxSpan);
        if (hit && !isOnlyMin && (minNum === null || hit.amount >= minNum || hit.currency !== min?.currency)) {
          const candidate: ExtractedMaxLimit & { amount: number } = {
            ...hit,
            qualifier: periodQualifier(cleanedMaxSpan, hit.index, clause),
          };
          if (hit.currency === from) {
            if (!bestFromMax || candidate.amount > bestFromMax.amount) bestFromMax = candidate;
          } else if (!bestOtherMax || (hit.currency === to && bestOtherMax.currency !== to) || (hit.currency === bestOtherMax.currency && candidate.amount > bestOtherMax.amount)) {
            bestOtherMax = candidate;
          }
        }
      }
    }
  }

  const allText = lines.join(" ");
  const rawAllText = cleaned.join(" ");

  // Second pass for range-based minimums (e.g. "100 GBP to 100,000 GBP" or "INR withdrawal ₹500 to ₹2,00,000")
  // only after explicit minimum / "no minimum" statements across all clauses have been checked.
  if (!min) {
    for (const clause of seenClauses) {
      const noParenClause = clause.replace(/\([^)]*\)/g, " ");
      const otherSendFrom = noParenClause.match(/\bsending\s+from\s+(INR|USD|EUR|GBP|AUD|CAD|SGD|AED|JPY|NZD)\b/i);
      if (otherSendFrom && otherSendFrom[1]!.toUpperCase() !== from) continue;
      if (/\b(?:level\s+\d|id\s+verification|entry\s+limits|travel\s+card|kyc\s+tier|classic\s+tier|starter\s+tier)\b/i.test(noParenClause)) continue;
      const tokens = findMoneyTokens(noParenClause);
      for (let i = 0; i < tokens.length - 1; i++) {
        const first = tokens[i]!;
        const second = tokens[i + 1]!;
        if (first.currency !== second.currency || first.amount >= second.amount) continue;
        const between = noParenClause.slice(first.end, second.index);
        if (!/^\s*(?:–|-|\bto\b)\s*(?:up\s+to\s*)?$/i.test(between)) continue;
        const beforeFirst = noParenClause.slice(Math.max(0, first.index - 36), first.index);
        if (/\b(?:up\s+to|cap(?:s|ped)?(?:\s+at)?|max(?:imum)?|ceiling|around|typically|starts?\s+at|starting\s+at|level\s+\d|tier\s+\d|standard\s+kyc|enhanced\s+kyc)\s*$/i.test(beforeFirst)) {
          continue;
        }
        const afterSecond = noParenClause.slice(second.end, Math.min(noParenClause.length, second.end + 32));
        if (/^\s*(?:equivalent\s+)?(?:\/\s*(?:day|week|mo(?:nth)?|year)|\bper\s+(?:day|week|month|year)\b)/i.test(afterSecond)) {
          continue;
        }
        if (first.currency === from || !scoredClauses.some((c) => c.hasFrom)) {
          min = first;
          break;
        }
      }
      if (!min) {
        const rangeFallback = noParenClause.match(/(?<![A-Za-z])(C\$|A\$|NZ\$|S\$|HK\$|MX\$|R\$|US\$|S\/|[$€£₹¥₱฿₩₦zł৳])\s*(\d[\d,]*(?:\.\d+)?)\s*(?:–|-|\bto\b)\s*(\d[\d,]*(?:\.\d+)?)\b/i);
        if (rangeFallback?.[1] && rangeFallback[2] && rangeFallback[3]) {
          const matchIdx = rangeFallback.index ?? 0;
          const beforeMatch = noParenClause.slice(Math.max(0, matchIdx - 32), matchIdx);
          if (!/\b(?:up\s+to|cap(?:s|ped)?(?:\s+at)?|max(?:imum)?|ceiling|around|typically|starts?\s+at)\s*$/i.test(beforeMatch)) {
            const first = parseMonetaryHit(rangeFallback[1], rangeFallback[2]);
            const second = parseMonetaryHit(rangeFallback[1], rangeFallback[3]);
            if (first && second && first.amount < second.amount && (first.currency === from || !scoredClauses.some((c) => c.hasFrom))) {
              min = first;
            }
          }
        }
      }
      if (min) break;
    }
  }

  // Fallback for explicitly dynamic/corridor-dependent minimums (never fabricate a number!).
  if (!min && DYNAMIC_MIN_RE.test(rawAllText)) {
    min = { amount: "dynamic", formatted: "Varies by rail", qualifier: "Shown before transfer" };
  }

  if (!max) {
    // If limits are explicitly dynamic per user and the only numeric cap we saw belongs to an unrelated currency
    // (e.g. Sendwave Canada CAD entry caps when sending USD→INR), prefer "Tiered by KYC" over another country's cap.
    const otherMatchesRoute = Boolean(bestOtherMax && (bestOtherMax.currency === from || bestOtherMax.currency === to));
    if (bestFromMax) {
      max = bestFromMax;
    } else if (otherMatchesRoute) {
      max = bestOtherMax;
    } else if (STRICT_DYNAMIC_RE.test(rawAllText)) {
      max = { amount: "dynamic", formatted: "Tiered by KYC", qualifier: "Shown before transfer" };
    } else if (bestOtherMax) {
      max = bestOtherMax;
    } else if (DYNAMIC_LIMIT_RE.test(rawAllText)) {
      max = {
        amount: "dynamic",
        formatted: /\b(?:kyc|kyb|verif|tier|id\b)/i.test(rawAllText) ? "Tiered by KYC" : "Account-specific",
        qualifier: "Shown before transfer",
      };
    }
  } else if (max.amount === "none" && bestFromMax && /\b(?:per[-\s]+(?:single\s+)?(?:transaction|transfer|invoice|conversion)|online\s+transfers)\b/i.test(allText) && !/above\s+\d[\d,]*.*custom\s+pricing/i.test(allText)) {
    // e.g. Currencies Direct ("Online transfers 10 GBP min to 500,000 GBP max; phone no strict cap")
    // or Mulya ("up to 1,000,000 USD per single transaction and no monthly or annual cap")
    // or Airwallex ("No cap on standard deposits/collections. FX conversions run from 10 USD minimum up to 5,000,000 USD maximum")
    max = bestFromMax;
  }

  // Fallback for dynamic/KYC-tiered providers when no fixed numeric cap or "no upper limit" was published.
  if (!max && DYNAMIC_LIMIT_RE.test(rawAllText)) {
    max = {
      amount: "dynamic",
      formatted: /\b(?:kyc|kyb|verif|tier|id\b)/i.test(rawAllText) ? "Tiered by KYC" : "Account-specific",
      qualifier: "Shown before transfer",
    };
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
