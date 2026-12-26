import { z } from "zod";
import { calculatorPause } from "./calculator-pause.js";
import type { PriceCheckInput, PriceRow } from "../pricing.js";

export const airwallexPause = calculatorPause();

const indiaCalculator = "https://www.airwallex.com/en-us/business-account/transfers/send-money-to-india";
const europeCalculator = "https://www.airwallex.com/en-us/business-account/transfers/send-money-to-europe";
const singaporeCalculator = "https://www.airwallex.com/en-us/business-account/transfers/send-money-to-singapore";

const FEE_SCHEDULE_URL = {
  US: "https://www.airwallex.com/en-us/terms/fee-schedule",
  GB: "https://www.airwallex.com/uk/terms/fee-schedule",
  CA: "https://www.airwallex.com/ca/terms/fee-schedule",
  EU: "https://www.airwallex.com/eu/terms/fee-schedule",
  DE: "https://www.airwallex.com/de-de/terms/fee-schedule-non-french-customers",
  SG: "https://www.airwallex.com/sg/terms/fee-schedule",
  JP: "https://www.airwallex.com/jp/terms/fee-schedule",
  MY: "https://www.airwallex.com/en-my/terms/fee-schedule",
  AU: "https://www.airwallex.com/au/terms/fee-schedule",
  NZ: "https://www.airwallex.com/nz/terms/fee-schedule",
  GLOBAL: "https://www.airwallex.com/pricing",
} as const;

const euroCountries = new Set(["AT", "BE", "BG", "CY", "DE", "EE", "ES", "FI", "FR", "GR", "HR", "IE", "IT", "LT", "LU", "LV", "MT", "NL", "PT", "SI", "SK"]);
const eeaCountries = new Set([...euroCountries, "CZ", "DK", "HU", "IS", "LI", "NO", "PL", "RO", "SE"]);

/** 11 major currencies listed across Airwallex's published regional fee schedules (verified live 2026-12-03). */
const MAJOR_CURRENCIES = new Set([
  "AUD", "USD", "HKD", "CNY", "JPY", "EUR", "GBP", "CAD", "CHF", "NZD", "SGD",
]);

const AIRWALLEX_CURRENCIES = new Set([
  "USD", "EUR", "GBP", "AUD", "CAD", "SGD", "HKD", "JPY", "CHF", "NZD",
  "INR", "PHP", "MXN", "IDR", "MYR", "VND", "THB", "KRW", "PLN", "SEK", "NOK", "DKK", "AED", "CNY", "ZAR",
  // Verified live HTTP 200 on airwallex.com/api/fx/fxRate/indicativeQuote (2026-11-29 & 2026-12-06)
  "PKR", "NGN", "BDT", "KES", "BRL", "COP", "TRY", "GHS", "EGP", "LKR", "NPR", "PEN", "SAR",
  "CLP", "TWD", "CZK", "HUF", "RON", "ILS", "QAR", "OMR", "BHD", "KWD",
  "UAH", "JOD", "TZS", "UGX", "XOF", "MUR",
  // Verified live HTTP 200 on airwallex.com/api/fx/fxRate/indicativeQuote (2026-12-19)
  "ALL", "BWP", "JMD", "MZN", "RSD", "TND",
]);

// The indicative FX service also returns currencies without a local payout.
// Limit these additional routes to the direction, sender and destinations
// checked against the US fee schedule and the corresponding country guides.
// https://www.airwallex.com/docs/payouts/payout-network/bank-accounts
const US_LOCAL_DESTINATIONS: Record<string, { country: string; maxUsd?: number }> = {
  ARS: { country: "AR" }, BOB: { country: "BO" }, UYU: { country: "UY" },
  PYG: { country: "PY", maxUsd: 10_000_000 },
  MAD: { country: "MA" }, MWK: { country: "MW", maxUsd: 20_000_000 },
  RWF: { country: "RW", maxUsd: 10_000_000 }, XAF: { country: "CM", maxUsd: 50_000_000 },
  // The beneficiary type isn't supplied, so use the lower individual limit.
  GMD: { country: "GM", maxUsd: 25_000 }, ZMW: { country: "ZM" },
};

const bankGuide = "https://www.airwallex.com/docs/payouts/payout-network/bank-accounts/";
// Verified against the bank guides and indicative calculator on 2026-12-24.
// A returned FX rate alone does not demonstrate that the recipient currency
// can be paid out (e.g. UZS). Never apply the local Explore fee to a wire.
type WireGuide = { country: string; guide: string; taxId?: boolean; review?: boolean };
const US_WIRES: Record<string, WireGuide> = {
  DOP: { country: "DO", guide: "dominican-republic", taxId: true },
  GTQ: { country: "GT", guide: "guatemala" },
  HNL: { country: "HN", guide: "honduras", taxId: true },
  CRC: { country: "CR", guide: "costa-rica", taxId: true },
  AZN: { country: "AZ", guide: "azerbaijan", taxId: true },
  AMD: { country: "AM", guide: "armenia" },
  GEL: { country: "GE", guide: "georgia" },
  ISK: { country: "IS", guide: "iceland" },
  KZT: { country: "KZ", guide: "kazakhstan" },
};

