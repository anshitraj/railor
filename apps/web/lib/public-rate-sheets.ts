import { transendHome, transendUnits } from "./transend";
import { ruyaBusiness } from "./ruya-fees";

/** Read only dated, explicitly labelled bank columns. Never infer a
 * transfer quote from cash rates, examples, forward contracts or an FX feed. */
export const nbpDirectory = "https://www.nbp.com.pk/RateSheet/index.aspx";
export const sheetBanks = [
  { slug: "national-bank-of-pakistan", name: "National Bank of Pakistan", base: "PKR", url: nbpDirectory,
    limit: "Up to USD 5,000 equivalent in total" },
  { slug: "bankcom", name: "Bank of Commerce", base: "PHP", url: "https://www.bankcom.com.ph/rates-and-fees/",
    limit: "Check availability with the branch" },
  { slug: "hatton-national-bank", name: "Hatton National Bank", base: "LKR", url: "https://hnb.lk/exchange-rates",
    limit: "Up to USD 1,000 equivalent" },
  { slug: "nations-trust-bank", name: "Nations Trust Bank", base: "LKR", url: "https://nationstrust.com/exchange-rates",
    limit: "Contact the bank above USD 5,000" },
  { slug: "commercial-bank-of-ceylon", name: "Commercial Bank of Ceylon", base: "LKR", url: "https://www.combank.lk/rates-tariff",
    limit: "Small transfers only" },
  { slug: "ndb-bank", name: "NDB Bank", base: "LKR", url: "https://www.ndbbank.com/rates/exchange-rates",
    limit: "Telegraphic transfers" },
  { slug: "bank-of-baroda", name: "Bank of Baroda", base: "INR", url: "https://bankofbaroda.bank.in/business-banking/treasury/forex-card-rates",
    limit: "Telegraphic transfers" },
  { slug: "ruya", name: "ruya Business", base: "AED", url: ruyaBusiness,
    limit: "Zand FX board, before transfer fees" },
  { slug: "bank-of-ghana", name: "Bank of Ghana", base: "GHS",
    url: "https://www.bog.gov.gh/treasury-and-the-markets/daily-interbank-fx-rates/",
    limit: "Daily interbank market" },
  { slug: "bcrd-transfer-usd", name: "Financial institutions", base: "DOP",
    url: "https://cdn.bancentral.gov.do/documents/estadisticas/mercado-cambiario/documents/SONDEO_TRANSFERENCIA_DOLAR.pdf",
    limit: "Opening transfer survey" },
  { slug: "bcrd-transfer-eur", name: "Financial institutions", base: "DOP",
    url: "https://cdn.bancentral.gov.do/documents/estadisticas/mercado-cambiario/documents/SONDEO_TRANSFERENCIA_EURO.pdf",
    limit: "Opening transfer survey" },
  { slug: "transend", name: "Transend", base: "SGD", url: transendHome,
    limit: "Fees available in the app or at a branch" },
] as const;
// Keep the parser and evidence identifiers available for historical reads.
// New commercial reads of the forex card require permission from the bank.
export function scheduledSheetBanks() {
  return sheetBanks.filter(bank => bank.slug !== "bank-of-baroda" || process.env.RAILOR_BARODA_PUBLIC_RATE_ACCESS === "true");
}

export type SheetBank = (typeof sheetBanks)[number];
export type SheetBase = SheetBank["base"];

// The reservation ledger and the upstream reader both cap a group at ten.
// Keep the original group stable, including the optional Baroda sheet, and
// keep the :banks:HH suffix so historical filters still exclude FX from fees.
export const sheetGroups = ["bank", "market"] as const;
export type SheetGroup = (typeof sheetGroups)[number];
export function sheetGroup(bank: SheetBank): SheetGroup {
  return bank.base === "GHS" || bank.base === "DOP" || bank.slug === "transend" ? "market" : "bank";
}
export function sheetSlot(iso: string, group: SheetGroup) {
  return iso.slice(0, 10) + (group === "market" ? ":market" : "") + ":banks:" + iso.slice(11, 13);
}
type Pair = { buy: number; sell: number };
export type BankSheet = { kind: "bank-sheet"; slug: SheetBank["slug"]; date: string;
  time: string | null; rates: Record<string, Pair>; agencies?: Record<string, Pair> };
