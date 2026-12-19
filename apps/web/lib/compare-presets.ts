import type { PriceRow } from "@railor/core";
import { formatCurrencyMoney } from "./format-provider-facts";
import { hasMissingFee, isPartialPublishedReference } from "./price-sort";

export type PresetRegion = "all" | "from-india" | "to-india" | "us-europe" | "global";

export interface PresetComparison {
  id: string;
  from: string;
  to: string;
  fromCountry: string;
  toCountry: string;
  amount: number;
  region: Exclude<PresetRegion, "all">;
  previewProviders: [
    { slug: string; name: string },
    { slug: string; name: string },
  ];
}

export const PRESET_COMPARISONS: readonly PresetComparison[] = [
  // From India (6)
  {
    id: "inr-gbp",
    from: "INR",
    to: "GBP",
    fromCountry: "IN",
    toCountry: "GB",
    amount: 50_000,
    region: "from-india",
    previewProviders: [
      { slug: "wise", name: "Wise" },
      { slug: "instarem", name: "Instarem" },
    ],
  },
  {
    id: "inr-usd",
    from: "INR",
    to: "USD",
    fromCountry: "IN",
    toCountry: "US",
    amount: 50_000,
    region: "from-india",
    previewProviders: [
      { slug: "wise", name: "Wise" },
      { slug: "instarem", name: "Instarem" },
    ],
  },
  {
    id: "inr-cad",
    from: "INR",
    to: "CAD",
    fromCountry: "IN",
    toCountry: "CA",
    amount: 50_000,
    region: "from-india",
    previewProviders: [
      { slug: "wise", name: "Wise" },
      { slug: "instarem", name: "Instarem" },
    ],
  },
  {
    id: "inr-aud",
    from: "INR",
    to: "AUD",
    fromCountry: "IN",
    toCountry: "AU",
    amount: 50_000,
    region: "from-india",
    previewProviders: [
      { slug: "wise", name: "Wise" },
      { slug: "instarem", name: "Instarem" },
    ],
  },
  {
    id: "inr-eur",
    from: "INR",
    to: "EUR",
    fromCountry: "IN",
    toCountry: "DE",
    amount: 50_000,
    region: "from-india",
    previewProviders: [
      { slug: "wise", name: "Wise" },
      { slug: "instarem", name: "Instarem" },
    ],
  },
  {
    id: "inr-sgd",
    from: "INR",
    to: "SGD",
    fromCountry: "IN",
    toCountry: "SG",
    amount: 50_000,
    region: "from-india",
    previewProviders: [
      { slug: "wise", name: "Wise" },
      { slug: "instarem", name: "Instarem" },
    ],
  },

  // To India (8)
  {
    id: "usd-inr",
    from: "USD",
    to: "INR",
    fromCountry: "US",
    toCountry: "IN",
    amount: 1_000,
    region: "to-india",
    previewProviders: [
      { slug: "wise", name: "Wise" },
      { slug: "remitly", name: "Remitly" },
    ],
  },
  {
    id: "gbp-inr",
    from: "GBP",
    to: "INR",
    fromCountry: "GB",
    toCountry: "IN",
    amount: 1_000,
    region: "to-india",
    previewProviders: [
      { slug: "wise", name: "Wise" },
      { slug: "remitly", name: "Remitly" },
    ],
  },
  {
    id: "eur-inr",
    from: "EUR",
    to: "INR",
    fromCountry: "DE",
    toCountry: "IN",
    amount: 1_000,
    region: "to-india",
    previewProviders: [
      { slug: "wise", name: "Wise" },
      { slug: "remitly", name: "Remitly" },
    ],
  },
  {
    id: "cad-inr",
    from: "CAD",
    to: "INR",
    fromCountry: "CA",
    toCountry: "IN",
    amount: 1_000,
    region: "to-india",
    previewProviders: [
      { slug: "wise", name: "Wise" },
      { slug: "remitly", name: "Remitly" },
    ],
  },
  {
    id: "aud-inr",
    from: "AUD",
    to: "INR",
    fromCountry: "AU",
    toCountry: "IN",
    amount: 1_000,
    region: "to-india",
    previewProviders: [
      { slug: "wise", name: "Wise" },
      { slug: "remitly", name: "Remitly" },
    ],
  },
  {
    id: "aed-inr",
    from: "AED",
    to: "INR",
    fromCountry: "AE",
    toCountry: "IN",
    amount: 5_000,
    region: "to-india",
    previewProviders: [
      { slug: "wise", name: "Wise" },
      { slug: "instarem", name: "Instarem" },
    ],
  },
  {
    id: "sgd-inr",
    from: "SGD",
    to: "INR",
    fromCountry: "SG",
    toCountry: "IN",
    amount: 1_000,
    region: "to-india",
    previewProviders: [
      { slug: "wise", name: "Wise" },
      { slug: "instarem", name: "Instarem" },
    ],
  },
  {
    id: "chf-inr",
    from: "CHF",
    to: "INR",
    fromCountry: "CH",
    toCountry: "IN",
    amount: 1_000,
    region: "to-india",
    previewProviders: [
      { slug: "wise", name: "Wise" },
      { slug: "remitly", name: "Remitly" },
    ],
  },

  // US & Europe (8)
  {
    id: "usd-eur",
    from: "USD",
    to: "EUR",
    fromCountry: "US",
    toCountry: "DE",
    amount: 1_000,
    region: "us-europe",
    previewProviders: [
      { slug: "wise", name: "Wise" },
      { slug: "remitly", name: "Remitly" },
    ],
  },
  {
    id: "usd-gbp",
    from: "USD",
    to: "GBP",
    fromCountry: "US",
    toCountry: "GB",
    amount: 1_000,
    region: "us-europe",
    previewProviders: [
      { slug: "wise", name: "Wise" },
      { slug: "remitly", name: "Remitly" },
    ],
  },
  {
    id: "gbp-eur",
    from: "GBP",
    to: "EUR",
    fromCountry: "GB",
    toCountry: "DE",
    amount: 1_000,
    region: "us-europe",
    previewProviders: [
      { slug: "wise", name: "Wise" },
      { slug: "atlantic-money", name: "Atlantic Money" },
    ],
  },
  {
    id: "eur-usd",
    from: "EUR",
    to: "USD",
    fromCountry: "DE",
    toCountry: "US",
    amount: 1_000,
    region: "us-europe",
    previewProviders: [
      { slug: "wise", name: "Wise" },
      { slug: "revolut", name: "Revolut" },
    ],
  },
  {
    id: "eur-gbp",
    from: "EUR",
    to: "GBP",
    fromCountry: "DE",
    toCountry: "GB",
    amount: 1_000,
    region: "us-europe",
    previewProviders: [
      { slug: "wise", name: "Wise" },
      { slug: "atlantic-money", name: "Atlantic Money" },
    ],
  },
  {
    id: "gbp-usd",
    from: "GBP",
    to: "USD",
    fromCountry: "GB",
    toCountry: "US",
    amount: 1_000,
    region: "us-europe",
    previewProviders: [
      { slug: "wise", name: "Wise" },
      { slug: "revolut", name: "Revolut" },
    ],
  },
  {
    id: "usd-cad",
    from: "USD",
    to: "CAD",
    fromCountry: "US",
    toCountry: "CA",
    amount: 1_000,
    region: "us-europe",
    previewProviders: [
      { slug: "wise", name: "Wise" },
      { slug: "remitly", name: "Remitly" },
    ],
  },
  {
    id: "usd-mxn",
    from: "USD",
    to: "MXN",
    fromCountry: "US",
    toCountry: "MX",
    amount: 1_000,
    region: "us-europe",
    previewProviders: [
      { slug: "wise", name: "Wise" },
      { slug: "remitly", name: "Remitly" },
    ],
  },

  // Global & APAC (17)
  {
    id: "usd-php",
    from: "USD",
    to: "PHP",
    fromCountry: "US",
    toCountry: "PH",
    amount: 1_000,
    region: "global",
    previewProviders: [
      { slug: "wise", name: "Wise" },
      { slug: "remitly", name: "Remitly" },
    ],
  },
  {
    id: "gbp-ngn",
    from: "GBP",
    to: "NGN",
    fromCountry: "GB",
    toCountry: "NG",
    amount: 1_000,
    region: "global",
    previewProviders: [
      { slug: "lemfi", name: "LemFi" },
      { slug: "remitly", name: "Remitly" },
    ],
  },
  {
    id: "gbp-pkr",
    from: "GBP",
    to: "PKR",
    fromCountry: "GB",
    toCountry: "PK",
    amount: 1_000,
    region: "global",
    previewProviders: [
      { slug: "wise", name: "Wise" },
      { slug: "remitly", name: "Remitly" },
    ],
  },
  {
    id: "aed-pkr",
    from: "AED",
    to: "PKR",
    fromCountry: "AE",
    toCountry: "PK",
    amount: 5_000,
    region: "global",
    previewProviders: [
      { slug: "wise", name: "Wise" },
      { slug: "al-ansari-exchange", name: "Al Ansari Exchange" },
    ],
  },
  {
    id: "aed-php",
    from: "AED",
    to: "PHP",
    fromCountry: "AE",
    toCountry: "PH",
    amount: 5_000,
    region: "global",
    previewProviders: [
      { slug: "wise", name: "Wise" },
      { slug: "al-ansari-exchange", name: "Al Ansari Exchange" },
    ],
  },
  {
    id: "eur-mad",
    from: "EUR",
    to: "MAD",
    fromCountry: "FR",
    toCountry: "MA",
    amount: 1_000,
    region: "global",
    previewProviders: [
      { slug: "remitly", name: "Remitly" },
      { slug: "taptap-send", name: "Taptap Send" },
    ],
  },
  {
    id: "usd-cop",
    from: "USD",
    to: "COP",
    fromCountry: "US",
    toCountry: "CO",
    amount: 1_000,
    region: "global",
    previewProviders: [
      { slug: "wise", name: "Wise" },
      { slug: "remitly", name: "Remitly" },
    ],
  },
  {
    id: "usd-brl",
    from: "USD",
    to: "BRL",
    fromCountry: "US",
    toCountry: "BR",
    amount: 1_000,
    region: "global",
    previewProviders: [
      { slug: "wise", name: "Wise" },
      { slug: "remessa-online", name: "Remessa Online" },
    ],
  },
  {
    id: "usd-ngn",
    from: "USD",
    to: "NGN",
    fromCountry: "US",
    toCountry: "NG",
    amount: 1_000,
    region: "global",
    previewProviders: [
      { slug: "lemfi", name: "LemFi" },
      { slug: "sendwave", name: "Sendwave" },
    ],
  },
  {
    id: "cad-php",
    from: "CAD",
    to: "PHP",
    fromCountry: "CA",
    toCountry: "PH",
    amount: 1_000,
    region: "global",
    previewProviders: [
      { slug: "wise", name: "Wise" },
      { slug: "remitly", name: "Remitly" },
    ],
  },
  {
    id: "aud-php",
    from: "AUD",
    to: "PHP",
    fromCountry: "AU",
    toCountry: "PH",
    amount: 1_000,
    region: "global",
    previewProviders: [
      { slug: "wise", name: "Wise" },
      { slug: "remitly", name: "Remitly" },
    ],
  },
  {
    id: "sgd-idr",
    from: "SGD",
    to: "IDR",
    fromCountry: "SG",
    toCountry: "ID",
    amount: 1_000,
    region: "global",
    previewProviders: [
      { slug: "wise", name: "Wise" },
      { slug: "instarem", name: "Instarem" },
    ],
  },
  {
    id: "usd-aud",
    from: "USD",
    to: "AUD",
    fromCountry: "US",
    toCountry: "AU",
    amount: 1_000,
    region: "global",
    previewProviders: [
      { slug: "wise", name: "Wise" },
      { slug: "ofx", name: "OFX" },
    ],
  },
  {
    id: "usd-sgd",
    from: "USD",
    to: "SGD",
    fromCountry: "US",
    toCountry: "SG",
    amount: 1_000,
    region: "global",
    previewProviders: [
      { slug: "wise", name: "Wise" },
      { slug: "instarem", name: "Instarem" },
    ],
  },
  {
    id: "usd-jpy",
    from: "USD",
    to: "JPY",
    fromCountry: "US",
    toCountry: "JP",
    amount: 1_000,
    region: "global",
    previewProviders: [
      { slug: "wise", name: "Wise" },
      { slug: "revolut", name: "Revolut" },
    ],
  },
  {
    id: "gbp-aud",
    from: "GBP",
    to: "AUD",
    fromCountry: "GB",
    toCountry: "AU",
    amount: 1_000,
    region: "global",
    previewProviders: [
      { slug: "wise", name: "Wise" },
      { slug: "ofx", name: "OFX" },
    ],
  },
  {
    id: "aud-gbp",
    from: "AUD",
    to: "GBP",
    fromCountry: "AU",
    toCountry: "GB",
    amount: 1_000,
    region: "global",
    previewProviders: [
      { slug: "wise", name: "Wise" },
      { slug: "ofx", name: "OFX" },
    ],
  },
];