// Checked 2026-12-25 against the local and SWIFT columns in the bank
// network and the supported currencies on each country's own guide.
// Keep FX available before wire costs, without applying a local fee.
const EXTRA_SWIFT: Record<string, WireGuide> = {
  // 2026-12-25: country guides list domestic-currency SWIFT, 0–3 business
  // days, no published maximum. A local payout in another currency doesn't
  // qualify for the local fee on these transfers.
  BAM: { country: "BA", guide: "bosnia-and-herzegovina" },
  BBD: { country: "BB", guide: "barbados" },
  BSD: { country: "BS", guide: "bahamas" },
  BZD: { country: "BZ", guide: "belize" },
  FJD: { country: "FJ", guide: "fiji" },
  GYD: { country: "GY", guide: "guyana" },
  KGS: { country: "KG", guide: "kyrgyzstan" },
  NIO: { country: "NI", guide: "nicaragua" },
  SCR: { country: "SC", guide: "seychelles" },
  TTD: { country: "TT", guide: "trinidad-and-tobago" },
  DZD: { country: "DZ", guide: "algeria" },
};
const WIRE_ONLY: Record<string, WireGuide> = {
  ...EXTRA_SWIFT,
  GHS: { country: "GH", guide: "ghana" },
  ALL: { country: "AL", guide: "albania", taxId: true },
  EGP: { country: "EG", guide: "egypt" },
  JMD: { country: "JM", guide: "jamaica" },
  JOD: { country: "JO", guide: "jordan" },
  KWD: { country: "KW", guide: "kuwait" },
  MUR: { country: "MU", guide: "mauritius" },
  OMR: { country: "OM", guide: "oman" },
  QAR: { country: "QA", guide: "qatar" },
  SAR: { country: "SA", guide: "saudi-arabia" },
  RSD: { country: "RS", guide: "serbia" },
  TZS: { country: "TZ", guide: "tanzania-united-republic-of", review: true },
  TND: { country: "TN", guide: "tunisia" },
};
// SWIFT SHA/OUR charges in the sender's billing currency, taken from
// FEE_SCHEDULE_URL on 2026-12-25. No conversion of a foreign billing fee.
// These are standard fees, without any additional tax or account discounts.
const swiftFees: Record<string, { currency: string; shared: number; sender: number }> = {
  US: { currency: "USD", shared: 15, sender: 25 },
  GB: { currency: "GBP", shared: 10, sender: 20 },
  CA: { currency: "CAD", shared: 20, sender: 35 },
  AU: { currency: "AUD", shared: 10, sender: 30 },
  NZ: { currency: "NZD", shared: 15, sender: 35 },
  SG: { currency: "SGD", shared: 20, sender: 35 },
  DE: { currency: "EUR", shared: 10, sender: 20 },
};

export function airwallexSwiftTerms(input: PriceCheckInput) {
  const { context, destinationCurrency: buy, sourceCurrency: sell } = input;
  const wire = US_WIRES[buy] ?? WIRE_ONLY[buy];
  const fees = context && swiftFees[context.country];
  if (!context || !wire || !fees || fees.currency !== sell || !hasAirwallexPublicReference(input)) return null;
  // https://www.airwallex.com/docs/payouts/how-airwallex-payouts-work/currency-precision
  const scale = ["ISK", "SAR"].includes(buy) ? 1 : ["JOD", "KWD", "OMR", "TND"].includes(buy) ? 1000 : 100;
  return { ...fees, scale, routeUrl: bankGuide + wire.guide, taxId: wire.taxId, review: wire.review };
}

// A conversion rate for these currencies is not evidence of a payout in
// that currency. Leave the sell side of the calculator independent.
const FX_WITHOUT_BANK_PAYOUT = new Set(["MZN", "TWD", "UAH", "UGX"]);

