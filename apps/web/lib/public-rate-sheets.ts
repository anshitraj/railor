/** Parse only the bank's dated telegraphic transfer columns. Never infer a
 * transfer quote from cash rates, examples, forward contracts or an FX feed. */
export const nbpDirectory = "https://www.nbp.com.pk/RateSheet/index.aspx";
export const sheetBanks = [
  { slug: "national-bank-of-pakistan", name: "National Bank of Pakistan", base: "PKR", url: nbpDirectory,
    limit: "Up to USD 5,000 equivalent in total" },
  { slug: "metrobank", name: "Metrobank", base: "PHP", url: "https://www.metrobank.com.ph/foreign-exchange",
    limit: "Electronic transfers" },
  { slug: "hatton-national-bank", name: "Hatton National Bank", base: "LKR", url: "https://hnb.lk/exchange-rates",
    limit: "Up to USD 1,000 equivalent" },
  { slug: "seylan-bank", name: "Seylan Bank", base: "LKR", url: "https://www.seylan.lk/exchange-rates",
    limit: "Below USD 5,000 equivalent. Selling rates apply to USD 1,000 equivalent" },
  { slug: "commercial-bank-of-ceylon", name: "Commercial Bank of Ceylon", base: "LKR", url: "https://www.combank.lk/rates-tariff",
    limit: "Small transfers only" },
] as const;
export type SheetBank = (typeof sheetBanks)[number];
export type SheetBase = SheetBank["base"];
type Pair = { buy: number; sell: number };
export type BankSheet = { kind: "bank-sheet"; slug: SheetBank["slug"]; date: string;
  time: string | null; rates: Record<string, Pair> };
const months = "January February March April May June July August September October November December".split(" ");
const day = 86_400_000;
const offset = { PKR: 300, LKR: 330, PHP: 480 };
const pad = (n: number) => String(n).padStart(2, "0");
const iso = (n: number) => new Date(n).toISOString().slice(0, 10);
function dateOf(d: string, m: string, y: string) {
  const month = months.findIndex(name => name === m || name.slice(0, 3) === m) + 1;
  return [y, pad(month), pad(Number(d))].join("-");
}

export function currentBankDay(date: string, base: SheetBase, now: number, time: string | null = null) {
  const d = Date.parse(date);
  if (!Number.isFinite(now) || !/^\d{4}-\d{2}-\d{2}$/.test(date) || !Number.isFinite(d) || iso(d) !== date) return false;
  const local = now + offset[base] * 60_000;
  let minutes = 0;
  if (time !== null) {
    const match = time.match(/^(0?[1-9]|1[0-2]):([0-5]\d) (AM|PM)$/);
    if (!match) return false;
    minutes = (Number(match[1]) % 12 + (match[3] === "PM" ? 12 : 0)) * 60 + Number(match[2]);
  }
  return local >= d + minutes * 60_000 && local < d + 4 * day;
}

function nbpPdf(date: string) {
  return "https://www.nbp.com.pk/RateSheetFiles/NBP-RateSheet-" + date.split("-").reverse().join("-") + ".pdf";
}

/** The index supplies a date, never an arbitrary link for the second read. */
export function publishedNbpSheet(text: string, now: number) {
  const first = text.match(/^\|\s*NBP Rate Sheet (\d{1,2}) ([A-Za-z]{3}) (\d{4})\s*\|\s*View Now\s*\|[ \t]*$/m);
  if (!first) return null;
  const date = dateOf(first[1]!, first[2]!, first[3]!);
  return currentBankDay(date, "PKR", now) ? nbpPdf(date) : null;
}

const currencyNames: Record<string, string> = {
  "US DOLLARS": "USD", EURO: "EUR", "STERLING POUNDS": "GBP", "JAPANESE YEN": "JPY",
  "SINGAPORE DOLLARS": "SGD", "AUSTRALIAN DOLLARS": "AUD", "SWISS FRANCS": "CHF",
  "UAE DIRHAMS": "AED", "INDIAN RUPEES": "INR", "CANADIAN DOLLAR": "CAD", "NEW ZEALAND DOLLARS": "NZD",
};

const cells = (line: string) => line.trim().slice(1, -1).split("|").map(c => c.trim());
const decimal = (s: string | undefined) => s && /^\d{1,5}(?:\.\d{1,9})?$/.test(s) ? Number(s) : NaN;
function validPair(buy: number, sell: number) {
  return Number.isFinite(buy) && Number.isFinite(sell) && buy > 0 && buy <= sell && sell / buy < 1.3 && sell < 10000;
}
const captureOnce = (text: string, pattern: RegExp) => {
  const matches = [...text.matchAll(pattern)];
  return matches.length === 1 ? matches[0] : undefined;
};

