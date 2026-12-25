import type { CustomerContext, PriceCheckInput } from "@railor/core";

/** Primary sending market for each currency when no explicit sender country is supplied. */
export const CURRENCY_HOME_COUNTRY: Record<string, string> = {
  TOP: "TO", GNF: "GN", ERN: "ER", CUP: "CU", FJD: "FJ", GMD: "GM", WST: "WS",
  USD: "US", GBP: "GB", EUR: "DE", CAD: "CA", AUD: "AU", NZD: "NZ",
  AED: "AE", SAR: "SA", QAR: "QA", KWD: "KW", BHD: "BH", OMR: "OM",
  SGD: "SG", HKD: "HK", JPY: "JP", CHF: "CH", SEK: "SE", NOK: "NO",
  DKK: "DK", PLN: "PL", CZK: "CZ", HUF: "HU", RON: "RO", BGN: "BG",
  INR: "IN", PKR: "PK", BDT: "BD", LKR: "LK", NPR: "NP",
  PHP: "PH", IDR: "ID", MYR: "MY", THB: "TH", VND: "VN", KRW: "KR", CNY: "CN", TWD: "TW", KHR: "KH",
  NGN: "NG", KES: "KE", GHS: "GH", ZAR: "ZA", UGX: "UG", TZS: "TZ", RWF: "RW", EGP: "EG", MAD: "MA", ETB: "ET",
  TND: "TN", DZD: "DZ", XOF: "SN", XAF: "CM", ZMW: "ZM", BWP: "BW", MWK: "MW", CDF: "CD", MUR: "MU", MZN: "MZ",
  MXN: "MX", BRL: "BR", COP: "CO", PEN: "PE", CLP: "CL", ARS: "AR", DOP: "DO", GTQ: "GT",
  JMD: "JM", HNL: "HN", CRC: "CR", PAB: "PA", UYU: "UY", BOB: "BO", PYG: "PY",
  TRY: "TR", ILS: "IL", UAH: "UA", JOD: "JO", LBP: "LB",
  BAM: "BA", BBD: "BB", BSD: "BS", BZD: "BZ", GYD: "GY",
  KGS: "KG", NIO: "NI", SCR: "SC", TTD: "TT",
  ISK: "IS", GEL: "GE", RSD: "RS", ALL: "AL", KZT: "KZ", UZS: "UZ", AMD: "AM", AZN: "AZ",
};

const EUROZONE_COUNTRIES = new Set([
  "AT", "BE", "CY", "DE", "EE", "ES", "FI", "FR", "GR", "HR", "IE", "IT", "LT", "LU", "LV", "MT", "NL", "PT", "SI", "SK",
]);
const XOF_COUNTRIES = new Set(["SN", "CI"]);
const USD_COUNTRIES = new Set(["US", "EC", "SV", "PA", "ZW"]);

/** The currency a person in this country usually pays with, or null when Railor doesn't know it. */
export function countryCurrency(country: string): string | null {
  const code = country.trim().toUpperCase();
  if (EUROZONE_COUNTRIES.has(code)) return "EUR";
  if (XOF_COUNTRIES.has(code)) return "XOF";
  if (USD_COUNTRIES.has(code)) return "USD";
  return Object.entries(CURRENCY_HOME_COUNTRY).find(([, home]) => home === code)?.[0] ?? null;
}

/**
 * The pair for someone sending from `country`: they pay in their own currency. If that currency was
 * what the money arrived as, the two sides swap; sending from India for USD→INR becomes INR→USD.
 */
export function pairForSender(country: string, from: string, to: string): { from: string; to: string } {
  const own = countryCurrency(country) ?? from;
  if (to !== own) return { from: own, to };
  const other = from !== own ? from : own === "USD" ? "INR" : "USD";
  return { from: own, to: other };
}

/** Country's domestic currency matches `currency` (including multi-country currencies). */
export function countryMatchesCurrency(country: string, currency: string): boolean {
  const ccy = currency.toUpperCase();
  const code = country.toUpperCase();
  if (ccy === "EUR") return EUROZONE_COUNTRIES.has(code);
  if (ccy === "XOF") return XOF_COUNTRIES.has(code);
  if (ccy === "USD") return USD_COUNTRIES.has(code);
  return CURRENCY_HOME_COUNTRY[ccy] === code;
}

/**
 * Keep an account's country when provided. For an anonymous outbound comparison,
 * infer the sender market from the sending currency (GBP→GB, EUR→DE, AED→AE,
 * CAD→CA, AUD→AU, USD→US, INR→IN, etc.) instead of assuming India.
 */
export function defaultPriceCountry(entity: string | null | undefined, from: string, direction: "send" | "receive") {
  if (entity) return entity;
  if (direction === "send") return CURRENCY_HOME_COUNTRY[from.toUpperCase()] ?? "US";
  return "IN";
}

// Prices can list calculator destinations before the intent directory has
// country entries for them. Only default these reviewed bank payout markets
// on outbound requests, and never use a fallback to resolve conflicting data.
const calculatorDestinations = new Set([
  "BAM", "BBD", "BSD", "BZD", "DZD", "FJD", "GYD", "KGS", "NIO", "SCR", "TTD",
]);