// Local settlement windows by destination and currency. No inference about
// sender onboarding, approval time, or a particular customer's bank credit.
// The limits below are in the payout currency. With several eligible bank
// schemes, use the outer window unless the guide identifies the default.
type BankWindow = {
  guide: string; duration: string; individualOnly?: boolean;
  min?: number; max?: number; condition?: string;
};
const localBankWindows: Record<string, BankWindow> = {
  "IN-INR": { guide: "india", duration: "Up to 2 business days" },
  "GB-GBP": { guide: "united-kingdom", duration: "Up to 1 business day" },
  "PH-PHP": { guide: "philippines", duration: "Up to 1 business day" },
  "ZA-ZAR": { guide: "south-africa", duration: "1–2 business days" },
  "MX-MXN": { guide: "mexico", duration: "Up to 1 business day" },
  "SG-SGD": { guide: "singapore", duration: "Up to 2 business days" },
  "BD-BDT": { guide: "bangladesh", duration: "1–2 business days", individualOnly: true },
  "PK-PKR": { guide: "pakistan", duration: "Up to 1 business day", individualOnly: true },
  "AE-AED": { guide: "united-arab-emirates", duration: "2–3 business days" },
  "AU-AUD": { guide: "australia", duration: "Up to 2 business days" },
  "BR-BRL": { guide: "brazil", duration: "Up to 1 business day" },
  "CA-CAD": { guide: "canada", duration: "Up to 1 business day", max: 2_000_000,
    condition: "Timing assumes the default priority EFT bank deposit. Regular EFT can take 1–2 business days." },
  "CO-COP": { guide: "colombia", duration: "1–2 business days" },
  "DE-EUR": { guide: "germany", duration: "Up to 2 business days" },
  "ID-IDR": { guide: "indonesia", duration: "Up to 2 business days", max: 1_000_000_000 },
  "JP-JPY": { guide: "japan", duration: "Up to 1 business day", max: 1_000_000,
    condition: "Local JPY payouts require advance registration through an Airwallex account manager." },
  "KE-KES": { guide: "kenya", duration: "Up to 1 business day", max: 999_999,
    condition: "Local payout requires at least the equivalent of USD 5." },
  "LK-LKR": { guide: "sri-lanka", duration: "Up to 1 business day", min: 100, max: 15_000_000,
    condition: "The receiving bank may ask the business for an invoice or contract before crediting the payment." },
  "MA-MAD": { guide: "morocco", duration: "1–2 business days" },
  "MY-MYR": { guide: "malaysia", duration: "Up to 2 business days", max: 200_000_000 },
  "NG-NGN": { guide: "nigeria", duration: "2–3 business days",
    condition: "Local payouts to Nigeria may require additional compliance checks." },
  "NP-NPR": { guide: "nepal", duration: "Up to 1 business day", min: 10, max: 1_000_000 },
  "PL-PLN": { guide: "poland", duration: "Up to 1 business day", max: 150_000 },
  "US-USD": { guide: "united-states", duration: "Up to 2 business days",
    condition: "Timing assumes the default ACH deposit. Paper checks and wires use a different schedule." },
  "VN-VND": { guide: "viet-nam", duration: "Up to 1 business day", min: 10_000, max: 499_999_999 },
};

/** Shared by the live calculator and the published local-fee fallback. */
export function airwallexBankDetails(input: PriceCheckInput, payout: number, principal: number) {
  if (!input.destinationCountry || input.context?.paymentMethod === "wire") return null;
  const key = input.destinationCountry + "-" + input.destinationCurrency.toUpperCase();
  const window = localBankWindows[key];
  if (!window || !(payout > 0)) return null;
  const unavailable = (window.min != null && payout < window.min) || (window.max != null && payout > window.max)
    || (key === "KE-KES" && input.sourceCurrency === "USD" && principal < 5);
  let duration = window.duration;
  const conditions = window.condition ? [window.condition] : [];
  if (window.individualOnly) conditions.push("Local bank payouts are available only to individual recipients.");
  if (key === "ID-IDR" && payout > 300_000_000) conditions.push("Only selected Indonesian banks accept more than IDR 300 million per payout.");
  if (key === "MY-MYR" && payout > 10_000) {
    duration = "Up to 1 business day";
    conditions.push("This amount requires RENTAS for a local bank deposit.");
  }
  if (key === "US-USD" && ((input.context?.direction === "send" && input.context.country !== "US") || payout > 1_000_000)) {
    duration = "1–2 business days";
  }
  return { unavailable, duration, conditions, individualOnly: !!window.individualOnly, guideUrl: bankGuide + window.guide, note: "Local bank settlement after processing. " + bankGuide + window.guide };
}

const US_LOCAL_1 = new Set(["AUD", "BRL", "EUR", "GBP", "HKD", "IDR", "MXN", "MYR", "NOK", "NZD", "PHP", "PLN", "SGD"]);
const US_LOCAL_2 = new Set(["AED", "ARS", "CHF", "CLP", "COP", "CZK", "DKK", "INR", "KES", "LKR", "NGN", "NPR", "PKR", "SEK", "THB", "VND"]);
const US_LOCAL_3 = new Set(["HUF", "ILS", "RON"]);

const GB_DE_LOCAL_0 = new Set(["GBP", "EUR", "CHF"]);
const UK_LOCAL_1 = new Set(["AUD", "BRL", "CAD", "DKK", "HKD", "IDR", "MXN", "MYR", "NOK", "NZD", "PHP", "PKR", "PLN", "SGD", "USD"]);
const UK_LOCAL_2 = new Set(["AED", "ARS", "CLP", "COP", "CZK", "INR", "KES", "LKR", "NGN", "NPR", "RON", "SEK", "THB", "VND"]);
const GB_DE_LOCAL_3 = new Set(["HUF", "ILS"]);

// German Explore, effective 12 Oct 2026. Standard local networks only
// (next-day ACH, not same-day ACH, Fedwire or a paper check).
const DE_LOCAL_1 = new Set(["AUD", "BRL", "CAD", "HKD", "IDR", "MXN", "MYR", "NOK", "NZD", "PHP", "PLN", "SGD", "USD"]);
const DE_LOCAL_2 = new Set(["AED", "ARS", "CLP", "COP", "CZK", "DKK", "INR", "KES", "LKR", "NGN", "NPR", "PKR", "SEK", "THB", "VND"]);

