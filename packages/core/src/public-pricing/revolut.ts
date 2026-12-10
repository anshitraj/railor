import { z } from "zod";
import type { PriceCheckInput, PriceRow } from "../pricing.js";
import { normalizeFeeOnTopPayout } from "./net-payout.js";

const money = z.object({ amount: z.number().finite().nonnegative(), currency: z.string() });
const publicQuote = z.object({
  sender: money,
  recipient: money,
  rate: z.object({ from: z.string(), to: z.string(), rate: z.number().finite().positive(), timestamp: z.number().finite() }),
  plans: z.array(z.object({
    id: z.string(),
    fees: z.object({
      total: money,
      fxWeekend: z.unknown().optional(),
    }),
  })),
});

/** Countries where Revolut's public exchange quote endpoint returns local Standard-plan rates (verified live 2026-11-26). */
const REVOLUT_COUNTRIES: Record<string, string> = {
  GB: "UK", US: "US", AU: "Australia", SG: "Singapore", CH: "Switzerland", JP: "Japan", NZ: "New Zealand", BR: "Brazil", MX: "Mexico",
  AT: "Austria", BE: "Belgium", BG: "Bulgaria", CY: "Cyprus", CZ: "Czechia", DE: "Germany", DK: "Denmark",
  EE: "Estonia", ES: "Spain", FI: "Finland", FR: "France", GR: "Greece", HR: "Croatia", HU: "Hungary",
  IE: "Ireland", IS: "Iceland", IT: "Italy", LI: "Liechtenstein", LT: "Lithuania", LU: "Luxembourg", LV: "Latvia", MT: "Malta",
  NL: "Netherlands", NO: "Norway", PL: "Poland", PT: "Portugal", RO: "Romania", SE: "Sweden", SI: "Slovenia", SK: "Slovakia",
};

/** ISO 4217 minor-unit decimal places used by Revolut's `/api/exchange/quote` endpoint (verified live on JPY/KRW/VND/CLP/ISK = 0, KWD/BHD/OMR = 3, USD/EUR/GBP/AED/INR/HUF/IDR = 2). */
const ZERO_DECIMAL_CURRENCIES = new Set([
  "BIF", "CLP", "DJF", "GNF", "ISK", "JPY", "KMF", "KRW", "MGA",
  "PYG", "RWF", "UGX", "VND", "VUV", "XAF", "XOF", "XPF",
]);
const THREE_DECIMAL_CURRENCIES = new Set(["BHD", "IQD", "JOD", "KWD", "LYD", "OMR", "TND"]);

export function revolutMinorUnitDecimals(currency: string): number {
  const code = currency.toUpperCase();
  if (ZERO_DECIMAL_CURRENCIES.has(code)) return 0;
  if (THREE_DECIMAL_CURRENCIES.has(code)) return 3;
  return 2;
}

/**
 * The anonymous endpoint used by Revolut's currency-converter widget.
 * Verified live for GB, US, EU, AU, SG, JP on 2026-12-06.
 * Website endpoint, not the authenticated Business API: conversion fees only,
 * with no confirmation of transfer fees or account/corridor eligibility.
 * All monetary amounts in the request and response use ISO 4217 minor units.
 */