/** A unique local currency is a useful default; shared currencies need a country choice. */
export function priceDestination(input: PriceCheckInput, currencyByCountry: Record<string, string>) {
  if (input.destinationCountry) return input.destinationCountry.toUpperCase();
  if (input.context?.direction === "receive" && currencyByCountry[input.context.country] === input.destinationCurrency.toUpperCase()) return input.context.country;
  const to = input.destinationCurrency.toUpperCase();
  const matches = Object.entries(currencyByCountry).filter(([, currency]) => currency === to);
  if (matches.length === 0 && input.context?.direction === "send") {
    const uk = input.context.country === "GB" && input.sourceCurrency === "GBP";
    if (calculatorDestinations.has(to) || (uk && ["SGD", "NZD", "CAD"].includes(to))) return CURRENCY_HOME_COUNTRY[to];
  }
  return matches.length === 1 ? matches[0]![0] : undefined;
}

/** Whether a pair is one the account receives: Indian (or anonymous) accounts receive INR; everything else is sending. */
export function pairDirection(entity: string | null | undefined, to: string): "send" | "receive" {
  return (!entity || entity === "IN") && to === "INR" ? "receive" : "send";
}

/**
 * The same pair seen from the other side. Receiving is the Indian account's view (the payer
 * sends, the money lands in India); sending is the sender's view from their own market.
 * Used by the Send / Receive switch, so a person chooses the question instead of the page guessing.
 */
export function contextForDirection(
  context: CustomerContext,
  direction: "send" | "receive",
  from: string,
  to?: string,
): CustomerContext {
  if (direction === "receive") {
    const paymentMethod = context.paymentMethod ?? (context.profile === "personal" ? "transfer_service" : "local_bank");
    const target = to?.toUpperCase();
    const country = target
      ? (countryMatchesCurrency(context.country, target) ? context.country : CURRENCY_HOME_COUNTRY[target] ?? (context.country || "IN"))
      : "IN";
    return { ...context, direction, country, paymentMethod };
  }
  const { paymentMethod: _dropped, ...rest } = context;
  return { ...rest, direction, country: CURRENCY_HOME_COUNTRY[from.toUpperCase()] ?? "US" };
}

/**
 * The context for a new currency pair. Swapping USD→INR to INR→USD turns a
 * receiving check into a sending one, so the India receiving rules and the
 * payer's payment method must not carry over; the profile and purpose do.
 *
 * When sending in a foreign currency that does not match the current country
 * (e.g. a visitor checking GBP→NGN or USD→PKR), switch to the currency's native
 * sender market so live local-origin calculators and country KYC apply accurately.
 */
export function contextForPair(context: CustomerContext, entity: string | null | undefined, from: string, to: string): CustomerContext {
  const direction = pairDirection(entity, to);
  let country = defaultPriceCountry(entity, from, direction);
  if (direction === "send" && !countryMatchesCurrency(country, from)) {
    const home = CURRENCY_HOME_COUNTRY[from.toUpperCase()];
    if (home) {
      country = home;
    }
  }
  if (direction === "send") {
    const { paymentMethod: _dropped, ...rest } = context;
    return { ...rest, direction, country };
  }
  const paymentMethod = context.direction === "receive" && context.paymentMethod
    ? context.paymentMethod
    : context.profile === "personal" ? "transfer_service" : "local_bank";
  return { ...context, direction, country, paymentMethod };
}

const DEFAULT_CURRENCY_TIERS: Array<[number, ReadonlySet<string>]> = [
  [300, new Set(["KWD", "BHD", "OMR", "JOD"])],
  [5_000, new Set([
    "AED", "SAR", "QAR", "MYR", "PLN", "TRY", "ILS", "ZAR", "MXN", "BRL", "CNY", "GEL",
    "HKD", "SEK", "NOK", "DKK", "RON", "PEN", "GTQ", "TND", "BWP", "BOB", "GHS", "MAD",
  ])],
  [50_000, new Set([
    "INR", "PHP", "THB", "TWD", "PKR", "BDT", "KES", "EGP", "ZMW", "UAH", "CZK", "HUF",
    "ISK", "JPY", "DOP", "ETB", "DZD", "MUR", "MZN", "RSD", "ALL", "JMD", "HNL", "UYU", "LKR", "NPR",
  ])],
  [1_000_000, new Set([
    "KRW", "NGN", "CLP", "COP", "ARS", "AMD", "KZT", "UGX", "TZS", "RWF", "MWK", "XOF", "XAF", "CDF", "CRC",
  ])],
  [20_000_000, new Set(["VND", "IDR", "UZS", "PYG", "KHR", "LBP"])],
];

/** Currency-appropriate ~USD 1,000 default send amount so weak currencies aren't evaluated at trivial values. */
export function defaultAmountForCurrency(code: string): number {
  const upper = code.trim().toUpperCase();
  for (const [amount, set] of DEFAULT_CURRENCY_TIERS) {
    if (set.has(upper)) return amount;
  }
  return 1_000;
}

function formatPresetLabel(value: number): string {
  if (value >= 1_000_000_000) return `${value / 1_000_000_000}B`;
  if (value >= 1_000_000) return `${value / 1_000_000}M`;
  if (value >= 1_000) return `${value / 1_000}K`;
  return String(value);
}

/** Four amount presets (0.1x, 1x, 10x, 50x) scaled to the currency's unit size. */
export function presetsForCurrency(code: string): Array<{ value: number; label: string }> {
  const base = defaultAmountForCurrency(code);
  return [0.1, 1, 10, 50].map((mult) => {
    const value = Math.round(base * mult);
    return { value, label: formatPresetLabel(value) };
  });
}