function trimAtWord(text: string, maxLen: number): string {
  const clean = text.replace(/\s+/g, " ").replace(/[.;:,]+$/g, "").trim();
  if (clean.length <= maxLen) return clean;
  const slice = clean.slice(0, maxLen);
  const lastSpace = slice.lastIndexOf(" ");
  return `${(lastSpace > 12 ? slice.slice(0, lastSpace) : slice).trim()}…`;
}

function normalizeCurrencyTokens(text: string): string {
  return text
    .replace(/\bUSD\s+([\d,]+(?:\.\d+)?)/gi, (_, n: string) => `$${n}`)
    .replace(/\b([\d,]+(?:\.\d+)?)\s+USD\b/gi, (_, n: string) => `$${n}`)
    .replace(/\bINR\s+([\d,]+(?:\.\d+)?)/gi, (_, n: string) => `₹${n}`)
    .replace(/\b([\d,]+(?:\.\d+)?)\s+INR\b/gi, (_, n: string) => `₹${n}`)
    .replace(/\bEUR\s+([\d,]+(?:\.\d+)?)/gi, (_, n: string) => `€${n}`)
    .replace(/\bGBP\s+([\d,]+(?:\.\d+)?)/gi, (_, n: string) => `£${n}`);
}

const KYC_TOKEN_MAP: Array<[RegExp, string]> = [
  [/certificate of incorporation|incorporation proof|business registration(?:\s+certificate)?/i, "CoI"],
  [/m&aa|memorandum|articles of association|acra profile/i, "M&AA / ACRA"],
  [/shareholding|ownership|beneficial owner/i, "UBO chart"],
  [/board resolution/i, "Board resolution"],
  [/government(?:\s+issued)?\s+ids?|beneficial owner photo id|government photo id|photo id/i, "Photo ID"],
  [/proof of address/i, "Proof of address"],
  [/source of wealth|source of funds/i, "Source of funds"],
  [/tin\s*\/\s*vat|tax registration|tax number/i, "Tax / VAT ID"],
  [/\bpan\b/i, "PAN"],
  [/\baadhaar\b/i, "Aadhaar"],
  [/\bgst\b/i, "GST"],
  [/selfie/i, "Selfie"],
];

