/**
 * Pulls the money figures a fee page states, so two readings of the page are compared by what the
 * provider charges and not by how the page is laid out. Exchange rates and calculator examples move
 * every day, so they are left out on purpose: they would raise an alert that means nothing.
 */
export interface FeeReading {
  /** Sorted, unique, normalised figures such as "$2.99", "USD500" or "1.5%". */
  tokens: string[];
  /** The lines those figures came from, in page order. */
  lines: string[];
}

const CODES = "USD|EUR|GBP|INR|AED|SGD|AUD|CAD|CHF|JPY|HKD|NZD|SAR|QAR|KWD|BHD|OMR|PKR|BDT|PHP|NPR|LKR|IDR|MYR|THB|VND|CNY|KRW|NGN|KES|GHS|ZAR|EGP|TRY|PLN|SEK|NOK|DKK|CZK|HUF|RON|BRL|MXN|COP|PEN|CLP|ARS";
const SYMBOLS = "US\\$|AU\\$|CA\\$|HK\\$|NZ\\$|A\\$|C\\$|S\\$|R\\$|\\$|€|£|₹|¥|₦|₱";
const NUMBER = "\\d+(?:,\\d{2,3})*(?:\\.\\d{1,3})?";
/** "$2.99", "USD 500", "Rs. 1,000" … and "2.99 USD". */
const MONEY_BEFORE = new RegExp(`(${SYMBOLS}|\\b(?:${CODES})(?![A-Za-z])|\\bRs\\.?)\\s?(${NUMBER})`, "g");
const MONEY_AFTER = new RegExp(`(?<![\\w.,])(${NUMBER})\\s?\\b(${CODES})\\b`, "g");
const PERCENT = /(?<![\w.])(\d+(?:\.\d{1,3})?)\s?%/g;

const FEE_WORD = /\b(fees?|charges?|charged|commission|mark-?up|margin|spread|surcharge|pricing|price|costs?|minimum|maximum|limits?|free|conversion|payout)\b/i;
/** Rates and worked examples change daily; claims like "90% cheaper" are marketing, not a fee. */
const IGNORE = [
  new RegExp(`\\b1\\s*(?:${CODES}|[$€£₹])\\s*(?:=|≈|~|→)`, "i"),
  /(?:=|≈)\s*[\d,]+\.\d{3,}/,
  /\b\d+\.\d{4,}\b/,
  /\b(you send|you receive|they (?:receive|get)|recipient (?:gets|receives)|amount to send|exchange rate\s*[:=]|mid-market rate\s*[:=]|today[’']?s rate)\b/i,
  /\b(uptime|cheaper|save up to|savings?|APY|APR|interest rate|cashback|customers|satisfaction)\b/i,
];

const MAX_ITEMS = 200;

function plain(line: string): string {
  return line
    .replace(/!\[[^\]]*\]\([^)]*\)/g, " ")
    .replace(/\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/https?:\/\/\S+/g, " ")
    .replace(/[*_`>]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

const amount = (value: string) => String(Number(value.replace(/,/g, "")));
/** Money keeps its cents ("3.50", not "3.5"); "5.00" and "5" are the same figure. */
const money = (value: string) => amount(value).replace(/^(\d+\.\d)$/, "$10");

/** The figures stated in one line, normalised so spacing and thousands separators don't matter. */
export function figuresIn(line: string): string[] {
  const found: string[] = [];
  const unit = (value: string) => value.replace(/^Rs\.?$/i, "₹");
  let rest = line.replace(MONEY_BEFORE, (_all, symbol: string, value: string) => { found.push(`${unit(symbol)}${money(value)}`); return " "; });
  rest = rest.replace(MONEY_AFTER, (_all, value: string, code: string) => { found.push(`${code}${money(value)}`); return " "; });
  for (const match of rest.matchAll(PERCENT)) found.push(`${amount(match[1]!)}%`);
  return found;
}

export function readFees(text: string): FeeReading {
  const tokens = new Set<string>();
  const lines: string[] = [];
  let feeSection = false;
  let feeTable = false;
  for (const raw of text.split(/\r?\n/)) {
    const heading = /^\s*#{1,6}\s/.test(raw);
    const row = raw.trim().startsWith("|");
    const cleaned = plain(raw.replace(/^\s*#{1,6}\s/, ""));
    if (!row) feeTable = false;
    if (heading) { feeSection = FEE_WORD.test(cleaned); }
    if (!cleaned || /^[|\s:-]+$/.test(cleaned)) continue;
    if (row && FEE_WORD.test(cleaned)) feeTable = true;
    // A long paragraph is judged sentence by sentence, so one fee word doesn't pull in every number in it.
    for (const piece of cleaned.length > 220 && !row ? cleaned.split(/(?<=[.!?])\s+/) : [cleaned]) {
      if (piece.length > 320 || IGNORE.some((pattern) => pattern.test(piece))) continue;
      const relevant = FEE_WORD.test(piece) || (row && (feeTable || feeSection)) || (feeSection && piece.length <= 120);
      if (!relevant) continue;
      const figures = figuresIn(piece);
      if (!figures.length) continue;
      for (const figure of figures) if (tokens.size < MAX_ITEMS) tokens.add(figure);
      if (lines.length < MAX_ITEMS && !lines.includes(piece)) lines.push(piece);
    }
  }
  return { tokens: [...tokens].sort(), lines };
}

export interface FeeDifference {
  added: string[];
  removed: string[];
  /** Lines of the new reading that carry a new figure, and of the old one that carry a vanished figure. */
  newLines: string[];
  oldLines: string[];
}

/** Null when both readings state the same figures, however differently the page words or orders them. */
export function compareFees(before: FeeReading, after: FeeReading): FeeDifference | null {
  const added = after.tokens.filter((token) => !before.tokens.includes(token));
  const removed = before.tokens.filter((token) => !after.tokens.includes(token));
  if (!added.length && !removed.length) return null;
  const carrying = (lines: string[], wanted: string[]) => lines.filter((line) => figuresIn(line).some((figure) => wanted.includes(figure))).slice(0, 6);
  return { added, removed, newLines: carrying(after.lines, added), oldLines: carrying(before.lines, removed) };
}