const CA_LOCAL_1 = new Set(["AUD", "HKD", "MXN", "MYR", "PHP"]);
const CA_LOCAL_2 = new Set(["BRL", "DKK", "EUR", "GBP", "IDR", "NOK", "PKR", "PLN", "SGD"]);
const CA_LOCAL_3 = new Set(["AED", "ARS", "CLP", "COP", "CZK", "INR", "KES", "LKR", "NGN", "NPR", "SEK", "THB", "VND"]);
const CA_LOCAL_5 = new Set(["HUF", "ILS"]);

export interface AirwallexFeeSchedule {
  region: keyof typeof FEE_SCHEDULE_URL;
  scheduleUrl: string;
  /** Published FX customer mark-up / margin in percent (e.g. 0.5 for 0.50%, 1 for 1.00%, 0.4 or 0.6 for SG). */
  fxMarginPct: number;
  /** Published local payout fee on the standard (Explore) plan. */
  localFee: { kind: "flat"; amount: number; currency: string; waivedOnGrowPlus: boolean } | { kind: "percent"; pct: number; currency: string };
  /** Whether this region has an explicitly verified local payout fee table (false for generic fallback). */
  localFeePublished: boolean;
}

const round2 = (value: number) => Math.round(value * 100) / 100;

function formatMoney(amount: number, currency: string): string {
  try {
    return new Intl.NumberFormat("en-US", { style: "currency", currency }).format(amount);
  } catch {
    return `${amount.toFixed(2)} ${currency}`;
  }
}

/**
 * Resolves Airwallex's published FX margin and local payout fee for a sender region
 * and currency pair from Airwallex's official regional fee schedules (verified live 2026-12-03).
 */