export function parseBankSheet(bank: SheetBank, url: string, text: string, now: number): BankSheet | null {
  if (!text || text.length > 40_000 || (bank.base !== "PKR" && url !== bank.url)) return null;
  const lines = text.split(/\r?\n/).map(s => s.trim());
  let date: string, time: string | null = null, header: string, length: number, buyAt: number, sellAt: number;
  switch (bank.slug) {
    case "national-bank-of-pakistan": {
      const stamp = captureOnce(text, /^(?:Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday), (\d{1,2}) ([A-Za-z]+) (\d{4})[ \t]*$/gm);
      if (!stamp || !/FX RATES SHEET/i.test(text) || !/not valid for transactions above USD 5,000 or equivalent amount/i.test(text)) return null;
      date = dateOf(stamp[1]!, stamp[2]!, stamp[3]!);
      if (url !== nbpPdf(date)) return null;
      // The PDF may also contain an abbreviated table alongside the forward rates.
      header = "Currency|Symbol|TT Selling|TT Buying|Currency";
      length = 5; buyAt = 3; sellAt = 2;
      break;
    }
    case "metrobank": {
      const stamp = captureOnce(text, /Indicative Foreign Exchange \(Forex\) Rates as of ([A-Za-z]+) (\d{1,2}), (\d{4}) (\d{1,2}:\d{2}) (AM|PM)/g);
      if (!stamp) return null;
      date = dateOf(stamp[2]!, stamp[1]!, stamp[3]!);
      time = stamp[4] + " " + stamp[5];
      header = "Currency|BUYING - Notes|BUYING - Draft|BUYING - TT/EB|SELLING - DD/TT/IB";
      length = 5; buyAt = 3; sellAt = 4;
      break;
    }
    case "hatton-national-bank": {
      const stamp = captureOnce(text, /^Last updated\s*:\s*(\d{4}-\d{2}-\d{2})[ \t]*$/gm);
      if (!stamp || !/up to USD 1,?000 or its equivalent/i.test(text)) return null;
      date = stamp[1]!;
      header = "Currency|Currency Code|Telegraphic Transfer Buying Rate (LKR)|Telegraphic Transfer Selling Rate (LKR)";
      length = 4; buyAt = 2; sellAt = 3;
      break;
    }
    case "seylan-bank": {
      const stamp = captureOnce(text, /Sri Lanka Rupees per 1 unit of Foreign currency as at:\s*(\d{1,2}) ([A-Za-z]{3}) (\d{4})\s*-\s*(\d{1,2}:\d{2})\s*(AM|PM)/g);
      if (!stamp || !/transactions below USD 5,000\/-/i.test(text) || !/selling rates applicable for USD 1,000\/-/i.test(text)) return null;
      date = dateOf(stamp[1]!, stamp[2]!, stamp[3]!);
      time = stamp[4] + " " + stamp[5];
      header = "Type of Currency|Short Code|Buying|Selling|Buying|Selling|Buying|Selling|Selling";
      length = 9; buyAt = 6; sellAt = 7;
      break;
    }
    case "commercial-bank-of-ceylon": {
      const stamp = captureOnce(text, /Rate: Rupees per unit of foreign currency as at (\d{4}-\d{2}-\d{2})\s*\|/g);
      if (!stamp || !/small value transactions/i.test(text)) return null;
      date = stamp[1]!;
      header = "|Buying Rate|Selling Rate|Buying Rate|Selling Rate|Buying Rate|Selling Rate";
      length = 7; buyAt = 5; sellAt = 6;
      break;
    }
  }
  if (!currentBankDay(date, bank.base, now, time)) return null;
  const indexes = lines.flatMap((line, i) => line.startsWith("|") && cells(line).join("|") === header ? [i] : []);
  if (indexes.length !== 1) return null;
  const start = indexes[0]!;
  if (bank.slug === "seylan-bank" && cells(lines[start - 2] ?? "")[buyAt] !== "Telegraphic Transfers") return null;
  if (bank.slug === "commercial-bank-of-ceylon" && cells(lines[start - 1] ?? "")[buyAt] !== "Telegraphic Transfers") return null;
  const rates: Record<string, Pair> = {};
  const seen = new Set<string>();
  for (const line of lines.slice(start + 1)) {
    if (!line.startsWith("|") || !line.endsWith("|")) break;
    if (/^[|\s:-]+$/.test(line)) continue;
    const row = cells(line);
    if (row.length !== length) return null;
    const label = row[0]!;
    if (!label || label.includes("*")) continue;
    const code = bank.slug === "commercial-bank-of-ceylon" ? currencyNames[label]
      : bank.slug === "metrobank" ? label.match(/\(([A-Z]{3})\)$/)?.[1] ?? (label === "Euro (EU)" ? "EUR" : null)
      : row[1];
    if (!code || !/^[A-Z]{3}$/.test(code) || code === bank.base) continue;
    if (seen.has(code)) return null;
    seen.add(code);
    const buy = decimal(row[buyAt]), sell = decimal(row[sellAt]);
    if (validPair(buy, sell)) rates[code] = { buy, sell };
  }
  // A single isolated figure does not establish that the table still matches.
  if (!rates.USD || !rates.GBP || !rates.EUR) return null;
  return { kind: "bank-sheet", slug: bank.slug, date, time, rates };
}

export function verifiedBankRate(bank: SheetBank, url: string, raw: unknown, currency: string,
  side: "buy" | "sell", now: number) {
  const sheet = raw as BankSheet | null;
  if (sheet?.kind !== "bank-sheet" || sheet.slug !== bank.slug || typeof sheet.date !== "string" ||
      !(sheet.time === null || typeof sheet.time === "string") ||
      !currentBankDay(sheet.date, bank.base, now, sheet.time) ||
      url !== (bank.base === "PKR" ? nbpPdf(sheet.date) : bank.url)) return null;
  const pair = sheet.rates?.[currency];
  if (!pair || !validPair(pair.buy, pair.sell)) return null;
  return { slug: bank.slug, name: bank.name, rate: pair[side], date: sheet.date, time: sheet.time,
    source: { label: bank.name, url }, limit: bank.limit };
}