function condenseKyc(value: string): string {
  const parts = value
    .replace(/\.[^.]+$/g, "")
    .split(/,|;|\band\s+(?!UBOs?\b)/i)
    .map((part) => part.trim())
    .filter(Boolean);

  const tokens: string[] = [];
  for (const part of parts) {
    const matched = KYC_TOKEN_MAP.find(([re]) => re.test(part));
    const label = matched ? matched[1] : trimAtWord(part, 18);
    if (!tokens.includes(label)) tokens.push(label);
  }
  if (!tokens.length) return trimAtWord(value, 32);
  if (tokens.length <= 3) return tokens.join(" · ");
  return `${tokens.slice(0, 3).join(" · ")} +${tokens.length - 3}`;
}

/** Condenses verbose route comparison cells into crisp 1-line scannable labels without inventing data. */
// A full stop inside a number (0.57%) does not end a clause.
const FIRST_CLAUSE_END = /;|\.(?!\d)/;

export function condenseComparisonFact(label: string, value: string): string {
  const raw = value.trim();
  if (!raw || /^needs confirmation$/i.test(raw)) return raw;

  const lowerLabel = label.toLowerCase();
  if (lowerLabel.includes("kyc") || lowerLabel.includes("kyb")) {
    return condenseKyc(raw);
  }

  if (lowerLabel.includes("timing") || lowerLabel.includes("onboarding")) {
    const short = raw
      .replace(/\s*\(KYB\)/gi, "")
      .replace(/\s+after a complete application/gi, "")
      .replace(/\b(business|working|banking)\s+/gi, "")
      .replace(/\s+to\s+/gi, " – ")
      .replace(/\s+or\s+/gi, " – ");
    return trimAtWord(short, 26);
  }

  if (lowerLabel.includes("fee")) {
    if (/custom merchant settlement/i.test(raw)) return "Custom quote";
    const cleaned = normalizeCurrencyTokens(
      raw
        .replace(/^free signup and 0 monthly fee;\s*/i, "")
        .replace(/^singapore business pricing lists\s+/i, "")
        .replace(/on major currencies.*$/i, "")
        .replace(/channel-specific local mobile-?money,\s*/i, ""),
    );
    const firstClause = cleaned.split(FIRST_CLAUSE_END)[0] ?? cleaned;
    return trimAtWord(firstClause, 34);
  }

  if (lowerLabel.includes("limit")) {
    if (/no per-transaction maximum/i.test(raw)) return "No per-transfer max";
    const minOnly = normalizeCurrencyTokens(raw).match(/minimum[^$₹€£\d]*([\$₹€£]?[\d,]+(?:\.\d+)?)/i);
    if (minOnly) return `Min ${minOnly[1]}`;
    const clauses = normalizeCurrencyTokens(raw).split(";").map((c) => c.trim()).filter(Boolean);
    const preferred = clauses.find((c) => /verified/i.test(c)) ?? clauses[0] ?? raw;
    return trimAtWord(preferred, 34);
  }

  const firstClause = normalizeCurrencyTokens(raw).split(FIRST_CLAUSE_END)[0] ?? raw;
  return trimAtWord(firstClause, 36);
}