export function airwallexFeeSchedule(senderCountry: string, sellCurrency: string, buyCurrency: string): AirwallexFeeSchedule {
  const country = senderCountry.toUpperCase();
  const sell = sellCurrency.toUpperCase();
  const buy = buyCurrency.toUpperCase();
  const majorPair = MAJOR_CURRENCIES.has(sell) && MAJOR_CURRENCIES.has(buy);

  if (country === "US") {
    const fxMarginPct = majorPair ? 0.5 : 1.0;
    if (buy === "CNY") {
      return { region: "US", scheduleUrl: FEE_SCHEDULE_URL.US, fxMarginPct, localFee: { kind: "percent", pct: 0.1, currency: sell }, localFeePublished: true };
    }
    const amount = buy === "USD" || buy === "CAD" ? 0
      : US_LOCAL_1.has(buy) ? 1
        : US_LOCAL_2.has(buy) ? 2
          : US_LOCAL_3.has(buy) ? 3
            : buy === "JPY" ? 7
              : 5;
    return { region: "US", scheduleUrl: FEE_SCHEDULE_URL.US, fxMarginPct, localFee: { kind: "flat", amount, currency: "USD", waivedOnGrowPlus: amount > 0 }, localFeePublished: true };
  }

  if (country === "GB") {
    const fxMarginPct = majorPair ? 0.5 : 1.0;
    if (buy === "CNY") {
      return { region: "GB", scheduleUrl: FEE_SCHEDULE_URL.GB, fxMarginPct, localFee: { kind: "percent", pct: 0.1, currency: sell }, localFeePublished: true };
    }
    const amount = GB_DE_LOCAL_0.has(buy) ? 0
      : UK_LOCAL_1.has(buy) ? 1
        : UK_LOCAL_2.has(buy) ? 2
          : GB_DE_LOCAL_3.has(buy) ? 3
            : buy === "JPY" ? 6
              : 4;
    return { region: "GB", scheduleUrl: FEE_SCHEDULE_URL.GB, fxMarginPct, localFee: { kind: "flat", amount, currency: "GBP", waivedOnGrowPlus: amount > 0 }, localFeePublished: true };
  }

  if (country === "CA") {
    const fxMarginPct = majorPair ? 0.5 : 1.0;
    if (buy === "CNY") {
      return { region: "CA", scheduleUrl: FEE_SCHEDULE_URL.CA, fxMarginPct, localFee: { kind: "percent", pct: 0.1, currency: sell }, localFeePublished: true };
    }
    const amount = buy === "CAD" || buy === "USD" ? 0
      : CA_LOCAL_1.has(buy) ? 1
        : CA_LOCAL_2.has(buy) ? 2
          : CA_LOCAL_3.has(buy) ? 3
            : buy === "RON" ? 4
              : CA_LOCAL_5.has(buy) ? 5
                : buy === "JPY" ? 10
                  : 8;
    return { region: "CA", scheduleUrl: FEE_SCHEDULE_URL.CA, fxMarginPct, localFee: { kind: "flat", amount, currency: "CAD", waivedOnGrowPlus: amount > 0 }, localFeePublished: true };
  }

  // Japan's standard fee schedule distinguishes local payments from SWIFT.
  if (country === "JP" && sell === "JPY" && ["USD", "GBP", "AED"].includes(buy)) {
    return { region: "JP", scheduleUrl: FEE_SCHEDULE_URL.JP, fxMarginPct: majorPair ? 0.5 : 1,
      localFee: { kind: "flat", amount: 0, currency: "JPY", waivedOnGrowPlus: false }, localFeePublished: true };
  }

  // 18 Dec 2026 Malaysian terms. MYR is a major currency for AWX MY.
  if (country === "MY" && sell === "MYR" && buy === "AED") {
    return { region: "MY", scheduleUrl: FEE_SCHEDULE_URL.MY, fxMarginPct: 0.6,
      localFee: { kind: "flat", amount: 0, currency: "MYR", waivedOnGrowPlus: false }, localFeePublished: true };
  }

  if (country === "SG") {
    const fxMarginPct = majorPair ? 0.4 : 0.6;
    const localFee = buy === "CNY"
      ? { kind: "percent" as const, pct: 0.1, currency: sell }
      : { kind: "flat" as const, amount: 0, currency: "SGD", waivedOnGrowPlus: false };
    return { region: "SG", scheduleUrl: FEE_SCHEDULE_URL.SG, fxMarginPct, localFee, localFeePublished: true };
  }

  if (country === "AU") {
    const fxMarginPct = majorPair ? 0.5 : 1.0;
    const localFee = buy === "CNY"
      ? { kind: "percent" as const, pct: 0.1, currency: sell }
      : { kind: "flat" as const, amount: 0, currency: "AUD", waivedOnGrowPlus: false };
    return { region: "AU", scheduleUrl: FEE_SCHEDULE_URL.AU, fxMarginPct, localFee, localFeePublished: true };
  }

  if (country === "NZ") {
    const fxMarginPct = majorPair ? 0.5 : 1.0;
    return {
      region: "NZ",
      scheduleUrl: FEE_SCHEDULE_URL.NZ,
      fxMarginPct,
      localFee: { kind: "flat", amount: 0, currency: "NZD", waivedOnGrowPlus: false },
      localFeePublished: true,
    };
  }

  if (country === "DE") {
    const base = { region: "DE" as const, scheduleUrl: FEE_SCHEDULE_URL.DE, fxMarginPct: majorPair ? 0.5 : 1 };
    if (buy === "CNY") return { ...base, localFeePublished: true, localFee: { kind: "percent", pct: 0.1, currency: sell } };
    const amount = GB_DE_LOCAL_0.has(buy) ? 0 : DE_LOCAL_1.has(buy) ? 1 : DE_LOCAL_2.has(buy) ? 2
      : GB_DE_LOCAL_3.has(buy) ? 3 : buy === "JPY" ? 7 : null;
    // The catch-all is labelled "$5" in a EUR schedule. Do not assume its
    // billing currency or apply the French zero-fee tariff to these routes.
    return { ...base, localFeePublished: amount !== null,
      localFee: { kind: "flat", amount: amount ?? 0, currency: "EUR", waivedOnGrowPlus: !!amount } };
  }

  if (eeaCountries.has(country)) {
    const fxMarginPct = majorPair ? 0.5 : 1.0;
    const localFee = buy === "CNY"
      ? { kind: "percent" as const, pct: 0.1, currency: sell }
      : { kind: "flat" as const, amount: 0, currency: "EUR", waivedOnGrowPlus: false };
    return { region: "EU", scheduleUrl: FEE_SCHEDULE_URL.EU, fxMarginPct, localFee, localFeePublished: true };
  }

  return {
    region: "GLOBAL",
    scheduleUrl: FEE_SCHEDULE_URL.GLOBAL,
    fxMarginPct: majorPair ? 0.5 : 1.0,
    localFee: { kind: "flat", amount: 0, currency: sell, waivedOnGrowPlus: false },
    localFeePublished: false,
  };
}

export interface AirwallexComputedFees {
  schedule: AirwallexFeeSchedule;
  /** Exact total published fee in source currency (FX margin + local payout fee when denominated in source currency). */
  feeAmount: number;
  feeCurrency: string;
  /** Principal remaining for FX conversion after any same-currency local payout fee. */
  convertPrincipal: number;
  /** Same-currency local payout fee deducted from principal (0 if free or billed in another currency). */
  localFeeInSource: number;
  /** Unconverted flat local fee when the sender's billing currency differs from `sellCurrency`. */
  unconvertedLocalFee: { amount: number; currency: string; waivedOnGrowPlus: boolean } | null;
  fxFeeAmount: number;
  feeBreakdown: string;
}

