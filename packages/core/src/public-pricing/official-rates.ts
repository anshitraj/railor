import { shared } from "./shared-cache.js";

const DAY = 86_400_000;
const italianApi = "https://tassidicambio.bancaditalia.it/terzevalute-wf-web/rest/v1.0/";
const dateOf = (ms: number) => new Date(ms).toISOString().slice(0, 10);
const validDay = (date: string) => /^\d{4}-\d\d-\d\d$/.test(date) &&
  Number.isFinite(Date.parse(date)) && dateOf(Date.parse(date)) === date;
const positive = (n: number) => n > 0 && Number.isFinite(n);
const decimal = (value: unknown) => typeof value === "string" && /^\d+(?:\.\d+)?$/.test(value) ? Number(value) : NaN;

type DailyTable = { date: string; values: Map<string, number> };
type Bank = keyof typeof banks;
const banks = {
  ecb: {
    name: "European Central Bank", url: "https://www.ecb.europa.eu/stats/policy_and_exchange_rates/euro_reference_exchange_rates/html/index.en.html",
    codes: "EUR USD JPY CZK DKK GBP HUF PLN RON SEK CHF ISK NOK TRY AUD BRL CAD CNY HKD IDR ILS INR KRW MXN MYR NZD PHP SGD THB ZAR",
  },
  nbp: {
    name: "Narodowy Bank Polski", url: "https://api.nbp.pl/en.html",
    codes: "PLN THB USD AUD HKD CAD NZD SGD EUR HUF CHF GBP UAH JPY CZK DKK ISK NOK SEK RON TRY ILS CLP PHP MXN ZAR BRL MYR IDR INR KRW CNY XDR",
  },
  canada: {
    name: "Bank of Canada", url: "https://www.bankofcanada.ca/rates/exchange/daily-exchange-rates-/",
    codes: "CAD AUD BRL CNY EUR HKD INR IDR JPY MYR MXN NZD NOK PEN SGD ZAR KRW SEK CHF TWD THB TRY GBP USD PLN",
  },
  nepal: {
    name: "Nepal Rastra Bank buy/sell midpoints", url: "https://www.nrb.org.np/forex/",
    codes: "NPR INR USD EUR GBP CHF AUD CAD SGD JPY CNY SAR QAR THB AED MYR KRW SEK DKK HKD KWD BHD OMR",
  },
  uzbekistan: {
    name: "Central Bank of Uzbekistan", url: "https://cbu.uz/en/arkhiv-kursov-valyut/veb-masteram/",
    codes: "UZS USD EUR RUB GBP JPY AZN BDT BHD BND BRL BYN CAD CHF CNY CUP CZK DKK DZD EGP AFN ARS GEL HKD HUF IDR ILS INR IQD IRR ISK JOD AUD KGS KHR KRW KWD KZT LAK LBP LYD MAD MDL MMK MNT MXN MYR NOK NZD OMR PHP PKR PLN QAR RON RSD AMD SAR SDG SEK SGD SYP THB TJS TMT TND TRY UAH AED UYU VES VND XDR YER ZAR",
  },
  italy: {
    name: "Banca d’Italia", url: "https://tassidicambio.bancaditalia.it/terzevalute-wf-ui-web/",
    codes: "AFN ALL DZD AOA XCD ARS AMD AWG AUD AZN BSD BHD BDT BBD BYN BZD XOF BMD BTN BOB BAM BWP BRL BND BIF KHR XAF CAD CVE KYD CLP CNY COP KMF CDF CRC CUP CZK DKK DJF DOP EGP SVC ERN SZL ETB EUR FKP FJD XPF GMD GEL GHS GIP GTQ GNF GYD HTG HNL HKD HUF ISK INR IDR XDR IRR IQD ILS JMD JPY JOD KZT KES KPW KRW KWD KGS LAK LBP LSL LRD LYD MOP MKD MGA MWK MYR MVR MRU MUR MXN MDL MNT MAD MZN MMK NAD NPR XCG NZD NIO NGN NOK OMR PKR PAB PGK PYG PEN PHP PLN QAR RON RUB RWF STN SAR RSD SCR SLE SGD SBD SOS ZAR SSP LKR SHP SDG SRD SEK CHF SYP TWD TJS TZS THB TOP TTD TND TRY TMT UGX UAH AED GBP USD UYU UZS VUV VES VND WST YER ZMW ZWG",
  },
} as const;

export type OfficialHistory = { source: string; url: string; rates: Map<string, number> };

/** Require two valid observations from one publication. Duplicate codes are
 * ambiguous, even if one of the observations appears to be a valid number. */
function add(values: Map<string, number>, code: string, rate: number) {
  if (/^[A-Z]{3}$/.test(code)) values.set(code, values.has(code) || !positive(rate) ? NaN : rate);
}