/** Computes FX markup % vs mid-market (`0` when favorable/equal), returning null if either rate is missing. */
export function computeRateMarkupPct(providerRate: number | null, midRate: number | null): number | null {
  if (
    providerRate === null
    || midRate === null
    || !Number.isFinite(providerRate)
    || !Number.isFinite(midRate)
    || providerRate <= 0
    || midRate <= 0
  ) {
    return null;
  }
  if (providerRate >= midRate) return 0;
  return Math.round((1 - providerRate / midRate) * 10_000) / 100;
}

/** Selects up to `limit` distinct priced providers, strictly ranking complete and live quotes ahead of partial published schedules. */
export function pickTopComparisonRows(rows: readonly PriceRow[], limit = 2): PriceRow[] {
  const rankTier = (row: PriceRow): number => {
    if (isPartialPublishedReference(row)) return 3;
    if (hasMissingFee(row)) return 2;
    if (!row.partial && row.costComplete !== false) return 0;
    return 1;
  };

  const ranked = [...rows]
    .filter((row) => row.recipientAmount !== null && Number.isFinite(row.recipientAmount) && row.profileAssessment?.status !== "not_supported")
    .sort((a, b) => {
      const tierDiff = rankTier(a) - rankTier(b);
      if (tierDiff !== 0) return tierDiff;
      return (b.recipientAmount ?? 0) - (a.recipientAmount ?? 0);
    });

  const picked: PriceRow[] = [];
  const seen = new Set<string>();
  for (const row of ranked) {
    const key = row.providerSlug.replace(/^market:/, "");
    if (seen.has(key)) continue;
    seen.add(key);
    picked.push(row);
    if (picked.length >= limit) break;
  }
  return picked;
}