export async function revolutPublicReference(input: PriceCheckInput, fetcher: typeof fetch = fetch, now = new Date()): Promise<PriceRow> {
  const source = input.sourceCurrency.toUpperCase();
  const destination = input.destinationCurrency.toUpperCase();
  if (!/^[A-Z]{3}$/.test(source) || !/^[A-Z]{3}$/.test(destination) || source === destination || !Number.isFinite(input.amount) || input.amount <= 0 || input.amount > 10_000_000) {
    throw new Error("Invalid Revolut reference request.");
  }
  const requestedCountry = input.context?.direction === "send" && input.context.country in REVOLUT_COUNTRIES
    ? input.context.country
    : "GB";
  const regionLabel = REVOLUT_COUNTRIES[requestedCountry] ?? "UK";
  const fromScale = 10 ** revolutMinorUnitDecimals(source);
  const toScale = 10 ** revolutMinorUnitDecimals(destination);
  const requestMinor = Math.round(input.amount * fromScale);
  if (!(requestMinor > 0)) {
    throw new Error("Invalid Revolut reference request.");
  }
  const params = new URLSearchParams({ amount: String(requestMinor), country: requestedCountry, fromCurrency: source, toCurrency: destination, isRecipientAmount: "false" });
  const response = await fetcher(`https://www.revolut.com/api/exchange/quote?${params}`, {
    headers: { "Accept-Language": "en", Accept: "application/json" },
    signal: AbortSignal.timeout(4_000),
    redirect: "error",
    cache: "no-store",
  });
  if (!response.ok) throw new Error(`Public reference unavailable (HTTP ${response.status}).`);
  const quote = publicQuote.parse(await response.json());
  const standard = quote.plans.find((plan) => plan.id === "STANDARD");
  const age = now.getTime() - quote.rate.timestamp;
  const day = now.getUTCDay();
  const weekendPricing = Boolean(standard?.fees.fxWeekend) || day === 0 || day === 6;
  const maxAgeMs = weekendPricing ? 72 * 3_600_000 : 5 * 60_000;
  if (!standard || quote.sender.currency !== source || quote.recipient.currency !== destination || quote.rate.from !== source || quote.rate.to !== destination
    || Math.abs(quote.sender.amount - requestMinor) > 0.000001 || quote.recipient.amount <= 0 || standard.fees.total.currency !== source
    || age > maxAgeMs || age < -60_000) {
    throw new Error("Public reference did not match this request or was out of date.");
  }
  const senderMajor = quote.sender.amount / fromScale;
  const rawRecipientMajor = quote.recipient.amount / toScale;
  const feeMajor = standard.fees.total.amount / fromScale;
  // Independently verify minor-unit scaling against Revolut's own reported rate so a 10x/100x currency-unit mismatch can never pass.
  const expectedGross = senderMajor * quote.rate.rate;
  const expectedNet = Math.max(0, senderMajor - feeMajor) * quote.rate.rate;
  const scaleTol = Math.max(0.05, 2 / toScale, expectedGross * 0.05);
  if (Math.abs(rawRecipientMajor - expectedGross) > scaleTol && Math.abs(rawRecipientMajor - expectedNet) > scaleTol) {
    throw new Error("Revolut recipient amount did not match its reported exchange rate.");
  }
  const recipientAmount = normalizeFeeOnTopPayout(rawRecipientMajor, senderMajor, feeMajor, quote.rate.rate);
  if (!recipientAmount) throw new Error("Revolut fee exceeds the transfer amount.");
  return {
    providerSlug: "revolut",
    providerName: `Revolut · ${regionLabel} Standard`,
    basis: "live_public",
    fundingLabel: "Revolut balance",
    paymentMethods: ["local_bank", "transfer_service"],
    recipientAmount,
    feeAmount: Math.round(feeMajor * 100) / 100,
    feeCurrency: source,
    rate: quote.rate.rate,
    totalCostPct: null,
    partial: true,
    delivery: null,
    observedAt: new Date(quote.rate.timestamp).toISOString(),
    source: { label: `Revolut ${regionLabel} public FX converter`, url: "https://www.revolut.com/currency-converter/" },
    ...(destination === "EUR" ? {
      missing: ["Sender’s plan, remaining FX allowance and EUR payout route"],
      taxNote: "The converter shows an exchange fee only. Check the transfer details for any other charges.",
      receipt: "The sender can download a PDF confirmation for eligible bank transfers.",
    } : {
      missing: ["Revolut outbound transfer fee, plan allowance and payout rail charges"],
    }),
    senderCountry: requestedCountry,
    notes: [
      `Revolut's ${regionLabel} Standard-plan conversion rate, for someone who already holds a Revolut ${regionLabel} account. Revolut's transfer fee is not included.`,
      "A currency conversion amount, not a guaranteed bank payout or your business account's price.",
      ...(destination === "EUR" ? [
        "Personal Standard lists SEPA EUR bank payouts as free in the UK/EEA. Standard charges 1% on exchange above the rolling monthly fair-usage allowance and 1% on weekend exchange. Other payout routes and business plans have different fees. https://www.revolut.com/legal/standard-fees/",
        "Revolut transfer confirmations: https://help.revolut.com/help/transfers/outbound-transfers/how-to-send-money-to-another-bank/how-do-i-download-my-transfer-confirmation/",
      ] : []),
      ...(destination === "INR" || source === "INR"
        ? [
            "Revolut can send INR to Indian bank accounts, but standard Revolut accounts can't hold or receive INR, and Revolut India receives domestic UPI only.",
            "This observation does not establish eligibility for an India-registered business. Confirm pricing and eligibility with Revolut.",
          ]
        : ["Confirm account eligibility, plan allowance and payout rail fees with Revolut."]),
    ],
  };
}