/** Computes Airwallex's exact published FX margin + local payout fee amounts for a given transfer. */
export function computeAirwallexFees(senderCountry: string, sellCurrency: string, buyCurrency: string, amount: number): AirwallexComputedFees | null {
  if (!Number.isFinite(amount) || amount <= 0) return null;
  const sell = sellCurrency.toUpperCase();
  const buy = buyCurrency.toUpperCase();
  if (WIRE_ONLY[buy] || US_WIRES[buy] || FX_WITHOUT_BANK_PAYOUT.has(buy)) return null;
  const schedule = airwallexFeeSchedule(senderCountry, sell, buy);
  const fxPctLabel = `${schedule.fxMarginPct.toFixed(2)}%`;

  if (schedule.localFee.kind === "percent") {
    const localFeeInSource = round2(amount * (schedule.localFee.pct / 100));
    const convertPrincipal = amount - localFeeInSource;
    if (convertPrincipal <= 0) return null;
    const fxFeeAmount = round2(convertPrincipal * (schedule.fxMarginPct / 100));
    const feeAmount = round2(localFeeInSource + fxFeeAmount);
    return {
      schedule,
      feeAmount,
      feeCurrency: sell,
      convertPrincipal,
      localFeeInSource,
      unconvertedLocalFee: null,
      fxFeeAmount,
      feeBreakdown: `${fxPctLabel} FX margin (${formatMoney(fxFeeAmount, sell)}) + ${schedule.localFee.pct.toFixed(2)}% ${buy} payout fee (${formatMoney(localFeeInSource, sell)})`,
    };
  }

  const sameCurrencyOrFree = schedule.localFee.amount === 0 || schedule.localFee.currency === sell;
  if (sameCurrencyOrFree) {
    const localFeeInSource = schedule.localFee.amount;
    const convertPrincipal = amount - localFeeInSource;
    if (convertPrincipal <= 0) return null;
    const fxFeeAmount = round2(convertPrincipal * (schedule.fxMarginPct / 100));
    const feeAmount = round2(localFeeInSource + fxFeeAmount);
    const localText = localFeeInSource > 0
      ? `${formatMoney(localFeeInSource, sell)} local ${buy} fee${schedule.localFee.waivedOnGrowPlus ? " (0 on Grow+)" : ""}`
      : schedule.localFeePublished
        ? `${formatMoney(0, sell)} local payout`
        : "regional local/SWIFT fee if applicable";
    return {
      schedule,
      feeAmount,
      feeCurrency: sell,
      convertPrincipal,
      localFeeInSource,
      unconvertedLocalFee: null,
      fxFeeAmount,
      feeBreakdown: `${fxPctLabel} FX margin (${formatMoney(fxFeeAmount, sell)}) + ${localText}`,
    };
  }

  // Sender's Explore local payout fee is billed in another currency (e.g. US entity sending EUR → INR with $2 USD local fee).
  // Never fabricate a cross-currency conversion: report the exact FX margin in `sell` and disclose the flat local fee verbatim.
  const fxFeeAmount = round2(amount * (schedule.fxMarginPct / 100));
  return {
    schedule,
    feeAmount: fxFeeAmount,
    feeCurrency: sell,
    convertPrincipal: amount,
    localFeeInSource: 0,
    unconvertedLocalFee: {
      amount: schedule.localFee.amount,
      currency: schedule.localFee.currency,
      waivedOnGrowPlus: schedule.localFee.waivedOnGrowPlus,
    },
    fxFeeAmount,
    feeBreakdown: `${fxPctLabel} FX margin (${formatMoney(fxFeeAmount, sell)}) + ${formatMoney(schedule.localFee.amount, schedule.localFee.currency)} local ${buy} fee${schedule.localFee.waivedOnGrowPlus ? " (0 on Grow+)" : ""}`,
  };
}

const quote = z.object({
  ccyPair: z.string().regex(/^[A-Z]{6}$/),
  sellAmount: z.number().finite().positive(),
  buyAmount: z.number().finite().positive(),
  clientRate: z.number().finite().positive(),
  awxRate: z.number().finite().positive(),
  createdAt: z.number().finite().positive(),
});

export function hasAirwallexPublicReference(input: PriceCheckInput): boolean {
  const context = input.context;
  const sell = input.sourceCurrency.toUpperCase();
  const buy = input.destinationCurrency.toUpperCase();
  if (!AIRWALLEX_CURRENCIES.has(sell) || sell === buy) return false;
  if (!context || context.purpose === "personal" || context.profile === "personal") return false;
  if (FX_WITHOUT_BANK_PAYOUT.has(buy)) return false;
  const wire = US_WIRES[buy] ?? WIRE_ONLY[buy];
  if (wire) {
    if (US_WIRES[buy] && (sell !== "USD" || context.country !== "US")) return false;
    if (EXTRA_SWIFT[buy] && swiftFees[context.country]?.currency !== sell) return false;
    // The indicative API accepts a caller-provided FX margin. Only use a
    // region with a published schedule, never the generic fallback.
    return airwallexFeeSchedule(context.country, sell, buy).region !== "GLOBAL" && context.profile === "business" &&
      context.purpose === "services" && context.direction === "send" && input.destinationCountry === wire.country &&
      (!context.paymentMethod || context.paymentMethod === "wire" || context.paymentMethod === "transfer_service");
  }
  if (context.paymentMethod && context.paymentMethod !== "local_bank" && context.paymentMethod !== "transfer_service") return false;
  // Preserve India receiving guard: Airwallex does not price Indian domestic receiving accounts here.
  if (buy === "INR" && context.direction === "receive" && context.country === "IN") return false;
  if (!["business", "sole_proprietor", "freelancer"].includes(context.profile)) return false;
  const local = US_LOCAL_DESTINATIONS[buy];
  if (local) {
    const us = sell === "USD" && context.country === "US";
    const germanyToMorocco = buy === "MAD" && sell === "EUR" && context.country === "DE";
    return (us || germanyToMorocco) && context.direction === "send"
      && context.profile === "business" && context.purpose === "services"
      && input.destinationCountry === local.country && (!local.maxUsd || input.amount <= local.maxUsd);
  }
  if (!AIRWALLEX_CURRENCIES.has(buy)) return false;
  if (sell === "USD" && buy === "INR") {
    return context.direction === "send" && (!input.destinationCountry || input.destinationCountry === "IN");
  }
  if (buy === "INR" && context.direction === "receive") return false;
  if (sell === "USD" && buy === "SGD") {
    return (!input.destinationCountry || input.destinationCountry === "SG")
      && (context.direction === "send" || (context.direction === "receive" && (context.country === "SG" || input.destinationCountry === "SG")));
  }
  if (sell === "USD" && buy === "EUR") {
    return (!input.destinationCountry || euroCountries.has(input.destinationCountry))
      && (context.direction === "send" || context.direction === "receive");
  }
  return context.direction === "send" || context.direction === "receive";
}