const months = "January February March April May June July August September October November December".split(" ");
const day = 86_400_000;
const offset = { PKR: 300, LKR: 330, PHP: 480, INR: 330, AED: 240, GHS: 0, DOP: -240, SGD: 480 };
const pad = (n: number) => String(n).padStart(2, "0");
const iso = (n: number) => new Date(n).toISOString().slice(0, 10);
function dateOf(d: string, m: string, y: string) {
  const month = months.findIndex(name => name === m || name.slice(0, 3) === m || name.toUpperCase() === m) + 1;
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

const ghanaUnits = new Set("USD GBP CHF AUD CAD DKK JPY NZD NOK SEK ZAR EUR CNY".split(" "));
const foreignPerCedi = new Set(["XOF", "GMD", "NGN"]);

function interbankGhana(lines: string[], now: number): BankSheet | null {
  const headers = lines.flatMap((s, i) => s.startsWith("|") && s.endsWith("|") &&
    cells(s).join("|") === "Date|Currency|Currency Pair|Buying|Selling|Mid Rate" ? [i] : []);
  if (headers.length !== 1) return null;
  const rates: Record<string, Pair> = {};
  let date = "";
  for (const line of lines.slice(headers[0]! + 1)) {
    if (!line.startsWith("|") || !line.endsWith("|")) break;
    if (/^[|\s:-]+$/.test(line)) continue;
    const row = cells(line);
    const stamp = row[0]?.match(/^(\d{1,2}) ([A-Z][a-z]{2}) (\d{4})$/);
    const inverse = row[2]?.match(/^GHS([A-Z]{3})$/)?.[1];
    const code = inverse ?? row[2]?.match(/^([A-Z]{3})GHS$/)?.[1];
    if (row.length !== 6 || !stamp || !code || !row[1]) return null;
    const issued = dateOf(stamp[1]!, stamp[2]!, stamp[3]!);
    if ((date && issued !== date) || !currentBankDay(issued, "GHS", now)) return null;
    date = issued;
    if (!ghanaUnits.has(code) && !foreignPerCedi.has(code)) continue;
    if (Boolean(inverse) !== foreignPerCedi.has(code)) return null;
    const bid = decimal(row[3]), ask = decimal(row[4]), mid = decimal(row[5]);
    if (rates[code] || !validPair(bid, ask) || !(bid <= mid && mid <= ask)) return null;
    // A bank buying the foreign unit is selling cedis. Inversion swaps sides.
    const buy = inverse ? 1 / ask : bid, sell = inverse ? 1 / bid : ask;
    if (!validPair(buy, sell)) return null;
    rates[code] = { buy, sell };
  }
  if (!rates.USD || !rates.EUR || !rates.GBP) return null;
  return { kind: "bank-sheet", slug: "bank-of-ghana", date, time: null, rates };
}

const spanishMonths = "enero febrero marzo abril mayo junio julio agosto septiembre octubre noviembre diciembre".split(" ");
const transferCurrencies = { "bcrd-transfer-usd": "USD", "bcrd-transfer-eur": "EUR" } as const;

// Only the first dated observation in each transfer table is today's rate.
// The charts, previous dates and adjacent percentage changes are not prices.
function dominicanSurvey(slug: keyof typeof transferCurrencies, text: string, now: number): BankSheet | null {
  const currency = transferCurrencies[slug];
  const title = captureOnce(text, /^### Cotizaciones del mercado cambiario el (\d{1,2}) de ([a-z]+) del (20\d{2})\s+Tasas de Compra y Venta por Transferencias del (Dólar|Euro)[ \t]*$/gm);
  if (!title || title[4] !== (currency === "USD" ? "Dólar" : "Euro")) return null;
  const month = pad(spanishMonths.indexOf(title[2]!) + 1);
  const dom = pad(Number(title[1]));
  const date = [title[3], month, dom].join("-");
  if (!currentBankDay(date, "DOP", now)) return null;
  const financial = text.split(/^## Entidades Financieras[ \t]*$/m);
  if (financial.length !== 2 || !financial[0]!.includes(title[0])) return null;
  const parts = financial[1]!.split(/^\|\s*Agentes de Remesas y Cambio Fecha\s*\|\s*Compra Tasa\s*\|\s*Apreciación \/ Depreciación %\s*\|\s*Venta Tasa \d Depreciación %\s*\|\s*Apreciación \/ \d\s*\|[ \t]*$/m);
  if (parts.length !== 2 || !/^Compra Venta Tasa Apreciación \/ Depreciación % \d Tasa Apreciación \/ Depreciación % \d[ \t]*$/m.test(parts[0]!.split("|", 1)[0]!)) return null;
  const stamp = [dom, month, title[3]!.slice(-2)].join("/");
  function firstRow(section: string) {
    const rows = section.split(/\r?\n/).map(s => s.trim()).filter(s => s.startsWith("|"));
    if (!rows[0]?.endsWith("|") || rows.filter(s => cells(s)[0] === stamp).length !== 1) return null;
    const row = cells(rows[0]);
    if (row.length !== 5 || row[0] !== stamp || row[2] !== "-" || row[4] !== "-") return null;
    const buy = decimal(row[1]), sell = decimal(row[3]);
    return validPair(buy, sell) ? { buy, sell } : null;
  }
  const bank = firstRow(parts[0]!), agency = firstRow(parts[1]!);
  if (!bank || !agency) return null;
  return { kind: "bank-sheet", slug, date, time: null, rates: { [currency]: bank }, agencies: { [currency]: agency } };
}

type RemittanceSheet = { kind: "remittance-sheet"; slug: "transend"; date: string;
  time: string; perSgd: Record<string, number> };

export function expectedSheetKind(bank: SheetBank) {
  return bank.slug === "transend" ? "remittance-sheet" : "bank-sheet";
}

// The fourth column is cash exchange. Read only the fifth (remittance)
// column and verify the separate reverse display with its own currency lot.
// This is a one-way price. Never infer a bid, a fee or a deposit from it.
function parseTransend(text: string, now: number): RemittanceSheet | null {
  const stamp = captureOnce(text, /^Last Updated: ([01]?\d|2[0-3]):([0-5]\d), (\d{1,2})\/(\d{1,2})\/(\d{4})[ \t]*$/gm);
  if (!stamp) return null;
  const date = [stamp[5], pad(Number(stamp[4])), pad(Number(stamp[3]))].join("-");
  const hour = Number(stamp[1]);
  const time = (hour % 12 || 12) + ":" + stamp[2] + (hour >= 12 ? " PM" : " AM");
  if (!currentBankDay(date, "SGD", now, time)) return null;
  const lines = text.split(/\r?\n/).map(line => line.trim());
  const headers = lines.flatMap((line, i) => line.startsWith("|") && line.endsWith("|") &&
    cells(line).join("|") === "Country|Currency|Foreign Currency to SGD|SGD to Foreign Currency|Money Transfer" ? [i] : []);
  if (headers.length !== 1 || lines.indexOf(stamp[0].trim()) >= headers[0]!) return null;
  const perSgd: Record<string, number> = {};
  const seen = new Set<string>();
  for (const line of lines.slice(headers[0]! + 1)) {
    if (!line.startsWith("|") || !line.endsWith("|")) break;
    if (/^[|\s:-]+$/.test(line)) continue;
    const row = cells(line), code = row[1];
    if (row.length !== 5 || !code || !/^[A-Z]{3}$/.test(code) || seen.has(code)) return null;
    seen.add(code);
    const lot = transendUnits.get(code);
    if (!lot || row[4] === "-") continue;
    const match = row[4]?.match(/^1 SGD » (\d{1,5}|\d{1,2},\d{3}|\d{1,4}\.\d{1,5}) ([A-Z]{3}) (\d{1,4}(?:\.\d{1,5})?) SGD » (\d{1,5}|\d{1,2},\d{3}) ([A-Z]{3})$/);
    if (!match || match[2] !== code || match[5] !== code || Number(match[4]!.replace(",", "")) !== lot) return null;
    const value = Number(match[1]!.replace(",", "")), reverse = Number(match[3]);
    if (!(value > 0 && reverse > 0) || Math.abs(lot / value - reverse) > 0.000051) return null;
    perSgd[code] = value;
  }
  return Object.keys(perSgd).length < 3 ? null : { kind: "remittance-sheet", slug: "transend", date, time, perSgd };
}

export function parsePublicSheet(bank: SheetBank, url: string, text: string, now: number) {
  if (bank.slug !== "transend") return parseBankSheet(bank, url, text, now);
  return url === bank.url && text && text.length <= 80_000 ? parseTransend(text, now) : null;
}

export function parseBankSheet(bank: SheetBank, url: string, text: string, now: number): BankSheet | null {
  if (!text || text.length > 80_000 || (bank.base !== "PKR" && url !== bank.url)) return null;
  let lines = text.split(/\r?\n/).map(s => s.trim());
  let date: string, time: string | null = null, header: string, length: number, buyAt: number, sellAt: number;
  switch (bank.slug) {
    case "transend": return null;
    case "bank-of-ghana": return interbankGhana(lines, now);
    case "bcrd-transfer-usd":
    case "bcrd-transfer-eur": return dominicanSurvey(bank.slug, text, now);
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
    case "ruya": {
      // The table reports units per dirham. Other sheets and the bank API
      // report local currency per foreign unit, so invert each side below.
      const stamp = captureOnce(text, /^Rates are indicative and subject to change\. Last updated: (\d{1,2}) ([A-Za-z]{3}) (\d{4}), ([01]?\d|2[0-3]):([0-5]\d)[ \t]*$/gm);
      if (!stamp || !/^Powered by Zand[ \t]*$/m.test(text) || !/^## Today's FX Rates[ \t]*$/m.test(text)) return null;
      date = dateOf(stamp[1]!, stamp[2]!, stamp[3]!);
      const hour = Number(stamp[4]);
      time = (hour % 12 || 12) + ":" + stamp[5] + (hour >= 12 ? " PM" : " AM");
      header = "Currency|Buy Rate (1 AED=)|Sell Rate (1 AED=)";
      length = 3; buyAt = 1; sellAt = 2;
      break;
    }
    case "bankcom": {
      // The page contains multiple full historical tables. Accept the first
      // dated section only, and reject a truncated or out-of-order archive.
      const section = text.split(/^## FOREX RATES[ \t]*$/m);
      if (section.length !== 2) return null;
      const blocks = section[1]!.trim().split(/^### /m);
      if (blocks[0] || !blocks[1]) return null;
      const stamp = blocks[1].match(/^([A-Z]+) (\d{1,2}), (\d{4}) (\d{1,2}:\d{2} (?:AM|PM))[ \t]*\r?\n/);
      if (!stamp || !/\*Rates are indicative only/i.test(blocks[1])) return null;
      date = dateOf(stamp[2]!, stamp[1]!, stamp[3]!);
      time = stamp[4]!;
      const latest = Date.parse(stamp[0].trim() + " GMT+0800");
      if (!Number.isFinite(latest) || blocks.slice(2).some(block =>
          Date.parse(block.split("\n", 1)[0]!.trim() + " GMT+0800") > latest)) return null;
      lines = blocks[1].split(/\r?\n/).map(line => line.trim());
      header = "FOREX|BUY|SELL";
      length = 3; buyAt = 1; sellAt = 2;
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
    case "nations-trust-bank": {
      const stamp = captureOnce(text, /^Rate: Rupees per unit of foreign currency as at (\d{1,2}) ([A-Za-z]+) (\d{4}) (\d{1,2}:\d{2} (?:AM|PM))[ \t]*$/gm);
      if (!stamp || !/Transactions above USD 5,000\/-/i.test(text)) return null;
      date = dateOf(stamp[1]!, stamp[2]!, stamp[3]!);
      time = stamp[4]!;
      header = "|Buying Rate|Selling Rate|Buying Rate|Selling Rate|Buying Rate|Selling Rate|";
      length = 8; buyAt = 5; sellAt = 6;
      break;
    }
    case "ndb-bank": {
      const stamp = captureOnce(text, /^\|\s*Last Updated On: (\d{4}-\d{2}-\d{2})\s*\|/gm);
      if (!stamp) return null;
      date = stamp[1]!;
      header = "Currency|Code|Currency Buying Rate|Currency Selling Rate|Demand Draft Buying Rate|Demand Draft Selling Rate|Telegraphic Transfer Buying Rate|Telegraphic Transfer Selling Rate";
      length = 8; buyAt = 6; sellAt = 7;
      break;
    }
    case "bank-of-baroda": {
      const stamp = captureOnce(text, /^Card Rates at (\d{1,2}:\d{2} (?:AM|PM)) (\d{2})\.(\d{2})\.(\d{4})[ \t]*$/gm);
      if (!stamp || !/one unit of foreign currency except for JPY which is quoted for 100 units/i.test(text)) return null;
      date = [stamp[4], stamp[3], stamp[2]].join("-");
      time = stamp[1]!;
      header = "Currency|TTSell|BillSell|TTBuy|BillBuy|TCBuy|TCSell|CNBuy|CNSell";
      length = 9; buyAt = 3; sellAt = 1;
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
  if (bank.slug === "nations-trust-bank" && cells(lines[start - 2] ?? "")[buyAt] !== "Telegraphic Transfers") return null;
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
    const code: string | undefined = bank.slug === "ruya" ? label.match(/^(USD|EUR|GBP|SAR|INR) [A-Za-z ]+$/)?.[1]
      : bank.slug === "commercial-bank-of-ceylon" ? currencyNames[label]
      : bank.slug === "bankcom" || bank.slug === "nations-trust-bank" || bank.slug === "bank-of-baroda" ? label
      : row[1];
    if (!code || !/^[A-Z]{3}$/.test(code) || code === bank.base) continue;
    if (seen.has(code)) return null;
    seen.add(code);
    const units = bank.slug === "bank-of-baroda" && code === "JPY" ? 100 : 1;
    const bid = decimal(row[buyAt]), ask = decimal(row[sellAt]);
    const buy = bank.slug === "ruya" ? 1 / bid : bid / units;
    const sell = bank.slug === "ruya" ? 1 / ask : ask / units;
    if (validPair(buy, sell)) rates[code] = { buy, sell };
  }
  // A single isolated figure does not establish that the table still matches.
  if (!rates.USD || !rates.GBP || !rates.EUR) return null;
  return { kind: "bank-sheet", slug: bank.slug, date, time, rates };
}

export function verifiedBankRate(bank: SheetBank, url: string, raw: unknown, currency: string,
  side: "buy" | "sell", now: number) {
  const sheet = raw as BankSheet | null;
  if (bank.slug === "transend" || sheet?.kind !== "bank-sheet" || sheet.slug !== bank.slug || typeof sheet.date !== "string" ||
      !(sheet.time === null || typeof sheet.time === "string") ||
      !currentBankDay(sheet.date, bank.base, now, sheet.time) ||
      url !== (bank.base === "PKR" ? nbpPdf(sheet.date) : bank.url)) return null;
  if (bank.base === "DOP" && currency !== transferCurrencies[bank.slug]) return null;
  if (bank.base === "GHS" && !ghanaUnits.has(currency) && !foreignPerCedi.has(currency)) return null;
  const pair = sheet.rates?.[currency];
  if (!pair || !validPair(pair.buy, pair.sell)) return null;
  return { slug: bank.slug, name: bank.name, rate: pair[side], date: sheet.date, time: sheet.time,
    source: { label: bank.name, url }, limit: bank.limit };
}

type PublishedRate = {
  slug: string; name: string; rate: number; date: string; time: string | null;
  source: { label: string; url: string }; limit: string;
};

/** Preserve both groups of a survey together, with their original date and source. */
export function publishedBankRates(bank: SheetBank, url: string, raw: unknown, currency: string,
  side: "buy" | "sell", now: number): PublishedRate[] {
  if (bank.slug === "transend") {
    const board = raw as RemittanceSheet | null;
    if (side !== "sell" || url !== bank.url || board?.kind !== "remittance-sheet" || board.slug !== bank.slug ||
        typeof board.date !== "string" || typeof board.time !== "string" || !transendUnits.has(currency) ||
        !currentBankDay(board.date, bank.base, now, board.time)) return [];
    const perSgd = board.perSgd?.[currency];
    if (!perSgd || !Number.isFinite(perSgd) || perSgd < 0.00001 || perSgd >= 100_000) return [];
    // The API uses base units per foreign unit. The panel displays the original
    // direction for outgoing remittances, just like the AED board.
    return [{ slug: bank.slug, name: bank.name, rate: 1 / perSgd, date: board.date, time: board.time,
      source: { label: bank.name, url }, limit: bank.limit }];
  }
  const row = verifiedBankRate(bank, url, raw, currency, side, now);
  if (!row) return [];
  if (bank.base !== "DOP") return [row];
  const pair = (raw as BankSheet).agencies?.[currency];
  if (!pair || !validPair(pair.buy, pair.sell)) return [];
  const source = { label: "Banco Central RD", url };
  return [{ ...row, source }, { ...row, source, slug: row.slug + "-agents", name: "Remittance & FX agents", rate: pair[side] }];
}
