import type { CustomerContext, PriceCheckInput } from "@railor/core";

/** Primary sending market for each currency when no explicit sender country is supplied. */
export const CURRENCY_HOME_COUNTRY: Record<string, string> = {
  USD: "US", GBP: "GB", EUR: "DE", CAD: "CA", AUD: "AU", NZD: "NZ",
  AED: "AE", SAR: "SA", QAR: "QA", KWD: "KW", BHD: "BH", OMR: "OM",
  SGD: "SG", HKD: "HK", JPY: "JP", CHF: "CH", SEK: "SE", NOK: "NO",
  DKK: "DK", PLN: "PL", CZK: "CZ", HUF: "HU", RON: "RO", BGN: "BG",
  INR: "IN", PKR: "PK", BDT: "BD", LKR: "LK", NPR: "NP",
  PHP: "PH", IDR: "ID", MYR: "MY", THB: "TH", VND: "VN", KRW: "KR", CNY: "CN", TWD: "TW",
  NGN: "NG", KES: "KE", GHS: "GH", ZAR: "ZA", UGX: "UG", TZS: "TZ", RWF: "RW", EGP: "EG", MAD: "MA", ETB: "ET",
  MXN: "MX", BRL: "BR", COP: "CO", PEN: "PE", CLP: "CL", ARS: "AR", DOP: "DO", GTQ: "GT",
  TRY: "TR", ILS: "IL", UAH: "UA",
};

const EUROZONE_COUNTRIES = new Set([
  "AT", "BE", "CY", "DE", "EE", "ES", "FI", "FR", "GR", "HR", "IE", "IT", "LT", "LU", "LV", "MT", "NL", "PT", "SI", "SK",
]);

/** The currency a person in this country usually pays with, or null when Railor doesn't know it. */
export function countryCurrency(country: string): string | null {
  const code = country.trim().toUpperCase();
  if (EUROZONE_COUNTRIES.has(code)) return "EUR";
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

/** Country's domestic currency matches `currency` (including any Eurozone member for EUR). */
function countryMatchesCurrency(country: string, currency: string): boolean {
  const ccy = currency.toUpperCase();
  const code = country.toUpperCase();
  if (ccy === "EUR") return EUROZONE_COUNTRIES.has(code);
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

/** A unique local currency is a useful default; shared currencies need a country choice. */
export function priceDestination(input: PriceCheckInput, currencyByCountry: Record<string, string>) {
  if (input.destinationCountry) return input.destinationCountry.toUpperCase();
  if (input.context?.direction === "receive" && currencyByCountry[input.context.country] === input.destinationCurrency.toUpperCase()) return input.context.country;
  const matches = Object.entries(currencyByCountry).filter(([, currency]) => currency === input.destinationCurrency.toUpperCase());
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
export function contextForDirection(context: CustomerContext, direction: "send" | "receive", from: string): CustomerContext {
  if (direction === "receive") {
    const paymentMethod = context.paymentMethod ?? (context.profile === "personal" ? "transfer_service" : "local_bank");
    return { ...context, direction, country: "IN", paymentMethod };
  }
  const { paymentMethod: _dropped, ...rest } = context;
  return { ...rest, direction, country: CURRENCY_HOME_COUNTRY[from.toUpperCase()] ?? "US" };
}

/**
 * The context for a new currency pair. Swapping USD→INR to INR→USD turns a
 * receiving check into a sending one, so the India receiving rules and the
 * payer's payment method must not carry over; the profile and purpose do.
 *
 * When sending in a foreign currency that does not match an Indian personal
 * account (e.g. an Indian visitor checking GBP→NGN or USD→PKR), switch to the
 * currency's native sender market so live local-origin calculators and country
 * KYC apply accurately.
 */
export function contextForPair(context: CustomerContext, entity: string | null | undefined, from: string, to: string): CustomerContext {
  const direction = pairDirection(entity, to);
  let country = defaultPriceCountry(entity, from, direction);
  if (direction === "send" && !countryMatchesCurrency(country, from)) {
    const home = CURRENCY_HOME_COUNTRY[from.toUpperCase()];
    if (home && (context.profile === "personal" || country === "IN")) {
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
