import type { PriceCheckInput, PriceRow } from "../pricing.js";
import { airwallexBankDetails, computeAirwallexFees, hasAirwallexPublicReference } from "./airwallex.js";
import { mercuryWireFee, telexooMargin, ibaniMargin, easnerFee, ruyaBankFee } from "./business-fees.js";

// Display only. A calculation never becomes a PriceRow, recorded quote, winner or alert.
export type Estimate = {
  slug: string; name: string; plan: string; value: number; rate: number;
  principal: number; charge: number; at: string; rateLabel: string;
  feesUrl: string; routeUrl?: string; note: string;
};
export type RateBasis = { rate: number; label: string; at: string };

function validAmount(n: number) {
  return Number.isFinite(n) && n > 0 && n < Number.MAX_SAFE_INTEGER / 100;
}

export function localEstimates(input: PriceCheckInput, row: PriceRow): Estimate[] {
  const { context, amount, sourceCurrency: from, destinationCurrency: to } = input;
  if (context?.profile !== "business" || context.direction !== "send" || context.purpose !== "services" ||
      !validAmount(amount) || !hasAirwallexPublicReference(input) ||
      row.providerSlug !== "airwallex" || row.basis !== "live_public" || row.side !== "payer" ||
      row.product?.id !== "airwallex:" + context.country.toLowerCase() + "-public-fx" ||
      row.senderCountry !== context.country || !row.paymentMethods?.includes("local_bank") ||
      !row.rate || !validAmount(row.rate) || !row.recipientAmount || !validAmount(row.recipientAmount) ||
      row.feeCurrency !== from || !row.partial || row.costComplete !== false) return [];
  const fees = computeAirwallexFees(context.country, from, to, amount);
  if (!fees || !fees.schedule.localFeePublished || fees.unconvertedLocalFee ||
      fees.schedule.localFee.kind !== "flat" || row.feeAmount !== fees.feeAmount ||
      fees.schedule.region === "GLOBAL" || row.feeItems?.length !== 2 ||
      !row.feeItems.some(f => f.includedInRate && f.amount === fees.fxFeeAmount) ||
      !row.feeItems.some(f => !f.includedInRate && f.amount === fees.localFeeInSource)) return [];
  // The live client rate already contains the spread. Only the local fee
  // reduces the amount converted. Do not subtract the FX cost a second time.
  const base = Math.round(fees.convertPrincipal * row.rate * 100) / 100;
  // Some calculators round the delivered amount to whole yen or dong.
  const wholeUnits = (to === "JPY" || to === "VND") && Number.isInteger(row.recipientAmount);
  if (Math.abs(row.recipientAmount - base) > (wholeUnits ? 0.5 : 0.011)) return [];
  const calculate = (charge: number, plan: string): Estimate[] => {
    const principal = Math.round((amount - charge) * 100) / 100;
    const value = Math.round(principal * row.rate! * 100) / 100;
    const route = airwallexBankDetails(input, value, principal);
    if (!validAmount(value) || !route || route.individualOnly || route.unavailable) return [];
    return [{ slug: row.providerSlug, name: row.providerName, plan, value, principal, charge,
      rate: row.rate!, rateLabel: "Airwallex calculator", at: row.observedAt,
      feesUrl: fees.schedule.scheduleUrl, routeUrl: route.guideUrl,
      note: [fees.schedule.fxMarginPct + "% FX margin already included. Assumes a funded account and local bank deposit.",
        ...route.conditions].join(" ") }];
  };
  const waived = fees.schedule.localFee.waivedOnGrowPlus && fees.localFeeInSource > 0;
  return [...calculate(fees.localFeeInSource, waived ? "Explore" : "Local bank"),
    ...(waived ? calculate(0, "Grow / Accelerate") : [])];
}

// Fee-based scenarios use the current comparison benchmark as an explicit
// assumption. A provider rate board is required for ruya, whose spread varies.
export function feeEstimate(input: PriceCheckInput, row: PriceRow, basis: RateBasis, bank = false): Estimate | null {
  const { amount, context, sourceCurrency: from, destinationCurrency: to } = input;
  if (!validAmount(amount) || !validAmount(basis.rate) || context?.profile !== "business" ||
      context.purpose !== "services" || context.direction !== "send" || row.basis !== "published" ||
      !row.publishedFeeOnly || row.side !== "payer" || row.feeCurrency !== from || !row.feeAmount ||
      row.feeAmount >= amount || row.feeAmount < 0 || row.rate != null || row.recipientAmount != null) return null;
  const slug = row.providerSlug;
  if ((slug === "ruya") !== bank) return null;
  const terms = slug === "mercury" ? mercuryWireFee(input)
    : slug === "telexoo" ? telexooMargin(input)
    : slug === "ibani" ? ibaniMargin(input)
    : slug === "ruya" && to === "INR" ? ruyaBankFee(input)
    : slug === "easner" && ["INR", "MXN", "PHP", "NGN"].includes(to) ? easnerFee(input) : null;
  if (!terms || terms.amount !== row.feeAmount || terms.plan.id !== row.product?.id ||
      terms.sourceUrl !== row.source?.url || terms.currency !== from) return null;
  let charge = terms.amount;
  let plan = "Wire";
  let note = "Assumes a 1% conversion cost at the market rate. Mercury may use the previous business day’s rate on holidays and weekends.";
  let routeUrl: string | undefined;
  if (slug === "easner") {
    // The published percentage is charged on the instructed amount, on top.
    // Only use a cent amount whose recomputed debit matches the user's budget.
    const cents = Math.round(amount * 100);
    const send = Math.round(cents / 1.01);
    const fee = Math.round(send / 100);
    if (!fee || send + fee !== cents) return null;
    charge = fee / 100;
    plan = "Ease";
    note = "Assumes an existing USD balance, a bank deposit and no FX markup. The 1% fee is added to the amount sent. Funding costs are separate.";
    routeUrl = "https://www.easner.com/business/pay-overseas-suppliers";
  } else if (slug === "ruya") {
    plan = "Business";
    note = "Uses the indicative selling rate shown by ruya and the app transfer fee including VAT. The app rate can differ.";
  } else if (slug !== "mercury") {
    plan = slug === "telexoo" ? "Shared charges" : "Bank transfer";
    note = "The amount reserved for the published FX margin is included once. The execution rate and bank deductions may differ.";
  }
  const principal = Math.round((amount - charge) * 100) / 100;
  const value = Math.round(principal * basis.rate * 100) / 100;
  if (!validAmount(value)) return null;
  return { slug, name: row.providerName, plan, value, principal, charge, rate: basis.rate,
    rateLabel: basis.label, at: basis.at, feesUrl: terms.sourceUrl, routeUrl, note };
}