const PAYMENT_LABELS: Record<string, string> = {
  local_bank: "Bank transfer",
  bank_transfer: "Bank transfer",
  ach: "Bank transfer",
  sepa: "SEPA transfer",
  wire: "Wire transfer",
  transfer_service: "Transfer app",
  debit_card: "Debit card",
  credit_card: "Credit card",
  card: "Debit / credit card",
  upi: "UPI",
};

export function paymentMethodLabel(row: Pick<PriceRow, "fundingLabel" | "paymentMethods">): string {
  if (row.fundingLabel) return row.fundingLabel;
  const first = row.paymentMethods?.[0];
  if (!first) return "Bank transfer";
  return PAYMENT_LABELS[first] ?? first.replace(/_/g, " ").replace(/^\w/, (c) => c.toUpperCase());
}

export function presetPricesQuery(preset: PresetComparison): URLSearchParams {
  return new URLSearchParams({
    from: preset.from,
    to: preset.to,
    amount: String(preset.amount),
    market: "1",
    profile: "personal",
    country: preset.fromCountry,
    destinationCountry: preset.toCountry,
    direction: "send",
    purpose: "personal",
  });
}

export function formatFeeAmountCell(row: Pick<PriceRow, "feeAmount" | "feeCurrency" | "feeBreakdown">, fromCurrency: string): string {
  if (row.feeAmount !== null && Number.isFinite(row.feeAmount)) {
    return formatCurrencyMoney(row.feeAmount, row.feeCurrency ?? fromCurrency);
  }
  if (row.feeBreakdown) return trimAtWord(row.feeBreakdown, 28);
  return "Included in rate";
}