function ecbTables(xml: string): DailyTable[] {
  const tables: DailyTable[] = [];
  // The daily and 90-day feeds use different quote characters. Only the
  // regular self-closing currency elements inside a dated Cube are relevant.
  for (const group of xml.matchAll(/<Cube\s+time=(['"])(\d{4}-\d\d-\d\d)\1\s*>([^]*?)<\/Cube>/g)) {
    const values = new Map([["EUR", 1]]);
    for (const row of group[3]!.matchAll(/<Cube\s+currency=(['"])([A-Z]{3})\1\s+rate=(['"])([^"']*)\3\s*\/>/g)) {
      add(values, row[2]!, decimal(row[4]));
    }
    tables.push({ date: group[2]!, values });
  }
  return tables;
}

function italianTables(body: unknown, url: string): DailyTable[] {
  if (!body || typeof body !== "object") return [];
  const code = new URL(url).searchParams.get("baseCurrencyIsoCode");
  const tables = new Map<string, Map<string, number>>();
  function addEuroRate(date: string, currency: string, rate: number) {
    if (!validDay(date) || !/^[A-Z]{3}$/.test(currency)) return;
    const values = tables.get(date) ?? new Map([["EUR", 1]]);
    // The same currency can occur for several countries in latestRates.
    if (values.get(currency) !== rate) add(values, currency, rate);
    tables.set(date, values);
  }
  if (!code && "latestRates" in body && Array.isArray(body.latestRates)) {
    for (const row of body.latestRates) {
      if (row && typeof row.isoCode === "string") addEuroRate(row.referenceDate, row.isoCode, decimal(row.eurRate));
    }
  } else if (code && "rates" in body && Array.isArray(body.rates) &&
      "resultsInfo" in body && (body.resultsInfo as { isoCode?: string } | null)?.isoCode === code) {
    for (const row of body.rates) {
      if (/^Foreign currency amount for 1 Euro\.?$/i.test(row?.exchangeConvention?.trim?.() ?? "")) {
        addEuroRate(row.referenceDate, code, decimal(row.avgRate));
      }
    }
  }
  return Array.from(tables, ([date, values]) => ({ date, values }));
}

function jsonTables(bank: Exclude<Bank, "ecb" | "italy">, body: unknown): DailyTable[] {
  const tables: DailyTable[] = [];
  if (bank === "uzbekistan" && Array.isArray(body)) {
    const byDate = new Map<string, Map<string, number>>();
    for (const row of body) {
      if (!/^\d\d\.\d\d\.\d{4}$/.test(row?.Date) || typeof row.Ccy !== "string") continue;
      const date = row.Date.split(".").reverse().join("-");
      const values = byDate.get(date) ?? new Map([["UZS", 1]]);
      const nominal = decimal(row.Nominal);
      add(values, row.Ccy, Number.isSafeInteger(nominal) && nominal > 0 ? decimal(row.Rate) / nominal : NaN);
      byDate.set(date, values);
    }
    return Array.from(byDate, ([date, values]) => ({ date, values }));
  }
  if (bank === "nbp" && Array.isArray(body)) {
    for (const day of body) {
      if (day?.table !== "A" || typeof day.effectiveDate !== "string" || !Array.isArray(day.rates)) continue;
      const values = new Map([["PLN", 1]]);
      for (const row of day.rates) if (typeof row?.code === "string") add(values, row.code, row.mid);
      tables.push({ date: day.effectiveDate, values });
    }
  } else if (bank === "nepal" && body && typeof body === "object") {
    const { status, data } = body as { status?: { code?: number }; data?: { payload?: unknown } };
    if (status?.code !== 200 || !Array.isArray(data?.payload)) return [];
    for (const day of data.payload) {
      if (typeof day?.date !== "string" || !Array.isArray(day.rates)) continue;
      const values = new Map([["NPR", 1]]);
      for (const row of day.rates) {
        const unit = row?.currency?.unit, code = row?.currency?.iso3;
        const buy = decimal(row?.buy), sell = decimal(row?.sell);
        if (typeof code === "string") {
          add(values, code, Number.isSafeInteger(unit) && unit > 0 && buy > 0 && sell >= buy
            ? (buy + sell) / (2 * unit) : NaN);
        }
      }
      tables.push({ date: day.date, values });
    }
  } else if (bank === "canada" && body && typeof body === "object" && "observations" in body && Array.isArray(body.observations)) {
    for (const day of body.observations) {
      if (typeof day?.d !== "string") continue;
      const values = new Map([["CAD", 1]]);
      for (const [key, observation] of Object.entries(day)) {
        if (/^FX[A-Z]{3}CAD$/.test(key) && observation && typeof observation === "object" && "v" in observation) {
          add(values, key.slice(2, 5), decimal(observation.v));
        }
      }
      tables.push({ date: day.d, values });
    }
  }
  return tables;
}

function feed(bank: Bank, url: string, fetcher: typeof fetch): Promise<DailyTable[]> {
  async function load(retry = bank === "italy"): Promise<DailyTable[]> {
    let text: string;
    try {
      const response = await fetcher(url, {
        signal: AbortSignal.timeout(3500), cache: "no-store",
        headers: { accept: bank === "ecb" ? "application/xml" : "application/json" },
      });
      if (retry && response.status >= 500 && !response.headers.has("retry-after")) return load(false);
      if (!response.ok || Number(response.headers.get("content-length")) > 2_000_000) return [];
      text = await response.text();
    } catch { return retry ? load(false) : []; }
    if (text.length > 2_000_000) return [];
    try {
      if (bank === "ecb") return ecbTables(text);
      return bank === "italy" ? italianTables(JSON.parse(text), url) : jsonTables(bank, JSON.parse(text));
    } catch { return []; }
  }
  // These publications are shared across all currencies and amounts. Cache
  // failures briefly to avoid repeated calls during a central bank outage.
  return fetcher === fetch ? shared("official:" + url, rows => rows.length ? 3_600_000 : 60_000, load) : load();
}

function endpoints(bank: Bank, from: string, to: string, start: string, end: string, latest: boolean) {
  switch (bank) {
    case "ecb":
      return ["https://www.ecb.europa.eu/stats/eurofxref/eurofxref-" + (latest ? "daily" : "hist-90d") + ".xml"];
    case "canada":
      return ["https://www.bankofcanada.ca/valet/observations/group/FX_RATES_DAILY/json?start_date=" + start + "&end_date=" + end];
    case "uzbekistan":
      // The undated endpoint may already refer to tomorrow in Tashkent.
      return ["https://cbu.uz/en/arkhiv-kursov-valyut/json/all/" + end + "/"];
    case "italy":
      return latest ? [italianApi + "latestRates?lang=en"] : [from, to].filter(code => code !== "EUR")
        .map(code => italianApi + "dailyTimeSeries?" + new URLSearchParams({
          startDate: start, endDate: end, baseCurrencyIsoCode: code, currencyIsoCode: "EUR", lang: "en",
        }));
    case "nbp":
      if (latest) return ["https://api.nbp.pl/api/exchangerates/tables/A/?format=json"];
      break;
  }
  // NBP accepts up to 93 days inclusive. NRB returns at most 100 per page.
  const urls: string[] = [];
  for (let d = Date.parse(start); d <= Date.parse(end); d += 93 * DAY) {
    const until = Math.min(d + 92 * DAY, Date.parse(end));
    urls.push(bank === "nepal"
      ? "https://www.nrb.org.np/api/forex/v1/rates?from=" + dateOf(d) + "&to=" + dateOf(until) + "&page=1&per_page=100"
      : "https://api.nbp.pl/api/exchangerates/tables/A/" + dateOf(d) + "/" + dateOf(until) + "/?format=json");
  }
  return urls;
}

/** Compute cross rates using two legs published by the same institution on the same day. */
function crossRates(bank: Bank, from: string, to: string, start: string, end: string, tables: DailyTable[]) {
  const dates = new Map<string, Map<string, number>>();
  for (const { date, values } of tables) {
    if (!validDay(date) || date < start || date > end) continue;
    const joined = dates.get(date) ?? new Map<string, number>();
    for (const code of [from, to]) {
      const value = values.get(code);
      if (value === undefined) continue;
      // Banca d’Italia returns one series per currency with a shared EUR leg.
      if (bank === "italy" && code === "EUR" && joined.get(code) === 1 && value === 1) continue;
      add(joined, code, value);
    }
    dates.set(date, joined);
  }
  const rates = new Map<string, number>();
  for (const [date, values] of dates) {
    const a = values.get(from), b = values.get(to);
    if (!a || !b || !positive(a) || !positive(b)) continue;
    const rate = bank === "ecb" || bank === "italy" ? b / a : a / b;
    if (positive(rate)) rates.set(date, rate);
  }
  return rates;
}

/** One named source per series. Never forward-fill holidays. */
export async function officialHistory(from: string, to: string, start: string, end: string,
  fetcher: typeof fetch = fetch, latest = false): Promise<OfficialHistory | null> {
  if (!validDay(start) || !validDay(end) || start > end || from === to ||
    !/^[A-Z]{3}$/.test(from) || !/^[A-Z]{3}$/.test(to)) return null;
  const days = (Date.parse(end) - Date.parse(start)) / DAY + 1;
  if (days > 365) return null;
  function supports(bank: Bank) {
    const codes = banks[bank].codes.split(" ");
    return codes.includes(from) && codes.includes(to) && (bank !== "ecb" || days <= 90)
      && (bank !== "uzbekistan" || latest);
  }
  const regional: Bank[] = (["ecb", "canada", "nbp"] as const).filter(supports);
  if (!regional.length && supports("nepal")) regional.push("nepal");
  const broad = (["italy", "uzbekistan"] as const).filter(supports);

  for (const group of [regional, broad]) {
    const results = await Promise.all(group.map(async bank => {
      const urls = endpoints(bank, from, to, start, end, latest);
      const tables = (await Promise.all(urls.map(url => feed(bank, url, fetcher)))).flat();
      const rates = crossRates(bank, from, to, start, end, tables);
      const last = [...rates.keys()].sort().at(-1) ?? "";
      return { source: banks[bank].name, url: banks[bank].url, rates, last };
    }));
    const best = results.filter(r => r.rates.size).sort((a, b) =>
      (latest ? 0 : b.rates.size - a.rates.size) || b.last.localeCompare(a.last))[0];
    if (best) return { source: best.source, url: best.url, rates: best.rates };
  }
  return null;
}
