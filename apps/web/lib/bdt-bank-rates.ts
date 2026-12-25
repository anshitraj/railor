import { bankCardLoader, bankTables } from "./bank-card";
import { bankExchangeRates, type TTPoint } from "./bank-tt";

const eastern = { label: "Eastern Bank", url: "https://ebl.com.bd/forexrate" };
const asia = { label: "Bank Asia", url: "https://www.bankasia-bd.com/other/exchange_rates/" };
const months = "January February March April May June July August September October November December".split(" ");
const dhakaDay = (now: number) => new Date(now + 6 * 3_600_000).toISOString().slice(0, 10);
const currencies = ["USD", "GBP", "EUR"];
type Sheet = Record<string, TTPoint>;

function publication(match: RegExpMatchArray | null, now: number, short = false) {
  if (!match || !Number.isFinite(now)) return null;
  const month = months.findIndex(name => (short ? name.slice(0, 3) : name) === match[2]);
  if (month < 0) return null;
  const at = Date.UTC(Number(match[3]), month, Number(match[1]));
  const age = Date.parse(dhakaDay(now)) - at;
  if (!(age >= 0 && age <= 3 * 86_400_000) || new Date(at).getUTCMonth() !== month) return null;
  return new Date(at).toISOString().slice(0, 10);
}

function rate(value: string | undefined) {
  if (!value || !/^\d{1,4}(?:\.\d{1,8})?$/.test(value)) return null;
  return Number(value) || null;
}

/** Only the T.T. Clean buying column prices inbound bank transfers. B.C.
 * selling and the separate card conversion line cannot price an outgoing wire. */
export function parseEasternBank(html: string, now: number): Sheet {
  const matches = bankTables(html).filter(table => table.header === "Currency|T.T Clean Buying|B.C Selling");
  if (matches.length !== 1) return {};
  const { rows } = matches[0]!;
  const dates = rows.filter(row => row.length === 1 && row[0]?.startsWith("As on "));
  if (dates.length !== 1) return {};
  const date = publication(dates[0]![0]!.match(/^As on (\d{1,2}) ([A-Za-z]+), (\d{4})$/), now);
  if (!date) return {};
  const result: Sheet = {};
  for (const cells of rows) {
    const [code, clean] = cells;
    if (!code || !currencies.includes(code)) continue;
    const buy = rate(clean);
    if (result[code] || cells.length !== 3 || !buy) return {};
    result[code] = { date, rate: buy, time: null, source: eastern };
  }
  return result;
}

/** Bank Asia prints the commercial selling rate first and a separate cash table above it. */
export function parseBankAsia(html: string, now: number): Sheet {
  const matches = bankTables(html).filter(table => table.header === "SL.|Currency|TT/OD Selling|TT Clean" &&
    table.heading.endsWith("Commercial Rate"));
  if (matches.length !== 1) return {};
  const { heading, rows } = matches[0]!;
  const stamps = [...heading.matchAll(/Effective from:\s*(\d{1,2})-([A-Za-z]{3})-(\d{4})\b/g)];
  if (stamps.length !== 1) return {};
  const date = publication(stamps[0]!, now, true);
  if (!date) return {};
  const result: Sheet = {};
  for (const cells of rows) {
    const [, code, outward, inward] = cells;
    if (!code || !currencies.includes(code)) continue;
    const buy = rate(inward), sell = rate(outward);
    if (result[code] || cells.length !== 4 || !buy || !sell || buy > sell || sell / buy >= 1.3) return {};
    result[code] = { date, rate: buy, sellingRate: sell, time: null, source: asia };
  }
  return result;
}

const providers = [
  { slug: "bank-asia", name: "Bank Asia PLC", load: bankCardLoader<Sheet>(asia.url, parseBankAsia, {}) },
  { slug: "eastern-bank", name: "Eastern Bank PLC", load: bankCardLoader<Sheet>(eastern.url, parseEasternBank, {}) },
];

export async function bdtBankRates(currency: string, side: "buy" | "sell") {
  if (!currencies.includes(currency)) return [];
  const rows = await Promise.all(providers.filter(bank => side === "buy" || bank.slug === "bank-asia")
    .map(async ({ slug, name, load }) => ({ slug, name, latest: (await load())[currency] })));
  return bankExchangeRates(rows.flatMap(bank => bank.latest ? [{ ...bank, latest: bank.latest }] : []), dhakaDay(Date.now()), side);
}