const RECEIVE_SENDER_BY_SELL_CURRENCY: Record<string, string> = {
  USD: "US", GBP: "GB", EUR: "DE", AUD: "AU", CAD: "CA", SGD: "SG", NZD: "NZ",
};

/** Public indicative FX calculator across Airwallex's supported currencies, applying Airwallex's published regional FX margin and standard local payout fee. */
export async function airwallexPublicReference(input: PriceCheckInput, fetcher: typeof fetch, now: Date): Promise<PriceRow | null> {
  if (!hasAirwallexPublicReference(input) || airwallexPause.active()) return null;

  const sell = input.sourceCurrency.toUpperCase();
  const buy = input.destinationCurrency.toUpperCase();
  const senderCountry = (
    input.context?.direction === "send"
      ? input.context.country
      : RECEIVE_SENDER_BY_SELL_CURRENCY[sell] ?? "US"
  ).toUpperCase();
  if (!Number.isFinite(input.amount) || input.amount <= 0) return null;
  const wire = US_WIRES[buy] ?? WIRE_ONLY[buy];
  const fees = wire ? null : computeAirwallexFees(senderCountry, sell, buy, input.amount);
  if (!wire && (!fees || (buy === "GMD" && fees.convertPrincipal < 15))) return null;
  const schedule = fees?.schedule ?? airwallexFeeSchedule(senderCountry, sell, buy);
  const euro = sell === "USD" && buy === "EUR";
  const singapore = sell === "USD" && buy === "SGD";
  const isUs = senderCountry === "US";
  const marginRatio = schedule.fxMarginPct / 100;

  const params = new URLSearchParams({
    sellAmount: String(input.amount),
    sellCcy: sell,
    buyCcy: buy,
    feePercent: String(schedule.fxMarginPct),
  });
  const response = await fetcher(`https://www.airwallex.com/api/fx/fxRate/indicativeQuote?${params}`, {
    headers: { Accept: "application/json" },
    signal: AbortSignal.timeout(4_000),
    redirect: "error",
    cache: "no-store",
  });
  airwallexPause.record(response);
  if (!response.ok || airwallexPause.denied()) return null;
  const parsed = quote.safeParse(await response.json());
  if (!parsed.success) return null;
  const fx = parsed.data;
  const direct = fx.ccyPair === `${sell}${buy}`;
  const inverse = fx.ccyPair === `${buy}${sell}`;
  if (!direct && !inverse) return null;
  const rate = inverse ? 1 / fx.clientRate : fx.clientRate;
  const age = now.getTime() - fx.createdAt;
  const expectedRatio = direct ? 1 - marginRatio : 1 + marginRatio;
  if (Math.abs(fx.sellAmount - input.amount) > .000001 || age < -60_000 || age >= 300_000
    || Math.abs(fx.clientRate / fx.awxRate - expectedRatio) > 0.001
    || Math.abs(fx.buyAmount - fx.sellAmount * rate) > Math.max(1, fx.buyAmount * .002)) return null;

  const observedAt = new Date(fx.createdAt).toISOString();
  const expiresAt = new Date(fx.createdAt + 300_000).toISOString();
  if (wire) {
    const scale = airwallexSwiftTerms(input)?.scale ?? 100;
    const beforeFees = Math.round(fx.buyAmount * scale) / scale;
    if (beforeFees <= 0) return null;
    return {
      providerSlug: "airwallex", providerName: "Airwallex", senderCountry,
      product: { id: "airwallex:" + senderCountry.toLowerCase() + "-swift-fx",
        label: isUs ? "US business · SWIFT transfer" : "Business · SWIFT transfer" },
      basis: "live_public", partial: true, costComplete: false, side: "payer",
      fundingLabel: "SWIFT wire", paymentMethods: ["wire", "transfer_service"],
      recipientAmount: beforeFees, rate, feeAmount: null, feeCurrency: null, totalCostPct: null,
      feeBreakdown: "SWIFT charges extra", delivery: "Up to 3 business days", observedAt, expiresAt,
      source: { label: "Airwallex SWIFT payout guide", url: bankGuide + wire.guide },
      rateSource: { label: "Airwallex indicative FX calculator", url: schedule.scheduleUrl, observedAt },
      missing: ["SWIFT charges and intermediary or receiving bank fees."],
      notes: [
        "The calculation includes the published " + schedule.region + " FX margin. Confirm the wire fees and account terms before sending.",
        ...(wire.review ? ["The payout may require additional compliance review."] : []),
        ...(wire.taxId ? ["Airwallex requires the beneficiary’s tax ID for this currency."] : []),
      ],
    };
  }
  if (!fees) return null;
  const recipientAmount = fees.localFeeInSource === 0
    ? round2(fx.buyAmount)
    : round2(fees.convertPrincipal * rate);
  if (recipientAmount <= 0) return null;
  if (buy === "ZMW" && recipientAmount > 50_000_000) return null;

  const local = airwallexBankDetails(input, recipientAmount, fees.convertPrincipal);
  if (local?.unavailable) return null;
  const missing = local?.conditions ?? [];
  const taxNote = buy === "ARS" ? "Argentina's 1.20% financial transaction tax is excluded. Confirm the transfer fee with Airwallex."
    : buy === "BRL" ? "Brazilian IOF is excluded. Check the applicable rate before paying."
    : buy === "COP" ? "Colombia’s 0.40% GMF tax is excluded. Confirm who pays it before sending." : null;
  if (taxNote) missing.push(taxNote);
  if (buy === "XAF") missing.push("Cameroon payouts may require additional compliance review.");
  if (fees.unconvertedLocalFee) {
    missing.push(`${formatMoney(fees.unconvertedLocalFee.amount, fees.unconvertedLocalFee.currency)} Explore local ${buy} payout fee${fees.unconvertedLocalFee.waivedOnGrowPlus ? " (waived on Grow/Accelerate)" : ""} and any custom plan or SWIFT charges`);
  } else if (!schedule.localFeePublished) {
    missing.push("Regional local payout fee (confirm in Airwallex account) and SWIFT charges if not using local rails");
  } else if (schedule.localFee.kind === "flat" && schedule.localFee.waivedOnGrowPlus) {
    missing.push("Confirm your Airwallex plan tier (Grow/Accelerate waive the local fee; SWIFT transfers carry separate fees)");
  } else {
    missing.push("Confirm your Airwallex plan tier and payout rail (SWIFT transfers carry separate fees)");
  }

  return {
    providerSlug: "airwallex",
    providerName: "Airwallex",
    product: { id: isUs ? "airwallex:us-public-fx" : `airwallex:${senderCountry.toLowerCase()}-public-fx`, label: isUs ? "US business · FX reference" : "Business · FX reference" },
    basis: "live_public",
    fundingLabel: "Bank transfer",
    recipientAmount,
    feeCurrency: fees.feeCurrency,
    feeAmount: fees.feeAmount,
    feeBreakdown: fees.feeBreakdown,
    ...(!fees.unconvertedLocalFee ? { feeItems: [
      { label: "FX margin", amount: fees.fxFeeAmount, includedInRate: true },
      { label: "Local payout fee", amount: fees.localFeeInSource },
    ] } : {}),
    rate,
    totalCostPct: null,
    partial: true,
    // The plan, rail and possible taxes are not confirmed by the FX feed.
    costComplete: false,
    side: "payer",
    senderCountry,
    paymentMethods: ["local_bank", "transfer_service"],
    delivery: local?.duration ?? null,
    ...(taxNote ? {
      taxIncluded: false,
      taxNote,
    } : isUs && euro ? {
      taxNote: "The standard U.S. local transfer fee excludes applicable GST. Confirm the sender’s actual charges.",
      receipt: "Where available, the sender can download transfer confirmation from their account.",
    } : euro ? {
      receipt: "Where available, the sender can download transfer confirmation from their account.",
    } : {}),
    observedAt, expiresAt,
    source: { label: isUs ? "Airwallex US public calculator" : "Airwallex public FX calculator", url: euro ? europeCalculator : singapore ? singaporeCalculator : buy === "INR" ? indiaCalculator : schedule.scheduleUrl },
    missing,
    notes: [
      ...(local ? [local.note] : []),
      `Uses Airwallex’s live indicative ${sell} → ${buy} rate with the published ${schedule.fxMarginPct.toFixed(2)}% ${schedule.region} standard FX margin applied (${fees.feeBreakdown}).`,
      schedule.localFee.kind === "flat" && schedule.localFee.waivedOnGrowPlus
        ? `Includes the published ${formatMoney(schedule.localFee.amount, schedule.localFee.currency)} Explore local ${buy} payout fee (waived on Grow and Accelerate plans). SWIFT wires cost extra. ${schedule.scheduleUrl}`
        : `Based on Airwallex’s published ${schedule.region} fee schedule (${schedule.scheduleUrl}). Custom/enterprise plans or SWIFT routing may change the final price.`,
      ...(euro ? ["Airwallex transfer confirmations: https://help.airwallex.com/hc/en-gb/articles/17985003563279-How-to-view-and-manage-transfers"] : []),
      ...(buy === "ARS" ? ["Argentina local payout fees: https://www.airwallex.com/docs/payouts/payout-network/bank-accounts/argentina"] : []),
    ],
  };
}
