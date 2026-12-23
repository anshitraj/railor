import { whereAlpha2 } from "iso-3166-1";
import type { PaymentMethod } from "../customer-profiles.js";
import type { PriceCheckInput } from "../pricing.js";
import { COUNTRY_TERMS } from "../vocab.js";
import data from "./data/world-bank-remittances.json";
import type { RemittanceSample } from "./remittances.js";

/** A hypothetical budget illustration, deliberately incompatible with PriceRow. */
export interface SurveyEstimate {
  providerSlug: string;
  providerName: string;
  observedAt: string;
  source: { label: string; url: string };
  paymentMethod: string;
  pickupMethod: string;
  amount: number;
  sourceCurrency: string;
  destinationCurrency: string;
  fee: number;
  fxMarginPct: number;
  referenceRate: number;
  estimatedPayout: number;
  assumption: string;
}

// Align survey identifiers with public pricing. Keep reseller channels separate.
const aliases = new Map(Object.entries({
  worldremit: "world-remit",
  "orbit-remit": "orbitremit",
  "stc-pay": "stc-bank",
  "al-ansari": "al-ansari-exchange",
  "al-muzaini-exchange": "al-muzaini",
  "aussie-forex-finance": "aussie-forex",
  "m-pesa": "mpesa-global",
  "placid-express": "placid",
  "dcom-money-express": "dcom",
  "dolex-dollar-express": "dolex",
  "national-australia-bank-nab": "nab",
  scotiabank: "scotiabank-international",
  "royal-bank-of-canada": "rbc-international",
  "emirates-nbd": "enbd-directremit",
  "moneymatch-transfer": "moneymatch",
}));

export function surveyProviderSlug(slug: string): string {
  const key = slug.toLowerCase().replace(/^market:/, "");
  return aliases.get(key) ?? key;
}

const providers = new Map(data.providers.map(provider => [provider.slug, provider]));
const currencies = new Map(COUNTRY_TERMS.map(country => [country.code, country.defaultCurrency]));
const routes = new Map<string, RemittanceSample[]>();
for (const sample of data.samples) {
  const key = [sample.sourceCountry, sample.sourceCurrency, sample.destinationCountry, sample.amount].join(":");
  const group = routes.get(key);
  if (group) group.push(sample);
  else routes.set(key, [sample]);
}

function matchesFunding(method: PaymentMethod | undefined, sample: RemittanceSample): boolean {
  if (!method) return true;
  if (method === "card") return sample.paymentMethod === "Credit card" || sample.paymentMethod === "Debit card";
  if (method === "local_bank") return sample.paymentMethod === "Bank account transfer";
  if (method === "transfer_service") return providers.get(sample.provider)?.type === "Money Transfer Operator";
  return false; // The survey does not distinguish wire transfers.
}

/**
 * Apply a historic fee and margin to the reference rate for the requested pair.
 * The survey omits payout currency. Use the destination default as an explicit
 * scenario assumption only. Never feed this result into ranking or quote history.
 */
export function surveyEstimates(input: PriceCheckInput, referenceRate: number, now: Date): SurveyEstimate[] {
  const { context, sourceCurrency, destinationCurrency, destinationCountry, amount } = input;
  if (input.includeMarket === false || context?.profile !== "personal" || context.direction !== "send"
    || context.purpose !== "personal" || !destinationCountry || sourceCurrency === destinationCurrency
    || currencies.get(context.country) !== sourceCurrency || currencies.get(destinationCountry) !== destinationCurrency
    || !Number.isFinite(amount) || amount <= 0 || !Number.isFinite(referenceRate) || referenceRate <= 0
    || !Number.isFinite(now.getTime())) return [];
  const origin = whereAlpha2(context.country)?.alpha3;
  const destination = whereAlpha2(destinationCountry)?.alpha3;
  if (!origin || !destination) return [];
  const samples = routes.get([origin, sourceCurrency, destination, amount].join(":"));
  if (!samples) return [];

  // The same methods can have several prices for undisclosed product variants.
  // Reject conflicts on the latest date instead of cherry-picking the lowest fee.
  const latest = new Map<string, { sample: RemittanceSample; ambiguous: boolean }>();
  for (const sample of samples) {
    if (!matchesFunding(context.paymentMethod, sample) || !sample.paymentMethod || !sample.pickupMethod
      || !(Date.parse(sample.observedAt) <= now.getTime())) continue;
    const key = [sample.provider, sample.paymentMethod, sample.pickupMethod].join(":");
    const prior = latest.get(key);
    if (!prior || sample.observedAt > prior.sample.observedAt) latest.set(key, { sample, ambiguous: false });
    else if (sample.observedAt === prior.sample.observedAt && (sample.fee !== prior.sample.fee
      || sample.fxMarginPct !== prior.sample.fxMarginPct || sample.totalCostPct !== prior.sample.totalCostPct
      || sample.transparent !== prior.sample.transparent)) prior.ambiguous = true;
  }

  // One example per provider. Prefer recent bank-funded bank payouts to other
  // methods on the same date, independently of the quoted price.
  const candidates = [...latest.values()].sort(({ sample: a }, { sample: b }) =>
    b.observedAt.localeCompare(a.observedAt)
    || Number(b.paymentMethod === "Bank account transfer") - Number(a.paymentMethod === "Bank account transfer")
    || Number(b.pickupMethod === "Bank account") - Number(a.pickupMethod === "Bank account"));
  const result = new Map<string, SurveyEstimate>();
  const digits = new Intl.NumberFormat("en", { style: "currency", currency: destinationCurrency })
    .resolvedOptions().maximumFractionDigits ?? 2;
  for (const { sample, ambiguous } of candidates) {
    const { provider, fee, fxMarginPct, totalCostPct, observedAt, paymentMethod, pickupMethod } = sample;
    const providerSlug = surveyProviderSlug(provider);
    const providerName = providers.get(provider)?.name;
    // Zero or negative margins can reflect same-currency payouts or promotions.
    // Fee percentage + margin should match RPW's rounded total within 0.01 pp.
    if (ambiguous || !providerName || result.has(providerSlug) || !sample.transparent
      || !Number.isFinite(fee) || fee < 0 || fee >= amount
      || fxMarginPct === null || !(fxMarginPct > 0 && fxMarginPct < 100)
      || totalCostPct === null || !(totalCostPct > 0 && totalCostPct < 100)
      || Math.abs(totalCostPct - (fee / amount * 100 + fxMarginPct)) > 0.01 + 1e-9) continue;
    const estimatedPayout = Number(((amount - fee) * referenceRate * (1 - fxMarginPct / 100)).toFixed(digits));
    if (!Number.isFinite(estimatedPayout) || estimatedPayout <= 0) continue;
    result.set(providerSlug, {
      providerSlug, providerName, observedAt, amount, sourceCurrency, destinationCurrency,
      fee, fxMarginPct, paymentMethod, pickupMethod, referenceRate, estimatedPayout,
      source: { label: `${data.attribution} (${data.period}, ${data.license})`, url: data.sourceUrl },
      assumption: `Illustration only. Assumes the historical fee is deducted from your budget and the same FX margin applies to the reference rate. The survey does not confirm ${destinationCurrency} payout or current pricing.`,
    });
  }
  return [...result.values()].sort((a, b) => a.providerName.localeCompare(b.providerName));
}
