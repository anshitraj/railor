import { bankCardLoader, bankRows, bankText } from "./bank-card";
import { ttCurrencies, type TTCurrency, type TTPoint } from "./bank-tt";

export const iobSource = { label: "Indian Overseas Bank", url: "https://www.iob.bank.in/en/forex" };
type Sheet = Partial<Record<TTCurrency, TTPoint>>;
const decimal = /^\d+(?:\.\d+)?$/;

/** Read only the treasury's dated card table. Values are INR per foreign
 * unit. The two bill columns are a different product. LKR is information only. */
export function parseIobSheet(html: string, now: number): Sheet {
  if (!Number.isFinite(now) || html.length > 1_500_000) return {};
  const content = html.replace(/<(script|style)\b[^>]*>[\s\S]*?<\/\1>/gi, " ");
  for (const table of content.matchAll(/<table\b[^>]*>([\s\S]*?)<\/table>/gi)) {
    const heading = bankText(content.slice(Math.max(0, table.index - 2000), table.index));
    const stamp = heading.match(/INDIAN OVERSEAS BANK,\s*TREASURY,\s*CENTRAL OFFICE CARD RATES\s*-\s*(\d{2})\.(\d{2})\.(\d{4}) updated at (\d{1,2})[.:](\d{2})\s*(AM|PM)$/i);
    if (!stamp) continue;
    const [, day, month, year, rawHour, minute, suffix] = stamp;
    const hour = Number(rawHour);
    if (!hour || hour > 12 || Number(minute) >= 60) return {};
    const date = [year, month, day].join("-");
    const meridiem = suffix!.toUpperCase();
    const localHour = hour % 12 + (meridiem === "PM" ? 12 : 0);
    const published = Date.parse(date + "T" + String(localHour).padStart(2, "0") + ":" + minute + ":00+05:30");
    if (!Number.isFinite(published) || new Date(published + 19_800_000).toISOString().slice(0,10) !== date ||
        published > now || now - published > 72 * 3_600_000) return {};
    const rows = bankRows(table[1]!);
    if (rows.shift()?.join("|").toUpperCase() !== "UNIT|CURRENCY|TT BUY|TT SELL|BILL BUY|BILL SELL") return {};
    const result: Sheet = {};
    for (const cells of rows) {
      const [unit, code, buy, sell] = cells;
      const currency = ttCurrencies.find(value => value === code);
      if (!currency) continue;
      if (result[currency]) return {};
      if (cells.length !== 6 || unit !== (currency === "JPY" ? "100" : "1") ||
          !decimal.test(buy ?? "") || !decimal.test(sell ?? "")) continue;
      const rate = Number(buy) / Number(unit), sellingRate = Number(sell) / Number(unit);
      if (!(rate > 0 && rate <= sellingRate && sellingRate <= 1000 && sellingRate / rate < 1.3)) continue;
      result[currency] = { date, rate, sellingRate, time: String(hour).padStart(2, "0") + ":" + minute + " " + meridiem,
        source: iobSource };
    }
    return result;
  }
  return {};
}

export const loadIobSheet = bankCardLoader<Sheet>(iobSource.url, parseIobSheet, {});
