import { bankCardLoader, bankTables } from "./bank-card";
import { bankExchangeRates, type TTPoint } from "./bank-tt";

const bpi = { label: "BPI", url: "https://www.bpi.com.ph/personal/bank/forex/rates" };
const maybank = { label: "Maybank Philippines", url: "https://www.maybank.com.ph/en/personal/investment/Forex.page" };
const bpiCurrencies = ["USD", "EUR", "JPY", "HKD", "AUD", "SGD", "CAD", "GBP", "CHF"];
const maybankCurrencies = ["USD", "JPY", "GBP", "HKD", "SGD", "AUD", "EUR", "CNY", "MYR"];
type Sheet = Record<string, TTPoint>;
const months = "January February March April May June July August September October November December".split(" ");
const manila = 8 * 3_600_000;
const day = 86_400_000;
const dateInManila = (time: number) => new Date(time + manila).toISOString().slice(0, 10);
const two = (n: number) => String(n).padStart(2, "0");

function stamp(year: number, month: number, date: number, now: number, hour = 0, minute = 0) {
  const published = Date.UTC(year, month - 1, date, hour, minute) - manila;
  const iso = [year, two(month), two(date)].join("-");
  if (published > now || dateInManila(published) !== iso || Date.parse(dateInManila(now)) - Date.parse(iso) > 3 * day) return null;
  return iso;
}

function pair(buy?: string, sell?: string) {
  if (!/^\d+(?:\.\d+)?$/.test(buy ?? "") || !/^\d+(?:\.\d+)?$/.test(sell ?? "")) return null;
  const rate = Number(buy), sellingRate = Number(sell);
  return rate > 0 && rate <= sellingRate && sellingRate <= 1000 && sellingRate / rate < 1.3
    ? { rate, sellingRate } : null;
}

export function parseBpiSheet(html: string, now: number): Sheet {
  if (!Number.isFinite(now)) return {};
  for (const { heading, header, rows } of bankTables(html)) {
    const match = heading.match(/As of (\d{1,2}):(\d{2}) (AM|PM), ([A-Za-z]+) (\d{1,2}), (\d{4})$/);
    if (!match || header !== "Currency|Bank's Buying Rate (in PHP)|Bank's Selling Rate (in PHP)") continue;
    const [, rawHour, minute, suffix, month, d, year] = match;
    const hour = Number(rawHour);
    if (!hour || hour > 12 || Number(minute) > 59) return {};
    const date = stamp(Number(year), months.indexOf(month!) + 1, Number(d), now,
      hour % 12 + (suffix === "PM" ? 12 : 0), Number(minute));
    if (!date) return {};
    const result: Sheet = {};
    for (const cells of rows) {
      const [label, buy, sell] = cells;
      const code = label?.match(/^\(([A-Z]{3})\) /)?.[1];
      const rates = pair(buy, sell);
      if (!code || !bpiCurrencies.includes(code) || label!.includes("*") || cells.length !== 3 || !rates) continue;
      if (result[code]) return {};
      result[code] = { date, time: two(hour) + ":" + minute + " " + suffix, ...rates, source: bpi };
    }
    return result;
  }
  return {};
}

export function parseMaybankSheet(html: string, now: number): Sheet {
  if (!Number.isFinite(now)) return {};
  let date: string | null = null;
  const result: Sheet = {};
  for (const { heading, header, rows } of bankTables(html)) {
    const match = heading.match(/Forex Rates as of (\d{1,2})\/(\d{1,2})\/(\d{4}) Indicative rates only USD Exchange Rate$/i);
    if (match) {
      date = stamp(Number(match[3]), Number(match[1]), Number(match[2]), now);
      if (!date || header !== "Currency|Buying|Selling" || rows.length !== 1 || rows[0]?.length !== 3 ||
          rows[0][0] !== "USD" || result.USD) return {};
      const rates = pair(rows[0][1], rows[0][2]);
      if (rates) result.USD = { date, time: null, ...rates, source: maybank };
      continue;
    }
    if (!date) continue;
    // The adjacent columns are USD cross-rates. Starred currencies are excluded.
    if (!heading.endsWith("Third Currencies Exchange Rate") ||
        header !== "Currency|Buying (PHP)|Buying (USD)|Selling (PHP)|Selling (USD)") break;
    for (const cells of rows) {
      const [label, buy, , sell] = cells;
      const code = label?.match(/^([A-Z]{3})(?:\/RMB)? \(/)?.[1];
      const rates = pair(buy, sell);
      if (!code || code === "USD" || !maybankCurrencies.includes(code) || label!.includes("*") || cells.length !== 5 || !rates) continue;
      if (result[code]) return {};
      result[code] = { date, time: null, ...rates, source: maybank };
    }
    break;
  }
  return result;
}

const providers = [
  { slug: "bpi", name: bpi.label, currencies: bpiCurrencies, load: bankCardLoader<Sheet>(bpi.url, parseBpiSheet, {}) },
  { slug: "maybank-ph", name: maybank.label, currencies: maybankCurrencies, load: bankCardLoader<Sheet>(maybank.url, parseMaybankSheet, {}) },
];

export async function phpBankRates(currency: string, side: "buy" | "sell") {
  const banks = await Promise.all(providers.filter(bank => bank.currencies.includes(currency))
    .map(async ({ slug, name, load }) => ({ slug, name, latest: (await load())[currency] })));
  return bankExchangeRates(banks.flatMap(bank => bank.latest ? [{ ...bank, latest: bank.latest }] : []),
    dateInManila(Date.now()), side);
}
